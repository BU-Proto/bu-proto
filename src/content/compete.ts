// Copy for the Compete page: where to go, how to get there and what we've won, as three chapters.
// The hackathons and wins themselves live in D1 and are edited in the portal at /admin.

import type { Hue, PageIntro } from './types'

export const COMPETE_INTRO: PageIntro = {
  path: '~/proto/compete',
  title: 'Compete',
  lede: 'Where we’re headed next, how we’ll help you get there, and what Proto teams have won. Hackathons for now; more ways to compete as they come.',
}

export interface Chapter {
  /** The anchor, so /compete#travel-fund lands on it. Old /hackathons, /grants and /wins links use these. */
  id: 'hackathons' | 'travel-fund' | 'wins'
  /** The verb in the contents row. */
  step: string
  title: string
  lede: string
  /** The chapter's colour: iris for the trips, sky for the everyday help, rose for the peak. */
  hue: Hue
}

export const CHAPTERS = [
  {
    id: 'hackathons',
    step: 'Go',
    title: 'Upcoming hackathons',
    lede: 'When applications close and how many of us are going. You don’t have to code to go: every team needs someone to own the pitch, the users and the design. Each card opens the hackathon’s own site.',
    hue: 'iris',
  },
  {
    id: 'travel-fund',
    step: 'Get there',
    title: 'A travel fund for getting there',
    lede: 'Small, fast travel grants, so the cost of getting there is never the reason you skip a hackathon.',
    hue: 'sky',
  },
  {
    id: 'wins',
    step: 'Win',
    title: 'What we’ve won',
    lede: 'Prizes Proto teams have brought home, newest first.',
    hue: 'rose',
  },
] as const satisfies readonly Chapter[]

/** The contents row: one line under each step saying where it stands right now. */
export const CHAPTER_NOW = {
  label: 'On this page',
  next: (name: string, when: string) => `Next: ${name}, ${when}`,
  noTrips: 'Nothing on the board yet',
  fund: 'Coming soon: join the interest list',
  wins: (count: number) => (count === 0 ? 'The first ones go up soon' : `${count} ${count === 1 ? 'win' : 'wins'} so far`),
} as const
