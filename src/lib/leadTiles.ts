// The little prints set between the words of the landing's opening lead, like words themselves.
//
// Each tile is a small picture drawn the way the field and the hero are drawn: square cells on the
// print's lattice, turned TILT, each cell one flat ink chosen by the light under it against its own
// rank in the 8 × 8 matrix (dither-field/dither.ts inkFor). A tile is a few dozen cells across, so
// it keeps the print's grain at the size of a capital letter. Five kinds, each with its own
// character, so the sentence reads as a row of different objects rather than one icon repeated:
//
//   ask      two people meeting, as two lights, cyan and rose, white where they overlap
//   idea     a sun coming up over the water, in the dawn the page ends on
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
  ask: 0.25,
  idea: 0.15,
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

/**
 * The meeting: two lights, each this radius, this far either side of the middle, soft over this
 * much of their edge, drifting this far toward each other and back.
 */
const MEET = { radius: 0.34, apart: 0.14, soft: 0.16, drift: 0.03, ground: 0.55 } as const

/**
 * Ask: two people meeting, as two lights. One is cyan and one rose, each soft at its edge on the
 * royal dusk; where they overlap the print lays the two inks on one spot and it comes out white, the
 * way the print's own lights add. They drift a little toward each other and back.
 */
const ask: Painter = (x, y, phase, col, row) => {
  const sway = MEET.drift * Math.sin(phase * Math.PI * 2)
  const left = 1 - smooth(MEET.radius - MEET.soft, MEET.radius, Math.hypot(x - (0.5 - MEET.apart + sway), y - 0.5))
  const right = 1 - smooth(MEET.radius - MEET.soft, MEET.radius, Math.hypot(x - (0.5 + MEET.apart - sway), y - 0.5))
  // A few stars in the dusk round them.
  const star = left + right < 0.05 && cellHash(col, row, 71) < 0.015 ? 1 : 0
  const ground = MEET.ground * (0.8 + 0.2 * y)
  return [clamp01(right + star), clamp01(left + star), clamp01(ground * (1 - right) + left + right * 0.3 + star)]
}

/** The dawn: where its horizon is, the sun's radius, and how far the sun rises and settles. */
const DAWN_TILE = { horizon: 0.64, sun: 0.17, rise: 0.035 } as const

/**
 * Idea: a sun coming up, in the dawn the page ends on. The sky goes from royal at its top
 * through magenta to rose and gold at the horizon, glowing round the sun, which is white
 * at its heart and yellow at its rim; under it the water is dark, with the sun's path on it in
 * gold ripples. The sun rises a little and settles.
 */
const idea: Painter = (x, y, phase) => {
  const { horizon, sun, rise } = DAWN_TILE
  const sunY = horizon + 0.03 - rise * (0.5 + 0.5 * Math.sin(phase * Math.PI * 2))
  const d = Math.hypot(x - 0.5, y - sunY)
  if (y < horizon) {
    if (d < sun) return d < sun * 0.72 ? [1, 1, 1] : [1, 1, 0.4]
    const glow = 1 - smooth(sun, sun + 0.26, d)
    const t = y / horizon
    const red = clamp01((t - 0.25) * 2 + glow * 0.7)
    const green = clamp01((t - 0.8) * 3 + glow * 0.8)
    const blue = clamp01(0.62 + 0.35 * t - Math.max(0, t - 0.6) * 2.6)
    return [red, green, blue]
  }
  const below = (y - horizon) / (1 - horizon)
  const onPath = Math.abs(x - 0.5) < sun * (1 - below * 0.45) && Math.sin(y * 110 - phase * Math.PI * 4) > 0.1
  if (onPath) return [1, 0.85 - below * 0.4, 0.1]
  return [0, 0, 0.5 - below * 0.22]
}

/**
 * A 3 × 5 type for the pattern's words, each letter five rows of three bits, top row first, the
 * left column the high bit.
 */
const TYPE: Record<string, readonly number[]> = {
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
