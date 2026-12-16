// The first screen reassembled into the cover (lib/pixelGlobe's transition f, "Reassemble"): the
// swell's own cells, each with its ink, travel across the lattice and settle into the planet.
//
// When the scroll starts, the field's cells are read exactly as they are on the screen (the field
// picture's `read`), and every lit one of them becomes a particle: its ink, its cell, and a cell of
// the cover to go to. They are matched by where they lie round the cover's middle, far under the
// screen: each thin wedge of the screen out from it is a column of the swell and a column of the
// planet, and down each the swell's cells go to the planet's in order, the top first. So the
// swell's red air goes to the planet's air, its white crest to the white under it, and its sea to
// the face: the bands sweep round into the planet's arc, and nothing crosses the screen.
//
// Each particle sets off at its own moment, the swell's top first and its sea after, and lands when
// the field brings the planet's own cell on under it (dither-field's ASSEMBLE), the air first and
// the face down to the screen's foot after it: the colour pours down into the shape. So what lands
// is the planet as it is, and at the end the screen is the cover exactly. On the way each moves on
// an eased line, a whole cell of the lattice at a time, in its own ink, and its neighbours with it.
// Where a wedge has more of the swell's cells than of the planet's, several land on one cell; where
// fewer, a cell of the swell splits and goes to several, so the planet fills whole. Scrolled back,
// everything goes back the same way.

import { bayerRank, cellHash, cellInk, inkIndex, INKS, TILT } from '../dither-field/dither.ts'
import { PRINT_SEED, type LightImage } from '../dither-field/printLayer.ts'
import { ASSEMBLE } from '../dither-field/settings.ts'

/**
 * When the particles set off, as shares of the morph: those at the top of the screen at the first,
 * those at its foot at the second. Every one sets off before the first lands (ASSEMBLE.arrive).
 */
export const DEPART = [0.02, 0.36] as const

/**
 * The cover: its disc on the viewport, CSS px, how far its air and haze reach past its rim, and
 * its picture of light laid on the viewport (as the field reads it), which says which of its cells
 * are lit and in what ink.
 */
export type AssembleTarget = { cx: number; cy: number; r: number; reach: number; picture: LightImage | null }

/** The field as it was drawn: its pixels (RGBA, bottom row first) and its lattice. */
export type FieldPixels = {
  pixels: Uint8Array
  pixelWidth: number
  pixelHeight: number
  /** The viewport, CSS px. */
  width: number
  height: number
  /** Device px per CSS px, and a cell's side in device px. */
  dpr: number
  grainPx: number
}

/** The particles: for each, where it starts and lands (viewport CSS px), when, and its ink. */
export type Assembly = {
  count: number
  fromX: Float32Array
  fromY: Float32Array
  toX: Float32Array
  toY: Float32Array
  depart: Float32Array
  arrive: Float32Array
  ink: Uint8Array
  /** The ink of the planet's cell each lands in, which it takes on as it comes in to land. */
  toInk: Uint8Array
  /** The cover's middle and its outer circle, viewport CSS px: TAKE's assemble, for the field. */
  cx: number
  cy: number
  outer: number
  /** The lattice, to put a particle in its cell. */
  dpr: number
  grainPx: number
  /** The cells drawn this frame, three numbers each (column, row, ink), for PrintLayer.cells. */
  list: Int32Array
}

const COS = Math.cos(TILT)
const SIN = Math.sin(TILT)
/** The inks that are the ground, not light: they stay with the field. */
const GROUND = new Set([inkIndex('void'), inkIndex('dust'), inkIndex('pale')])
/** Each ink by its colour, as the field draws it. */
const BY_COLOUR = new Map(INKS.map((rgb, k) => [(rgb[0] << 16) | (rgb[1] << 8) | rgb[2], k]))
const VOID = inkIndex('void')

/**
 * When the planet's cell `col`, `row`, its middle at (`x`, `y`) CSS px on a screen `height` tall,
 * arrives, as the field has it (TAKE's assemble): down from the circle `outer` round the cover's
 * middle (`cx`, `cy`) to the screen's foot.
 */
export function arrivalAt(x: number, y: number, col: number, row: number, cx: number, cy: number, outer: number, height: number) {
  const [a0, a1] = ASSEMBLE.arrive
  const inner = cy - height
  const away = Math.min(1, Math.max(0, (outer - Math.hypot(x - cx, y - cy)) / Math.max(1, outer - inner)))
  const rank = (bayerRank(col, row) + 0.5) / 64
  return a0 + (a1 - a0 - ASSEMBLE.jitter) * away + ASSEMBLE.jitter * rank
}

/** When a particle that starts `y` CSS px down a screen `height` tall sets off. */
export const departureAt = (y: number, height: number) => DEPART[0] + (DEPART[1] - DEPART[0]) * Math.min(1, Math.max(0, y / height))

/**
 * The ink a picture of light gives a cell whose middle is at (`x`, `y`) CSS px, as the print gives
 * it (printLayer, and the field's pictureAt): the cover at the sample the middle is in, the light
 * between the four round it, each counting by its cover.
 */
function pictureInk(image: LightImage, x: number, y: number, col: number, row: number) {
  const { width, height, data, scale } = image
  const ax = (x - image.x) / scale
  const ay = (y - image.y) / scale
  const nx = Math.floor(ax)
  const ny = Math.floor(ay)
  if (nx < 0 || ny < 0 || nx >= width || ny >= height) return cellInk(0, 0, 0, 0, col, row)
  const cover = data[(ny * width + nx) * 4 + 3]!
  if (!(cover > 0) || (cover < 1 && cellHash(col, row, PRINT_SEED) >= cover)) return cellInk(0, 0, 0, 0, col, row)
  const bx = ax - 0.5
  const by = ay - 0.5
  const x0 = Math.floor(bx)
  const y0 = Math.floor(by)
  const fx = bx - x0
  const fy = by - y0
  let red = 0
  let green = 0
  let blue = 0
  let sum = 0
  for (let q = 0; q < 4; q++) {
    const sx = Math.min(width - 1, Math.max(0, x0 + (q & 1)))
    const sy = Math.min(height - 1, Math.max(0, y0 + (q >> 1)))
    const o = (sy * width + sx) * 4
    const w = (q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy) * data[o + 3]!
    red += data[o]! * w
    green += data[o + 1]! * w
    blue += data[o + 2]! * w
    sum += w
  }
  return sum > 0 ? cellInk(red / sum, green / sum, blue / sum, 0, col, row) : cellInk(0, 0, 0, 0, col, row)
}

/** Every cell of the lattice whose middle is on a `width` × `height` screen: its column, row and middle, CSS px, row by row from the top. */
function cellsOn(width: number, height: number, dpr: number, grainPx: number) {
  const w = width * dpr
  const h = height * dpr
  // The corners in the lattice, so every cell over the screen is visited.
  const us = [0, w * COS, h * SIN, w * COS + h * SIN]
  const vs = [0, -w * SIN, h * COS, h * COS - w * SIN]
  const col0 = Math.floor(Math.min(...us) / grainPx) - 1
  const col1 = Math.ceil(Math.max(...us) / grainPx) + 1
  const row0 = Math.floor(Math.min(...vs) / grainPx) - 1
  const row1 = Math.ceil(Math.max(...vs) / grainPx) + 1
  const most = (col1 - col0 + 1) * (row1 - row0 + 1)
  const cols = new Int32Array(most)
  const rows = new Int32Array(most)
  const xs = new Float32Array(most)
  const ys = new Float32Array(most)
  let n = 0
  for (let row = row0; row <= row1; row++)
    for (let col = col0; col <= col1; col++) {
      const u = (col + 0.5) * grainPx
      const v = (row + 0.5) * grainPx
      const x = u * COS - v * SIN
      const y = u * SIN + v * COS
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      cols[n] = col
      rows[n] = row
      xs[n] = x / dpr
      ys[n] = y / dpr
      n++
    }
  return { n, cols, rows, xs, ys }
}

/** The screen the particles move on: the viewport, CSS px, and its lattice (device px per CSS px, a cell's side in device px). */
export type AssembleScreen = { width: number; height: number; dpr: number; grainPx: number }

/**
 * What the particles go to, worked out ahead for a screen and a cover, before the scroll starts:
 * every cell on the screen and its wedge, and down each wedge the planet's lit cells in order,
 * with each one's ink.
 */
export type Targets = {
  screen: AssembleScreen
  cx: number
  cy: number
  outer: number
  wedges: number
  cols: Int32Array
  rows: Int32Array
  xs: Float32Array
  ys: Float32Array
  /** Each cell's wedge. */
  wedge: Int32Array
  /** Where each wedge's lit cells of the planet start in `toAt` (one more than there are wedges). */
  toCount: Int32Array
  toAt: Int32Array
  /** The planet's ink in each cell. */
  toInk: Uint8Array
  /** For each wedge, the nearest that has the planet in it (-1 if none has). */
  nearest: Int32Array
}

/** The targets for a screen and a cover (see Targets). */
export function targetsFor(screen: AssembleScreen, target: AssembleTarget): Targets {
  const { width, height, dpr, grainPx } = screen
  const cells = cellsOn(width, height, dpr, grainPx)
  const { cx, cy, r, reach, picture } = target
  // The wedges: by the slope of the line from the cover's middle, which lies under the screen.
  const slope = (x: number, y: number) => (x - cx) / Math.max(1, cy - y)
  const lowest = Math.min(slope(0, 0), slope(0, height))
  const highest = Math.max(slope(width, 0), slope(width, height))
  const wedges = Math.max(8, Math.round(width / 3))
  const wedge = new Int32Array(cells.n)
  const toWedge = new Int32Array(cells.n)
  const toCount = new Int32Array(wedges + 1)
  const toInk = new Uint8Array(cells.n)
  const edge = (r + reach) ** 2
  for (let k = 0; k < cells.n; k++) {
    const x = cells.xs[k]!
    const y = cells.ys[k]!
    const w = Math.min(wedges - 1, Math.max(0, Math.floor(((slope(x, y) - lowest) / (highest - lowest)) * wedges)))
    wedge[k] = w
    const dx = x - cx
    const dy = y - cy
    // The planet's cells that are lit: within its haze, and inked by its picture.
    let lit = dx * dx + dy * dy <= edge
    if (lit && picture) {
      toInk[k] = pictureInk(picture, x, y, cells.cols[k]!, cells.rows[k]!)
      lit = !GROUND.has(toInk[k]!)
    }
    toWedge[k] = lit ? w : -1
    if (lit) toCount[w + 1]!++
  }
  for (let w = 0; w < wedges; w++) toCount[w + 1]! += toCount[w]!
  // Sorted into wedges in the order they come, row by row from the top: near enough the order
  // down each wedge, which is all the matching needs.
  const toAt = new Int32Array(toCount[wedges]!)
  const toFill = toCount.slice(0, wedges)
  for (let k = 0; k < cells.n; k++) if (toWedge[k]! >= 0) toAt[toFill[toWedge[k]!]!++] = k
  // A wedge with no planet in it (past the planet's side) sends its cells to the nearest that has.
  const has = (w: number) => toCount[w + 1]! > toCount[w]!
  const nearest = new Int32Array(wedges).fill(-1)
  for (let w = 0; w < wedges; w++)
    for (let d = 0; d < wedges; d++) {
      if (w - d >= 0 && has(w - d)) {
        nearest[w] = w - d
        break
      }
      if (w + d < wedges && has(w + d)) {
        nearest[w] = w + d
        break
      }
    }
  const n = cells.n
  return {
    screen,
    cx,
    cy,
    outer: r + reach,
    wedges,
    cols: cells.cols.slice(0, n),
    rows: cells.rows.slice(0, n),
    xs: cells.xs.slice(0, n),
    ys: cells.ys.slice(0, n),
    wedge,
    toCount,
    toAt,
    toInk,
    nearest,
  }
}

/**
 * The particles for a frame of the field, its pixels as drawn (RGBA, bottom row first,
 * `pixelWidth` × `pixelHeight`), going to `targets`: every lit cell of it, matched down its wedge
 * to the planet's. Made once as the scroll starts.
 */
export function assembleFrom(targets: Targets, pixels: Uint8Array, pixelWidth: number, pixelHeight: number): Assembly {
  const { screen, cols, rows, xs, ys, wedge, wedges, toCount, toAt, toInk, nearest, cx, cy, outer } = targets
  const { height, dpr, grainPx } = screen
  const n = xs.length
  const inks = new Uint8Array(n)
  const fromCount = new Int32Array(wedges + 1)
  for (let k = 0; k < n; k++) {
    // The field's ink at the cell's middle.
    const px = Math.min(pixelWidth - 1, Math.floor(xs[k]! * dpr))
    const py = pixelHeight - 1 - Math.min(pixelHeight - 1, Math.floor(ys[k]! * dpr))
    const o = (py * pixelWidth + px) * 4
    const ink = BY_COLOUR.get((pixels[o]! << 16) | (pixels[o + 1]! << 8) | pixels[o + 2]!) ?? VOID
    inks[k] = ink
    if (!GROUND.has(ink)) fromCount[wedge[k]! + 1]!++
  }
  for (let w = 0; w < wedges; w++) fromCount[w + 1]! += fromCount[w]!
  const fromAt = new Int32Array(fromCount[wedges]!)
  const fromFill = fromCount.slice(0, wedges)
  for (let k = 0; k < n; k++) if (!GROUND.has(inks[k]!)) fromAt[fromFill[wedge[k]!]!++] = k
  // As many particles in each wedge as it has cells of the swell or of the planet, whichever more.
  let total = 0
  for (let w = 0; w < wedges; w++) {
    const into = nearest[w]!
    const many = fromCount[w + 1]! - fromCount[w]!
    if (many > 0 && into >= 0) total += Math.max(many, into === w ? toCount[w + 1]! - toCount[w]! : 0)
  }
  const out: Assembly = {
    count: total,
    fromX: new Float32Array(total),
    fromY: new Float32Array(total),
    toX: new Float32Array(total),
    toY: new Float32Array(total),
    depart: new Float32Array(total),
    arrive: new Float32Array(total),
    ink: new Uint8Array(total),
    toInk: new Uint8Array(total),
    cx,
    cy,
    outer,
    dpr,
    grainPx,
    list: new Int32Array(total * 3),
  }
  let p = 0
  for (let w = 0; w < wedges; w++) {
    const from = fromCount[w]!
    const many = fromCount[w + 1]! - from
    const into = nearest[w]!
    if (many <= 0 || into < 0) continue
    const to = toCount[into]!
    const room = toCount[into + 1]! - to
    // Down the wedge in order: the i-th of `count` from the same share of the way down the
    // swell's cells to the same share down the planet's.
    const count = Math.max(many, into === w ? room : 0)
    for (let i = 0; i < count; i++) {
      const k = fromAt[from + Math.min(many - 1, Math.floor(((i + 0.5) * many) / count))]!
      const j = toAt[to + Math.min(room - 1, Math.floor(((i + 0.5) * room) / count))]!
      out.fromX[p] = xs[k]!
      out.fromY[p] = ys[k]!
      out.toX[p] = xs[j]!
      out.toY[p] = ys[j]!
      out.ink[p] = inks[k]!
      out.toInk[p] = toInk[j]!
      out.depart[p] = departureAt(ys[k]!, height)
      out.arrive[p] = arrivalAt(xs[j]!, ys[j]!, cols[j]!, rows[j]!, cx, cy, outer, height)
      p++
    }
  }
  out.count = p
  return out
}

/** The particles for a frame of the field (`field`) reassembling into the cover (`target`), all at once. */
export function assemble(field: FieldPixels, target: AssembleTarget): Assembly {
  const { pixels, pixelWidth, pixelHeight, width, height, dpr, grainPx } = field
  return assembleFrom(targetsFor({ width, height, dpr, grainPx }, target), pixels, pixelWidth, pixelHeight)
}

/** The arrays of an assembly, to be moved between threads. */
export const assemblyArrays = (a: Assembly) => [a.fromX, a.fromY, a.toX, a.toY, a.depart, a.arrive, a.ink, a.toInk, a.list]

/** Where on its way, 0 to 1, a particle takes on the ink of the cell it lands in: between these, by the matrix. */
export const RECOLOUR = [0.4, 0.85] as const

/** smooth01 with its speed eased in and out as well: each particle sets off and lands without a jolt. */
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/**
 * The cells the particles are in at `t` through the morph (0 to 1), into the assembly's list, three
 * numbers a cell (column, row, ink) as PrintLayer.cells takes them; how many. Those that have landed
 * are left out: the field shows the planet's own cell there.
 */
export function assemblyCells(assembly: Assembly, t: number): number {
  const { count, fromX, fromY, toX, toY, depart, arrive, ink, toInk, list, dpr, grainPx } = assembly
  const scale = dpr / grainPx
  let n = 0
  for (let p = 0; p < count; p++) {
    const a = arrive[p]!
    if (t >= a) continue
    const d = depart[p]!
    const e = t <= d ? 0 : smoother((t - d) / (a - d))
    const x = (fromX[p]! + (toX[p]! - fromX[p]!) * e) * scale
    const y = (fromY[p]! + (toY[p]! - fromY[p]!) * e) * scale
    const col = Math.floor(x * COS + y * SIN)
    const row = Math.floor(y * COS - x * SIN)
    list[n * 3] = col
    list[n * 3 + 1] = row
    // It takes on the ink of the cell it lands in on the second half of its way, the cells it
    // passes through in the matrix's order, so it lands already the planet's.
    list[n * 3 + 2] = e > RECOLOUR[0] + (RECOLOUR[1] - RECOLOUR[0]) * ((bayerRank(col, row) + 0.5) / 64) ? toInk[p]! : ink[p]!
    n++
  }
  return n
}
