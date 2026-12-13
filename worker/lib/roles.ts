import { parseAreas, type HeldRole, type RoleTier } from '../../shared/access.ts'
import type { BoardData, BoardPerson, HeldRoleRef, Profile, Role, RoleHolder, TeamMember } from '../../shared/api.ts'
import { ApiError } from './http.ts'

// Who holds which role, and everyone's profile (migrations/0026). Roles themselves are site
// content (routes/content.ts); this is the part that ties people to them. What a held role lets
// someone change is worked out in shared/access.ts (effectiveAccess) and applied in adminFor.
//
// Imports carry their .ts extension so `npm test` can load this file straight from Node.

/** Presidents first, then the board, then the team. The same order RESOURCE_SPECS.roles lists them in. */
export const TIER_ORDER = "CASE r.tier WHEN 'president' THEN 0 WHEN 'board' THEN 1 ELSE 2 END"

const parseLinks = (value: unknown): { label: string; href: string }[] => {
  try {
    const parsed: unknown = JSON.parse(String(value ?? '[]'))
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((link): link is { label: unknown; href: unknown } => typeof link === 'object' && link !== null)
      .map((link) => ({
        label: String(link.label ?? ''),
        href: String(link.href ?? ''),
      }))
      .filter((link) => link.href)
  } catch {
    return []
  }
}

// ---- Held roles, for access ----------------------------------------------------------------

interface HeldRow {
  id: number
  title: string
  tier: RoleTier
  areas: string
}

/** The statement for the roles an email holds, so adminFor can batch it with the admins row. */
export const heldRolesQuery = (db: D1Database, email: string) =>
  db
    .prepare(
      `SELECT r.id, r.title, r.tier, r.areas FROM role_holders h JOIN roles r ON r.id = h.role_id
       WHERE h.email = ? ORDER BY ${TIER_ORDER}, r.position, r.id`,
    )
    .bind(email.toLowerCase())

export function toHeld(rows: readonly HeldRow[]): {
  refs: HeldRoleRef[]
  held: HeldRole[]
} {
  return {
    refs: rows.map((row) => ({ id: row.id, title: row.title, tier: row.tier })),
    held: rows.map((row) => ({ tier: row.tier, areas: parseAreas(row.areas) })),
  }
}

/** Every email's held roles at once, for lists (Access, Team): the refs to show, and what they grant. */
export async function heldRolesByEmail(db: D1Database): Promise<Map<string, { refs: HeldRoleRef[]; held: HeldRole[] }>> {
  const { results } = await db
    .prepare(
      `SELECT h.email, r.id, r.title, r.tier, r.areas FROM role_holders h JOIN roles r ON r.id = h.role_id
       WHERE h.email IS NOT NULL ORDER BY ${TIER_ORDER}, r.position, r.id`,
    )
    .all<HeldRow & { email: string }>()
  const rows = new Map<string, HeldRow[]>()
  for (const row of results) {
    const key = row.email.toLowerCase()
    rows.set(key, [...(rows.get(key) ?? []), row])
  }
  return new Map([...rows].map(([email, list]) => [email, toHeld(list)]))
}

// ---- Keeping a president -------------------------------------------------------------------

/**
 * How many people hold a president role, leaving out one holder row or one role (the one about
 * to change). Unlinked holders don't count: they can't sign in.
 */
export async function presidentCount(db: D1Database, without: { holderId?: number; roleId?: number } = {}): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(DISTINCT lower(h.email)) AS n FROM role_holders h JOIN roles r ON r.id = h.role_id
       WHERE r.tier = 'president' AND h.email IS NOT NULL AND h.id IS NOT ? AND r.id IS NOT ?`,
    )
    .bind(without.holderId ?? null, without.roleId ?? null)
    .first<{ n: number }>()
  return row?.n ?? 0
}

/**
 * 409 when a change would leave Proto with no president. Only once there is one: right after the
 * migration nobody may be linked yet, and that mustn't block setting things up.
 */
export async function assertPresidentStays(db: D1Database, without: { holderId?: number; roleId?: number }): Promise<void> {
  const before = await presidentCount(db)
  if (before === 0) return
  if ((await presidentCount(db, without)) === 0) {
    throw new ApiError(409, 'That would leave Proto with no president. Put someone else in a president role first.')
  }
}

// ---- Holders -------------------------------------------------------------------------------

interface HolderRow {
  id: number
  role_id: number
  email: string | null
  name: string
  photo: string | null
  links: string
  position: number
  p_name: string | null
  p_photo: string | null
  p_headline: string | null
  p_links: string | null
  g_name: string | null
}

const HOLDER_SELECT = `SELECT h.id, h.role_id, h.email, h.name, h.photo, h.links, h.position,
  p.display_name AS p_name, p.photo AS p_photo, p.headline AS p_headline, p.links AS p_links,
  (SELECT s.name FROM admin_sessions s WHERE s.email = h.email ORDER BY s.last_seen_at DESC LIMIT 1) AS g_name
  FROM role_holders h LEFT JOIN profiles p ON p.email = h.email`

/**
 * A name to show for someone we only know by email, until they fill in their profile:
 * "maya.chen23@bu.edu" → "Maya Chen". Better than the raw address on a public page.
 */
export function nameFromEmail(email: string): string {
  const words = email
    .split('@')[0]
    .replace(/\d+/g, ' ')
    .split(/[._+-]+|\s+/)
    .filter(Boolean)
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ') || 'Someone'
}

/** A holder as people see them: their profile where they've filled it in, else the holder row. */
export function toHolder(row: HolderRow): RoleHolder {
  const profileLinks = parseLinks(row.p_links)
  return {
    id: row.id,
    roleId: row.role_id,
    email: row.email,
    name: row.p_name || row.name || row.g_name || (row.email ? nameFromEmail(row.email) : 'Someone'),
    // Public photos come from the profile or the board card only, never Google's picture.
    photo: row.p_photo || row.photo || null,
    links: profileLinks.length ? profileLinks : parseLinks(row.links),
    headline: row.p_headline ?? '',
    position: row.position,
  }
}

export async function holdersOf(db: D1Database, roleId: number): Promise<RoleHolder[]> {
  const { results } = await db.prepare(`${HOLDER_SELECT} WHERE h.role_id = ? ORDER BY h.position, h.id`).bind(roleId).all<HolderRow>()
  return results.map(toHolder)
}

export async function holderById(db: D1Database, roleId: number, id: number): Promise<RoleHolder | null> {
  const row = await db.prepare(`${HOLDER_SELECT} WHERE h.role_id = ? AND h.id = ?`).bind(roleId, id).first<HolderRow>()
  return row ? toHolder(row) : null
}

// ---- The board, for the public site --------------------------------------------------------

/** President and board roles that are published, presidents first, each with who holds it. */
export async function boardData(db: D1Database, publicRows: string, toRole: (row: Record<string, unknown>) => Role): Promise<BoardData> {
  const [roles, holders] = await db.batch([
    db.prepare(`SELECT * FROM roles r WHERE r.tier IN ('president', 'board') AND ${publicRows} ORDER BY ${TIER_ORDER}, r.position, r.id`),
    db.prepare(`${HOLDER_SELECT} JOIN roles r ON r.id = h.role_id WHERE r.tier IN ('president', 'board') ORDER BY h.position, h.id`),
  ])
  const byRole = new Map<number, BoardPerson[]>()
  for (const row of holders.results as HolderRow[]) {
    const holder = toHolder(row)
    // Only what the public may see: no email, ever.
    const person: BoardPerson = {
      id: holder.id,
      name: holder.name,
      photo: holder.photo,
      headline: holder.headline,
      links: holder.links,
    }
    byRole.set(row.role_id, [...(byRole.get(row.role_id) ?? []), person])
  }
  return {
    seats: (roles.results as Record<string, unknown>[]).map((row) => {
      const role = toRole(row)
      return { role, people: byRole.get(role.id) ?? [] }
    }),
  }
}

// ---- Profiles ------------------------------------------------------------------------------

interface ProfileRow {
  email: string
  display_name: string
  photo: string | null
  headline: string
  links: string
  bu_email: string
  personal_email: string
  phone: string
  discord: string
  github: string
  updated_at: string
}

export const PROFILE_COLUMNS: Record<string, string> = {
  displayName: 'display_name',
  photo: 'photo',
  headline: 'headline',
  links: 'links',
  buEmail: 'bu_email',
  personalEmail: 'personal_email',
  phone: 'phone',
  discord: 'discord',
  github: 'github',
}

/** Someone's profile, filled from their latest Google sign-in where they haven't set their own. */
export async function profileOf(db: D1Database, email: string): Promise<Profile> {
  const lower = email.toLowerCase()
  const [row, seen] = await db.batch([
    db.prepare('SELECT * FROM profiles WHERE email = ?').bind(lower),
    db.prepare('SELECT name, avatar_url FROM admin_sessions WHERE email = ? ORDER BY last_seen_at DESC LIMIT 1').bind(lower),
  ])
  const profile = (row.results as ProfileRow[])[0]
  const google = (seen.results as { name: string | null; avatar_url: string | null }[])[0]
  return {
    email: lower,
    displayName: profile?.display_name ?? '',
    photo: profile?.photo ?? null,
    headline: profile?.headline ?? '',
    links: parseLinks(profile?.links),
    buEmail: profile?.bu_email ?? '',
    personalEmail: profile?.personal_email ?? '',
    phone: profile?.phone ?? '',
    discord: profile?.discord ?? '',
    github: profile?.github ?? '',
    googleName: google?.name ?? null,
    googleAvatar: google?.avatar_url ?? null,
    updatedAt: profile?.updated_at ?? null,
  }
}

/** Write the given profile fields (already validated), making the row if there isn't one. */
export async function saveProfile(db: D1Database, email: string, fields: Record<string, unknown>, by: string): Promise<Profile> {
  const entries = Object.entries(fields).filter(([key]) => key in PROFILE_COLUMNS)
  const columns = entries.map(([key]) => PROFILE_COLUMNS[key])
  const values = entries.map(([key, value]) => (key === 'links' ? JSON.stringify(value ?? []) : ((value as string | null) ?? null)))
  const lower = email.toLowerCase()
  await db
    .prepare(
      `INSERT INTO profiles (email, ${[...columns, 'updated_by'].join(', ')}) VALUES (?, ${[...columns, 'updated_by'].map(() => '?').join(', ')})
       ON CONFLICT (email) DO UPDATE SET ${[...columns, 'updated_by'].map((column) => `${column} = excluded.${column}`).join(', ')}, updated_at = datetime('now')`,
    )
    .bind(lower, ...values, by)
    .run()
  return profileOf(db, lower)
}

// ---- The team, for the contact sheet -------------------------------------------------------

export interface TeamSource {
  /** Owners and admins rows, with what they can change now. */
  people: { email: string; level: TeamMember['level'] }[]
}

/**
 * Everyone in the portal, plus anyone holding a role who isn't (yet): name, photo, roles and how
 * to reach them. Unlinked holders come last, one row each, so a president can see who to link.
 */
export async function teamList(db: D1Database, source: TeamSource): Promise<TeamMember[]> {
  const [profiles, sessions, holders] = await db.batch([
    db.prepare('SELECT * FROM profiles'),
    db.prepare('SELECT email, name, avatar_url, MAX(last_seen_at) AS seen FROM admin_sessions GROUP BY email'),
    db.prepare(
      `${HOLDER_SELECT.replace('FROM role_holders h', ', r.title AS r_title, r.tier AS r_tier FROM role_holders h')}
       JOIN roles r ON r.id = h.role_id ORDER BY ${TIER_ORDER}, r.position, h.position, h.id`,
    ),
  ])
  const profileBy = new Map((profiles.results as ProfileRow[]).map((row) => [row.email.toLowerCase(), row]))
  const googleBy = new Map(
    (
      sessions.results as {
        email: string
        name: string | null
        avatar_url: string | null
      }[]
    ).map((row) => [row.email.toLowerCase(), row]),
  )
  const holderRows = holders.results as (HolderRow & {
    r_title: string
    r_tier: RoleTier
  })[]
  const rolesBy = new Map<string, HeldRoleRef[]>()
  const holderBy = new Map<string, RoleHolder>()
  for (const row of holderRows) {
    if (!row.email) continue
    const key = row.email.toLowerCase()
    rolesBy.set(key, [...(rolesBy.get(key) ?? []), { id: row.role_id, title: row.r_title, tier: row.r_tier }])
    if (!holderBy.has(key)) holderBy.set(key, toHolder(row))
  }

  const levels = new Map(source.people.map((person) => [person.email.toLowerCase(), person.level]))
  const emails = [...new Set([...source.people.map((person) => person.email.toLowerCase()), ...rolesBy.keys()])]

  const linked: TeamMember[] = emails.map((email) => {
    const profile = profileBy.get(email)
    const google = googleBy.get(email)
    const holder = holderBy.get(email)
    return {
      email,
      name: profile?.display_name || holder?.name || google?.name || nameFromEmail(email),
      photo: profile?.photo || holder?.photo || google?.avatar_url || null,
      headline: profile?.headline ?? '',
      level: levels.get(email) ?? null,
      roles: rolesBy.get(email) ?? [],
      buEmail: profile?.bu_email ?? '',
      personalEmail: profile?.personal_email ?? '',
      phone: profile?.phone ?? '',
      discord: profile?.discord ?? '',
      github: profile?.github ?? '',
      links: profile ? parseLinks(profile.links) : (holder?.links ?? []),
      holderId: null,
    }
  })
  // People with a role first (presidents, board, team), then everyone else, each by name.
  const rank = (member: TeamMember) => (member.roles[0] ? { president: 0, board: 1, team: 2 }[member.roles[0].tier] : 3)
  linked.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))

  const unlinked: TeamMember[] = holderRows
    .filter((row) => !row.email)
    .map((row) => {
      const holder = toHolder(row)
      return {
        email: null,
        name: holder.name,
        photo: holder.photo,
        headline: '',
        level: null,
        roles: [{ id: row.role_id, title: row.r_title, tier: row.r_tier }],
        buEmail: '',
        personalEmail: '',
        phone: '',
        discord: '',
        github: '',
        links: holder.links,
        holderId: row.id,
      }
    })
  return [...linked, ...unlinked]
}
