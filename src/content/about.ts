// Copy for the about page: what Proto is, said straight, for someone new. A first screen, the idea
// in four lines, what you get here (the one held screen),
// every part of Proto in some depth, the way to get more involved, and the ask. Every fact here is
// one the rest of the site already states (the landing, join, events, compete, resources, founders,
// board and roles copy); say nothing new about Proto here that isn't true there first.

import type { Hue, Link } from './types.ts'

export const ABOUT_INTRO = {
  /** The browser tab's title. */
  tab: 'About Proto',
  title: 'A home in Boston for people who build things',
  /** Who it is, then who it's for: the footer's and the board's words, and the landing's ask. */
  lede: 'Started at BU and run by students. Bring an idea, or what you’re already building.',
} as const

/** A run of a line's words, in a colour when it's one of the words the line turns on. */
export type Phrase = readonly [text: string, hue?: Hue]

/**
 * The idea, in four lines, set large. The words they turn on take the tracks' colours: the idea
 * sky, the building iris, the start rose.
 */
export const MANIFESTO: { label: string; lines: readonly (readonly Phrase[])[] } = {
  label: 'What Proto is for',
  lines: [
    [['You have an '], ['idea.', 'sky']],
    [['You don’t have to know how to '], ['build', 'iris'], [' it yet.']],
    [['You need a room, people to ask and a reason to '], ['start.', 'rose']],
    [['That’s Proto.']],
  ],
}

export interface Figure {
  /** Set very large, in its colour: a number or a word. */
  figure: string
  /** What the figure is of, read straight on from it: "$0" "to join, with no application". */
  label: string
  hue: Hue
}

/**
 * What makes Proto different, as four figures to take in at a glance, not sentences to read: what
 * it costs, what it asks you to know, who can come, and how often it's there. Each is the join
 * page's and the landing's own facts.
 */
export const DIFFERENT: { title: string; figures: readonly Figure[] } = {
  title: 'What makes Proto different',
  figures: [
    { figure: '$0', label: 'to join, with no application', hue: 'sky' },
    { figure: '0', label: 'experience needed. You can come without knowing how to code', hue: 'iris' },
    { figure: 'Any', label: 'school, or none. It’s for anyone in Boston', hue: 'rose' },
    { figure: '1×', label: 'a week, a room to work in, with food and people to ask', hue: 'sky' },
  ],
}

export interface Night {
  /** When it happens, small over the name. */
  when: string
  what: string
  line: string
  /** The page it lives on, and what the way there says. */
  where: Link
  /** A colour of its own, in the order the print's inks warm: sky, iris, rose. */
  hue: Hue
  /** The picture the field behind the page turns into while this holds the screen (dither-field's shapes). */
  shape: 'trails' | 'eclipse' | 'ripple' | 'rays'
}

/**
 * What you get here, as a sum that adds up as the page scrolls: your idea, plus four things Proto
 * gives you, equals your first version. Each thing holds the screen in turn while it's added, the
 * field behind turning into a picture of its own for it: light climbing for somewhere to start, a
 * ring of light for people to build with, rings going out for the people who come to speak, shafts
 * of light for the night it's shown. For the total the field is the page's own picture again, the
 * planet's edge coming up along the foot.
 */
export const NIGHTS: { title: string; start: string; total: string; nights: readonly Night[] } = {
  title: 'What you get here',
  /** What the reader brings: the sum's first line. */
  start: 'Your idea',
  /** What it all adds up to: the sum's last line. */
  total: 'your first version.',
  nights: [
    {
      when: 'Every week, at build night',
      what: 'A place to start',
      line: 'A room, food and workshops that take you from an idea to a first version. Come with nothing yet.',
      where: { label: 'See what’s on', href: '/events' },
      hue: 'sky',
      shape: 'trails',
    },
    {
      when: 'Whenever you need them',
      what: 'People to build with',
      line: 'Team matching, and builders who help when you’re stuck. Whatever you’re good at, someone needs it.',
      where: { label: 'Join Proto', href: '/join' },
      hue: 'iris',
      shape: 'eclipse',
    },
    {
      when: 'Every two weeks',
      what: 'People who’ve done it',
      line: 'We bring founders and investors to BU. They talk, then you ask.',
      where: { label: 'See the firesides', href: '/events#firesides' },
      hue: 'iris',
      shape: 'ripple',
    },
    {
      when: 'Each semester, at demo night',
      what: 'A night to show it',
      line: 'Anyone can show anything, finished or not.',
      where: { label: 'See what’s on', href: '/events' },
      hue: 'rose',
      shape: 'rays',
    },
  ],
}

export interface Program {
  name: string
  /** How often, or how you get in. For the three nights it's set very large, as the row's picture. */
  when: string
  /** What it is, in a sentence or two. */
  text: string
  /** What's in it: a line or two. */
  points: readonly string[]
  /** The page it lives on. */
  where: Link
  hue: Hue
  /** Not running yet: said after its points, quietly. */
  soon?: string
}

/**
 * Everything Proto runs, in two tiers so it reads as a few things and not a list. The three kinds
 * of night come first, a row each, how often set very large on one side and what it is on the
 * other, the sides swapping row by row. Then what's there in between, four across. Each line is
 * said on the part's own page first (events, founders, compete, resources); keep them in step.
 */
export const PROGRAMS: { title: string; lede: string; nights: readonly Program[]; betweenTitle: string; between: readonly Program[] } = {
  title: 'Everything we run',
  lede: 'Three kinds of night, and what’s there in between.',
  nights: [
    {
      name: 'Build night',
      when: 'Every week',
      text: 'It starts with a quick round: what you’re working on, and what you need. Bring code, a deck, a design or just an idea.',
      points: ['You can come without knowing how to code', 'Learn each part as you get to it'],
      where: { label: 'See what’s on', href: '/events' },
      hue: 'sky',
    },
    {
      name: 'Fireside',
      when: 'Every two weeks',
      text: 'A founder or investor talks about how companies get built, then takes questions.',
      points: ['Ask a question or just listen', 'You don’t need to be building anything yet'],
      where: { label: 'See the firesides', href: '/events#firesides' },
      hue: 'iris',
    },
    {
      name: 'Demo night',
      when: 'Each semester',
      text: 'Anyone can show anything: a prototype, a pitch or an idea, finished or not.',
      points: [],
      where: { label: 'See what’s on', href: '/events' },
      hue: 'rose',
    },
  ],
  betweenTitle: 'And in between',
  between: [
    {
      name: 'Business playbook',
      when: 'Any time',
      text: 'Short guides for the company side of building: pitching, finding customers, finding a co-founder and raising money.',
      points: [],
      where: { label: 'Read the playbook', href: '/business/playbook' },
      hue: 'sky',
    },
    {
      name: 'Founders Circle',
      when: 'By application',
      text: 'A small group inside Proto for founders who are already building. Everything else at Proto stays open to everyone.',
      points: [],
      where: { label: 'Founders Circle', href: '/founders' },
      hue: 'iris',
    },
    {
      name: 'Compete',
      when: 'When you want to test it',
      text: 'Where we’re headed next, how we’ll help you get there, and what Proto teams have won.',
      points: [],
      soon: 'Coming soon: a travel fund.',
      where: { label: 'Compete', href: '/compete' },
      hue: 'rose',
    },
    {
      name: 'Beyond Proto',
      when: 'Run by others, not by us',
      text: 'Spark! and Innovate@BU, the two places at BU we send people when a project needs more, and what’s open to anyone around Boston.',
      points: [],
      where: { label: 'Resources', href: '/resources' },
      hue: 'sky',
    },
  ],
}

/**
 * Who runs it and how it stands with BU, said once (the privacy page's words), and the way to
 * reach us for whoever wants to work with us: to speak, to partner, to ask (the board page's
 * words). The people themselves come from the portal (components/about/AboutTeam).
 */
export const TEAM = {
  title: 'Who runs it',
  standing: 'Started and run by students at BU. Affiliated with Spark!, and not an official part of BU or Innovate@BU.',
  board: { label: 'Meet the board', href: '/board' } satisfies Link,
  /** Before the address: who should write. */
  contact: 'Questions, sponsorships or a project you want to pitch:',
} as const

export interface Step {
  name: string
  text: string
  /** The way on from it, where it has one page to go to. */
  where?: Link
  hue: Hue
}

/**
 * For someone the pitch has landed with: how to get more involved, as three steps, each a little
 * more than the last. Come to a night, join, then help run it, where the open roles are named,
 * each a link to its own page and its application. What each step says is the events, join and
 * roles pages' own words; the roles themselves, and who runs it now, come from the portal.
 */
export const INVOLVED: {
  id: string
  title: string
  lede: string
  steps: readonly [Step, Step, Step]
  rolesLabel: string
  untilFilled: string
  all: (count: number) => string
  none: string
  roles: Link
} = {
  id: 'involved',
  title: 'Want to get more involved?',
  lede: 'Each a little more than the last. Stop at whichever one suits you.',
  steps: [
    {
      name: 'Come to a night',
      text: 'Every event is open to everyone, whatever you’re building.',
      where: { label: 'See what’s on', href: '/events' },
      hue: 'sky',
    },
    {
      name: 'Join',
      text: 'Tell us who you are and where you are with what you’re making. Any email works, and we’ll email you before the next build night.',
      where: { label: 'Join Proto', href: '/join' },
      hue: 'iris',
    },
    {
      name: 'Help run it',
      text: 'A head for each division and not much hierarchy. We don’t ask for experience. We look for drive.',
      hue: 'rose',
    },
  ],
  /** Over the open roles, under the last step. */
  rolesLabel: 'Open now',
  /** A role with no apply-by day of its own (the roles page's words). */
  untilFilled: 'Open until filled',
  /** "All 5 open roles", the way to the whole list. */
  all: (count) => (count === 1 ? 'The open role' : `All ${count} open roles`),
  /** With nothing open: what's said, over the way to the list. */
  none: 'Every role is taken for now. Tell us what you’d run.',
  roles: { label: 'See the roles', href: '/roles' },
}
