/// <reference lib="dom" />
// The print, for any picture: light painted by a page's own art (a tile, a globe, a hand), drawn in
// the field's own cells.
//
// A painter fills a LightImage: for each sample, the three amounts of light a cell reads (red, green
// and blue, each 0–1, as dither.ts reads them) and a cover, how much of the place is inked at all.
// This layer lays the field's lattice over a canvas, turned TILT about the viewport's top-left
// corner, so its cells fall exactly on the field's cells behind it, and gives each cell one flat
// ink: the light at the cell's middle against the cell's own rank in the matrix, with the sky's
// stars where the light is empty (dither.ts cellInk). Cover 0 leaves a cell clear, so whatever is
// behind the canvas shows; cover 1 inks it; between, that share of cells is inked, each picked by its
// own hash, so an edge comes and goes a cell at a time and never fades.
//
// The cover is read at the one sample the cell's middle falls in. The light is read between the four
// samples round the middle, straight from one to the next, each counting by its cover too: a clear
// sample has no light to give, so an edge stays as lit as the part it is the edge of, and only its
// cover breaks up.
//
// A canvas is printed a frame at a time: begin, then each picture of light in turn from the bottom
// up, each laid over the ones before it (a cell it leaves clear shows the one under it), and single
// cells set to an ink of their own (sparks, specks, embers) where a whole picture of light would be
// mostly empty; then end, which lays the whole of it on the canvas at once.
//
// It draws with WebGL2 where it can: one fragment a cell into a picture of one pixel a cell kept for
// each canvas, then that picture turned and enlarged onto the canvas with hard edges. Without WebGL2,
// or while the context is lost, the CPU works out the same cells by the same rule into a picture of
// the same kind and lays it on the same way, so the two give the same cells.

import { BAYER8, BLUE_BIAS, BLUE_GAIN, BLUE_SPREAD, BLUE_STEPS, cellHash, DITHER_GLSL, INKS, inkIndex, skyInk, STATE_INK, TAIL_RANKS, tailThreshold, TILT } from './dither.ts'
import { DEFAULT_FIELD_SETTINGS } from './settings.ts'

/**
 * Light to print: `width` × `height` samples, row by row from the top-left, four floats each: red,
 * green and blue light (0–1, as the cells read them) and cover (0–1: none of the place's cells
 * inked, all of them, or that share). Sample (0, 0)'s top-left corner is at (`x`, `y`) on the
 * canvas, in CSS px, and each sample is `scale` CSS px to a side. A cell reads the cover of the
 * sample its middle is in, and the light of the four round it, weighed by nearness and cover.
 */
export type LightImage = { width: number; height: number; data: Float32Array; x: number; y: number; scale: number }

/** A cell's side in CSS px: the field's grain. */
export const PRINT_GRAIN = DEFAULT_FIELD_SETTINGS.grain
/** The field never draws at more device px per CSS px than this (engine.ts), so its cells don't either. */
export const FIELD_MAX_DPR = 2
/** The seed of the hash that picks which cells a part cover inks. */
export const PRINT_SEED = 17
/**
 * The seed that prints a picture as an ordered dither of its cover instead: a cell is inked in its
 * light where the cover is over the cell's place in the 8 × 8 matrix, and anywhere else the picture
 * covers at all it is the bare ground, void, so what is under the picture doesn't show through it.
 * This is how a picture drawn in dots keeps its own dots and its dark between them.
 */
export const ORDERED_COVER = -1
/**
 * The seed that picks a part cover's cells by the 8 × 8 matrix instead of a hash, leaving the rest
 * clear: a cell is inked where the cover is over its place in the matrix. A picture coming in over
 * what is behind it this way comes in as an even dither, never a scatter (the landing's planet,
 * where the field can't take it: lib/pixelGlobe's frontCover).
 */
export const ORDERED_CLEAR = -2
/** What a cell holds in printCells' output when it is left clear; as an ink for single cells, it clears the cell. */
export const CLEAR = 255
/** The stars' beat runs on time wrapped to this many seconds, as in the field, so it stays precise for hours. */
const TIME_WRAP = 3600

const COS = Math.cos(TILT)
const SIN = Math.sin(TILT)
const PALE = inkIndex('pale')
const DUST = inkIndex('dust')
const VOID = inkIndex('void')

/** Each place of the matrix, row by row: its rank, and how far its rank moves blue's step (dither.ts blueStep). */
const RANK = Int32Array.from(BAYER8)
const LEAN = Float64Array.from(BAYER8, (rank) => BLUE_SPREAD * (0.5 - (rank + 0.5) / 64))
const STATE_TO_INK = Uint8Array.from(STATE_INK)
/** Each ink as one little-endian RGBA word, opaque; CLEAR, and anything else past the inks, is the clear word, 0. */
const WORDS = new Uint32Array(256)
INKS.forEach(([r, g, b], ink) => (WORDS[ink] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0))
/** Each ink as itself, CLEAR included: what printCells keeps. */
const SAME = Uint32Array.from({ length: 256 }, (_, k) => k)

/**
 * Where a canvas lies on the field's lattice. Built by printGeometry, from the canvas's size, its
 * device px per CSS px, and where its top-left corner is on the viewport.
 */
export interface PrintGeometry {
  /** The canvas, CSS px, and its top-left corner on the viewport, CSS px (snapped to its own device px). */
  readonly width: number
  readonly height: number
  readonly originX: number
  readonly originY: number
  /** The canvas's device px per CSS px, and its drawing buffer's size. */
  readonly dpr: number
  readonly pixelWidth: number
  readonly pixelHeight: number
  /** The field's own device px per CSS px, and a cell's side in those px (the field's grainPx). */
  readonly fieldDpr: number
  readonly grainPx: number
  /**
   * The window of the lattice the canvas lies in, with a cell to spare all round: its first column
   * and row (each a multiple of 8, so the matrix starts afresh at its corner) and how many of each.
   */
  readonly col0: number
  readonly row0: number
  readonly across: number
  readonly down: number
  /**
   * For each row of the window, the first column that reaches the canvas and the one after the last,
   * counted from col0. It can run on past the window's last row; only its first `down` pairs count.
   */
  readonly spans: Int32Array
}

/**
 * A picture already printed into cells somewhere else (a worker): one RGBA word a cell, 0 where it
 * is clear, `width` × `height` of them row by row, its first cell at column `col` and row `row` of
 * the lattice. Where the CPU prints, a layer lays it into a frame as it is (stamp), which takes a
 * copy of its words rather than working every cell out again on the page's thread.
 */
export type PrintedCells = { data: Uint32Array; width: number; height: number; col: number; row: number }

/**
 * Pictures of light printed into cells over a canvas's window, one over another from the first, each
 * with its seed, for stamp: what a worker hands the page. Null if nothing is inked.
 */
export function printedCells(images: readonly (readonly [image: LightImage, seed: number])[], geometry: PrintGeometry, picture: CellPicture, time = 0): PrintedCells | null {
  picture.begin(geometry)
  for (const [image, seed] of images) picture.print(image, seed, time)
  if (!picture.finish()) return null
  const [left, top, right, bottom] = picture.box
  const width = right! - left!
  const height = bottom! - top!
  const data = new Uint32Array(width * height)
  for (let j = 0; j < height; j++) data.set(picture.words.subarray((top! + j) * picture.stride + left!, (top! + j) * picture.stride + right!), j * width)
  return { data, width, height, col: geometry.col0 + left!, row: geometry.row0 + top! }
}

/** The same, as it is worked out: a layer keeps two and fills them in turn rather than make one each move. */
type Placement = { -readonly [K in keyof PrintGeometry]: PrintGeometry[K] }

export interface PrintOptions {
  /** The seed of the hash that picks which cells a part cover inks (PRINT_SEED by default). */
  seed?: number
  /** Seconds, for the stars' beat, as the field keeps it; 0 (the default) holds them still. */
  time?: number
}

/**
 * The field's own density: the device px per CSS px it draws at, and a cell's side in those px.
 * The field's geometry (DitherField's `geometry()`) has both; a layer that follows it makes its
 * cells exactly the field's, whatever the screen.
 */
export interface FieldDensity {
  readonly dpr: number
  readonly grainPx: number
}

/** The field's grain in its own device px, as the engine works it out. */
const grainPxOf = (grain: number, fieldDpr: number) => Math.max(2, Math.round(grain * fieldDpr))

/**
 * Where a canvas `width` × `height` CSS px, drawn at `dpr` device px per CSS px, with its top-left
 * corner at (`originX`, `originY`) on the viewport, lies on the field's lattice. The field's own dpr
 * is the screen's, up to FIELD_MAX_DPR, as the engine takes it: pass it as `fieldDpr` when the
 * canvas is drawn at another (it is the canvas's own by default), and the field's own grainPx as
 * `grainPx` to be sure of the field's cells (it is worked out from `grain` as the engine does by default).
 */
export function printGeometry(
  width: number,
  height: number,
  dpr: number,
  originX = 0,
  originY = 0,
  options: { fieldDpr?: number; grain?: number; grainPx?: number } = {},
): PrintGeometry {
  const fieldDpr = Math.min(FIELD_MAX_DPR, options.fieldDpr ?? dpr)
  const grainPx = options.grainPx ?? grainPxOf(options.grain ?? PRINT_GRAIN, fieldDpr)
  return place(null, width, height, dpr, originX, originY, fieldDpr, grainPx)
}

/** printGeometry's work, into `into` (its spans kept if they are long enough) or a new one. */
function place(into: Placement | null, width: number, height: number, dpr: number, originX: number, originY: number, fieldDpr: number, grainPx: number): Placement {
  const pixelWidth = Math.max(0, Math.round(width * dpr))
  const pixelHeight = Math.max(0, Math.round(height * dpr))
  // A canvas is shown on whole device px: so is its corner here, so its px fall on the field's.
  const ox = Math.round(originX * dpr) / dpr
  const oy = Math.round(originY * dpr) / dpr

  // The canvas on the field's device px, and its corners on the lattice, in cells. The lattice is
  // turned clockwise, so the top-left corner has the fewest columns, the top-right the fewest rows.
  const left = ox * fieldDpr
  const top = oy * fieldDpr
  const right = (ox + pixelWidth / dpr) * fieldDpr
  const bottom = (oy + pixelHeight / dpr) * fieldDpr
  const minU = Math.min((left * COS + top * SIN) / grainPx, (left * COS + bottom * SIN) / grainPx)
  const maxU = Math.max((right * COS + top * SIN) / grainPx, (right * COS + bottom * SIN) / grainPx)
  const minV = Math.min((top * COS - right * SIN) / grainPx, (top * COS - left * SIN) / grainPx)
  const maxV = Math.max((bottom * COS - left * SIN) / grainPx, (bottom * COS - right * SIN) / grainPx)
  const col0 = Math.floor((Math.floor(minU) - 1) / 8) * 8
  const row0 = Math.floor((Math.floor(minV) - 1) / 8) * 8
  const across = Math.ceil((Math.floor(maxU) + 2 - col0) / 8) * 8
  const down = Math.ceil((Math.floor(maxV) + 2 - row0) / 8) * 8

  // Each row's cells that reach the canvas: those whose middle lies within half a turned cell of it.
  const spans = into && into.spans.length >= down * 2 ? into.spans : new Int32Array(down * 2)
  const reach = (COS + SIN) / 2 + 0.01
  const x0 = left / grainPx - reach
  const x1 = right / grainPx + reach
  const y0 = top / grainPx - reach
  const y1 = bottom / grainPx + reach
  for (let j = 0; j < down; j++) {
    const v = row0 + j + 0.5
    let lo = (x0 + v * SIN) / COS
    let hi = (x1 + v * SIN) / COS
    if (SIN > 1e-9) {
      lo = Math.max(lo, (y0 - v * COS) / SIN)
      hi = Math.min(hi, (y1 - v * COS) / SIN)
    }
    const first = Math.max(0, Math.ceil(lo - 0.5) - col0)
    const last = Math.min(across, Math.floor(hi - 0.5) + 1 - col0)
    spans[j * 2] = first < last ? first : 0
    spans[j * 2 + 1] = first < last ? last : 0
  }
  const out = into ?? ({} as Placement)
  out.width = width
  out.height = height
  out.originX = ox
  out.originY = oy
  out.dpr = dpr
  out.pixelWidth = pixelWidth
  out.pixelHeight = pixelHeight
  out.fieldDpr = fieldDpr
  out.grainPx = grainPx
  out.col0 = col0
  out.row0 = row0
  out.across = across
  out.down = down
  out.spans = spans
  return out
}

/**
 * How the picture of one pixel a cell (the window, its pixel (0, 0) the cell (col0, row0)) lies on
 * the canvas, in its device px: the a–f of a canvas transform. A cell's middle is at its pixel's
 * middle.
 */
export function printTransform(geometry: PrintGeometry): [a: number, b: number, c: number, d: number, e: number, f: number] {
  const { grainPx, dpr, fieldDpr, col0, row0, originX, originY } = geometry
  const size = (grainPx * dpr) / fieldDpr
  const a = COS * size
  const b = SIN * size
  return [a, b, -b, a, col0 * a - row0 * b - originX * dpr, col0 * b + row0 * a - originY * dpr]
}

/** The cell of the lattice under a point of the canvas, in its device px. */
export function printCellAt(geometry: PrintGeometry, x: number, y: number): [col: number, row: number] {
  const { grainPx, dpr, fieldDpr, originX, originY } = geometry
  const fx = (originX + x / dpr) * fieldDpr
  const fy = (originY + y / dpr) * fieldDpr
  return [Math.floor((fx * COS + fy * SIN) / grainPx), Math.floor((fy * COS - fx * SIN) / grainPx)]
}

/**
 * The cell of the lattice under a point of the canvas in its CSS px, into `out` (column then row):
 * where a painter puts a single cell for PrintLayer.cells.
 */
export function printCellUnder(geometry: PrintGeometry, x: number, y: number, out: Int32Array = new Int32Array(2)): Int32Array {
  const { grainPx, fieldDpr, originX, originY } = geometry
  const fx = (originX + x) * fieldDpr
  const fy = (originY + y) * fieldDpr
  out[0] = Math.floor((fx * COS + fy * SIN) / grainPx)
  out[1] = Math.floor((fy * COS - fx * SIN) / grainPx)
  return out
}

/**
 * The part of the window an image can ink, into `out`: its first column and row and the ones after
 * the last, counted from col0 and row0, with a cell to spare all round, within the window. All 0 if
 * the image is empty or off the window.
 */
export function imageCells(image: LightImage, geometry: PrintGeometry, out: Int32Array = new Int32Array(4)): Int32Array {
  const { width, height, scale } = image
  const { grainPx, fieldDpr, originX, originY, col0, row0, across, down } = geometry
  out.fill(0)
  if (!(width > 0 && height > 0 && scale > 0 && Number.isFinite(image.x) && Number.isFinite(image.y))) return out
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (let corner = 0; corner < 4; corner++) {
    const x = (image.x + (corner & 1 ? width * scale : 0) + originX) * fieldDpr
    const y = (image.y + (corner & 2 ? height * scale : 0) + originY) * fieldDpr
    const u = (x * COS + y * SIN) / grainPx
    const v = (y * COS - x * SIN) / grainPx
    if (u < minU) minU = u
    if (u > maxU) maxU = u
    if (v < minV) minV = v
    if (v > maxV) maxV = v
  }
  const left = Math.max(0, Math.floor(minU) - 1 - col0)
  const top = Math.max(0, Math.floor(minV) - 1 - row0)
  const right = Math.min(across, Math.floor(maxU) + 2 - col0)
  const bottom = Math.min(down, Math.floor(maxV) + 2 - row0)
  if (right > left && bottom > top) {
    out[0] = left
    out[1] = top
    out[2] = right
    out[3] = bottom
  }
  return out
}

function checkImage(image: LightImage) {
  if (image.data.length < image.width * image.height * 4) throw new RangeError('printLayer: the light image holds fewer than width × height × 4 floats')
}

/** A part of the window with nothing in it yet: it takes in the first cell given to it. */
const EMPTY = [0x7fffffff, 0x7fffffff, 0, 0] as const
/** Whether a part of the window (first column and row, and the ones after the last) holds nothing. */
const none = (part: Int32Array) => part[2]! <= part[0]! || part[3]! <= part[1]!

/** Grows `box` to take in `part`. */
function takeIn(box: Int32Array, part: Int32Array) {
  if (none(part)) return
  if (part[0]! < box[0]!) box[0] = part[0]!
  if (part[1]! < box[1]!) box[1] = part[1]!
  if (part[2]! > box[2]!) box[2] = part[2]!
  if (part[3]! > box[3]!) box[3] = part[3]!
}

/**
 * `box` with a cell to spare round it, within the window, into `out`; all 0 if it holds nothing.
 * The spare cells are clear, so laying the picture on, turned, never cuts through an inked cell.
 */
function spared(box: Int32Array, geometry: PrintGeometry, out: Int32Array) {
  if (none(box)) {
    out.fill(0)
    return out
  }
  out[0] = Math.max(0, box[0]! - 1)
  out[1] = Math.max(0, box[1]! - 1)
  out[2] = Math.min(geometry.across, box[2]! + 1)
  out[3] = Math.min(geometry.down, box[3]! + 1)
  return out
}

/** Each window's sky for printCells, kept as its cells are first read: a cell's sky ink plus one, or 0 not read yet. */
const skies = new WeakMap<PrintGeometry, { col0: number; row0: number; across: number; down: number; sky: Uint8Array }>()
/** printCells' room for its words, grown when a window needs more. */
let scratch = new Uint32Array(0)

/**
 * Every cell of the canvas's window, as one ink (an index into INKS) or CLEAR, into `out` (at least
 * across × down long, row by row): the light under the cell's middle, its cover, and the matrix.
 * Cells that don't reach the canvas are CLEAR.
 */
export function printCells(image: LightImage, geometry: PrintGeometry, out: Uint8Array, options: PrintOptions = {}): Uint8Array {
  checkImage(image)
  const { col0, row0, across, down } = geometry
  const count = across * down
  let kept = skies.get(geometry)
  if (!kept || kept.col0 !== col0 || kept.row0 !== row0 || kept.across !== across || kept.down !== down) {
    kept = { col0, row0, across, down, sky: new Uint8Array(count) }
    skies.set(geometry, kept)
  }
  if (scratch.length < count) scratch = new Uint32Array(count)
  scratch.fill(CLEAR, 0, count)
  printWindow(image, geometry, scratch, across, kept.sky, SAME, options.seed ?? PRINT_SEED, options.time ?? 0, new Int32Array(EMPTY))
  for (let k = 0; k < count; k++) out[k] = scratch[k]!
  return out
}

/** Room for each sample row's covered run (coverRuns), grown when an image needs more. */
let runs = new Int32Array(0)
/** A block of BLOCK × BLOCK samples, and room for whether each of an image's blocks has any cover. */
const BLOCK = 16
let blocks = new Uint8Array(0)

/**
 * Each sample row's covered run, into `runs`, three numbers a row: the first and the last sample
 * with any cover (-1 and -2 for a row with none), and the first row from this one down that has
 * any (the image's height if none does). What lets printWindow pass over the clear stretches of a
 * sparse image (the weather's band, the route) without reading them a cell at a time.
 */
function coverRuns(image: LightImage): Int32Array {
  const { width, height, data } = image
  if (runs.length < height * 3 + 3) runs = new Int32Array(Math.max(height * 3 + 3, runs.length * 2))
  const across = Math.ceil(width / BLOCK)
  const count = across * Math.ceil(height / BLOCK)
  if (blocks.length < count) blocks = new Uint8Array(Math.max(count, blocks.length * 2))
  blocks.fill(0, 0, count)
  for (let j = 0; j < height; j++) {
    const row = j * width * 4 + 3
    let lo = 0
    while (lo < width && !(data[row + lo * 4]! > 0)) lo++
    if (lo === width) {
      runs[j * 3] = -1
      runs[j * 3 + 1] = -2
      continue
    }
    let hi = width - 1
    while (!(data[row + hi * 4]! > 0)) hi--
    runs[j * 3] = lo
    runs[j * 3 + 1] = hi
    // The blocks along the run with cover in them: a block found is passed over at once.
    const band = (j / BLOCK) | 0
    for (let i = lo; i <= hi; i++)
      if (data[row + i * 4]! > 0) {
        const b = band * across + ((i / BLOCK) | 0)
        blocks[b] = 1
        i = (((i / BLOCK) | 0) + 1) * BLOCK - 1
      }
  }
  runs[height * 3 + 2] = height
  for (let j = height - 1; j >= 0; j--) runs[j * 3 + 2] = runs[j * 3]! >= 0 ? j : runs[j * 3 + 5]!
  return runs
}

/**
 * Prints `image` into `out`, the window's cells row by row, `stride` apart: each cell the image inks
 * gets its ink's entry in `table`; every other cell is left as it is, so an image printed after
 * another lies over it. `sky`, laid out as `out`, keeps each cell's empty-sky ink once it is read,
 * plus one (0 not read yet). `box` (first column and row, and the ones after the last) grows to
 * take in every cell inked. Only the cells whose middle can fall on the image are visited, and the
 * clear stretches of a sparse image are passed over.
 */
function printWindow(
  image: LightImage,
  geometry: PrintGeometry,
  out: Uint32Array,
  stride: number,
  sky: Uint8Array,
  table: Uint32Array,
  seed: number,
  time: number,
  box: Int32Array,
): void {
  const { width, height, data, scale } = image
  if (!(width > 0 && height > 0 && scale > 0 && Number.isFinite(image.x) && Number.isFinite(image.y))) return
  time %= TIME_WRAP
  const beat = time > 0
  const { col0, row0, down, spans, grainPx, fieldDpr, originX, originY } = geometry
  const lastX = width - 1
  const lastY = height - 1
  const covered = coverRuns(image)
  const blockAcross = Math.ceil(width / BLOCK)
  // From one cell to the next along a row, in samples (the lattice is turned clockwise, so both are 0 or more).
  const stepX = (COS * grainPx) / fieldDpr / scale
  const stepY = (SIN * grainPx) / fieldDpr / scale
  const rowW = width * 4

  for (let j = 0; j < down; j++) {
    const first = spans[j * 2]!
    const last = spans[j * 2 + 1]!
    if (first >= last) continue
    const row = row0 + j
    const base = j * stride
    // The first cell's middle on the canvas, CSS px, and then in samples.
    const mv = (row + 0.5) * grainPx
    let mu = (col0 + first + 0.5) * grainPx
    const startX = ((mu * COS - mv * SIN) / fieldDpr - originX - image.x) / scale
    const startY = ((mu * SIN + mv * COS) / fieldDpr - originY - image.y) / scale
    // The run of the row whose middles can be on the image, with a cell to spare at each end (the
    // checks below settle those).
    let from = first + Math.max(0, Math.ceil(-startX / stepX) - 1)
    let to = first + Math.min(last - first, Math.floor((width - startX) / stepX) + 2)
    if (stepY > 0) {
      from = Math.max(from, first + Math.ceil(-startY / stepY) - 1)
      to = Math.min(to, first + Math.floor((height - startY) / stepY) + 2)
    } else if (startY < 0 || startY >= height) to = from
    if (from >= to) continue
    const matrixRow = (row & 7) << 3
    mu = (col0 + from + 0.5) * grainPx
    const fromX = ((mu * COS - mv * SIN) / fieldDpr - originX - image.x) / scale
    const fromY = ((mu * SIN + mv * COS) / fieldDpr - originY - image.y) / scale
    // The first and the last cell of this row inked.
    let lo = -1
    let hi = -1

    for (let i = from; i < to; i++) {
      const sx = fromX + (i - from) * stepX
      const sy = fromY + (i - from) * stepY
      // The sample the middle is in, the cover is read at.
      const nx = Math.floor(sx)
      const ny = Math.floor(sy)
      if (nx < 0 || ny < 0 || nx > lastX || ny > lastY) continue
      const col = col0 + i
      const cover = data[ny * rowW + nx * 4 + 3]!
      if (!(cover > 0)) {
        // Short of its sample row's covered run, or past it, the cells after it are clear too, until
        // they reach the next row with any cover (and, short of the run, until they reach it):
        // passed over at once, with a cell to spare at each end for the rounding.
        // Or, in a block of samples with no cover at all, until they leave it.
        const runFrom = covered[ny * 3]!
        let ahead = 0
        if (nx < runFrom || nx > covered[ny * 3 + 1]!) {
          const next = covered[(runFrom < 0 ? ny : ny + 1) * 3 + 2]!
          ahead = stepY > 0 ? Math.ceil((next - sy) / stepY) - 2 : to
          if (nx < runFrom) ahead = Math.min(ahead, Math.ceil((runFrom - sx) / stepX) - 2)
        }
        const blockX = (nx / BLOCK) | 0
        const blockY = (ny / BLOCK) | 0
        if (!blocks[blockY * blockAcross + blockX]) {
          const along = Math.ceil(((blockX + 1) * BLOCK - sx) / stepX) - 2
          const below = stepY > 0 ? Math.ceil(((blockY + 1) * BLOCK - sy) / stepY) - 2 : along
          ahead = Math.max(ahead, Math.min(along, below))
        }
        if (ahead > 0) i = Math.min(to, i + 1 + ahead) - 1
        continue
      }
      // Under a part cover, whether this cell is one of its share; printed as an ordered dither,
      // a cell short of it is the ground (or, picked by the matrix, left clear).
      if (seed === ORDERED_COVER) {
        if (RANK[matrixRow | (col & 7)]! + 0.5 >= cover * 64) {
          out[base + i] = table[VOID]!
          if (lo < 0) lo = i
          hi = i
          continue
        }
      } else if (seed === ORDERED_CLEAR) {
        if (RANK[matrixRow | (col & 7)]! + 0.5 >= cover * 64) continue
      } else if (cover < 1 && cellHash(col, row, seed) >= cover) continue

      // The four samples round the middle, the light is read between, held at the image's edge.
      const bx = sx - 0.5
      const by = sy - 0.5
      const lx = Math.floor(bx)
      const ly = Math.floor(by)
      const fx = bx - lx
      const fy = by - ly
      let p00: number, p10: number, p01: number, p11: number
      if (lx >= 0 && ly >= 0 && lx < lastX && ly < lastY) {
        p00 = ly * rowW + lx * 4
        p10 = p00 + 4
        p01 = p00 + rowW
        p11 = p01 + 4
      } else {
        const xa = lx < 0 ? 0 : lx > lastX ? lastX : lx
        const xb = lx + 1 > lastX ? lastX : lx + 1 < 0 ? 0 : lx + 1
        const ya = (ly < 0 ? 0 : ly > lastY ? lastY : ly) * rowW
        const yb = (ly + 1 > lastY ? lastY : ly + 1 < 0 ? 0 : ly + 1) * rowW
        p00 = ya + xa * 4
        p10 = ya + xb * 4
        p01 = yb + xa * 4
        p11 = yb + xb * 4
      }
      const gx = 1 - fx
      const gy = 1 - fy
      const c00 = data[p00 + 3]!
      const c10 = data[p10 + 3]!
      const c01 = data[p01 + 3]!
      const c11 = data[p11 + 3]!
      let red: number, green: number, blue: number
      if (c00 === 1 && c10 === 1 && c01 === 1 && c11 === 1) {
        // Inside a shape, all four whole: by nearness alone.
        const w00 = gx * gy
        const w10 = fx * gy
        const w01 = gx * fy
        const w11 = fx * fy
        red = w00 * data[p00]! + w10 * data[p10]! + w01 * data[p01]! + w11 * data[p11]!
        green = w00 * data[p00 + 1]! + w10 * data[p10 + 1]! + w01 * data[p01 + 1]! + w11 * data[p11 + 1]!
        blue = w00 * data[p00 + 2]! + w10 * data[p10 + 2]! + w01 * data[p01 + 2]! + w11 * data[p11 + 2]!
      } else {
        // Each sample counts by how near it is and by its cover, so a clear sample's light never bleeds in.
        const w00 = gx * gy * c00
        const w10 = fx * gy * c10
        const w01 = gx * fy * c01
        const w11 = fx * fy * c11
        const norm = 1 / (w00 + w10 + w01 + w11)
        red = (w00 * data[p00]! + w10 * data[p10]! + w01 * data[p01]! + w11 * data[p11]!) * norm
        green = (w00 * data[p00 + 1]! + w10 * data[p10 + 1]! + w01 * data[p01 + 1]! + w11 * data[p11 + 1]!) * norm
        blue = (w00 * data[p00 + 2]! + w10 * data[p10 + 2]! + w01 * data[p01 + 2]! + w11 * data[p11 + 2]!) * norm
      }

      // The cell's ink, by dither.ts cellInk's rule: red and green on over the cell's threshold, and
      // blue a step up for each of its steps it reaches. Worked out without branching, as the cells
      // of a dither are on and off with no pattern a branch could guess: red is over (rank + 0.5) / 64
      // just when ceil(red × 64 - 0.5) is more than the rank, and the sign of the difference says so.
      const m = matrixRow | (col & 7)
      const rank = RANK[m]!
      let state: number
      if (rank < TAIL_RANKS) {
        // One of the block's lowest ranks: its threshold is its own (dither.ts tailThreshold).
        const threshold = tailThreshold(col, row)
        const step = Math.min(BLUE_STEPS, Math.max(0, Math.floor(blue * BLUE_GAIN - BLUE_BIAS + BLUE_SPREAD * (0.5 - threshold) + 0.5)))
        state = (red > threshold ? 8 : 0) | (green > threshold ? 4 : 0) | step
      } else {
        const redOn = ((rank - (Math.min(64, Math.max(-1, Math.ceil(red * 64 - 0.5))) | 0)) >>> 31) << 3
        const greenOn = ((rank - (Math.min(64, Math.max(-1, Math.ceil(green * 64 - 0.5))) | 0)) >>> 31) << 2
        const step = Math.min(BLUE_STEPS, Math.max(0, Math.floor(blue * BLUE_GAIN - BLUE_BIAS + LEAN[m]! + 0.5))) | 0
        state = redOn | greenOn | step
      }
      const k = base + i
      let ink: number
      if (state) ink = STATE_TO_INK[state]!
      else {
        // Empty sky: its stars (dither.ts skyInk), read once a cell for each window.
        const known = sky[k]!
        ink = known ? known - 1 : (sky[k] = skyInk(col, row) + 1) - 1
        // A star holds for a few seconds, dims a step, and comes back.
        if (ink === PALE && beat && (time * (0.08 + 0.1 * cellHash(col, row, 5)) + cellHash(col, row, 9)) % 1 > 0.82) ink = DUST
      }
      out[k] = table[ink]!
      if (lo < 0) lo = i
      hi = i
    }
    if (lo >= 0) {
      if (lo < box[0]!) box[0] = lo
      if (hi + 1 > box[2]!) box[2] = hi + 1
      if (j < box[1]!) box[1] = j
      if (j + 1 > box[3]!) box[3] = j + 1
    }
  }
}

/**
 * Sets single cells into `out` (laid out as printWindow's): `count` of them from `list`, three
 * numbers each, the cell's column and row on the lattice and its ink (CLEAR clears it). Cells off
 * the window are passed over. `box` grows to take in every cell inked.
 */
function setCells(list: ArrayLike<number>, count: number, geometry: PrintGeometry, out: Uint32Array, stride: number, box: Int32Array): void {
  const { col0, row0, across, down } = geometry
  const n = Math.min(count, Math.floor(list.length / 3))
  for (let k = 0; k < n; k++) {
    const i = list[k * 3]! - col0
    const j = list[k * 3 + 1]! - row0
    if (!(i >= 0 && j >= 0 && i < across && j < down)) continue
    const ink = list[k * 3 + 2]!
    const inked = ink >= 0 && ink < INKS.length
    out[j * stride + i] = inked ? WORDS[ink]! : 0
    if (!inked) continue
    if (i < box[0]!) box[0] = i
    if (i + 1 > box[2]!) box[2] = i + 1
    if (j < box[1]!) box[1] = j
    if (j + 1 > box[3]!) box[3] = j + 1
  }
}

/**
 * The cells of a canvas's window as the CPU prints them, a frame at a time: one RGBA word a cell
 * (0 where it is clear), row by row, `stride` words a row, ready to be put on a canvas whole. Its
 * room only grows, with some to spare, so a canvas that moves or changes size a little doesn't make
 * it again; only the part inked since begin is ever written, cleared or sent. Needs no DOM.
 */
export class CellPicture {
  /** The cells, one RGBA word each, `stride` to a row and `rows` rows: what a canvas's ImageData lays over. */
  words = new Uint32Array(0)
  stride = 0
  rows = 0
  /**
   * The part of the window printed since begin, once finish has worked it out, with a clear cell to
   * spare all round: first column and row, and the ones after the last (all 0 if nothing is inked).
   */
  readonly box = new Int32Array(4)
  private geometry: PrintGeometry | null = null
  /** The cells inked since begin, as they are printed. */
  private readonly inked = new Int32Array(EMPTY)
  /** What was sent last frame, cleared at the next begin. */
  private readonly sent = new Int32Array(4)
  /** Each cell's empty-sky ink plus one, or 0 not read yet, for the window at (skyCol0, skyRow0). */
  private sky = new Uint8Array(0)
  private skyCol0 = 0
  private skyRow0 = 0

  /** Starts a frame of the canvas `geometry` places: last frame's cells go. */
  begin(geometry: PrintGeometry): void {
    const { across, down, col0, row0 } = geometry
    this.geometry = geometry
    if (across > this.stride || down > this.rows) {
      // Room for this window and a little more, so the next ones fit too.
      this.stride = Math.ceil((Math.max(across, this.stride) + 32) / 16) * 16
      this.rows = Math.ceil((Math.max(down, this.rows) + 32) / 16) * 16
      this.words = new Uint32Array(this.stride * this.rows)
      this.sky = new Uint8Array(this.stride * this.rows)
      this.sent.fill(0)
      this.skyCol0 = col0
      this.skyRow0 = row0
    } else {
      // Clear what was there; the rest is clear already.
      const sent = this.sent
      for (let j = sent[1]!; j < sent[3]!; j++) this.words.fill(0, j * this.stride + sent[0]!, j * this.stride + sent[2]!)
      this.sent.fill(0)
      if (col0 !== this.skyCol0 || row0 !== this.skyRow0) this.moveSky(col0, row0)
    }
    this.inked.set(EMPTY)
    this.box.fill(0)
  }

  /** Prints a picture of light over what is there. */
  print(image: LightImage, seed = PRINT_SEED, time = 0): void {
    const { geometry } = this
    if (!geometry) return
    checkImage(image)
    printWindow(image, geometry, this.words, this.stride, this.sky, WORDS, seed, time, this.inked)
  }

  /** Sets single cells: `count` of them in `list`, each its column and row on the lattice and its ink. */
  cells(list: ArrayLike<number>, count: number): void {
    const { geometry } = this
    if (!geometry) return
    setCells(list, count, geometry, this.words, this.stride, this.inked)
  }

  /** Lays cells printed elsewhere (printedCells) over what is there, as they are: only their inked cells. */
  stamp(printed: PrintedCells): void {
    const { geometry, words, stride, inked } = this
    if (!geometry) return
    const i0 = Math.max(0, printed.col - geometry.col0)
    const j0 = Math.max(0, printed.row - geometry.row0)
    const i1 = Math.min(geometry.across, printed.col - geometry.col0 + printed.width)
    const j1 = Math.min(geometry.down, printed.row - geometry.row0 + printed.height)
    if (i1 <= i0 || j1 <= j0) return
    const { data, width } = printed
    for (let j = j0; j < j1; j++) {
      const from = (j - (printed.row - geometry.row0)) * width - (printed.col - geometry.col0)
      const at = j * stride
      for (let i = i0; i < i1; i++) {
        const word = data[from + i]!
        if (word !== 0) words[at + i] = word
      }
    }
    if (i0 < inked[0]!) inked[0] = i0
    if (j0 < inked[1]!) inked[1] = j0
    if (i1 > inked[2]!) inked[2] = i1
    if (j1 > inked[3]!) inked[3] = j1
  }

  /** Ends the frame: works out `box`, the part to send, and keeps it to clear at the next begin. Whether anything is inked. */
  finish(): boolean {
    if (!this.geometry) return false
    spared(this.inked, this.geometry, this.box)
    this.sent.set(this.box)
    return !none(this.box)
  }

  /** The kept sky, moved with the window: what is still in it kept, the rest to be read again. */
  private moveSky(col0: number, row0: number) {
    const { sky, stride, rows } = this
    const dc = col0 - this.skyCol0
    const dr = row0 - this.skyRow0
    this.skyCol0 = col0
    this.skyRow0 = row0
    if (Math.abs(dc) >= stride || Math.abs(dr) >= rows) {
      sky.fill(0)
      return
    }
    // Row j now holds what row j + dr held, each cell what the one dc along held: rows taken from
    // further on are moved first, so none is written over before it is read.
    const lo = Math.max(0, -dc)
    const hi = Math.min(stride, stride - dc)
    const down = dr >= 0
    for (let n = 0; n < rows; n++) {
      const j = down ? n : rows - 1 - n
      const at = j * stride
      const source = j + dr
      if (source < 0 || source >= rows) {
        sky.fill(0, at, at + stride)
        continue
      }
      sky.copyWithin(at + lo, source * stride + lo + dc, source * stride + hi + dc)
      if (lo > 0) sky.fill(0, at, at + lo)
      if (hi < stride) sky.fill(0, at + hi, at + stride)
    }
  }
}

/**
 * The print as the canvas shows it: RGBA for each of its device px (pixelWidth × pixelHeight × 4),
 * the ink of the cell under the px's middle, or all zero where the cell is clear. For offline
 * renders and tests; the layer draws the same by laying printCells' picture on with
 * printTransform. `cells` is scratch room for printCells (across × down), made if not given.
 */
export function printPixels(
  image: LightImage,
  geometry: PrintGeometry,
  out: Uint8ClampedArray | Uint8Array,
  options: PrintOptions = {},
  cells: Uint8Array = new Uint8Array(geometry.across * geometry.down),
): Uint8ClampedArray | Uint8Array {
  printCells(image, geometry, cells, options)
  const { pixelWidth, pixelHeight, col0, row0, across, down } = geometry
  for (let y = 0; y < pixelHeight; y++)
    for (let x = 0; x < pixelWidth; x++) {
      const [col, row] = printCellAt(geometry, x + 0.5, y + 0.5)
      const i = col - col0
      const j = row - row0
      const ink = i >= 0 && j >= 0 && i < across && j < down ? cells[j * across + i]! : CLEAR
      const o = (y * pixelWidth + x) * 4
      if (ink === CLEAR) {
        out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0
      } else {
        const rgb = INKS[ink]!
        out[o] = rgb[0]
        out[o + 1] = rgb[1]
        out[o + 2] = rgb[2]
        out[o + 3] = 255
      }
    }
  return out
}

/**
 * A light image over a box of a canvas (CSS px), `scale` CSS px a sample, reaching a sample past
 * the box on every side, so the cells on the box's edge, whose middles can lie just outside it, are
 * still under it. All clear to begin with.
 */
export function createLightImage(box: { x: number; y: number; width: number; height: number }, scale = 3): LightImage {
  const width = Math.max(1, Math.ceil(box.width / scale) + 2)
  const height = Math.max(1, Math.ceil(box.height / scale) + 2)
  return { width, height, data: new Float32Array(width * height * 4), x: box.x - scale, y: box.y - scale, scale }
}

// ---------------------------------------------------------------------------------------------
// The GPU: one context for every layer on the page. Each layer keeps its own picture of one pixel a
// cell there, prints into it image by image, and at the end of its frame has the part it inked
// copied onto the context's own canvas, from which it lays it onto its canvas at once.

const FULL_SCREEN = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`

// One fragment a cell of the window, the window's cell (i, j) at the picture's pixel (i, j). Each
// reads the light under its middle and its cover, as printWindow does, line for line, and is one
// ink, or leaves what is under it.
const PRINT_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform highp sampler2D uLight;
uniform ivec2 uLightSize;
uniform vec3 uImage;
uniform ivec2 uWindow;
uniform vec2 uOrigin;
uniform float uGrain;
uniform float uFieldDpr;
uniform vec2 uTilt;
uniform int uSeed;
uniform float uTime;

out vec4 fragColor;
${DITHER_GLSL}
void main() {
  ivec2 cell = uWindow + ivec2(gl_FragCoord.xy);
  vec2 mid = (vec2(cell) + 0.5) * uGrain;
  vec2 css = vec2(mid.x * uTilt.x - mid.y * uTilt.y, mid.x * uTilt.y + mid.y * uTilt.x) / uFieldDpr - uOrigin;
  vec2 at = (css - uImage.xy) / uImage.z;
  // The four samples round the middle, the light is read between; the one it is in, the cover is read at.
  vec2 b = at - 0.5;
  vec2 low = floor(b);
  vec2 f = b - low;
  ivec2 near = ivec2(floor(at));
  if (near.x < 0 || near.y < 0 || near.x >= uLightSize.x || near.y >= uLightSize.y) discard;
  float cover = texelFetch(uLight, near, 0).a;
  if (!(cover > 0.0)) discard;
  if (uSeed == ${ORDERED_COVER}) {
    // An ordered dither of the cover: short of it, the ground.
    if (float(bayerRank(cell)) + 0.5 >= cover * 64.0) {
      fragColor = vec4(INKS[${VOID}], 1.0);
      return;
    }
  } else if (uSeed == ${ORDERED_CLEAR}) {
    // An ordered dither of the cover: short of it, clear.
    if (float(bayerRank(cell)) + 0.5 >= cover * 64.0) discard;
  } else if (cover < 1.0 && cellHash(cell, uSeed) >= cover) discard;

  // Each sample counts by how near it is and by its cover, so a clear sample's light never bleeds in.
  ivec2 last = uLightSize - 1;
  ivec2 p0 = clamp(ivec2(low), ivec2(0), last);
  ivec2 p1 = clamp(ivec2(low) + 1, ivec2(0), last);
  vec4 a00 = texelFetch(uLight, p0, 0);
  vec4 a10 = texelFetch(uLight, ivec2(p1.x, p0.y), 0);
  vec4 a01 = texelFetch(uLight, ivec2(p0.x, p1.y), 0);
  vec4 a11 = texelFetch(uLight, p1, 0);
  vec2 g = 1.0 - f;
  float w00 = g.x * g.y * a00.a;
  float w10 = f.x * g.y * a10.a;
  float w01 = g.x * f.y * a01.a;
  float w11 = f.x * f.y * a11.a;
  float norm = 1.0 / (w00 + w10 + w01 + w11);
  vec3 light = (w00 * a00.rgb + w10 * a10.rgb + w01 * a01.rgb + w11 * a11.rgb) * norm;

  int ink = ditherInk(light, 0.0, cell);
  if (ink == ${PALE} && uTime > 0.0) {
    float beat = fract(uTime * (0.08 + 0.1 * cellHash(cell, 5)) + cellHash(cell, 9));
    if (beat > 0.82) ink = ${DUST};
  }
  fragColor = vec4(INKS[ink], 1.0);
}
`

// Single cells, a point each: its column and row on the lattice and its ink, at its own pixel of
// the picture; off the window, nowhere.
const CELL_VERTEX = `#version 300 es
layout(location = 0) in ivec3 aCell;
uniform ivec2 uWindow;
uniform ivec2 uAcross;
uniform vec2 uPicture;
flat out int vInk;
void main() {
  ivec2 at = aCell.xy - uWindow;
  vInk = aCell.z;
  gl_PointSize = 1.0;
  if (at.x < 0 || at.y < 0 || at.x >= uAcross.x || at.y >= uAcross.y) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  gl_Position = vec4((vec2(at) + 0.5) / uPicture * 2.0 - 1.0, 0.0, 1.0);
}
`

const CELL_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
flat in int vInk;
out vec4 fragColor;
${DITHER_GLSL}
void main() {
  fragColor = vInk >= 0 && vInk < ${INKS.length} ? vec4(INKS[vInk], 1.0) : vec4(0.0);
}
`

// The picture's part onto the context's canvas, the window's first row at the canvas's top, as a
// 2D canvas reads it.
const COPY_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uPicture;
uniform int uTop;
out vec4 fragColor;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  fragColor = texelFetch(uPicture, ivec2(at.x, uTop - at.y), 0);
}
`

const PRINT_UNIFORMS = ['uLight', 'uLightSize', 'uImage', 'uWindow', 'uOrigin', 'uGrain', 'uFieldDpr', 'uTilt', 'uSeed', 'uTime'] as const
const CELL_UNIFORMS = ['uWindow', 'uAcross', 'uPicture'] as const
const COPY_UNIFORMS = ['uPicture', 'uTop'] as const
type Uniforms<T extends readonly string[]> = Record<T[number], WebGLUniformLocation | null>

/** Texture units: the light, and the picture being copied. */
const UNIT_LIGHT = 0
const UNIT_PICTURE = 1

interface GLState {
  print: WebGLProgram
  printUniforms: Uniforms<typeof PRINT_UNIFORMS>
  cell: WebGLProgram
  cellUniforms: Uniforms<typeof CELL_UNIFORMS>
  copy: WebGLProgram
  copyUniforms: Uniforms<typeof COPY_UNIFORMS>
  /** No attributes: the full-screen triangle. */
  empty: WebGLVertexArrayObject
  /** The single cells' list, and how many numbers it has room for. */
  points: WebGLVertexArrayObject
  pointBuffer: WebGLBuffer
  pointRoom: number
  light: WebGLTexture
  lightWidth: number
  lightHeight: number
  maxTexture: number
}

/** A layer's picture of one pixel a cell on the GPU, made by the printer for the context it is in. */
interface GLPicture {
  texture: WebGLTexture | null
  framebuffer: WebGLFramebuffer | null
  width: number
  height: number
  /** The printer's context the picture was made in: it is made again after the context comes back. */
  made: number
}

const newPicture = (): GLPicture => ({ texture: null, framebuffer: null, width: 0, height: 0, made: -1 })

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Could not create a shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    const log = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(`Shader failed to compile: ${log}`)
  }
  return shader
}

function link<T extends readonly string[]>(gl: WebGL2RenderingContext, vertexSource: string, fragmentSource: string, names: T): [WebGLProgram, Uniforms<T>] {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram()
  if (!program) throw new Error('Could not create a shader program')
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const log = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(`Shader program failed to link: ${log}`)
  }
  const uniforms = {} as Uniforms<T>
  for (const name of names) uniforms[name as T[number]] = gl.getUniformLocation(program, name)
  return [program, uniforms]
}

class GLPrinter {
  readonly canvas: HTMLCanvasElement
  readonly gl: WebGL2RenderingContext
  private state: GLState | null
  /** Counts the contexts it has had: each layer's picture is made again in a new one. */
  context = 0
  users = 0

  constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas
    this.gl = gl
    this.state = this.init()
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  /** Whether it can draw now: false while its context is lost. */
  get ready() {
    return this.state !== null && !this.gl.isContextLost()
  }

  /**
   * Readies a layer's picture for a frame of a window `across` × `down`: made or grown if it must
   * be, and cleared. False if it can't be (the context is lost, or the window is too big).
   */
  begin(picture: GLPicture, across: number, down: number): boolean {
    const { gl, state } = this
    if (!state || gl.isContextLost()) return false
    if (across > state.maxTexture || down > state.maxTexture) return false
    if (picture.made !== this.context) {
      picture.texture = picture.framebuffer = null
      picture.width = picture.height = 0
      picture.made = this.context
    }
    if (!picture.texture || !picture.framebuffer || across > picture.width || down > picture.height) {
      // Only grows, a little past what is asked, so a canvas that moves doesn't make it again.
      const width = Math.min(state.maxTexture, Math.ceil((Math.max(across, picture.width) + 32) / 64) * 64)
      const height = Math.min(state.maxTexture, Math.ceil((Math.max(down, picture.height) + 32) / 64) * 64)
      const texture = picture.texture ?? gl.createTexture()
      const framebuffer = picture.framebuffer ?? gl.createFramebuffer()
      if (!texture || !framebuffer) return false
      gl.activeTexture(gl.TEXTURE0 + UNIT_PICTURE)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
      picture.texture = texture
      picture.framebuffer = framebuffer
      picture.width = width
      picture.height = height
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.framebuffer)
    gl.viewport(0, 0, picture.width, picture.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return !gl.isContextLost()
  }

  /** Prints the cells of the window's `part` (first column and row, and the ones after the last) into a layer's picture. */
  print(picture: GLPicture, image: LightImage, geometry: PrintGeometry, part: Int32Array, seed: number, time: number): boolean {
    const { gl, state } = this
    if (!state || gl.isContextLost() || picture.made !== this.context || !picture.framebuffer) return false
    const { width, height } = image
    if (width > state.maxTexture || height > state.maxTexture) return false
    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.framebuffer)
    gl.useProgram(state.print)
    gl.bindVertexArray(state.empty)
    gl.activeTexture(gl.TEXTURE0 + UNIT_LIGHT)
    gl.bindTexture(gl.TEXTURE_2D, state.light)
    // The light texture only grows too, so every layer's light, of whatever size, goes into its
    // corner without making a new one; the shader reads only the image's part.
    if (width > state.lightWidth || height > state.lightHeight) {
      state.lightWidth = Math.min(state.maxTexture, Math.max(state.lightWidth, Math.ceil(width / 64) * 64))
      state.lightHeight = Math.min(state.maxTexture, Math.max(state.lightHeight, Math.ceil(height / 64) * 64))
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, state.lightWidth, state.lightHeight, 0, gl.RGBA, gl.FLOAT, null)
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.FLOAT, image.data, 0)
    const u = state.printUniforms
    gl.uniform2i(u.uLightSize, width, height)
    gl.uniform3f(u.uImage, image.x, image.y, image.scale)
    gl.uniform2i(u.uWindow, geometry.col0, geometry.row0)
    gl.uniform2f(u.uOrigin, geometry.originX, geometry.originY)
    gl.uniform1f(u.uGrain, geometry.grainPx)
    gl.uniform1f(u.uFieldDpr, geometry.fieldDpr)
    gl.uniform1i(u.uSeed, seed)
    gl.uniform1f(u.uTime, time)
    gl.viewport(part[0]!, part[1]!, part[2]! - part[0]!, part[3]! - part[1]!)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return true
  }

  /** Sets single cells into a layer's picture: `count` from `list`, each its column, row and ink. */
  cells(picture: GLPicture, geometry: PrintGeometry, list: Int32Array, count: number): boolean {
    const { gl, state } = this
    if (!state || gl.isContextLost() || picture.made !== this.context || !picture.framebuffer) return false
    const numbers = Math.min(count, Math.floor(list.length / 3)) * 3
    if (numbers <= 0) return true
    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.framebuffer)
    gl.viewport(0, 0, picture.width, picture.height)
    gl.useProgram(state.cell)
    gl.bindVertexArray(state.points)
    gl.bindBuffer(gl.ARRAY_BUFFER, state.pointBuffer)
    if (numbers > state.pointRoom) {
      state.pointRoom = Math.ceil((numbers * 1.5) / 3) * 3
      gl.bufferData(gl.ARRAY_BUFFER, state.pointRoom * 4, gl.DYNAMIC_DRAW)
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, list, 0, numbers)
    const u = state.cellUniforms
    gl.uniform2i(u.uWindow, geometry.col0, geometry.row0)
    gl.uniform2i(u.uAcross, geometry.across, geometry.down)
    gl.uniform2f(u.uPicture, picture.width, picture.height)
    gl.drawArrays(gl.POINTS, 0, numbers / 3)
    return true
  }

  /**
   * Copies a layer's picture's `box` (first column and row, and the ones after the last) to the
   * same place on this canvas, its rows from the top, for the layer to lay onto its own canvas.
   */
  copy(picture: GLPicture, box: Int32Array): boolean {
    const { gl, state, canvas } = this
    if (!state || gl.isContextLost() || picture.made !== this.context || !picture.texture) return false
    const left = box[0]!
    const top = box[1]!
    const right = box[2]!
    const bottom = box[3]!
    // The canvas only grows, so layers of different sizes share it without reallocating it each frame.
    if (canvas.width < right || canvas.height < bottom) {
      canvas.width = Math.max(canvas.width, Math.ceil(right / 64) * 64)
      canvas.height = Math.max(canvas.height, Math.ceil(bottom / 64) * 64)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.useProgram(state.copy)
    gl.bindVertexArray(state.empty)
    gl.activeTexture(gl.TEXTURE0 + UNIT_PICTURE)
    gl.bindTexture(gl.TEXTURE_2D, picture.texture)
    gl.uniform1i(state.copyUniforms.uTop, canvas.height - 1)
    gl.viewport(left, canvas.height - bottom, right - left, bottom - top)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // Off its unit again, so the next print into it reads no picture it is drawing into.
    gl.bindTexture(gl.TEXTURE_2D, null)
    return !gl.isContextLost()
  }

  /** Lets go of a layer's picture. */
  release(picture: GLPicture): void {
    const { gl } = this
    if (picture.made === this.context && !gl.isContextLost()) {
      if (picture.texture) gl.deleteTexture(picture.texture)
      if (picture.framebuffer) gl.deleteFramebuffer(picture.framebuffer)
    }
    picture.texture = picture.framebuffer = null
    picture.width = picture.height = 0
    picture.made = -1
  }

  destroy(): void {
    const { gl, state, canvas } = this
    canvas.removeEventListener('webglcontextlost', this.onLost)
    canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this.state = null
    if (state && !gl.isContextLost()) {
      gl.deleteTexture(state.light)
      gl.deleteBuffer(state.pointBuffer)
      gl.deleteVertexArray(state.empty)
      gl.deleteVertexArray(state.points)
      gl.deleteProgram(state.print)
      gl.deleteProgram(state.cell)
      gl.deleteProgram(state.copy)
    }
    // Hand the context back now rather than when it is collected.
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    canvas.width = canvas.height = 1
  }

  private init(): GLState {
    const { gl } = this
    const [print, printUniforms] = link(gl, FULL_SCREEN, PRINT_SHADER, PRINT_UNIFORMS)
    const [cell, cellUniforms] = link(gl, CELL_VERTEX, CELL_FRAGMENT, CELL_UNIFORMS)
    const [copy, copyUniforms] = link(gl, FULL_SCREEN, COPY_SHADER, COPY_UNIFORMS)
    const empty = gl.createVertexArray()
    const points = gl.createVertexArray()
    const pointBuffer = gl.createBuffer()
    if (!empty || !points || !pointBuffer) throw new Error('Could not create a vertex array')
    gl.bindVertexArray(points)
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribIPointer(0, 3, gl.INT, 12, 0)
    gl.bindVertexArray(null)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.DITHER)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)

    // Full floats, read a sample at a time (texelFetch): the shader does its own reading between
    // samples, as printWindow does, rather than leave it to the texture unit's coarser weights.
    const light = gl.createTexture()
    if (!light) throw new Error('Could not create a texture')
    gl.activeTexture(gl.TEXTURE0 + UNIT_LIGHT)
    gl.bindTexture(gl.TEXTURE_2D, light)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    gl.useProgram(print)
    gl.uniform1i(printUniforms.uLight, UNIT_LIGHT)
    gl.uniform2f(printUniforms.uTilt, COS, SIN)
    gl.useProgram(copy)
    gl.uniform1i(copyUniforms.uPicture, UNIT_PICTURE)
    gl.clearColor(0, 0, 0, 0)
    return {
      print,
      printUniforms,
      cell,
      cellUniforms,
      copy,
      copyUniforms,
      empty,
      points,
      pointBuffer,
      pointRoom: 0,
      light,
      lightWidth: -1,
      lightHeight: -1,
      maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    }
  }

  private readonly onLost = (event: Event): void => {
    // Ask for the context back; until it comes, layers draw on the CPU.
    event.preventDefault()
    this.state = null
  }

  private readonly onRestored = (): void => {
    this.context++
    try {
      this.state = this.init()
    } catch (error) {
      console.warn('[printLayer] Could not restore the WebGL context; drawing on the CPU.', error)
    }
  }
}

/** The page's one GPU printer, while any layer uses it; false once WebGL2 has been found missing. */
let shared: GLPrinter | null | false = null

function acquirePrinter(): GLPrinter | null {
  if (shared === false || typeof document === 'undefined') return null
  if (!shared) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      // The layer copies the cells out at once, but a kept buffer makes that copy safe at any time.
      preserveDrawingBuffer: true,
    })
    if (!gl) {
      shared = false
      return null
    }
    try {
      shared = new GLPrinter(canvas, gl)
    } catch (error) {
      console.warn('[printLayer] WebGL2 setup failed; drawing on the CPU.', error)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      shared = false
      return null
    }
  }
  shared.users++
  return shared
}

function releasePrinter(printer: GLPrinter): void {
  printer.users--
  if (printer.users > 0 || shared !== printer) return
  printer.destroy()
  shared = null
}

/**
 * The canvas of the page's GPU printer, while any layer is printing on the GPU; null otherwise. For
 * checks that lose and restore its context (WEBGL_lose_context) and see the layers keep printing.
 */
export function sharedPrinterCanvas(): HTMLCanvasElement | null {
  return shared ? shared.canvas : null
}

// ---------------------------------------------------------------------------------------------
// The layer.

export interface PrintLayer {
  /** How it drew its last frame: on the GPU, on the CPU, or not yet (before its first). */
  readonly kind: 'webgl2' | 'canvas2d' | 'none'
  /**
   * Where its canvas lies on the lattice, once resized. A new object whenever that changes, so
   * comparing it with the last one says whether what the canvas shows must be printed again.
   */
  readonly geometry: PrintGeometry | null
  /**
   * The canvas it draws on: `width` × `height` CSS px at `dpr` device px per CSS px (its drawing
   * buffer is round(width × dpr) × round(height × dpr)), with its top-left corner at (`originX`,
   * `originY`) on the viewport, CSS px. Call again whenever any of these change; a move alone is
   * cheap, and nothing at all is done if nothing changed. Whether the canvas's place on the lattice
   * changed, so what it shows must be printed again.
   */
  resize(width: number, height: number, dpr: number, originX?: number, originY?: number): boolean
  /**
   * The field the layer's cells must match: its own device px per CSS px and its cells' side in
   * those (DitherField's `geometry()`, or anything with `dpr` and `grainPx`). Without it the field
   * is taken to draw at the canvas's own dpr, up to FIELD_MAX_DPR, with the layer's grain. Takes
   * effect at the next resize.
   */
  setField(field: FieldDensity | null): void
  /**
   * Starts a frame: what the canvas shows is printed afresh, image by image (print, cells), and
   * laid on at end. `time` (seconds) sets the stars' beat, 0 holds them still, and `seed` the hash
   * that picks a part cover's cells, for every image of the frame that doesn't give its own.
   */
  begin(options?: { time?: number; seed?: number }): void
  /**
   * Prints a picture of light over what this frame holds so far: its inked cells cover what is
   * under them, and the cells it leaves clear show it. The image must stay as it is until end.
   */
  print(image: LightImage, options?: { time?: number; seed?: number }): void
  /**
   * Sets single cells, over what this frame holds so far: `count` of them from `list`, three
   * numbers each, the cell's column and row on the lattice (printCellUnder) and its ink, an index
   * into INKS (CLEAR clears the cell). For marks of a cell or two, where a picture of light would
   * be nearly all empty. The list must stay as it is until end.
   */
  cells(list: Int32Array, count: number): void
  /**
   * Lays cells printed elsewhere (printedCells, on a worker) over what this frame holds so far, as
   * they are. Only where the frame is printed on the CPU, and only if they were printed for this
   * layer's geometry as it is: whether it did. Where it didn't, print the light itself instead.
   */
  stamp(printed: PrintedCells, geometry: PrintGeometry): boolean
  /**
   * Ends the frame: lays everything printed since begin onto `target`, the 2D context of the
   * canvas given to resize, in one go. Clears the canvas first unless `clear` is false. Leaves the
   * context's transform and state as it found them.
   */
  end(target: CanvasRenderingContext2D, options?: { clear?: boolean }): void
  /**
   * Prints one image onto `target` at once: begin, print and end. Clears the canvas first unless
   * `clear` is false, so a second image can be printed over the first (but a frame of several is
   * far cheaper as one begin and end).
   */
  draw(target: CanvasRenderingContext2D, image: LightImage, options?: { clear?: boolean; time?: number; seed?: number }): void
  /** Lets go of its GPU context and its buffers. */
  destroy(): void
}

export interface PrintLayerOptions {
  /**
   * Where to work the cells out: on the GPU where it can, and on the CPU while it can't ('auto', the
   * default, or 'webgl2'), or always on the CPU ('canvas2d').
   */
  renderer?: 'auto' | 'webgl2' | 'canvas2d'
  /** A cell's side in CSS px: the field's grain (PRINT_GRAIN) unless the page's field has its own. */
  grain?: number
  /** The seed of the hash that picks which cells a part cover inks (PRINT_SEED by default). */
  seed?: number
  /** The field's own device px per CSS px, when the layer isn't given the field itself (setField). */
  fieldDpr?: number
}

/** One thing printed in a frame, kept until its end in case it must be printed again on the CPU. */
type Printed = { image: LightImage | null; list: Int32Array | null; count: number; seed: number; time: number }

class Layer implements PrintLayer {
  private readonly options: PrintLayerOptions
  geometry: PrintGeometry | null = null
  kind: 'webgl2' | 'canvas2d' | 'none' = 'none'
  /** The two places on the lattice it fills in turn, so a move makes nothing new. */
  private readonly places: [Placement | null, Placement | null] = [null, null]
  private field: FieldDensity | null = null
  /** How the picture of one pixel a cell lies on the canvas (printTransform). */
  private transform: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0]
  private printer: GLPrinter | null = null
  private triedPrinter = false
  private readonly gpu: GLPicture = newPicture()
  /** The CPU's picture, and the canvas it is put on, made when first needed. */
  private cpu: CellPicture | null = null
  private cellCanvas: HTMLCanvasElement | null = null
  private cellCtx: CanvasRenderingContext2D | null = null
  private picture: ImageData | null = null
  /** The part of the CPU's canvas put on it last frame. */
  private readonly put = new Int32Array(4)
  /** The frame: whether one is open, whether on the GPU, its stars' time and seed, and what it printed. */
  private open = false
  private onGpu = false
  private time = 0
  private seed = PRINT_SEED
  private readonly printed: Printed[] = []
  private count = 0
  /** Scratch: the part an image can reach; the GPU frame's part so far; the part laid on. */
  private readonly part = new Int32Array(4)
  private readonly reach = new Int32Array(EMPTY)
  private readonly box = new Int32Array(4)
  /** Scratch: the part copied off the GPU, a cell wider than the part laid on. */
  private readonly wide = new Int32Array(4)
  private destroyed = false

  constructor(options: PrintLayerOptions) {
    this.options = options
  }

  resize(width: number, height: number, dpr: number, originX = 0, originY = 0): boolean {
    const fieldDpr = Math.min(FIELD_MAX_DPR, this.field?.dpr ?? this.options.fieldDpr ?? dpr)
    const grainPx = this.field?.grainPx ?? grainPxOf(this.options.grain ?? PRINT_GRAIN, fieldDpr)
    const was = this.geometry
    // Nothing to do if nothing has changed (the corner is compared as it is snapped to device px).
    if (
      was &&
      was.width === width &&
      was.height === height &&
      was.dpr === dpr &&
      was.fieldDpr === fieldDpr &&
      was.grainPx === grainPx &&
      was.originX === Math.round(originX * dpr) / dpr &&
      was.originY === Math.round(originY * dpr) / dpr
    )
      return false
    // The one not in use, filled in afresh.
    const next = was === this.places[0] ? 1 : 0
    const geometry = (this.places[next] = place(this.places[next], width, height, dpr, originX, originY, fieldDpr, grainPx))
    this.geometry = geometry
    this.transform = printTransform(geometry)
    return true
  }

  setField(field: FieldDensity | null): void {
    this.field = field && field.dpr > 0 && field.grainPx > 0 ? { dpr: field.dpr, grainPx: field.grainPx } : null
  }

  begin(options: { time?: number; seed?: number } = {}): void {
    this.open = false
    this.clearPrinted()
    const { geometry } = this
    if (!geometry || this.destroyed) return
    this.open = true
    this.time = (options.time ?? 0) % TIME_WRAP
    this.seed = options.seed ?? this.options.seed ?? PRINT_SEED
    this.reach.set(EMPTY)
    const printer = this.gpuPrinter()
    this.onGpu = printer !== null && printer.ready && printer.begin(this.gpu, geometry.across, geometry.down)
    if (!this.onGpu) this.cpuPicture().begin(geometry)
  }

  print(image: LightImage, options: { time?: number; seed?: number } = {}): void {
    const { geometry } = this
    if (!this.open || !geometry) return
    checkImage(image)
    const seed = options.seed ?? this.seed
    const time = options.time === undefined ? this.time : options.time % TIME_WRAP
    this.keep(image, null, 0, seed, time)
    if (!this.onGpu) {
      this.cpu!.print(image, seed, time)
      return
    }
    const part = imageCells(image, geometry, this.part)
    if (none(part)) return
    if (this.printer!.print(this.gpu, image, geometry, part, seed, time)) takeIn(this.reach, part)
    else this.toCpu()
  }

  cells(list: Int32Array, count: number): void {
    const { geometry } = this
    if (!this.open || !geometry) return
    this.keep(null, list, count, this.seed, this.time)
    if (!this.onGpu) {
      this.cpu!.cells(list, count)
      return
    }
    // The part they are in, worked out here: the GPU needs only to be told where to look.
    const { col0, row0, across, down } = geometry
    const part = this.part
    part.set(EMPTY)
    const n = Math.min(count, Math.floor(list.length / 3))
    for (let k = 0; k < n; k++) {
      const i = list[k * 3]! - col0
      const j = list[k * 3 + 1]! - row0
      if (!(i >= 0 && j >= 0 && i < across && j < down)) continue
      if (i < part[0]!) part[0] = i
      if (i + 1 > part[2]!) part[2] = i + 1
      if (j < part[1]!) part[1] = j
      if (j + 1 > part[3]!) part[3] = j + 1
    }
    if (none(part)) return
    if (this.printer!.cells(this.gpu, geometry, list, count)) takeIn(this.reach, part)
    else this.toCpu()
  }

  stamp(printed: PrintedCells, geometry: PrintGeometry): boolean {
    const now = this.geometry
    if (!this.open || this.onGpu || !now || !this.cpu) return false
    // Printed for the canvas where it is now on the lattice, or it can't be laid on as it is.
    if (
      now.col0 !== geometry.col0 ||
      now.row0 !== geometry.row0 ||
      now.across !== geometry.across ||
      now.down !== geometry.down ||
      now.originX !== geometry.originX ||
      now.originY !== geometry.originY ||
      now.grainPx !== geometry.grainPx ||
      now.fieldDpr !== geometry.fieldDpr
    )
      return false
    this.cpu.stamp(printed)
    return true
  }

  end(target: CanvasRenderingContext2D, options: { clear?: boolean } = {}): void {
    const { geometry } = this
    if (!this.open || !geometry) return
    this.open = false
    let source: CanvasImageSource | null = null
    const box = this.box
    if (this.onGpu && this.printer?.ready) {
      spared(this.reach, geometry, box)
      if (!none(box)) {
        // Copied a cell wider than it is laid on: laying it on, turned, reaches a pixel past the
        // part at its edges, and there the canvas the layers share must be clear, as the picture
        // is, not hold what another layer or an earlier frame left.
        const wide = this.wide
        wide[0] = Math.max(0, box[0]! - 1)
        wide[1] = Math.max(0, box[1]! - 1)
        wide[2] = box[2]! + 1
        wide[3] = box[3]! + 1
        if (this.printer.copy(this.gpu, wide)) source = this.printer.canvas
      }
      // The context went while the frame was printed: print it again on the CPU.
      if (!this.printer.ready) this.toCpu()
      else this.kind = 'webgl2'
    } else if (this.onGpu) this.toCpu()
    if (!this.onGpu) {
      source = this.cpuSource(box)
      this.kind = 'canvas2d'
    }
    this.clearPrinted()
    target.save()
    target.setTransform(1, 0, 0, 1, 0, 0)
    if (options.clear ?? true) target.clearRect(0, 0, target.canvas.width, target.canvas.height)
    if (source && !none(box)) {
      const t = this.transform
      const left = box[0]!
      const top = box[1]!
      const width = box[2]! - left
      const height = box[3]! - top
      target.globalAlpha = 1
      target.globalCompositeOperation = 'source-over'
      target.filter = 'none'
      target.imageSmoothingEnabled = false
      target.setTransform(t[0], t[1], t[2], t[3], t[4], t[5])
      // Only the part with cells in it, and a clear cell round it: the rest of the picture is clear.
      target.drawImage(source, left, top, width, height, left, top, width, height)
    }
    target.restore()
  }

  draw(target: CanvasRenderingContext2D, image: LightImage, options: { clear?: boolean; time?: number; seed?: number } = {}): void {
    this.begin(options)
    this.print(image)
    this.end(target, options)
  }

  destroy(): void {
    this.destroyed = true
    this.open = false
    this.clearPrinted()
    if (this.printer) {
      this.printer.release(this.gpu)
      releasePrinter(this.printer)
    }
    this.printer = null
    if (this.cellCanvas) this.cellCanvas.width = this.cellCanvas.height = 0
    this.cellCanvas = null
    this.cellCtx = null
    this.picture = null
    this.cpu = null
    this.geometry = null
    this.places[0] = this.places[1] = null
    this.kind = 'none'
  }

  /** The page's GPU printer, asked for the first time it is wanted; null where it is not. */
  private gpuPrinter(): GLPrinter | null {
    if ((this.options.renderer ?? 'auto') === 'canvas2d') return null
    if (!this.triedPrinter) {
      this.triedPrinter = true
      this.printer = acquirePrinter()
    }
    return this.printer
  }

  private cpuPicture(): CellPicture {
    return (this.cpu ??= new CellPicture())
  }

  /** Keeps what was printed, in a list reused frame to frame. */
  private keep(image: LightImage | null, list: Int32Array | null, count: number, seed: number, time: number) {
    const entry = this.printed[this.count]
    if (entry) {
      entry.image = image
      entry.list = list
      entry.count = count
      entry.seed = seed
      entry.time = time
    } else this.printed.push({ image, list, count, seed, time })
    this.count++
  }

  private clearPrinted() {
    for (let k = 0; k < this.count; k++) {
      const entry = this.printed[k]!
      entry.image = null
      entry.list = null
    }
    this.count = 0
  }

  /** The GPU can't go on with this frame: the CPU prints it, from the start. */
  private toCpu() {
    const { geometry } = this
    this.onGpu = false
    if (!geometry) return
    const cpu = this.cpuPicture()
    cpu.begin(geometry)
    for (let k = 0; k < this.count; k++) {
      const { image, list, count, seed, time } = this.printed[k]!
      if (image) cpu.print(image, seed, time)
      else if (list) cpu.cells(list, count)
    }
  }

  /** The CPU's frame, put on its canvas: that canvas, with the part to lay on in `box`; null if nothing is inked. */
  private cpuSource(box: Int32Array): HTMLCanvasElement | null {
    const cpu = this.cpu
    box.fill(0)
    if (!cpu || !cpu.finish() || typeof document === 'undefined') return null
    box.set(cpu.box)
    if (!this.cellCanvas || !this.cellCtx) {
      this.cellCanvas = document.createElement('canvas')
      this.cellCtx = this.cellCanvas.getContext('2d')
      if (!this.cellCtx) return null
    }
    // The ImageData lies over the picture's own words: made again only when they are.
    if (!this.picture || this.picture.data.buffer !== cpu.words.buffer) {
      this.picture = new ImageData(new Uint8ClampedArray(cpu.words.buffer as ArrayBuffer, cpu.words.byteOffset, cpu.stride * cpu.rows * 4), cpu.stride, cpu.rows)
      this.cellCanvas.width = cpu.stride
      this.cellCanvas.height = cpu.rows
      this.put.fill(0)
    }
    // Last frame's part is put again with this one's: its cells were cleared at begin, so nothing of
    // it is left on the canvas just past this frame's part, where laying the part on, turned, reaches
    // a pixel beyond it at its edges and would show what was there.
    const put = this.put
    if (none(put)) put.set(box)
    else takeIn(put, box)
    this.cellCtx.putImageData(this.picture, 0, 0, put[0]!, put[1]!, put[2]! - put[0]!, put[3]! - put[1]!)
    put.set(box)
    return this.cellCanvas
  }
}

/**
 * A layer that prints light images onto one canvas in the field's cells. One a canvas: resize it
 * with the canvas's size and place on the viewport, and each frame the canvas changes, begin,
 * print each image from the bottom up (and any single cells), and end.
 */
export function createPrintLayer(options: PrintLayerOptions = {}): PrintLayer {
  return new Layer(options)
}
