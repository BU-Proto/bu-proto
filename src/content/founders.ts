// Founders Circle: a small group inside Proto, by application, for founders already building
// something real. Everything else at Proto stays open to everyone; this is the one part people
// apply to and earn. /founders is the field, full screen (everyone, with the Circle rising at its
// center), with the name and the status over it; /founders/apply is how it works and the
// application. "Founders Circle" is a working name: change it here and it changes everywhere.

import type { PageIntro } from './types'

export const CIRCLE_NAME = 'Founders Circle'

export const FOUNDERS_INTRO: PageIntro = {
  path: '~/proto/founders',
  title: CIRCLE_NAME,
  lede: 'A small group inside Proto for founders who are already building.',
}

/** Under the name, as on the fund's page: the one word, then what it means for everything else. */
export const FOUNDERS_STATUS = {
  word: 'By application.',
  text: 'Everything else at Proto stays open to everyone.',
  link: { label: 'Apply', href: '/founders/apply' },
} as const

/**
 * The page's picture: a living field of points that runs to the horizon, everyone at Proto, with a
 * ring of the same points rising at its center and lit mint: the Circle, part of the same ground
 * and standing apart from it.
 */
export const FOUNDERS_FEATURE = {
  /** For screen readers, in place of the picture. */
  description:
    'A wide field of points rolling to the horizon, with a ring of points rising from its center and lit in mint: the Circle, on the open ground of everything else at Proto.',
  /** The label that follows the pointer on the ring, which opens the application. */
  tip: 'Apply',
  /** The readout at the bottom left, while a charge builds. */
  hud: { charge: 'Charge' },
  /** One quiet line at the bottom, gone once someone has moved or clicked in it. */
  hint: {
    pointer: 'Hold to charge · Drag to turn · Click the circle to apply',
    touch: 'Hold to charge · Swipe to turn · Tap the circle to apply',
  },
} as const

/** The application's own page: /founders/apply. */
export const FOUNDERS_APPLY = {
  path: '~/proto/founders/apply',
  /** The small line over the title. */
  kicker: `${CIRCLE_NAME} · Application`,
  title: 'Apply',
  lede: 'For founders past the idea stage, putting real time in every week.',
  back: { label: `Back to the ${CIRCLE_NAME}`, href: '/founders' },
  /** Over the form. */
  formTitle: 'Your application',
} as const

export interface CircleStep {
  title: string
  text: string
}

/** How it works: the way in, a line each. On the application's page, over the form. */
export const FOUNDERS_STEPS: { title: string; items: readonly CircleStep[] } = {
  title: 'How it works',
  items: [
    { title: 'Apply', text: "Tell us what you're building and what you've done on it lately." },
    { title: 'A short call', text: "If it looks like a fit, we'll set up a call to hear more." },
    { title: 'A decision', text: "After the call, we'll tell you either way." },
  ],
}

export const FOUNDERS_FORM = {
  submit: 'Send my application',
  thanks: {
    title: 'Got it, thank you',
    text: "We read every application. If we'd like to talk, we'll email you to set up a call.",
  },
  privacy: 'Your application is read by the students who run Proto. We use your email to reply and to invite you, nothing else.',
  fields: {
    name: { label: 'Your name' },
    email: { label: 'Email', placeholder: 'you@example.com' },
    school: { label: 'School', hint: 'Leave it blank if you are not at one.' },
    company: { label: 'Company or project name' },
    link: { label: 'A link', hint: 'Optional. The product, a demo, a deck or anything that shows the work.', placeholder: 'example.com' },
    stage: { label: 'How far along is it?', placeholder: 'Pick one' },
    commitment: { label: 'How much of your time does it get?', placeholder: 'Pick one' },
    building: { label: 'What are you building, and for whom?' },
    progress: { label: 'What have you done on it in the last three months?', hint: 'Users, customers, launches, money, things you tried that did not work.' },
    team: { label: "Who's on the team?", hint: 'Optional. Names and what each person does.' },
    help: { label: 'What would help most right now?', hint: 'Optional.' },
  },
} as const

/** The home page's quiet pointer to the Circle, after the groups. */
export const FOUNDERS_TEASER = {
  badge: 'By application',
  title: CIRCLE_NAME,
  text: 'A small group inside Proto for founders who are already building.',
  link: { label: 'How to apply', href: '/founders' },
} as const

/** What an invite-only event says where the RSVP would be. */
export const INVITE_ONLY = {
  tag: 'Invite only',
  text: `For ${CIRCLE_NAME} members and their guests. Members get an invite by email.`,
  link: { label: `About the ${CIRCLE_NAME}`, href: '/founders' },
} as const
