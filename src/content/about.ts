// Copy for the about page: what Proto is, why it exists, what it offers and who runs it. Every
// fact here is one the rest of the site already states (the landing, join, board, fund and
// playbook copy); say nothing new about Proto here that isn't true there first.

import { BUILD_NIGHT_COVERS, EVENT_COVERS, HACKATHON_COVER, type CoverPhoto } from './covers'
import type { Hue, Link } from './types'

export const ABOUT_INTRO = {
  /** The browser tab's title. */
  tab: 'About Proto',
  title: 'A weekly build night for anyone in Boston',
  lede: 'Thursdays, 6 to 8 PM at Spark! It’s free, and you don’t have to be a student. We also go to hackathons as a group and hold a demo night each semester.',
} as const

/** The tracks themselves come from the landing's TRACKS, so the two never disagree. */
export const WHAT = {
  title: 'What Proto is',
  text: 'People in Boston who are making something, or want to start, working on it in the same room every week. It’s for engineers, designers and business people. You don’t need an idea, a team or any experience, and there’s no application.',
  tracksLead: 'There are three tracks, and you can switch any time.',
} as const

export const WHY = {
  title: 'Why it exists',
  text: 'It’s easier to build something when there are people around to ask. Proto is there so anyone in Boston has that every week.',
} as const

export interface Offer {
  name: string
  text: string
  /** The page it lives on. */
  where: Link
  /** Not running yet: said first, in the "not yet" colour. */
  soon?: string
}

/** One of the nights: in the colour it has on the landing, with a credited picture of campus. */
export interface Night extends Offer {
  hue: Hue
  photo: CoverPhoto
}

export const OFFER = {
  id: 'offer',
  title: 'What we offer',
  lede: 'Each of these has a page of its own. Here’s what it is and where to find it.',
  /** The nights: the bigger, the warmer. */
  nights: [
    {
      name: 'Build nights',
      text: 'Thursdays, 6 to 8 PM at Spark!, open to everyone, with food. It opens with a quick round of what everyone’s working on and what they need, and a pitch deck or a round of customer calls counts as much as code. Bring a project or just come.',
      where: { label: 'Events', href: '/events' },
      hue: 'sky',
      photo: BUILD_NIGHT_COVERS[1]!,
    },
    {
      name: 'Hackathon trips and teams',
      text: 'About once a month we go to a hackathon as a group, with team matching and a veteran for your first one.',
      where: { label: 'Upcoming hackathons', href: '/compete/hackathons' },
      hue: 'iris',
      photo: HACKATHON_COVER,
    },
    {
      name: 'Firesides',
      text: 'Every two weeks. A founder or investor talks, and you can ask them questions.',
      where: { label: 'Firesides', href: '/events#firesides' },
      hue: 'iris',
      photo: EVENT_COVERS.Fireside,
    },
    {
      name: 'Demo night',
      text: 'Each semester. Show a prototype, a startup idea or a pitch, finished or not.',
      where: { label: 'Events', href: '/events' },
      hue: 'rose',
      photo: EVENT_COVERS['Demo night'],
    },
  ] satisfies Night[],
  /** Everything else, each with a page of its own. */
  rest: [
    {
      name: 'Pitch nights',
      text: 'Practice a pitch in front of people who build, then take it to a competition. Our business playbook covers customers, pitching and money.',
      where: { label: 'Business playbook', href: '/playbooks/business' },
    },
    {
      name: 'The playbook',
      text: 'Ten guides to hackathons, from Proto teams that have won them.',
      where: { label: 'Hackathon playbook', href: '/playbooks/hackathons' },
    },
    {
      name: 'Wins and track record',
      text: 'What people built and took home, from hackathon prizes to pitch competitions, launches and funding, and where Proto people have worked.',
      where: { label: 'Wins', href: '/compete/wins' },
    },
    {
      name: 'Startup programs',
      text: 'What’s open to people building a company across Boston, and for BU students a path into Spark! and Innovate@BU. We’re affiliated with Spark!; nothing is official with Innovate@BU yet.',
      where: { label: 'What each one does', href: '/resources' },
    },
    {
      name: 'Hackathon travel fund',
      soon: 'Coming soon.',
      text: 'Small travel grants to help pay for getting to a hackathon. It isn’t funded yet, so nobody can apply.',
      where: { label: 'About the fund', href: '/compete/travel-fund' },
    },
  ] satisfies Offer[],
} as const

export const WHO = {
  title: 'Who runs it',
  /** `leaders` is who holds the president roles in the portal, or null before anyone does. */
  text: (leaders: { names: string; title: string } | null) =>
    [
      'Proto is run by BU students who build things themselves.',
      leaders && `${leaders.names} ${leaders.names.includes(' and ') ? 'are' : 'is'} ${leaders.title}.`,
    ]
      .filter(Boolean)
      .join(' '),
  /** Before the seats still open, which come from the board page's own list. */
  openLead: 'Seats still open',
  board: { label: 'Meet the board', href: '/board' } satisfies Link,
  apply: { label: 'Apply for a seat', href: '/board#roles' } satisfies Link,
} as const
