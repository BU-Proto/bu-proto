// The join page. The year and track options are shared with the API (shared/constants.ts).

import type { PageIntro } from './types'

export const JOIN_INTRO: PageIntro = {
  path: '~/proto/join',
  title: 'Join Proto',
  lede: 'Free, no application, no experience needed. Tell us who you are and which track fits, and we’ll see you at hack night.',
}

export const PERKS: readonly { title: string; text: string }[] = [
  { title: 'A weekly hack night', text: 'Somewhere to build every week, with food and people to ask.' },
  { title: 'A team', text: 'Matching for hackathons, and a veteran for your first one.' },
  { title: 'A seat on the bus', text: 'Group trips to hackathons, about once a month.' },
  { title: 'A stage', text: 'Demo night every semester. Show anything, finished or not.' },
  { title: 'First word on the fund', text: 'Members hear first when microgrants open.' },
]

export const JOIN_THANKS = {
  title: 'You’re in',
  text: 'Thanks for joining. We’ll email you before the next hack night.',
} as const

export const JOIN_FORM = {
  perksTitle: 'What you get',
  title: 'Sign up',
  submit: 'Join Proto',
  privacy: 'We use this to email you about hack nights, trips and events.',
  school: { label: 'School', hint: "Leave it blank if you're not at a school.", placeholder: 'BU, Northeastern, MIT, none' },
  field: 'Field',
  trackHint: "Where you are today. Start: you have an idea, or not yet. Build: you're making something. Launch: you're turning it into a company. Not sure yet is fine too.",
  building: { label: 'What are you building, if anything?', hint: "Optional. Leave it blank if you don't have an idea yet.", placeholder: 'An app, a product, a business, nothing yet' },
} as const
