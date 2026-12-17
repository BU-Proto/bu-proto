// Copy for the Compete landing: a few words on hackathons, then a taste of each of Compete's pages
// with the way in. The hackathons and wins themselves live in D1 and are edited in the portal.

import type { Hue, Link, PageIntro } from './types'

export const COMPETE_INTRO: PageIntro = {
  path: '~/proto/compete',
  title: 'Compete',
  lede: 'A hackathon is a weekend sprint: a team, a problem and a day or two to build something real enough to demo. Proto goes together, about once a month, and you don’t have to code to come.',
}

/** What a hackathon is, in three numbers. General to hackathons, not promises about any one. */
export const HACKATHON_FACTS = [
  { figure: '24–36', unit: 'hours', text: 'Most run a weekend, start to demo.' },
  { figure: '2–4', unit: 'people', text: 'A team: someone to build, and someone to own the pitch, the users and the design.' },
  { figure: '1', unit: 'demo', text: 'It ends with every team showing what they made, and judges handing out prizes.' },
] as const

/** Above the title on each of Compete's pages, back to the landing. */
export const COMPETE_CRUMB: Link = { label: 'Compete', href: '/compete' }

export interface CompeteSection {
  id: 'hackathons' | 'travel-fund' | 'wins'
  to: string
  /** The verb, set small by the number. */
  step: string
  title: string
  text: string
  /** The way into its page. */
  more: string
  /** Iris for the trips, sky for the everyday help, rose for the peak. */
  hue: Hue
}

export const COMPETE_SECTIONS = {
  hackathons: {
    id: 'hackathons',
    to: '/compete/hackathons',
    step: 'Go',
    title: 'Where we’re headed',
    text: 'The next hackathons we’re going to, when applications close and how many of us are in.',
    more: 'Every upcoming hackathon',
    hue: 'iris',
  },
  fund: {
    id: 'travel-fund',
    to: '/compete/travel-fund',
    step: 'Get there',
    title: 'A travel fund, coming soon',
    text: 'So the bus, the train or the gas is never the reason you skip one.',
    more: 'How the fund will work',
    hue: 'sky',
  },
  wins: {
    id: 'wins',
    to: '/compete/wins',
    step: 'Win',
    title: 'What we’ve won',
    text: 'Every prize a Proto team has brought home goes on the record.',
    more: 'Every win',
    hue: 'rose',
  },
} as const satisfies Record<string, CompeteSection>

export const COMPETE_COPY = {
  nextUp: 'Next up',
  startsIn: (days: number) => (days === 0 ? 'Starts today' : `Starts in ${days} ${days === 1 ? 'day' : 'days'}`),
  applyBy: 'Apply by',
  going: (count: number) => `${count} of us going so far`,
  travelCovered: 'Travel covered by the hackathon',
  noTrips: 'Nothing on the board right now. New trips go up as soon as they’re planned.',
  amount: '$50–500',
  offerLine: 'toward getting there, paid before you go. Travel only, for any Proto member.',
  joinList: 'Add your name to the list',
  noWins: 'No wins posted yet. The first ones go up after the next hackathon.',
} as const
