// The join page. The year, track and skill options are shared with the API (shared/constants.ts);
// what each track is for comes from the landing's TRACKS, so the two never disagree.

import type { Link } from './types'

export const JOIN_PAGE = {
  /** The browser tab's title. */
  tab: 'Join Proto',
  /** The landing's picture, carried over: you bring a piece, and the page builds with your answers. */
  title: 'Bring your piece.',
  lede: "There's no application. Tell us who you are and where you are with what you're making.",
  /** Under the puzzle once every answer is in, before it's sent: the landing's lines say the rest. */
  ready: "It's ready. Send it in.",
} as const

export const JOIN_FORM = {
  /** The form's name for screen readers; on screen the page's title heads it. */
  label: 'Sign up',
  name: { label: 'Name', placeholder: 'Your name' },
  email: { label: 'Email', placeholder: 'you@school.edu' },
  year: 'Year',
  /** The track question: where someone is with what they're making, as the landing asks it. */
  track: 'Where you are',
  /** Under the tracks, for "Not sure yet". */
  notSure: 'Pick any. You can move whenever you like.',
  /** The role question: code is one answer of several, so nobody reads the form as engineers only. */
  skill: 'What you bring',
  submit: 'Join Proto',
  privacy: 'We use this to email you about build nights, trips and events.',
} as const

export const JOIN_THANKS: { title: string; text: (firstName: string) => string; link: Link } = {
  title: "You're in.",
  text: (firstName) => `Thanks for joining${firstName ? `, ${firstName}` : ''}. We'll email you before the next build night.`,
  link: { label: "See what's on", href: '/events' },
}

export const PERKS_INTRO = {
  title: 'What you get',
  lede: 'Free for any BU student, whatever you study and wherever you are with it.',
} as const

export const PERKS: readonly { title: string; text: string }[] = [
  { title: 'A weekly build night', text: 'Somewhere to work on it every week, with food and people to ask. You can come without knowing how to code.' },
  { title: 'A team', text: "People to build it with, and someone who's done one beside you at your first hackathon." },
  { title: 'A seat on the bus', text: 'Group trips to hackathons, about once a month.' },
  { title: 'A stage', text: 'Demo night every semester. Show a prototype, a pitch or an idea, finished or not.' },
  { title: 'First word on the fund', text: 'Members hear first when microgrants open.' },
]
