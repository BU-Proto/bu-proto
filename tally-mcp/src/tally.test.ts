import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleBody, type McpServer } from '../../worker/mcp/protocol.ts'
import {
  accountingXml,
  collectionRequest,
  decodeBody,
  invoiceXml,
  isoDate,
  ledgerXml,
  parseImportResult,
  parseQuantity,
  stockItemRow,
  stockItemXml,
  stockJournalXml,
  TallyClient,
  voucherRow,
} from './tally.ts'
import { isWrite, runTool, toolList } from './tools.ts'
import { find, findAll, parseXml, textOf, toJson } from './xml.ts'

// ---- XML ------------------------------------------------------------------------------------------

test('parses Tally’s XML, forgiving control characters and stray close tags', () => {
  const root = parseXml('<?xml version="1.0"?><ENVELOPE><A NAME="Tom &amp; Co">x&#4;y &lt;1&gt;</A><B/></C><D>1</D></ENVELOPE>')
  const envelope = find(root, 'ENVELOPE')!
  assert.equal(envelope.children.length, 3)
  assert.equal(find(root, 'A')!.attrs.NAME, 'Tom & Co')
  assert.equal(textOf(root, 'A'), 'xy <1>')
  assert.equal(textOf(root, 'D'), '1')
})

test('toJson flattens .LIST and repeats into arrays', () => {
  const root = parseXml(
    '<V VCHTYPE="Sales"><NAME.LIST TYPE="String"><NAME>A</NAME><NAME>B</NAME></NAME.LIST>' +
      '<X.LIST><L>1</L><M>2</M></X.LIST><X.LIST><L>3</L><M>4</M></X.LIST><EMPTY></EMPTY><P TYPE="String">p</P></V>',
  )
  assert.deepEqual(toJson(find(root, 'V')!), { vchtype: 'Sales', name: ['A', 'B'], x: [{ l: '1', m: '2' }, { l: '3', m: '4' }], p: 'p' })
})

test('reads dates, quantities and UTF-16 answers', () => {
  assert.equal(isoDate('20240401'), '2024-04-01')
  assert.equal(isoDate('1-Apr-2024'), '2024-04-01')
  assert.equal(isoDate('15-Dec-25'), '2025-12-15')
  assert.deepEqual(parseQuantity(' 1,250.5 Nos'), { qty: 1250.5, unit: 'Nos' })
  assert.deepEqual(parseQuantity('-3 Kgs'), { qty: -3, unit: 'Kgs' })
  assert.equal(parseQuantity(''), null)
  const utf16 = new Uint8Array([0xff, 0xfe, ...[...'<A>é</A>'].flatMap((char) => [char.charCodeAt(0), 0])])
  assert.equal(decodeBody(utf16), '<A>é</A>')
})

// ---- What we send ---------------------------------------------------------------------------------

test('a collection request names the company, period and filter', () => {
  const xml = collectionRequest({ type: 'StockItem', fetch: ['Name', 'Parent'], company: 'Acme & Sons', from: '2024-04-01', to: '2025-03-31', filter: '$Parent = "Raw"' })
  assert.match(xml, /<SVCURRENTCOMPANY>Acme &amp; Sons<\/SVCURRENTCOMPANY>/)
  assert.match(xml, /<SVFROMDATE>20240401<\/SVFROMDATE><SVTODATE>20250331<\/SVTODATE>/)
  assert.match(xml, /<TYPE>StockItem<\/TYPE><FETCH>Name, Parent<\/FETCH><FILTERS>McpFilter<\/FILTERS><\/COLLECTION>/)
  assert.match(xml, /<SYSTEM TYPE="Formulae" NAME="McpFilter">\$Parent = &quot;Raw&quot;<\/SYSTEM>/)
  parseXml(xml) // well formed enough to read back
})

test('masters: stock items with opening stock as a debit, ledgers with Dr negative', () => {
  const item = stockItemXml({ name: 'Widget', unit: 'Nos', group: 'Finished', opening_qty: 10, opening_rate: 25 }, 'Create')
  assert.match(item, /^<STOCKITEM NAME="Widget" ACTION="Create">/)
  assert.match(item, /<OPENINGBALANCE>10 Nos<\/OPENINGBALANCE><OPENINGRATE>25.00\/Nos<\/OPENINGRATE><OPENINGVALUE>-250.00<\/OPENINGVALUE>/)
  const renamed = stockItemXml({ name: 'Widget Pro', current_name: 'Widget', unit: 'Nos' }, 'Alter')
  assert.match(renamed, /NAME="Widget" ACTION="Alter"><NAME.LIST TYPE="String"><NAME>Widget Pro<\/NAME>/)
  assert.match(ledgerXml({ name: 'Acme', group: 'Sundry Debtors', opening_balance: 500, opening_side: 'Dr' }, 'Create'), /<OPENINGBALANCE>-500.00<\/OPENINGBALANCE>/)
  assert.match(ledgerXml({ name: 'Supplier', group: 'Sundry Creditors', opening_balance: 500, opening_side: 'Cr' }, 'Create'), /<OPENINGBALANCE>500.00<\/OPENINGBALANCE>/)
})

/** The signed amounts of every element with this name, in order. */
const amounts = (xml: string, list: string) =>
  findAll(parseXml(xml), list).map((element) => ({ ledger: textOf(element, 'STOCKITEMNAME') || textOf(element, 'LEDGERNAME'), amount: Number(element.children.find((child) => child.name === 'AMOUNT')!.text), positive: textOf(element, 'ISDEEMEDPOSITIVE') }))

test('a sales invoice credits items and charges and debits the party the total', () => {
  const { xml, total } = invoiceXml({
    kind: 'sales',
    date: '2025-06-30',
    party: 'Acme',
    ledger: 'Sales Account',
    items: [
      { item: 'Widget', qty: 3, unit: 'Nos', rate: 100 },
      { item: 'Bolt', qty: 2.5, unit: 'Kgs', amount: 40, godown: 'Store' },
    ],
    other_ledgers: [
      { ledger: 'Output GST', amount: 61.2 },
      { ledger: 'Discount', amount: -1.2 },
    ],
    narration: 'Order #7',
  })
  assert.equal(total, 400)
  assert.match(xml, /^<VOUCHER VCHTYPE="Sales" ACTION="Create" OBJVIEW="Invoice Voucher View"><DATE>20250630<\/DATE>/)
  assert.deepEqual(amounts(xml, 'LEDGERENTRIES.LIST'), [
    { ledger: 'Acme', amount: -400, positive: 'Yes' },
    { ledger: 'Output GST', amount: 61.2, positive: 'No' },
    { ledger: 'Discount', amount: -1.2, positive: 'Yes' },
  ])
  assert.deepEqual(amounts(xml, 'ALLINVENTORYENTRIES.LIST'), [
    { ledger: 'Widget', amount: 300, positive: 'No' },
    { ledger: 'Bolt', amount: 40, positive: 'No' },
  ])
  assert.match(xml, /<RATE>16.00\/Kgs<\/RATE><AMOUNT>40.00<\/AMOUNT><ACTUALQTY>2.5 Kgs<\/ACTUALQTY><BILLEDQTY>2.5 Kgs<\/BILLEDQTY><BATCHALLOCATIONS.LIST><GODOWNNAME>Store<\/GODOWNNAME>/)
  // The voucher balances: every ledger line, items' allocations included, sums to zero.
  const all = [...amounts(xml, 'LEDGERENTRIES.LIST'), ...amounts(xml, 'ACCOUNTINGALLOCATIONS.LIST')]
  assert.equal(Math.round(all.reduce((sum, line) => sum + line.amount, 0) * 100), 0)
})

test('a purchase is the mirror image', () => {
  const { xml, total } = invoiceXml({ kind: 'purchase', date: '2025-06-30', party: 'Supplier', ledger: 'Purchase Account', items: [{ item: 'Widget', qty: 10, unit: 'Nos', rate: 9.995, discount_percent: 10 }] })
  assert.equal(total, 89.96)
  assert.deepEqual(amounts(xml, 'LEDGERENTRIES.LIST'), [{ ledger: 'Supplier', amount: 89.96, positive: 'No' }])
  assert.deepEqual(amounts(xml, 'ALLINVENTORYENTRIES.LIST'), [{ ledger: 'Widget', amount: -89.96, positive: 'Yes' }])
  assert.match(xml, /<DISCOUNT>10<\/DISCOUNT>/)
})

test('an accounting voucher must balance', () => {
  const { xml, total } = accountingXml({ voucher_type: 'Receipt', date: '2025-07-01', entries: [{ ledger: 'Bank', debit: 500 }, { ledger: 'Acme', credit: 500 }] })
  assert.equal(total, 500)
  assert.deepEqual(amounts(xml, 'ALLLEDGERENTRIES.LIST'), [
    { ledger: 'Bank', amount: -500, positive: 'Yes' },
    { ledger: 'Acme', amount: 500, positive: 'No' },
  ])
  assert.throws(() => accountingXml({ voucher_type: 'Journal', date: '2025-07-01', entries: [{ ledger: 'A', debit: 5 }, { ledger: 'B', credit: 4 }] }), /must be equal/)
  assert.throws(() => accountingXml({ voucher_type: 'Journal', date: '2025-07-01', entries: [{ ledger: 'A', debit: 5, credit: 5 }, { ledger: 'B', credit: 4 }] }), /not both/)
})

test('a stock journal adds in and takes out', () => {
  const { xml } = stockJournalXml({ date: '2025-07-01', add: [{ item: 'Widget', qty: 5, unit: 'Nos', rate: 10 }], remove: [{ item: 'Bolt', qty: 1, unit: 'Kgs' }] })
  assert.deepEqual(amounts(xml, 'INVENTORYENTRIESIN.LIST'), [{ ledger: 'Widget', amount: -50, positive: 'Yes' }])
  assert.deepEqual(amounts(xml, 'INVENTORYENTRIESOUT.LIST'), [{ ledger: 'Bolt', amount: 0, positive: 'No' }])
  assert.match(xml, /<ACTUALQTY>1 Kgs<\/ACTUALQTY>/)
})

// ---- What comes back ------------------------------------------------------------------------------

test('reads import results in both shapes', () => {
  const prime = parseImportResult(
    '<ENVELOPE><HEADER><VERSION>1</VERSION><STATUS>1</STATUS></HEADER><BODY><DATA><IMPORTRESULT><CREATED>2</CREATED><ALTERED>0</ALTERED><DELETED>0</DELETED><LASTVCHID>42</LASTVCHID><IGNORED>0</IGNORED><ERRORS>0</ERRORS><CANCELLED>0</CANCELLED><EXCEPTIONS>0</EXCEPTIONS></IMPORTRESULT></DATA></BODY></ENVELOPE>',
  )
  assert.deepEqual(prime, { created: 2, altered: 0, deleted: 0, ignored: 0, errors: 0, exceptions: 0, cancelled: 0, lastVoucherId: '42', messages: [] })
  const erp = parseImportResult('<RESPONSE><CREATED>0</CREATED><ALTERED>0</ALTERED><LASTVCHID>0</LASTVCHID><ERRORS>1</ERRORS><LINEERROR>Ledger &apos;Acme&apos; does not exist!</LINEERROR></RESPONSE>')
  assert.equal(erp.errors, 1)
  assert.deepEqual(erp.messages, ["Ledger 'Acme' does not exist!"])
  assert.throws(() => parseImportResult('<RESPONSE>Unknown Request, cannot be processed</RESPONSE>'), /Unknown Request/)
})

test('reads stock items and vouchers into plain rows', () => {
  const item = find(
    parseXml('<STOCKITEM NAME="Widget"><PARENT TYPE="String">Finished</PARENT><BASEUNITS>Nos</BASEUNITS><CLOSINGBALANCE TYPE="Quantity"> 12 Nos</CLOSINGBALANCE><CLOSINGVALUE>-1200.00</CLOSINGVALUE><CLOSINGRATE>100.00/Nos</CLOSINGRATE></STOCKITEM>'),
    'STOCKITEM',
  )!
  assert.deepEqual(stockItemRow(item), { name: 'Widget', group: 'Finished', unit: 'Nos', closing_qty: 12, closing_value: 1200, closing_rate: 100, opening_qty: 0, opening_value: 0 })

  const voucher = find(
    parseXml(
      '<VOUCHER VCHTYPE="Sales"><DATE>20250630</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>7</VOUCHERNUMBER><PARTYLEDGERNAME>Acme</PARTYLEDGERNAME>' +
        '<LEDGERENTRIES.LIST><LEDGERNAME>Acme</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-300.00</AMOUNT></LEDGERENTRIES.LIST>' +
        '<ALLINVENTORYENTRIES.LIST><STOCKITEMNAME>Widget</STOCKITEMNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><RATE>100.00/Nos</RATE><AMOUNT>300.00</AMOUNT><BILLEDQTY> 3 Nos</BILLEDQTY>' +
        '<ACCOUNTINGALLOCATIONS.LIST><LEDGERNAME>Sales Account</LEDGERNAME><AMOUNT>300.00</AMOUNT></ACCOUNTINGALLOCATIONS.LIST></ALLINVENTORYENTRIES.LIST></VOUCHER>',
    ),
    'VOUCHER',
  )!
  const row = voucherRow(voucher)
  assert.equal(row.date, '2025-06-30')
  assert.equal(row.total, 300)
  assert.deepEqual(row.ledgers, [{ ledger: 'Acme', amount: 300, side: 'Dr' }])
  assert.deepEqual(row.items, [{ item: 'Widget', qty: 3, unit: 'Nos', rate: 100, amount: 300, direction: 'out' }])
})

// ---- Through MCP, against a fake Tally ------------------------------------------------------------

/** Answers like Tally would: a stock item list for exports, and counts for imports. Records what it got. */
function fakeTally() {
  const sent: string[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const body = String(init.body)
    sent.push(body)
    const headers = new Headers(init.headers)
    assert.equal(headers.get('CF-Access-Client-Id'), 'id')
    if (body.includes('<TALLYREQUEST>Export</TALLYREQUEST>')) {
      return new Response('<ENVELOPE><BODY><DATA><COLLECTION><STOCKITEM NAME="Widget"><BASEUNITS>Nos</BASEUNITS><CLOSINGBALANCE> 5 Nos</CLOSINGBALANCE></STOCKITEM></COLLECTION></DATA></BODY></ENVELOPE>')
    }
    if (body.includes('Nobody')) return new Response('<RESPONSE><CREATED>0</CREATED><ERRORS>1</ERRORS><LINEERROR>Ledger &apos;Nobody&apos; does not exist!</LINEERROR></RESPONSE>')
    return new Response('<ENVELOPE><HEADER><STATUS>1</STATUS></HEADER><BODY><DATA><IMPORTRESULT><CREATED>1</CREATED><ERRORS>0</ERRORS></IMPORTRESULT></DATA></BODY></ENVELOPE>')
  }) as typeof fetch
  return { sent, restore: () => (globalThis.fetch = original) }
}

const tally = new TallyClient({ url: 'https://tally.example.com', accessClientId: 'id', accessClientSecret: 'secret', company: 'Acme' })

const server = (readOnly = false): McpServer => ({
  info: { name: 'tally', title: 'TallyPrime', version: '1.0.0' },
  instructions: '',
  tools: toolList(readOnly),
  call: (name, args) => runTool(name, args, tally),
})

const call = async (name: string, args: Record<string, unknown>) => {
  const { body } = await handleBody(server(), JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }))
  const result = (body as { result: { content: { text: string }[]; isError?: boolean } }).result
  return { text: result.content[0].text, isError: result.isError === true }
}

test('tools/list: every tool has a schema, and read-only lists only reads', () => {
  const all = toolList(false)
  const reads = toolList(true)
  assert.ok(all.length > reads.length && reads.length > 0)
  for (const tool of all) assert.equal(tool.inputSchema.type, 'object')
  for (const tool of reads) assert.equal(isWrite(tool.name), false)
  assert.equal(isWrite('tally_create_invoice'), true)
})

test('posting an invoice looks up units, sends one import, and reports it', async () => {
  const fake = fakeTally()
  try {
    const result = await call('tally_create_invoice', { kind: 'sales', date: '2025-06-30', party: 'Acme', ledger: 'Sales Account', items: [{ item: 'widget', qty: 2, rate: 50 }] })
    assert.equal(result.isError, false, result.text)
    assert.deepEqual(JSON.parse(result.text), { voucher_type: 'Sales', total: 100, ok: true, created: 1, altered: 0, deleted: 0, ignored: 0, errors: 0, exceptions: 0, cancelled: 0 })
    assert.equal(fake.sent.length, 2)
    assert.match(fake.sent[1], /<SVCURRENTCOMPANY>Acme<\/SVCURRENTCOMPANY>/)
    assert.match(fake.sent[1], /<BILLEDQTY>2 Nos<\/BILLEDQTY>/)
  } finally {
    fake.restore()
  }
})

test('a Tally refusal, an unknown item and bad arguments come back as errors the model can fix', async () => {
  const fake = fakeTally()
  try {
    const refused = await call('tally_create_accounting_voucher', { voucher_type: 'Receipt', date: '2025-07-01', entries: [{ ledger: 'Bank', debit: 5 }, { ledger: 'Nobody', credit: 5 }] })
    assert.equal(refused.isError, true)
    assert.match(refused.text, /Nobody' does not exist/)

    const unknown = await call('tally_create_stock_journal', { date: '2025-07-01', add: [{ item: 'Gadget', qty: 1 }] })
    assert.equal(unknown.isError, true)
    assert.match(unknown.text, /no stock item named "Gadget"/)

    const bad = await call('tally_create_invoice', { kind: 'gift', date: '30/06/2025' })
    assert.equal(bad.isError, true)
    assert.match(bad.text, /kind/)
    assert.match(bad.text, /date/)
  } finally {
    fake.restore()
  }
})

test('a dry run sends nothing', async () => {
  const fake = fakeTally()
  try {
    const result = await call('tally_create_ledgers', { ledgers: [{ name: 'Acme', group: 'Sundry Debtors' }], dry_run: true })
    assert.equal(fake.sent.length, 0)
    assert.match(JSON.parse(result.text).xml, /<LEDGER NAME="Acme" ACTION="Create">/)
  } finally {
    fake.restore()
  }
})

test('list_stock_items reads the collection', async () => {
  const fake = fakeTally()
  try {
    const result = JSON.parse((await call('tally_list_stock_items', { search: 'wid' })).text)
    assert.equal(result.total, 1)
    assert.equal(result.items[0].closing_qty, 5)
  } finally {
    fake.restore()
  }
})
