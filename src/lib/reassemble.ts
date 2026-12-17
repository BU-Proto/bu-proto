// The first screen reassembled into the cover (lib/pixelGlobe's transition f, "Reassemble"): the
// swell's own cells, each with its ink, travel across the lattice and settle into the planet.
//
// When the scroll starts, the field's cells are read exactly as they are on the screen (the field
// picture's `read`), and every lit one of them becomes a particle: its ink, its cell, and a cell of
// the cover to go to. They are matched by where they lie round the cover's middle, far under the
// screen: each thin lane of the screen out from it is a column of the swell and a column of the
// planet, and down each the swell's cells go to the planet's in order, the farthest out first. So
// the swell's red air goes to the planet's air, its white crest to the white under it, and its sea
// to the face: the bands sweep round into the planet's arc, and nothing crosses the screen.
//
// Each particle sets off at its own moment, the swell's top first and its sea after, a little early
// or late by its rank in the matrix so the line they set off at is a dithered band. All of them come
// to rest in the planet's shape together, and the field brings the planet's own cells on under them
// (dither-field's ASSEMBLE) all at once, in a short dissolve in the matrix's order: no front crosses
// the planet. So what lands is the planet as it is, and at the end the screen is the cover exactly. On the way each moves on
// an eased line, a whole cell of the lattice at a time, in its own ink, and its neighbours with it.
// Where a lane has more of the swell's cells than of the planet's, several land close together;
// where fewer, a cell of the swell splits and goes to several, so the planet fills whole. Scrolled back,
// everything goes back the same way.

import { bayerRank, cellHash, cellInk, inkIndex, INKS, TILT } from '../dither-field/dither.ts'
import { PRINT_SEED, type LightImage } from '../dither-field/printLayer.ts'
import { ASSEMBLE } from '../dither-field/settings.ts'

/**
 * When the particles set off, as shares of the morph: those at the top of the screen from the
 * first, those at its foot by the second, each a little earlier or later by its rank in the matrix,
 * DEPART_JITTER of the way in all. Every one sets off before the first lands (ASSEMBLE.arrive).
 */
export const DEPART = [0, 0.3] as const
export const DEPART_JITTER = 0.05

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
  /**
   * When each lands: `land` as its neighbours do, for its way there, so the sheet of them moves as
   * one; `arrive` when the field brings the planet's cell on under it, a little earlier or later by
   * the cell's rank, when it goes.
   */
  land: Float32Array
  arrive: Float32Array
  ink: Uint8Array
  /** The ink of the planet's cell each lands in, which it takes on as it comes in to land, and when (its first cell's rank in the matrix, 0 to 1). */
  toInk: Uint8Array
  rank: Float32Array
  /** The cover's middle and its outer circle, viewport CSS px: TAKE's assemble, for the field. */
  cx: number
  cy: number
  outer: number
  /** The screen it was worked out for, CSS px, and the lattice, to put a particle in its cell. */
  width: number
  height: number
  dpr: number
  grainPx: number
  /** The cells drawn this frame, three numbers each (column, row, ink), for PrintLayer.cells: room for two a particle. */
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
 * middle (`cx`, `cy`) to the screen's foot, a little early or late by the cell's own hash
 * (ASSEMBLE's seed), the very order the field's shader takes it in.
 */
export function arrivalAt(x: number, y: number, col: number, row: number, cx: number, cy: number, outer: number, height: number) {
  return landingAt(x, y, cx, cy, outer, height) + ASSEMBLE.jitter * cellHash(col, row, ASSEMBLE.seed)
}

/**
 * When a particle landing at (`x`, `y`) comes to rest there, as its neighbours do: the earliest its
 * cell can arrive (arrivalAt without the cell's own rank), so every particle is in its place before
 * the field takes its cell over.
 */
export function landingAt(x: number, y: number, cx: number, cy: number, outer: number, height: number) {
  const inner = cy - height
  const away = Math.min(1, Math.max(0, (outer - Math.hypot(x - cx, y - cy)) / Math.max(1, outer - inner)))
  return ASSEMBLE.arrive[0] + ASSEMBLE.sweep * away
}

/**
 * The planet's picture of light split as the field takes it over in the reassembly, for where the
 * page prints it instead (no WebGL2, so the field can't take a picture): what has arrived (every
 * cell, as arrivalAt has it) stays in `image`, what hasn't yet is left out of both, and what is
 * arriving goes to `front`, its cover the share of its cells arrived, for the print to pick them
 * by the matrix (printLayer's ORDERED_CLEAR) in the very order the field takes them. `cx`, `cy`,
 * `outer` and `height` are as arrivalAt has them, on the samples' screen; `t` is the morph, 0 to 1.
 * The air's faint haze, whose own cover is a share, comes in with the share arrived. As pixelGlobe's
 * frontCover, which `front` must have room for as many samples as `image` for.
 */
export function assemblyFront(image: LightImage, t: number, cx: number, cy: number, outer: number, height: number, front: LightImage): LightImage {
  const { width: across, height: down, data, x, y, scale } = image
  front.width = across
  front.height = down
  front.x = x
  front.y = y
  front.scale = scale
  const into = front.data
  into.fill(0, 0, across * down * 4)
  for (let j = 0; j < down; j++) {
    const at = y + (j + 0.5) * scale
    for (let i = 0; i < across; i++) {
      const o = (j * across + i) * 4
      const cover = data[o + 3]!
      if (!(cover > 0)) continue
      const share = Math.min(1, Math.max(0, (t - landingAt(x + (i + 0.5) * scale, at, cx, cy, outer, height)) / ASSEMBLE.jitter))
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

/**
 * When a particle that starts `y` CSS px down a screen `height` tall sets off, its first cell's
 * rank in the matrix `rank` (0 to 1) taking it a little earlier or later.
 */
export const departureAt = (y: number, height: number, rank = 0.5) =>
  DEPART[0] + (DEPART[1] - DEPART[0] - DEPART_JITTER) * Math.min(1, Math.max(0, y / height)) + DEPART_JITTER * rank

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

/** Every cell of the lattice whose middle is on a `width` × `height` screen: its column, row and middle, CSS px, row by row from the top, and where each cell is in the list by its place in the lattice. */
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
  const across = col1 - col0 + 1
  const index = new Int32Array(across * (row1 - row0 + 1)).fill(-1)
  const cols = new Int32Array(index.length)
  const rows = new Int32Array(index.length)
  const xs = new Float32Array(index.length)
  const ys = new Float32Array(index.length)
  let n = 0
  for (let row = row0; row <= row1; row++)
    for (let col = col0; col <= col1; col++) {
      const u = (col + 0.5) * grainPx
      const v = (row + 0.5) * grainPx
      const x = u * COS - v * SIN
      const y = u * SIN + v * COS
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      index[(row - row0) * across + col - col0] = n
      cols[n] = col
      rows[n] = row
      xs[n] = x / dpr
      ys[n] = y / dpr
      n++
    }
  return { n, cols: cols.slice(0, n), rows: rows.slice(0, n), xs: xs.slice(0, n), ys: ys.slice(0, n), index, col0, row0, across, rows1: row1 }
}

/** The screen the particles move on: the viewport, CSS px, and its lattice (device px per CSS px, a cell's side in device px). */
export type AssembleScreen = { width: number; height: number; dpr: number; grainPx: number }

/**
 * What the particles go to, worked out ahead for a screen and a cover, before the scroll starts:
 * every cell on the screen and the lane it is in, and down each lane how far from the cover's
 * middle the planet's lit cells lie, nearest the air first; and the planet's ink in each cell.
 */
export type Targets = {
  screen: AssembleScreen
  cx: number
  cy: number
  outer: number
  lanes: number
  cells: ReturnType<typeof cellsOn>
  /** Each cell's lane. */
  lane: Int32Array
  /** Where each lane's distances start in `far` (one more than there are lanes), each lane's falling. */
  toCount: Int32Array
  far: Float32Array
  /** The planet's ink in each cell. */
  toInk: Uint8Array
  /** For each lane, the nearest that has the planet in it (-1 if none has). */
  nearest: Int32Array
}

/** The lanes: by the slope of the line from the cover's middle (`cx`, `cy`), which lies under the screen. */
function lanesOf(width: number, height: number, cx: number, cy: number) {
  const slope = (x: number, y: number) => (x - cx) / Math.max(1, cy - y)
  const lowest = Math.min(slope(0, 0), slope(0, height))
  const highest = Math.max(slope(width, 0), slope(width, height))
  const lanes = Math.max(8, Math.round(width / 3))
  return { lanes, laneOf: (x: number, y: number) => Math.min(lanes - 1, Math.max(0, Math.floor(((slope(x, y) - lowest) / (highest - lowest)) * lanes))) }
}

/** Sorts `keys[from..to)` falling, and `values` with them. Insertion sort: the lanes come near enough sorted already. */
function sortFalling(keys: Float32Array, values: Int32Array | null, from: number, to: number) {
  for (let i = from + 1; i < to; i++) {
    const key = keys[i]!
    const value = values ? values[i]! : 0
    let j = i - 1
    while (j >= from && keys[j]! < key) {
      keys[j + 1] = keys[j]!
      if (values) values[j + 1] = values[j]!
      j--
    }
    keys[j + 1] = key
    if (values) values[j + 1] = value
  }
}

/** The targets for a screen and a cover (see Targets). */
export function targetsFor(screen: AssembleScreen, target: AssembleTarget): Targets {
  const { width, height, dpr, grainPx } = screen
  const cells = cellsOn(width, height, dpr, grainPx)
  const { cx, cy, r, reach, picture } = target
  const { lanes, laneOf } = lanesOf(width, height, cx, cy)
  const lane = new Int32Array(cells.n)
  const toLane = new Int32Array(cells.n)
  const toCount = new Int32Array(lanes + 1)
  const toInk = new Uint8Array(cells.n)
  const edge = (r + reach) ** 2
  for (let k = 0; k < cells.n; k++) {
    const x = cells.xs[k]!
    const y = cells.ys[k]!
    const w = laneOf(x, y)
    lane[k] = w
    const dx = x - cx
    const dy = y - cy
    // The planet's cells that are lit: within its haze, and inked by its picture.
    toInk[k] = picture ? pictureInk(picture, x, y, cells.cols[k]!, cells.rows[k]!) : VOID
    let lit = dx * dx + dy * dy <= edge
    if (lit && picture) lit = !GROUND.has(toInk[k]!)
    toLane[k] = lit ? w : -1
    if (lit) toCount[w + 1]!++
  }
  for (let w = 0; w < lanes; w++) toCount[w + 1]! += toCount[w]!
  // Down each lane, how far from the middle each of the planet's lit cells is, the farthest first.
  const far = new Float32Array(toCount[lanes]!)
  const fill = toCount.slice(0, lanes)
  for (let k = 0; k < cells.n; k++) if (toLane[k]! >= 0) far[fill[toLane[k]!]!++] = Math.hypot(cells.xs[k]! - cx, cells.ys[k]! - cy)
  for (let w = 0; w < lanes; w++) sortFalling(far, null, toCount[w]!, toCount[w + 1]!)
  // A lane with no planet in it (past the planet's side) sends its cells to the nearest that has.
  const has = (w: number) => toCount[w + 1]! > toCount[w]!
  const nearest = new Int32Array(lanes).fill(-1)
  for (let w = 0; w < lanes; w++)
    for (let d = 0; d < lanes; d++) {
      if (w - d >= 0 && has(w - d)) {
        nearest[w] = w - d
        break
      }
      if (w + d < lanes && has(w + d)) {
        nearest[w] = w + d
        break
      }
    }
  return { screen, cx, cy, outer: r + reach, lanes, cells, lane, toCount, far, toInk, nearest }
}

/**
 * The particles for a frame of the field, its pixels as drawn (RGBA, bottom row first,
 * `pixelWidth` × `pixelHeight`), going to `targets`: every lit cell of it. Down each lane the
 * swell's lit cells and the planet's are each put in order, the farthest from the cover's middle
 * first, and the particle that is some share of the way down the swell's goes as far from the
 * middle as the same share of the way down the planet's, on its own line out from the middle. So
 * neighbours stay neighbours, the bands keep their order, and the sheet of them never scrambles.
 * Where a lane has fewer of the swell's cells than of the planet's, a cell splits into as many
 * particles as fill it. Made once as the scroll starts.
 */
export function assembleFrom(targets: Targets, pixels: Uint8Array, pixelWidth: number, pixelHeight: number): Assembly {
  const { screen, cells, lane, lanes, toCount, far, toInk, nearest, cx, cy, outer } = targets
  const { height, dpr, grainPx } = screen
  const { n, xs, ys, index, col0, row0, across } = cells
  const inks = new Uint8Array(n)
  const fromCount = new Int32Array(lanes + 1)
  for (let k = 0; k < n; k++) {
    // The field's ink at the cell's middle.
    const px = Math.min(pixelWidth - 1, Math.floor(xs[k]! * dpr))
    const py = pixelHeight - 1 - Math.min(pixelHeight - 1, Math.floor(ys[k]! * dpr))
    const o = (py * pixelWidth + px) * 4
    const ink = BY_COLOUR.get((pixels[o]! << 16) | (pixels[o + 1]! << 8) | pixels[o + 2]!) ?? VOID
    inks[k] = ink
    if (!GROUND.has(ink)) fromCount[lane[k]! + 1]!++
  }
  for (let w = 0; w < lanes; w++) fromCount[w + 1]! += fromCount[w]!
  const fromAt = new Int32Array(fromCount[lanes]!)
  const fromFar = new Float32Array(fromCount[lanes]!)
  const fill = fromCount.slice(0, lanes)
  for (let k = 0; k < n; k++)
    if (!GROUND.has(inks[k]!)) {
      const at = fill[lane[k]!]!++
      fromAt[at] = k
      fromFar[at] = Math.hypot(xs[k]! - cx, ys[k]! - cy)
    }
  for (let w = 0; w < lanes; w++) sortFalling(fromFar, fromAt, fromCount[w]!, fromCount[w + 1]!)
  // As many particles in each lane as it has cells of the swell or of the planet, whichever more.
  let total = 0
  for (let w = 0; w < lanes; w++) {
    const into = nearest[w]!
    const many = fromCount[w + 1]! - fromCount[w]!
    if (many > 0 && into >= 0) total += Math.max(many, toCount[into + 1]! - toCount[into]!)
  }
  const out: Assembly = {
    count: total,
    fromX: new Float32Array(total),
    fromY: new Float32Array(total),
    toX: new Float32Array(total),
    toY: new Float32Array(total),
    depart: new Float32Array(total),
    land: new Float32Array(total),
    arrive: new Float32Array(total),
    ink: new Uint8Array(total),
    toInk: new Uint8Array(total),
    rank: new Float32Array(total),
    cx,
    cy,
    outer,
    width: screen.width,
    height,
    dpr,
    grainPx,
    list: new Int32Array(total * 6),
  }
  const scale = dpr / grainPx
  let p = 0
  for (let w = 0; w < lanes; w++) {
    const from = fromCount[w]!
    const many = fromCount[w + 1]! - from
    const into = nearest[w]!
    if (many <= 0 || into < 0) continue
    const to = toCount[into]!
    const room = toCount[into + 1]! - to
    const count = Math.max(many, room)
    for (let i = 0; i < count; i++) {
      const k = fromAt[from + Math.min(many - 1, Math.floor(((i + 0.5) * many) / count))]!
      // As far from the middle as the same share of the way down the planet's lit cells.
      const q = ((i + 0.5) / count) * (room - 1)
      const q0 = Math.floor(q)
      const q1 = Math.min(room - 1, q0 + 1)
      const reachTo = far[to + q0]! + (far[to + q1]! - far[to + q0]!) * (q - q0)
      // On the particle's own line out from the middle, landed in the middle of the cell there.
      const sx = xs[k]! - cx
      const sy = ys[k]! - cy
      const length = Math.hypot(sx, sy) || 1
      const lx = (cx + (sx / length) * reachTo) * scale
      const ly = (cy + (sy / length) * reachTo) * scale
      const col = Math.floor(lx * COS + ly * SIN)
      const row = Math.floor(ly * COS - lx * SIN)
      const u = (col + 0.5) / scale
      const v = (row + 0.5) / scale
      const tx = u * COS - v * SIN
      const ty = u * SIN + v * COS
      const slot = row - row0 >= 0 && col - col0 >= 0 && col - col0 < across ? (index[(row - row0) * across + col - col0] ?? -1) : -1
      out.fromX[p] = xs[k]!
      out.fromY[p] = ys[k]!
      out.toX[p] = tx
      out.toY[p] = ty
      out.ink[p] = inks[k]!
      out.toInk[p] = slot >= 0 ? toInk[slot]! : inks[k]!
      out.rank[p] = (bayerRank(cells.cols[k]!, cells.rows[k]!) + 0.5) / 64
      out.depart[p] = departureAt(ys[k]!, height, out.rank[p]!)
      out.land[p] = landingAt(tx, ty, cx, cy, outer, height)
      out.arrive[p] = arrivalAt(tx, ty, col, row, cx, cy, outer, height)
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
export const assemblyArrays = (a: Assembly) => [a.fromX, a.fromY, a.toX, a.toY, a.depart, a.land, a.arrive, a.ink, a.toInk, a.rank, a.list]

/** Where on its way, 0 to 1, a particle takes on the ink of the cell it lands in: between these, by the matrix. */
export const RECOLOUR = [0.4, 0.85] as const

/** smooth01 with its speed eased in and out as well: each particle sets off and lands without a jolt. */
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/**
 * The cells the particles are in at `t` through the morph (0 to 1), into the assembly's list, three
 * numbers a cell (column, row, ink) as PrintLayer.cells takes them; how many. Those that have landed
 * are left out: the field shows the planet's own cell there. One on its way also inks the cell
 * under its own, laid first so any particle there covers it: where the sheet of them stretches on
 * the way, the gaps it opens are filled from above rather than left as holes, so it stays a sheet.
 * The fills come on as the sheet stretches, each once its particle is as far along as its rank in
 * the matrix, so the swell's tone holds as it sets off.
 */
export function assemblyCells(assembly: Assembly, t: number): number {
  const { count, fromX, fromY, toX, toY, depart, land, arrive, ink, toInk, rank, list, dpr, grainPx } = assembly
  const scale = dpr / grainPx
  // The particles' own cells go after their fills, which are counted first.
  let fills = 0
  for (let p = 0; p < count; p++) {
    if (t >= arrive[p]! || t <= depart[p]!) continue
    const d = depart[p]!
    if (smoother(Math.min(1, (t - d) / (land[p]! - d))) > rank[p]!) fills++
  }
  let f = 0
  let n = fills
  for (let p = 0; p < count; p++) {
    if (t >= arrive[p]!) continue
    const d = depart[p]!
    const e = t <= d ? 0 : smoother(Math.min(1, (t - d) / (land[p]! - d)))
    const x = (fromX[p]! + (toX[p]! - fromX[p]!) * e) * scale
    const y = (fromY[p]! + (toY[p]! - fromY[p]!) * e) * scale
    const col = Math.floor(x * COS + y * SIN)
    const row = Math.floor(y * COS - x * SIN)
    // It takes on the ink of the cell it lands in on the second half of its way, once, at a moment
    // of its own (by the rank its first cell has in the matrix), so it lands already the planet's
    // and neighbours change in the matrix's order, never flickering as they cross the lattice.
    const now = e > RECOLOUR[0] + (RECOLOUR[1] - RECOLOUR[0]) * rank[p]! ? toInk[p]! : ink[p]!
    list[n * 3] = col
    list[n * 3 + 1] = row
    list[n * 3 + 2] = now
    n++
    // Its fill comes on as it goes, in the matrix's order, so the swell's own gaps aren't all
    // filled the moment it sets off.
    if (t > d && e > rank[p]!) {
      list[f * 3] = col
      list[f * 3 + 1] = row + 1
      list[f * 3 + 2] = now
      f++
    }
  }
  return n
}
