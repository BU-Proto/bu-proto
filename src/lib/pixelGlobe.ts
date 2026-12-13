// The globe after the opening, as data. Once the tile has landed in the square after "Proto",
// scrolling on fades the name and grows the tile into a globe that fills the screen, close in on
// Boston. The route then runs out to where the next trips go, a leg at a time, while the globe
// draws back to a small one over the copy, on a field of its own sea. Under the screen a ragged
// bank of cloud steps the field back down to harbor for the page below.
//
// The sequence follows andreas.vision's globe, used with its author's permission. Proto's part is
// the colour, the places and the tile. It's drawn as the opening's sky is: square cells fixed to
// the screen, each in one of the field's hues and one of five tones. The sea is the light, clouds
// are the checker and the deep, coasts the deep checkered with harbor, and the land is harbor
// itself, the page's own ground, as the reference's land is its page's white. No DOM here:
// PixelHero measures, scrolls and paints.

import { HOME_PLACE, placeOf, type LonLat } from '../content/places.ts'
import { isLand } from './landMask.ts'
import { clamp01, easeInOutCubic, fbm, GROUND, hash3, stepped, STEPS, sweepAt, type Box, type Paint } from './pixelHero.ts'

export type { LonLat }

/** CSS px per globe cell. The stylesheet sets it (see .stage's --globe-cell), smaller on a phone. */
export const GLOBE_CELL = 12
/** Screens of scroll the story takes, after the opening's own hold. */
export const STORY_SCREENS = 3.6
/** At most this many trips on the route after home. */
export const MAX_STOPS = 3
/** A trip this close to home is home: Cambridge is across the river. */
export const NEAR_KM = 40
/** The covering globe's radius, in half-diagonals of the screen: a little over, so no corner shows. */
export const COVER = 1.08

/** The story's beats, as shares of its scroll. */
export const BEATS = {
  /** The name goes, after a breath on the landed name. */
  fade: [0.02, 0.09],
  /** The tile's own cells give way to the globe's, corners first. */
  turn: [0.02, 0.08],
  /** The tile grows into a globe covering the screen. */
  grow: [0.02, 0.22],
  /** Home's pin and chip come in. */
  home: [0.17, 0.23],
  /** The route, a leg at a time: the first close in, the rest as the globe draws back. */
  legs: [0.21, 0.88],
  /** The globe draws back to rest over the copy. */
  zoom: [0.3, 0.6],
  copy: [0.66, 0.8],
} as const satisfies Record<string, readonly [number, number]>

export type Vec = [number, number, number]
export type Disc = { cx: number; cy: number; r: number }
/** A place on the route, with what its chip says, by turns. */
export type Stop = { at: LonLat; name: string; alt: string; sample: boolean }
/** What the globe needs of a hackathon. */
export type Trip = { name: string; starts: string; location: string; mode?: string; placeholder?: boolean }

/** The screen and where the globe starts and ends, in CSS px from the top left of the held screen. */
export type GlobeLayout = {
  width: number
  height: number
  /** CSS px per cell. */
  cell: number
  /** The tile's square where it landed, after "Proto". */
  slot: Box
  /** Where the globe comes to rest, over the copy. */
  rest: Disc
}

export type GlobePose = {
  disc: Disc
  /** The globe has covered the screen: from here its sea is drawn all round it, as a field. */
  field: boolean
  /** The tile's cells giving way to the globe's, 0 to 1 in steps. */
  turn: number
  /** The name's way out, 0 to 1. */
  fade: number
  /** Distance along the route, in legs: 0 at home. */
  route: number
  copy: number
  /** How far each stop's pin and chip have come in, home first. */
  shown: number[]
}

export type Point = { x: number; y: number; seen: boolean }

export type GlobeFrame = {
  paint: Paint
  /** Each stop's pin, home first. */
  pins: Point[]
  /** The route flown so far, a little above the ground: the rest isn't drawn until it's flown. */
  flown: Point[]
  /** The traveller in the air, and its shadow on the ground under it. */
  traveller: Point
  shadow: Point
}

/** The screen's cells and each one's hue, fixed to the screen as the opening's are. */
export type Grid = { cols: number; rows: number; hues: Uint8Array }

// Spheres.

const RAD = Math.PI / 180
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export function toVec([lon, lat]: LonLat): Vec {
  const p = lat * RAD
  const l = lon * RAD
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]
}

export function toLonLat([x, y, z]: Vec): LonLat {
  return [Math.atan2(y, x) / RAD, Math.asin(z / Math.hypot(x, y, z)) / RAD]
}

/** The way from a to b along the great circle, t of it. */
export function slerp(a: Vec, b: Vec, t: number): Vec {
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(a, b))))
  if (angle < 1e-6) return a
  const s = Math.sin(angle)
  const u = Math.sin((1 - t) * angle) / s
  const v = Math.sin(t * angle) / s
  return [a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v]
}

export const kmBetween = (a: LonLat, b: LonLat) => Math.acos(Math.min(1, Math.max(-1, dot(toVec(a), toVec(b))))) * 6371

/** Looking straight down at a place: the way to it, and east and north across the screen. */
export type View = { forward: Vec; east: Vec; north: Vec }

export function viewOf([lon, lat]: LonLat): View {
  const p = lat * RAD
  const l = lon * RAD
  return {
    forward: toVec([lon, lat]),
    east: [-Math.sin(l), Math.cos(l), 0],
    north: [-Math.sin(p) * Math.cos(l), -Math.sin(p) * Math.sin(l), Math.cos(p)],
  }
}

/** A point as seen: x right and y up, in radii from the globe's centre, and depth toward us. */
export function project(v: Vec, view: View) {
  return { x: dot(v, view.east), y: dot(v, view.north), depth: dot(v, view.forward) }
}

/** Whether a projected point is in sight: on the near side, or high enough to clear the rim. */
export const inSight = (p: { x: number; y: number; depth: number }) => p.depth > 0 || p.x * p.x + p.y * p.y > 1

/** The place under a spot on the globe's face, in radii from its centre with y up; null off it. */
export function unproject(u: number, v: number, view: View): LonLat | null {
  const t = u * u + v * v
  if (t > 1) return null
  const w = Math.sqrt(1 - t)
  const { east: e, north: n, forward: f } = view
  return toLonLat([u * e[0] + v * n[0] + w * f[0], u * e[1] + v * n[1] + w * f[1], u * e[2] + v * n[2] + w * f[2]])
}

// The route.

/** How high the route flies over the ground, in radii, at the ends of a leg. */
const LIFT = 0.03
/** The least a leg's arc rises at its middle, in radii. */
const HOP = 0.04

/** Where the traveller is `s` legs along the route: on the ground, and in the air over it. */
export function along(stops: readonly Stop[], s: number): { ground: LonLat; air: Vec } {
  if (stops.length < 2) {
    const v = toVec(stops[0]?.at ?? HOME_PLACE.at)
    return { ground: toLonLat(v), air: [v[0] * (1 + LIFT), v[1] * (1 + LIFT), v[2] * (1 + LIFT)] }
  }
  const leg = Math.min(Math.max(0, Math.floor(s)), stops.length - 2)
  const t = clamp01(s - leg)
  const a = toVec(stops[leg]!.at)
  const b = toVec(stops[leg + 1]!.at)
  const on = slerp(a, b, t)
  const angle = Math.acos(Math.min(1, dot(a, b)))
  // A leg's arc rises with its length, and even a short hop next door clears the ground.
  const up = 1 + LIFT + Math.sin(Math.PI * t) * Math.min(0.25, Math.max(HOP, angle * 0.35))
  return { ground: toLonLat(on), air: [on[0] * up, on[1] * up, on[2] * up] }
}

/** The route's points in the air from `from` legs to `to`, every `step` of a leg. */
export function arc(stops: readonly Stop[], from: number, to: number, step = 0.02): Vec[] {
  const points: Vec[] = []
  for (let s = from; s < to; s += step) points.push(along(stops, s).air)
  if (to > from) points.push(along(stops, to).air)
  return points
}

/**
 * The route: home, then the next trips we can place, one stop a city (its soonest trip). Trips
 * already started, online or close enough to be home are left off. Nearest first, so the first leg
 * plays close in and the far ones once the globe has drawn back; past MAX_STOPS, the nearest, the
 * middle and the farthest.
 */
export function planStops(trips: readonly Trip[], today: string): Stop[] {
  const home: Stop = { at: HOME_PLACE.at, name: HOME_PLACE.name, alt: HOME_PLACE.alt, sample: false }
  const byPlace = new Map<string, { trip: Trip; at: LonLat; km: number }>()
  for (const trip of [...trips].sort((a, b) => a.starts.localeCompare(b.starts))) {
    if (trip.starts < today || trip.mode === 'online') continue
    const at = placeOf(trip.location)
    if (!at) continue
    const km = kmBetween(at, home.at)
    const key = at.join()
    if (km < NEAR_KM || byPlace.has(key)) continue
    byPlace.set(key, { trip, at, km })
  }
  let picks = [...byPlace.values()].sort((a, b) => a.km - b.km)
  if (picks.length > MAX_STOPS) picks = [picks[0]!, picks[Math.floor((picks.length - 1) / 2)]!, picks.at(-1)!]
  return [home, ...picks.map(({ trip, at }) => ({ at, name: trip.name, alt: trip.location, sample: Boolean(trip.placeholder) }))]
}

// The story.

const span = (v: number, [a, b]: readonly [number, number]) => clamp01((v - a) / (b - a))
const smooth01 = (t: number) => t * t * (3 - 2 * t)

/** The globe that covers the screen. */
export const coverOf = (width: number, height: number): Disc => ({
  cx: width / 2,
  cy: height / 2,
  r: Math.hypot(width / 2, height / 2) * COVER,
})

/** Partway from one disc to another: the centre in a straight line, the size by equal ratios, so it zooms evenly. */
export function between(a: Disc, b: Disc, t: number): Disc {
  return { cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t, r: a.r * (b.r / a.r) ** t }
}

/** Where leg `i` of `legs` plays, as shares of the story. */
export function legWindow(i: number, legs: number): [number, number] {
  const [a, b] = BEATS.legs
  const each = (b - a) / legs
  return [a + i * each, a + (i + 1) * each - Math.min(0.04, each * 0.2)]
}

/** Everything about the story at `progress` through its scroll, 0 to 1, over a route of `legs` legs. */
export function globePose(layout: GlobeLayout, progress: number, legs: number): GlobePose {
  const { width, height, slot, rest } = layout
  const tile: Disc = { cx: slot.x + slot.size / 2, cy: slot.y + slot.size / 2, r: slot.size / 2 }
  const cover = coverOf(width, height)
  const grow = easeInOutCubic(span(progress, BEATS.grow))
  const zoom = smooth01(span(progress, BEATS.zoom))
  let route = 0
  for (let i = 0; i < legs; i++) route += smooth01(span(progress, legWindow(i, legs)))
  return {
    disc: zoom > 0 ? between(cover, rest, zoom) : between(tile, cover, grow),
    field: grow >= 1,
    turn: stepped(span(progress, BEATS.turn), STEPS),
    fade: span(progress, BEATS.fade),
    route,
    copy: smooth01(span(progress, BEATS.copy)),
    shown: Array.from({ length: legs + 1 }, (_, i) =>
      i === 0 ? smooth01(span(progress, BEATS.home)) : clamp01((route - (i - 0.12)) / 0.12),
    ),
  }
}

/** The idle sway of the view, in degrees, `seconds` after the page opened. */
export const sway = (seconds: number): LonLat => [6 * Math.sin(seconds * 0.23), 3 * Math.sin(seconds * 0.17 + 1)]

/**
 * How the globe turns with the scroll, in degrees. As it grows it spins in `into` and tilts in
 * `tilt` from the south, to come to rest over home as home's pin comes in. Then it goes on turning
 * the same way to the end: `on` evenly, and `back` more as it draws back, since a turn shows less
 * on a small globe than on one filling the screen. Past the route's middle it turns only as far as
 * keeps every stop within `face` of the view, well on the globe's face.
 */
export const SPIN = { into: 130, tilt: 25, on: 15, back: 31, face: 70 } as const

/** b less a in longitude, the short way round: -180 to 180. */
const lonFrom = (a: number, b: number) => ((((b - a + 180) % 360) + 360) % 360) - 180
const wrapLon = (lon: number) => lonFrom(0, lon)

/** How far the globe has drawn back, summed over the story to `progress`: 0 before, 1 at the end. */
function drawnBack(progress: number) {
  const [a, b] = BEATS.zoom
  const t = span(progress, BEATS.zoom)
  // The sum of smooth01 from a: (b - a)(t^3 - t^4 / 2), then all of each step past b.
  return ((b - a) * (t ** 3 - t ** 4 / 2) + Math.max(0, progress - b)) / ((b - a) / 2 + 1 - b)
}

/** How far the route reaches east of home at its ends, and how far its latitudes run. */
function spreadOf(stops: readonly Stop[]) {
  const home = stops[0]?.at ?? HOME_PLACE.at
  const east = stops.map((s) => lonFrom(home[0], s.at[0]))
  const lats = stops.map((s) => s.at[1])
  return {
    home,
    west: Math.min(0, ...east),
    east: Math.max(0, ...east),
    south: Math.min(home[1], ...lats),
    north: Math.max(home[1], ...lats),
  }
}

/** The middle of the route: halfway across its spread of longitudes and of latitudes. */
export function middleOf(stops: readonly Stop[]): LonLat {
  const { home, west, east, south, north } = spreadOf(stops)
  return [wrapLon(home[0] + (west + east) / 2), (south + north) / 2]
}

/**
 * Where the view looks `progress` through the story, the traveller `route` legs along. Close in, it
 * follows the traveller; as the globe draws back it moves to the middle of the route, so all of it
 * shows. On top of that the globe turns with the scroll: it spins in as it grows and keeps turning
 * to the end, so scrolling on turns it on and scrolling back turns it back. It turns the way the
 * route goes, so the two read as one motion: west to east, as the Earth does, unless the route
 * heads east. `beyond` turns it that many degrees more, the same way, past the story's end.
 */
export function lookAt(stops: readonly Stop[], progress: number, route: number, beyond = 0): LonLat {
  const { ground } = along(stops, route)
  const { west, east } = spreadOf(stops)
  const mid = middleOf(stops)
  // 1: the view goes west, so the globe turns west to east. -1: the other way.
  const way = west + east > 0 ? -1 : 1
  const settled = BEATS.home[1]
  const even = (v: number) => span(v, [BEATS.grow[0], 1])
  const whole = SPIN.on * (1 - even(settled)) + SPIN.back
  const reach = clamp01((SPIN.face - (east - west) / 2) / whole)
  const turn = reach * (SPIN.on * (even(progress) - even(settled)) + SPIN.back * drawnBack(progress))
  const into = 1 - smooth01(span(progress, [BEATS.grow[0], settled]))
  const back = smooth01(span(progress, BEATS.zoom))
  const lon = ground[0] + lonFrom(ground[0], mid[0]) * back + way * (SPIN.into * into - turn - beyond)
  const lat = ground[1] + (mid[1] - ground[1]) * back - SPIN.tilt * into
  return [wrapLon(lon), lat]
}

// The paint.

const SEED = 31
/** The cloud noise's lattice: a cell every 15° of longitude, so it wraps round the globe whole. */
const WRAP = 24

function wrapNoise(x: number, y: number, s: number, period: number) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = ((x0 % period) + period) % period
  const b = (a + 1) % period
  const top = hash3(a, y0, s) + (hash3(b, y0, s) - hash3(a, y0, s)) * sx
  const bottom = hash3(a, y0 + 1, s) + (hash3(b, y0 + 1, s) - hash3(a, y0 + 1, s)) * sx
  return top + (bottom - top) * sy
}

/** The cloud over a point of sea: 0 clear, 1 thin, 2 thick. Wide and flat, as weather lies. */
export function cloudAt(lon: number, lat: number) {
  const x = (lon + 180) / (360 / WRAP)
  const y = (lat * 2.2) / (360 / WRAP)
  const v =
    0.6 * wrapNoise(x, y, SEED, WRAP) + 0.3 * wrapNoise(x * 2, y * 2, SEED + 1, WRAP * 2) + 0.1 * wrapNoise(x * 4, y * 4, SEED + 2, WRAP * 4)
  return v > 0.64 ? 2 : v > 0.55 ? 1 : 0
}

/**
 * A cell's hue along the field's sweep, as the opening's sky takes it but stepped clean from one
 * hue to the next with no dither: on a flat field a dithered seam is only scattered cells of the
 * next colour, which read as strays. Past the screen's foot the sweep holds its last hue.
 */
export const fieldHue = (col: number, row: number, cols: number, rows: number) =>
  Math.min(3, Math.round(sweepAt(col + 0.5, row + 0.5, cols, rows)))

export function gridOf(width: number, height: number, cell: number): Grid {
  const cols = Math.ceil(width / cell)
  const rows = Math.ceil(height / cell)
  const hues = new Uint8Array(cols * rows)
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) hues[row * cols + col] = fieldHue(col, row, cols, rows)
  return { cols, rows, hues }
}

const OFF = -1
const SEA = 0
const LAND = 5

function add(paint: Paint, fill: number, x: number, y: number, w: number, h: number) {
  let list = paint.get(fill)
  if (!list) paint.set(fill, (list = []))
  list.push(x, y, w, h)
}

/**
 * The field draining away at the story's end (see lib/pixelHand): each screen cell's turn to go, 0
 * to 1 (pixelHero's radialOrder, out from the globe), and how far the drain has got. A cell goes
 * once its turn is past 1 - level, so the far cells go first.
 */
export type Drain = { order: Float32Array; level: number }

/**
 * The globe's cells for a pose, seen from `view`, and where its marks fall. Each cell takes what
 * lies under its middle: off the globe nothing, or the field once it's on and until it drains;
 * land harbor, with the deep checker along its coasts; sea light, under thin cloud the checker and
 * thick cloud the deep.
 */
export function frameOf(
  layout: GlobeLayout,
  grid: Grid,
  pose: GlobePose,
  stops: readonly Stop[],
  view: View,
  drain?: Drain,
): GlobeFrame {
  const { width, height, cell } = layout
  const { cols, rows, hues } = grid
  const { cx, cy, r } = pose.disc
  const c0 = pose.field ? 0 : Math.max(0, Math.floor((cx - r) / cell))
  const c1 = pose.field ? cols - 1 : Math.min(cols - 1, Math.floor((cx + r) / cell))
  const r0 = pose.field ? 0 : Math.max(0, Math.floor((cy - r) / cell))
  const r1 = pose.field ? rows - 1 : Math.min(rows - 1, Math.floor((cy + r) / cell))
  const level = new Int8Array(cols * rows).fill(OFF)
  for (let row = r0; row <= r1; row++)
    for (let col = c0; col <= c1; col++) {
      const u = ((col + 0.5) * cell - cx) / r
      const v = (cy - (row + 0.5) * cell) / r
      const at = unproject(u, v, view)
      const gone = !at && drain !== undefined && drain.level > 0 && drain.order[row * cols + col]! >= 1 - drain.level
      const lies = at ? (isLand(at[0], at[1]) ? LAND : cloudAt(at[0], at[1])) : pose.field && !gone ? SEA : OFF
      // The sea's last cell in from the rim is the checker, so the globe's edge reads on its own
      // sea's field as a globe and not a map.
      const rim = lies === SEA && at !== null && (1 - Math.hypot(u, v)) * r < cell
      level[row * cols + col] = rim ? 1 : lies
    }
  const landAt = (col: number, row: number) =>
    col < 0 || row < 0 || col >= cols || row >= rows || level[row * cols + col] === LAND
  const paint: Paint = new Map()
  for (let row = r0; row <= r1; row++)
    for (let col = c0; col <= c1; col++) {
      const k = row * cols + col
      const at = level[k]!
      if (at === OFF) continue
      const coast = at === LAND && !(landAt(col - 1, row) && landAt(col + 1, row) && landAt(col, row - 1) && landAt(col, row + 1))
      const tone = at === LAND ? (coast ? 3 : GROUND) : at
      if (tone === GROUND) continue
      const x = col * cell
      const y = row * cell
      add(paint, hues[k]! * 5 + tone, x, y, Math.min(cell, width - x), Math.min(cell, height - y))
    }

  const seen = (v: Vec): Point => {
    const p = project(v, view)
    return { x: cx + p.x * r, y: cy - p.y * r, seen: inSight(p) }
  }
  const legs = stops.length - 1
  const flownTo = Math.min(pose.route, Math.max(0, legs))
  const { ground, air } = along(stops, pose.route)
  return {
    paint,
    pins: stops.map((stop) => seen(toVec(stop.at))),
    flown: arc(stops, 0, flownTo).map(seen),
    traveller: seen(air),
    shadow: seen(toVec(ground)),
  }
}

// The seam under the story.

/** Rows of the seam under the screen: a strip of the field, a ragged edge, and stray cells under it. */
export const SEAM_ROWS = 11
const TAIL = 3
const RAMP = [1, 2, 3]

/**
 * The bank of cloud under the story's screen, where the field steps down to harbor as the page
 * scrolls on: in the seam's own px, from the screen's foot at `height`. Its cells carry on the
 * screen's grid and hues, so it meets the field without a seam of its own. `shift` slides the edge
 * with the drift, as the opening's clouds slide.
 */
export function seamPaint(width: number, height: number, cell: number, grid: Grid, shift = 0): Paint {
  const paint: Paint = new Map()
  const first = Math.floor(height / cell)
  const off = shift / cell
  for (let col = 0; col < grid.cols; col++) {
    const d = col + off
    const lift = clamp01((fbm(d * 0.11, 0.5, SEED + 5) + 0.4 * hash3(Math.floor(d / 3), 0, SEED + 6) - 0.45) / 0.7)
    const edge = TAIL + Math.round((1 - lift) * 3)
    for (let i = 0; i < SEAM_ROWS; i++) {
      const step = i - edge
      const stray = step >= RAMP.length && hash3(Math.floor(d), i, SEED + 7) < 0.07 - (step - RAMP.length) * 0.02
      const tone = step < 0 ? 0 : step < RAMP.length ? RAMP[step]! : stray ? 3 : GROUND
      if (tone === GROUND) continue
      const row = first + i
      const y = row * cell - height
      const top = Math.max(0, y)
      const hue = fieldHue(col, row, grid.cols, grid.rows)
      const x = col * cell
      add(paint, hue * 5 + tone, x, top, Math.min(cell, width - x), y + cell - top)
    }
  }
  return paint
}

/** The seam's height in px: from the screen's foot to the end of its last row. */
export const seamHeight = (height: number, cell: number) => (Math.floor(height / cell) + SEAM_ROWS) * cell - height
