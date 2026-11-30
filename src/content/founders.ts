// Founders Circle: a small group inside Proto, by application, for founders already building
// something real. Everything else at Proto stays open to everyone; this is the one part people
// apply to and earn. The page is built like the site's other inner pages: the intro, then the
// field (everyone, with the Circle rising at its center), what members get, how it works and the
// application. "Founders Circle" is a working name: change it here and it changes
// everywhere.

import type { PageIntro, Sampleable } from './types'

export const CIRCLE_NAME = 'Founders Circle'

export const FOUNDERS_INTRO: PageIntro = {
  path: '~/proto/founders',
  title: CIRCLE_NAME,
  lede: 'A small group inside Proto for founders who are already building.',
}

export const FOUNDERS_HEAD = {
  badge: 'By application',
  apply: 'Apply',
} as const

/** Under the intro, as on the fund's page: the one word, then what it means for everything else. */
export const FOUNDERS_STATUS = {
  word: 'By application.',
  text: 'Everything else at Proto stays open to everyone.',
  link: { label: 'Apply', href: '#apply' },
} as const

/**
 * The page's picture: a living field of points that runs to the horizon, everyone at Proto, with a
 * ring of the same points rising at its center and lit mint: the Circle, part of the same ground
 * and standing apart from it. Framed like an instrument.
 */
export const FOUNDERS_FEATURE = {
  /** For screen readers, in place of the picture. */
  description:
    'A wide field of points rolling to the horizon, with a ring of points rising from its center and lit in mint: the Circle, on the open ground of everything else at Proto.',
  /** The label that follows the pointer on the ring, which opens the application. */
  tip: 'Apply',
  /** The instrument's readouts, in its corners. */
  hud: {
    name: 'Field 001',
    live: 'Live',
    points: (count: number) => (count > 0 ? `${count.toLocaleString('en-US')} points` : ''),
    /** What the field is doing: building one of its shapes, or resting. */
    building: 'Building',
    resting: 'Field · at rest',
    /** By the field's own ids: the four shapes, then the Proto mark. */
    shapes: ['Sphere', 'Torus', 'Helix', 'Cube', 'Proto'],
    charge: 'Charge',
  },
  /** One quiet line in the corner, gone once someone has moved or clicked in it. */
  hint: {
    pointer: 'Hold to charge · Drag to turn · Click the circle to apply',
    touch: 'Hold to charge · Swipe to turn · Tap the circle to apply',
  },
} as const

export interface CirclePerk extends Sampleable {
  title: string
  text: string
}

/** What members get, a line each. Nothing here is booked yet, so each is marked as a plan. */
export const FOUNDERS_GET: { title: string; items: readonly CirclePerk[] } = {
  title: 'What members get',
  items: [
    { title: 'First call on the network', text: 'Introductions to founders, investors and operators.', placeholder: true },
    { title: 'Opportunities first', text: 'Sponsor introductions, pitch slots and demo night spots.', placeholder: true },
    { title: 'Closed events', text: 'Small dinners and firesides for members.', placeholder: true },
    { title: 'A serious room', text: 'A few founders working as hard as you are.', placeholder: true },
  ],
}

export interface CircleStep {
  title: string
  text: string
}

/** How it works: the way in, a line each. */
export const FOUNDERS_STEPS: { title: string; items: readonly CircleStep[] } = {
  title: 'How it works',
  items: [
    { title: 'Apply', text: "Tell us what you're building and what you've done on it lately." },
    { title: 'A short call', text: "If it looks like a fit, we'll set up a call to hear more." },
    { title: 'A decision', text: "After the call, we'll tell you either way." },
  ],
}

export const FOUNDERS_FORM = {
  title: 'Apply',
  /** Who it's for and what happens next, a line each. */
  lines: ['For founders past the idea stage, putting real time in every week.'],
  /** The application stays folded away until someone asks for it. */
  toggle: { open: 'Start your application', close: 'Hide the application' },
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
  text: "A small group inside Proto for founders who are already building, with first call on Proto's network.",
  link: { label: 'How to apply', href: '/founders' },
} as const

/** What an invite-only event says where the RSVP would be. */
export const INVITE_ONLY = {
  tag: 'Invite only',
  text: `For ${CIRCLE_NAME} members and their guests. Members get an invite by email.`,
  link: { label: `About the ${CIRCLE_NAME}`, href: '/founders' },
} as const
