// The landing's opening, as data: the field's light laid out in big square cells, and the name
// those cells build as the page scrolls. No DOM here: PixelHero measures, scrolls and draws.
//
// One lattice holds everything. The wordmark's own pixels set the cell; the field is drawn in
// blocks of a few cells, so a block breaks into whole cells and each one flies to a pixel of a
// letter. Every colour change goes through a 4 × 4 ordered (Bayer) dither at the size of a cell,
// so a gradient reads as pixels rather than as a blur.

import { hash, noise } from './pixelGrid.ts'

/**
 * "Proto_" traced from Geist Pixel Square (Vercel and basement.studio, SIL Open Font License 1.1)
 * at the font's own grid, one character per font pixel: drawn at 400px, sampled at each pixel's
 * centre, every quarter point agreeing. The last two rows are the cursor, which index.css gives to
 * mint: the "_" in "Proto_".
 */
export const WORDMARK = [
  '#########...................................................................',
  '###########.................................................................',
  '##.......###..............................##................................',
  '##........##..............................##................................',
  '##.........##.............................##................................',
  '##.........##...####..###....######.....########.....######.................',
  '##.........##...####.####...########....########....########................',
  '##........##......###......###....###.....##.......###....###...............',
  '##.......###......##.......##......##.....##.......##......##...............',
  '###########.......##......##........##....##......##........##..............',
  '#########.........##......##........##....##......##........##..............',
  '##................##......##........##....##......##........##..............',
  '##................##......##........##....##......##........##..............',
  '##................##......##........##....##......##........##..............',
  '##................##......##........##....##......##........##..............',
  '##................##.......##......##.....##.......##......##...............',
  '##................##.......###....###.....##.......###....###...............',
  '##..............#######.....########.......#####....########................',
  '##..............#######......######.........####.....######.................',
  '................................................................############',
  '................................................................############',
] as const

export const WORD_COLS = WORDMARK[0].length
export const WORD_ROWS = WORDMARK.length
/** Rows from here down are the cursor, not a letter. */
const CURSOR_ROW = 19

/*
 * The field's light, as in index.css: read across from its cerulean edge, through iris and rose,
 * to the teal at the far side. Each has a deep tone (the -deep-rgb tokens) and a light one (the
 * text tokens). Lagoon has no light token, being ground only; its light is lagoon 40% of the way
 * to frost.
 */
const SKY = { deep: '#1a8fc0', light: '#7cc7f4' }
const IRIS = { deep: '#7a6ee0', light: '#ab9dff' }
const ROSE = { deep: '#c2407a', light: '#f4a2c0' }
const LAGOON = { deep: '#3fb8d0', light: '#8cd4e3' }
const HUES = [SKY, IRIS, ROSE, LAGOON] as const
/** Where each hue sits across the field, as in --field-sweep. */
const HUE_STOPS = [0, 0.38, 0.62, 1] as const

export const HARBOR = '#000000'
const FROST = '#ffffff'
const MINT = '#9df0a8'

/** The 4 × 4 Bayer matrix, as thresholds from 0 to 1. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export const bayer = (x: number, y: number) => (BAYER[((y & 3) << 2) | (x & 3)]! + 0.5) / 16

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value)
const smooth = (from: number, to: number, value: number) => {
  const t = clamp01((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/*
 * The timeline, as shares of the pinned scroll (0 at the top, 1 where the page lets go).
 *   0 to 0.60     the field the name doesn't need goes dark, by dither, from the field's sky edge
 *                 across to its far side
 *   0.03 to 0.80  cells leave their blocks and fly to the letters, bottom row first, P to o
 *   0.84          the cursor comes on, and from 0.9 it blinks
 */
const DISSOLVE_START = 0
const DISSOLVE_LAG = 0.22
const DISSOLVE_LEN = 0.38
const BUILD_START = 0.03
const BUILD_SPAN = 0.57
export const FLIGHT = 0.2
/** Past this share of its flight a cell flashes white, then takes its colour as it lands. */
const LANDING = 0.88
export const CURSOR_AT = 0.84
export const SETTLED = 0.9
/** One half of the cursor's blink, in seconds. */
const BLINK = 0.53

/** How fast the field drifts, in noise cells a second. Slow: it ticks rather than flows. */
const DRIFT = 0.07

export interface Layout {
  width: number
  height: number
  /** One wordmark pixel, in CSS pixels. */
  cell: number
  /** A field block's side, in cells. */
  block: number
  /** Field blocks across and down. */
  cols: number
  rows: number
  /** The wordmark's top left corner, in cells. */
  wordX: number
  wordY: number
}

/**
 * Where everything goes on a screen this size. The name takes about three quarters of a laptop's
 * width and nearly all of a phone's, a little above the middle; the field's blocks come out about
 * 24px whatever the cell, so the light stays chunky on a phone too.
 */
export function layoutFor(width: number, height: number): Layout {
  const share = width < 700 ? 0.88 : 0.74
  const cell = Math.max(3, Math.min(22, Math.floor((width * share) / WORD_COLS)))
  const block = Math.max(1, Math.round(24 / cell))
  const size = cell * block
  return {
    width,
    height,
    cell,
    block,
    cols: Math.ceil(width / size),
    rows: Math.ceil(height / size),
    wordX: Math.round((width / cell - WORD_COLS) / 2),
    wordY: Math.round((height * 0.42) / cell - WORD_ROWS / 2),
  }
}

/** How far across the field's sweep a point is, 0 to 1, along the same 115° as --field-sweep. */
function sweepAt(layout: Layout, x: number, y: number): number {
  const dx = Math.sin((115 * Math.PI) / 180)
  const dy = -Math.cos((115 * Math.PI) / 180)
  const length = Math.abs(layout.width * dx) + Math.abs(layout.height * dy)
  return clamp01(((x - layout.width / 2) * dx + (y - layout.height / 2) * dy) / length + 0.5)
}

/** A sweep position as a hue index from 0 (sky) to 3 (lagoon), even between the stops. */
function hueCoord(sweep: number): number {
  for (let i = 1; i < HUE_STOPS.length; i++) {
    const from = HUE_STOPS[i - 1]!
    const to = HUE_STOPS[i]!
    if (sweep <= to) return i - 1 + (sweep - from) / (to - from)
  }
  return HUE_STOPS.length - 1
}

/**
 * The field at one block: -1 for dark, otherwise a colour, hue × 2 plus 0 for deep or 1 for light.
 * Brightness is a few octaves of noise, thinning to nothing towards the foot of the screen, where
 * the line of copy sits. Both brightness and hue are dithered to the nearest step.
 */
export function fieldAt(layout: Layout, bx: number, by: number, time: number): number {
  const size = layout.cell * layout.block
  const x = (bx + 0.5) * size
  const y = (by + 0.5) * size
  const scale = 3 / layout.width
  const drift = time * DRIFT
  const nx = x * scale + drift
  const ny = y * scale * 1.5 - drift * 0.5
  const light =
    0.6 * noise(nx, ny) + 0.3 * noise(nx * 2 + 17, ny * 2 + 3) + 0.1 * noise(nx * 4 + 41, ny * 4 + 29)
  const strength = clamp01((light - 0.18) / 0.42) * (1 - smooth(0.5, 0.8, y / layout.height))
  const level = Math.min(2, Math.floor(strength * 2 + bayer(bx, by)))
  if (level === 0) return -1
  const wobble = (noise(nx * 0.7 + 90, ny * 0.7 + 60) - 0.5) * 0.3
  const hue = Math.min(3, Math.floor(hueCoord(clamp01(sweepAt(layout, x, y) + wobble)) + bayer(bx + 1, by + 2)))
  return hue * 2 + (level - 1)
}

/** The colour of a field code from fieldAt. */
export const fieldColour = (code: number) => {
  const hue = HUES[code >> 1]!
  return code & 1 ? hue.light : hue.deep
}

export interface Particle {
  /** Where it starts and lands, in cells from the canvas's top left. */
  fromX: number
  fromY: number
  toX: number
  toY: number
  /** The field block it leaves from. */
  block: number
  /** The hue it carries in flight, as in fieldAt (0 to 3). */
  hue: number
  /** The share of the scroll where it leaves. */
  start: number
  /** Its colour once it lands. */
  colour: string
}

export interface Scene {
  layout: Layout
  /** The field's clock when the build was worked out: the field holds this still while it runs. */
  time: number
  particles: Particle[]
  /** The cursor's cells, in cells from the canvas's top left. */
  cursor: { x: number; y: number }[]
  /** Per block, the share of the scroll where its first cell leaves, or Infinity if none does. */
  breaksAt: Float32Array
  /** Per block, how far across the sweep it sits, for the order the field goes dark in. */
  sweep: Float32Array
}

/** A stable random value from 0 to 1 for a number, a different stream for each `salt`. */
const rand = (n: number, salt: number) => hash(n * 7 + salt, (n >> 8) * 13 + salt * 31)

/**
 * The build, worked out for a screen size and the field as it stands at `time`, which is when the
 * scroll leaves the top: the field drifts only at rest and holds still while it builds, so every
 * cell a letter is given is lit when it leaves. Each pixel of a letter is given a cell of the field, from lit blocks taken in a shuffled order, so the letters gather from all
 * over the screen. The order they land in climbs from each letter's foot, P before r before o,
 * with a little jitter so a row never lands as a line.
 */
export function buildScene(layout: Layout, time = 0): Scene {
  const { cols, rows, block, cell } = layout
  const size = cell * block

  const sweep = new Float32Array(cols * rows)
  const lit: { index: number; hue: number }[] = []
  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      const index = by * cols + bx
      sweep[index] = sweepAt(layout, (bx + 0.5) * size, (by + 0.5) * size)
      const code = fieldAt(layout, bx, by, time)
      // Only blocks fully on screen, so no letter is built from a cell nobody saw.
      if (code >= 0 && (bx + 1) * size <= layout.width && (by + 1) * size <= layout.height) {
        lit.push({ index, hue: code >> 1 })
      }
    }
  }
  // A seeded shuffle, so the same screen size always builds the same way.
  for (let i = lit.length - 1; i > 0; i--) {
    const j = Math.floor(rand(i, 5) * (i + 1))
    ;[lit[i], lit[j]] = [lit[j]!, lit[i]!]
  }

  // Which letter each column belongs to: a column with no ink above the cursor ends a letter.
  const letterOf: number[] = []
  let letter = -1
  let inLetter = false
  for (let x = 0; x < WORD_COLS; x++) {
    const ink = WORDMARK.slice(0, CURSOR_ROW).some((row) => row[x] === '#')
    if (ink && !inLetter) letter++
    inLetter = ink
    letterOf.push(Math.max(0, letter))
  }
  const letters = letter + 1

  const particles: Particle[] = []
  const cursor: Scene['cursor'] = []
  const used = new Map<number, number>()
  let next = 0
  WORDMARK.forEach((row, y) => {
    for (let x = 0; x < WORD_COLS; x++) {
      if (row[x] !== '#') continue
      const toX = layout.wordX + x
      const toY = layout.wordY + y
      if (y >= CURSOR_ROW) {
        cursor.push({ x: toX, y: toY })
        continue
      }
      const id = y * WORD_COLS + x
      const climb = 1 - y / (CURSOR_ROW - 1)
      const order = 0.6 * climb + 0.28 * (letterOf[x]! / Math.max(1, letters - 1)) + 0.12 * rand(id, 9)
      // Its colour once built: the sweep again, sky through iris to rose across the word. Each
      // hue holds solid across most of its stretch and dithers into the next only at the seam.
      const along = (x / (WORD_COLS - 14)) * 2
      const step = Math.floor(along)
      const hue = Math.min(2, step + Math.floor(smooth(0.3, 0.7, along - step) + bayer(x, y)))
      const source = lit.length ? lit[next++ % lit.length]! : null
      const blockIndex = source ? source.index : -1
      const taken = source ? (used.get(blockIndex) ?? 0) : 0
      if (source) used.set(blockIndex, taken + 1)
      // A different cell of the block for each pixel it gives, while it has any left.
      const slot = (taken + Math.floor(rand(id, 3) * block * block)) % (block * block)
      const bx = source ? blockIndex % cols : Math.floor(rand(id, 1) * cols)
      const by = source ? Math.floor(blockIndex / cols) : Math.floor(rand(id, 2) * rows)
      particles.push({
        fromX: bx * block + (slot % block),
        fromY: by * block + Math.floor(slot / block),
        toX,
        toY,
        block: blockIndex,
        hue: source ? source.hue : 0,
        start: BUILD_START + order * BUILD_SPAN,
        colour: HUES[hue]!.light,
      })
    }
  })

  const breaksAt = new Float32Array(cols * rows).fill(Number.POSITIVE_INFINITY)
  for (const particle of particles) {
    if (particle.block >= 0) breaksAt[particle.block] = Math.min(breaksAt[particle.block]!, particle.start)
  }
  return { layout, time, particles, cursor, breaksAt, sweep }
}

/** Rectangles to fill, by colour: x, y, width, height in CSS pixels, four numbers each. */
export type Paint = Map<string, number[]>

export interface Frame {
  /** The field, drawn first. */
  field: Paint
  /** Cells in flight, the letters and the cursor, drawn over it. */
  cells: Paint
}

const add = (paint: Paint, colour: string, x: number, y: number, w: number, h: number) => {
  const list = paint.get(colour)
  if (list) list.push(x, y, w, h)
  else paint.set(colour, [x, y, w, h])
}

export interface Moment {
  /** The share of the pinned scroll, 0 at the top. */
  progress: number
  /** The field's own clock, in seconds: it runs only at rest, so past the top it is scene.time. */
  fieldTime: number
  /** Seconds since the hero mounted, for the cursor's blink. */
  clock: number
  /** How much of the field has come up on load, 0 to 1. */
  intro: number
  /** Nothing moves: no blink, and the cursor stays on. */
  still?: boolean
}

/** Everything on screen at one moment. */
export function compose(scene: Scene, { progress, fieldTime, clock, intro, still = false }: Moment): Frame {
  const { layout, breaksAt, sweep } = scene
  const { cols, rows, block, cell } = layout
  const size = cell * block
  // Past the top the field holds the moment the build was worked out from.
  const time = progress > 0 ? scene.time : fieldTime
  const field: Paint = new Map()
  const cells: Paint = new Map()

  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      const index = by * cols + bx
      if (progress >= breaksAt[index]!) continue
      if (bayer(bx + 3, by + 1) >= intro) continue
      const code = fieldAt(layout, bx, by, time)
      if (code < 0) continue
      // A block a letter needs stays lit until its cells leave, so none appears from the dark.
      const claimed = breaksAt[index] !== Number.POSITIVE_INFINITY
      const dark = clamp01((progress - DISSOLVE_START - DISSOLVE_LAG * sweep[index]!) / DISSOLVE_LEN)
      if (!claimed && bayer(bx, by) < dark) continue
      add(field, fieldColour(code), bx * size, by * size, size, size)
    }
  }

  for (const particle of scene.particles) {
    const t = clamp01((progress - particle.start) / FLIGHT)
    if (t <= 0) {
      // Still waiting in a block another cell has already broken open.
      if (particle.block >= 0 && progress >= breaksAt[particle.block]!) {
        add(cells, HUES[particle.hue]!.deep, particle.fromX * cell, particle.fromY * cell, cell, cell)
      }
      continue
    }
    const eased = easeInOut(t)
    // Snapped to the lattice, so a cell steps across the screen rather than sliding.
    const x = Math.round(particle.fromX + (particle.toX - particle.fromX) * eased)
    const y = Math.round(particle.fromY + (particle.toY - particle.fromY) * eased)
    const colour = t >= 1 ? particle.colour : t >= LANDING ? FROST : HUES[particle.hue]!.light
    add(cells, colour, x * cell, y * cell, cell, cell)
  }

  if (progress >= CURSOR_AT) {
    const on = still || progress < SETTLED || Math.floor(clock / BLINK) % 2 === 0
    if (on) for (const spot of scene.cursor) add(cells, MINT, spot.x * cell, spot.y * cell, cell, cell)
  }

  return { field, cells }
}
