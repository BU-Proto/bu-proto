// The pictures the About page prints beside each thing Proto runs (components/ProgramMark): what
// each one is, as light on a small square of cells. Pure arithmetic, no page, so a test can check
// every program has one.

/** Cells a side. Four of the 8 × 8 matrix each way, so every tone tiles without a seam. */
export const CELLS = 32

/**
 * A picture as light: how much of it, 0 to 1, falls on the cell whose middle is at (x, y), at a
 * moment in seconds. x and y are in cells, from the top left, 0 to CELLS.
 */
export type Picture = (x: number, y: number, time: number) => number

const TAU = Math.PI * 2
const clamp = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value)
/** 0 at `from`, 1 at `to`, straight between, held outside. */
const ramp = (value: number, from: number, to: number) => clamp((value - from) / (to - from))
/** A slow swing between -1 and 1, once every `period` seconds. `phase` is a share of a turn. */
const wave = (time: number, period: number, phase = 0) => Math.sin((time / period + phase) * TAU)
/** Signed distance to a box by its middle and half sizes: negative inside. */
const box = (x: number, y: number, cx: number, cy: number, halfWidth: number, halfHeight: number) => {
  const dx = Math.abs(x - cx) - halfWidth
  const dy = Math.abs(y - cy) - halfHeight
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0)
}
/** Signed distance to a disc: negative inside. */
const disc = (x: number, y: number, cx: number, cy: number, radius: number) => Math.hypot(x - cx, y - cy) - radius

/** The room at demo night: where each head is. Middles sit on cell corners so every head prints the same. */
const HEADS: readonly (readonly [number, number])[] = [
  [6, 25],
  [16, 26],
  [26, 25],
]

/** Where each line of a playbook's page ends, in cells from the spine: left page, then right. */
const LINE_ENDS: readonly (readonly number[])[] = [
  [11, 9, 11, 7],
  [10, 11, 8, 11],
]

/** The skyline: each tower's left edge, right edge, top row and tone. The tall one is solid. */
const TOWERS: readonly (readonly [number, number, number, number])[] = [
  [2, 6, 17, 0.5],
  [6, 10, 11, 0.75],
  [10, 13, 19, 0.5],
  [13, 19, 6, 1],
  [19, 22, 14, 0.5],
  [22, 26, 18, 0.75],
  [26, 30, 10, 0.5],
]

/**
 * A flame's shape, as a share of the way from its middle line (0) to its edge (1): a round belly
 * with a tip drawn up out of it. `scale` shrinks it toward the belly, for the core inside.
 */
function flame(x: number, y: number, scale: number, lift: number, tip: number, lean: number) {
  const radius = 7.6 * scale
  const belly = 16.5 + lift
  const top = tip + (1 - scale) * 13
  if (y > belly) return Math.hypot(x - 16, y - belly) / radius
  if (y < top) return 2
  const along = (y - top) / (belly - top)
  return Math.abs(x - 16 - lean * (1 - along) * (1 - along)) / (radius * Math.pow(along, 0.72))
}

/**
 * The seven pictures, by the program's name as it is in PROGRAMS (content/about.ts; a test holds
 * the two in step). Each is a
 * few plain shapes. The solid parts (light of 1) are what's recognised at a glance; the parts in
 * between (a lamp's light, a flame's edge, a page's shade) are tone, and those are what breathe.
 */
export const PICTURES: Record<string, Picture> = {
  /** A lamp on its cord, its light falling on a table with a screen on it. */
  'Build night': (x, y, time) => {
    const off = Math.abs(x - 16)
    if (y < 3 && off < 1) return 1
    if (y >= 3 && y < 7 && off < 2 + (y - 3)) return 1
    // The table and its legs.
    if (y >= 26 && y < 28 && off < 15) return 1
    if (y >= 28 && off >= 11 && off < 13) return 1
    // What's on it: a screen on its stand.
    if (y >= 16 && y < 23 && off < 5) return 1
    if (y >= 23 && y < 25 && off < 1) return 1
    if (y >= 25 && y < 26 && off < 4) return 1
    // The lamp's light: one even tone, a little thinner toward the table.
    if (y >= 8 && y < 26 && off < 5 + (y - 8) * 0.5) return 0.33 + 0.06 * wave(time, 7) - 0.004 * (y - 8)
    return 0
  },

  /** A flame over two crossed logs. */
  Fireside: (x, y, time) => {
    // The logs: two bars a cell down every three along, crossing.
    if (x >= 7 && x < 25 && y >= 25) {
      const step = Math.floor((x - 7) / 3)
      const row = Math.floor(y) - 25
      if (row === step || row === step + 1 || row === 5 - step || row === 6 - step) return 1
    }
    const tip = 2.5 + 1.2 * wave(time, 5.3)
    const lean = 1.6 * wave(time, 8.1, 0.2)
    if (flame(x, y, 0.5, 3, tip, lean) < 1) return 1
    const edge = flame(x, y, 1, 0, tip, lean)
    return edge < 1 ? 0.8 - 0.42 * edge * edge + 0.05 * wave(time, 3.7, 0.4) : 0
  },

  /** A lit screen, and the heads of the room in front of it. */
  'Demo night': (x, y, time) => {
    for (const [headX, headY] of HEADS) {
      if (disc(x, y, headX, headY, 2.6) < 0) return 1
      // Shoulders: the top of a wide round, under the head.
      if (y > headY + 2 && Math.hypot((x - headX) / 4.6, (y - headY - 7.5) / 4.4) < 1) return 1
    }
    const screen = box(x, y, 16, 10, 14, 8)
    if (screen >= 0) return 0
    // Its frame, then what's showing: a band of light crossing it.
    if (screen > -1) return 1
    return 0.25 + 0.5 * ramp(Math.abs(x + y * 0.7 - 23 - 10 * wave(time, 11)), 7, 1)
  },

  /** Eight seats in a ring, and the light they're sat round. */
  'Founders Circle': (x, y, time) => {
    for (let seat = 0; seat < 8; seat++) {
      const angle = (seat / 8) * TAU
      // The corner seats sit a little further out, so every seat's middle is on a cell corner.
      const reach = seat % 2 ? 8 * Math.SQRT2 : 11
      if (disc(x, y, 16 + reach * Math.cos(angle), 16 + reach * Math.sin(angle), 2.6) < 0) return 1
    }
    // A solid core in an even half tone, clear of the seats.
    const far = Math.hypot(x - 16, y - 16)
    if (far < 2.6) return 1
    return far < 6 ? 0.5 + 0.08 * wave(time, 6.5) : 0
  },

  /** An open book: two pages falling to the spine, lines of writing on each. */
  'Business playbook': (x, y, time) => {
    const off = Math.abs(x - 16)
    if (off >= 14) return 0
    // The pages dip toward the spine, so every row is read along that curve.
    const down = y - 3 * Math.pow(1 - off / 14, 2)
    if (down < 5.5 || down >= 26) return 0
    // The cover's edge, a gap under the pages.
    if (down >= 24) return 1
    if (down >= 23) return 0
    // The writing: every third row left unprinted, each line its own length.
    const row = Math.floor(down - 5.5)
    const end = LINE_ENDS[x < 16 ? 0 : 1]?.[Math.floor((row - 3) / 3)]
    if (row >= 3 && row % 3 === 0 && end !== undefined && off >= 3 && off < 1 + end) return 0
    // The page: solid, with the gutter at the spine in a half tone.
    return off < 3 ? 0.5 + 0.1 * wave(time, 8) : 1
  },

  /** A cup with two handles, on its stem and base. */
  Compete: (x, y, time) => {
    const off = Math.abs(x - 16)
    if (y >= 27 && y < 29 && off < 7) return 1
    if (y >= 25 && y < 27 && off < 4) return 1
    if (y >= 18 && y < 25 && off < 1) return 1
    // The handles: the outer half of a ring either side.
    if (off > 8.5 && Math.abs(Math.hypot(off - 8.5, y - 8.5) - 3.6) < 0.9) return 1
    if (y < 3 || y >= 19) return 0
    // The bowl: straight sides, then round to the stem.
    const half = y < 8 ? 8.5 : 8.5 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 8) / 11, 2)))
    if (off >= half) return 0
    // Its rim is solid; under it a shine crosses the bowl and comes back.
    if (y < 5) return 1
    return 0.5 + 0.5 * ramp(Math.abs(x - 16 - 6.5 * wave(time, 9)), 3.2, 0.6)
  },

  /** A skyline over the river, and its light on the water. */
  'Beyond Proto': (x, y, time) => {
    // The tall tower's mast, and the waterline.
    if (y >= 1 && y < 6 && x >= 15.5 && x < 16.5) return 1
    if (y >= 24 && y < 25 && x >= 1 && x < 31) return 1
    for (const [left, right, top, tone] of TOWERS) {
      if (x < left || x >= right) continue
      if (y >= top && y < 24) return tone < 1 ? tone + 0.05 * wave(time, 9, left / 7) : 1
      // On the water: every other row, reaching further under a taller tower.
      if (y >= 26 && Math.floor(y) % 2 === 0) {
        const reach = 1 + (24 - top) / 3
        return tone * ramp(y - 25 + 1.2 * wave(time, 6, left / 9), reach, reach - 3)
      }
    }
    return 0
  },
}
