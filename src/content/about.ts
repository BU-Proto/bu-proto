// Copy for the about page: what Proto is, why it exists, what it offers and who runs it. Every
// fact here is one the rest of the site already states (the landing, join, board, fund and
// playbook copy); say nothing new about Proto here that isn't true there first.

import type { Hue, Link } from './types'

export const ABOUT_INTRO = {
  /** The browser tab's title. */
  tab: 'About Proto',
  title: 'A home in Boston for people who build things',
  lede: 'Free and open to anyone in Boston, at any school or none: a build night every week, trips to hackathons as a group, and a demo night each semester.',
} as const

/** The tracks themselves come from the landing's TRACKS, so the two never disagree. */
export const WHAT = {
  title: 'What Proto is',
  text: 'A place for anyone in Boston who wants to make things, wherever they’re starting from. Engineers, designers and business people all have a seat. You don’t need an idea, a team, any experience or to code. It’s free, with no application.',
  tracksLead: 'Three tracks, from first-timers to founders. Pick the one that fits today and move whenever you like.',
} as const

export const WHY = {
  title: 'Why it exists',
  text: 'Building something is easier with people to ask. Proto is there so anyone in Boston has somewhere to build each week, a team to take to a hackathon and a night to show what they made.',
} as const

export interface Offer {
  name: string
  text: string
  /** The page it lives on. */
  where: Link
  /** Not running yet: said first, in the "not yet" colour. */
  soon?: string
  /** The rhythm's beats keep the colour they have on the landing: the bigger the night, the warmer. */
  hue?: Hue
}

export const OFFER = {
  id: 'offer',
  title: 'What we offer',
  lede: 'Each of these has a page of its own. Here’s what it is and where to find it.',
  items: [
    {
      name: 'Build nights',
      text: 'Every week, open to everyone, with food. It opens with a quick round of what everyone’s working on and what they need, and a pitch deck or a round of customer calls counts as much as code. Bring a project or just come.',
      where: { label: 'Events', href: '/events' },
      hue: 'sky',
    },
    {
      name: 'Hackathon trips and teams',
      text: 'About once a month we go to a hackathon as a group, with team matching and a veteran for your first one.',
      where: { label: 'Hackathons', href: '/hackathons' },
      hue: 'iris',
    },
    {
      name: 'Firesides',
      text: 'Every two weeks. A founder or investor on how companies get built, then your questions.',
      where: { label: 'Firesides', href: '/events#firesides' },
      hue: 'iris',
    },
    {
      name: 'Demo night',
      text: 'Each semester. Anyone can show anything: a prototype, a startup idea or a pitch, finished or not.',
      where: { label: 'Events', href: '/events' },
      hue: 'rose',
    },
    {
      name: 'Engineering and Business',
      text: 'Two groups with nights of their own: code and hardware, or customers, pitching and money. Everyone is welcome at both.',
      where: { label: 'The groups', href: '/engineering' },
    },
    {
      name: 'The playbook',
      text: 'Everything we wish we’d known before our first hackathon, written down.',
      where: { label: 'The playbook', href: '/resources/playbook' },
    },
    {
      name: 'Wins and track record',
      text: 'What people built and took home, from hackathon prizes to pitch competitions, launches and funding, and where Proto people have worked.',
      where: { label: 'Wins', href: '/wins' },
    },
    {
      name: 'Startup programs',
      text: 'What’s open to people building a company across Boston, and for BU students a path into Spark! and Innovate@BU. Nothing is official with either yet.',
      where: { label: 'What each one does', href: '/resources' },
    },
    {
      name: 'Hackathon travel fund',
      soon: 'Coming soon.',
      text: 'Small travel grants, planned so the cost of getting there is never the reason you skip a hackathon. It isn’t funded yet, so nobody can apply.',
      where: { label: 'About the fund', href: '/grants' },
    },
  ] satisfies Offer[],
} as const

export const WHO = {
  title: 'Who runs it',
  /** `leaders` is who holds the president roles in the portal, or null before anyone does. */
  text: (leaders: { names: string; title: string } | null, forming: boolean) =>
    [
      'Proto is run by BU students who build things themselves.',
      leaders && `${leaders.names} ${leaders.names.includes(' and ') ? 'are' : 'is'} ${leaders.title}${forming ? ', and the first board is forming now.' : '.'}`,
      !leaders && forming && 'The first board is forming now.',
    ]
      .filter(Boolean)
      .join(' '),
  /** Before the seats still open, which come from the board page's own list. */
  openLead: 'Seats still open',
  board: { label: 'Meet the board', href: '/board' } satisfies Link,
  apply: { label: 'Apply for a seat', href: '/roles' } satisfies Link,
} as const
