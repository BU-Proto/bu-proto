// The playbooks shelf, /playbooks: one page that leads to each playbook. A playbook's own guides
// live with it (hackathons in `./resources.ts` and `./guides`, startups in `./businessGuides.ts`).

import type { Link, PageIntro } from './types'

export const PLAYBOOKS_HREF = '/playbooks'

/** Above each playbook's title, back to the shelf. */
export const PLAYBOOKS_CRUMB: Link = { label: 'Playbooks', href: PLAYBOOKS_HREF }

export const PLAYBOOKS_INTRO: PageIntro = {
  path: '~/proto/playbooks',
  title: 'Playbooks',
  lede: 'What we’ve learned building things, written down as short guides. Pick a playbook to start.',
}

/** Copy around the shelf. Each playbook's title and line come from here, its guides from its own file. */
export const PLAYBOOKS_COPY = {
  hackathons: {
    title: 'Hackathons',
    line: 'How to win, your first one, teams, and the projects that won.',
    open: 'Open the hackathon playbook',
  },
  startups: {
    title: 'Startups',
    line: 'The company side of building: pitching, first customers, finding a co-founder and early money. Written for people starting from zero.',
    open: 'Open the startup playbook',
  },
  /** Beside a playbook's button, for the guides its section doesn't list; `growing` while more are being written. */
  more: (n: number, growing: boolean) => `and ${n}${growing ? '+' : ''} more`,
  contents: 'In this playbook',
} as const
