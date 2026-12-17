// Copy for the Compete landing: a few words on hackathons, then a taste of each of Compete's pages
// with the way in. The hackathons and wins themselves live in D1 and are edited in the portal.

import type { Link, PageIntro } from './types'

export const COMPETE_INTRO: PageIntro = {
  path: '~/proto/compete',
  title: 'Compete',
  lede: 'At a hackathon, a small team spends a weekend building something, then shows it to judges. We go to about one a month as a group, and you don’t have to code to come.',
}

/** What a hackathon is, in three numbers. General to hackathons, not promises about any one. */
export const HACKATHON_FACTS = [
  { figure: '24–36', unit: 'hours', text: 'Most run a weekend, start to demo.' },
  { figure: '2–4', unit: 'people', text: 'A team: someone to build, and someone to own the pitch, the users and the design.' },
  { figure: '1', unit: 'demo', text: 'It ends with every team showing what they made, and judges handing out prizes.' },
] as const

/** Above the title on each of Compete's pages, back to the landing. */
export const COMPETE_CRUMB: Link = { label: 'Compete', href: '/compete' }

/** The row at the top of the hackathons page: Compete's own pages, and its playbook. */
export const COMPETE_TABS = [
  { label: 'Overview', href: '/compete' },
  { label: 'Hackathons', href: '/compete/hackathons' },
  { label: 'Wins', href: '/compete/wins' },
  { label: 'Playbook', href: '/playbooks/hackathons' },
  { label: 'Travel fund', href: '/compete/travel-fund' },
] as const satisfies readonly Link[]

export const COMPETE_TABS_LABEL = 'Compete’s pages'

export interface CompeteSection {
  id: 'hackathons' | 'travel-fund' | 'wins'
  to: string
  title: string
  text: string
  /** The way into its page. */
  more: string
}

export const COMPETE_SECTIONS = {
  hackathons: {
    id: 'hackathons',
    to: '/compete/hackathons',
    title: 'Hackathons you can apply to',
    text: 'The next ones coming up, soonest first.',
    more: 'Every upcoming hackathon',
  },
  fund: {
    id: 'travel-fund',
    to: '/compete/travel-fund',
    title: 'A travel fund, coming soon',
    text: 'Help paying for the bus, the train or the gas.',
    more: 'How the fund will work',
  },
  wins: {
    id: 'wins',
    to: '/compete/wins',
    title: 'What we’ve won',
    text: 'Every prize a Proto team has brought home goes on the record.',
    more: 'Every win',
  },
} as const satisfies Record<string, CompeteSection>

export const COMPETE_COPY = {
  going: (count: number) => `${count} of us going`,
  noTrips: 'Nothing open to apply to right now. New hackathons go up as soon as they’re planned.',
  amount: '$50–500',
  offerLine: 'toward getting there, paid before you go. Travel only, for any Proto member.',
  joinList: 'Add your name to the list',
  noWins: 'No wins posted yet. The first ones go up after the next hackathon.',
} as const
