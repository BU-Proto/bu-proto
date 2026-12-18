// Small helpers for showing a role, shared by the list and the role's own page.

import { BOARD_TIERS } from '../../shared/access'
import type { BoardSeat, Role } from '../../shared/api'
import { daysUntil, formatDay } from './dates'

/** Still taking applications: not filled, and no apply-by day or one that hasn't passed. */
export const roleIsOpen = (role: Pick<Role, 'applyBy' | 'filled'>) => !role.filled && (!role.applyBy || daysUntil(role.applyBy) >= 0)

/** A role on the board: a president or board seat, by its tier in the portal. */
export const isBoardRole = (role: Pick<Role, 'tier'>) => BOARD_TIERS.includes(role.tier)

/** The board seats still open, in the portal's order: what /board and /about list as open. */
export const openSeats = (roles: readonly Role[]) => roles.filter((role) => isBoardRole(role) && roleIsOpen(role))

/** How long a role has left, and whether that's soon enough to say so in amber. */
export function deadlineOf(role: Pick<Role, 'applyBy'>, untilFilled: string): { text: string; soon: boolean } {
  if (!role.applyBy) return { text: untilFilled, soon: false }
  const days = daysUntil(role.applyBy)
  if (days < 0) return { text: `Closed ${formatDay(role.applyBy)}`, soon: false }
  if (days === 0) return { text: 'Closes today', soon: true }
  if (days === 1) return { text: 'Closes tomorrow', soon: true }
  if (days <= 7) return { text: `Closes in ${days} days`, soon: true }
  return { text: `Apply by ${formatDay(role.applyBy)}`, soon: false }
}

/** What a seat's page pitches: set on the role in the portal. */
export interface Seat {
  headline: string
  own: readonly string[]
  get: readonly string[]
  firstMonth: readonly string[]
  fit: string
}

/** A role's pitch, when it has one (any of its pitch fields filled in). */
export function seatOf(role: Pick<Role, 'headline' | 'own' | 'gets' | 'firstMonth' | 'fit'>): Seat | undefined {
  const seat: Seat = {
    headline: role.headline ?? '',
    own: role.own ?? [],
    get: role.gets ?? [],
    firstMonth: role.firstMonth ?? [],
    fit: role.fit ?? '',
  }
  const has = seat.headline || seat.own.length || seat.get.length || seat.firstMonth.length || seat.fit
  return has ? seat : undefined
}

/** The line a role leads with on lists: its pitch's headline, else its summary. */
export const roleLine = (role: Role) => role.headline || role.summary

/** "Andres Lopez and Jose Cruz", "A, B and C": names as a sentence says them. */
export function namesList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * Who runs Proto, from whoever holds the president roles: their names and what they're called,
 * lower-cased and made plural when there's more than one ("co-presidents"). Null with nobody in
 * one, so the copy can leave the sentence out instead of naming no one.
 */
export function leaders(seats: readonly BoardSeat[], short = false): { names: string; title: string } | null {
  const presidents = seats.filter((seat) => seat.role.tier === 'president' && seat.people.length > 0)
  const people = presidents.flatMap((seat) => seat.people)
  if (people.length === 0) return null
  const name = (full: string) => (short ? full.split(/\s+/)[0] : full)
  const titles = [...new Set(presidents.map((seat) => seat.role.title))]
  const title = titles.length === 1 ? titles[0].toLowerCase() : 'presidents'
  return {
    names: namesList(people.map((person) => name(person.name))),
    title: people.length > 1 && !title.endsWith('s') ? `${title}s` : title,
  }
}
