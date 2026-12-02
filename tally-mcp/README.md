# Tally MCP

TallyPrime as a remote [MCP](https://modelcontextprotocol.io) server, so Claude (claude.ai, Claude Desktop, Claude Code) and our own agents can read and post to Tally: stock quantities and values, ledgers and balances, sales and purchase invoices, payments and receipts, and stock adjustments.

It's a Cloudflare Worker of its own (separate from the Proto site in this repo). It reaches TallyPrime through a Cloudflare Tunnel on the PC that runs Tally:

```
claude.ai / Claude Code / agents
        │  MCP over HTTPS (OAuth, or an access key as a Bearer token)
        ▼
tally-mcp Worker  (https://tally-mcp.<subdomain>.workers.dev/mcp)
        │  Tally XML over HTTPS, with a Cloudflare Access service token
        ▼
Cloudflare Tunnel  (https://tally.<your-domain>)
        │
        ▼
TallyPrime on the office PC  (http://localhost:9000)
```

## Tools

| Tool | What it does |
| --- | --- |
| `tally_list_companies` | Companies open in Tally. Also the quickest check that Tally is reachable |
| `tally_list_stock_items` | Items with unit, group, opening and closing quantity and value (optionally for a period) |
| `tally_list_ledgers` | Ledgers with group and opening/closing balance as amount + Dr/Cr |
| `tally_list_masters` | Units, stock groups, categories, godowns, account groups, voucher types, cost centres, currencies |
| `tally_list_vouchers` | Vouchers in a date range, with every ledger line and item line |
| `tally_query_collection` | Any TDL collection with the fields you name (advanced read) |
| `tally_create_stock_items` | Create or alter items, with optional opening quantity and rate/value (up to 500 at once) |
| `tally_create_ledgers` | Create or alter ledgers, with optional opening balance (up to 500 at once) |
| `tally_create_stock_groups`, `tally_create_units` | Create stock groups and units |
| `tally_create_invoice` | Sales, purchase, credit note or debit note with item lines (qty × rate or amount), plus tax, freight and discount ledgers |
| `tally_create_accounting_voucher` | Payment, receipt, contra or journal (debits must equal credits) |
| `tally_create_stock_journal` | Add or remove quantities with no party: counts, consumption, production, wastage |
| `tally_import_xml` | Raw Tally XML, as a last resort (can delete) |

Every write takes `dry_run: true`, which returns the XML without sending it. Item lines can leave out `unit`; the server uses the item's base unit from Tally and refuses items that don't exist. Writes report what Tally created and anything it refused (`ok: false` with `tally_said`).

## Setup

### 1. Turn on TallyPrime's server (on the Tally PC)

In TallyPrime: **F1 (Help) → Settings → Connectivity → Client/Server configuration**. Set **TallyPrime acts as** to *Both* (or *Server*) and **Port** to `9000`, then restart TallyPrime. Check it by opening `http://localhost:9000` in a browser on that PC: it answers *TallyPrime Server is Running*.

TallyPrime must stay open with the company loaded for the server to work.

### 2. Put a Cloudflare Tunnel in front of it (on the Tally PC)

In the Cloudflare dashboard: **Zero Trust → Networks → Tunnels → Create a tunnel** (Cloudflared). Install the Windows connector with the command it shows. Then add a **public hostname**, for example `tally.example.com`, with service **HTTP** `localhost:9000`. Use a domain you have on Cloudflare.

### 3. Lock the tunnel down with Cloudflare Access

Without this, anyone who finds the hostname can read and write your books.

1. **Zero Trust → Access → Service auth → Service Tokens → Create**. Keep the Client ID and Client Secret.
2. **Zero Trust → Access → Applications → Add an application → Self-hosted**, for `tally.example.com`. Add a policy with action **Service Auth** that includes that service token.

Opening `https://tally.example.com` in a browser should now show a Cloudflare login, not Tally.

### 4. Deploy the Worker

From the repo root, after `npm install`:

```bash
npx wrangler secret put TALLY_URL -c tally-mcp/wrangler.jsonc
```

That one is `https://tally.example.com`. Then set the service token:

```bash
npx wrangler secret put TALLY_ACCESS_CLIENT_ID -c tally-mcp/wrangler.jsonc
```

```bash
npx wrangler secret put TALLY_ACCESS_CLIENT_SECRET -c tally-mcp/wrangler.jsonc
```

Make access keys (at least 32 characters each), one per person or agent, so one can be removed without the others:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Put the read-and-write ones, comma-separated, in `MCP_TOKENS`, and any read-only ones in `MCP_READONLY_TOKENS`:

```bash
npx wrangler secret put MCP_TOKENS -c tally-mcp/wrangler.jsonc
```

```bash
npx wrangler secret put MCP_READONLY_TOKENS -c tally-mcp/wrangler.jsonc
```

Deploy:

```bash
npm run tally:deploy
```

The first deploy creates the `OAUTH_KV` namespace and writes its id into `wrangler.jsonc`; commit that change. The server is then at `https://tally-mcp.<your-subdomain>.workers.dev/mcp`. If there's more than one company in Tally, set `TALLY_COMPANY` in `wrangler.jsonc` to the one tools should use by default.

### 5. Connect Claude and your agents

**claude.ai and Claude Desktop.** Settings → Connectors → **Add custom connector**. Name it Tally, and set the URL to `https://tally-mcp.<your-subdomain>.workers.dev/mcp`. Leave the OAuth fields empty. Click **Connect**: a page opens asking for an access key. Paste one and click **Allow**. A read-only key gives a read-only connection. On Team and Enterprise plans an owner adds the connector for the organization, then each person connects it.

**Claude Code**, with a key as a header:

```bash
claude mcp add --transport http tally https://tally-mcp.<your-subdomain>.workers.dev/mcp --header "Authorization: Bearer <access key>"
```

Or leave the header out and run `/mcp` in Claude Code to sign in through the same page claude.ai uses.

**Agents (Claude API, Agent SDK, any MCP client).** Point the client at the same URL and send `Authorization: Bearer <access key>`. For the Claude API's MCP connector, that's an entry in `mcp_servers` with `"type": "url"`, the URL, and the key as `authorization_token`.

## Access

- Access keys are the only way in. OAuth connections (claude.ai) are made by pasting one, and remember which key made them (by hash). Every call checks that the key is still configured, so **removing a key from `MCP_TOKENS` / `MCP_READONLY_TOKENS` cuts off every connection made with it** on the next call.
- Moving a key from `MCP_TOKENS` to `MCP_READONLY_TOKENS` makes its connections read-only at once.
- OAuth access tokens last an hour and refresh for up to 90 days. The KV namespace holds only hashes of tokens and codes, and encrypted grant data.
- The Worker reaches Tally only with the Access service token, and Tally is never exposed without Access in front of it.

## Develop

```bash
cp tally-mcp/.dev.vars.example tally-mcp/.dev.vars   # then fill in TALLY_URL and a key
npm run tally:dev                                     # http://localhost:8787/mcp
```

Run this on the Tally PC (`TALLY_URL=http://localhost:9000`), or point `TALLY_URL` at the tunnel. `npm test` runs the tests in `src/tally.test.ts`: the XML parser, the XML each write sends (signs, totals, balancing), reading Tally's answers, and tool calls against a fake Tally.

| File | What's in it |
| --- | --- |
| `src/index.ts` | The Worker: OAuth (`@cloudflare/workers-oauth-provider`), access keys, `/mcp` |
| `src/consent.ts` | The page OAuth clients open to connect |
| `src/tools.ts` | The tools, their input schemas, and the model's instructions |
| `src/tally.ts` | Tally's XML: requests, import results, masters, vouchers, reading rows back |
| `src/xml.ts` | A small, forgiving XML parser (Workers have no DOMParser) |

The MCP protocol handling is shared with the Proto portal's server (`worker/mcp/protocol.ts`).

## Tally's conventions, as this server uses them

- In Tally XML a debit is a negative amount (`ISDEEMEDPOSITIVE` Yes) and a credit a positive one. The tools take and return positive amounts with Dr/Cr, and convert.
- Sales and debit notes move stock out: items and charges are credited, the party is debited the total. Purchases and credit notes are the mirror image.
- Invoices are posted in item-invoice mode (`Invoice Voucher View`), stock journals in `Consumption Voucher View`. A godown or batch is sent only when you name one.
- Writes aren't idempotent: sending the same voucher twice posts it twice. The server's instructions tell the model to check `tally_list_vouchers` before retrying a write that may have landed.

Try it on a test company first, with `dry_run`, before letting an agent post to the live books.
