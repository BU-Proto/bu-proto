// Which ground each page stands on. The dithered field stays mounted behind every page; each kind
// of page tunes it differently (the shape its light takes, its grain, how bright it is, how far
// down it reaches), so moving around the site feels like moving between rooms of the same
// building. The rooms share one light: every shape is painted in the same inks, so every page is
// in the site's one palette (see dither-field/shapes.ts); the landing's is its tides.

import { DEFAULT_FIELD_SETTINGS, type FieldSettings } from '../dither-field/settings.ts'

/** Solid grounds, for canvas-drawn edges and textures. Kept in step with the tokens in index.css. */
export const GROUND = {
  harbor: '#0c1d27',
  paper: '#f6f7e9',
  /** Frost, faint: the frozen texture on harbor. */
  texture: 'rgba(255, 255, 255, 0.06)',
  /** The same tile drawn solid, for a mask: the field's sweep shows through its marks, so the
      frozen texture keeps the field's colour. */
  textureMask: '#ffffff',
} as const

/**
 * On a screen taller than it is wide the landing shows the right-hand half of its picture, not the
 * whole of it pressed narrow: there the currents gather, white-hot. The part of the picture's width
 * it shows (FieldSettings.span), and the query that picks such a screen. The landing's first screen
 * reads its swell's lines by it as well.
 */
export const HOME_TALL = { query: '(max-aspect-ratio: 1/1)', span: [0.42, 0.92] as const } as const

export type GroundName = 'home' | 'about' | 'events' | 'hackathons' | 'record' | 'reading' | 'membership' | 'fund' | 'legal' | 'circle'

export interface PageGround {
  name: GroundName
  field: FieldSettings
  /**
   * How far down the page the field runs. `full`: behind the whole page (the landing, which
   * draws its own grounds). `top`: the field frames the header, then drains into solid harbor
   * just under the intro, so navy cards and sheets stand out against it.
   */
  reach: 'full' | 'top'
}

const field = (overrides: Partial<FieldSettings>): FieldSettings => ({ ...DEFAULT_FIELD_SETTINGS, ...overrides })

export const GROUNDS: Record<GroundName, PageGround> = {
  // The landing: currents of light sweeping up across the first screen in one arc and bundled on
  // the right, red and white-hot over a night sea, the seal standing in the blue. The grain is the
  // print's, at the size the print's is seen at. The cursor cuts a shallow groove through the top
  // of the print as it goes, healing behind it, and carries the print near it a little with its
  // wind, as main's landing does: the surface slides with the stroke, coasts on as the wind
  // lingers after the cursor stops, and eases home. Its blur is kept tight (about one node of the
  // wind's grid), so only the cells near the stroke slide and it never reads as a sheet dragged along.
  home: {
    name: 'home',
    field: field({ shape: 'swell', drift: 1, push: 0.25, pushBlur: 8, cut: 1 }),
    reach: 'full',
  },
  // About: the print itself, a planet's edge from low orbit, under an empty night sky the page's
  // headline stands in. Like the landing it runs behind the whole page, which draws its own harbor
  // and ends back on the field (its dawn) for the ask, and the cursor cuts and carries the print
  // as it does there.
  about: {
    name: 'about',
    field: field({ shape: 'limb', drift: 1, push: 0.25, pushBlur: 8, cut: 1 }),
    reach: 'full',
  },
  // Events: rings rolling out from the corner, in slightly bigger cells.
  events: {
    name: 'events',
    field: field({ shape: 'ripple', drift: 1, light: 0.9 }),
    reach: 'top',
  },
  // Hackathons: bands of light in chunky cells, like a departures board. Its brightest band runs
  // behind the intro, so the light comes down a little.
  hackathons: {
    name: 'hackathons',
    field: field({ shape: 'strata', drift: 1, light: 0.72 }),
    reach: 'top',
  },
  // Wins and the track record: shafts of light in fine cells, a little dimmer.
  record: {
    name: 'record',
    field: field({ shape: 'rays', drift: 1, light: 0.85 }),
    reach: 'top',
  },
  // Resources and guides: long reading, so the field quiets down and only frames the header.
  reading: {
    name: 'reading',
    field: field({ shape: 'aurora', drift: 0.35, light: 0.7 }),
    reach: 'top',
  },
  // Join, the board and the roles: forms and names, so the field frames the header and the form
  // stands on solid harbor.
  membership: {
    name: 'membership',
    field: field({ shape: 'eclipse', drift: 1, light: 0.95 }),
    reach: 'top',
  },
  // The fund: light trails climbing to the upper right, the way out of town.
  fund: {
    name: 'fund',
    field: field({ shape: 'trails', drift: 1, light: 0.95 }),
    reach: 'top',
  },
  // Legal: the quietest. A faint field over the header, then plain harbor.
  legal: {
    name: 'legal',
    field: field({ shape: 'aurora', drift: 0.2, push: 0.1, light: 0.4 }),
    reach: 'top',
  },
  // The Founders Circle: a slow eclipse in fine cells, a ring of light like its mark and the rings
  // on the page, kept a little low so the page reads as quiet.
  circle: {
    name: 'circle',
    field: field({ shape: 'eclipse', drift: 0.3, push: 0.12, light: 0.85 }),
    reach: 'top',
  },
}

/** Path prefixes to grounds, first match wins. The landing gets the home field; anything else
    unlisted (the 404) gets the reading ground, so its links stand on harbor. */
const ROUTES: readonly [prefix: string, ground: GroundName][] = [
  ['/about', 'about'],
  ['/events', 'events'],
  ['/compete/wins', 'record'],
  ['/compete/travel-fund', 'fund'],
  ['/compete', 'hackathons'],
  ['/wins', 'record'],
  ['/track-record', 'record'],
  ['/resources', 'reading'],
  ['/playbooks', 'reading'],
  ['/join', 'membership'],
  ['/board', 'membership'],
  ['/roles', 'membership'],
  ['/founders', 'circle'],
  ['/privacy', 'legal'],
  ['/terms', 'legal'],
]

export function groundFor(pathname: string): PageGround {
  const match = ROUTES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  if (match) return GROUNDS[match[1]]
  return GROUNDS[pathname === '/' ? 'home' : 'reading']
}
