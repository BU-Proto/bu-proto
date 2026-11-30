// The join page. The year and track options are shared with the API (shared/constants.ts).

import type { PageIntro } from './types'

export const JOIN_INTRO: PageIntro = {
  path: '~/proto/join',
  title: 'Join Proto',
  lede: 'Free, with no application. Proto is for anyone in Boston who wants to build something, at any school or none. You don’t need an idea, a team or any experience. Tell us a little about yourself and we’ll see you at build night.',
}

export const PERKS: readonly { title: string; text: string }[] = [
  { title: 'A weekly build night', text: 'Somewhere to build every week, with food and people to ask. Bring a project, or come to find one.' },
  { title: 'A team', text: 'The teammate with the skill you don’t have yet, matching for hackathons, and a veteran for your first one.' },
  { title: 'A seat on the bus', text: 'Group trips to hackathons, about once a month.' },
  { title: 'Firesides', text: 'Every two weeks, a founder or investor on how companies get built, then questions from the room.' },
  { title: 'A stage', text: 'Demo night every semester. Show anything, finished or not.' },
  { title: 'Two groups', text: 'Engineering for code and hardware, Business for customers, pitching and money. Both are open to everyone.' },
  { title: 'First word on the fund', text: 'Members hear first when the hackathon travel fund opens.' },
]

export const JOIN_THANKS = {
  title: 'You’re in',
  text: 'Thanks for joining. We’ll email you before the next build night.',
} as const

export const JOIN_FORM = {
  perksTitle: 'What you get',
  title: 'Sign up',
  submit: 'Join Proto',
  privacy: 'We use this to email you about build nights, trips and events.',
  emailPlaceholder: 'you@example.com',
  school: { label: 'School', hint: "Leave it blank if you're not at a school.", placeholder: 'BU, Northeastern, MIT, none' },
  field: 'Field',
  trackHint: "Where you are today. Start: you have an idea, or not yet. Build: you're making something. Launch: you're turning it into a company. Not sure yet is fine too.",
  building: { label: 'What are you building, if anything?', hint: "Optional. Leave it blank if you don't have an idea yet.", placeholder: 'An app, a product, a business, nothing yet' },
} as const
