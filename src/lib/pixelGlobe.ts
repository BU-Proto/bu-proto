// The globe after the first screen, as data. The first screen's swell is already the poster's
// planet seen edge on: red air over white over blue. So scrolling doesn't take it away; it turns
// it into the planet (the morph), by default by moving its own cells into the planet's shape
// (TRANSITIONS): its red air into the planet's air, its crest into the lit edge and its sea into
// the face, until the screen is the cover: the edge across the top third, home up the face under
// it. The globe settles on home, Boston, then turns east as it draws back to a small one over the
// copy, on the night, and arcs run out from Boston one after another to the cities our builders
// come from, each as the turn brings it round: south to Latin America, across the Atlantic to
// Europe and Africa, on to Asia. Under the screen the night thins out into the page's harbor.
//
// The globe, its arcs and the night are drawn in the print (lib/globeLight): this file keeps the
// story's timing, the view and where the marks fall (marksOf), and the morph's: where the planet's
// disc is as it settles, and how far the light has passed to it. No DOM here: PixelHero measures,
// scrolls and prints.
//
// The sequence follows andreas.vision's globe, used with its author's permission. Proto's part is
// the colour, the places and the swell.

import { HOME_PLACE, WORLD_PLACES, type LonLat, type WorldPlace } from '../content/places.ts'
import { clamp01 } from './pixelHero.ts'

export type { LonLat }

/** CSS px per globe cell. The stylesheet sets it (see .stage's --globe-cell), smaller on a phone. */
export const GLOBE_CELL = 12
/** Screens of scroll the first screen takes to turn into the cover: one gesture. */
export const MORPH_SCREENS = 1
/** Screens of scroll the story takes after it, from the cover. */
export const STORY_SCREENS = 2.8

/**
 * The morph's beats, as shares of its scroll. The caption at the foot goes first, a letter at a
 * time, as the swell's two lines (its red edge and its white crest) are pulled onto the planet's;
 * the planet's disc settles from the one the swell's crest already traces to the cover's, eased at
 * both ends, through most of the scroll, so the edge keeps moving as long as the light is still
 * changing and nothing stops while something else is still going; and the light passes from the
 * swell to the planet through all but the ends, the last of it onto a planet already still and a
 * little before the cover, so the field shows the cover itself for a moment before it hands over.
 * Nothing travels: the cells stay where they are on the lattice and change ink.
 */
export const MORPH = {
  caption: [0, 0.14],
  bend: [0, 0.35],
  settle: [0, 0.75],
  mix: [0.1, 0.95],
} as const satisfies Record<string, readonly [number, number]>

/** The story's beats, as shares of its scroll, from the cover. */
export const BEATS = {
  /** Home's pin and chip come in, after a breath on the cover. */
  home: [0.02, 0.07],
  /** The route, a leg at a time: the first close in, the rest as the globe draws back. */
  legs: [0.03, 0.85],
  /** The globe draws back to rest over the copy. */
  zoom: [0.1, 0.49],
  copy: [0.57, 0.75],
} as const satisfies Record<string, readonly [number, number]>

export type Vec = [number, number, number]
export type Disc = { cx: number; cy: number; r: number }
/** A place on the globe, and what its chip says: home's name and, by turns, what it is; a city's name and country. */
export type Stop = { at: LonLat; name: string; alt?: string }

/** The screen and where the globe comes to rest, in CSS px from the top left of the held screen. */
export type GlobeLayout = {
  width: number
  height: number
  /** CSS px per cell. */
  cell: number
  /** Where the globe comes to rest, over the copy. */
  rest: Disc
}

/** Where the traveller is: on flight `on` (-1 waiting at home), `t` of the way along it, and how much of it shows, 0 to 1. */
export type TravellerPose = { on: number; t: number; shown: number }

export type GlobePose = {
  disc: Disc
  /** How far each flight has gone, 0 to 1: one an arc, home to each city in turn. */
  flights: number[]
  copy: number
  /** How far each stop's pin and chip have come in, home first. */
  shown: number[]
  traveller: TravellerPose
}

export type Point = { x: number; y: number; seen: boolean }

/** Where the marks fall in a frame. */
export type GlobeMarksFrame = {
  /** Each stop's pin, home first. */
  pins: Point[]
  /**
   * The arcs flown so far, each lifted off the ground in the middle, one after another with a point
   * out of sight between them, so the line breaks there. The rest isn't drawn until it's flown.
   */
  flown: Point[]
  /** The traveller in the air. */
  traveller: Point
}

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

/** b less a in longitude, the short way round: -180 to 180. */
const lonFrom = (a: number, b: number) => ((((b - a + 180) % 360) + 360) % 360) - 180
const wrapLon = (lon: number) => lonFrom(0, lon)

/** The angle between two places, in radians. */
export const angleBetween = (a: LonLat, b: LonLat) => Math.acos(Math.min(1, Math.max(-1, dot(toVec(a), toVec(b)))))

// The arcs: home to each city.

/**
 * An arc's shape. It follows the great circle from home to its city, its ends on the ground at the
 * pins, and rises in the middle by `rise` radii for each radian it spans, at least `least` and at
 * most `most`: a hop next door clears the ground, and a flight across an ocean reads as one
 * without towering over the globe. It is drawn in a straight line every `step` degrees, at least
 * `fewest` lines.
 */
export const ARC = { rise: 0.12, least: 0.03, most: 0.17, step: 1.5, fewest: 12 } as const

/** How high an arc spanning `angle` radians rises at its middle, in radii. */
export const riseOf = (angle: number) => Math.min(ARC.most, Math.max(ARC.least, angle * ARC.rise))

/** The point `t` of the way along the arc from `from` to `to`, in the air over the great circle between them. */
export function arcAt(from: LonLat, to: LonLat, t: number): Vec {
  const a = toVec(from)
  const b = toVec(to)
  const on = slerp(a, b, t)
  const up = 1 + Math.sin(Math.PI * clamp01(t)) * riseOf(Math.acos(Math.min(1, Math.max(-1, dot(a, b)))))
  return [on[0] * up, on[1] * up, on[2] * up]
}

/** The arc from `from` to `to` as far as `upTo` of the way along, 0 to 1, as points to join with straight lines. */
export function arcPoints(from: LonLat, to: LonLat, upTo: number): Vec[] {
  const end = clamp01(upTo)
  if (!(end > 0)) return []
  const lines = Math.max(ARC.fewest, Math.ceil((angleBetween(from, to) * 180) / Math.PI / ARC.step))
  const points: Vec[] = []
  for (let k = 0; k < lines * end; k++) points.push(arcAt(from, to, k / lines))
  points.push(arcAt(from, to, end))
  return points
}

/**
 * Home, then a stop for each city (content/places' WORLD_PLACES), its chip "City, Country", in the
 * order the globe brings them into view as it draws back and turns east (inViewFrom), the nearest
 * first of those that come into view together. So the first arcs run south and over the Atlantic
 * while the globe still fills much of the screen, and the last over the top of the world to Asia
 * once it has drawn back and turned.
 */
export function worldStops(places: readonly WorldPlace[] = WORLD_PLACES): Stop[] {
  const home: Stop = { at: HOME_PLACE.at, name: HOME_PLACE.name, alt: HOME_PLACE.alt }
  const cities = places.map((place) => ({ place, from: inViewFrom(place.at), far: angleBetween(home.at, place.at) }))
  cities.sort((a, b) => a.from - b.from || a.far - b.far)
  return [home, ...cities.map(({ place }): Stop => ({ at: place.at, name: `${place.name}, ${place.country}` }))]
}

// The story.

const span = (v: number, [a, b]: readonly [number, number]) => clamp01((v - a) / (b - a))
const smooth01 = (t: number) => t * t * (3 - 2 * t)

/**
 * The flights through the legs beat, one an arc: they start as the globe starts to draw back and
 * follow one after another to the beat's end, each given scroll as its arc is long (`least` plus
 * its length in half turns: a flight across the world takes longer than a hop south), with a
 * `breath` between them while the traveller comes together at home again. One that would land
 * before its city is in view is flown slower, up to `stretch` times as long. The last `land` of a
 * flight is its landing: the city's pin and chip come in as the traveller goes.
 */
export const FLIGHTS = { from: BEATS.zoom[0], breath: 0.012, least: 0.55, land: 0.12, stretch: 3 } as const

/**
 * The two screens the flights are timed on, a laptop's and a phone's: each one's size, and how far
 * down it a pin may be and still be clear of the copy, a share of its height.
 */
const TIMED_ON = [
  { width: 1440, height: 900, clear: 0.8 },
  { width: 390, height: 844, clear: 0.62 },
] as const

/** How far a place must face the viewer to be well in view: the cosine of its angle from the view's middle. */
const FACING = 0.3

/** Home alone, for the view: storyLook needs nothing else. */
const HOME_ONLY: readonly Stop[] = [{ at: HOME_PLACE.at, name: HOME_PLACE.name }]

/**
 * The share of the story from which a place is well in view on both screens the flights are timed
 * on (TIMED_ON): facing the viewer (FACING), and on the screen clear of its edges and of the copy.
 * Past the story's end (2) if it never is: it lies round the far side.
 */
export function inViewFrom(at: LonLat): number {
  const v = toVec(at)
  for (let p = FLIGHTS.from; p <= 1 + 1e-9; p += 0.01) {
    let seen = true
    for (const { width, height, clear } of TIMED_ON) {
      const r = Math.min(height * 0.27, width * 0.34)
      const { disc, lean } = drawnBackAt({ width, height, cell: GLOBE_CELL, rest: { cx: width / 2, cy: height * 0.12 + r, r } }, p)
      const q = project(v, viewOf(storyLook(HOME_ONLY, p, 0, lean)))
      const x = disc.cx + q.x * disc.r
      const y = disc.cy - q.y * disc.r
      if (!(q.depth > FACING && x > width * 0.08 && x < width * 0.92 && y > height * 0.1 && y < height * clear)) seen = false
    }
    if (seen) return p
  }
  return 2
}

const windowsKept = new WeakMap<readonly Stop[], [number, number][]>()

/**
 * Where each flight plays, as shares of the story, in the order they fly (FLIGHTS). A flight never
 * lands before its city is well in view (inViewFrom): if it would, the traveller waits at home
 * until the turn brings the city round, and the flights after it share what's left of the beat.
 */
export function flightWindows(stops: readonly Stop[]): [number, number][] {
  const kept = windowsKept.get(stops)
  if (kept) return kept
  const home = stops[0]?.at ?? HOME_PLACE.at
  const cities = stops.slice(1)
  const weights = cities.map((stop) => FLIGHTS.least + angleBetween(home, stop.at) / Math.PI)
  const end = BEATS.legs[1]
  let left = weights.reduce((sum, w) => sum + w, 0)
  let start = FLIGHTS.from
  const windows = cities.map((stop, i): [number, number] => {
    const w = weights[i]!
    const breaths = FLIGHTS.breath * (cities.length - 1 - i)
    let length = ((end - start - breaths) * w) / left
    const seen = Math.min(inViewFrom(stop.at), end - breaths - 0.02)
    if (start + length < seen) {
      // It lands as its city comes into view: flown slower, up to `stretch` times as long, and if
      // that isn't enough, after a wait at home. Those after it share the rest of the beat.
      length = Math.min(seen - start, length * FLIGHTS.stretch)
      start = seen - length
    }
    const window: [number, number] = [start, start + length]
    start += length + FLIGHTS.breath
    left -= w
    return window
  })
  windowsKept.set(stops, windows)
  return windows
}

/**
 * The cover as the poster has it: the planet's lit edge across the top third of the screen, the
 * night over it, and the face falling away under it toward the foot of the screen. The globe is
 * seen from low over it, so home is not under the middle of the disc but up its face, just under
 * the edge, where the screen can show it.
 */
export const LIMB = {
  /** Where the edge crosses the disc's middle column, a share of the screen's height down. */
  top: 0.3,
  /** The disc's middle, a share of the screen's width across: the edge rises a little to the right. */
  across: 0.55,
  /**
   * The disc's radius: a share of the screen's width or of its height, whichever is the bigger,
   * but never more than `most` heights, so home stays on the screen and the edge stays curved.
   */
  wide: 0.95,
  tall: 1.2,
  most: 1.9,
  /** How far the view leans south of the traveller at the cover, in degrees: home sits this far up the face. */
  lean: 50,
} as const

/** The globe at the cover: its lit edge across the top third of the screen, its face filling the rest. */
export function limbOf(width: number, height: number): Disc {
  const r = Math.min(height * LIMB.most, Math.max(width * LIMB.wide, height * LIMB.tall))
  return { cx: width * LIMB.across, cy: height * LIMB.top + r, r }
}

/**
 * Partway from one disc to another, hung from its top: the top point moves in a straight line and
 * the size changes by equal ratios, so the edge the eye follows never dips while the disc settles
 * or draws back.
 */
export function hang(a: Disc, b: Disc, t: number): Disc {
  const r = a.r * (b.r / a.r) ** t
  const top = a.cy - a.r + (b.cy - b.r - (a.cy - a.r)) * t
  return { cx: a.cx + (b.cx - a.cx) * t, cy: top + r, r }
}

/** The story's pose with the cover seen from low over the planet: how far the view leans south, degrees. */
export type StoryPose = GlobePose & { lean: number }

/**
 * Everything about the story at `progress` through its scroll, 0 to 1, with an arc to each of
 * `stops` after home, from the cover as the poster sees its planet (LIMB), its edge across the top
 * third of the screen and home under it: the globe draws back, hung from its top, to rest over the
 * copy, while the flights go out (flightWindows). The traveller waits at home until the first,
 * flies each in turn and goes as the city's pin comes in, then comes together at home again for
 * the next; after the last it is gone, and the arcs stand. Pass `lean` on to storyLook.
 */
export function storyPose(layout: GlobeLayout, progress: number, stops: readonly Stop[]): StoryPose {
  const { disc, lean } = drawnBackAt(layout, progress)
  const windows = flightWindows(stops)
  const flights = windows.map((window) => smooth01(span(progress, window)))
  const landed = (t: number) => clamp01((t - (1 - FLIGHTS.land)) / FLIGHTS.land)
  const home = smooth01(span(progress, BEATS.home))
  let on = -1
  for (let i = 0; i < windows.length; i++) if (progress >= windows[i]![0]) on = i
  const traveller: TravellerPose =
    on < 0
      ? { on: -1, t: 0, shown: home }
      : flights[on]! < 1
        ? { on, t: flights[on]!, shown: 1 - landed(flights[on]!) }
        : on + 1 < windows.length
          ? { on: -1, t: 0, shown: span(progress, [windows[on]![1], windows[on + 1]![0]]) }
          : { on: -1, t: 0, shown: 0 }
  return {
    disc,
    flights,
    copy: smooth01(span(progress, BEATS.copy)),
    shown: [home, ...flights.map(landed)],
    traveller,
    lean,
  }
}

/** The globe at `progress` through the story: drawn back, hung from its top, from the cover toward its rest, and how far the view still leans south. */
function drawnBackAt(layout: GlobeLayout, progress: number): { disc: Disc; lean: number } {
  const zoom = smooth01(span(progress, BEATS.zoom))
  return { disc: hang(limbOf(layout.width, layout.height), layout.rest, zoom), lean: LIMB.lean * (1 - zoom) }
}

// The morph: the first screen into the cover.

/** Two lines across the screen, CSS px down: an edge of red air and the white crest under it. */
export type Lines = { red: number; crest: number }

/**
 * The disc whose edge runs along a line across the screen, given at three columns, a tenth in from
 * either side and the middle: the circle through the three. The swell's red edge already rises to
 * a crest and falls away, so this is the planet it is the edge of, far bigger than the cover's.
 * Where the line doesn't rise to a crest (straight, or sagging) the disc is a flat one, its top at
 * the middle column: `most` screens across at the most.
 */
export function discThrough(width: number, height: number, line: (x: number) => number, most = 12): Disc {
  const x1 = width * 0.1
  const x2 = width * 0.5
  const x3 = width * 0.9
  const y1 = line(x1)
  const y2 = line(x2)
  const y3 = line(x3)
  const flat = { cx: x2, cy: y2 + most * Math.max(width, height), r: most * Math.max(width, height) }
  // The circle through three points: where the perpendicular bisectors of two chords meet.
  const ax = x2 - x1
  const ay = y2 - y1
  const bx = x3 - x2
  const by = y3 - y2
  const det = 2 * (ax * by - ay * bx)
  if (!(Math.abs(det) > 1e-9)) return flat
  const a = ax * (x1 + x2) + ay * (y1 + y2)
  const b = bx * (x2 + x3) + by * (y2 + y3)
  const cx = (a * by - b * ay) / det
  const cy = (ax * b - bx * a) / det
  const r = Math.hypot(x2 - cx, y2 - cy)
  // Its middle must be under the line, and the disc no bigger than a flat one.
  if (!(cy > Math.max(y1, y2, y3)) || !(r < flat.r)) return flat
  return { cx, cy, r }
}

/**
 * The ways the first screen can turn into the cover, each a screen of scroll. The landing shows
 * `f` (DEFAULT_TRANSITION); the others were tried against it and are kept here. Every one starts from the hero
 * exactly as it stands and ends on the cover exactly as the story starts from it, so the hand-off
 * is never a step.
 * - `a` Gather: the swell is drawn in, every point straight toward the middle, into a square of its
 *   own light; the square's corners give way until it is round, the planet's cells take the round
 *   of it from its lit top down, and the small planet it leaves swells, hung from its top, into the
 *   cover.
 * - `b` Pull back: the camera draws back from the swell, its lines bent onto the planet's edge as
 *   the disc settles, and the planet comes in behind a clean line that runs down from its edge.
 * - `c` Iris: the cover opens out of Boston in a hard circle over the swell.
 * - `d` Roll up: the swell rolls up into the planet's sky like a blind, its bands squeezed up onto
 *   the planet's air, and the planet's face is under it.
 * - `e` Blend: each cell's light passes from the swell's to the planet's as shares of cells.
 * - `f` Reassemble: the swell's own cells, each in its ink, travel and settle into the planet, its
 *   red air into the planet's air and its sea into the face (lib/reassemble).
 */
export const TRANSITIONS = { a: 'Gather', b: 'Pull back', c: 'Iris', d: 'Roll up', e: 'Blend', f: 'Reassemble' } as const
export type Transition = keyof typeof TRANSITIONS
/** The one the landing shows. */
export const DEFAULT_TRANSITION: Transition = 'f'

/** A transition's key from its letter, or null if it names none. */
export const transitionOf = (value: string | null | undefined): Transition | null => {
  const key = value?.trim().toLowerCase()
  return key && key in TRANSITIONS ? (key as Transition) : null
}

/**
 * The gather's beats (transition `a`), as shares of the morph's scroll: the swell drawn in to the
 * square; the square giving way to the planet from its corners in; and the small planet swelling
 * into the cover. Each starts before the last has quite finished, so nothing stops while something
 * else is still going. The square is `size` of the screen's shorter side, its middle `y` of the
 * screen's height down; the swell is gathered from the band between `top` and `bottom` of the
 * screen's height, its whole width, so the square holds its red air, its crest and its sea.
 */
export const GATHER = {
  gather: [0, 0.4],
  round: [0.3, 0.56],
  swell: [0.48, 0.97],
  size: 0.34,
  y: 0.5,
  top: 0.26,
  bottom: 0.96,
} as const

/** The pull-back's beats (`b`): the lines bent, the disc settling, and the line the planet comes in behind. */
export const PULL = { bend: [0, 0.4], settle: [0, 0.82], front: [0.22, 0.96] } as const

/** The iris's beat (`c`): how far through the morph it opens, from nothing to past the far corner. */
export const IRIS = { open: [0.04, 0.95] } as const

/**
 * The roll-up's beats (`d`): the swell's red edge bent onto the planet's, and the blind's foot
 * rising from under the screen to its top. The blind is the swell down to `foot` of the screen's
 * height, where its sea has gone dark. Its foot rises straight across at first and curves as it
 * comes up, to lie along the planet's white crest `limb` of the way up, then goes on up through
 * the air and the night over it.
 */
export const ROLL = { bend: [0, 0.45], rise: [0.03, 0.96], foot: 0.94, limb: 0.8 } as const

/** How wide the hard edges are, CSS px: a few cells, laid by the matrix. */
export const EDGE_FRINGE = 4.5

/** The morph at a point of its scroll: where the planet's disc is, and how far each part has gone, 0 to 1. */
export type MorphPose = {
  disc: Disc
  /** How far the swell's lines are pulled onto the planet's. */
  bend: number
  /**
   * How far the planet has come, 0 to 1. In the blend, how much of the light is the planet's; in
   * the others, how far its hard edge has gone (at 1, all of the screen is the planet).
   */
  mix: number
  /** How much of the caption has gone. */
  caption: number
  /** The way it goes. */
  kind?: Transition
  /** The gather: how far the swell is drawn in to the square, 0 to 1, and the square, CSS px (its middle and half its side). */
  gather?: number
  tile?: { cx: number; cy: number; half: number }
}

/** smooth01 with its speed eased in and out as well: a gesture that starts and lands without a jolt. */
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** The square the gather draws the swell into, on a `width` × `height` screen. */
export function tileOf(width: number, height: number) {
  const half = (Math.min(width, height) * GATHER.size) / 2
  return { cx: width / 2, cy: height * GATHER.y, half }
}

/**
 * The morph `t` of the way through its scroll (0 the first screen, 1 the cover), from `start`, the
 * disc the swell's red edge traces (discThrough): the disc settles, hung from its top, to the
 * cover's (limbOf), eased at both ends; the lines are pulled onto it and the cells pass to it, each
 * in its beat (MORPH). Written into `into` if given.
 */
export function morphPose(layout: GlobeLayout, t: number, start: Disc, into?: MorphPose, kind: Transition = 'e'): MorphPose {
  const cover = limbOf(layout.width, layout.height)
  const out = into ?? { disc: cover, bend: 0, mix: 0, caption: 0 }
  out.kind = kind
  out.caption = span(t, MORPH.caption)
  out.gather = 0
  if (kind === 'a') {
    // Drawn in, rounded off into a planet the square's size, and swelling into the cover.
    const tile = tileOf(layout.width, layout.height)
    out.tile = tile
    out.gather = smoother(span(t, GATHER.gather))
    out.mix = smooth01(span(t, GATHER.round))
    out.bend = 0
    out.disc = hang({ cx: tile.cx, cy: tile.cy, r: tile.half }, cover, smoother(span(t, GATHER.swell)))
    return out
  }
  if (kind === 'b') {
    out.disc = hang(start, cover, smooth01(span(t, PULL.settle)))
    out.bend = smooth01(span(t, PULL.bend))
    out.mix = smooth01(span(t, PULL.front))
    return out
  }
  if (kind === 'f') {
    // The cover from the first frame, the swell's cells travelling into it as the scroll goes
    // (lib/reassemble): the mix is how far through it is.
    out.disc = cover
    out.bend = 0
    out.mix = clamp01(t)
    return out
  }
  if (kind === 'c' || kind === 'd') {
    // The planet is the cover from the first frame: only the edge over it moves.
    out.disc = cover
    out.bend = kind === 'd' ? smooth01(span(t, ROLL.bend)) : 0
    out.mix = kind === 'd' ? smoother(span(t, ROLL.rise)) : smoother(span(t, IRIS.open))
    return out
  }
  const settle = smooth01(span(t, MORPH.settle))
  out.disc = hang(start, cover, settle)
  out.bend = smooth01(span(t, MORPH.bend))
  out.mix = smooth01(span(t, MORPH.mix))
  return out
}

/**
 * The roll-up's bend (transition `d`), into `out` as bendInto writes it: at each column the
 * swell's red edge pulled `bend` of the way onto the planet's, and the swell's foot (ROLL.foot of
 * `height`) drawn up to the blind's edge, `rise` of the way (0 to 1) from a little under the
 * screen, `fringe` CSS px, to its top: across the screen at first, along the planet's crest at
 * ROLL.limb, then on up through its air. All of the swell over the edge is squeezed up between its
 * red edge and the edge; under it the planet shows (the field's curtain take). Once the edge has
 * passed the red edge, the swell's sky over it stays as it is.
 */
export function curtainInto(out: Float32Array, swell: readonly Lines[], planet: readonly Lines[], bend: number, rise: number, height: number, fringe: number) {
  const foot = height * ROLL.foot
  const under = height + fringe
  const first = clamp01(rise / ROLL.limb)
  const then = clamp01((rise - ROLL.limb) / (1 - ROLL.limb))
  for (let k = 0; k < swell.length; k++) {
    const s = swell[k]!
    const p = planet[k]!
    const crest = p.crest + fringe
    const edge = then > 0 ? crest + (-fringe - crest) * then : under + (crest - under) * first
    out[k * 4] = s.red
    out[k * 4 + 1] = s.red + (p.red - s.red) * bend
    // Through the air, only the swell's own air is left over the edge: its sea goes first, so what
    // is squeezed up last is red over white, as the planet's air is under it.
    out[k * 4 + 2] = Math.max(s.red + 2, foot + (s.crest - foot) * then)
    out[k * 4 + 3] = edge
  }
  return out
}

/**
 * The gather (transition `a`) as the field reads it (FieldPicture.gather), into `out`: the band of
 * the swell between GATHER.top and GATHER.bottom of the screen, all its width, drawn `g` of the way
 * (0 to 1) into the square `tile` (viewport CSS px), every point on a straight line toward it, and
 * the part of the screen kept, from all of it to the square. `width` × `height` is the viewport.
 */
export function gatherInto(out: Float32Array, g: number, tile: { cx: number; cy: number; half: number }, width: number, height: number) {
  const top = height * GATHER.top
  const tall = height * (GATHER.bottom - GATHER.top)
  // The band's box now, from where it is to the square.
  const left = (tile.cx - tile.half) * g
  const up = top + (tile.cy - tile.half - top) * g
  const wide = width + (tile.half * 2 - width) * g
  const high = tall + (tile.half * 2 - tall) * g
  const sx = width / wide
  const sy = tall / high
  out[0] = sx
  out[1] = sy
  out[2] = -left * sx
  out[3] = top - up * sy
  // What is kept: the screen at first, the square at the end.
  out[4] = (tile.cx - tile.half) * g
  out[5] = (tile.cy - tile.half) * g
  out[6] = width + (tile.cx + tile.half - width) * g
  out[7] = height + (tile.cy + tile.half - height) * g
  return out
}

/**
 * The bend the field draws its swell with (dither-field's FieldPicture.bend), into `out`: at each
 * column, the swell's two lines at rest, then each pulled `bend` of the way onto the planet's, in
 * the order the field reads them (upper at rest, upper drawn, lower at rest, lower drawn). Each is
 * kept on the screen, `height` CSS px tall, and the crest a cell or two under the red.
 */
export function bendInto(out: Float32Array, swell: readonly Lines[], planet: readonly Lines[], bend: number, height: number) {
  const keep = (y: number) => Math.min(height - 2, Math.max(2, y))
  for (let k = 0; k < swell.length; k++) {
    const s = swell[k]!
    const p = planet[k]!
    const red = keep(s.red + (p.red - s.red) * bend)
    const crest = Math.max(red + 2, keep(s.crest + (p.crest - s.crest) * bend))
    out[k * 4] = keep(s.red)
    out[k * 4 + 1] = red
    out[k * 4 + 2] = Math.max(keep(s.red) + 2, keep(s.crest))
    out[k * 4 + 3] = crest
  }
  return out
}

/**
 * Where the field can't take the planet's light (without WebGL2) the page prints the planet over
 * the swell itself, and the planet comes in as a front from its red edge down: this is the share of
 * the screen's depth under the edge the front is soft over.
 */
export const MORPH_FRONT = 0.3

/** A picture of light as a print layer reads it (printLayer's LightImage). */
type Samples = { width: number; height: number; data: Float32Array; x: number; y: number; scale: number }

/**
 * The planet's picture of light (its samples at `x`, `y`, `scale` CSS px a side, red, green, blue
 * and cover each) split at a front `mix` of the way down from its red edge (MORPH_FRONT), into
 * `front`, which must have room for as many samples and is laid where `image` is. What the front
 * has passed stays in `image` as it is; what it hasn't reached is left out of both; what it is
 * passing goes to `front`, its cover the share of it passed, for the print to pick its cells by
 * the matrix (printLayer's ORDERED_CLEAR), so the front is an even dither of the planet's own
 * cells over the swell and never a scatter. The air's faint haze, whose own cover is a share, keeps
 * its picking by the hash and comes in with that share. `disc` is the planet's, on the samples'
 * screen, and `height` the screen's height: at a mix of 1 all of the planet stays in `image`, at 0
 * none of it.
 */
export function frontCover(image: Samples, mix: number, disc: Disc, height: number, front: Samples) {
  const { width: across, height: down, data, x, y, scale } = image
  front.width = across
  front.height = down
  front.x = x
  front.y = y
  front.scale = scale
  const into = front.data
  into.fill(0, 0, across * down * 4)
  const sweep = 1 - MORPH_FRONT
  for (let j = 0; j < down; j++) {
    const at = y + (j + 0.5) * scale
    for (let i = 0; i < across; i++) {
      const o = (j * across + i) * 4
      const cover = data[o + 3]!
      if (!(cover > 0)) continue
      const u = Math.max(-0.98, Math.min(0.98, (x + (i + 0.5) * scale - disc.cx) / disc.r))
      const edge = disc.cy - disc.r * Math.sqrt(1 - u * u)
      const depth = clamp01((at - edge) / Math.max(1, height - edge))
      const share = clamp01((mix - depth * sweep) / (1 - sweep))
      if (share >= 1) continue
      if (cover < 1 || share <= 0) {
        data[o + 3] = cover * share
        continue
      }
      into[o] = data[o]!
      into[o + 1] = data[o + 1]!
      into[o + 2] = data[o + 2]!
      into[o + 3] = share
      data[o + 3] = 0
    }
  }
  return front
}

/** The idle sway of the view, in degrees, `seconds` after the page opened. */
export const sway = (seconds: number): LonLat => [6 * Math.sin(seconds * 0.23), 3 * Math.sin(seconds * 0.17 + 1)]

/**
 * How the globe turns with the scroll, in degrees. Through the morph it holds still, `into` east
 * of home and `tilt` south of it, the poster's composition, its cloud across the middle of the
 * face; from the cover it turns the rest of the way and comes to rest over home as home's pin comes
 * in. As the globe starts to draw back it sets off east, carrying the eye from home across the
 * Atlantic to Europe and Africa and on toward Asia, the way the flights go: `on` evenly, and `back`
 * more as it draws back, since a turn shows less on a small globe than on one filling the screen.
 * As it draws back the view also rises or sinks to `lat`, the middle of the cities' latitudes, so
 * those south of the equator come up the face.
 */
export const SPIN = { into: 18, tilt: 3.5, on: 20, back: 90, lat: 28, north: 58 } as const

/** How far the globe has drawn back, summed over the story to `progress`: 0 before, 1 at the end. */
function drawnBack(progress: number) {
  const [a, b] = BEATS.zoom
  const t = span(progress, BEATS.zoom)
  // The sum of smooth01 from a: (b - a)(t^3 - t^4 / 2), then all of each step past b.
  return ((b - a) * (t ** 3 - t ** 4 / 2) + Math.max(0, progress - b)) / ((b - a) / 2 + 1 - b)
}

/**
 * Where the view looks `progress` through the story: settled on home by the end of the home beat,
 * then turning east with the scroll (SPIN), so scrolling on turns it on and scrolling back turns it
 * back. `beyond` turns it that many degrees more, the same way, past the story's end. And it leans
 * `lean` degrees south (storyPose's lean): at the cover home sits up the globe's face, under its
 * lit edge, rather than under the middle of the disc.
 */
export function storyLook(stops: readonly Stop[], progress: number, beyond = 0, lean = 0): LonLat {
  const home = stops[0]?.at ?? HOME_PLACE.at
  const into = 1 - smooth01(span(progress, [0, BEATS.home[1]]))
  const turn = SPIN.on * span(progress, [BEATS.zoom[0], 1]) + SPIN.back * drawnBack(progress)
  const back = smooth01(span(progress, BEATS.zoom))
  const lon = home[0] + SPIN.into * into + turn + beyond
  const lat = home[1] + (SPIN.lat - home[1]) * back + (SPIN.north - SPIN.lat) * smooth01(span(progress, [BEATS.zoom[1], 1])) - SPIN.tilt * into - lean
  return [wrapLon(lon), lat]
}

/** A point out of sight, put between one arc's points and the next's so the line breaks there. */
const BREAK: Point = { x: 0, y: 0, seen: false }

/**
 * Where the marks fall on the screen for a pose and a view: each stop's pin, the arcs flown so far
 * and the traveller. What the print's marks (globeLight's paintMarks) and the chips are placed by;
 * it draws nothing.
 */
export function marksOf(pose: GlobePose, stops: readonly Stop[], view: View): GlobeMarksFrame {
  const { cx, cy, r } = pose.disc
  const seen = (v: Vec): Point => {
    const p = project(v, view)
    return { x: cx + p.x * r, y: cy - p.y * r, seen: inSight(p) }
  }
  const home = stops[0]?.at ?? HOME_PLACE.at
  const flown: Point[] = []
  for (let i = 1; i < stops.length; i++) {
    const points = arcPoints(home, stops[i]!.at, pose.flights[i - 1] ?? 0)
    if (points.length === 0) continue
    if (flown.length > 0) flown.push(BREAK)
    for (const point of points) flown.push(seen(point))
  }
  const { on, t } = pose.traveller
  const to = stops[on + 1]
  return {
    pins: stops.map((stop) => seen(toVec(stop.at))),
    flown,
    traveller: seen(on >= 0 && to ? arcAt(home, to.at, t) : toVec(home)),
  }
}

// The chips: where each place's name goes beside its pin.

/** A chip's place on the screen, CSS px from the held screen's top left, and its leader if it has one. */
export type ChipPlace = {
  x: number
  y: number
  w: number
  h: number
  /** Whether it shows at all: its pin is in sight and in, there is room for it, and it is one of those asked for. */
  on: boolean
  /** Pushed out from its pin with a leader, a line from the pin (`fromX`, `fromY`) to the chip's edge (`toX`, `toY`). */
  leader: boolean
  fromX: number
  fromY: number
  toX: number
  toY: number
}

export type ChipsAt = {
  /** The screen, CSS px. */
  width: number
  height: number
  /** The globe as it is now. */
  disc: Disc
  /** A pin's side, CSS px (--globe-cell), and a print cell's (the field's grain). */
  cell: number
  grain: number
  /** Each stop's pin, home first, and how far it has come in, 0 to 1. */
  pins: readonly Point[]
  shown: readonly number[]
  /** Each chip's size, CSS px, in the same order. */
  sizes: readonly { w: number; h: number }[]
  /** The traveller's square, CSS px, if it is in sight: no chip comes within CHIPS.ring of it. */
  traveller?: { x: number; y: number; size: number } | null
  /** Which chips may show, by stop: chipsFor's choice. All of them if left out. */
  only?: readonly boolean[] | null
  /**
   * The band of the screen chips keep to, CSS px down: under the top bar and over the copy. A pin
   * outside it has no chip. The whole screen if left out.
   */
  top?: number
  bottom?: number
  /**
   * Boxes of the screen no chip may cover, four numbers each, left, top, right and bottom, CSS px:
   * a landmark the name would hide (the city's, pixelCity's landmarksSeen). None if left out.
   */
  clear?: readonly number[] | null
}

/**
 * How chips keep apart, CSS px: from each other, from the edges of their band, from any pin, in
 * cells from the traveller's ring, and how far a chip may be pushed out along its leader before it
 * gives up. Under `narrow` px across a screen is a phone's; `recent` is how many cities' chips a
 * wider one shows at once.
 */
export const CHIPS = { apart: 8, margin: 12, pin: 6, ring: 4, reach: 220, narrow: 600, recent: 3 } as const

/**
 * The chips a screen has room for, from how far each stop's pin is in (storyPose's shown): home's,
 * and the cities' last landed, CHIPS.recent of them on a wide screen and one on a phone. So the
 * names follow the turn east, each going whole as a newer one lands, and never pile up over the
 * arcs. `out` is filled and returned, so nothing is made per frame.
 */
export function chipsFor(width: number, shown: readonly number[], out: boolean[] = []): boolean[] {
  out.length = shown.length
  let left = width >= CHIPS.narrow ? CHIPS.recent : 1
  for (let i = shown.length - 1; i >= 1; i--) {
    const landed = (shown[i] ?? 0) >= 0.5
    out[i] = landed && left > 0
    if (landed) left--
  }
  if (shown.length > 0) out[0] = true
  return out
}

/** The boxes nothing may cover, reused frame to frame: four numbers each, left, top, right, bottom. */
let blocked = new Float64Array(64)
let blockedCount = 0
/** The first box that is a chip's: those before it are pins and the traveller's ring. */
let firstChip = 0
/** The boxes kept clear (ChipsAt's clear): from this one to the first chip's; and whether free passes over them. */
let firstClear = 0
let overClear = false
/** The screen the chips are placed on, and the band of it they keep to. */
let screenW = 0
let screenTop = 0
let screenBottom = 0
/** Where a chip may go beside its pin, tried in turn: right, left, above and below. */
const TRIES = new Float64Array(8)

function block(left: number, top: number, right: number, bottom: number) {
  const k = blockedCount++ * 4
  blocked[k] = left
  blocked[k + 1] = top
  blocked[k + 2] = right
  blocked[k + 3] = bottom
}

/** Whether a chip at (x, y), w × h, is in its band of the screen and covers nothing it mustn't. */
function free(x: number, y: number, w: number, h: number) {
  if (x < CHIPS.margin || y < screenTop + CHIPS.margin || x + w > screenW - CHIPS.margin || y + h > screenBottom - CHIPS.margin) return false
  for (let k = 0; k < blockedCount; k++) {
    if (overClear && k >= firstClear && k < firstChip) continue
    const pad = k >= firstChip ? CHIPS.apart : 0
    const o = k * 4
    if (x < blocked[o + 2]! + pad && blocked[o]! - pad < x + w && y < blocked[o + 3]! + pad && blocked[o + 1]! - pad < y + h) return false
  }
  return true
}

/**
 * Where each chip goes, home first. A chip sits beside its pin, to the right if it fits, else the
 * left, else above or below; never over a pin, the traveller's ring, a box kept clear or another
 * chip, and always in its band of the screen, as its pin must be. With no room beside its pin it is
 * pushed straight out from the globe's middle, past the pin, as far as it must, and a leader joins
 * it back to the pin.
 * `out` is filled and returned.
 */
export function chipPlaces(at: ChipsAt, out: ChipPlace[] = []): ChipPlace[] {
  const { disc, cell, grain, pins, shown, sizes, traveller, only } = at
  const count = pins.length
  while (out.length < count) out.push({ x: 0, y: 0, w: 0, h: 0, on: false, leader: false, fromX: 0, fromY: 0, toX: 0, toY: 0 })
  out.length = count
  const clear = at.clear ?? []
  if (blocked.length < (count * 2 + 2) * 4 + clear.length) blocked = new Float64Array((count * 2 + 2) * 4 + clear.length)
  screenW = at.width
  screenTop = Math.max(0, at.top ?? 0)
  screenBottom = Math.min(at.height, at.bottom ?? at.height)
  blockedCount = 0
  // What no chip may cover: every pin in sight, and the traveller's ring with room round it.
  const pinReach = cell / 2 + grain * 2 + CHIPS.pin
  for (let i = 0; i < count; i++) {
    const pin = pins[i]!
    if (pin.seen && (shown[i] ?? 0) > 0) block(pin.x - pinReach, pin.y - pinReach, pin.x + pinReach, pin.y + pinReach)
  }
  if (traveller) {
    const room = grain * (2 + CHIPS.ring)
    block(traveller.x - room, traveller.y - room, traveller.x + traveller.size + room, traveller.y + traveller.size + room)
  }
  firstClear = blockedCount
  for (let k = 0; k + 3 < clear.length; k += 4) block(clear[k]!, clear[k + 1]!, clear[k + 2]!, clear[k + 3]!)
  firstChip = blockedCount
  for (let i = 0; i < count; i++) {
    const chip = out[i]!
    const pin = pins[i]!
    const w = sizes[i]?.w ?? 0
    const h = sizes[i]?.h ?? 0
    chip.w = w
    chip.h = h
    chip.leader = false
    chip.on = false
    if (!pin.seen || (shown[i] ?? 0) <= 0 || (only && !only[i]) || !(w > 0)) continue
    if (pin.x < 0 || pin.x > screenW || pin.y < screenTop || pin.y > screenBottom) continue
    const gap = pinReach + 2
    TRIES[0] = pin.x + gap
    TRIES[1] = pin.y - h / 2
    TRIES[2] = pin.x - gap - w
    TRIES[3] = pin.y - h / 2
    TRIES[4] = pin.x - w / 4
    TRIES[5] = pin.y - gap - h
    TRIES[6] = pin.x - w / 4
    TRIES[7] = pin.y + gap
    // Each slid along its side of the pin as far as it must to keep on the screen.
    const lowX = CHIPS.margin
    const highX = screenW - CHIPS.margin - w
    const lowY = screenTop + CHIPS.margin
    const highY = screenBottom - CHIPS.margin - h
    // Clear of the boxes kept clear if it can be; if not, beside its pin over them rather than
    // out on a leader.
    for (let pass = 0; pass < 2 && !chip.on; pass++) {
      overClear = pass === 1
      for (let k = 0; k < 8 && !chip.on; k += 2) {
        let x = TRIES[k]!
        let y = TRIES[k + 1]!
        if (k < 4) y = y < lowY ? lowY : y > highY ? highY : y
        else x = x < lowX ? lowX : x > highX ? highX : x
        if (free(x, y, w, h)) {
          chip.x = x
          chip.y = y
          chip.on = true
        }
      }
    }
    overClear = false
    if (!chip.on) {
      // Out from the globe's middle, through the pin, a step at a time until there is room.
      let dx = pin.x - disc.cx
      let dy = pin.y - disc.cy
      const length = Math.hypot(dx, dy) || 1
      dx /= length
      dy /= length
      for (let push = gap; push <= CHIPS.reach && !chip.on; push += grain * 4) {
        const cx = pin.x + dx * (push + w / 2)
        const cy = pin.y + dy * (push + h / 2)
        if (!free(cx - w / 2, cy - h / 2, w, h)) continue
        chip.x = cx - w / 2
        chip.y = cy - h / 2
        chip.on = true
        chip.leader = true
        chip.fromX = pin.x
        chip.fromY = pin.y
        // The leader ends where the line from the pin meets the chip's edge.
        const edge = Math.min(dx === 0 ? Infinity : w / 2 / Math.abs(dx), dy === 0 ? Infinity : h / 2 / Math.abs(dy))
        chip.toX = cx - dx * edge
        chip.toY = cy - dy * edge
      }
    }
    if (chip.on) block(chip.x, chip.y, chip.x + w, chip.y + h)
  }
  return out
}
