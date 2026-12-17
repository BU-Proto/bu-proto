// Copy for the hackathons page. The hackathons themselves live in D1 and are edited in the
// portal at /admin.

import type { HackathonMode } from '../../shared/api'
import type { PageIntro } from './types'

export const HACKATHONS_INTRO: PageIntro = {
  path: '~/proto/compete/hackathons',
  title: 'Upcoming hackathons',
  lede: 'Where we’re headed next, when each one starts and how many of us are going. You don’t have to code to go: every team needs someone to own the pitch, the users and the design. Each card opens the hackathon’s own site.',
}

export const TRAVEL_NOTE =
  'Listings come from MLH. “Covered” means the hackathon itself pays for or reimburses travel; “Not confirmed” means we haven’t checked yet. Until we confirm a real deadline the card only says how soon the hackathon starts, so always check the hackathon’s own site before you apply or travel.'

export const HACKATHONS_EMPTY = 'Nothing on the board right now. New trips go up here as soon as they’re planned.'

export const MODE_LABEL: Record<HackathonMode, string> = {
  'in-person': 'In person',
  hybrid: 'Hybrid',
  online: 'Online',
}

/** Our own facts under each card's listing. */
export const CARD = {
  applyBy: 'Apply by',
  /** Read with what follows it: "Starts in 29 days". MLH's listings have no deadline, so there's none to give. */
  starts: 'Starts',
  startsIn: (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`),
  started: 'Started',
  travel: 'Travel',
  covered: 'Covered',
  notConfirmed: 'Not confirmed',
  going: (count: number) => (count === 1 ? 'Proto is going, 1 of us so far' : `Proto is going, ${count} of us so far`),
  /** In a list, where there's no label before them. */
  travelCovered: 'Travel covered',
  closed: 'Applications closed',
  now: 'On now',
  newTab: '(opens the hackathon’s site in a new tab)',
} as const
