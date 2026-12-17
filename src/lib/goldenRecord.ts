// The engravings on the journey's record (lib/journeyScene), drawn after the cover of the Voyager
// Golden Record: the drawings NASA engraved on its aluminium cover in 1977 to tell whoever finds it
// how to play the record, how to make pictures of its signals, and where and when it came from. The
// drawings are a US government work; these are drawn afresh from NASA's description of them, in the
// cover's four quarters, on a disc of radius 1 (u to the right, v down, its middle at 0, 0).
//
// Upper left, how to play it: the record seen from above, with the stylus set on its outer groove
// and, round its top, the time of one turn (3.6 s) in binary, counted in the hydrogen clock's ticks
// (0.70 billionths of a second); under it, the record seen edge on, the stylus over it, and the time
// it plays for. Upper right, how to make pictures of it: the signal of three picture lines, each
// numbered in binary under it, then the lines laid down side by side into a picture (512 of them,
// in binary down the left), then the first picture, a circle in its frame. Lower right, the clock:
// a hydrogen atom in its two lowest states, joined, and the one tick between them. Lower left, where
// it came from: the Sun, with the lines out to fourteen pulsars, each with its period in binary
// along it, and one long line out to the middle of the galaxy. Binary is written as the cover writes
// it, a 1 as a stroke across and a 0 as a dash along.
//
// Every drawing is a list of strokes, laid down in order, and the strokes are cut into points a
// little apart: what the scene sets single cells on. Each point knows its drawing, and how far
// through the drawing it comes (0–1), so a drawing can be etched in from its first stroke to its
// last. The middle of the disc is left clear, for the Proto mark (MARK_BOX).

/** The drawings, as the scene etches them in: the three others' and then each line of the pulsar map. */
export const DRAWING = {
  record: 0,
  pictures: 1,
  hydrogen: 2,
  /** The pulsar map's lines: the long line to the galaxy's middle first, then the fourteen pulsars. */
  firstPulsar: 3,
} as const
export const PULSAR_LINES = 15
export const DRAWINGS = DRAWING.firstPulsar + PULSAR_LINES

/** The square in the middle of the disc kept clear of the drawings: the mark is set in it. Half its side. */
export const MARK_BOX = 0.31
/** Half the Proto mark's longer side, in the disc's radii. */
export const MARK_SPAN = 0.29
/**
 * The drawings are laid out below on a disc a little smaller than the record, and set out on it
 * this much bigger, so they reach out toward its rim as they do on the cover.
 */
const REACH = 1.1

/**
 * The time of one turn of the record, and the time one side plays for, in the hydrogen clock's
 * ticks of 0.70 billionths of a second, as the cover gives them.
 */
const TICK_S = 0.7e-9
const TURN_BITS = Math.round(3.6 / TICK_S).toString(2)
const SIDE_BITS = Math.round(3600 / TICK_S).toString(2).slice(0, 14)

/** A stroke: its drawing, and its points as (u, v) pairs, joined in order. */
interface Stroke {
  drawing: number
  points: number[]
}

/** Strokes, in the order they are cut. */
const strokes: Stroke[] = []
const line = (drawing: number, ...points: number[]) => strokes.push({ drawing, points: points.map((value) => value * REACH) })
const box = (drawing: number, u0: number, v0: number, u1: number, v1: number) => line(drawing, u0, v0, u1, v0, u1, v1, u0, v1, u0, v0)

/** A circle or an arc about (u, v), from angle `from` to `to` (radians, clockwise on the screen). */
function arc(drawing: number, u: number, v: number, r: number, from = -Math.PI / 2, to = from + Math.PI * 2) {
  const count = Math.max(12, Math.ceil((Math.abs(to - from) * r) / 0.01))
  const points: number[] = []
  for (let k = 0; k <= count; k++) {
    const a = from + ((to - from) * k) / count
    points.push(u + Math.cos(a) * r, v + Math.sin(a) * r)
  }
  line(drawing, ...points)
}

/**
 * A binary number written along a line from (u, v) toward (du, dv) (a unit direction), a digit
 * every `pitch`: a 1 as a stroke `size` long across the line, a 0 as a dash along it.
 */
function bits(drawing: number, u: number, v: number, du: number, dv: number, digits: string, pitch: number, size: number) {
  for (let k = 0; k < digits.length; k++) {
    const x = u + du * pitch * k
    const y = v + dv * pitch * k
    if (digits[k] === '1') line(drawing, x - dv * size * 0.5, y + du * size * 0.5, x + dv * size * 0.5, y - du * size * 0.5)
    else line(drawing, x - du * size * 0.35, y - dv * size * 0.35, x + du * size * 0.35, y + dv * size * 0.35)
  }
}

/** The same, round an arc about (u, v) of radius `r` from angle `from`, each digit across the arc being a stroke out from its middle. */
function bitsRound(drawing: number, u: number, v: number, r: number, from: number, digits: string, pitch: number, size: number) {
  for (let k = 0; k < digits.length; k++) {
    const a = from + (pitch / r) * k
    const x = u + Math.cos(a) * r
    const y = v + Math.sin(a) * r
    bits(drawing, x, y, -Math.sin(a), Math.cos(a), digits[k]!, 0, size)
  }
}

// Upper left: the record from above, the stylus on its outer groove, the time of a turn round it.
{
  const [u, v] = [-0.44, -0.43]
  const d = DRAWING.record
  arc(d, u, v, 0.19)
  arc(d, u, v, 0.075)
  arc(d, u, v, 0.014)
  // The stylus arm comes in from the right and rests on the outer groove, its head across it.
  const groove = 0.17
  const at = Math.PI * 0.22
  const [hu, hv] = [u + Math.cos(at) * groove, v + Math.sin(at) * groove]
  line(d, hu + 0.13, hv - 0.045, hu, hv)
  line(d, hu - 0.012, hv - 0.022, hu + 0.018, hv + 0.02)
  bitsRound(d, u, v, 0.235, -Math.PI * 0.92, TURN_BITS, 0.0215, 0.024)
  // Seen edge on: the record a thin slab, the stylus over it, and how long a side plays, with arrows.
  box(d, -0.68, -0.155, -0.34, -0.137)
  line(d, -0.4, -0.155, -0.4, -0.19, -0.31, -0.215)
  line(d, -0.68, -0.1, -0.36, -0.1)
  line(d, -0.665, -0.112, -0.68, -0.1, -0.665, -0.088)
  line(d, -0.375, -0.112, -0.36, -0.1, -0.375, -0.088)
  bits(d, -0.66, -0.072, 1, 0, SIDE_BITS, 0.021, 0.022)
}

// Upper right: three picture lines' signal, numbered; the lines laid down into a picture; the first picture.
{
  const d = DRAWING.pictures
  const base = -0.52
  const points: number[] = [0.08, base]
  for (let k = 0; k < 3; k++) {
    // Each line starts with a sharp mark, up and down, then its picture rises in a ragged ramp.
    const u = 0.1 + k * 0.17
    points.push(u, base, u + 0.012, base - 0.1, u + 0.024, base + 0.025, u + 0.036, base)
    for (let s = 1; s <= 6; s++) points.push(u + 0.036 + s * 0.02, base - 0.012 * s + (s % 2 ? 0.012 : -0.006))
    points.push(u + 0.16, base)
  }
  line(d, ...points)
  for (let k = 0; k < 3; k++) bits(d, 0.17 + k * 0.17, -0.47, 1, 0, (k + 1).toString(2), 0.02, 0.024)
  box(d, 0.3, -0.42, 0.66, -0.25)
  // Down each line of the picture, and back up across to the top of the next, as it is laid down.
  const raster: number[] = []
  for (let k = 0; k < 8; k++) {
    const u = 0.32 + k * 0.042
    raster.push(u, -0.4, u + 0.012, -0.27)
  }
  line(d, ...raster)
  bits(d, 0.26, -0.45, 0, 1, (512).toString(2), 0.015, 0.02)
  box(d, 0.36, -0.2, 0.6, 0.02)
  arc(d, 0.48, -0.09, 0.07)
}

// Lower right: hydrogen in its two lowest states, joined, the tick between them under the join.
{
  const d = DRAWING.hydrogen
  for (const [u, spin] of [
    [0.3, -1],
    [0.6, 1],
  ] as const) {
    arc(d, u, 0.45, 0.065)
    arc(d, u, 0.45, 0.012)
    line(d, u, 0.45 + spin * 0.025, u, 0.45 + spin * 0.055)
  }
  line(d, 0.37, 0.45, 0.53, 0.45)
  line(d, 0.45, 0.475, 0.45, 0.515)
}

/**
 * The pulsar map, from the Sun: the long line to the galaxy's middle, then the fourteen pulsars,
 * each its direction (degrees, clockwise from the right, on the screen), its length, and its
 * period in binary. Drawn after the cover's map, not measured off it.
 */
const SUN: readonly [number, number] = [-0.42, 0.43]
const PULSARS: readonly (readonly [angle: number, length: number, period: string])[] = [
  [-172, 0.24, '1000110101'],
  [-150, 0.3, '1100010011'],
  [-127, 0.19, '10110001'],
  [-104, 0.27, '1001110110'],
  [-86, 0.15, '1101001'],
  [-62, 0.26, '111000101'],
  [-37, 0.2, '10010111'],
  [-15, 0.27, '1011100011'],
  [21, 0.17, '1100101'],
  [47, 0.22, '10011101'],
  [77, 0.19, '1110001'],
  [116, 0.15, '1010011'],
  [148, 0.24, '11000110'],
  [170, 0.18, '1001101'],
]
{
  const [u, v] = SUN
  line(DRAWING.firstPulsar, u, v, u + 0.58, v)
  PULSARS.forEach(([angle, length, period], k) => {
    const a = (angle * Math.PI) / 180
    const du = Math.cos(a)
    const dv = Math.sin(a)
    // A plain line out from the Sun, then its period written on along it to the end.
    const plain = length - (period.length - 1) * 0.018 - 0.012
    line(DRAWING.firstPulsar + 1 + k, u, v, u + du * plain, v + dv * plain)
    bits(DRAWING.firstPulsar + 1 + k, u + du * (plain + 0.014), v + dv * (plain + 0.014), du, dv, period, 0.018, 0.02)
  })
}

/** Where the Sun is on the record, the middle of the pulsar map: where its lines are cut out from. */
export const PULSAR_SUN: readonly [number, number] = [SUN[0] * REACH, SUN[1] * REACH]

/** How long each drawing's strokes are in all: what its points' places through it are shares of. */
const LENGTHS = new Float64Array(DRAWINGS)
for (const { drawing, points } of strokes) {
  for (let k = 2; k < points.length; k += 2) LENGTHS[drawing] += Math.hypot(points[k]! - points[k - 2]!, points[k + 1]! - points[k - 1]!)
}

/** Points along the engravings: where each is on the disc, its drawing, and how far through the drawing it comes. */
export interface Engraving {
  count: number
  u: Float32Array
  v: Float32Array
  drawing: Uint8Array
  /** 0 where its drawing starts, 1 where it ends. */
  through: Float32Array
}

/** How many parts a stroke `length` long is cut into, `step` long at most: one at least, even where it has no length. */
const partsOf = (length: number, step: number) => Math.max(1, Math.ceil(length / step))

/** Points along a list of strokes, `step` apart on the disc (a little closer, so each stroke ends where it ends). */
function cut(list: readonly Stroke[], lengths: ArrayLike<number>, step: number): Engraving {
  let count = 0
  for (const { points } of list) {
    for (let k = 2; k < points.length; k += 2) count += partsOf(Math.hypot(points[k]! - points[k - 2]!, points[k + 1]! - points[k - 1]!), step) + 1
  }
  const out: Engraving = { count, u: new Float32Array(count), v: new Float32Array(count), drawing: new Uint8Array(count), through: new Float32Array(count) }
  const done = new Float64Array(lengths.length)
  let i = 0
  for (const { drawing, points } of list) {
    for (let k = 2; k < points.length; k += 2) {
      const u0 = points[k - 2]!
      const v0 = points[k - 1]!
      const length = Math.hypot(points[k]! - u0, points[k + 1]! - v0)
      const parts = partsOf(length, step)
      for (let s = 0; s <= parts; s++) {
        const q = s / parts
        out.u[i] = u0 + (points[k]! - u0) * q
        out.v[i] = v0 + (points[k + 1]! - v0) * q
        out.drawing[i] = drawing
        out.through[i] = (done[drawing]! + length * q) / Math.max(1e-9, lengths[drawing]!)
        i++
      }
      done[drawing] += length
    }
  }
  return out
}

/** The cover's drawings as points `step` apart on the disc (in its own units, its radius 1). */
export function engrave(step: number): Engraving {
  return cut(strokes, LENGTHS, step)
}

/**
 * The Proto mark, read off its own file (an SVG of straight-edged outlines, filled even-odd): its
 * outlines as points `step` apart, set MARK_SPAN of the disc across in the disc's middle, each
 * point's place round all the outlines (0–1); and how much of the mark covers each place of a
 * `grid` × `grid` grid over its square, for its fill.
 */
export interface Mark {
  outline: Engraving
  grid: number
  solid: Float32Array
}

/** The outlines in an SVG's first path of straight lines (M, L, Z), in the units of its viewBox, and the viewBox. */
export function markOutlines(svg: string): { outlines: number[][]; view: number[] } | null {
  const view = /viewBox="([^"]+)"/.exec(svg)?.[1]?.trim().split(/[\s,]+/).map(Number) ?? []
  const shape = /\sd="([^"]+)"/.exec(svg)?.[1]
  // Only absolute straight lines are read: anything else (a curve, a relative move) can't be.
  if (!shape || /[^MLZz\d\s.,eE+-]/.test(shape) || view.length !== 4 || !view[2] || !view[3]) return null
  const outlines: number[][] = []
  let current: number[] = []
  for (const [, command, args] of shape.matchAll(/([MLZz])([^MLZz]*)/g)) {
    const numbers = (args ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number)
    if (command === 'M') {
      if (current.length) outlines.push(current)
      current = numbers.slice(0, 2)
    } else if (command === 'L') current.push(...numbers)
    else {
      if (current.length >= 2) current.push(current[0]!, current[1]!)
      outlines.push(current)
      current = []
    }
  }
  if (current.length) outlines.push(current)
  return outlines.length ? { outlines, view } : null
}

/** The mark set on the disc from its SVG's text; null if it can't be read. */
export function readMark(svg: string, step: number, grid = 96): Mark | null {
  const read = markOutlines(svg)
  if (!read) return null
  // Its own extent, so it is set by what is drawn, not by its viewBox's margin.
  let [u0, v0, u1, v1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const outline of read.outlines) {
    for (let k = 0; k < outline.length; k += 2) {
      u0 = Math.min(u0, outline[k]!)
      u1 = Math.max(u1, outline[k]!)
      v0 = Math.min(v0, outline[k + 1]!)
      v1 = Math.max(v1, outline[k + 1]!)
    }
  }
  const scale = (MARK_SPAN * 2) / Math.max(u1 - u0, v1 - v0)
  const midU = (u0 + u1) / 2
  const midV = (v0 + v1) / 2
  const placed: Stroke[] = read.outlines.map((outline) => ({ drawing: 0, points: outline.map((value, k) => (value - (k % 2 ? midV : midU)) * scale) }))
  let length = 0
  for (const { points } of placed) for (let k = 2; k < points.length; k += 2) length += Math.hypot(points[k]! - points[k - 2]!, points[k + 1]! - points[k - 1]!)
  const outline = cut(placed, [length], step)

  // The fill: each place of the grid, over the mark's square (MARK_SPAN each way from the middle),
  // inside the outlines or not, read along each row by where the outlines cross it, even-odd.
  const solid = new Float32Array(grid * grid)
  const crossings: number[] = []
  for (let j = 0; j < grid; j++) {
    const v = ((j + 0.5) / grid - 0.5) * MARK_SPAN * 2
    crossings.length = 0
    for (const { points } of placed) {
      for (let k = 2; k < points.length; k += 2) {
        const [ua, va, ub, vb] = [points[k - 2]!, points[k - 1]!, points[k]!, points[k + 1]!]
        if (va <= v === vb <= v) continue
        crossings.push(ua + ((v - va) / (vb - va)) * (ub - ua))
      }
    }
    crossings.sort((a, b) => a - b)
    for (let i = 0; i < grid; i++) {
      const u = ((i + 0.5) / grid - 0.5) * MARK_SPAN * 2
      let inside = false
      for (const x of crossings) if (x < u) inside = !inside
      solid[j * grid + i] = inside ? 1 : 0
    }
  }
  return { outline, grid, solid }
}

/** How much of the mark covers (u, v) on the disc, 0–1, read smoothly between the places of its grid. */
export function markAt(mark: Mark, u: number, v: number): number {
  const { grid, solid } = mark
  const x = (u / (MARK_SPAN * 2) + 0.5) * grid - 0.5
  const y = (v / (MARK_SPAN * 2) + 0.5) * grid - 0.5
  if (x < -1 || y < -1 || x > grid || y > grid) return 0
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = x - i
  const fy = y - j
  const at = (a: number, b: number) => (a < 0 || b < 0 || a >= grid || b >= grid ? 0 : solid[b * grid + a]!)
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx
  const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx
  return top + (bottom - top) * fy
}
