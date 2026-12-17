// Copy for the about page: a short pitch for someone new, told as they scroll, not a page to read.
// A first screen, what the name means, the idea in four lines, that it isn't only for people who
// code, what you get here, the way to get more involved, and the ask. Keep every line short. Every fact here is one
// the rest of the site already states (the landing, join, events, board and roles copy); say
// nothing new about Proto here that isn't true there first.

import type { Hue, Link } from './types'

export const ABOUT_INTRO = {
  /** The browser tab's title. */
  tab: 'About Proto',
  title: 'A home in Boston for people who build things',
  lede: 'Bring an idea. We’ll help you start.',
  /** Under the first screen's words: there's more below. */
  cue: 'Scroll',
} as const

export interface Sense {
  /** The word the headword turns into for this sense, spelled out in cells. */
  word: string
  /** What kind of word it is, small, as a dictionary says it. */
  label: string
  text: string
  /** The colour of the part of the word after "proto", and of the sense's number. */
  hue?: Hue
  /** Ends on the site's cursor, as the name does. */
  cursor?: boolean
}

/**
 * What the name means, set as a dictionary's entry, a sense to a screen: the headword gathers,
 * then turns into each sense's word in turn while the sense is said large under it, the last of
 * them us. The first three are the word's own (Greek prōtos, first; a prototype; a protostar,
 * which starts as a cloud drawing itself together).
 */
export const DEFINITION: { title: string; word: string; say: string; kind: string; senses: readonly Sense[] } = {
  title: 'What’s in the name',
  word: 'proto',
  say: '/ˈproʊ.toʊ/',
  kind: 'prefix, noun',
  senses: [
    { word: 'prōtos', label: 'Greek: first', text: 'The earliest form of a thing, before anyone is sure what it will be.' },
    { word: 'prototype', label: 'noun', text: 'The first version you make, to find out if the idea works. It’s allowed to be rough.', hue: 'sky' },
    { word: 'protostar', label: 'noun', text: 'A star before it lights. It starts as a loose cloud, pulling itself together.', hue: 'iris' },
    { word: 'Proto', label: 'that’s us', text: 'A home in Boston for making your first version of anything, with people to ask.', hue: 'rose', cursor: true },
  ],
}

/**
 * That it isn't only for people who code: one line, "Bring ___", the kinds of thing someone might
 * bring going past it as the page scrolls, each lit as it finishes the line, the last of them the
 * reader's own. They're examples of what an idea can be, not a list of what's been made (that's
 * the wins). The lede is the landing's and the events page's own words.
 */
export const IDEAS = {
  title: 'It doesn’t have to be an app',
  lede: 'Engineers, designers and business people all have a seat. A pitch deck or a round of customer calls counts as much as code.',
  /** Said once, held on screen, and finished by each thing as it passes. */
  lead: 'Bring',
  items: ['an app', 'a brand', 'a film', 'a nonprofit', 'a robot', 'a zine', 'a podcast', 'a board game'],
  /** What finishes the line last, and stays lit: the reader's own. Then the way in. */
  yours: 'yours.',
  join: { label: 'Join Proto', href: '/join' } satisfies Link,
} as const

/** A run of a line's words, in a colour when it's one of the words the line turns on. */
export type Phrase = readonly [text: string, hue?: Hue]

/**
 * The idea, in four lines, lit a word at a time as the page scrolls through them. The words they
 * turn on take the tracks' colours: the idea sky, the building iris, the start rose.
 */
export const MANIFESTO: { label: string; lines: readonly (readonly Phrase[])[]; facts: readonly string[] } = {
  label: 'What Proto is for',
  lines: [
    [['You have an '], ['idea.', 'sky']],
    [['You don’t have to know how to '], ['build', 'iris'], [' it yet.']],
    [['You need a room, people to ask and a reason to '], ['start.', 'rose']],
    [['That’s Proto.']],
  ],
  /** What it asks of you, under the last line: nothing. */
  facts: ['Free', 'No application', 'No experience needed'],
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
      when: 'Whenever you’re stuck',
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
      when: 'Every semester, at demo night',
      what: 'A night to show it',
      line: 'Anyone can show anything, finished or not.',
      where: { label: 'See what’s on', href: '/events' },
      hue: 'rose',
      shape: 'rays',
    },
  ],
}

/**
 * For someone the pitch has landed with: the way to do more than show up. A lead in two voices,
 * then a line the open roles finish in turn ("…its next Head of Media"), each pitched in its own
 * words from the portal (who it suits, what you'd run, what you get) with the way to apply. How Proto is run is as the roles page says it; the roles themselves, and
 * who runs it now, come from the portal.
 */
export const INVOLVED = {
  id: 'involved',
  /** The section's name, for screen readers. */
  label: 'Get involved',
  open: 'Like where this is going?',
  rest: 'Proto is run by students, and you can help run it. We don’t ask for experience. We look for drive.',
  /** The line each open role finishes. */
  lead: 'Proto is looking for its next',
  apply: 'Apply for this role',
  /** "All 5 open roles", the way to the whole list. */
  all: (count: number) => (count === 1 ? 'The open role' : `All ${count} open roles`),
  /** The row of every open role's name, for screen readers. */
  pick: 'Open roles',
  /** With nothing open, or when the roles couldn't load: what's said, and the way to the list. */
  none: 'Every role is taken for now. Tell us what you’d run.',
  roles: { label: 'See the roles', href: '/board#roles' } satisfies Link,
  /** `leaders` is who holds the president roles in the portal, or null before anyone does. */
  who: (leaders: { names: string; title: string } | null) =>
    [
      'Proto is run by BU students who build things themselves.',
      leaders && `${leaders.names} ${leaders.names.includes(' and ') ? 'are' : 'is'} ${leaders.title}.`,
    ]
      .filter(Boolean)
      .join(' '),
  board: { label: 'Meet the board', href: '/board' } satisfies Link,
} as const

/**
 * The ask, at the end of the page, on the field's dawn. The words are the landing's own (JOIN_CTA:
 * its three lines, its title, its lede and its button); what's added here is the next night anyone
 * can come to, counted down.
 */
export const ASK = {
  /** Over the next event anyone can come to. */
  next: 'The next one you can come to',
} as const
