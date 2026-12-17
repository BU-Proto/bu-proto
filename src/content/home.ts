// Copy for the home page. The next event, deadlines and wins are content in D1 (edited in the
// portal at /admin); the copy around them lives here.

import type { Hue, Link, TrackName } from './types.ts'

export const HERO_COPY = {
  /** The browser tab's title on the home page, after the name. */
  tab: 'Build nights, hackathon trips and firesides',
  /** The page's heading, set along the foot of the first screen in the print's headline face. */
  caption: 'Anyone can build anything',
} as const

/**
 * Under the globe the first screen turns into: it opens on Boston and runs arcs out to the cities
 * our builders come from, so this says both halves of that, one home and people from everywhere,
 * and what they do there: the whole way from an idea to something shipped, whatever it is.
 */
export const GLOBE_COPY = {
  title: 'From everywhere, building together in Boston',
  body: 'Our builders come from all over the world. Bring an idea, find people to make it with and ship it, whether it’s an app, a device, a design or a company.',
  link: { label: 'How Proto works', href: '/about' } satisfies Link,
} as const

/**
 * The lead under the hero: one statement in short lines, each with a small print set between its
 * words like a word itself (components/LeadLine, lib/leadTiles). It says who Proto is for by where
 * they are with what they're making, whatever it is: someone with an idea who wants to learn how
 * to build it, and someone already making something. On a wide screen each line is a line of its
 * own, its print toward its front or toward its back by turns, never first or last, so the prints
 * zigzag down the statement; on a narrow one the lines run on as one paragraph. Read aloud, the
 * prints are skipped and the lines read as the sentences they are.
 */
/** The prints the lead's tiles can hold (lib/leadTiles draws each). */
export type LeadTileName = 'ask' | 'idea' | 'pattern' | 'mark' | 'globe'

/** One line of the lead: the words before its print, the print, and the words after it. */
export interface LeadLineSpec {
  before: string
  tile: LeadTileName
  after: string
}

export const HOME_LEAD: readonly LeadLineSpec[] = [
  { before: 'Building is easier with people', tile: 'ask', after: 'to ask.' },
  { before: 'Bring an idea', tile: 'idea', after: 'and learn to build it,' },
  { before: 'or bring the thing you’re', tile: 'pattern', after: 'already making.' },
  { before: 'At Proto', tile: 'mark', after: 'each week, work on it' },
  { before: 'beside other builders, at any school', tile: 'globe', after: 'or none.' },
]

export type NoteIconName = 'grants' | 'handoff'

/** The fund, said once, beside the trips it would pay for. Coming soon: it isn't funded yet. */
export const FUND_NOTE: { text: string; link: Link } = {
  text: 'A travel fund for these is coming soon.',
  link: { label: 'About the fund', href: '/grants' },
}

// The tracks only say what's particular to each one: build night and demo night are for everyone,
// and the hero and the rhythm already say so. Each speaks to where someone is with what they're
// making (an idea they want to learn to build, a thing they're already building, a company), and
// the landing leads with how that feels (`feelings`), not with majors, schools or titles.
export interface Track {
  name: TrackName
  /** One of the trail's own glyphs, drawn large behind the card. */
  glyph: string
  /** Down the stair the light warms, as it does across the field: Start sky, Launch rose. */
  hue: Hue
  who: string
  /** A few words beside its name while its row is folded. */
  tag: string
  /** Endings for the landing's "For anyone who…", in this track's colour. */
  feelings: readonly string[]
  offers: readonly string[]
}

export const TRACKS_INTRO = {
  title: 'Three ways in',
  /** The landing's line over the ways in, finished by each track's feelings in turn. */
  lead: 'For anyone who',
  /** Its ending for screen readers, and when nothing moves. */
  still: 'wants to make something',
  lede: 'Three ways in. Pick the one that feels like you today, and move whenever you like.',
} as const

export const TRACKS: readonly Track[] = [
  {
    name: 'Start',
    glyph: '○',
    hue: 'sky',
    who: "You have an idea and want to learn how to build it. You don't need any experience, at any school or none.",
    tag: 'For an idea you want to learn to build',
    feelings: ["has an idea they can't shake", 'wants to learn how to build it', "hasn't built anything, yet"],
    offers: ['Workshops that take you from an idea to a first version', "Your first hackathon, on a team with someone who's done one", 'Help from builders when you get stuck'],
  },
  {
    name: 'Build',
    glyph: '>',
    hue: 'iris',
    who: "You're already building. Bring what you're working on and find people to build it with.",
    tag: "For what you're already building",
    feelings: ["can't stop tinkering", 'is already building something', 'loses track of time building'],
    offers: ['Team matching with other builders', 'Group trips to hackathons at other schools'],
  },
  {
    name: 'Launch',
    glyph: '_',
    hue: 'rose',
    who: "For builders turning an idea into a company, and the people who'll build it with them.",
    tag: 'For an idea that could be a company',
    feelings: ['wants to start something', 'sees a problem worth fixing', 'thinks it could be a company'],
    offers: ['Firesides with founders and investors', 'Builders who can make it with you', 'For BU students, a path into Spark! and Innovate@BU'],
  },
]

export interface Beat {
  when: string
  what: string
  detail: string
  /** Planned for later, not part of the first year. */
  later?: boolean
  /** The weeks of a typical semester it lands on, for the score on the home page. */
  weeks: readonly number[]
  /** The bigger the night, the warmer its colour in the score and the key. */
  hue: Hue
}

/** How a person's time at Proto goes, told beside the landing's journey picture (lib/journeyScene). */
export const JOURNEY = {
  /** The section's heading for screen readers; on screen the four steps are the heading. */
  title: 'Show up. Team up. Build. Ship.',
  /** Each step, what happens, and under the picture what it shows: a square of light, one piece each. */
  steps: [
    {
      name: 'Show up',
      text: "Come to a build night with an idea, or with something you've already started. You don't have to know how to build it yet.",
      scene: 'You bring a piece. Any piece.',
    },
    {
      name: 'Team up',
      text: 'Find people to build it with. Some are just starting and some have shipped before, and each brings a piece.',
      scene: 'Others bring theirs, and they fit.',
    },
    {
      name: 'Build',
      text: "Work on it every week, and learn each part as you get to it. When you're stuck, ask the room.",
      scene: 'Week by week it turns into one thing.',
    },
    {
      name: 'Ship',
      text: 'Show it at demo night or take it to a hackathon. Then start the next one.',
      scene: "It's the piece something bigger was missing.",
    },
  ],
} as const

export const RHYTHM_INTRO = {
  title: 'The rhythm',
  lede: 'Something every week, something bigger every month, something everyone shows up for each semester.',
} as const

export const RHYTHM: readonly Beat[] = [
  { when: 'Weekly', what: 'Build night', detail: "Bring what you're building, or come to learn how to start. There's food.", weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], hue: 'sky' },
  { when: 'About monthly', what: 'Hackathon trip', detail: 'We go as a group.', weeks: [4, 8, 12], hue: 'iris' },
  { when: 'Each semester', what: 'Demo night', detail: 'Anyone can show anything.', weeks: [14], hue: 'rose' },
  { when: 'Every two weeks', what: 'Fireside', detail: 'A founder or investor talks about how companies get built, then takes questions.', weeks: [2, 4, 6, 8, 10, 12], hue: 'iris' },
  { when: 'Year two', what: 'Our own hackathon', detail: 'A BU hackathon, run by us.', later: true, weeks: [], hue: 'rose' },
]

/** The score's columns: a semester, roughly week by week. */
export const SEMESTER = {
  weeks: 14,
  caption: 'Roughly how a semester runs, week by week',
  weekLabel: 'Week',
  later: 'Not yet: planned for year two',
  /** Under the score, until a week is picked: how to play it. */
  hint: {
    pointer: 'Run the pointer across the weeks, or click one',
    touch: 'Tap a week, or drag across them',
  },
} as const

export const NEXT_UP = {
  title: 'Next up',
  applyBy: 'Apply by',
  /** Beside the heading: what the rows are, and the order they're in. */
  allHackathons: 'Every hackathon',
  closes: 'Closes',
  /** In the days-left column on a deadline's last day, in place of "0 days". */
  lastDay: 'Today',
} as const

export const WINS_TITLE = 'Latest wins'

export const HOME_EMPTY = {
  deadlines: 'No open deadlines right now.',
} as const

export const JOIN_CTA: {
  title: string
  tag: string
  lede: string
  hint: string
  aside: readonly string[]
  footnote: readonly string[]
  cta: Link
} = {
  title: 'Come build with us',
  tag: 'Proto',
  lede: "There's no application. Bring an idea you want to learn to build, or what you're already working on, and we'll see you at build night.",
  hint: 'No application needed',
  aside: ['Nobody arrives ready.', 'We said come anyway.', 'They built something.'],
  footnote: ['* Build night,', 'every week'],
  cta: { label: 'Join Proto', href: '/join' },
}

/**
 * The ring of photos round the ask: the nights people have already had, from each event's own
 * photos. Each photo opens the night it's from.
 */
export const JOIN_RING = {
  /** The ring's name for screen readers. */
  label: 'Photos from past nights',
  /** How to turn it from the keyboard, read out once a photo has focus. */
  keys: 'Left and right arrow keys bring the next photo to the front. Each opens the night it’s from.',
} as const
