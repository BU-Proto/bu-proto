// Copy for the home page. The next event, deadlines and wins are content in D1 (edited in the
// portal at /admin); the copy around them lives here.

import type { Hue, Link, TrackName } from './types'

export const HERO_COPY = {
  headline: 'Anyone can build anything. Start here.',
  /** The browser tab's title on the home page, after the name. */
  tab: 'A home in Boston for people who build things',
} as const

export type NoteIconName = 'grants' | 'handoff'

/** The fund, said once, beside the trips it would pay for. Coming soon: it isn't funded yet. */
export const FUND_NOTE: { text: string; link: Link } = {
  text: 'A travel fund for these is coming soon.',
  link: { label: 'About the fund', href: '/grants' },
}

// The tracks only say what's particular to each one: build night and demo night are for everyone,
// and the hero and the rhythm already say so.
export interface Track {
  name: TrackName
  /** One of the trail's own glyphs, drawn large behind the card. */
  glyph: string
  /** Down the stair the light warms, as it does across the field: Start sky, Launch rose. */
  hue: Hue
  who: string
  offers: readonly string[]
}

export const TRACKS_INTRO = {
  title: 'Three ways in',
  lede: 'Pick the one that fits today. Move whenever you like.',
} as const

export const TRACKS: readonly Track[] = [
  {
    name: 'Start',
    glyph: '○',
    hue: 'sky',
    who: 'Anyone, any school or none, no projects yet.',
    offers: [
      'Beginner workshops',
      '"First hackathon" squads paired with a veteran',
      'Project and resume help',
    ],
  },
  {
    name: 'Build',
    glyph: '>',
    hue: 'iris',
    who: 'Hackathon regulars and side-project people.',
    offers: ['Team matching', 'Group trips to HackMIT, PennApps and more'],
  },
  {
    name: 'Launch',
    glyph: '_',
    hue: 'rose',
    who: 'People turning what they built into a company.',
    offers: ['Firesides with founders and investors', 'For BU students, a path into Spark! and Innovate@BU'],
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

/** How a person's time at Proto goes, drawn as the ASCII journey on the landing. */
export const JOURNEY = {
  title: 'Show up. Team up.\nBuild. Ship.',
  lede: 'Nobody arrives with a plan. You come to a build night with half an idea, find people, and by the end of the semester it’s on a stage.',
  steps: [
    { name: 'Show up', text: 'Come to a build night with an idea, or without one. Everyone starts in the same loose crowd.' },
    { name: 'Team up', text: 'Ideas narrow down to one, and strangers turn into a team that’s building it.' },
    { name: 'Build', text: 'Keep what works and cut what doesn’t, week after week, with people around to ask.' },
    { name: 'Ship', text: 'Take it to a hackathon or to demo night, and put it in front of people.' },
  ],
} as const

export const RHYTHM_INTRO = {
  title: 'The rhythm',
  lede: 'Something every week, something bigger every month, something everyone shows up for each semester.',
} as const

export const RHYTHM: readonly Beat[] = [
  { when: 'Weekly', what: 'Build night', detail: 'Open to everyone, with food.', weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], hue: 'sky' },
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
} as const

export const NEXT_UP = {
  title: 'Next up',
  applyBy: 'Apply by',
  allEvents: 'All events',
  allHackathons: 'Every hackathon',
  closes: 'Closes',
} as const

export const WINS_TITLE = 'Latest wins'

export const HOME_EMPTY = {
  next: {
    title: 'Nothing on the calendar yet',
    text: 'This semester’s build nights, firesides and demo night are being planned now. Join Proto and we’ll email you before the first one.',
    link: { label: 'Join to hear first', href: '/join' },
  },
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
  lede: 'No application and no experience needed. Tell us your track and we’ll see you at build night.',
  hint: 'No application needed',
  aside: ['Nobody arrives ready.', 'We said come anyway.', 'They built something.'],
  footnote: ['* Build night,', 'every week'],
  cta: { label: 'Join Proto', href: '/join' },
}

/** The two groups, offered side by side after the semester's journey: a name, one line, a link. */
export const GROUP_WAYS = {
  title: 'Two groups to join',
  ways: [
    {
      name: 'Engineering',
      line: 'Build with code and hardware, from a first project to your tenth hackathon.',
      link: { label: 'See Engineering', href: '/engineering' },
    },
    {
      name: 'Business',
      line: 'Pitch, find customers and raise money. No business background needed.',
      link: { label: 'See Business', href: '/business' },
    },
  ],
} as const
