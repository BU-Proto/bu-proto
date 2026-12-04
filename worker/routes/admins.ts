import { Hono } from 'hono'
import { effectiveAccess, parseAreas, type AdminLevel, type Area, type HeldRole } from '../../shared/access'
import { addAdminInput, updateAdminInput, type Admin, type HeldRoleRef, type Me } from '../../shared/api'
import { ApiError, readBody } from '../lib/http'
import { sendInvite } from '../lib/invite'
import { heldRolesByEmail } from '../lib/roles'
import { owners } from '../lib/session'
import type { AppEnv } from '../types'

// Who may use the portal, and what each of them can change. Owners live in the ADMIN_EMAILS secret
// and can only change with `wrangler secret put`; everyone else is a row in `admins` with a level
// (admin, board, team) and, on the board, areas. That's the floor: the roles someone holds
// (Roles in the portal) add to it, and for most people are where their access comes from.
// Adding, changing and removing people needs full access; lib/access.ts puts every write here
// behind the 'admin' gate.

const app = new Hono<AppEnv>()

interface AdminRow {
  email: string
  added_by: string
  created_at: string
  level: AdminLevel
  areas: string
}

const ADMIN_COLUMNS = 'email, added_by, created_at, level, areas'

/** Who someone was at their latest sign-in, and when they were last in the portal. */
interface SeenRow {
  email: string
  last_seen_at: string
  name: string | null
  avatar_url: string | null
  display_name?: string | null
  photo?: string | null
}

type Held = { refs: HeldRoleRef[]; held: HeldRole[] }
const NONE: Held = { refs: [], held: [] }

function toAdmin(row: AdminRow, seen: SeenRow | undefined, roles: Held): Admin {
  const baseAreas = row.level === 'board' ? parseAreas(row.areas) : []
  const access = effectiveAccess({ level: row.level, areas: baseAreas }, roles.held)
  return {
    email: row.email,
    isOwner: false,
    level: access.level,
    areas: [...access.areas],
    baseLevel: row.level,
    baseAreas,
    roles: roles.refs,
    seat: roles.refs.map((role) => role.title).join(', '),
    name: seen?.display_name || seen?.name || null,
    avatarUrl: seen?.photo || seen?.avatar_url || null,
    addedBy: row.added_by,
    createdAt: row.created_at,
    lastSeenAt: seen?.last_seen_at ?? null,
  }
}

// Name and picture: their profile's when they've set one, else their latest Google sign-in's.
const SEEN_SELECT = `SELECT s.email, MAX(s.last_seen_at) AS last_seen_at, s.name, s.avatar_url, p.display_name, p.photo
  FROM admin_sessions s LEFT JOIN profiles p ON p.email = s.email`

/** Areas as the admins table keeps them: comma-joined, and only for the board. */
const storedAreas = (level: AdminLevel, areas: readonly Area[]) => (level === 'board' ? [...new Set(areas)].join(',') : '')

const INVITE_EVERY_MINUTES = 10

app.get('/api/admin/me', (c) => {
  const { email, name, avatarUrl, isOwner, level, areas, seat } = c.var.admin
  return c.json<Me>({ email, name, avatarUrl, isOwner, level, areas, seat })
})

app.get('/api/admin/admins', async (c) => {
  // SQLite fills the other columns of a MAX() row from the row that has the max, so name and
  // picture come from their latest session.
  const [rows, seen] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT ${ADMIN_COLUMNS} FROM admins ORDER BY created_at ASC, email ASC`),
    c.env.DB.prepare(`${SEEN_SELECT} GROUP BY s.email`),
  ])
  const lastSeen = new Map((seen.results as SeenRow[]).map((row) => [row.email.toLowerCase(), row]))
  const held = await heldRolesByEmail(c.env.DB)
  const ownerSet = owners(c.env)

  const items: Admin[] = [
    ...[...ownerSet].map((email): Admin => {
      const session = lastSeen.get(email)
      const roles = held.get(email) ?? NONE
      return {
        email,
        isOwner: true,
        level: 'owner',
        areas: [],
        baseLevel: null,
        baseAreas: [],
        roles: roles.refs,
        seat: roles.refs.map((role) => role.title).join(', '),
        name: session?.display_name || session?.name || null,
        avatarUrl: session?.photo || session?.avatar_url || null,
        addedBy: null,
        createdAt: null,
        lastSeenAt: session?.last_seen_at ?? null,
      }
    }),
    // A row for someone who has since been made an owner would show twice; the owner entry wins.
    ...(rows.results as AdminRow[])
      .filter((row) => !ownerSet.has(row.email.toLowerCase()))
      .map((row) => toAdmin(row, lastSeen.get(row.email.toLowerCase()), held.get(row.email.toLowerCase()) ?? NONE)),
  ]
  return c.json({ items })
})

app.post('/api/admin/admins', async (c) => {
  const { email, level = 'team', areas = [] } = await readBody(c, addAdminInput)
  if (owners(c.env).has(email)) {
    throw new ApiError(409, `${email} is an owner already.`, { email: 'Already an owner' })
  }
  // admins.email is COLLATE NOCASE, so the conflict catches any casing.
  const row = await c.env.DB.prepare(
    `INSERT INTO admins (email, added_by, invited_at, level, areas) VALUES (?, ?, datetime('now'), ?, ?)
     ON CONFLICT (email) DO NOTHING
     RETURNING ${ADMIN_COLUMNS}`,
  )
    .bind(email, c.var.admin.email, level, storedAreas(level, areas))
    .first<AdminRow>()
  if (!row) throw new ApiError(409, `${email} is in the portal already.`, { email: 'Already in the portal' })

  const roles = (await heldRolesByEmail(c.env.DB)).get(row.email.toLowerCase()) ?? NONE
  return c.json({ item: toAdmin(row, undefined, roles), emailed: await sendInvite(c, row.email) }, 201)
})

app.patch('/api/admin/admins/:email', async (c) => {
  const email = c.req.param('email').trim().toLowerCase()
  if (owners(c.env).has(email)) throw new ApiError(403, 'Owners are set in ADMIN_EMAILS, so they always have full access.')
  const input = await readBody(c, updateAdminInput)
  const current = await c.env.DB.prepare(`SELECT ${ADMIN_COLUMNS} FROM admins WHERE email = ?`).bind(email).first<AdminRow>()
  if (!current) throw new ApiError(404, 'Not found.')

  const level = input.level ?? current.level
  // Moving to the board without naming areas keeps whatever they held; off the board, none.
  const areas = input.areas ?? parseAreas(current.areas)
  const nextAreas = storedAreas(level, areas)
  // An admin who made themselves team couldn't undo it, so their own access is someone else's call.
  const self = email === c.var.admin.email.toLowerCase()
  if (self && (level !== current.level || nextAreas !== storedAreas(current.level, parseAreas(current.areas)))) {
    throw new ApiError(400, 'You can’t change your own access. Ask another admin.')
  }

  const row = await c.env.DB.prepare(`UPDATE admins SET level = ?, areas = ? WHERE email = ? RETURNING ${ADMIN_COLUMNS}`)
    .bind(level, nextAreas, email)
    .first<AdminRow>()
  if (!row) throw new ApiError(404, 'Not found.')
  const seen = await c.env.DB.prepare(`${SEEN_SELECT} WHERE s.email = ? GROUP BY s.email`).bind(email).first<SeenRow>()
  const roles = (await heldRolesByEmail(c.env.DB)).get(email) ?? NONE
  return c.json({ item: toAdmin(row, seen ?? undefined, roles) })
})

app.post('/api/admin/admins/:email/invite', async (c) => {
  const email = c.req.param('email').trim().toLowerCase()
  if (owners(c.env).has(email)) throw new ApiError(400, 'Owners don’t need an invite.')
  // Claiming the slot and checking the throttle in one statement, so two clicks can't both send.
  const claimed = await c.env.DB.prepare(
    `UPDATE admins SET invited_at = datetime('now')
     WHERE email = ? AND (invited_at IS NULL OR invited_at <= datetime('now', ?))
     RETURNING email`,
  )
    .bind(email, `-${INVITE_EVERY_MINUTES} minutes`)
    .first<{ email: string }>()
  if (!claimed) {
    const exists = await c.env.DB.prepare('SELECT 1 FROM admins WHERE email = ?').bind(email).first()
    if (!exists) throw new ApiError(404, 'Not found.')
    throw new ApiError(429, `We emailed ${email} in the last ${INVITE_EVERY_MINUTES} minutes. Give it a little longer.`)
  }
  return c.json({ emailed: await sendInvite(c, claimed.email) })
})

app.delete('/api/admin/admins/:email', async (c) => {
  const email = c.req.param('email').trim().toLowerCase()
  if (owners(c.env).has(email)) throw new ApiError(403, 'Owners are set in ADMIN_EMAILS.')
  if (email === c.var.admin.email.toLowerCase()) {
    throw new ApiError(400, 'You can’t remove yourself. Ask another admin.')
  }
  // Someone in a role would stay on /board while unable to sign in, so the role comes first.
  const holding = (await heldRolesByEmail(c.env.DB)).get(email)
  if (holding?.refs.length) {
    const titles = holding.refs.map((role) => role.title).join(', ')
    throw new ApiError(409, `They hold ${titles}. Take them out of ${holding.refs.length === 1 ? 'that role' : 'those roles'} on the Roles page first.`)
  }

  // Dropping the sessions signs them out now rather than on their next request, and their MCP
  // tokens go too (they'd be refused anyway: every token request checks access again).
  const [deleted] = await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM admins WHERE email = ?').bind(email),
    c.env.DB.prepare('DELETE FROM admin_sessions WHERE email = ?').bind(email),
    c.env.DB.prepare('DELETE FROM mcp_tokens WHERE email = ?').bind(email),
  ])
  if (!deleted.meta.changes) throw new ApiError(404, 'Not found.')
  return c.body(null, 204)
})

export default app
