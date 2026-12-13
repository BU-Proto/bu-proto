// Who can change what in the portal. Everyone signed in reads everything; what they can change
// depends on their level and, on the board, the areas their seat looks after. Plain values only,
// so the portal and the Worker both import this.
//
//   owner  in ADMIN_EMAILS: changes everything, can't be removed in the portal
//   admin  changes everything (what every added admin could do before roles existed)
//   board  shared work, plus the areas they hold
//   team   shared work only: scouts, event helpers, anyone helping without a seat
//
// Shared work is the day-to-day CRM: People and contacts, Orgs (but not their logo-wall spot),
// interactions, follow-ups, intros, asks and the one-to-one Inbox, triaging sign-ups and board
// interest, checking people in at an event, and members' notes.

import type { ContentResource } from './constants.ts'

export const ADMIN_LEVELS = ['admin', 'board', 'team'] as const
export type AdminLevel = (typeof ADMIN_LEVELS)[number]
export type AccessLevel = 'owner' | AdminLevel

export const ADMIN_LEVEL_LABELS: Record<AccessLevel, string> = {
  owner: 'Owner',
  admin: 'Admin',
  board: 'Board',
  team: 'Team',
}

/**
 * The parts of Proto a board seat looks after.
 *   partnerships  Pipeline (deals), an org's logo-wall spot
 *   fund          fund requests: status, decisions, payouts
 *   community     events (and their guests), hackathons, imports of either, list email and automatic email
 *   scouting      wins and the Devpost import
 * Everything else that isn't shared work (board members, roles and applications, Founders Circle
 * applications, admins, the hackathon import runs' settings) is 'admin': owners and admins only.
 */
export const AREAS = ['partnerships', 'fund', 'community', 'scouting'] as const
export type Area = (typeof AREAS)[number]

export const AREA_LABELS: Record<Area, string> = {
  partnerships: 'Partnerships',
  fund: 'Fund',
  community: 'Community',
  scouting: 'Scouting',
}

/** What an area covers, in a few words, for the Access page. */
export const AREA_COVERS: Record<Area, string> = {
  partnerships: 'Pipeline and logo walls',
  fund: 'Fund requests and payouts',
  community: 'Events, hackathons and list email',
  scouting: 'Wins',
}

/**
 * What a change needs: shared work, one area, anyone on the board (whatever their areas), or full
 * access. 'board' is for things that speak for Proto but belong to no one area, like posting in
 * the Discord server.
 */
export type Gate = 'shared' | Area | 'board' | 'admin'

export interface Access {
  level: AccessLevel
  areas: readonly Area[]
}

/** Whether someone with this access may make a change behind this gate. */
export function canChange(access: Access, gate: Gate): boolean {
  if (gate === 'shared') return true
  if (access.level === 'owner' || access.level === 'admin') return true
  if (gate === 'admin') return false
  if (gate === 'board') return access.level === 'board'
  return access.level === 'board' && access.areas.includes(gate)
}

/**
 * Who may make a change behind this gate, for a disabled button's title: "Only people whose role
 * covers Community, and admins, can change this." Seat names aren't written here: roles are rows in
 * the portal, and which ones cover an area is set on each role.
 */
export function whoCanChange(gate: Gate): string {
  if (gate === 'shared') return 'Anyone in the portal can change this.'
  if (gate === 'admin') return 'Only presidents, owners and admins can change this.'
  if (gate === 'board') return 'Only the board, presidents, owners and admins can do this.'
  return `Only people whose role covers ${AREA_LABELS[gate]}, and admins, can change this.`
}

/** What changing each kind of site content needs. Roles are seats and grant access, so admin. */
export const CONTENT_GATES: Record<ContentResource, Gate> = {
  events: 'community',
  hackathons: 'community',
  wins: 'scouting',
  roles: 'admin',
}

/** "partnerships,fund" from the admins table → the areas it names, ignoring anything unknown. */
export function parseAreas(value: string | null | undefined): Area[] {
  const known = new Set<string>(AREAS)
  return [...new Set(String(value ?? '').split(',').map((part) => part.trim()))].filter((part): part is Area => known.has(part))
}

// ---- Roles: where access comes from ----------------------------------------------------------
// Every position in Proto is a row in `roles` (the portal's Roles page): its title, its tier, and
// for the board the areas it looks after. Holding a role (role_holders) is what gives someone
// their access, on top of whatever level the Access page sets for them by hand.

/** How senior a role is. A president runs Proto (full access); the board holds areas; the team helps. */
export const ROLE_TIERS = ['president', 'board', 'team'] as const
export type RoleTier = (typeof ROLE_TIERS)[number]

export const ROLE_TIER_LABELS: Record<RoleTier, string> = {
  president: 'President',
  board: 'Board',
  team: 'Team',
}

/** What each tier lets its holders change. */
export const ROLE_TIER_LEVELS: Record<RoleTier, AdminLevel> = {
  president: 'admin',
  board: 'board',
  team: 'team',
}

/** Tiers that sit on the board page: presidents first, then the board. */
export const BOARD_TIERS: readonly RoleTier[] = ['president', 'board']

const LEVEL_RANK: Record<AdminLevel, number> = { team: 0, board: 1, admin: 2 }

/** A role someone holds, as far as access cares. */
export interface HeldRole {
  tier: RoleTier
  /** Only a board role's areas count; a president changes everything and the team holds none. */
  areas: readonly Area[]
}

/**
 * What someone can change, from the level and areas set for them on the Access page plus every
 * role they hold. The highest level wins, and on the board the areas add up. Owners don't come
 * through here: they always change everything.
 */
export function effectiveAccess(base: { level: AdminLevel; areas: readonly Area[] }, held: readonly HeldRole[]): Access {
  let level = base.level
  for (const role of held) {
    const fromRole = ROLE_TIER_LEVELS[role.tier]
    if (LEVEL_RANK[fromRole] > LEVEL_RANK[level]) level = fromRole
  }
  if (level !== 'board') return { level, areas: [] }
  const areas = new Set<Area>(base.level === 'board' ? base.areas : [])
  for (const role of held) if (role.tier === 'board') for (const area of role.areas) areas.add(area)
  return { level, areas: AREAS.filter((area) => areas.has(area)) }
}
