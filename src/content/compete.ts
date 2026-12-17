// Copy for the Compete landing: a short intro, then a way into each of its pages. The hackathons
// and wins themselves live in D1 and are edited in the portal at /admin.

import type { Hue, Link, PageIntro } from './types'

export const COMPETE_INTRO: PageIntro = {
  path: '~/proto/compete',
  title: 'Compete',
  lede: 'Proto goes to hackathons together. Pick one, we’ll help you get there, and what your team wins goes on the record.',
}

/** A few lines under the intro on how the three fit together. */
export const COMPETE_ABOUT = [
  'About once a month a group of us goes to a hackathon, with team matching on the way and someone who’s been before for your first one. You don’t have to code: every team needs someone to own the pitch, the users and the design.',
  'Hackathons for now. Pitch competitions and other ways to compete join them here as they come.',
] as const

/** Above the title on each of Compete's pages, back to the landing. */
export const COMPETE_CRUMB: Link = { label: 'Compete', href: '/compete' }

export interface CompetePart {
  to: '/compete/hackathons' | '/compete/travel-fund' | '/compete/wins'
  /** The verb, set small above the name. */
  step: string
  name: string
  text: string
  /** Iris for the trips, sky for the everyday help, rose for the peak. */
  hue: Hue
}

/** Compete's three pages, in the order you'd live them. */
export const COMPETE_PARTS = [
  {
    to: '/compete/hackathons',
    step: 'Go',
    name: 'Upcoming hackathons',
    text: 'Where we’re headed next, when applications close and how many of us are going.',
    hue: 'iris',
  },
  {
    to: '/compete/travel-fund',
    step: 'Get there',
    name: 'Travel fund',
    text: 'Small, fast travel grants, so the cost of getting there is never the reason you skip one.',
    hue: 'sky',
  },
  {
    to: '/compete/wins',
    step: 'Win',
    name: 'Wins',
    text: 'The prizes Proto teams have brought home, and the schools we’ve won at.',
    hue: 'rose',
  },
] as const satisfies readonly CompetePart[]

/** One line on each card saying where it stands right now. */
export const COMPETE_NOW = {
  label: 'Compete’s pages',
  next: (name: string, when: string) => `Next: ${name}, ${when}`,
  noTrips: 'Nothing on the board yet',
  fund: 'Coming soon: join the interest list',
  wins: (count: number) => (count === 0 ? 'The first ones go up soon' : `${count} ${count === 1 ? 'win' : 'wins'} so far`),
} as const
