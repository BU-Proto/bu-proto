// The globe after the opening, as data. Once the tile has landed in the square after the tagline,
// scrolling on grows the tile into a globe that fills the screen, close in on Boston. The route then
// runs out to where the next trips go, a leg at a time, while the globe draws back to a small one
// over the copy, on the night. Under the screen the night thins out into the page's harbor.
//
// The globe, its route and the night are drawn in the print (lib/globeLight): this file keeps the
// story's timing, the view and where the marks fall (marksOf). No DOM here: PixelHero measures,
// scrolls and prints.
//
// The sequence follows andreas.vision's globe, used with its author's permission. Proto's part is
// the colour, the places and the tile.

import { HOME_PLACE, placeOf, type LonLat } from '../content/places.ts'
import { clamp01, easeInOutCubic, stepped, STEPS, type Box } from './pixelHero.ts'

export type { LonLat }

/** CSS px per globe cell. The stylesheet sets it (see .stage's --globe-cell), smaller on a phone. */
export const GLOBE_CELL = 12
/** Screens of scroll the story takes, after the opening's own hold. */
export const STORY_SCREENS = 3.6
/** At most this many trips on the route after home. */
export const MAX_STOPS = 3
/** A trip this close to home is home: Cambridge is across the river. */
export const NEAR_KM = 40

/** The story's beats, as shares of its scroll. */
export const BEATS = {
  /** The name goes, after a breath on the landed name. */
  fade: [0.02, 0.09],
  /** The tile's own cells give way to the globe's, corners first. */
  turn: [0.02, 0.08],
  /** The tile grows into a globe covering the screen. */
  grow: [0.02, 0.22],
  /**
   * Home's pin and chip come in, as the spin brings it round, a moment after the globe has grown:
   * on a phone the face is so much wider than the screen that home is off its side until then.
   */
  home: [0.195, 0.23],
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

/** Where the marks fall in a frame. */
export type GlobeMarksFrame = {
  /** Each stop's pin, home first. */
  pins: Point[]
  /** The route flown so far, a little above the ground: the rest isn't drawn until it's flown. */
  flown: Point[]
  /** The traveller in the air, and its shadow on the ground under it. */
  traveller: Point
  shadow: Point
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

/** Where leg `i` of `legs` plays, as shares of the story. */
export function legWindow(i: number, legs: number): [number, number] {
  const [a, b] = BEATS.legs
  const each = (b - a) / legs
  return [a + i * each, a + (i + 1) * each - Math.min(0.04, each * 0.2)]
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
 * the size changes by equal ratios, so the edge the eye follows never dips while the disc swells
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
 * Everything about the story at `progress` through its scroll, 0 to 1, over a route of `legs` legs,
 * the cover seen as the poster sees its planet (LIMB): the tile swells, hung from its top, until its
 * edge lies across the top third of the screen, home under it; then it draws back, still hung from
 * its top, to rest over the copy. Pass `lean` on to storyLook.
 */
export function storyPose(layout: GlobeLayout, progress: number, legs: number): StoryPose {
  const { width, height, slot, rest } = layout
  const tile: Disc = { cx: slot.x + slot.size / 2, cy: slot.y + slot.size / 2, r: slot.size / 2 }
  const cover = limbOf(width, height)
  const grow = easeInOutCubic(span(progress, BEATS.grow))
  const zoom = smooth01(span(progress, BEATS.zoom))
  let route = 0
  for (let i = 0; i < legs; i++) route += smooth01(span(progress, legWindow(i, legs)))
  return {
    disc: zoom > 0 ? hang(cover, rest, zoom) : hang(tile, cover, grow),
    turn: stepped(span(progress, BEATS.turn), STEPS),
    fade: span(progress, BEATS.fade),
    route,
    copy: smooth01(span(progress, BEATS.copy)),
    shown: Array.from({ length: legs + 1 }, (_, i) => (i === 0 ? smooth01(span(progress, BEATS.home)) : clamp01((route - (i - 0.12)) / 0.12))),
    lean: LIMB.lean * grow * (1 - zoom),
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
 * heads east. `beyond` turns it that many degrees more, the same way, past the story's end. And it
 * leans `lean` degrees south (storyPose's lean): at the cover the traveller sits up the globe's
 * face, under its lit edge, rather than under the middle of the disc.
 */
export function storyLook(stops: readonly Stop[], progress: number, route: number, beyond = 0, lean = 0): LonLat {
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
  const lat = ground[1] + (mid[1] - ground[1]) * back - SPIN.tilt * into - lean
  return [wrapLon(lon), lat]
}

/**
 * Where the marks fall on the screen for a pose and a view: each stop's pin, the route flown so
 * far, the traveller and its shadow. What the print's marks (globeLight's paintMarks) and the chips
 * are placed by; it draws nothing.
 */
export function marksOf(pose: GlobePose, stops: readonly Stop[], view: View): GlobeMarksFrame {
  const { cx, cy, r } = pose.disc
  const seen = (v: Vec): Point => {
    const p = project(v, view)
    return { x: cx + p.x * r, y: cy - p.y * r, seen: inSight(p) }
  }
  const legs = stops.length - 1
  const flownTo = Math.min(pose.route, Math.max(0, legs))
  const { ground, air } = along(stops, pose.route)
  return {
    pins: stops.map((stop) => seen(toVec(stop.at))),
    flown: arc(stops, 0, flownTo).map(seen),
    traveller: seen(air),
    shadow: seen(toVec(ground)),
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
  /** Which chips may show, by stop: chipsFor's choice on a narrow screen. All of them if left out. */
  only?: readonly boolean[] | null
}

/**
 * How chips keep apart, CSS px: from each other, from the screen's edges, from any pin, in cells
 * from the traveller's ring, and how far a chip may be pushed out along its leader before it gives up.
 */
export const CHIPS = { apart: 8, margin: 12, pin: 6, ring: 4, reach: 220, narrow: 600 } as const

/**
 * The chips a screen has room for. On a narrow one only home's and the leg the traveller is on (or
 * last came to) show, so the names don't hide the route; on a wide one every chip does. `out` is
 * filled and returned, so nothing is made per frame.
 */
export function chipsFor(width: number, route: number, count: number, out: boolean[] = []): boolean[] {
  out.length = count
  const current = Math.min(count - 1, Math.max(1, Math.ceil(route - 1e-6)))
  for (let i = 0; i < count; i++) out[i] = width >= CHIPS.narrow || i === 0 || i === current
  return out
}

/** The boxes nothing may cover, reused frame to frame: four numbers each, left, top, right, bottom. */
let blocked = new Float64Array(64)
let blockedCount = 0
/** The first box that is a chip's: those before it are pins and the traveller's ring. */
let firstChip = 0
/** The screen the chips are placed on. */
let screenW = 0
let screenH = 0
/** Where a chip may go beside its pin, tried in turn: right, left, above and below. */
const TRIES = new Float64Array(8)

function block(left: number, top: number, right: number, bottom: number) {
  const k = blockedCount++ * 4
  blocked[k] = left
  blocked[k + 1] = top
  blocked[k + 2] = right
  blocked[k + 3] = bottom
}

/** Whether a chip at (x, y), w × h, is on the screen and covers nothing it mustn't. */
function free(x: number, y: number, w: number, h: number) {
  if (x < CHIPS.margin || y < CHIPS.margin || x + w > screenW - CHIPS.margin || y + h > screenH - CHIPS.margin) return false
  for (let k = 0; k < blockedCount; k++) {
    const pad = k >= firstChip ? CHIPS.apart : 0
    const o = k * 4
    if (x < blocked[o + 2]! + pad && blocked[o]! - pad < x + w && y < blocked[o + 3]! + pad && blocked[o + 1]! - pad < y + h) return false
  }
  return true
}

/**
 * Where each chip goes, home first. A chip sits beside its pin, to the right if it fits, else the
 * left, else above or below; never over a pin, the traveller's ring or another chip, and always on
 * the screen. With no room beside its pin it is pushed straight out from the globe's middle, past
 * the pin, as far as it must, and a leader joins it back to the pin. `out` is filled and returned.
 */
export function chipPlaces(at: ChipsAt, out: ChipPlace[] = []): ChipPlace[] {
  const { disc, cell, grain, pins, shown, sizes, traveller, only } = at
  const count = pins.length
  while (out.length < count) out.push({ x: 0, y: 0, w: 0, h: 0, on: false, leader: false, fromX: 0, fromY: 0, toX: 0, toY: 0 })
  out.length = count
  if (blocked.length < (count * 2 + 2) * 4) blocked = new Float64Array((count * 2 + 2) * 4)
  screenW = at.width
  screenH = at.height
  blockedCount = 0
  // What no chip may cover: every pin in sight, and the traveller's ring with room round it.
  const pinReach = cell / 2 + grain * 2 + CHIPS.pin
  for (let i = 0; i < count; i++) {
    const pin = pins[i]!
    if (pin.seen && (shown[i] ?? 0) > 0) block(pin.x - pinReach, pin.y - pinReach, pin.x + pinReach, pin.y + pinReach)
  }
  if (traveller) {
    const clear = grain * (2 + CHIPS.ring)
    block(traveller.x - clear, traveller.y - clear, traveller.x + traveller.size + clear, traveller.y + traveller.size + clear)
  }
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
    const lowY = CHIPS.margin
    const highY = screenH - CHIPS.margin - h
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
