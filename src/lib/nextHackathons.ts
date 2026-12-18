// The next hackathons to go to, for the landing (components/NextHackathons): which, and what their
// number of days counts to.

import type { Hackathon } from '../../shared/api.ts'
import { daysUntil } from './dates.ts'

/** The soonest `count` hackathons that can still be applied to. */
export function nextHackathons(hackathons: readonly Hackathon[], count: number): Hackathon[] {
  return hackathons
    .filter((hackathon) => daysUntil(hackathon.applyBy) >= 0)
    .toSorted((a, b) => a.applyBy.localeCompare(b.applyBy) || a.id - b.id)
    .slice(0, count)
}

/**
 * What a hackathon's days count to. A listing from MLH has no deadline, so its apply-by is its
 * start date until someone confirms the real one: those count to the start, never to a deadline.
 */
export function countdownOf({ applyBy, starts }: Pick<Hackathon, 'applyBy' | 'starts'>): { to: 'deadline' | 'start'; days: number } {
  return { to: applyBy < starts ? 'deadline' : 'start', days: Math.max(0, daysUntil(applyBy < starts ? applyBy : starts)) }
}

/** Where any upcoming hackathon stands: under way, past its real deadline, or what its days count to. */
export function standingOf(hackathon: Pick<Hackathon, 'applyBy' | 'starts'>): { to: 'now' } | { to: 'closed' } | ReturnType<typeof countdownOf> {
  if (daysUntil(hackathon.starts) < 0) return { to: 'now' }
  if (daysUntil(hackathon.applyBy) < 0) return { to: 'closed' }
  return countdownOf(hackathon)
}
