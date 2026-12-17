// Small helpers for showing a hackathon, shared by the hackathons list and the home page.

import type { Hackathon } from '../../shared/api'
import { daysUntil } from './dates'

export type HackathonStatus = 'open' | 'closing' | 'closed'

export const STATUS_LABEL: Record<HackathonStatus, string> = { open: 'Open', closing: 'Closing soon', closed: 'Closed' }

/**
 * Where applications stand: closing soon in the last two weeks before apply-by. Only for a real
 * deadline (lib/nextHackathons' standingOf says whether there is one).
 */
export function statusOf(hackathon: Pick<Hackathon, 'applyBy'>): HackathonStatus {
  const days = daysUntil(hackathon.applyBy)
  if (days < 0) return 'closed'
  return days <= 14 ? 'closing' : 'open'
}

/** The hackathons that haven't ended yet, soonest first. */
export function upcomingHackathons(hackathons: readonly Hackathon[]): Hackathon[] {
  return hackathons
    .filter((item) => daysUntil(item.ends) >= 0)
    .toSorted((a, b) => a.starts.localeCompare(b.starts) || a.id - b.id)
}
