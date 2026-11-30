// The join page. The year and track options are shared with the API (shared/constants.ts).

import type { PageIntro } from './types'

export const JOIN_INTRO: PageIntro = {
  path: '~/proto/join',
  title: 'Join Proto',
  lede: 'Free, no application, no experience needed. Tell us who you are and which track fits, and we’ll see you at build night.',
}

export const PERKS: readonly { title: string; text: string }[] = [
  { title: 'A weekly build night', text: 'Somewhere to work on your project or idea every week, with food and people to ask. Code not required.' },
  { title: 'A team', text: 'Matching for hackathons and ideas, so builders find business people and the other way round. A veteran for your first hackathon.' },
  { title: 'A seat on the bus', text: 'Group trips to hackathons, about once a month.' },
  { title: 'A stage', text: 'Demo night every semester. Show a prototype, a pitch or an idea, finished or not.' },
  { title: 'First word on the fund', text: 'Members hear first when microgrants open.' },
]

export const JOIN_THANKS = {
  title: 'You’re in',
  text: 'Thanks for joining. We’ll email you before the next build night.',
} as const

export const JOIN_FORM = {
  perksTitle: 'What you get',
  title: 'Sign up',
  /** The role question: code is one answer of several, so nobody reads the form as engineers only. */
  skill: 'What you bring',
  submit: 'Join Proto',
  privacy: 'We use this to email you about build nights, trips and events.',
} as const
