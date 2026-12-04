// Copy for the board page. Who's on it comes from the roles in the portal: every president and
// board role, with whoever holds it, and the open ones (not filled) as seats to apply for. Names
// and titles are never typed here, so renaming a role or adding someone changes the page.

import { CONTACT_EMAIL } from './legal'
import type { PageIntro } from './types'

export const BOARD_INTRO: PageIntro = {
  path: '~/proto/board',
  title: 'The board',
  lede: 'Proto is run by BU students who build things themselves, for anyone in Boston who wants to build, at a school or not. They plan the build nights, book the hackathon trips and find the sponsors, and they read every message.',
}

export const BOARD_CONTACT = {
  lead: 'Questions, sponsorships or a project you want to pitch:',
  email: CONTACT_EMAIL,
  linkedin: 'Follow Proto on LinkedIn',
} as const

const SEAT_COUNTS: Record<number, string> = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' }

/** Shown above the seats while any are open. */
export const BOARD_FORMING = {
  title: 'The first board is forming',
  /**
   * `open` is how many seats are still open, at least one; `leaders` is who's in the president
   * roles, from the portal ("Andres and Jose", "co-presidents"), or null when nobody is yet.
   */
  text: (open: number, leaders: { names: string; title: string } | null) => {
    const lead = leaders ? `${leaders.names} ${leaders.names.includes(' and ') ? 'are' : 'is'} in place as ${leaders.title}. ` : ''
    return open === 1
      ? `${lead}We’re now choosing the person for the last seat. If it fits what you already do, we’d like to hear from you.`
      : `${lead}We’re now choosing the people for ${SEAT_COUNTS[open] ?? open} seats. If one fits what you already do, we’d like to hear from you.`
  },
  /** Read out in place of the title once every seat is filled. */
  filledTitle: 'Who’s on the board',
} as const

export const OPEN_SEAT = {
  status: 'Seat open',
  cta: 'Apply for this seat',
} as const
