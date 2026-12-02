import { z } from 'zod'
import type { McpTool, ToolResult } from '../../worker/mcp/protocol.ts'
import {
  accountingXml,
  importFailed,
  invoiceXml,
  isoDate,
  ledgerRow,
  ledgerXml,
  nameOf,
  stockGroupXml,
  stockItemRow,
  stockItemXml,
  stockJournalXml,
  TallyError,
  unitXml,
  VOUCHER_KINDS,
  voucherRow,
  type Action,
  type ImportResult,
  type ItemLine,
  type TallyClient,
} from './tally.ts'
import { textOf, toJson } from './xml.ts'

// Every tool the Tally MCP server offers. Reads export a TDL collection from Tally and hand back
// plain JSON; writes build an Import envelope (tally.ts) and report what Tally created, altered or
// refused. Every write takes dry_run, which returns the XML without sending it.

type Kind = 'read' | 'write' | 'destructive'

interface ToolSpec<S extends z.ZodObject = z.ZodObject> {
  name: string
  title: string
  description: string
  input: S
  kind: Kind
  run: (args: z.infer<S>, tally: TallyClient) => Promise<unknown>
}

const define = <S extends z.ZodObject>(spec: ToolSpec<S>) => spec as unknown as ToolSpec

// ---- Shared arguments -----------------------------------------------------------------------------

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'yyyy-mm-dd')
const name = z.string().trim().min(1).max(200)
const amount = z.number().finite()
const positive = z.number().finite().positive()
const company = z.string().trim().min(1).max(200).optional().describe('The Tally company. Leave out to use the server’s default (or whichever company is active in Tally).')
const dryRun = z.boolean().optional().describe('Return the XML that would be sent, and send nothing.')
const mode = z.enum(['create', 'alter']).default('create').describe('create makes new ones (fails if the name exists); alter changes existing ones by name.')
const search = z.string().trim().max(200).optional().describe('Only names containing this (any case).')
const limit = z.number().int().min(1).max(5000).default(200)
const offset = z.number().int().min(0).default(0)

const itemLine = z.object({
  item: name.describe('The stock item’s exact name in Tally.'),
  qty: z.number().finite().positive().describe('The quantity, in the item’s unit.'),
  unit: z.string().trim().min(1).max(50).optional().describe('The unit (Nos, Kgs, Box...). Leave out to use the item’s base unit from Tally.'),
  rate: z.number().finite().min(0).optional().describe('Price per unit, before discount. Give rate or amount.'),
  amount: z.number().finite().min(0).optional().describe('The line’s total. Give rate or amount; with both, amount wins.'),
  discount_percent: z.number().min(0).max(100).optional(),
  godown: z.string().trim().max(200).optional().describe('The godown (location). Only if the company tracks several.'),
  batch: z.string().trim().max(200).optional().describe('The batch. Only if the item is batch-wise.'),
})

type Line = z.infer<typeof itemLine>

// ---- Helpers --------------------------------------------------------------------------------------

const matches = (value: string, needle?: string) => !needle || value.toLowerCase().includes(needle.toLowerCase())

function page<T>(rows: T[], limit: number, offset: number) {
  return { total: rows.length, offset, count: Math.min(limit, Math.max(rows.length - offset, 0)), items: rows.slice(offset, offset + limit) }
}

/** Fill in each line's unit from the item's base unit, and fail clearly on items Tally doesn't have. */
async function withUnits(lines: Line[], tally: TallyClient, companyName?: string): Promise<ItemLine[]> {
  if (lines.every((line) => line.unit)) return lines as ItemLine[]
  const objects = await tally.collection({ type: 'StockItem', fetch: ['Name', 'BaseUnits'], company: companyName })
  const units = new Map(objects.map((object) => [nameOf(object).toLowerCase(), textOf(object, 'BASEUNITS')]))
  const missing = lines.filter((line) => !line.unit && !units.has(line.item.toLowerCase())).map((line) => line.item)
  if (missing.length) {
    throw new TallyError(`Tally has no stock item named ${missing.map((item) => `"${item}"`).join(', ')}. Check tally_list_stock_items, or make it with tally_create_stock_items.`)
  }
  return lines.map((line) => ({ ...line, unit: line.unit ?? units.get(line.item.toLowerCase()) ?? '' }))
}

/** Send an import (or show it, on a dry run) and say what happened. */
async function send(tally: TallyClient, id: 'All Masters' | 'Vouchers', messages: string, args: { company?: string; dry_run?: boolean }, extra: Record<string, unknown> = {}) {
  if (args.dry_run) return { dry_run: true, ...extra, request: id, xml: messages }
  const result = await tally.import(id, messages, args.company)
  return { ...extra, ...summarize(result) }
}

function summarize(result: ImportResult) {
  const { messages, ...counts } = result
  return { ok: !importFailed(result), ...counts, ...(messages.length && { tally_said: messages }) }
}

/** The masters in one import: Tally applies each and reports counts for the lot. */
function masters<T>(list: T[], action: Action, build: (item: T, action: Action) => string): string {
  return list.map((item) => build(item, action)).join('')
}

const action = (value: 'create' | 'alter'): Action => (value === 'alter' ? 'Alter' : 'Create')

// ---- Reads ----------------------------------------------------------------------------------------

const MASTER_KINDS = {
  units: { type: 'Unit', fetch: ['Name', 'OriginalName', 'DecimalPlaces', 'IsSimpleUnit'] },
  stock_groups: { type: 'StockGroup', fetch: ['Name', 'Parent'] },
  stock_categories: { type: 'StockCategory', fetch: ['Name', 'Parent'] },
  godowns: { type: 'Godown', fetch: ['Name', 'Parent'] },
  groups: { type: 'Group', fetch: ['Name', 'Parent', 'PrimaryGroup', 'IsRevenue'] },
  voucher_types: { type: 'VoucherType', fetch: ['Name', 'Parent', 'NumberingMethod'] },
  cost_centres: { type: 'CostCentre', fetch: ['Name', 'Parent'] },
  currencies: { type: 'Currency', fetch: ['Name', 'OriginalName'] },
} as const

const SPECS: ToolSpec[] = [
  define({
    name: 'tally_list_companies',
    title: 'List companies',
    description: 'The companies open in TallyPrime, with their books-from dates. Call this first to check Tally is reachable and to get exact company names.',
    input: z.object({}),
    kind: 'read',
    run: async (_args, tally) => {
      const objects = await tally.collection({ type: 'Company', fetch: ['Name', 'StartingFrom', 'BooksFrom', 'BaseCurrencySymbol'], company: '' })
      return {
        default_company: tally.config.company || null,
        companies: objects.map((object) => ({
          name: nameOf(object),
          starting_from: isoDate(textOf(object, 'STARTINGFROM')) || null,
          books_from: isoDate(textOf(object, 'BOOKSFROM')) || null,
          currency: textOf(object, 'BASECURRENCYSYMBOL') || null,
        })),
      }
    },
  }),

  define({
    name: 'tally_list_stock_items',
    title: 'List stock items',
    description: 'Stock items with their unit, group, and opening and closing quantity and value. Give from/to for balances as of that period (default: the current period in Tally).',
    input: z.object({ search, group: z.string().trim().max(200).optional().describe('Only items in this stock group.'), from: date.optional(), to: date.optional(), company, limit, offset }),
    kind: 'read',
    run: async (args, tally) => {
      const objects = await tally.collection({
        type: 'StockItem',
        fetch: ['Name', 'Parent', 'BaseUnits', 'OpeningBalance', 'OpeningValue', 'ClosingBalance', 'ClosingValue', 'ClosingRate'],
        company: args.company,
        from: args.from,
        to: args.to,
      })
      const rows = objects.map(stockItemRow).filter((row) => matches(row.name, args.search) && (!args.group || row.group?.toLowerCase() === args.group.toLowerCase()))
      return page(rows, args.limit, args.offset)
    },
  }),

  define({
    name: 'tally_list_ledgers',
    title: 'List ledgers',
    description: 'Ledgers (customers, suppliers, bank, cash, sales, purchase, tax, expenses...) with their group and opening and closing balance as an amount and Dr/Cr.',
    input: z.object({ search, group: z.string().trim().max(200).optional().describe('Only ledgers directly under this group, e.g. "Sundry Debtors".'), from: date.optional(), to: date.optional(), company, limit, offset }),
    kind: 'read',
    run: async (args, tally) => {
      const objects = await tally.collection({ type: 'Ledger', fetch: ['Name', 'Parent', 'OpeningBalance', 'ClosingBalance'], company: args.company, from: args.from, to: args.to })
      const rows = objects.map(ledgerRow).filter((row) => matches(row.name, args.search) && (!args.group || row.group?.toLowerCase() === args.group.toLowerCase()))
      return page(rows, args.limit, args.offset)
    },
  }),

  define({
    name: 'tally_list_masters',
    title: 'List other masters',
    description: 'Units, stock groups, stock categories, godowns, account groups, voucher types, cost centres or currencies: names and parents. Use it to get exact names before a write.',
    input: z.object({ kind: z.enum(Object.keys(MASTER_KINDS) as [keyof typeof MASTER_KINDS]), search, company }),
    kind: 'read',
    run: async (args, tally) => {
      const spec = MASTER_KINDS[args.kind]
      const objects = await tally.collection({ type: spec.type, fetch: [...spec.fetch], company: args.company })
      return {
        kind: args.kind,
        items: objects.map((object) => ({ name: nameOf(object), ...(toJson(object) as Record<string, unknown>) })).filter((row) => matches(row.name, args.search)),
      }
    },
  }),

  define({
    name: 'tally_list_vouchers',
    title: 'List vouchers',
    description: 'Vouchers between two dates (inclusive): type, number, party, narration, total, each ledger line (amount, Dr/Cr) and each item line (qty, unit, rate, amount, in/out). Use it to check what is already in Tally before posting, and to confirm a post landed.',
    input: z.object({
      from: date,
      to: date,
      voucher_type: z.string().trim().max(200).optional().describe('Only this voucher type, e.g. "Sales".'),
      party: z.string().trim().max(200).optional().describe('Only vouchers whose party name contains this.'),
      company,
      limit,
      offset,
    }),
    kind: 'read',
    run: async (args, tally) => {
      if (args.from > args.to) throw new TallyError('from is after to.')
      const objects = await tally.collection({
        type: 'Voucher',
        fetch: ['Date', 'VoucherTypeName', 'VoucherNumber', 'PartyLedgerName', 'Reference', 'Narration', 'MasterId', 'Guid', 'AllLedgerEntries', 'LedgerEntries', 'AllInventoryEntries', 'InventoryEntriesIn', 'InventoryEntriesOut'],
        company: args.company,
        from: args.from,
        to: args.to,
      })
      const rows = objects
        .map(voucherRow)
        // Tally keeps to the period already; this holds if a version doesn't.
        .filter((row) => (!row.date || (row.date >= args.from && row.date <= args.to)))
        .filter((row) => !args.voucher_type || row.voucher_type?.toLowerCase() === args.voucher_type.toLowerCase())
        .filter((row) => matches(row.party ?? '', args.party))
      return page(rows, args.limit, args.offset)
    },
  }),

  define({
    name: 'tally_query_collection',
    title: 'Query any collection',
    description:
      'Advanced read: export any TDL collection with the fields you name, as JSON. For what the other list tools don’t cover, e.g. type "Ledger" with fetch ["Name", "LedgerGSTRegDetails"], or type "StockItem" with filter `$Parent = "Raw Material"`. Changes nothing.',
    input: z.object({
      type: z.string().trim().min(1).max(100).describe('The object type: StockItem, Ledger, Voucher, Group, StockGroup, Unit, Godown, CostCentre...'),
      fetch: z.array(z.string().trim().min(1).max(100)).min(1).max(50).describe('Tally method names to fetch, e.g. ["Name", "Parent", "ClosingBalance"].'),
      filter: z.string().trim().max(1000).optional().describe('A TDL formula each object must satisfy.'),
      from: date.optional(),
      to: date.optional(),
      company,
      limit,
      offset,
    }),
    kind: 'read',
    run: async (args, tally) => {
      const objects = await tally.collection({ type: args.type, fetch: args.fetch, filter: args.filter, company: args.company, from: args.from, to: args.to })
      return page(objects.map((object) => ({ name: nameOf(object) || undefined, ...(toJson(object) as Record<string, unknown>) })), args.limit, args.offset)
    },
  }),

  // ---- Writes: masters ----------------------------------------------------------------------------

  define({
    name: 'tally_create_stock_items',
    title: 'Create or update stock items',
    description:
      'Create stock items (or, with mode alter, update existing ones by name), with their unit, stock group and optional opening quantity and rate or value. Up to 500 in one call. The unit and group must already exist (tally_list_masters).',
    input: z.object({
      items: z
        .array(
          z.object({
            name,
            unit: z.string().trim().min(1).max(50).describe('The base unit, e.g. "Nos".'),
            group: z.string().trim().max(200).optional().describe('The stock group. Leave out for Primary.'),
            aliases: z.array(name).max(10).optional(),
            opening_qty: z.number().finite().optional(),
            opening_rate: z.number().finite().min(0).optional(),
            opening_value: z.number().finite().optional().describe('With opening_qty: give rate or value.'),
            current_name: name.optional().describe('With mode alter: the item’s name now, if name renames it.'),
          }),
        )
        .min(1)
        .max(500),
      mode,
      company,
      dry_run: dryRun,
    }),
    kind: 'write',
    run: (args, tally) => send(tally, 'All Masters', masters(args.items, action(args.mode), stockItemXml), args, { items: args.items.length }),
  }),

  define({
    name: 'tally_create_ledgers',
    title: 'Create or update ledgers',
    description:
      'Create ledgers (or, with mode alter, update existing ones by name): customers under "Sundry Debtors", suppliers under "Sundry Creditors", "Sales Accounts", "Purchase Accounts", "Duties & Taxes", "Indirect Expenses", "Bank Accounts" and so on. Up to 500 in one call.',
    input: z.object({
      ledgers: z
        .array(
          z.object({
            name,
            group: name.describe('The account group, exactly as in Tally.'),
            aliases: z.array(name).max(10).optional(),
            opening_balance: z.number().finite().min(0).optional(),
            opening_side: z.enum(['Dr', 'Cr']).optional().describe('Dr for what is owed to you or assets; Cr for what you owe. Default Dr.'),
            bill_wise: z.boolean().optional().describe('Track invoices one by one. Usual for customers and suppliers.'),
            current_name: name.optional().describe('With mode alter: the ledger’s name now, if name renames it.'),
          }),
        )
        .min(1)
        .max(500),
      mode,
      company,
      dry_run: dryRun,
    }),
    kind: 'write',
    run: (args, tally) => send(tally, 'All Masters', masters(args.ledgers, action(args.mode), ledgerXml), args, { ledgers: args.ledgers.length }),
  }),

  define({
    name: 'tally_create_stock_groups',
    title: 'Create stock groups',
    description: 'Create stock groups (categories of items), optionally under a parent group.',
    input: z.object({ groups: z.array(z.object({ name, parent: z.string().trim().max(200).optional() })).min(1).max(200), mode, company, dry_run: dryRun }),
    kind: 'write',
    run: (args, tally) => send(tally, 'All Masters', masters(args.groups, action(args.mode), stockGroupXml), args, { groups: args.groups.length }),
  }),

  define({
    name: 'tally_create_units',
    title: 'Create units',
    description: 'Create simple units of measure, e.g. { symbol: "Kgs", formal_name: "Kilograms", decimals: 3 }.',
    input: z.object({
      units: z.array(z.object({ symbol: z.string().trim().min(1).max(50), formal_name: z.string().trim().max(100).optional(), decimals: z.number().int().min(0).max(4).optional() })).min(1).max(100),
      mode,
      company,
      dry_run: dryRun,
    }),
    kind: 'write',
    run: (args, tally) => send(tally, 'All Masters', masters(args.units, action(args.mode), unitXml), args, { units: args.units.length }),
  }),

  // ---- Writes: vouchers ---------------------------------------------------------------------------

  define({
    name: 'tally_create_invoice',
    title: 'Post a sales or purchase invoice',
    description:
      'Post an item invoice: kind sales or debit_note moves stock out, purchase or credit_note moves it in. Each line is an item, a quantity and a rate or amount; other_ledgers adds tax, freight, discount or round-off (positive adds to the bill, negative takes off). The party is debited (sales) or credited (purchase) the total. Returns the total and what Tally created.',
    input: z.object({
      kind: z.enum(Object.keys(VOUCHER_KINDS) as [keyof typeof VOUCHER_KINDS]),
      voucher_type: z.string().trim().max(200).optional().describe('A custom voucher type of that kind, e.g. "Sales GST". Default: Sales, Purchase, Credit Note or Debit Note.'),
      date,
      party: name.describe('The customer or supplier ledger, or Cash.'),
      ledger: name.describe('The sales or purchase ledger the items post to, e.g. "Sales Account".'),
      items: z.array(itemLine).min(1).max(500),
      other_ledgers: z.array(z.object({ ledger: name, amount })).max(50).optional(),
      number: z.string().trim().max(100).optional().describe('The voucher number. Leave out when Tally numbers them itself.'),
      reference: z.string().trim().max(200).optional().describe('The supplier’s bill number, or your order number.'),
      narration: z.string().trim().max(2000).optional(),
      company,
      dry_run: dryRun,
    }),
    kind: 'write',
    run: async (args, tally) => {
      const items = await withUnits(args.items, tally, args.company)
      const { xml, total } = invoiceXml({ ...args, items })
      return send(tally, 'Vouchers', xml, args, { voucher_type: args.voucher_type ?? VOUCHER_KINDS[args.kind].type, total })
    },
  }),

  define({
    name: 'tally_create_accounting_voucher',
    title: 'Post a payment, receipt, contra or journal',
    description:
      'Post a voucher of ledger lines only: Payment (money out), Receipt (money in), Contra (between cash and bank) or Journal. Each line has a debit or a credit; debits must equal credits. E.g. a receipt from a customer: { ledger: "Bank", debit: 500 }, { ledger: "Acme Ltd", credit: 500 }.',
    input: z.object({
      voucher_type: name.describe('Payment, Receipt, Contra, Journal, or a custom type of those.'),
      date,
      entries: z.array(z.object({ ledger: name, debit: positive.optional(), credit: positive.optional() })).min(2).max(200),
      number: z.string().trim().max(100).optional(),
      narration: z.string().trim().max(2000).optional(),
      company,
      dry_run: dryRun,
    }),
    kind: 'write',
    run: async (args, tally) => {
      const { xml, total } = accountingXml(args)
      return send(tally, 'Vouchers', xml, args, { voucher_type: args.voucher_type, total })
    },
  }),

  define({
    name: 'tally_create_stock_journal',
    title: 'Adjust stock quantities',
    description:
      'Post a stock journal: quantities added (production, found in a count, received at a godown) and removed (consumed, wasted, short in a count, sent from a godown), with no party or ledger. A rate or amount values the line; without one it moves quantity only.',
    input: z.object({
      date,
      add: z.array(itemLine).max(500).optional(),
      remove: z.array(itemLine).max(500).optional(),
      voucher_type: z.string().trim().max(200).optional().describe('Default "Stock Journal".'),
      number: z.string().trim().max(100).optional(),
      narration: z.string().trim().max(2000).optional(),
      company,
      dry_run: dryRun,
    }),
    kind: 'write',
    run: async (args, tally) => {
      const add = await withUnits(args.add ?? [], tally, args.company)
      const remove = await withUnits(args.remove ?? [], tally, args.company)
      const { xml } = stockJournalXml({ ...args, add, remove })
      return send(tally, 'Vouchers', xml, args, { voucher_type: args.voucher_type ?? 'Stock Journal', added: add.length, removed: remove.length })
    },
  }),

  define({
    name: 'tally_import_xml',
    title: 'Import raw Tally XML',
    description:
      'Last resort, for what the other tools can’t express: send your own Tally XML, the inside of TALLYMESSAGE (one or more <LEDGER>, <STOCKITEM>, <VOUCHER>... elements with ACTION="Create", "Alter" or "Delete"). Can delete data. Prefer the other tools.',
    input: z.object({
      request: z.enum(['All Masters', 'Vouchers']).describe('All Masters for ledgers, items, groups, units; Vouchers for vouchers.'),
      xml: z.string().trim().min(1).max(500_000).describe('What goes inside <TALLYMESSAGE>.'),
      company,
      dry_run: dryRun,
    }),
    kind: 'destructive',
    run: async (args, tally) => {
      if (/<\/?(ENVELOPE|TALLYMESSAGE)\b/i.test(args.xml)) throw new TallyError('Send only what goes inside TALLYMESSAGE; the server adds the envelope.')
      return send(tally, args.request, args.xml, args)
    },
  }),
]

// ---- Wiring ---------------------------------------------------------------------------------------

/** Zod's JSON Schema, minus the ±2^53 bounds it puts on every integer, which only cost tokens. */
function lean(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(lean)
  if (typeof node !== 'object' || node === null) return node
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === '$schema') continue
    if ((key === 'maximum' || key === 'minimum') && Math.abs(Number(value)) === Number.MAX_SAFE_INTEGER) continue
    out[key] = lean(value)
  }
  return out
}

function wire(spec: ToolSpec): McpTool {
  return {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    inputSchema: { ...(lean(z.toJSONSchema(spec.input, { io: 'input', unrepresentable: 'any' })) as Record<string, unknown>), type: 'object' },
    annotations: {
      title: spec.title,
      readOnlyHint: spec.kind === 'read',
      ...(spec.kind !== 'read' && { destructiveHint: spec.kind === 'destructive', idempotentHint: false }),
      openWorldHint: false,
    },
  }
}

let wired: { all: McpTool[]; reads: McpTool[] } | null = null

/** tools/list's answer: every tool, or for a read-only token the ones that change nothing. */
export function toolList(readOnly: boolean): McpTool[] {
  wired ??= { all: SPECS.map(wire), reads: SPECS.filter((spec) => spec.kind === 'read').map(wire) }
  return readOnly ? wired.reads : wired.all
}

/** Whether a tool changes anything (unknown names count as changes). */
export const isWrite = (name: string) => SPECS.find((spec) => spec.name === name)?.kind !== 'read'

/** Run a tool. Bad arguments and Tally's refusals come back as error results the model can act on. */
export async function runTool(name: string, args: Record<string, unknown>, tally: TallyClient): Promise<ToolResult> {
  const spec = SPECS.find((entry) => entry.name === name)
  if (!spec) return errorResult(`Unknown tool: ${name}`)
  const parsed = spec.input.safeParse(args)
  if (!parsed.success) {
    return errorResult(`Check the arguments:\n${parsed.error.issues.map((issue) => `- ${issue.path.join('.') || '(arguments)'}: ${issue.message}`).join('\n')}`)
  }
  try {
    const value = (await spec.run(parsed.data, tally)) as Record<string, unknown>
    const failed = value && typeof value === 'object' && value.ok === false
    return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, ...(failed && { isError: true }) }
  } catch (error) {
    if (error instanceof TallyError) return errorResult(error.message)
    throw error
  }
}

function errorResult(text: string): ToolResult {
  return { content: [{ type: 'text', text }], isError: true }
}

/** What the model is told once, on initialize. */
export const INSTRUCTIONS = `This server reads and writes a TallyPrime company: stock items with their quantities and values, ledgers with their balances, and vouchers (sales, purchase, payments, receipts, journals, stock journals).

How to work:
- Start with tally_list_companies to check Tally is reachable and to see company names. Pass company on each call only when there is more than one.
- Names must match Tally exactly. Before posting, look up the items (tally_list_stock_items), ledgers (tally_list_ledgers) and units, groups or voucher types (tally_list_masters) you'll use, and create missing masters first.
- Quantities are in the item's unit; leave unit out to use the item's base unit. Amounts are in the company's currency. Dates are yyyy-mm-dd and must fall in the company's books.
- Balances come back as an amount and a side: Dr (owed to the company, assets, expenses) or Cr (owed by it, income).
- Every write takes dry_run, which returns the XML and sends nothing. Use it when unsure.
- A write answers ok: false with tally_said when Tally refused part of it. Fix the cause and send only what failed.
- Writes aren't idempotent: sending the same voucher twice posts it twice. If a write timed out, check tally_list_vouchers before sending it again.
- Prefer the typed tools; tally_import_xml is a last resort and can delete data.`
