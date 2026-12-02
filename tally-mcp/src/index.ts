import { AuthorizationError, OAuthProvider, type OAuthHelpers } from '@cloudflare/workers-oauth-provider'
import { handleBody, type McpServer, type ToolResult } from '../../worker/mcp/protocol.ts'
import { consentPage, errorPage } from './consent.ts'
import { TallyClient } from './tally.ts'
import { INSTRUCTIONS, isWrite, runTool, toolList } from './tools.ts'

// TallyPrime as a remote MCP server, on Cloudflare Workers.
//
//   POST /mcp                 Streamable HTTP (stateless JSON). Needs a bearer token: either an
//                             OAuth access token (claude.ai, and any client that signs in), or one
//                             of the access keys itself (Claude Code, scripts, agent SDKs).
//   GET  /authorize           the sign-in page OAuth clients open: paste an access key, Allow
//   /oauth/token, /oauth/register, /.well-known/*   served by workers-oauth-provider
//   GET  /                    a liveness check (doesn't call Tally)
//
// Access keys are the MCP_TOKENS (read and write) and MCP_READONLY_TOKENS secrets. An OAuth grant
// remembers which key approved it, by hash, and is checked against the secrets on every call, so
// removing a key cuts off every connection made with it.
//
// Each tool call becomes an XML request to TallyPrime's HTTP server, reached through a Cloudflare
// Tunnel on the PC that runs Tally and guarded there by a Cloudflare Access service token.

export interface Env {
  /** Where Tally answers: the tunnel's hostname, e.g. https://tally.example.com. */
  TALLY_URL: string
  /** The company to use when a tool doesn't name one. Optional. */
  TALLY_COMPANY?: string
  /** A Cloudflare Access service token for the tunnel's hostname. Optional but strongly advised. */
  TALLY_ACCESS_CLIENT_ID?: string
  TALLY_ACCESS_CLIENT_SECRET?: string
  /** Comma-separated access keys that may read and write. */
  MCP_TOKENS?: string
  /** Comma-separated access keys that may only read. */
  MCP_READONLY_TOKENS?: string
  /** This server's public origin, e.g. https://tally-mcp.example.workers.dev. Defaults to the request's. */
  PUBLIC_URL?: string
  /** OAuth clients, grants and tokens (hashed), for workers-oauth-provider. */
  OAUTH_KV: KVNamespace
  /** Put there by workers-oauth-provider. */
  OAUTH_PROVIDER: OAuthHelpers
}

type Level = 'read' | 'write'

/** What a token carries: which access key stands behind it, and what it was granted. */
interface Props {
  keyHash: string
  level: Level
}

const SCOPES: Record<Level, string[]> = { read: ['tally:read'], write: ['tally:read', 'tally:write'] }

/** The biggest request body the endpoint reads: room for a 500-line invoice. */
const MAX_BODY = 2 * 1024 * 1024

/** Keys shorter than this are ignored, so a weak one can't be set by accident. */
const MIN_KEY_LENGTH = 32

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

const keysIn = (list: string | undefined) =>
  (list ?? '')
    .split(',')
    .map((key) => key.trim())
    .filter((key) => key.length >= MIN_KEY_LENGTH)

/** The access a key's hash has today: 'write', 'read', or null when no configured key matches. */
async function levelOf(env: Env, keyHash: string): Promise<Level | null> {
  for (const key of keysIn(env.MCP_TOKENS)) if ((await sha256(key)) === keyHash) return 'write'
  for (const key of keysIn(env.MCP_READONLY_TOKENS)) if ((await sha256(key)) === keyHash) return 'read'
  return null
}

const tallyFor = (env: Env) =>
  new TallyClient({
    url: env.TALLY_URL ?? '',
    company: env.TALLY_COMPANY || undefined,
    accessClientId: env.TALLY_ACCESS_CLIENT_ID,
    accessClientSecret: env.TALLY_ACCESS_CLIENT_SECRET,
  })

// ---- /mcp, once the provider has checked the token ------------------------------------------------

const mcpHandler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method !== 'POST') return json({ error: 'This MCP server answers POST only.' }, 405, { Allow: 'POST' })
    // MCP clients aren't browsers and send no Origin; a web page that tries is refused (the spec's
    // guard against DNS rebinding).
    const origin = request.headers.get('Origin')
    if (origin && origin !== new URL(request.url).origin) return json({ error: 'Cross-site request blocked.' }, 403)

    // The key behind this token must still be configured, and the token gets no more than it has now.
    const props = (ctx as ExecutionContext & { props: Props }).props
    const current = await levelOf(env, props.keyHash)
    if (!current) return json({ error: 'The access key behind this connection was removed. Connect again with a current key.' }, 401)
    const readOnly = current === 'read' || props.level === 'read'

    if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return json({ error: 'That request is too big.' }, 413)
    const raw = await request.text()
    if (raw.length > MAX_BODY) return json({ error: 'That request is too big.' }, 413)

    const tally = tallyFor(env)
    const server: McpServer = {
      info: { name: 'tally', title: 'TallyPrime', version: '1.0.0' },
      instructions: readOnly ? `${INSTRUCTIONS}\n\nThis connection is read-only: it can look at everything and change nothing.` : INSTRUCTIONS,
      tools: toolList(readOnly),
      call: (name, args): Promise<ToolResult> =>
        readOnly && isWrite(name) ? Promise.resolve({ content: [{ type: 'text', text: 'This connection is read-only.' }], isError: true }) : runTool(name, args, tally),
    }
    const { status, body } = await handleBody(server, raw)
    return status === 202 ? new Response(null, { status: 202 }) : json(body, status)
  },
}

// ---- Everything else: the sign-in page and the liveness check ------------------------------------

const html = (body: string, status = 200, headers = new Headers()) => {
  headers.set('Content-Type', 'text/html; charset=utf-8')
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'")
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Referrer-Policy', 'no-referrer')
  return new Response(body, { status, headers })
}

async function authorize(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER
  try {
    if (request.method === 'GET') {
      const authRequest = await oauth.parseAuthRequest(request)
      const details = await oauth.describeConsent(authRequest)
      const consent = await oauth.beginConsent(authRequest)
      return html(consentPage(details, consent.handle), 200, consent.headers)
    }
    if (request.method !== 'POST') return html(errorPage('That isn’t how this page is used.'), 405)

    const form = await request.formData()
    const handle = String(form.get('handle') ?? '')
    if (form.get('decision') !== 'approve') {
      const denied = await oauth.denyConsent(request, handle)
      return new Response(null, { status: 302, headers: denied.headers })
    }

    // Check the key before approving: approving uses up the page, and a typo shouldn't.
    const key = String(form.get('key') ?? '').trim()
    const keyHash = await sha256(key)
    const level = key.length >= MIN_KEY_LENGTH ? await levelOf(env, keyHash) : null
    if (!level) {
      return html(errorPage('That access key isn’t one this server knows.', true), 401)
    }

    const approved = await oauth.approveConsent(request, handle, { scope: SCOPES[level] })
    const { redirectTo } = await oauth.completeAuthorization({
      request: approved.request,
      // One grant per key and client: connecting again with the same key replaces the old grant.
      userId: keyHash.slice(0, 32),
      metadata: { level },
      scope: SCOPES[level],
      props: { keyHash, level } satisfies Props,
      revokeExistingGrants: true,
    })
    approved.headers.set('Location', redirectTo)
    return new Response(null, { status: 302, headers: approved.headers })
  } catch (error) {
    if (error instanceof AuthorizationError) {
      if (error.redirectTo) return Response.redirect(error.redirectTo, 302)
      return html(errorPage(error.description || 'This sign-in link isn’t valid. Start connecting again from your app.'), 400)
    }
    throw error
  }
}

const defaultHandler = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname === '/authorize') return authorize(request, env)
    // A liveness check. It doesn't call Tally: that takes a token (tally_list_companies).
    if (pathname === '/' && request.method === 'GET') return json({ name: 'tally-mcp', mcp: '/mcp', tally_configured: Boolean(env.TALLY_URL) })
    return json({ error: 'Not found.' }, 404)
  },
}

// ---- The provider ---------------------------------------------------------------------------------

const providers = new Map<string, OAuthProvider<Env>>()

/** One provider per public origin (in practice, one): its resource URL names that origin. */
function providerFor(origin: string): OAuthProvider<Env> {
  let provider = providers.get(origin)
  if (!provider) {
    provider = new OAuthProvider<Env>({
      apiRoute: '/mcp',
      apiHandler: mcpHandler,
      defaultHandler,
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/oauth/token',
      clientRegistrationEndpoint: '/oauth/register',
      scopesSupported: [...SCOPES.write, 'offline_access'],
      resourceMetadata: { resource: `${origin}/mcp`, resource_name: 'TallyPrime' },
      requiredScopes: SCOPES.read,
      accessTokenTTL: 60 * 60,
      refreshTokenTTL: 90 * 24 * 60 * 60,
      // Claude Code, scripts and agent SDKs can send an access key itself as the bearer token.
      resolveExternalToken: async ({ token, env }) => {
        if (token.length < MIN_KEY_LENGTH) return null
        const keyHash = await sha256(token)
        const level = await levelOf(env, keyHash)
        return level ? { props: { keyHash, level } satisfies Props, audience: `${origin}/mcp` } : null
      },
    })
    providers.set(origin, provider)
  }
  return provider
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const origin = (env.PUBLIC_URL || new URL(request.url).origin).replace(/\/+$/, '')
    return providerFor(origin).fetch(request, env, ctx)
  },
} satisfies ExportedHandler<Env>
