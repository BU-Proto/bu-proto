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
  title: 'People from all over, building in Boston',
  body: 'Proto is free, at any school or none, and there’s no application. Bring an idea for an app, a device or a company and find people here to make it with.',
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
  link: { label: 'About the fund', href: '/compete/travel-fund' },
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
  /** The weeks of a typical semester it lands on, for the picture of one on the home page. */
  weeks: readonly number[]
  /** The bigger the night, the warmer its colour. */
  hue: Hue
}

/** How a person's time at Proto goes, told beside the landing's journey picture (lib/journeyScene). */
export const JOURNEY = {
  /** The section's heading for screen readers; on screen the four steps are the heading. */
  title: 'Show up. Team up. Build. Ship.',
  /** Each step, what happens, and under the picture what it shows: a record, one drawing each. */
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
  lede: 'Here’s roughly what happens over 14 weeks.',
} as const

/** In the order a semester brings them up: each is named as the light first gets to it. */
export const RHYTHM: readonly Beat[] = [
  { when: 'Thursdays, 6 to 8 PM', what: 'Build night', detail: "Bring what you're building, or come to learn how to start. There's food.", weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], hue: 'sky' },
  { when: 'Every two weeks', what: 'Fireside', detail: 'A founder or investor talks about how companies get built, then takes questions.', weeks: [2, 4, 6, 8, 10, 12], hue: 'iris' },
  { when: 'About once a month', what: 'Hackathon trip', detail: 'We go as a group.', weeks: [4, 8, 12], hue: 'iris' },
  { when: 'Each semester', what: 'Demo night', detail: 'Show a prototype, a pitch or just an idea.', weeks: [14], hue: 'rose' },
  { when: 'Year two', what: 'Our own hackathon', detail: 'A BU hackathon, run by us.', later: true, weeks: [], hue: 'rose' },
]

/** The semester as the picture draws it: how many weeks, and how it says they aren't exact. */
export const SEMESTER = {
  weeks: 14,
  /** Under the light, as it goes. */
  week: (week: number) => `About week ${week}`,
  later: 'Not yet, planned for year two',
  /** The name of the control that goes to a week, for screen readers and the keyboard. */
  go: 'Week of the semester',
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

export const WINS_TITLE = 'Wins'

export const HOME_EMPTY = {
  deadlines: 'No open deadlines right now.',
} as const

export const JOIN_CTA: {
  title: string
  /** The title with an idea typed into the landing's question: the idea follows it. */
  withIdea: string
  tag: string
  lede: string
  hint: string
  aside: readonly string[]
  footnote: readonly string[]
  cta: Link
} = {
  title: 'Come build with us',
  withIdea: 'Come build',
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

export interface Night {
  /** When it happens, small over the name. */
  when: string
  what: string
  line: string
  /** The page it lives on, and what the way there says. */
  where: Link
  /** A colour of its own, in the order the print's inks warm: sky, iris, rose. */
  hue: Hue
}

/**
 * What you get here, as a sum that adds up as the page scrolls: your idea (the one typed under the
 * question before it, IDEA, if there is one), plus four things Proto gives you, equals your first
 * version. Each thing holds the screen in turn while it's added, and the building build nights are
 * held in grows behind the page with them (lib/buildLight): one small lit
 * shape for the idea, which grows into the podium, the tower's lower boxes, its upper ones, its lights,
 * and for the total all of it in the dawn. It has a step for each line, in order, so a thing added or taken away here wants one there.
 */
export const NIGHTS: { title: string; start: string; total: string; nights: readonly Night[] } = {
  title: 'What you get here',
  /** What the reader brings: the sum's first line. */
  start: 'Your idea',
  /** What it all adds up to: the sum's last line. */
  total: 'your first version.',
  nights: [
    {
      when: 'Thursdays, 6 to 8 PM',
      what: 'A room to work in',
      line: 'Food, and workshops if you’ve never built anything before. You don’t need an idea yet.',
      where: { label: 'See what’s on', href: '/events' },
      hue: 'sky',
    },
    {
      when: 'At build night',
      what: 'People to build with',
      line: 'Each one opens with everyone saying what they’re working on and what they need. We match teams too.',
      where: { label: 'Join Proto', href: '/join' },
      hue: 'iris',
    },
    {
      when: 'Every two weeks',
      what: 'Founders to ask',
      line: 'A founder or investor comes to BU to talk, and you can ask them questions.',
      where: { label: 'See the firesides', href: '/events#firesides' },
      hue: 'iris',
    },
    {
      when: 'Each semester, at demo night',
      what: 'A night to show it',
      line: 'Show what you made, finished or not.',
      where: { label: 'See what’s on', href: '/events' },
      hue: 'rose',
    },
  ],
}

export interface IdeaCopy {
  question: string
  /** Under the line, before anything is typed and after. */
  hint: string
  typed: string
  /** Ideas that type themselves where the reader's would go. */
  examples: readonly string[]
}

/**
 * The question the sum opens on, and the thread of the rest of the page: what's typed here is the
 * sum's first line, what the ask at the page's end says to come and build, and what the join
 * form's "What you're building" starts with. The examples are the hero's four kinds of thing, an
 * app, a device, a design and a company, each short enough for one line.
 */
export const IDEA: IdeaCopy = {
  question: 'What do you want to build?',
  hint: 'Type anything, or keep scrolling.',
  typed: 'Now keep scrolling.',
  examples: [
    'a plant that texts you when it’s thirsty',
    'an app that splits the rent',
    'a chair that folds flat',
    'a laundry company for dorms',
    'a bike light that sees cars',
    'a map of every free piano',
  ],
}

/**
 * The landing under the sum: what's on next and what it has come to, each set as lines like the
 * sum's own (components/LandingLines). The next nights carry the sum's plus, the wins its equals.
 */
export const HOME_LINES = {
  nights: {
    title: 'What’s on',
    /** Beside the title, once there are more coming than the landing shows. */
    count: (shown: number, total: number) => `Next ${shown} of ${total}`,
    all: 'All events',
    /** On the open poster, beside the arrow. */
    go: 'See the details',
  },
  wins: {
    title: 'Wins',
    count: (shown: number, total: number) => `${shown} newest of ${total}`,
    all: 'All wins',
    /** The next hackathon to apply to, on one line (components/LandingLines). */
    next: (name: string, day: string) => `Next to go for: ${name}, apply by ${day}`,
    /** The next few hackathons, after the wins (components/NextHackathons). */
    hackathons: {
      title: 'Next hackathons',
      all: 'All hackathons',
      /** When one with no deadline listed begins. */
      starts: (days: number) => (days === 0 ? 'Starts today' : days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`),
      /** A real deadline. */
      deadline: (day: string, days: number) => `Apply by ${day}, ${days === 0 ? 'last day' : days === 1 ? '1 day left' : `${days} days left`}`,
    },
  },
} as const
