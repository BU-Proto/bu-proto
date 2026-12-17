// Copy for the board page (the open roles at its foot have theirs in roles.ts). Who's on it comes from the roles in the portal: every president and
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

/** Read out above the seats (screen readers only). */
export const BOARD_HEADING = 'Who’s on the board'

export const OPEN_SEAT = {
  status: 'Seat open',
  cta: 'Apply for this seat',
} as const
