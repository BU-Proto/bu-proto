// A semester as one horizon of light (components/Semester): fourteen weeks laid left to right on
// the hero's own swell, in its inks and its grain. Every week's build night is a low wave, a
// fireside puts a little fire in the air over it, a hackathon trip lifts a crest, and demo night
// breaks into a sunrise. Where the traveller is, the light is up; behind them it stays on, lower;
// ahead the weeks are only a line of blue, waiting.
//
// Everything here is pure numbers. The picture is painted small, as light (red, green and blue,
// each 0 to 1, as the dither reads them), and lib/semesterGl.ts prints it.

import { DETAIL, detailAt, detailTile } from '../dither-field/detail.ts'
import { BLUE_STEPS, blueShare, cellInk, inkIndex, INKS, latticeOf } from '../dither-field/dither.ts'
import { cool, warm, type Light } from '../dither-field/shapes.ts'

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const gauss = (t: number) => Math.exp(-t * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** The weeks the picture is drawn from. */
export interface SemesterWeeks {
  weeks: number
  trips: readonly number[]
  firesides: readonly number[]
  demo: number
}

// The way through it: how far down the hold the page is, to the week the traveller is at.

/**
 * Where the traveller is at each point of the hold (0 to 1): it lingers where a beat is named and
 * glides between them, and the three trips go by under the one name. Week 0 is before the first.
 */
const WAY: readonly (readonly [hold: number, week: number])[] = [
  [0, 0],
  [0.09, 0.12],
  [0.18, 1],
  [0.3, 1.2],
  [0.38, 2],
  [0.49, 2.2],
  [0.58, 4],
  [0.63, 4.1],
  [0.69, 8],
  [0.73, 8.1],
  [0.79, 12],
  [0.83, 12.1],
  [0.92, 14],
  [1, 14.05],
]

/** Reads a run of points smoothly, each stretch easing out of one point and into the next. */
function follow(points: readonly (readonly [number, number])[], at: number, from: 0 | 1, to: 0 | 1) {
  let i = 0
  while (i < points.length - 2 && at >= points[i + 1]![from]) i++
  const a = points[i]!
  const b = points[i + 1]!
  return mix(a[to], b[to], clamp01((at - a[from]) / (b[from] - a[from])))
}

export const weekAt = (hold: number) => follow(WAY, hold, 0, 1)
/** The other way: where in the hold a week is. */
export const holdAt = (week: number) => follow(WAY, week, 1, 0)

/** Which of the beats is named at a week: none yet, build night, fireside, the trips, demo night. */
export const NAMED = [0.55, 1.5, 2.9, 13] as const
export const namedAt = (week: number) => NAMED.filter((from) => week >= from).length

/** How the traveller goes: a spring with no bounce, how quick, and the most weeks it crosses in a second. */
export const TRAVEL = { pull: 2.4, fastest: 5 } as const

export interface Traveller {
  week: number
  speed: number
}

/** Moves the traveller toward a week for `dt` seconds. */
export function travel(traveller: Traveller, to: number, dt: number) {
  const { pull, fastest } = TRAVEL
  // Small steps, so a slow frame can't throw it past where it's going.
  for (let left = Math.min(dt, 0.25); left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120)
    traveller.speed += (pull * pull * (to - traveller.week) - 2 * pull * traveller.speed) * step
    traveller.speed = Math.max(-fastest, Math.min(fastest, traveller.speed))
    traveller.week += traveller.speed * step
  }
}

// What of it the screen shows.

/** The weeks at the screen's left edge and across it. */
export interface View {
  from: number
  across: number
}

/**
 * A wide screen shows the whole semester, with room round it; a narrow one shows a stretch of it,
 * and goes along with the traveller. A still picture is always the whole of it.
 */
export const VIEW = { first: -0.35, last: 16.3, weekPx: 62, least: 6, demoAt: 0.64 } as const

export function viewAt(week: number, width: number, still = false): View {
  const whole = VIEW.last - VIEW.first
  const across = Math.max(VIEW.least, Math.min(whole, width / VIEW.weekPx))
  if (still || across >= whole) return { from: VIEW.first, across: whole }
  const end = Math.min(VIEW.last - across, 14 - across * VIEW.demoAt)
  // Along the way the traveller stands a little left of the middle; the two ends ease in and out.
  const along = smooth(0.2, 13.6, week)
  const free = week - across * 0.46
  const from = mix(VIEW.first, end, along)
  const held = smooth(1, 4, week) * (1 - smooth(10.5, 13.5, week))
  return { from: mix(from, Math.max(VIEW.first, Math.min(end, free)), held), across }
}

// The shape.

/** Heights are in shares of the screen's, widths in weeks. */
export const SHAPE = {
  /** The water line, at the first week and the last: it rises a little to the right, as the hero's does. */
  line: [0.785, 0.71] as const,
  /** A build night's wave; a trip's crest, its long back and its steeper front; and demo night's and its width. */
  night: 0.018,
  trip: [0.118, 1.75, 1.2] as const,
  demo: [0.1, 2.6] as const,
  /** How much of a crest stands before the light gets there. */
  waiting: 0.5,
} as const

const tripsAt = (semester: SemesterWeeks, week: number) => {
  let most = 0
  for (const trip of semester.trips) most += gauss((week - trip) / SHAPE.trip[week < trip ? 1 : 2])
  return Math.min(1, most)
}

/** How far up the light is at a week, 0 to 1, with the traveller at another. */
export function lightAt(week: number, traveller: number) {
  const near = gauss((week - traveller) / 1.8)
  const behind = 0.5 * smooth(0.5, -1.8, week - traveller)
  return Math.max(near, behind) + 0.25 * near * behind
}

/** How far the sun is up, 0 to 1. */
export const sunAt = (semester: SemesterWeeks, traveller: number) => smooth(semester.demo - 1.7, semester.demo - 0.05, traveller)

/** The water line at a week. */
const lineAt = (semester: SemesterWeeks, week: number) => mix(SHAPE.line[0], SHAPE.line[1], smooth(-2, semester.weeks + 3, week))

/** The horizon at a week, down the screen, with the traveller at another. */
export function horizonAt(semester: SemesterWeeks, week: number, traveller: number) {
  return swellAt(semester, week, traveller) - waveAt(semester, week, traveller)
}

/** The same without the weekly waves: the trips' crests and demo night's, on the water line. */
function swellAt(semester: SemesterWeeks, week: number, traveller: number) {
  const risen = mix(SHAPE.waiting, 1, Math.min(1, lightAt(week, traveller)))
  const demo = gauss((week - semester.demo) / SHAPE.demo[1]) * mix(0.42, 1, sunAt(semester, traveller))
  return lineAt(semester, week) - SHAPE.trip[0] * tripsAt(semester, week) * risen - SHAPE.demo[0] * demo
}

/** How high the build night's wave stands at a week. */
function waveAt(semester: SemesterWeeks, week: number, traveller: number) {
  const inside = smooth(-0.2, 0.8, week) * smooth(semester.weeks + 0.9, semester.weeks - 0.4, week)
  const light = Math.min(1, lightAt(week, traveller))
  return SHAPE.night * (0.5 + 0.5 * Math.cos(week * 2 * Math.PI + 0.45 * Math.sin(week * 2 * Math.PI))) * inside * (0.6 + 0.9 * light) * (1 - 0.8 * tripsAt(semester, week))
}

// The light.

/** A picture of light: red, green, blue and a fourth left whole for each point, 0 to 255, row by row. */
export interface SemesterLight {
  width: number
  height: number
  data: Uint8ClampedArray<ArrayBuffer>
}

/** How finely it is painted: a point to this many CSS px, and the most points there are. */
export const PAINT = { px: 6.5, most: 30000 } as const

export function lightFor(width: number, height: number): SemesterLight {
  const px = Math.max(PAINT.px, Math.sqrt((width * height) / PAINT.most))
  const across = Math.max(8, Math.round(width / px))
  const down = Math.max(8, Math.round(height / px))
  return { width: across, height: down, data: new Uint8ClampedArray(across * down * 4) }
}

export interface SemesterState {
  semester: SemesterWeeks
  /** The week the traveller is at. */
  week: number
  view: View
  /** The screen's width over its height. */
  shape: number
  /** Seconds its weather has been blowing. */
  seconds: number
}

/** Cloud from the field's own tile, about -1 to 1. */
const cloudAt = (tile: Uint8Array, x: number, y: number) => (detailAt(tile, x * DETAIL.size, y * DETAIL.size) - 0.5) * 2.6

/** Paints the semester into `into`. */
export function paintSemester(into: SemesterLight, { semester, week: traveller, view, shape, seconds }: SemesterState) {
  const { width, height, data } = into
  const tile = detailTile()
  const sun = sunAt(semester, traveller)
  const blow = seconds * 0.006
  // A week's width, in screen heights, so what's round stays round.
  const wide = shape / view.across
  // On a screen taller than it is wide the fires and the sun are smaller and the whole of it is let
  // down a little, so the sky stays clear for the words.
  const grown = Math.max(0.58, Math.min(1, shape / 1.15))
  const drop = 0.12 * (1 - grown)
  const sunY = horizonAt(semester, semester.demo, traveller) + 0.02 + 0.2 * (1 - sun)
  for (let i = 0; i < width; i++) {
    const week = view.from + ((i + 0.5) / width) * view.across
    const x = week * wide
    const away = (week - semester.demo) * wide
    const dawn = sun * gauss((week - semester.demo) / 5)
    const up = Math.min(1, lightAt(week, traveller) + 0.6 * dawn)
    const swell = swellAt(semester, week, traveller)
    const crest = swell - waveAt(semester, week, traveller)
    let trip = 0
    for (const at of semester.trips) trip = Math.max(trip, gauss((week - at) / 1.9))
    let fire = 0
    for (const at of semester.firesides) fire = Math.max(fire, gauss((week - at) / 0.75))
    // How big the week is, and so how far its light goes to the warm side: an ordinary one hardly.
    const size = Math.min(1, 0.36 + 0.14 * fire + 0.5 * trip + 0.7 * dawn)
    const heat = up * size
    // The air spreads further along the horizon than the light on the water does.
    const air = Math.max(0.85 * gauss((week - traveller) / 3), 0.5 * smooth(0.4, -1.6, week - traveller), dawn) * size
    const reach = (0.024 + 0.04 * air + 0.05 * dawn) * grown
    const lift = lineAt(semester, week) - swell
    const wave = swell - crest
    const red = 0.66 * smooth(0.1, 0.75, air)
    const white = smooth(0.14, 0.7, heat)
    const core = 0.012 + 0.026 * heat + 0.02 * dawn
    for (let j = 0; j < height; j++) {
      const y = (j + 0.5) / height - drop
      // Cloud lies along the horizon and blows along it.
      const under = y - crest
      const broad = cloudAt(tile, x * 0.15 - blow, under * 0.72 + 0.2)
      const fine = cloudAt(tile, x * 0.42 - blow * 1.8, under * 2.1 + 0.6)
      const weather = 0.75 * broad + 0.55 * fine
      const deep = under + (0.02 * broad + 0.006 * fine) * (0.5 + up)

      // The air: red thinning up into the sky, gold and then white where it meets the water. It
      // ends, a little short of nothing, so it never strews lone cells over the sky.
      const haze = Math.max(0, red * Math.exp(Math.min(0, deep) / reach) * (1 + 0.45 * weather) - 0.03)
      const rise = smooth(-0.35 * core, core, deep)
      let hot = mix(haze, white * (0.42 + 0.62 * heat) * (1 + 0.28 * weather), rise) * smooth(core * 3.6, core * 0.5, deep - wave)

      // The sun on demo night, coming up out of the water, its glow in the air and its path on the sea.
      if (sun > 0) {
        const from = Math.hypot(away, y - sunY)
        const glow = 1.08 * Math.exp(-Math.max(0, from - 0.09 * grown) / (0.17 * grown * grown)) * (1 + 0.14 * weather) - 0.08
        const path = 1.1 * gauss(away / (0.2 + 0.5 * Math.max(0, deep))) * Math.exp(-Math.max(0, deep) / 0.075) - 0.06
        hot = Math.max(hot, sun * (deep < 0 ? glow : Math.min(glow, path)))
      }

      // The water: cyan under the light, royal, then night, in currents that lie along the horizon.
      let cold = 0
      if (deep > -0.02) {
        const start = smooth(-0.02, 0.012, deep)
        const day = mix(0.5, 0.97, up * (0.7 + 0.3 * size))
        const fall = Math.exp(-Math.max(0, deep - core) / (0.05 + 0.07 * up))
        const sea = mix(0.3, 0.6, up)
        // The deeper a current, the flatter it lies.
        const currents = up * (0.2 * gauss((under - wave - 0.085 - 0.45 * lift + 0.03 * broad) / 0.028) + 0.2 * gauss((under - wave - 0.15 - 0.8 * lift - 0.03 * fine) / 0.03))
        const patch = smooth(0, 1, -broad) * (1 - fall)
        cold = start * ((sea + (day - sea) * fall + currents + (0.07 + 0.16 * up) * weather) * (1 - 0.5 * patch))
        cold = Math.min(cold, 0.97) * (1 - smooth(0.8, 1, y + drop))
      }

      const a: Light = warm(hot)
      const b: Light = cool(cold)
      // As shapes.ts's lit: red and blue on one spot are white, never magenta.
      const reds = Math.max(a[0], b[0])
      const blues = Math.max(a[2], b[2])
      const o = (j * width + i) * 4
      data[o] = reds * 255
      data[o + 1] = Math.max(a[1], b[1], Math.min(reds, blueShare(blues, BLUE_STEPS))) * 255
      data[o + 2] = blues * 255
      data[o + 3] = 255
    }
  }
}

/** Prints a picture of light cell by cell, for where there's no GPU: slow, so once, for a still. */
export function stillSemester(light: SemesterLight, width: number, height: number, grainPx: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(width * height * 4)
  const lattice = latticeOf(grainPx)
  const at = (u: number, v: number, c: number) => {
    const x = clamp01(u) * (light.width - 1)
    const y = clamp01(v) * (light.height - 1)
    const i = Math.min(light.width - 2, Math.floor(x))
    const j = Math.min(light.height - 2, Math.floor(y))
    const o = (j * light.width + i) * 4 + c
    const down = light.width * 4
    return mix(mix(light.data[o]!, light.data[o + 4]!, x - i), mix(light.data[o + down]!, light.data[o + down + 4]!, x - i), y - j) / 255
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [col, row] = lattice.cellAt(x + 0.5, y + 0.5)
      const [mx, my] = lattice.middle(col, row)
      const u = mx / width
      const v = my / height
      const state = cellInk(at(u, v, 0), at(u, v, 1), at(u, v, 2), 0, col, row)
      // No stars, as on the GPU (semesterGl.ts).
      const ink = INKS[state === inkIndex('pale') ? inkIndex('void') : state]!
      const o = (y * width + x) * 4
      out[o] = ink[0]
      out[o + 1] = ink[1]
      out[o + 2] = ink[2]
      out[o + 3] = 255
    }
  }
  return out
}
