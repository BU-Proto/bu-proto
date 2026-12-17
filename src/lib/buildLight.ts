// The building behind the landing's sum: Boston University's Center for Computing and Data Sciences,
// 665 Commonwealth Avenue, where build nights are held, grown out of one small lit shape as the sum
// adds up. Your idea is that shape: a few little slabs, shifted off each other, with their lights on.
// A place to start widens its foot into the ground floor and the long podium; people to build with
// and people who've done it are its upper levels, filling out and then splitting one after another
// off its own top, each sliding out to its real offset as it rises; a night to show it puts the
// lights on from the ground up; and the first version is all of it at dawn.
//
// It's one shape all the way. Every level is there from the first as a height, a width and an offset
// (`shapeOf`), and those only ever move on from where they were: a level not yet begun lies flush on
// the one under it, no height at all. Nothing is swapped for anything or comes from anywhere else.
//
// Its shape is the map's: the footprints and heights of OpenStreetMap's building parts (the same
// ones lib/bostonCampuses' CAMPUS_PARTS has), turned to the building's own axes. It's seen from
// where a photograph of it was taken (CAMERA), and clad as it is (see `Clad`).
//
// All of it follows from how far along it is and nothing from how long that took, so the page can
// tie it to the scroll: a little further is a little more of it, and back again is the same the
// other way.
//
// It is painted as light, not cells: a picture the field prints in its own (dither-field's
// FieldPicture), over the part of the screen the building stands in. Nothing is made new a frame.

import { BLUE_STEPS, blueShare } from '../dither-field/dither.ts'
import type { LightImage } from '../dither-field/printLayer.ts'
import { cool, warm } from '../dither-field/shapes.ts'

/** How far along the building is, each 0 to 1: how far the small shape it starts as has come on, then each step in the sum's order. */
export interface BuildForm {
  idea: number
  podium: number
  lower: number
  upper: number
  lights: number
  dawn: number
}
const STEPS = ['podium', 'lower', 'upper', 'lights', 'dawn'] as const

/** The steps there are. */
export const BUILD_STEPS = STEPS.length

/** How much slower than even a step goes as it starts and ends, and faster in its middle: gently, so there's a moment at each line, and never at a stand. */
const EASE = 0.25
const eased = (v: number) => v - (EASE * Math.sin(2 * Math.PI * v)) / (2 * Math.PI)

/** The building `along` the sum (a whole number has that many steps done, and between two the next is under way), the small shape it starts as come on as far as `idea`. */
export function buildAt(along: number, idea: number, into: BuildForm): BuildForm {
  into.idea = Math.max(0, Math.min(1, idea))
  STEPS.forEach((step, k) => (into[step] = eased(Math.max(0, Math.min(1, along - k)))))
  return into
}
export const builtNothing = (): BuildForm => ({ idea: 0, podium: 0, lower: 0, upper: 0, lights: 0, dawn: 0 })

/** All of it, in its dawn. */
export const BUILT: BuildForm = { idea: 1, podium: 1, lower: 1, upper: 1, lights: 1, dawn: 1 }

// ---- The building ----

/** A box of it, metres, in the building's own axes: `x` along the avenue to the east, `y` back from it to the north, `z` up. 0, 0 is six metres in from the podium's south-west corner. */
export type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

/** The ground floor, set back under the podium, and the podium: the long low wing along the avenue, with a glazed storey on its roof. */
export const GROUND: Box = { x0: 0, x1: 79, y0: 1, y1: 20, z0: 0, z1: 5 }
export const PODIUM: Box = { x0: -6, x1: 81, y0: 0, y1: 23, z0: 5, z1: 21 }
export const TERRACE: Box = { x0: 29, x1: 76, y0: 8, y1: 21, z0: 21, z1: 26 }
/** The tower's six boxes from the podium up, each shifted seven or eight metres from the one under it, one way or the other. */
export const TOWER: readonly Box[] = [
  { x0: -6, x1: 30, y0: 8, y1: 44, z0: 21, z1: 30 },
  { x0: 1, x1: 38, y0: 8, y1: 44, z0: 30, z1: 44 },
  { x0: 1, x1: 38, y0: 0, y1: 37, z0: 44, z1: 53 },
  { x0: -6, x1: 30, y0: 0, y1: 37, z0: 53, z1: 66 },
  { x0: -6, x1: 30, y0: 8, y1: 44, z0: 66, z1: 75 },
  { x0: 1, x1: 38, y0: 8, y1: 44, z0: 75, z1: 88 },
]
/** The machines' storey on its roof, and how tall it all is. */
export const ROOF: Box = { x0: 14, x1: 24, y0: 13, y1: 30, z0: 88, z1: 93 }
const TALL = 93
/** The tower's outermost walls, south and east: where a box reaches them it wears the louvres. */
const SOUTH = 0
const EAST = 38

// ---- Where it's seen from ----

/**
 * The camera: where it stands (metres, the building's axes), which way it's turned and how far it
 * looks up (radians), its focal length and its middle, in a picture 500 across. Solved from sixteen
 * corners of a dusk photograph from the avenue, south-east of it (Wikimedia Commons, freely
 * licensed), which the boxes meet to within a hundredth of its width.
 */
const CAMERA = { x: 98.98, y: -52.4, z: 1, yaw: 0.822, pitch: 0.311, focal: 498.3, across: 204.5, down: 345.2 } as const
const SEE = { c: Math.cos(CAMERA.yaw), s: Math.sin(CAMERA.yaw), pc: Math.cos(CAMERA.pitch), ps: Math.sin(CAMERA.pitch) } as const
/** The ground's horizon in that picture. */
const HORIZON = CAMERA.down + CAMERA.focal * Math.tan(CAMERA.pitch)

/** Where that picture's 0, 0 is on a screen and how large it is there, CSS px; a size for the light round it; and the ground's line. */
export interface BuildPlace {
  x: number
  y: number
  size: number
  unit: number
  horizon: number
}
export function buildPlace(width: number, height: number): BuildPlace {
  const tall = width < height
  // At the foot of a tall screen, under the sum, as large as there's room for.
  const size = tall ? Math.min(width / 462, Math.max(height * 0.3, height * 0.95 - 560) / 440) : Math.min(height * 0.00176, width * 0.00104)
  const x = tall ? width * 0.5 - size * 264 : width * 0.645 - size * 200
  const horizon = height * (tall ? 0.945 : 0.885)
  return { x, y: horizon - HORIZON * size, size, unit: size * 33, horizon }
}

/** A point of the site as the screen shows it, CSS px. */
export function seen(place: BuildPlace, x: number, y: number, z: number): [number, number] {
  project(x, y, z)
  return [place.x + (place.size * hom[0]!) / hom[2]!, place.y + (place.size * hom[1]!) / hom[2]!]
}
/** A point in the camera's picture, before it's divided by how deep it is. */
const hom = new Float64Array(3)
function project(x: number, y: number, z: number) {
  const ex = x - CAMERA.x
  const ey = y - CAMERA.y
  const ez = z - CAMERA.z
  const right = ex * SEE.c + ey * SEE.s
  const on = ey * SEE.c - ex * SEE.s
  const deep = on * SEE.pc + ez * SEE.ps
  hom[0] = CAMERA.across * deep + CAMERA.focal * right
  hom[1] = CAMERA.down * deep - CAMERA.focal * (ez * SEE.pc - on * SEE.ps)
  hom[2] = deep
}

// ---- How it grows ----

/** Every box of it as it stands now, kept and filled in again: the real ones' order, from the ground up. */
export interface BuildShape {
  ground: Box
  podium: Box
  terrace: Box
  tower: Box[]
  roof: Box
}
const none = (): Box => ({ x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 })
export const buildShape = (): BuildShape => ({ ground: none(), podium: none(), terrace: none(), tower: TOWER.map(none), roof: none() })

/**
 * The shape it starts as: the building's own foot and the first two levels of its tower, small. Widths
 * and offsets are the metres of each box; heights are at the start and once the idea has come on, when
 * the third slab, none of it there at first, has risen off the second and slid out over it.
 */
const SEED = {
  ground: { x0: 6, x1: 24, y0: 3, y1: 14, high: [1.8, 2.2] },
  podium: { x0: 4, x1: 26, y0: 2, y1: 15, high: [4, 4.6] },
  first: { x0: -1, x1: 18, y0: 4, y1: 17, high: [4.2, 5] },
  second: { x0: 4.5, x1: 24, y0: 4, y1: 17, high: [0, 5.8] },
} as const
/** How tall those two levels of the tower are once the podium is there, and how far out to their real widths. */
const CARRIED = { first: 5.5, second: 6.5, wide: 0.4 } as const
/** How much taller the tower gets in each of its two steps, metres: the lower boxes and the foot of the next, then the rest. */
const RISE = TOWER[5]!.z1 - PODIUM.z1 - CARRIED.first - CARRIED.second
const LOWER_RISE = 24

const mix = (a: number, b: number, t: number) => a + (b - a) * t
function spread(into: Box, from: Readonly<Omit<Box, 'z0' | 'z1'>>, to: Box, t: number) {
  into.x0 = mix(from.x0, to.x0, t)
  into.x1 = mix(from.x1, to.x1, t)
  into.y0 = mix(from.y0, to.y0, t)
  into.y1 = mix(from.y1, to.y1, t)
}
function lift(into: Box, from: number, high: number) {
  into.z0 = from
  into.z1 = from + high
}
const between = (a: number, b: number, v: number) => Math.max(0, Math.min(1, (v - a) / (b - a)))

/** How far the foot has widened: sooner than later, since its far end comes on toward the camera, and would seem to race there. */
const footOf = (form: BuildForm) => 1 - (1 - form.podium) ** 1.22
/** How high the lights have come, metres: slowly up the podium, the widest of it, and faster up the tower. */
const litTo = (lights: number) => lights ** 1.6 * (TALL + 9)

/** The shape of it in `form`: each box on the one under it, so whatever grows carries what's over it. */
export function shapeOf(form: BuildForm, into: BuildShape): BuildShape {
  const { idea } = form
  const foot = footOf(form)
  const { ground, podium, terrace, tower, roof } = into
  const seeded = (high: readonly [number, number]) => mix(high[0], high[1], idea)
  spread(ground, SEED.ground, GROUND, foot)
  lift(ground, 0, mix(seeded(SEED.ground.high), GROUND.z1, foot))
  spread(podium, SEED.podium, PODIUM, foot)
  lift(podium, ground.z1, mix(seeded(SEED.podium.high), PODIUM.z1 - PODIUM.z0, foot))
  // The glazed storey comes up out of the podium's roof as that gets long enough for it.
  terrace.x0 = TERRACE.x0
  terrace.x1 = Math.max(TERRACE.x0, podium.x1 - (PODIUM.x1 - TERRACE.x1))
  terrace.y0 = TERRACE.y0
  terrace.y1 = TERRACE.y1
  lift(terrace, podium.z1, (TERRACE.z1 - TERRACE.z0) * between(0.4, 1, foot))

  // The tower, a level at a time, so there's as much more of it for every bit of the way.
  let more = form.lower * LOWER_RISE + form.upper * (RISE - LOWER_RISE)
  const take = (most: number) => {
    const some = Math.max(0, Math.min(most, more))
    more -= most
    return some
  }
  // The first two are there already. They fill out to their real widths as the first of it.
  const wide = mix(CARRIED.wide * foot, 1, between(0, 0.45, form.lower))
  const [a, b] = tower as [Box, Box]
  spread(a, SEED.first, TOWER[0]!, wide)
  const high = TOWER.map((box) => box.z1 - box.z0)
  lift(a, podium.z1, mix(seeded(SEED.first.high), CARRIED.first, foot) + take(high[0]! - CARRIED.first))
  // The second starts square on the first, with no height, and slides out over it as it rises.
  spread(b, SEED.second, TOWER[1]!, wide)
  const out = smooth(0.1, 1, idea)
  const square = wide + (1 - out)
  if (square > 0 && out < 1) {
    b.x0 = mix(a.x0, b.x0, out)
    b.x1 = mix(a.x1, b.x1, out)
    b.y0 = mix(a.y0, b.y0, out)
    b.y1 = mix(a.y1, b.y1, out)
  }
  lift(b, a.z1, mix(seeded(SEED.second.high), CARRIED.second, foot) + take(high[1]! - CARRIED.second))
  for (let k = 2; k < TOWER.length; k++) {
    const under = tower[k - 1]!
    const up = take(high[k]!)
    // It's still sliding out as the next one starts up off it, so there's never a stand between them.
    const next = high[k + 1]
    const slid = smooth(0, 1, (up + (next ? between(0, next, more) * next * 0.55 : 0)) / (high[k]! + (next ? next * 0.55 : 0)) / (next ? 0.99 : 1))
    spread(tower[k]!, under, TOWER[k]!, slid)
    lift(tower[k]!, under.z1, up)
  }
  // The machines' storey comes up out of the last one's roof as that finishes.
  spread(roof, ROOF, ROOF, 0)
  lift(roof, tower[5]!.z1, (ROOF.z1 - ROOF.z0) * between(0.85, 1, (tower[5]!.z1 - tower[5]!.z0) / high[5]!))
  return into
}
/** How tall it stands, metres, without what's on its roof. */
export const heightOf = ({ tower }: BuildShape) => tower[5]!.z1

/**
 * How much closer the camera is while it's small, and the point across the screen it draws back from:
 * back it goes, the `first` of it as the idea comes on and the rest as the foot widens, and the shape, at the right beside the question, ends in its place.
 */
const CLOSE = { by: 0.5, wide: 0.18, tall: 0.1, tallBy: 0.8, first: 0.35 } as const
/** Where the camera's picture lies on the screen for a building in `form`. The ground's line stays where it is. */
export function viewOf(place: BuildPlace, form: BuildForm, width: number, height: number): BuildPlace {
  const tall = width < height
  const closer = 1 + (tall ? CLOSE.tallBy : CLOSE.by) * (1 - CLOSE.first * form.idea - (1 - CLOSE.first) * footOf(form))
  const from = width * (tall ? CLOSE.tall : CLOSE.wide)
  const size = place.size * closer
  return { ...place, size, x: from + (place.x - from) * closer, y: place.horizon - HORIZON * size }
}

// ---- The painting ----

const LEVELS = 512
const tabled = (ramp: (amount: number) => readonly number[]) => {
  const table = new Float32Array((LEVELS + 1) * 3)
  for (let i = 0; i <= LEVELS; i++) table.set(ramp(i / LEVELS), i * 3)
  return table
}
const WARM = tabled(warm)
const COOL = tabled(cool)
/** Where red and blue meet at blue's full step, green comes on with them, and they make white (shapes.ts's lit). */
const SHARE = Float32Array.from({ length: LEVELS + 1 }, (_, i) => blueShare(i / LEVELS, BLUE_STEPS))

/** A sample's side, CSS px, at the least, and the most samples a painting has: a big screen's are larger. */
const SAMPLE = 2.4
const MOST = 125_000

/** The building's picture, as the field takes it or a print layer prints it: made for a screen, painted into from then on. */
export function buildPicture(width: number, height: number): LightImage {
  const tall = width < height
  const x = tall ? 0 : Math.floor(width * 0.34)
  const y = tall ? Math.floor(height * 0.45) : 0
  const scale = Math.max(SAMPLE, Math.sqrt(((width - x) * (height - y)) / MOST))
  const w = Math.ceil((width - x) / scale)
  const h = Math.ceil((height - y) / scale)
  const data = new Float32Array(w * h * 4)
  for (let k = 3; k < data.length; k += 4) data[k] = 1
  return { width: w, height: h, data, x, y, scale }
}

/** The ink being laid: its light, worked out once for a run of samples. */
const ink = new Float32Array(3)
function mixInk(hot: number, cold: number) {
  const h = (hot <= 0 ? 0 : hot >= 1 ? LEVELS : (hot * LEVELS) | 0) * 3
  const c = (cold <= 0 ? 0 : cold >= 1 ? LEVELS : (cold * LEVELS) | 0) * 3
  const r = Math.max(WARM[h]!, COOL[c]!)
  const b = Math.max(WARM[h + 2]!, COOL[c + 2]!)
  ink[0] = r
  ink[1] = Math.max(WARM[h + 1]!, COOL[c + 1]!, Math.min(r, SHARE[(b * LEVELS) | 0]!))
  ink[2] = b
}

/**
 * What a wall is clad in. The real building keeps one rule on all its sides: a box that reaches the
 * tower's outermost wall wears the rust louvres there, leaning, over dark glass; one that's set back
 * from it is glass behind upright fins. The podium has the louvres, wider apart.
 */
type Clad = 'louvre' | 'fin' | 'glass' | 'plain'

/** The inks' light: warm and cool, facing the avenue and facing east, away from what light there is. */
const LOOK = {
  rust: [0.38, 0.28],
  fin: [0.61, 0.48],
  glass: [0.07, 0.04],
  deep: [0.32, 0.18],
  pane: [0.42, 0.36],
  under: 0.03,
  roof: 0.3,
  lit: 0.68,
  warm: 0.6,
  street: 0.6,
} as const

/** A wall's louvres or fins are this far apart, metres, or as far as this many CSS px allow, and take up this much of it. */
const APART = { metres: 2.3, px: 12, louvre: 0.6, fin: 0.52, podium: 1.25 } as const
/** How far a louvre leans along its wall for a metre up it. */
const LEAN = 0.36
/** A storey, metres, about. */
const STOREY = 4.5

/** The rooms behind a wall, floors by bays: how lit each is. Made once for the most there can be. */
const rooms = new Float32Array(8 * 64)
const inkA = new Float32Array(3)
const inkB = new Float32Array(3)
const inkC = new Float32Array(3)
const inkP = new Float32Array(3)
function inked(into: Float32Array, hot: number, cold: number, level: number) {
  mixInk(hot * level, cold * level)
  into[0] = ink[0]!
  into[1] = ink[1]!
  into[2] = ink[2]!
}

/** What a painting's walls share: the picture, where the camera's picture lies on it, and how much light there is. */
const scene = { into: null as LightImage | null, ox: 0, oy: 0, size: 1, level: 1, lights: 0, tall: false, idea: 0, foot: 0, base: 1 }

/** The corners of the face being laid, on the picture, and its lines: each side's distance from a sample, in samples. */
const cornerX = new Float64Array(4)
const cornerY = new Float64Array(4)
const sideA = new Float64Array(4)
const sideB = new Float64Array(4)
const sideC = new Float64Array(4)
const homs = new Float64Array(9)

/** The real boxes by number, as a wall's cladding has them: the ground floor -1, the terrace -2, the podium 0 and the tower's from 1. */
const REAL = new Map<number, Box>([[-2, TERRACE], [-1, GROUND], [0, PODIUM], ...TOWER.map((box, k): [number, Box] => [k + 1, box])])
/**
 * The rooms that are lit from the start, the idea's own: how far along each box and up it they reach,
 * metres, and how much further along as the foot widens. They stay lit as it grows round them, though
 * not at the end of the foot, which goes off down the avenue.
 */
const OWN = new Map<number, { from: number; to: number; on: number; up: number }>([
  [-1, { from: 4, to: 26, on: 20, up: 4 }],
  [0, { from: 8, to: 34, on: 12, up: 3 }],
  [1, { from: -2, to: 22, on: 0, up: 4 }],
  [2, { from: -2, to: 22, on: 0, up: 4 }],
])

/**
 * Lays one flat face: from a corner `x, y, z`, `long` metres along `ux, uy` and `high` along `vy, vz`
 * (up a wall, back under a box). Each sample finds where on the face it is, so what it's clad in
 * lies in perspective, and the edges are laid by how much of a sample they cover, so a box moves
 * smoothly and not a sample at a time. Its cladding is the real wall's, metre for metre, `start`
 * metres along it where the face begins, so a wall that widens or rises has more of it and nothing
 * on it stretches.
 */
function face(x: number, y: number, z: number, ux: number, uy: number, long: number, vy: number, vz: number, high: number, clad: Clad, east: boolean, seed: number, start = 0) {
  const { into, ox, oy, size, level, lights, tall, idea, foot: widened, base } = scene
  const { data, width, height } = into!
  if (long < 0.01 || high < 0.01) return
  // The face's own axes as the camera sees them: a 3 by 3 from (along, up, 1) to the picture, and back.
  project(x, y, z)
  const p0 = hom[0]! * size + ox * hom[2]!
  const p1 = hom[1]! * size + oy * hom[2]!
  const p2 = hom[2]!
  project(x + ux * long, y + uy * long, z)
  const u0 = hom[0]! * size + ox * hom[2]! - p0
  const u1 = hom[1]! * size + oy * hom[2]! - p1
  const u2 = hom[2]! - p2
  project(x, y + vy * high, z + vz * high)
  const v0 = hom[0]! * size + ox * hom[2]! - p0
  const v1 = hom[1]! * size + oy * hom[2]! - p1
  const v2 = hom[2]! - p2
  let left = Infinity
  let right = -Infinity
  let top = Infinity
  let foot = -Infinity
  for (let k = 0; k < 4; k++) {
    const a = k === 1 || k === 2 ? 1 : 0
    const b = k > 1 ? 1 : 0
    const w = p2 + a * u2 + b * v2
    if (w < 1) return
    const cx = (cornerX[k] = (p0 + a * u0 + b * v0) / w)
    const cy = (cornerY[k] = (p1 + a * u1 + b * v1) / w)
    left = Math.min(left, cx)
    right = Math.max(right, cx)
    top = Math.min(top, cy)
    foot = Math.max(foot, cy)
  }
  if (foot <= 0 || top >= height || right <= 0 || left >= width) return
  let turn = 0
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) & 3
    turn += cornerX[k]! * cornerY[n]! - cornerX[n]! * cornerY[k]!
  }
  if (Math.abs(turn) < 0.5) return
  const round = turn > 0 ? 1 : -1
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) & 3
    const ex = cornerX[n]! - cornerX[k]!
    const ey = cornerY[n]! - cornerY[k]!
    const l = round / (Math.hypot(ex, ey) || 1)
    sideA[k] = -ey * l
    sideB[k] = ex * l
    sideC[k] = (ey * cornerX[k]! - ex * cornerY[k]!) * l
  }
  homs[0] = v1 * p2 - p1 * v2
  homs[1] = p0 * v2 - v0 * p2
  homs[2] = v0 * p1 - p0 * v1
  homs[3] = p1 * u2 - u1 * p2
  homs[4] = u0 * p2 - p0 * u2
  homs[5] = p0 * u1 - u0 * p1
  homs[6] = u1 * v2 - v1 * u2
  homs[7] = v0 * u2 - u0 * v2
  homs[8] = u0 * v1 - v0 * u1

  // What it's clad in.
  const side = east ? 1 : 0
  const away = (p2 + u2 * 0.5 + v2 * 0.5) / (CAMERA.focal * size)
  const podium = seed === 0
  // The top box ends in clear glass, at its north-east corner.
  const clear = seed === TOWER.length && east ? 0.72 : 2
  const flat = clad === 'plain'
  const real = REAL.get(seed)
  const realLong = !real ? long : east ? real.y1 - real.y0 : real.x1 - real.x0
  const realHigh = real ? real.z1 - real.z0 : high
  // Its pitch is worked out for the real wall where it ends up, so nothing on it changes size on the way.
  if (real) project(east ? real.x1 : (real.x0 + real.x1) / 2, east ? (real.y0 + real.y1) / 2 : real.y0, (real.z0 + real.z1) / 2)
  const ends = hom[2]! / (CAMERA.focal * base)
  const wide = Math.max(APART.metres * (podium ? APART.podium : 1), (APART.px / into!.scale) * ends)
  const bays = clad === 'glass' ? Math.max(1, Math.round(realLong / 4)) : Math.max(3, Math.round(realLong / wide))
  const pitch = realLong / bays
  const floors = Math.max(1, Math.round(realHigh / STOREY))
  const storey = realHigh / floors
  const taken = clad === 'louvre' ? (podium ? 0.42 : APART.louvre) : clad === 'fin' ? APART.fin : 0.08
  // Leaning toward the corner the two walls share, as they do.
  const lean = clad === 'louvre' ? ((east ? 1 : -1) * LEAN) / pitch : 0
  const soft = Math.min(0.5, away / pitch) || 0.01
  const softUp = Math.min(0.3, away / storey)
  const many = Math.min(64, clad === 'louvre' && !podium ? Math.ceil(bays / 2) : bays)
  const own = OWN.get(seed)
  const end = seed > 0 ? 1 : 1 - smooth(0, 0.5, widened)
  if (flat) inked(inkA, 0, vz === 0 ? LOOK.under + 0.1 * lights : LOOK.roof, level)
  else {
    if (clad === 'louvre') inked(inkA, LOOK.rust[side]! - (podium ? 0.04 : 0) + 0.05 * lights, 0, level)
    else inked(inkA, 0, clad === 'fin' ? LOOK.fin[side]! : LOOK.glass[side]!, level)
    inked(inkB, 0, clad === 'glass' ? LOOK.pane[side]! : podium ? LOOK.deep[side]! : LOOK.glass[side]!, level)
    inked(inkC, (seed > 0 ? (clad === 'louvre' ? LOOK.lit : LOOK.warm) : LOOK.street) - (east ? 0.06 : 0), 0, level)
    const share = clad === 'louvre' ? 0.2 : clad === 'fin' ? 0.4 : 1
    const run = clad === 'glass' ? 1 : podium ? 3 : 4
    // Each clean of the other's ink, so none of it comes out as single bright cells: the louvres all red, and the light behind the glass with no blue in it.
    if (clad === 'louvre') inkA[1] = 0
    if (clad === 'fin') inkC[2] = 0
    if (clear < 1) inked(inkP, 0, LOOK.fin[0], level)
    for (let f = 0; f < floors; f++) {
      const on = smooth(0, 9, litTo(lights) - (z + f * storey))
      for (let b = 0; b < many; b++) {
        const here = ((b + 0.5) * realLong) / many
        // The podium's light gathers toward the middle of it.
        const near = Math.exp(-(((here - 52) / 24) ** 2)) * 0.5
        // A room is several bays wide, and lit or dark as a whole, so a floor shows as a few long lights.
        const room = Math.floor((b + (hash(seed, f, side) * run | 0)) / run)
        const within = !own || f * storey >= own.up ? 0 : east ? end : between(-1.5, 1.5, here - own.from) * between(-1.5, 1.5, own.to + own.on * widened - here)
        const lit = within * (0.74 + 0.2 * idea) * (0.8 + 0.2 * hash(b, f, seed))
        rooms[f * many + b] = Math.max(lit, hash(seed * 13 + side, f, room) < (podium && !east ? near : share) ? on * (0.72 + 0.28 * hash(room, f, seed + 5)) : 0)
      }
    }
  }

  const j1 = Math.min(height - 1, Math.ceil(foot) - 1)
  for (let j = Math.max(0, Math.floor(top)); j <= j1; j++) {
    const y_ = j + 0.5
    const dim = tall ? clearOf(j / height) : 1
    // Where the row enters and leaves the face.
    let from = 0
    let to = width - 1
    for (let k = 0; k < 4; k++) {
      const a = sideA[k]!
      const rest = sideB[k]! * y_ + sideC[k]! + 0.5
      if (Math.abs(a) < 1e-9) {
        if (rest <= 0) to = -1
      } else if (a > 0) from = Math.max(from, Math.floor(-rest / a - 0.5))
      else to = Math.min(to, Math.ceil(-rest / a - 0.5))
    }
    for (let i = from, o = (j * width + from) * 4; i <= to; i++, o += 4) {
      const x_ = i + 0.5
      let cover = 1
      for (let k = 0; k < 4; k++) {
        const d = sideA[k]! * x_ + sideB[k]! * y_ + sideC[k]! + 0.5
        if (d < cover) cover = d
      }
      if (cover <= 0) continue
      let r = inkA[0]!
      let g = inkA[1]!
      let b = inkA[2]!
      if (!flat) {
        const w = homs[6]! * x_ + homs[7]! * y_ + homs[8]!
        const u = Math.max(0, Math.min(0.9999, (homs[0]! * x_ + homs[1]! * y_ + homs[2]!) / w))
        const v = Math.max(0, Math.min(0.9999, (homs[3]! * x_ + homs[4]! * y_ + homs[5]!) / w))
        const metres = start + u * long
        const q = metres / pitch + v * high * lean + 8
        const t = q - Math.floor(q)
        // How much of the sample is louvre or fin: its band, softened by a sample at both edges.
        const inBand = Math.min(t, taken - t) / soft + 0.5
        const inNext = (t - 1) / soft + 0.5
        let bar = inBand > inNext ? inBand : inNext
        bar = bar <= 0 ? 0 : bar >= 1 ? 1 : bar
        const up = Math.min(floors - 0.0001, (v * high) / storey)
        const f = up | 0
        let lit = rooms[f * many + Math.min(many - 1, ((metres / realLong) * many) | 0)]!
        // Between the floors, the slab's edge.
        const line = (up - f - 0.12) / softUp
        if (line < 1) lit *= line <= 0 ? 0 : line
        if (metres > clear * realLong) {
          // Its panes, a little of the sky in them.
          const pane = (metres / realLong) * 22
          bar = pane - Math.floor(pane) < 0.14 || line < 1 ? 0.45 : 0.85
          r = inkP[0]! * bar
          g = inkP[1]! * bar
          b = inkP[2]! * bar
        } else {
          // The sky goes out of the glass as the light comes up in it: an even mix of the two would print as white specks.
          const dark = (1 - lit) * (1 - lit) * (1 - lit)
          r = inkB[0]! * dark + inkC[0]! * lit
          g = inkB[1]! * dark + inkC[1]! * lit
          b = inkB[2]! * dark + inkC[2]! * lit
          r += (inkA[0]! - r) * bar
          g += (inkA[1]! - g) * bar
          b += (inkA[2]! - b) * bar
        }
      }
      if (dim < 1) {
        r *= dim
        g *= dim
        b *= dim
      }
      if (cover > 0.999) {
        data[o] = r
        data[o + 1] = g
        data[o + 2] = b
      } else {
        data[o] = data[o]! + (r - data[o]!) * cover
        data[o + 1] = data[o + 1]! + (g - data[o + 1]!) * cover
        data[o + 2] = data[o + 2]! + (b - data[o + 2]!) * cover
      }
    }
  }
}

/** A box's faces that the camera sees: under it, then to the avenue and to the east. `x` and `y` are where its cladding starts from: its own corner, or the real one's for a box that widens round it. */
function stand({ x0, x1, y0, y1, z0, z1 }: Box, south: Clad, east: Clad, seed: number, x = x0, y = y0) {
  if (z1 - z0 < 0.02 || x1 - x0 < 0.02) return
  if (z0 > CAMERA.z) face(x0, y0, z0, 1, 0, x1 - x0, 1, 0, y1 - y0, 'plain', false, seed)
  face(x0, y0, z0, 1, 0, x1 - x0, 0, 1, z1 - z0, south, false, seed, x0 - x)
  face(x1, y0, z0, 0, 1, y1 - y0, 0, 1, z1 - z0, east, true, seed, y0 - y)
}
const shape = buildShape()

/**
 * Paints the building in `form` on a screen of `width` × `height`. `level` is how much light there
 * is, 0 for the night alone. A form has one picture, so at rest nothing needs painting again.
 */
export function paintBuild(into: LightImage, form: BuildForm, width: number, height: number, level: number): void {
  const { scale } = into
  const place = buildPlace(width, height)
  const view = viewOf(place, form, width, height)
  ground(into, form, place, view, width, height, level)
  if (level < 0.004) return
  scene.into = into
  scene.ox = (view.x - into.x) / scale
  scene.oy = (view.y - into.y) / scale
  scene.size = view.size / scale
  scene.base = place.size / scale
  scene.level = level
  scene.lights = form.lights
  scene.tall = width < height
  scene.idea = form.idea
  scene.foot = footOf(form)

  // The camera looks up from the street, so what's lower hides what's higher and is laid after it.
  shapeOf(form, shape)
  stand(shape.roof, 'plain', 'plain', 9)
  for (let k = TOWER.length - 1; k >= 0; k--) stand(shape.tower[k]!, TOWER[k]!.y0 === SOUTH ? 'louvre' : 'fin', TOWER[k]!.x1 === EAST ? 'louvre' : 'fin', k + 1)
  stand(shape.terrace, 'glass', 'glass', -2)
  stand(shape.podium, 'louvre', 'louvre', 0, PODIUM.x0, PODIUM.y0)
  stand(shape.ground, 'glass', 'glass', -1, GROUND.x0, GROUND.y0)
}

/** How light falls off with height or depth, read off once: `exp(-v)` for v from 0 to FAR. */
const FAR = 8
const FALL = Float32Array.from({ length: LEVELS + 1 }, (_, i) => Math.exp((-i / LEVELS) * FAR))
const fall = (v: number) => (v >= FAR ? 0 : FALL[(v * (LEVELS / FAR)) | 0]!)

/** How lit a tall screen's picture is, this far down it: the sum stands over the building there, so what comes down to it comes out of the night under the words. */
const clearOf = (down: number) => smooth(0.18, 0.36, down)

/** What each column and row of the picture shares, worked out once a painting: made for the largest picture yet. */
const shared = { columns: 0, rows: 0, side: new Float32Array(0), sky: new Float32Array(0), dawn: new Float32Array(0), roundX: new Float32Array(0), roundY: new Float32Array(0), poolX: new Float32Array(0), poolY: new Float32Array(0) }
function roomFor(columns: number, rows: number) {
  if (shared.columns < columns) {
    shared.columns = columns
    for (const key of ['side', 'sky', 'dawn', 'roundX', 'poolX'] as const) shared[key] = new Float32Array(columns)
  }
  if (shared.rows < rows) {
    shared.rows = rows
    shared.roundY = new Float32Array(rows)
    shared.poolY = new Float32Array(rows)
  }
  return shared
}

/** The last of a glow gives out sooner than it would, from FAINT down to GONE, so it ends in the night and doesn't go on as single cells far out into it. */
const FAINT = 0.5
const GONE = 0.12
const thin = (hot: number) => (hot >= FAINT ? hot : hot <= GONE ? 0 : hot * smooth(GONE, FAINT, hot))
/**
 * The most blue there is where a glow is about to lie. Any more and it carries white where red meets
 * it (SHARE), and the glow's first red cells would come on as white specks; so the blue gives way
 * down to this before the glow has laid a cell.
 */
const UNDER_GLOW = 0.34
const giveWay = (cold: number, glow: number) => (cold <= UNDER_GLOW || glow <= 0.02 ? cold : UNDER_GLOW + (cold - UNDER_GLOW) * Math.max(0, 1 - (glow - 0.02) / (GONE - 0.02)))

/** The night, the ground with what lies lit on it, and the dawn: everything behind the building. */
function ground(into: LightImage, form: BuildForm, place: BuildPlace, view: BuildPlace, width: number, height: number, level: number) {
  const { data, scale } = into
  const { idea, podium, lights, dawn } = form
  const tall = width < height
  const unit = place.unit / scale
  const line = (place.horizon - into.y) / scale
  const middle = (seen(place, 50, 0, 0)[0] - into.x) / scale
  const wide = width / scale
  const foot = (seen(place, 62, 1, 0)[1] - into.y) / scale
  // Where the idea's own rooms stand, and the light they lay on the ground.
  const spot = seen(view, 15, 3, 0)
  const spotX = (spot[0] - into.x) / scale
  const spotY = (spot[1] - into.y) / scale
  const reach = unit * (view.size / place.size)
  const { side, sky, dawn: rising, roundX, roundY, poolX, poolY } = roomFor(into.width, into.height)
  for (let i = 0; i < into.width; i++) {
    const px = i + 0.5 - middle
    side[i] = level * (tall ? 1 : smooth(0.36, 0.62, (into.x + i * scale) / width))
    sky[i] = lights * 0.12 * Math.exp(-(px * px) / (unit * unit * 40))
    // The dawn is in the east, down the avenue: behind the podium's far end, on the right.
    const east = (i + 0.5 - into.width * (tall ? 1.02 : 0.9)) / wide
    rising[i] = dawn ** 0.75 * Math.exp(-(east * east) / (tall ? 0.2 : 0.3))
    const gx = (i + 0.5 - spotX) / reach
    poolX[i] = (0.46 + 0.14 * idea) * Math.exp(-(gx * gx) / 4)
    roundX[i] = Math.exp(-(px * px) / (unit * unit * 26))
  }
  const flat = unit * 0.23
  for (let j = 0; j < into.height; j++) {
    const gy = (j + 0.5 - foot) / flat
    const py = (j + 0.5 - spotY) / (reach * 0.2)
    poolY[j] = Math.exp(-(py * py) / 3.2)
    roundY[j] = Math.exp(-(gy * gy) / 26)
  }
  for (let j = 0, o = 0; j < into.height; j++) {
    const h = (line - j - 0.5) / unit
    const clear = tall ? clearOf(j / into.height) : 1
    for (let i = 0; i < into.width; i++, o += 4) {
      let hot = 0
      let cold = 0
      if (h >= 0) {
        // The sky: a little dusk along the ground, the lights' glow over the building, and the dawn.
        cold = 0.17 + 0.17 * fall(h / 5) + 0.07 * rising[i]! + sky[i]! * fall(h / 7)
        const up = rising[i]!
        if (up > 0.002) {
          const glow = up * 1.06 * fall(h * h * 0.018 + h * 0.04) * side[i]!
          hot = thin(glow)
          // The red gives out into the blue over it, and the two never lie on one spot and make white.
          const blue = up * 0.6 * (h > 1 ? fall((h - 1) / 9) : 1)
          if (blue > cold) cold = blue
          cold = giveWay(cold, glow)
          if (hot > 0.04) cold *= Math.max(0, 1 - (hot - 0.04) * 3)
        }
      } else {
        // The ground: its line, and the light lying on it.
        cold = 0.2 * fall(-h / 1.6) + 0.42 * fall(h * h * 260)
        const round = roundX[i]! * roundY[j]!
        cold += 0.34 * podium * round + 0.2 * rising[i]! * fall(-h / 2.4)
        const glow = Math.max(0.5 * lights * round, poolX[i]! * poolY[j]!)
        hot = thin(glow)
        cold = giveWay(cold, glow)
        if (hot > 0.04) cold *= Math.max(0, 1 - (hot - 0.04) * 3)
      }
      const shown = side[i]! * clear
      hot *= shown
      cold *= shown
      const warmAt = (hot >= 1 ? LEVELS : (hot * LEVELS) | 0) * 3
      const coolAt = (cold >= 1 ? LEVELS : (cold * LEVELS) | 0) * 3
      const red = WARM[warmAt]! > COOL[coolAt]! ? WARM[warmAt]! : COOL[coolAt]!
      const blue = WARM[warmAt + 2]! > COOL[coolAt + 2]! ? WARM[warmAt + 2]! : COOL[coolAt + 2]!
      let green = WARM[warmAt + 1]! > COOL[coolAt + 1]! ? WARM[warmAt + 1]! : COOL[coolAt + 1]!
      const white = red > 0 ? Math.min(red, SHARE[(blue * LEVELS) | 0]!) : 0
      if (white > green) green = white
      data[o] = red
      data[o + 1] = green
      data[o + 2] = blue
    }
  }
}

function smooth(from: number, to: number, v: number) {
  const t = v <= from ? 0 : v >= to ? 1 : (v - from) / (to - from)
  return t * t * (3 - 2 * t)
}
function hash(a: number, b: number, c: number) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 982451653)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
