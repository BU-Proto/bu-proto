import type { ConsentDescription } from '@cloudflare/workers-oauth-provider'

// The page an OAuth client (claude.ai, or Claude Code signing in) opens to connect: who is asking,
// where access goes, and a box for an access key. Everything from the client is escaped: a
// registering client picks its own name.

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

const STYLE = `
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1115;color:#e8e9ec;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  main{width:min(440px,calc(100vw - 32px));background:#181b21;border:1px solid #2a2e36;border-radius:16px;padding:28px}
  h1{font-size:20px;margin:0 0 12px}
  p{margin:0 0 14px;color:#b9bcc4}
  strong{color:#fff}
  .warn{background:#3a2a12;border:1px solid #6b4a17;color:#f3d29b;border-radius:10px;padding:10px 12px}
  label{display:block;font-size:14px;margin:18px 0 6px;color:#e8e9ec}
  input[type=password]{width:100%;padding:11px 12px;border-radius:10px;border:1px solid #3a3f49;background:#0f1115;color:#fff;font:inherit}
  input[type=password]:focus{outline:2px solid #5b8def;border-color:transparent}
  .hint{font-size:13px;color:#8b8f99;margin-top:6px}
  .row{display:flex;flex-direction:row-reverse;gap:10px;margin-top:22px}
  button{flex:1;padding:11px;border-radius:10px;border:1px solid #3a3f49;background:#232730;color:#e8e9ec;font:inherit;cursor:pointer}
  button.primary{background:#5b8def;border-color:#5b8def;color:#fff;font-weight:600}
`

const page = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(title)}</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`

export function consentPage(details: ConsentDescription, handle: string): string {
  const name = escape(details.clientName)
  const origin = details.clientDomain ? `Published by <strong>${escape(details.clientDomain)}</strong>.` : 'This app registered itself, so its name isn’t verified.'
  return page(
    `Connect ${details.clientName} to Tally`,
    `<h1>Connect <strong>${name}</strong> to Tally</h1>
<p>${origin} Access will be sent to <strong>${escape(details.redirectHost)}</strong>.</p>
${details.redirectIsLoopback ? '<p class="warn"><strong>This sends access to an app on this computer.</strong> Continue only if you just started connecting from it.</p>' : ''}
<p>With a read-and-write key it can read stock, ledgers and vouchers, and post to Tally. With a read-only key it can only read.</p>
<form method="post">
  <input type="hidden" name="handle" value="${escape(handle)}">
  <label for="key">Access key</label>
  <input id="key" name="key" type="password" autocomplete="off" spellcheck="false" autofocus>
  <p class="hint">One of the keys set on this server (MCP_TOKENS or MCP_READONLY_TOKENS).</p>
  <!-- Allow first, so Enter in the key box allows; row-reverse still shows it on the right. -->
  <div class="row"><button class="primary" name="decision" value="approve">Allow</button><button name="decision" value="deny">Cancel</button></div>
</form>`,
  )
}

export function errorPage(message: string, canGoBack = false): string {
  return page('Tally', `<h1>Couldn’t connect</h1><p>${escape(message)}</p>${canGoBack ? '<p class="hint">Use your browser’s Back button to try again.</p>' : ''}`)
}
