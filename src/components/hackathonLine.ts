// What the Compete and Hackathons pages say of one hackathon, so both say it the same way.

import type { Hackathon } from '../../shared/api'
import { CARD, MODE_LABEL } from '../content/hackathons'
import { HOME_LINES } from '../content/home'
import { formatDay } from '../lib/dates'
import { standingOf } from '../lib/nextHackathons'

/** Where it is, and how it's run when that isn't in person. "Online" once, not as both. */
export const placeOf = ({ mode, location }: Hackathon) =>
  mode === 'online' ? MODE_LABEL.online : mode === 'hybrid' ? `${location}, ${MODE_LABEL.hybrid.toLowerCase()}` : location

/**
 * Where applying stands, in the landing's words. A listing from MLH has no deadline, so it only
 * says when it starts; a day to apply by is only ever a real one.
 */
export function standingLine(hackathon: Hackathon): string {
  const standing = standingOf(hackathon)
  const copy = HOME_LINES.wins.hackathons
  if (standing.to === 'now') return CARD.now
  if (standing.to === 'closed') return CARD.closed
  return standing.to === 'deadline' ? copy.deadline(formatDay(hackathon.applyBy), standing.days) : copy.starts(standing.days)
}
