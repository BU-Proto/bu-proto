// Copy for the events page. The events themselves live in D1 and are edited in the portal at
// /admin; the kinds of event (shared/constants.ts) are from the concept.

import type { EventKind } from '../../shared/constants'
import type { Hue, PageIntro } from './types'

export const EVENTS_INTRO: PageIntro = {
  path: '~/proto/events',
  title: 'Events',
  lede: 'Talks, workshops, prep nights and demo nights at BU. Everything is open to every track.',
}

/** The weekly beat beside the intro. No day or time: build night's slot isn't booked yet. */
export const BUILD_NIGHT = {
  title: 'Build night is every week',
  text: 'Open to everyone, with food. It starts with a quick round: what you’re working on, and what you need. Bring code, a deck, a design or just an idea.',
  next: 'The next one is',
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

export const EVENTS_LATER = 'Also coming up'

/** The landing's events: the nights coming up, on one line down the page from today. */
export const EVENT_LINE = {
  title: 'Events',
  lede: 'Build nights, talks and demo night, on one line through the semester.',
  allEvents: 'All events',
  today: 'Today',
  next: 'Next up',
  inviteOnly: 'Invite only',
  /** The button at the line's foot: it opens the whole calendar in place, and closes it again. */
  whole: 'See the whole calendar',
  fewer: 'Back to the next three',
  more: (n: number) => `${n} more`,
  empty: {
    title: 'Nothing on the calendar yet',
    text: "This semester's build nights, talks and demo night are being planned now. Join Proto and we'll email you before the first one.",
    link: { label: 'Join to hear first', href: '/join' },
  },
  /** How far off a night is, in words, from today: 0 is today, negative is past. */
  when: (days: number) => {
    if (days === 0) return 'Today'
    if (days === 1) return 'Tomorrow'
    if (days === -1) return 'Yesterday'
    const far = Math.abs(days)
    const span = far < 14 ? `${far} days` : `${Math.round(far / 7)} weeks`
    return days > 0 ? `In ${span}` : `${span} ago`
  },
} as const

/**
 * Each kind of night in the field's colours, by its size in the rhythm: the weekly build night
 * sky, the month's one-offs iris (as the hackathon trips are), the semester's demo night rose.
 */
export const KIND_HUE: Record<EventKind, Hue> = {
  'Build night': 'sky',
  'Why hackathons': 'iris',
  'Prep night': 'iris',
  Panel: 'iris',
  Workshop: 'iris',
  'Demo night': 'rose',
}

/** Nothing scheduled: say what's coming and how to hear about it first. */
export const EVENTS_EMPTY = {
  title: 'Nothing on the calendar yet',
  text: 'This semester’s build nights, talks and demo night are being planned now. Join Proto and we’ll email you before the first one.',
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
