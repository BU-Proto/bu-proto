import { esc, find, findAll, parseXml, tag, textOf, toJson, type XmlElement } from './xml.ts'

// TallyPrime's HTTP server (F1 > Settings > Connectivity, port 9000 by default) takes XML
// envelopes: Export to read a collection, Import to create or alter masters and vouchers. This
// file builds those envelopes and reads the answers. Everything but `TallyClient` is pure, so the
// tests check the XML we send without a Tally to send it to.
//
// Tally's sign convention, which everything here follows: in XML a debit is a negative amount
// (with ISDEEMEDPOSITIVE Yes) and a credit a positive one. Tools speak Dr/Cr and positive numbers,
// and convert at this edge.

/** A reachable Tally: its URL and, behind Cloudflare Access, a service token's two halves. */
export interface TallyConfig {
  url: string
  accessClientId?: string
  accessClientSecret?: string
  /** The company to use when a tool doesn't name one. Empty: whichever Tally has active. */
  company?: string
  timeoutMs?: number
}

/** Tally answered with an error, or couldn't be reached. The message is for the model. */
export class TallyError extends Error {}

// ---- Numbers, dates, quantities ------------------------------------------------------------------

/** Two decimals, no exponent, no -0. */
export const money = (value: number): string => {
  const fixed = (Math.round(value * 100) / 100).toFixed(2)
  return fixed === '-0.00' ? '0.00' : fixed
}

/** A quantity as Tally writes it: up to 4 decimals, trailing zeros dropped. */
export const quantity = (value: number): string => String(Math.round(value * 10_000) / 10_000)

/** yyyy-mm-dd to Tally's yyyymmdd. */
export function tallyDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) throw new TallyError(`Dates are yyyy-mm-dd; got "${iso}".`)
  return match[1] + match[2] + match[3]
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Tally's dates back to yyyy-mm-dd: "20240401" or "1-Apr-2024" / "1-Apr-24". '' if neither. */
export function isoDate(value: string): string {
  const text = value.trim()
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(text)
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`
  const named = /^(\d{1,2})-([a-z]{3})-(\d{2}|\d{4})$/i.exec(text)
  if (named) {
    const month = MONTHS.indexOf(named[2].toLowerCase()) + 1
    if (month === 0) return ''
    const year = named[3].length === 2 ? `20${named[3]}` : named[3]
    return `${year}-${String(month).padStart(2, '0')}-${named[1].padStart(2, '0')}`
  }
  return ''
}

/** A Tally number ("-1,234.50", " 10") as a number, or null when there's none. */
export function num(value: string | undefined): number | null {
  const match = /-?\d[\d,]*(?:\.\d+)?|-?\.\d+/.exec(value ?? '')
  if (!match) return null
  const parsed = Number(match[0].replace(/,/g, ''))
  return Number.isFinite(parsed) ? parsed : null
}

/** " 10 Nos" or "-2.5 Kgs" as a number and a unit. Null for an empty quantity. */
export function parseQuantity(value: string | undefined): { qty: number; unit: string } | null {
  const text = (value ?? '').trim()
  const match = /^(-?[\d,]*\.?\d+)\s*(.*)$/.exec(text)
  if (!match) return null
  const qty = Number(match[1].replace(/,/g, ''))
  return Number.isFinite(qty) ? { qty, unit: match[2].trim() } : null
}

/** Tally's signed amount as a positive amount and its side. */
export function drCr(value: string | undefined): { amount: number; side: 'Dr' | 'Cr' } | null {
  const parsed = num(value)
  if (parsed === null) return null
  return { amount: Math.abs(parsed), side: parsed < 0 ? 'Dr' : 'Cr' }
}

/** A positive amount and its side as Tally's signed amount. */
export const signed = (amount: number, side: 'Dr' | 'Cr'): number => (side === 'Dr' ? -Math.abs(amount) : Math.abs(amount))

// ---- Envelopes ------------------------------------------------------------------------------------

function staticVariables(company: string | undefined, extra: Record<string, string> = {}): string {
  const vars = Object.entries(extra)
    .map(([name, value]) => `<${name}>${esc(value)}</${name}>`)
    .join('')
  return `<STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>${tag('SVCURRENTCOMPANY', company)}${vars}</STATICVARIABLES>`
}

export interface CollectionQuery {
  /** The object type: StockItem, Ledger, Voucher, Company, Unit, StockGroup, Group, Godown... */
  type: string
  /** The fields to fetch (Tally's method names: Name, Parent, ClosingBalance...). */
  fetch: string[]
  /** A TDL formula each object must satisfy, e.g. `$Parent = "Finished Goods"`. */
  filter?: string
  company?: string
  /** yyyy-mm-dd: the period, for vouchers and period balances. */
  from?: string
  to?: string
}

/** An Export request for an ad-hoc TDL collection. */
export function collectionRequest(query: CollectionQuery): string {
  const name = 'McpCollection'
  const vars: Record<string, string> = {}
  if (query.from) vars.SVFROMDATE = tallyDate(query.from)
  if (query.to) vars.SVTODATE = tallyDate(query.to)
  const filter = query.filter
    ? `<FILTERS>McpFilter</FILTERS></COLLECTION><SYSTEM TYPE="Formulae" NAME="McpFilter">${esc(query.filter)}</SYSTEM>`
    : '</COLLECTION>'
  return (
    '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE>' +
    `<ID>${name}</ID></HEADER><BODY><DESC>${staticVariables(query.company, vars)}` +
    `<TDL><TDLMESSAGE><COLLECTION NAME="${name}" ISMODIFY="No"><TYPE>${esc(query.type)}</TYPE>` +
    `<FETCH>${esc(query.fetch.join(', '))}</FETCH>${filter}</TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`
  )
}

/** The objects in a collection export: the element children of its COLLECTION. */
export function collectionObjects(response: string): XmlElement[] {
  const root = parseXml(response)
  failIfRejected(root)
  const collection = find(root, 'COLLECTION')
  return collection ? collection.children : []
}

/** An Import request. `messages` is the inside of TALLYMESSAGE: masters, or vouchers. */
export function importRequest(id: 'All Masters' | 'Vouchers', messages: string, company?: string): string {
  return (
    '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE>' +
    `<ID>${id}</ID></HEADER><BODY><DESC>${staticVariables(company)}</DESC>` +
    `<DATA><TALLYMESSAGE xmlns:UDF="TallyUDF">${messages}</TALLYMESSAGE></DATA></BODY></ENVELOPE>`
  )
}

export interface ImportResult {
  created: number
  altered: number
  deleted: number
  ignored: number
  errors: number
  exceptions: number
  cancelled: number
  /** Tally's id of the last voucher it made, when it says. */
  lastVoucherId?: string
  /** What Tally said went wrong, line by line. */
  messages: string[]
}

/** Tally's answer to an import, in either the TallyPrime or the older Tally.ERP 9 shape. */
export function parseImportResult(response: string): ImportResult {
  const root = parseXml(response)
  failIfRejected(root)
  const count = (name: string) => num(textOf(root, name)) ?? 0
  const messages = [...findAll(root, 'LINEERROR'), ...findAll(root, 'ERROR')]
    .map((element) => element.text.trim())
    .filter(Boolean)
  const lastVoucherId = textOf(root, 'LASTVCHID')
  return {
    created: count('CREATED'),
    altered: count('ALTERED'),
    deleted: count('DELETED'),
    ignored: count('IGNORED'),
    errors: count('ERRORS'),
    exceptions: count('EXCEPTIONS'),
    cancelled: count('CANCELLED'),
    ...(lastVoucherId && lastVoucherId !== '0' && { lastVoucherId }),
    messages,
  }
}

export const importFailed = (result: ImportResult) => result.errors > 0 || result.exceptions > 0 || result.messages.length > 0

/** Tally's whole-request refusals: "Unknown Request", a STATUS of 0 with a reason, and the like. */
function failIfRejected(root: XmlElement): void {
  const status = textOf(root, 'STATUS')
  const response = find(root, 'RESPONSE')
  const responseText = response && response.children.length === 0 ? response.text.trim() : ''
  if (responseText) throw new TallyError(`Tally refused the request: ${responseText}`)
  if (status === '0' || status === '-1') {
    const reason = textOf(root, 'LINEERROR') || textOf(root, 'DATA') || 'no reason given'
    throw new TallyError(`Tally refused the request: ${reason}`)
  }
}

// ---- The client -----------------------------------------------------------------------------------

export class TallyClient {
  readonly config: TallyConfig

  constructor(config: TallyConfig) {
    this.config = config
  }

  /** POST an envelope to Tally and return its answer as text. */
  async post(xml: string): Promise<string> {
    if (!this.config.url) throw new TallyError('TALLY_URL isn’t set on the server, so there is no Tally to talk to.')
    const headers: Record<string, string> = { 'Content-Type': 'text/xml; charset=utf-8' }
    if (this.config.accessClientId && this.config.accessClientSecret) {
      headers['CF-Access-Client-Id'] = this.config.accessClientId
      headers['CF-Access-Client-Secret'] = this.config.accessClientSecret
    }
    let response: Response
    try {
      response = await fetch(this.config.url, {
        method: 'POST',
        headers,
        body: xml,
        redirect: 'manual',
        signal: AbortSignal.timeout(this.config.timeoutMs ?? 30_000),
      })
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
      throw new TallyError(
        timedOut
          ? 'Tally didn’t answer in time. Is TallyPrime open with the company loaded, and is the tunnel running?'
          : 'Couldn’t reach Tally. Is the PC on, TallyPrime open, and the tunnel running?',
      )
    }
    if (response.status >= 300 && response.status < 400) {
      throw new TallyError('Cloudflare Access sent the request to its login page: check TALLY_ACCESS_CLIENT_ID and _SECRET, and that the Access policy allows that service token.')
    }
    if (!response.ok) {
      throw new TallyError(`Tally’s address answered HTTP ${response.status}. If that’s 502 or 530, the tunnel is up but TallyPrime isn’t listening.`)
    }
    return decodeBody(new Uint8Array(await response.arrayBuffer()))
  }

  async collection(query: CollectionQuery): Promise<XmlElement[]> {
    return collectionObjects(await this.post(collectionRequest({ ...query, company: query.company ?? this.config.company })))
  }

  async import(id: 'All Masters' | 'Vouchers', messages: string, company?: string): Promise<ImportResult> {
    return parseImportResult(await this.post(importRequest(id, messages, company ?? this.config.company)))
  }
}

/** Tally answers in UTF-8, or in UTF-16 with a byte-order mark when set to Unicode. */
export function decodeBody(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  return new TextDecoder('utf-8').decode(bytes)
}

// ---- Masters --------------------------------------------------------------------------------------

export type Action = 'Create' | 'Alter'

const yesNo = (value: boolean) => (value ? 'Yes' : 'No')

function nameList(name: string, aliases: readonly string[] = []): string {
  return `<NAME.LIST TYPE="String">${[name, ...aliases].map((each) => tag('NAME', each)).join('')}</NAME.LIST>`
}

export interface StockItemInput {
  name: string
  unit: string
  group?: string
  aliases?: string[]
  opening_qty?: number
  opening_rate?: number
  opening_value?: number
  /** When altering: the item's current name, if `name` renames it. */
  current_name?: string
}

export function stockItemXml(item: StockItemInput, action: Action): string {
  const opening = openingStock(item.opening_qty, item.opening_rate, item.opening_value, item.unit)
  return (
    `<STOCKITEM NAME="${esc(item.current_name ?? item.name)}" ACTION="${action}">` +
    nameList(item.name, item.aliases) +
    tag('PARENT', item.group) +
    tag('BASEUNITS', item.unit) +
    opening +
    '</STOCKITEM>'
  )
}

/** Opening quantity, rate and value. Give two of the three; the third is worked out. Stock is a debit. */
function openingStock(qty: number | undefined, rate: number | undefined, value: number | undefined, unit: string): string {
  if (qty === undefined) return ''
  const total = value ?? (rate !== undefined ? qty * rate : undefined)
  const per = rate ?? (value !== undefined && qty !== 0 ? value / qty : undefined)
  return (
    tag('OPENINGBALANCE', `${quantity(qty)} ${unit}`) +
    (per !== undefined ? tag('OPENINGRATE', `${money(per)}/${unit}`) : '') +
    (total !== undefined ? tag('OPENINGVALUE', money(-total)) : '')
  )
}

export interface LedgerInput {
  name: string
  group: string
  aliases?: string[]
  opening_balance?: number
  opening_side?: 'Dr' | 'Cr'
  /** Track bills (invoices) one by one: for customers and suppliers. */
  bill_wise?: boolean
  current_name?: string
}

export function ledgerXml(ledger: LedgerInput, action: Action): string {
  return (
    `<LEDGER NAME="${esc(ledger.current_name ?? ledger.name)}" ACTION="${action}">` +
    nameList(ledger.name, ledger.aliases) +
    tag('PARENT', ledger.group) +
    (ledger.opening_balance !== undefined ? tag('OPENINGBALANCE', money(signed(ledger.opening_balance, ledger.opening_side ?? 'Dr'))) : '') +
    (ledger.bill_wise !== undefined ? tag('ISBILLWISEON', yesNo(ledger.bill_wise)) : '') +
    '</LEDGER>'
  )
}

export function stockGroupXml(group: { name: string; parent?: string }, action: Action): string {
  return `<STOCKGROUP NAME="${esc(group.name)}" ACTION="${action}">${nameList(group.name)}${tag('PARENT', group.parent)}</STOCKGROUP>`
}

export function unitXml(unit: { symbol: string; formal_name?: string; decimals?: number }, action: Action): string {
  return (
    `<UNIT NAME="${esc(unit.symbol)}" ACTION="${action}">` +
    tag('NAME', unit.symbol) +
    tag('ORIGINALNAME', unit.formal_name) +
    '<ISSIMPLEUNIT>Yes</ISSIMPLEUNIT>' +
    tag('DECIMALPLACES', unit.decimals ?? 0) +
    '</UNIT>'
  )
}

// ---- Vouchers -------------------------------------------------------------------------------------

/** Which way goods move, and so which side each line is on. */
export type Flow = 'outward' | 'inward'

export const VOUCHER_KINDS = {
  sales: { type: 'Sales', flow: 'outward' },
  purchase: { type: 'Purchase', flow: 'inward' },
  credit_note: { type: 'Credit Note', flow: 'inward' },
  debit_note: { type: 'Debit Note', flow: 'outward' },
} as const satisfies Record<string, { type: string; flow: Flow }>

export type VoucherKind = keyof typeof VOUCHER_KINDS

export interface ItemLine {
  item: string
  qty: number
  /** The item's unit. Looked up from Tally by the tool when left out. */
  unit: string
  rate?: number
  amount?: number
  godown?: string
  batch?: string
  discount_percent?: number
}

/** A line's amount, worked out from qty × rate (less any discount) when not given. */
export function lineAmount(line: Pick<ItemLine, 'qty' | 'rate' | 'amount' | 'discount_percent'>): number {
  if (line.amount !== undefined) return Math.round(line.amount * 100) / 100
  if (line.rate === undefined) throw new TallyError('Each line needs a rate or an amount.')
  const gross = line.qty * line.rate
  return Math.round(gross * (1 - (line.discount_percent ?? 0) / 100) * 100) / 100
}

function lineRate(line: ItemLine, amount: number): number {
  return line.rate ?? (line.qty !== 0 ? amount / line.qty : 0)
}

function ledgerEntry(list: string, ledger: string, amount: number, party = false): string {
  return (
    `<${list}>` +
    tag('LEDGERNAME', ledger) +
    `<ISDEEMEDPOSITIVE>${yesNo(amount < 0)}</ISDEEMEDPOSITIVE>` +
    (party ? '<ISPARTYLEDGER>Yes</ISPARTYLEDGER>' : '') +
    `<AMOUNT>${money(amount)}</AMOUNT>` +
    `</${list}>`
  )
}

/** The batch and godown block, only when one was named (otherwise Tally uses its defaults). */
function batchAllocation(line: ItemLine, signedAmount: number, qty: string): string {
  if (!line.godown && !line.batch) return ''
  return (
    '<BATCHALLOCATIONS.LIST>' +
    tag('GODOWNNAME', line.godown ?? 'Main Location') +
    tag('BATCHNAME', line.batch ?? 'Primary Batch') +
    `<AMOUNT>${money(signedAmount)}</AMOUNT>` +
    tag('ACTUALQTY', qty) +
    tag('BILLEDQTY', qty) +
    '</BATCHALLOCATIONS.LIST>'
  )
}

export interface InvoiceInput {
  kind: VoucherKind
  /** A custom voucher type of the same kind ("Sales GST"), if not the default one. */
  voucher_type?: string
  date: string
  party: string
  /** The sales or purchase ledger the items post to. */
  ledger: string
  items: ItemLine[]
  /** Tax, freight, discount, round-off: positive adds to the bill, negative takes off. */
  other_ledgers?: { ledger: string; amount: number }[]
  number?: string
  reference?: string
  narration?: string
}

/** A sales, purchase, credit or debit note voucher in item-invoice mode, and its total. */
export function invoiceXml(input: InvoiceInput): { xml: string; total: number } {
  if (input.items.length === 0) throw new TallyError('An invoice needs at least one item.')
  const { type, flow } = VOUCHER_KINDS[input.kind]
  // Outward (sales): items and charges are credits, the party a debit. Inward (purchase): the reverse.
  const sign = flow === 'outward' ? 1 : -1
  const voucherType = input.voucher_type ?? type
  let total = 0

  const inventory = input.items
    .map((line) => {
      const amount = lineAmount(line)
      total += amount
      const qty = `${quantity(line.qty)} ${line.unit}`
      const value = sign * amount
      return (
        '<ALLINVENTORYENTRIES.LIST>' +
        tag('STOCKITEMNAME', line.item) +
        `<ISDEEMEDPOSITIVE>${yesNo(value < 0)}</ISDEEMEDPOSITIVE>` +
        tag('RATE', `${money(lineRate(line, amount))}/${line.unit}`) +
        (line.discount_percent ? tag('DISCOUNT', line.discount_percent) : '') +
        `<AMOUNT>${money(value)}</AMOUNT>` +
        tag('ACTUALQTY', qty) +
        tag('BILLEDQTY', qty) +
        batchAllocation(line, value, qty) +
        ledgerEntry('ACCOUNTINGALLOCATIONS.LIST', input.ledger, value) +
        '</ALLINVENTORYENTRIES.LIST>'
      )
    })
    .join('')

  const others = (input.other_ledgers ?? [])
    .map((entry) => {
      total += entry.amount
      return ledgerEntry('LEDGERENTRIES.LIST', entry.ledger, sign * entry.amount)
    })
    .join('')

  total = Math.round(total * 100) / 100
  const party = ledgerEntry('LEDGERENTRIES.LIST', input.party, -sign * total, true)
  const date = tallyDate(input.date)

  const xml =
    `<VOUCHER VCHTYPE="${esc(voucherType)}" ACTION="Create" OBJVIEW="Invoice Voucher View">` +
    `<DATE>${date}</DATE><EFFECTIVEDATE>${date}</EFFECTIVEDATE>` +
    tag('VOUCHERTYPENAME', voucherType) +
    tag('VOUCHERNUMBER', input.number) +
    tag('REFERENCE', input.reference) +
    tag('PARTYLEDGERNAME', input.party) +
    tag('PARTYNAME', input.party) +
    '<PERSISTEDVIEW>Invoice Voucher View</PERSISTEDVIEW><ISINVOICE>Yes</ISINVOICE>' +
    tag('NARRATION', input.narration) +
    party +
    others +
    inventory +
    '</VOUCHER>'
  return { xml, total }
}

export interface JournalLine {
  ledger: string
  debit?: number
  credit?: number
}

export interface AccountingInput {
  voucher_type: string
  date: string
  entries: JournalLine[]
  number?: string
  narration?: string
}

/** A payment, receipt, contra or journal: ledger lines whose debits equal their credits. */
export function accountingXml(input: AccountingInput): { xml: string; total: number } {
  if (input.entries.length < 2) throw new TallyError('A voucher needs at least two ledger lines.')
  let debits = 0
  let credits = 0
  const lines = input.entries
    .map((entry, index) => {
      const debit = entry.debit ?? 0
      const credit = entry.credit ?? 0
      if ((debit > 0) === (credit > 0)) throw new TallyError(`Line ${index + 1} (${entry.ledger}) needs a debit or a credit, not both or neither.`)
      debits += debit
      credits += credit
      return ledgerEntry('ALLLEDGERENTRIES.LIST', entry.ledger, debit > 0 ? -debit : credit)
    })
    .join('')
  if (Math.abs(debits - credits) >= 0.005) {
    throw new TallyError(`Debits (${money(debits)}) and credits (${money(credits)}) must be equal.`)
  }
  const date = tallyDate(input.date)
  const xml =
    `<VOUCHER VCHTYPE="${esc(input.voucher_type)}" ACTION="Create" OBJVIEW="Accounting Voucher View">` +
    `<DATE>${date}</DATE><EFFECTIVEDATE>${date}</EFFECTIVEDATE>` +
    tag('VOUCHERTYPENAME', input.voucher_type) +
    tag('VOUCHERNUMBER', input.number) +
    tag('NARRATION', input.narration) +
    lines +
    '</VOUCHER>'
  return { xml, total: Math.round(debits * 100) / 100 }
}

export interface StockJournalInput {
  date: string
  voucher_type?: string
  /** Stock coming in: production, a count that found more, a transfer's destination. */
  add?: ItemLine[]
  /** Stock going out: consumption, wastage, a count that found less, a transfer's source. */
  remove?: ItemLine[]
  number?: string
  narration?: string
}

/** A stock journal: quantities in and out, with no party and no ledger. */
export function stockJournalXml(input: StockJournalInput): { xml: string } {
  const add = input.add ?? []
  const remove = input.remove ?? []
  if (add.length + remove.length === 0) throw new TallyError('A stock journal needs at least one line to add or remove.')
  const entries = (lines: ItemLine[], list: string, sign: number) =>
    lines
      .map((line) => {
        const amount = line.rate === undefined && line.amount === undefined ? 0 : lineAmount(line)
        const qty = `${quantity(line.qty)} ${line.unit}`
        const value = sign * amount
        return (
          `<${list}>` +
          tag('STOCKITEMNAME', line.item) +
          `<ISDEEMEDPOSITIVE>${yesNo(sign < 0)}</ISDEEMEDPOSITIVE>` +
          (amount ? tag('RATE', `${money(lineRate(line, amount))}/${line.unit}`) : '') +
          `<AMOUNT>${money(value)}</AMOUNT>` +
          tag('ACTUALQTY', qty) +
          tag('BILLEDQTY', qty) +
          batchAllocation(line, value, qty) +
          `</${list}>`
        )
      })
      .join('')
  const voucherType = input.voucher_type ?? 'Stock Journal'
  const date = tallyDate(input.date)
  const xml =
    `<VOUCHER VCHTYPE="${esc(voucherType)}" ACTION="Create" OBJVIEW="Consumption Voucher View">` +
    `<DATE>${date}</DATE><EFFECTIVEDATE>${date}</EFFECTIVEDATE>` +
    tag('VOUCHERTYPENAME', voucherType) +
    tag('VOUCHERNUMBER', input.number) +
    tag('NARRATION', input.narration) +
    entries(add, 'INVENTORYENTRIESIN.LIST', -1) +
    entries(remove, 'INVENTORYENTRIESOUT.LIST', 1) +
    '</VOUCHER>'
  return { xml }
}

// ---- Reading back ---------------------------------------------------------------------------------

/** An object's name: its NAME attribute, or its first NAME child. */
export const nameOf = (element: XmlElement): string => element.attrs.NAME ?? element.attrs.name ?? textOf(element, 'NAME')

export function stockItemRow(element: XmlElement) {
  const closing = parseQuantity(textOf(element, 'CLOSINGBALANCE'))
  const opening = parseQuantity(textOf(element, 'OPENINGBALANCE'))
  // Stock value is a debit (negative in XML); give it the sign of the quantity instead.
  const value = (raw: string, qty: number | undefined) => {
    const parsed = num(raw)
    return parsed === null ? null : Math.abs(parsed) * ((qty ?? 0) < 0 ? -1 : 1)
  }
  return {
    name: nameOf(element),
    group: textOf(element, 'PARENT') || null,
    unit: textOf(element, 'BASEUNITS') || closing?.unit || null,
    closing_qty: closing?.qty ?? 0,
    closing_value: value(textOf(element, 'CLOSINGVALUE'), closing?.qty) ?? 0,
    closing_rate: num(textOf(element, 'CLOSINGRATE')),
    opening_qty: opening?.qty ?? 0,
    opening_value: value(textOf(element, 'OPENINGVALUE'), opening?.qty) ?? 0,
  }
}

export function ledgerRow(element: XmlElement) {
  return {
    name: nameOf(element),
    group: textOf(element, 'PARENT') || null,
    opening: drCr(textOf(element, 'OPENINGBALANCE')) ?? { amount: 0, side: 'Dr' as const },
    closing: drCr(textOf(element, 'CLOSINGBALANCE')) ?? { amount: 0, side: 'Dr' as const },
  }
}

/** A voucher as the model needs it: header, ledger lines in Dr/Cr, item lines with quantities. */
export function voucherRow(element: XmlElement) {
  const json = toJson(element) as Record<string, unknown>
  const list = (key: string) => (Array.isArray(json[key]) ? (json[key] as Record<string, unknown>[]) : [])
  const ledgers = [...list('allledgerentries'), ...list('ledgerentries')]
    .filter((entry) => typeof entry.ledgername === 'string')
    .map((entry) => ({ ledger: entry.ledgername as string, ...drCr(String(entry.amount ?? '')) }))
  const items = [...list('allinventoryentries'), ...list('inventoryentries'), ...list('inventoryentriesin'), ...list('inventoryentriesout')]
    .filter((entry) => typeof entry.stockitemname === 'string')
    .map((entry) => {
      const qty = parseQuantity(String(entry.billedqty ?? entry.actualqty ?? ''))
      return {
        item: entry.stockitemname as string,
        qty: qty?.qty ?? null,
        unit: qty?.unit || null,
        rate: num(String(entry.rate ?? '')),
        amount: Math.abs(num(String(entry.amount ?? '')) ?? 0),
        direction: entry.isdeemedpositive === 'Yes' ? 'in' : 'out',
      }
    })
  const total = ledgers.filter((line) => line.side === 'Dr').reduce((sum, line) => sum + (line.amount ?? 0), 0)
  return {
    date: isoDate(String(json.date ?? '')),
    voucher_type: (json.vouchertypename as string) ?? element.attrs.VCHTYPE ?? null,
    number: (json.vouchernumber as string) ?? null,
    party: (json.partyledgername as string) ?? null,
    reference: (json.reference as string) ?? null,
    narration: (json.narration as string) ?? null,
    total: Math.round(total * 100) / 100,
    master_id: (json.masterid as string) ?? null,
    guid: (json.guid as string) ?? null,
    ledgers,
    items,
  }
}
