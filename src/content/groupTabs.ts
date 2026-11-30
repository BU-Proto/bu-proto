// The tabs under each group: its overview and the pages that belong to it. Shown as a row at the
// top of every one of those pages, so a page always says which group it's part of.

import type { GroupSlug } from './groups.ts'

export interface GroupTab {
  label: string
  href: string
}

export const GROUP_TABS: Record<GroupSlug, { name: string; tabs: readonly GroupTab[] }> = {
  engineering: {
    name: 'Engineering',
    tabs: [
      { label: 'Overview', href: '/engineering' },
      { label: 'Hackathons', href: '/hackathons' },
      { label: 'Wins', href: '/wins?kind=hackathons' },
      { label: 'Playbook', href: '/resources/playbook' },
      { label: 'Grants', href: '/grants' },
    ],
  },
  business: {
    name: 'Business',
    tabs: [
      { label: 'Overview', href: '/business' },
      { label: 'Pitch competitions', href: '/pitch-competitions' },
      { label: 'Wins', href: '/wins?kind=startups' },
      { label: 'Playbook', href: '/business/playbook' },
    ],
  },
}

export const GROUP_TABS_LABEL = (name: string) => `The ${name} group's pages`
