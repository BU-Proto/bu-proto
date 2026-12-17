// The playbooks shelf, /playbooks: one page that leads to each playbook. A playbook's own guides
// live with it (hackathons in `./resources.ts` and `./guides`, business in `./businessGuides.ts`).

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
    line: 'Everything we wish we’d known before our first hackathon: how to win, your first one, teams, and the projects that won.',
    open: 'Open the hackathon playbook',
  },
  business: {
    title: 'Business',
    line: 'The company side of building: pitching, first customers, finding a co-founder and early money. Written for people starting from zero.',
    open: 'Open the business playbook',
  },
  number: (n: number) => `Playbook ${String(n).padStart(2, '0')}`,
  guides: (n: number) => `${n} ${n === 1 ? 'guide' : 'guides'}`,
  soon: (n: number) => `${n} more on the way`,
  contents: 'In this playbook',
} as const
