import { Hono, type Context } from 'hono'
import { effectiveAccess, parseAreas, type AdminLevel } from '../../shared/access'
import {
  profilePatch,
  publicProfilePatch,
  RESOURCE_SPECS,
  roleHolderInput,
  roleHolderPatch,
  type InviteEmail,
  type Role,
  type RoleHolder,
  type TeamMember,
} from '../../shared/api'
import { PUBLIC_ROWS, rowToItem } from '../lib/content'
import { ApiError, idParam, readBody } from '../lib/http'
import { sendInvite } from '../lib/invite'
import { assertPresidentStays, boardData, heldRolesByEmail, holderById, holdersOf, profileOf, saveProfile, teamList } from '../lib/roles'
import { owners } from '../lib/session'
import type { AppEnv } from '../types'

// Who holds each role, everyone's profile, and the Team page (the contact sheet). Roles
// themselves are site content (routes/content.ts). Holding a role is what gives most people
// their access: see shared/access.ts effectiveAccess and lib/session.ts adminFor.
//
//   GET  /api/board                                 public: president and board roles with who holds them
//   GET  /api/admin/team                            the contact sheet (anyone in the portal)
//   GET  /api/admin/profile, PATCH                  your own profile
//   GET  /api/admin/profiles/:email, PATCH          someone's; changing it is presidents and admins only (public fields)
//   GET  /api/admin/roles/:id/holders, POST         who holds a role; adding is presidents and admins only
//   PATCH/DELETE /api/admin/roles/:id/holders/:holderId
//
// Two rules keep anyone from locking Proto out: there's always a president once there's been one,
// and nobody but an owner takes themselves off a president role (or demotes or deletes one they
// hold). Owners (ADMIN_EMAILS) are the way back in whatever happens here.

const app = new Hono<AppEnv>()

const toRole = (row: Record<string, unknown>) => rowToItem(RESOURCE_SPECS.roles, row) as unknown as Role

// ---- Public ------------------------------------------------------------------------------------

app.get('/api/board', async (c) => {
  c.header('Cache-Control', 'no-store')
  return c.json(await boardData(c.env.DB, PUBLIC_ROWS, toRole))
})

// ---- The team ----------------------------------------------------------------------------------

app.get('/api/admin/team', async (c) => {
  const [rows, held] = await Promise.all([
    c.env.DB.prepare('SELECT email, level, areas FROM admins').all<{
      email: string
      level: AdminLevel
      areas: string
    }>(),
    heldRolesByEmail(c.env.DB),
  ])
  const ownerSet = owners(c.env)
  const people: { email: string; level: TeamMember['level'] }[] = [
    ...[...ownerSet].map((email) => ({ email, level: 'owner' as const })),
    ...rows.results
      .filter((row) => !ownerSet.has(row.email.toLowerCase()))
      .map((row) => ({
        email: row.email.toLowerCase(),
        level: effectiveAccess({ level: row.level, areas: parseAreas(row.areas) }, held.get(row.email.toLowerCase())?.held ?? []).level,
      })),
  ]
  return c.json({ items: await teamList(c.env.DB, { people }) })
})

// ---- Profiles ----------------------------------------------------------------------------------

app.get('/api/admin/profile', async (c) => c.json({ item: await profileOf(c.env.DB, c.var.admin.email) }))

app.patch('/api/admin/profile', async (c) => {
  const input = await readBody(c, profilePatch)
  return c.json({
    item: await saveProfile(c.env.DB, c.var.admin.email, input, c.var.admin.email),
  })
})

/** Whether an email is someone we know: in the portal, or holding a role. */
async function known(c: Context<AppEnv>, email: string): Promise<boolean> {
  if (owners(c.env).has(email)) return true
  const row = await c.env.DB.prepare('SELECT 1 FROM admins WHERE email = ? UNION SELECT 1 FROM role_holders WHERE email = ? LIMIT 1')
    .bind(email, email)
    .first()
  return row !== null
}

app.get('/api/admin/profiles/:email', async (c) => {
  const email = c.req.param('email').trim().toLowerCase()
  if (!(await known(c, email))) throw new ApiError(404, 'Not found.')
  return c.json({ item: await profileOf(c.env.DB, email) })
})

// The public half only: a president fixing someone's photo or name for /board. How to reach
// someone is theirs to set.
app.patch('/api/admin/profiles/:email', async (c) => {
  const email = c.req.param('email').trim().toLowerCase()
  if (!(await known(c, email))) throw new ApiError(404, 'Not found.')
  const input = await readBody(c, publicProfilePatch)
  return c.json({
    item: await saveProfile(c.env.DB, email, input, c.var.admin.email),
  })
})

// ---- Who holds a role --------------------------------------------------------------------------

interface RoleRow {
  id: number
  title: string
  tier: string
}

async function roleOr404(c: Context<AppEnv>): Promise<RoleRow> {
  const role = await c.env.DB.prepare('SELECT id, title, tier FROM roles WHERE id = ?').bind(idParam(c)).first<RoleRow>()
  if (!role) throw new ApiError(404, 'No such role.')
  return role
}

/**
 * Make sure someone given a role can sign in: an owner, or a row in admins. Someone new is added
 * as team (their role decides the rest) and emailed, the same as adding them on the Access page.
 */
async function ensureInPortal(c: Context<AppEnv>, email: string): Promise<InviteEmail | null> {
  if (owners(c.env).has(email)) return null
  const added = await c.env.DB.prepare(
    `INSERT INTO admins (email, added_by, invited_at, level, areas) VALUES (?, ?, datetime('now'), 'team', '')
     ON CONFLICT (email) DO NOTHING RETURNING email`,
  )
    .bind(email, c.var.admin.email)
    .first<{ email: string }>()
  return added ? sendInvite(c, added.email) : null
}

/** 400 when a non-owner is about to take their own president role away from themselves. */
function assertNotOwnPresidency(c: Context<AppEnv>, role: RoleRow, holderEmail: string | null) {
  if (c.var.admin.isOwner || role.tier !== 'president') return
  if (holderEmail && holderEmail.toLowerCase() === c.var.admin.email.toLowerCase()) {
    throw new ApiError(400, 'You can’t take yourself off a president role. Ask another president.')
  }
}

/** The name we already have for an email: from their profile, another role, or their latest sign-in. */
async function knownName(c: Context<AppEnv>, email: string): Promise<string> {
  const row = await c.env.DB.prepare(
    `SELECT COALESCE(
       (SELECT NULLIF(display_name, '') FROM profiles WHERE email = ?1),
       (SELECT NULLIF(name, '') FROM role_holders WHERE email = ?1 AND name <> '' LIMIT 1),
       (SELECT name FROM admin_sessions WHERE email = ?1 AND name IS NOT NULL ORDER BY last_seen_at DESC LIMIT 1),
       '') AS name`,
  )
    .bind(email)
    .first<{ name: string }>()
  return row?.name ?? ''
}

const isUniqueClash = (error: unknown) => error instanceof Error && /UNIQUE constraint failed/i.test(error.message)

app.get('/api/admin/roles/:id/holders', async (c) => {
  const role = await roleOr404(c)
  return c.json({ items: await holdersOf(c.env.DB, role.id) })
})

app.post('/api/admin/roles/:id/holders', async (c) => {
  const role = await roleOr404(c)
  const input = await readBody(c, roleHolderInput)
  const email = input.email ? input.email.toLowerCase() : null
  const emailed = email ? await ensureInPortal(c, email) : null
  const position =
    input.position ??
    (
      await c.env.DB.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM role_holders WHERE role_id = ?')
        .bind(role.id)
        .first<{ next: number }>()
    )?.next ??
    0

  let id: number | undefined
  try {
    const row = await c.env.DB.prepare('INSERT INTO role_holders (role_id, email, name, position, created_by) VALUES (?, ?, ?, ?, ?) RETURNING id')
      .bind(role.id, email, input.name?.trim() || (email ? await knownName(c, email) : ''), position, c.var.admin.email)
      .first<{ id: number }>()
    id = row?.id
  } catch (error) {
    if (isUniqueClash(error))
      throw new ApiError(409, `${email} holds ${role.title} already.`, {
        email: 'Already holds this role',
      })
    throw error
  }
  if (!id) throw new ApiError(500, 'Could not add them.')

  // Someone holds it now, so it stops taking applications.
  const filled = await c.env.DB.prepare(`UPDATE roles SET filled = 1, updated_at = datetime('now') WHERE id = ? AND filled = 0 RETURNING id`)
    .bind(role.id)
    .first()
  return c.json(
    {
      item: (await holderById(c.env.DB, role.id, id)) as RoleHolder,
      emailed,
      filled: filled !== null,
    },
    201,
  )
})

app.patch('/api/admin/roles/:id/holders/:holderId', async (c) => {
  const role = await roleOr404(c)
  const holderId = idParam(c, 'holderId')
  const current = await holderById(c.env.DB, role.id, holderId)
  if (!current) throw new ApiError(404, 'Not found.')
  const input = await readBody(c, roleHolderPatch)

  let emailed: InviteEmail | null = null
  if (input.email !== undefined) {
    const next = input.email ? input.email.toLowerCase() : null
    if (next !== (current.email?.toLowerCase() ?? null)) {
      assertNotOwnPresidency(c, role, current.email)
      if (role.tier === 'president' && current.email) await assertPresidentStays(c.env.DB, { holderId })
      if (next) emailed = await ensureInPortal(c, next)
    }
  }

  const columns: Record<string, unknown> = {}
  if (input.email !== undefined) columns.email = input.email ? input.email.toLowerCase() : null
  if (input.name !== undefined) columns.name = input.name
  if (input.photo !== undefined) columns.photo = input.photo
  if (input.links !== undefined) columns.links = JSON.stringify(input.links)
  if (input.position !== undefined) columns.position = input.position
  const keys = Object.keys(columns)
  try {
    await c.env.DB.prepare(
      `UPDATE role_holders SET ${keys.map((key) => `${key} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ? AND role_id = ?`,
    )
      .bind(...keys.map((key) => columns[key] as string | number | null), holderId, role.id)
      .run()
  } catch (error) {
    if (isUniqueClash(error))
      throw new ApiError(409, `${input.email} holds ${role.title} already.`, {
        email: 'Already holds this role',
      })
    throw error
  }
  return c.json({
    item: await holderById(c.env.DB, role.id, holderId),
    emailed,
  })
})

app.delete('/api/admin/roles/:id/holders/:holderId', async (c) => {
  const role = await roleOr404(c)
  const holderId = idParam(c, 'holderId')
  const current = await holderById(c.env.DB, role.id, holderId)
  if (!current) throw new ApiError(404, 'Not found.')
  assertNotOwnPresidency(c, role, current.email)
  if (role.tier === 'president') await assertPresidentStays(c.env.DB, { holderId })
  await c.env.DB.prepare('DELETE FROM role_holders WHERE id = ? AND role_id = ?').bind(holderId, role.id).run()
  return c.body(null, 204)
})

export default app

/**
 * Before a role is changed or deleted (routes/content.ts): a president role can't stop being one,
 * or go, if that leaves no president, and a non-owner can't do either to one they hold.
 */
export async function guardRoleChange(c: Context<AppEnv>, id: number, next: { tier: string } | null): Promise<void> {
  const role = await c.env.DB.prepare('SELECT id, title, tier FROM roles WHERE id = ?').bind(id).first<RoleRow>()
  if (!role || role.tier !== 'president') return
  if (next && next.tier === 'president') return
  if (!c.var.admin.isOwner) {
    const mine = await c.env.DB.prepare('SELECT 1 FROM role_holders WHERE role_id = ? AND email = ?')
      .bind(id, c.var.admin.email.toLowerCase())
      .first()
    if (mine) throw new ApiError(400, `You hold ${role.title}, so you can’t ${next ? 'change its tier' : 'delete it'}. Ask another president.`)
  }
  await assertPresidentStays(c.env.DB, { roleId: id })
}
