// The logo wall.
//
// ONLY REAL, VERIFIED LOGOS GO HERE. No samples, no "logo goes here", no company we hope to
// work with. Add a logo only once the company or org has said yes (sponsors, partners) or a
// member has confirmed it (where they've worked, other wins), and we have the right to show it.
// That's why this file has no `placeholder` entries: an empty wall doesn't show, a fake one never should.

import type { Link, PageIntro } from './types.ts'

export const TRACK_RECORD_INTRO: PageIntro = {
  path: '~/proto/track-record',
  title: 'Track record',
  lede: 'Where Proto people have worked, who we work with and what we’ve won.',
}

export interface Logo {
  name: string
  /** Path under public/, e.g. /logos/acme.svg. Until we have the official file, the name shows as a wordmark. */
  src?: string
  /**
   * The file's own size in pixels, so a logo holds its place in its row before the file has loaded.
   */
  size?: readonly [width: number, height: number]
  href?: string
}

export type LogoWallId = 'worked' | 'sponsors' | 'partners' | 'wins'

export interface LogoWall {
  id: LogoWallId
  title: string
  text: string
  logos: readonly Logo[]
}

export const LOGO_WALLS: readonly LogoWall[] = [
  { id: 'worked', title: 'Where members have worked', text: 'Internships and jobs, confirmed by the member.', logos: [] },
  { id: 'sponsors', title: 'Sponsors', text: 'Companies funding build nights, trips and the fund.', logos: [] },
  {
    id: 'partners',
    title: 'Partners',
    text: 'BU programs and orgs we co-host with.',
    logos: [
      { name: 'Boston University', href: 'https://www.bu.edu', src: '/logos/boston-university.svg', size: [216, 92] },
      { name: 'Spark!', href: 'https://www.bu.edu/spark/', src: '/logos/bu-spark.svg', size: [228, 222] },
    ],
  },
  { id: 'wins', title: 'Other wins', text: 'Accelerators, fellowships and awards members have landed.', logos: [] },
]

/** Beside the record in a sentence, under the walls. */
export const TRACK_WINS: Link = { label: 'See every win', href: '/compete/wins' }
