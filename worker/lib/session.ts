import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { effectiveAccess, parseAreas, type AdminLevel } from '../../shared/access'
import type { AdminSession, AppEnv } from '../types'
import { randomToken, sha256 } from './crypto'
import { ApiError } from './http'
import { heldRolesQuery, toHeld } from './roles'

// The admin session: a random token in an HttpOnly cookie, its SHA-256 in admin_sessions.
// `__Host-` pins the cookie to this exact host over HTTPS (browsers treat localhost as secure).

export const SESSION_COOKIE = '__Host-proto_session'
const SESSION_DAYS = 14

/** Emails in ADMIN_EMAILS, trimmed and lowercased, in the order written. */
export function owners(env: Env): Set<string> {
  return new Set(
    String(env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  )
}

/**
 * Local sign-in's stand-in when ADMIN_EMAILS is empty. Only ever accepted under `vite dev` on
 * localhost (see isAllowed), so a real Google account can't claim it.
 */
export const LOCAL_EMAIL = 'you@localhost'
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Whether this request may use local sign-in. import.meta.env.DEV is replaced with `false` when
 * Vite builds for production, so every branch behind it is stripped from the deployed Worker; no
 * variable or secret can switch it back on. The localhost check is a second lock.
 */
export function isLocalDev(url: string): boolean {
  return import.meta.env.DEV && LOCAL_HOSTS.has(new URL(url).hostname)
}

/** Whether an email may use the portal: an owner, or in the admins table. `url` is the request's. */
export async function isAllowed(env: Env, email: string, url: string): Promise<boolean> {
  const lower = email.toLowerCase()
  if (import.meta.env.DEV && lower === LOCAL_EMAIL && isLocalDev(url)) return true
  if (owners(env).has(lower)) return true
  const row = await env.DB.prepare('SELECT 1 FROM admins WHERE email = ?').bind(lower).first()
  return row !== null
}

interface Profile {
  /** Google's stable account id (`sub`). */
  sub: string
  email: string
  name: string | null
  avatarUrl: string | null
}

/** Start a session for an allowed admin and set the cookie. Call only after isAllowed. */
export async function createSession(c: Context<AppEnv>, profile: Profile): Promise<void> {
  const token = randomToken()
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000)
  await c.env.DB.prepare(
    `INSERT INTO admin_sessions (token_hash, email, google_sub, name, avatar_url, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(await sha256(token), profile.email.toLowerCase(), profile.sub, profile.name, profile.avatarUrl, sqliteTime(expires))
    .run()
  setCookie(c, SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    expires,
  })
}

/** End the current session, if any, and clear the cookie. */
export async function destroySession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) await c.env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(await sha256(token)).run()
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: true })
}

/** Who someone is, from a session or an MCP token: enough to work out what they can do. */
export interface Identity {
  email: string
  googleSub: string
  name: string | null
  avatarUrl: string | null
}

/**
 * The signed-in admin for an identity, with their level and areas as they are now, or null when
 * the email no longer has access. Sessions and MCP tokens both go through here, so a token can
 * never do more than its maker could in the portal today.
 */
export async function adminFor(env: Env, identity: Identity, url: string): Promise<AdminSession | null> {
  if (!(await isAllowed(env, identity.email, url))) return null
  const email = identity.email.toLowerCase()
  const isOwner = owners(env).has(email)
  // The level and areas set on the Access page, and every role they hold: holding a role is what
  // gives most people their access (shared/access.ts effectiveAccess). Owners have no row and
  // change everything; local sign-in's stand-in has no row either and gets full access the same way.
  const [admin, held] = await env.DB.batch([
    env.DB.prepare('SELECT level, areas FROM admins WHERE email = ?').bind(email),
    heldRolesQuery(env.DB, email),
  ])
  const row = (admin.results as { level: AdminLevel; areas: string }[])[0]
  const { refs, held: heldRoles } = toHeld(held.results as Parameters<typeof toHeld>[0])
  const access = effectiveAccess({ level: row?.level ?? 'admin', areas: parseAreas(row?.areas) }, heldRoles)
  return {
    email: identity.email,
    googleSub: identity.googleSub,
    name: identity.name,
    avatarUrl: identity.avatarUrl,
    isOwner,
    level: isOwner ? 'owner' : access.level,
    areas: isOwner ? [] : [...access.areas],
    seat: refs.map((role) => role.title).join(', '),
  }
}

/**
 * Requests the Worker makes to itself on someone's behalf (the MCP server calling the portal's own
 * routes), each with the admin it acts as. Keyed by the Request object, which only code in this
 * Worker can hold, so nothing from outside can claim an entry: no header or cookie is involved.
 */
const internalCalls = new WeakMap<Request, AdminSession>()

/** Mark a Request the Worker is about to send itself as made by this admin. */
export function actAs(request: Request, admin: AdminSession): Request {
  internalCalls.set(request, admin)
  return request
}

/**
 * Every /api/admin route: 401 without a live session, and 401 (session dropped) if the email
 * has since been removed from the admins. Sets `c.var.admin`. A call the MCP server makes for
 * someone (see actAs) is already resolved and skips the cookie.
 */
export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const internal = internalCalls.get(c.req.raw)
  if (internal) {
    c.set('admin', internal)
    await next()
    return
  }

  const token = getCookie(c, SESSION_COOKIE)
  if (!token) throw new ApiError(401, 'Sign in to continue.')
  const hash = await sha256(token)
  const session = await c.env.DB.prepare(
    `SELECT email, google_sub, name, avatar_url FROM admin_sessions
     WHERE token_hash = ? AND expires_at > datetime('now')`,
  )
    .bind(hash)
    .first<{ email: string; google_sub: string; name: string | null; avatar_url: string | null }>()
  if (!session) throw new ApiError(401, 'Sign in to continue.')

  const admin = await adminFor(
    c.env,
    { email: session.email, googleSub: session.google_sub, name: session.name, avatarUrl: session.avatar_url },
    c.req.url,
  )
  if (!admin) {
    await c.env.DB.prepare('DELETE FROM admin_sessions WHERE email = ?').bind(session.email).run()
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: true })
    throw new ApiError(401, 'You no longer have access.')
  }
  c.set('admin', admin)
  c.executionCtx.waitUntil(
    c.env.DB.prepare("UPDATE admin_sessions SET last_seen_at = datetime('now') WHERE token_hash = ?").bind(hash).run(),
  )
  await next()
}

/**
 * Every state-changing /api request must come from this site: the Origin header has to match.
 * Together with the SameSite=Lax cookie this keeps other sites from driving the portal.
 */
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  // Mail clients' one-click unsubscribe (RFC 8058) POSTs here with no Origin; it only needs the token.
  // Resend's webhook comes from Resend's servers; its signature is checked instead (routes/inbox.ts).
  // Discord's slash commands come from Discord, signed with the app's key (routes/discordInteractions.ts).
  // MCP clients aren't browsers and send a bearer token, which no other site can attach; the MCP
  // route still refuses a browser Origin that isn't ours (routes/mcp.ts).
  const exempt = ['/api/unsubscribe', '/api/inbound/resend', '/api/discord/interactions', '/api/mcp'].includes(c.req.path)
  if (!exempt && !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('Origin')
    if (origin !== new URL(c.req.url).origin) throw new ApiError(403, 'Cross-site request blocked.')
  }
  await next()
}

/** "2026-11-03 21:14:05", the format datetime('now') writes, so string comparisons in SQL work. */
export function sqliteTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ')
}
