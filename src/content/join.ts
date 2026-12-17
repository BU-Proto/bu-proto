// The join page. The field, year, track and skill options are shared with the API
// (shared/constants.ts); what each track is for comes from the landing's TRACKS, so the two never
// disagree.

import type { Link } from './types'

export const JOIN_PAGE = {
  /** The browser tab's title. */
  tab: 'Join Proto',
  /** The landing's picture, carried over: you bring a piece, and the page builds with your answers. */
  title: 'Bring your piece.',
  lede: "It's free, with no application, for anyone in Boston at any school or none. You don't need an idea, a team or any experience. Tell us who you are and where you are with what you're making.",
  /** Under the picture once every answer is in, before it's sent: the landing's lines say the rest. */
  ready: "It's ready. Send it in.",
} as const

export const JOIN_FORM = {
  /** The form's name for screen readers; on screen the page's title heads it. */
  label: 'Sign up',
  name: { label: 'Name', placeholder: 'Your name' },
  /** Any email: school, work or personal. */
  email: { label: 'Email', placeholder: 'you@example.com' },
  /** Optional: anyone can join, at a school or not. */
  school: { label: 'School', note: "Leave it blank if you're not at one.", placeholder: 'BU, Northeastern, MIT, or none' },
  field: 'Field',
  year: 'Year',
  /** The track question: where someone is with what they're making, as the landing asks it. */
  track: 'Where you are',
  /** Under the tracks, for "Not sure yet". */
  notSure: 'Pick any. You can move whenever you like.',
  /** The role question: code is one answer of several, so nobody reads the form as engineers only. */
  skill: 'What you bring',
  submit: 'Join Proto',
  /** Optional, the last row: a line about what they're making, if anything. */
  building: { label: 'What you’re building', note: "Optional. Leave it blank if you don't have an idea yet.", placeholder: 'An app, a product, a business, nothing yet' },
  privacy: 'We use this to email you about build nights, trips and events.',
} as const

export const JOIN_THANKS: { title: string; text: (firstName: string) => string; link: Link } = {
  title: "You're in.",
  text: (firstName) => `Thanks for joining${firstName ? `, ${firstName}` : ''}. We'll email you before the next build night.`,
  link: { label: "See what's on", href: '/events' },
}

export const PERKS_INTRO = {
  title: 'What you get',
  lede: 'Free for anyone in Boston, at any school or none, whatever you study and wherever you are with it.',
} as const

export const PERKS: readonly { title: string; text: string }[] = [
  { title: 'A weekly build night', text: 'Somewhere to work on it every week, with food and people to ask. You can come without knowing how to code.' },
  { title: 'A team', text: "People to build it with, and someone who's done one beside you at your first hackathon." },
  { title: 'A seat on the bus', text: 'Group trips to hackathons, about once a month.' },
  { title: 'Firesides', text: 'Every two weeks, a founder or investor on how companies get built, then questions from the room.' },
  { title: 'A stage', text: 'Demo night every semester. Show a prototype, a pitch or an idea, finished or not.' },
  { title: 'Two groups', text: 'Engineering for code and hardware, Business for customers, pitching and money. Both are open to everyone.' },
  { title: 'First word on the fund', text: 'Members hear first when the hackathon travel fund opens.' },
]
