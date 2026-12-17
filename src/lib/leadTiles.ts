// The little prints set between the words of the landing's opening lead, like words themselves.
//
// Each tile is a small picture drawn the way the field and the hero are drawn: square cells on the
// print's lattice, turned TILT, each cell one flat ink chosen by the light under it against its own
// rank in the 8 × 8 matrix (dither-field/dither.ts inkFor). A tile is a few dozen cells across, so
// it keeps the print's grain at the size of a capital letter. Five kinds, each with its own
// character, so the sentence reads as a row of different objects rather than one icon repeated:
//
//   ask      a conversation: a question in a white bubble and the answer typing in royal, on cyan
//   idea     a lightbulb lit white and gold on rose, the one warm thing in the lead
//   pattern  repeating type: the lead's own verbs, set small in the cells, on royal
//   mark     a mark: Proto's seal in royal on white, as the accent sits on paper
//   globe    the planet the hero opens on, its land lit, turning slowly
//
// Everything here is pure: it works out a tile's cells as RGBA words. components/LeadLine lays
// them on a canvas, turned onto the lattice, once per size and then at a slow step while the
// lead is in view.

import { cellHash, INKS, inkFor, thresholdAt, TILT } from '../dither-field/dither.ts'
import { isLand } from './landMask.ts'
import type { LeadTileName } from '../content/home.ts'

export type { LeadTileName }

/**
 * How the tiles are sized and how they move. A tile is a rounded square a little taller than a
 * capital letter, sitting on the middle of the capitals; its cells are about the field's grain, as
 * long as that gives it between `fewestCells` and `mostCells` across, so a phone's small tile still
 * has a picture in it and a wide screen's big one doesn't turn into a fine blur.
 */
export const LEAD_TILE = {
  /** A cell's side the tiles aim for, in CSS px: the field's own grain (dither-field settings). */
  grain: 1.5,
  fewestCells: 22,
  mostCells: 36,
  /** Ms between one shimmer step and the next while the lead is in view. */
  stepMs: 180,
  /**
   * How long the tiles stay alive each time the lead comes into view, once printed: under five
   * seconds, so nothing on the page moves on its own for longer than that without a way to stop it,
   * and then they rest as they are until the lead is scrolled back to.
   */
  aliveMs: 4800,
  /** The print coming in: how long one tile takes, and when each starts after the one before. */
  printMs: 620,
  printGaps: [0, 140, 110, 90, 80] as readonly number[],
  /** Where the first tile starts printing, after the paragraph has begun to rise. */
  printDelay: 160,
} as const

/** How fast each tile's life runs, in its own units a second: slow enough that a step flips a few cells. */
const PACE: Record<LeadTileName, number> = {
  ask: 0.5,
  idea: 0.4,
  pattern: 0.22,
  mark: 0,
  globe: 4,
}

/** A tile's cells are only worked out again when its picture moves; the mark never does. */
export const isStill = (name: LeadTileName) => PACE[name] === 0

/** A tile's phase at a time in seconds. */
export const phaseAt = (name: LeadTileName, seconds: number) => seconds * PACE[name]

/**
 * A tile's cell side in CSS px, for a tile `size` CSS px to a side on a screen of `dpr` device px
 * per CSS px: the field's grain, held to the fewest and most cells across, then put on whole device
 * pixels so every cell is drawn the same size.
 */
export function tileGrain(size: number, dpr: number) {
  const wanted = Math.min(Math.max(LEAD_TILE.grain, size / LEAD_TILE.mostCells), size / LEAD_TILE.fewestCells)
  return Math.max(1, Math.round(wanted * dpr)) / dpr
}

const COS = Math.cos(TILT)
const SIN = Math.sin(TILT)

/**
 * The window of the lattice a tile `size` CSS px to a side lies in, with a cell to spare all round:
 * its first column and row, and how many of each. The lattice starts at the tile's own top-left
 * corner, so a cell (col, row) has its middle at ((col + ½)·cos − (row + ½)·sin, (col + ½)·sin +
 * (row + ½)·cos) grains from there.
 */
export function tileWindow(size: number, grain: number) {
  const s = size / grain
  // The square's corners in lattice units: u = x·cos + y·sin, v = −x·sin + y·cos.
  const us = [0, s * COS, s * SIN, s * (COS + SIN)]
  const vs = [0, -s * SIN, s * COS, s * (COS - SIN)]
  const col0 = Math.floor(Math.min(...us)) - 1
  const row0 = Math.floor(Math.min(...vs)) - 1
  return { col0, row0, across: Math.ceil(Math.max(...us)) + 1 - col0, down: Math.ceil(Math.max(...vs)) + 1 - row0 }
}

/** Light for a cell: red, green and blue, each 0–1, as inkFor reads them. */
type Light = [red: number, green: number, blue: number]
/** A painter: the light at (x, y), each 0–1 across the tile from its top-left, at a phase. */
type Painter = (x: number, y: number, phase: number, col: number, row: number) => Light

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (edge0: number, edge1: number, v: number) => {
  const t = clamp01((v - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/** How far a point is outside a rounded box (negative inside), the box given by its middle, half sizes and corner. */
function outsideBox(x: number, y: number, cx: number, cy: number, halfX: number, halfY: number, corner: number) {
  const qx = Math.abs(x - cx) - halfX + corner
  const qy = Math.abs(y - cy) - halfY + corner
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner
}

/** Whether a point is inside a triangle, its corners given in turn. */
function inTriangle(x: number, y: number, [ax, ay, bx, by, cx, cy]: readonly number[]) {
  const side = (x1: number, y1: number, x2: number, y2: number) => (x - x2) * (y1 - y2) - (x1 - x2) * (y - y2)
  const one = side(ax!, ay!, bx!, by!)
  const two = side(bx!, by!, cx!, cy!)
  const three = side(cx!, cy!, ax!, ay!)
  return !((one < 0 || two < 0 || three < 0) && (one > 0 || two > 0 || three > 0))
}

/**
 * The conversation: where its two bubbles are (middle, half sizes, corner, and the tail's three
 * corners), where the question mark is set in the first, and the answer's three dots in the second.
 */
const ASK = {
  question: { x: 0.42, y: 0.36, halfX: 0.32, halfY: 0.22, corner: 0.1, tail: [0.2, 0.52, 0.32, 0.56, 0.14, 0.68] },
  mark: { x: 0.33, y: 0.2, width: 0.18, height: 0.32 },
  answer: { x: 0.62, y: 0.76, halfX: 0.28, halfY: 0.13, corner: 0.09, tail: [0.78, 0.84, 0.86, 0.8, 0.92, 0.94] },
  dots: [0.5, 0.62, 0.74],
  dot: 0.04,
} as const

/**
 * Ask: someone asking and someone answering. A white bubble holds a question mark in royal; under
 * it a royal bubble answers, its three dots lighting one after another as a reply types, all on the
 * print's cyan.
 */
const ask: Painter = (x, y, phase) => {
  const { question, mark, answer, dots, dot } = ASK
  const asked = outsideBox(x, y, question.x, question.y, question.halfX, question.halfY, question.corner) < 0 || inTriangle(x, y, question.tail)
  if (asked) {
    const gx = Math.floor(((x - mark.x) / mark.width) * 3)
    const gy = Math.floor(((y - mark.y) / mark.height) * 5)
    const bits = gx >= 0 && gx < 3 && gy >= 0 && gy < 5 ? TYPE['?']![gy]! : 0
    return (bits >> (2 - gx)) & 1 ? [0, 0, 1] : [1, 1, 1]
  }
  const answering = outsideBox(x, y, answer.x, answer.y, answer.halfX, answer.halfY, answer.corner) < 0 || inTriangle(x, y, answer.tail)
  if (answering) {
    const typing = Math.floor(((phase % 1) + 1) * 3) % 3
    for (let i = 0; i < dots.length; i++)
      if (Math.hypot(x - dots[i]!, y - answer.y) < dot) return i === typing ? [1, 1, 1] : [0, 1, 1]
    return [0, 0, 1]
  }
  return [0, 1, 1]
}

/** The lightbulb: its glass, the filament glowing in it, its neck and screw base, and the rays round it. */
const BULB = { x: 0.5, y: 0.4, glass: 0.25, filament: 0.09, neck: [0.6, 0.7], base: [0.7, 0.86], rays: [0.31, 0.4] } as const

/**
 * Idea: a lightbulb switched on, on rose. Its glass is white going to yellow on its shaded side, its
 * filament gold, its screw base striped in night and dusk, and short rays of gold flicker round it.
 */
const idea: Painter = (x, y, phase) => {
  const { glass, filament, neck, base, rays } = BULB
  const dx = x - BULB.x
  const dy = y - BULB.y
  const d = Math.hypot(dx, dy)
  const beat = Math.sin(phase * Math.PI * 2)
  if (d < filament * (1 + 0.08 * beat)) return [1, 1, 0]
  if (d < glass) {
    // Light from the upper left: the far side of the glass falls from white toward yellow.
    const shade = clamp01((dx + dy) / glass)
    return [1, 1, 1 - 0.6 * shade]
  }
  if (y >= neck[0] && y < neck[1]) {
    const half = 0.14 - (0.03 * (y - neck[0])) / (neck[1] - neck[0])
    if (Math.abs(dx) < half) return [1, 1, 0.55]
  }
  if (y >= base[0] && y < base[1]) {
    const half = 0.11 - (0.04 * (y - base[0])) / (base[1] - base[0])
    if (Math.abs(dx) < half) return Math.floor((y - base[0]) / 0.04) % 2 ? [0, 0, 0.12] : [0, 0, 0.4]
  }
  // Eight short rays, every other one flickering with the filament.
  const angle = Math.atan2(dy, dx)
  const spoke = Math.round(angle / (Math.PI / 4))
  const onRay = Math.abs(angle - spoke * (Math.PI / 4)) * d < 0.022 && d > rays[0] && d < rays[1] && dy < 0.12
  if (onRay && (spoke % 2 === 0 || beat > -0.3)) return [1, 1, 0]
  return [1, 0, 0.35]
}

/**
 * A 3 × 5 type for the pattern's words, each letter five rows of three bits, top row first, the
 * left column the high bit.
 */
const TYPE: Record<string, readonly number[]> = {
  '?': [0b111, 0b001, 0b011, 0b000, 0b010],
  a: [0b010, 0b101, 0b111, 0b101, 0b101],
  b: [0b110, 0b101, 0b110, 0b101, 0b110],
  d: [0b110, 0b101, 0b101, 0b101, 0b110],
  e: [0b111, 0b100, 0b110, 0b100, 0b111],
  h: [0b101, 0b101, 0b111, 0b101, 0b101],
  i: [0b111, 0b010, 0b010, 0b010, 0b111],
  k: [0b101, 0b101, 0b110, 0b101, 0b101],
  l: [0b100, 0b100, 0b100, 0b100, 0b111],
  m: [0b101, 0b111, 0b111, 0b101, 0b101],
  p: [0b110, 0b101, 0b110, 0b100, 0b100],
  s: [0b011, 0b100, 0b010, 0b001, 0b110],
  u: [0b101, 0b101, 0b101, 0b101, 0b111],
}
/** What the pattern spells, line after line, a letter and a cell of space at a time. */
const PATTERN_TEXT = 'make build ship '
/** A letter's width with the space after it, and a line's height with the space under it. */
const PITCH = { across: 4, down: 6 } as const

/**
 * Pattern: repeating type, the lead's own verbs set small in the print's cells on royal, line after
 * line, each line run on a little from the last as type is. A slow wave of light passes over it,
 * turning the letters it crosses from cyan to white.
 */
const pattern: Painter = (x, y, phase, col, row) => {
  const line = Math.floor(row / PITCH.down)
  const down = row - line * PITCH.down
  const run = col + line * 5
  const slot = Math.floor(run / PITCH.across)
  const across = run - slot * PITCH.across
  const letter = PATTERN_TEXT[((slot % PATTERN_TEXT.length) + PATTERN_TEXT.length) % PATTERN_TEXT.length]!
  const bits = TYPE[letter]
  const on = bits !== undefined && down < 5 && across < 3 && ((bits[down]! >> (2 - across)) & 1) === 1
  if (!on) return [0, 0, 1]
  const wave = Math.sin((x + y) * 3.2 - phase * Math.PI * 2)
  return wave > 0.55 ? [1, 1, 1] : [0, 1, 1]
}

/** Mark: the seal in royal on white. The seal's own drawing comes in as a sampler (LeadLine loads it). */
export type MarkSampler = (x: number, y: number) => number
const markPainter =
  (sample: MarkSampler | null): Painter =>
  (x, y) => {
    // The seal at seven tenths of the tile, in the middle; read off its drawing, so its edge dithers.
    const inside = sample ? sample((x - 0.5) / 0.7 + 0.5, (y - 0.5) / 0.7 + 0.5) : 0
    return [1 - inside, 1 - inside, 1]
  }

/**
 * The globe: its size in the tile, its tilt toward us, the light's way (from the upper left), and
 * the longitude it starts facing, Boston's, so the lead's planet opens where the hero's lands.
 */
const GLOBE = { radius: 0.41, lat: 0.62, sun: [-0.5, -0.45, 0.74] as const, start: -71 } as const

/**
 * Globe: the planet the hero opens on, lit from the upper left: land in cyan going white in the
 * sun, sea in royal, the night side sinking to dusk, and a thin lit air round its edge on the
 * night sky. It turns a few degrees a second.
 */
const globe: Painter = (x, y, phase, col, row) => {
  const px = (x - 0.5) / GLOBE.radius
  const py = (y - 0.5) / GLOBE.radius
  const r = Math.hypot(px, py)
  if (r > 1) {
    // The air: a thin lit ring hugging the edge, brightest on the sunward side; stars beyond.
    const sunward = clamp01(0.5 + (px * GLOBE.sun[0] + py * GLOBE.sun[1]) / r)
    const air = (1 - smooth(0, 0.12, r - 1)) * sunward
    const star = cellHash(col, row, 61) < 0.012 ? 1 : 0
    return [0, clamp01(air * 1.4 + star), clamp01(0.12 + air * 1.2 + star)]
  }
  const pz = Math.sqrt(1 - r * r)
  // Turn the point back by the globe's tilt to find its latitude and longitude.
  const c = Math.cos(GLOBE.lat)
  const s = Math.sin(GLOBE.lat)
  const up = -py * c + pz * s
  const toward = py * s + pz * c
  const lat = (Math.asin(up < -1 ? -1 : up > 1 ? 1 : up) * 180) / Math.PI
  const lon = (Math.atan2(px, toward) * 180) / Math.PI + GLOBE.start + phase
  const sun = clamp01(px * GLOBE.sun[0] + py * GLOBE.sun[1] + pz * GLOBE.sun[2])
  if (isLand(lon, lat)) return [sun > 0.8 ? 1 : 0, clamp01(sun * 1.6 - 0.1), clamp01(0.35 + sun)]
  return [0, 0, clamp01(0.4 + sun * 0.9)]
}

const PAINTERS: Record<Exclude<LeadTileName, 'mark'>, Painter> = { ask, idea, pattern, globe }

/** Each ink as one little-endian RGBA word, opaque, for an ImageData's buffer; 0 is a clear cell. */
const WORDS = Uint32Array.from(INKS, ([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0)

export interface PrintedTile {
  col0: number
  row0: number
  across: number
  down: number
  /** One RGBA word a cell, row by row, 0 where the cell is clear. */
  words: Uint32Array<ArrayBuffer>
}

/**
 * A tile's cells: its picture's light at each cell's middle against the cell's rank. `cover` (0–1)
 * is how far it has printed in: a cell shows once the cover is over its place in the matrix, so a
 * tile comes in as an even dither, as the landing's pictures do, and the rest stay clear.
 */
export function printTile(
  name: LeadTileName,
  size: number,
  grain: number,
  phase: number,
  cover: number,
  mark: MarkSampler | null = null,
  into?: PrintedTile,
): PrintedTile {
  const { col0, row0, across, down } = tileWindow(size, grain)
  const words = into && into.words.length >= across * down ? into.words : new Uint32Array(across * down)
  const paint = name === 'mark' ? markPainter(mark) : PAINTERS[name]
  const step = grain / size
  for (let j = 0; j < down; j++) {
    const row = row0 + j
    for (let i = 0; i < across; i++) {
      const col = col0 + i
      const threshold = thresholdAt(col, row)
      let word = 0
      if (cover >= 1 || cover > threshold) {
        const u = col + 0.5
        const v = row + 0.5
        const x = (u * COS - v * SIN) * step
        const y = (u * SIN + v * COS) * step
        const [red, green, blue] = paint(x, y, phase, col, row)
        word = WORDS[inkFor(red, green, blue, threshold)]!
      }
      words[i + j * across] = word
    }
  }
  return { col0, row0, across, down, words }
}

/**
 * Splits off the last word before a print, so the print keeps to it: what comes before (with its
 * trailing space), and the word.
 */
export function splitLastWord(text: string): [before: string, word: string] {
  const at = text.search(/\S+\s*$/)
  return at <= 0 ? ['', text.trimEnd()] : [text.slice(0, at), text.slice(at).trimEnd()]
}
