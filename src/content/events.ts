// Copy for the events page. The events themselves live in D1 and are edited in the portal at
// /admin; the kinds of event (shared/constants.ts) are from the concept.

import type { EventKind } from '../../shared/constants.ts'
import type { TimelineTag } from '../lib/timeline.ts'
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
 * Firesides, beside the timeline: a founder or investor and an hour of questions. The ones in the
 * calendar so far may be filed as panels with "Fireside" in the title, and count too. Other pages
 * link here by its id.
 */
export const FIRESIDES = {
  id: 'firesides',
  title: 'Firesides',
  lede: 'A founder or investor talks about how companies get built, then takes questions. Ask one or just listen. You don’t need to be building anything yet.',
  next: 'The next one is',
  empty: 'The next fireside is being booked now.',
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
 * The timeline on the events page (components/EventTimeline): everything coming up by month, then
 * what's already happened, down one line that lights as it's read.
 */
export const EVENT_TIMELINE = {
  /** The small line at the top of the page, beside the printed mark the line starts from. */
  mark: '~/proto/events',
  upcoming: 'Coming up',
  past: 'Already happened',
  /** The one word of state beside an event's name (lib/timeline's timelineTag). */
  tags: {
    today: 'Today',
    next: 'Next',
    inviteOnly: 'Invite only',
    thisWeek: 'This week',
    photos: 'Photos',
  } satisfies Record<TimelineTag, string>,
  details: 'Details',
  /** The nights beside the timeline that come round again, for a screen reader. */
  beats: 'Nights that come round again',
  /** Past events show the latest few; this opens the rest. */
  earlier: (n: number) => (n === 1 ? 'Show 1 more' : `Show ${n} more`),
  /** The way to every event in your own calendar: the feed at /api/events.ics, kept up to date. */
  subscribe: {
    label: 'Subscribe in your calendar',
    google: 'Google Calendar',
    feed: '/api/events.ics',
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
