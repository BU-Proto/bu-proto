// Copy for the events page. The events themselves live in D1 and are edited in the portal at
// /admin; the kinds of event (shared/constants.ts) are from the concept.

import type { EventKind } from '../../shared/constants.ts'
import type { Hue, PageIntro } from './types.ts'

export const EVENTS_INTRO: PageIntro = {
  path: '~/proto/events',
  title: 'Events',
  lede: 'Build nights, firesides, workshops and demo nights. Every event is open to everyone, whatever you’re building.',
}

/** The weekly beat beside the intro. No day or time: build night's slot isn't booked yet. */
export const BUILD_NIGHT = {
  title: 'Build night is every week',
  text: 'Open to everyone, with food. It starts with a quick round: what you’re working on, and what you need. Bring code, a deck, a design or just an idea.',
  next: 'The next one is',
} as const

/**
 * Firesides on the events page: a founder or investor and an hour of questions. The ones in the
 * calendar so far may be filed as panels with "Fireside" in the title, and count too.
 */
export const FIRESIDES = {
  id: 'firesides',
  title: 'Firesides',
  lede: 'A founder or investor talks about how companies get built, then takes questions. Ask one or just listen. You don’t need to be building anything yet.',
  upcoming: 'Coming up',
  past: 'Past',
  empty: 'The next fireside is being booked now. Join Proto and we’ll email you when it is.',
  join: { label: 'Join Proto', href: '/join' },
} as const

/** The next event, set large at the top of the page. */
export const NEXT_EVENT = {
  details: 'Details',
  /** The live countdown's units, and what it says once the night has started. */
  units: { days: 'd', hours: 'h', minutes: 'm', seconds: 's' },
  starts: 'Starts in',
  started: 'On now',
  /** How far off it is, in words: the one line that says "this is the next one". */
  when: (days: number) => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`),
} as const

/**
 * The calendar under the next event: a month at a time, each day's events beside it, and every
 * event coming up listed under it.
 */
export const EVENTS_CALENDAR = {
  title: 'Calendar',
  previous: 'Previous month',
  next: 'Next month',
  /**
   * What the squares mean. A day with an event takes its colour by the night's size, in the words
   * the home page's rhythm uses for them: sky weekly, iris monthly, rose each semester.
   */
  legend: {
    label: 'Key',
    selected: 'Selected',
    today: 'Today',
    hues: { sky: 'Weekly', iris: 'Monthly', rose: 'Each semester' } satisfies Record<Hue, string>,
  },
  /** How many events a day has, after its date, for a screen reader. */
  count: (n: number) => (n === 0 ? 'no events' : n === 1 ? '1 event' : `${n} events`),
  details: 'Details',
  /** Under the calendar: the whole list, each one a way to its day. */
  all: 'Everything coming up',
  /** The list shows the first few; these open and close the rest. */
  allOf: (n: number) => `Show all ${n}`,
  fewer: 'Show fewer',
  /** A day with nothing on: what's next after it, or that nothing is planned yet. */
  empty: {
    title: (date: string) => `Nothing on ${date}`,
    next: (title: string, date: string) => `The next event is ${title}, on ${date}.`,
    go: (date: string) => `Go to ${date}`,
    none: 'Nothing after this is planned yet. Join Proto and we’ll email you before the next one.',
    join: { label: 'Join Proto', href: '/join' },
  },
} as const

/** The landing's events: the next three nights, on one line down the page from today. */
export const EVENT_LINE = {
  title: 'Events',
  /** The way to the rest, at the line's foot, and how many more are coming. */
  allEvents: 'All events',
  more: (n: number) => `${n} more coming up`,
  today: 'Today',
  next: 'Next up',
  inviteOnly: 'Invite only',
  empty: {
    title: 'Nothing on the calendar yet',
    text: "This semester's build nights, firesides and demo night are being planned now. Join Proto and we'll email you before the first one.",
    link: { label: 'Join to hear first', href: '/join' },
  },
  /** How far off a night is, in words, from today: 0 is today. */
  when: (days: number) =>
    days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 14 ? `In ${days} days` : `In ${Math.round(days / 7)} weeks`,
} as const

/**
 * Each kind of night in the field's colours, by its size in the rhythm: the weekly build night
 * sky, the month's one-offs iris (as the hackathon trips are), the semester's demo night rose.
 */
export const KIND_HUE: Record<EventKind, Hue> = {
  'Build night': 'sky',
  Social: 'sky',
  Fireside: 'iris',
  'Pitch night': 'iris',
  'Hack night': 'sky',
  'Why hackathons': 'iris',
  'Prep night': 'iris',
  Panel: 'iris',
  Workshop: 'iris',
  'Demo night': 'rose',
}

/** The name a group goes by, in KIND_GROUP, the "everyone welcome" line and the group pages. */
export type GroupName = 'Engineering' | 'Business'

/**
 * The kinds that are a group's own night. Everyone else is welcome too, and the page says so
 * ("Engineering group, everyone welcome"); every other kind is for the whole community.
 */
export const KIND_GROUP: Partial<Record<EventKind, GroupName>> = {
  'Hack night': 'Engineering',
  'Why hackathons': 'Engineering',
  'Prep night': 'Engineering',
  'Pitch night': 'Business',
}

/** Nothing scheduled: say what's coming and how to hear about it first. */
export const EVENTS_EMPTY = {
  title: 'Nothing on the calendar yet',
  text: 'This semester’s build nights, firesides and demo night are being planned now. Join Proto and we’ll email you before the first one.',
  join: { label: 'Join Proto', href: '/join' },
  hackathons: { label: 'See upcoming hackathons', href: '/hackathons' },
} as const

export const RSVP = {
  label: 'RSVP',
  /** For an event with its own sign-up page: "Register on Luma". */
  registerOn: (site: string | null) => (site ? `Register on ${site}` : 'Register'),
  going: 'You’re going ✓',
  formLabel: (title: string) => `RSVP for ${title}`,
  submit: 'Count me in',
  pending: 'Saving…',
  cancel: 'Cancel',
  hint: 'Any email works. We’ll only use it about this event.',
  privacy: 'Your browser will remember that you RSVP’d.',
} as const

/** Copy for an event's own page, /events/:id. */
export const EVENT_DETAIL = {
  about: 'What to expect',
  recap: 'How it went',
  schedule: 'Schedule',
  hosts: 'Hosts',
  /** Read out before the date and the place in the head, which show neither word. */
  when: 'When',
  where: 'Where',
  map: 'Open in Maps',
  gallery: 'Photos',
  addToCalendar: 'Add to calendar',
  past: 'This one has already happened.',
  /** The credit under a default campus cover: "Photo by {author}, {licence} via Wikimedia Commons". */
  photoBy: 'Photo by',
  viaCommons: 'via Wikimedia Commons',
  navLabel: 'More events',
  previous: 'Earlier',
  next: 'Later',
  allEvents: 'All events',
} as const

export const EVENT_NOT_FOUND = {
  title: 'That event isn’t here',
  text: 'It may have been taken down, or the link is off by a digit. Everything coming up is on the events page.',
  back: 'See all events',
} as const
