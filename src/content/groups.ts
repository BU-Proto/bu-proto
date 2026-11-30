// The groups' own pages, /engineering and /business. Proto is one community; a group runs nights
// of its own, and everyone else is welcome at them. Which event kinds are a group's is KIND_GROUP
// in events.ts; each page lists its group's next nights from the calendar.

import type { EventKind } from '../../shared/constants.ts'
import type { Link } from './types.ts'

export type GroupSlug = 'engineering' | 'business'

export interface GroupActivity {
  name: string
  text: string
  link?: Link
}

export interface GroupPageContent {
  slug: GroupSlug
  /** The group's name, as KIND_GROUP and the "everyone welcome" line say it. */
  name: 'Engineering' | 'Business'
  /** The browser tab's title. */
  tab: string
  title: string
  lede: string
  /** Said under the lede when the group is just starting. */
  note?: string
  activities: readonly GroupActivity[]
  /** The kinds of event that are this group's own nights. */
  kinds: readonly EventKind[]
  empty: string
  help: string
}

export const GROUP_PAGE = {
  runs: 'What it runs',
  next: 'Coming up',
  allEvents: 'All events',
  welcome: "Everyone is welcome at every group night, whatever you study or do, and whatever you've built so far.",
} as const

export const GROUPS: Record<GroupSlug, GroupPageContent> = {
  engineering: {
    slug: 'engineering',
    name: 'Engineering',
    tab: 'The Engineering group',
    title: 'The Engineering group',
    lede: "For building with code and hardware, from your first project to your tenth hackathon. You don't need to know how to code to come, and Engineering nights are open to everyone, whatever you study.",
    activities: [
      { name: 'Hack nights', text: 'An evening to build with code. Bring a project, or come with nothing and find one and a team.' },
      {
        name: 'Hackathon trips',
        text: "Hackathons are weekend events where teams build something from scratch. We go together, help you find a team, and pair first-timers with someone who's been before.",
        link: { label: 'Upcoming hackathons', href: '/hackathons' },
      },
      { name: 'Prep nights', text: 'The week before a big hackathon: ideas, teams and pitch practice.' },
      { name: 'The playbook', text: 'Our guides to hackathons, from your first one to winning one.', link: { label: 'Read the playbook', href: '/resources/playbook' } },
      { name: 'Wins', text: 'What our teams built and took home.', link: { label: 'See the wins', href: '/wins?kind=hackathons' } },
      { name: 'Grants', text: 'A travel fund for hackathon trips. Coming soon.', link: { label: 'About the fund', href: '/grants' } },
    ],
    kinds: ['Hack night', 'Why hackathons', 'Prep night'],
    empty: "No Engineering nights on the calendar yet. Join Proto and we'll email you before the first one.",
    help: 'Want to help run Engineering nights? Write to us.',
  },
  business: {
    slug: 'business',
    name: 'Business',
    tab: 'The Business group',
    title: 'The Business group',
    lede: "For the company side of building: finding customers, pricing, pitching and raising money. You don't need a business background to come, and Business nights are open to everyone, engineers included.",
    note: 'The Business group is new. Its first nights are being planned now.',
    activities: [
      { name: 'Pitch nights', text: 'Practise a short talk on what you are making and why, in front of a friendly room, and get honest notes back. First pitches welcome.' },
      { name: 'Customer nights', text: "Work out who you're building for and how to reach them, together." },
      {
        name: 'Pitch competitions',
        text: 'Contests where founders pitch to judges for prizes. We go together, the way the Engineering group goes to hackathons.',
        link: { label: 'Pitch competitions', href: '/pitch-competitions' },
      },
      { name: 'Find a builder', text: 'Meet the engineers who can build your idea, at build nights and Engineering nights.' },
      { name: 'The playbook', text: 'Short guides to pitching, finding customers, finding a co-founder and early fundraising, written for people starting from zero.', link: { label: 'Read the playbook', href: '/business/playbook' } },
      { name: 'Wins', text: 'Pitch competition wins, launches, first customers and money raised.', link: { label: 'See the wins', href: '/wins?kind=startups' } },
    ],
    kinds: ['Pitch night'],
    empty: "No Business nights on the calendar yet. Join Proto and we'll email you before the first one.",
    help: 'Want to help start the Business group? Write to us.',
  },
}
