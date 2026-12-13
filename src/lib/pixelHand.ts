// The hand at the end of the globe's story, as data. Once the globe has drawn back and the copy has
// come up, scrolling on takes the copy, the pins and the route away and drains the field to harbor,
// far cells first, as the opening's sky drained. A hand comes up out of the dark to meet the globe
// as it comes down into the palm, and the light comes up with it, its dots in the globe's own
// colours on harbor. The globe keeps turning in the palm with the scroll, and specks orbit it.
//
// The hand and the light round it are the reference the team gave, dot for dot: a hand holding a
// glowing ball in a 4 × 4 ordered dither. scripts/hand/trace.py reads its dots back and writes
// assets/hand/hand.png, a pixel to a dot, the tone each dot stood for: drawn in the same dither at
// full light, they give the reference's own dots back; dimmer, the light is still coming up. The
// globe takes the reference's ball's place, the whole glowing ball, the size it is: none of the
// ball's own dots are drawn. Red is the hand's tone, green the light in the air round the ball
// (its rays, the spray, the stars), blue where the hand is. Where the reference has a white dot, ours is the light of the
// hue the globe has there: the field's sweep, fixed to the screen, as every globe cell takes it, so
// the hand and the light are the globe's colours and meet it without a seam. No DOM here: PixelHero
// loads the picture, measures and paints.

import { between, type Disc, type Grid } from './pixelGlobe.ts'
import { bayer, clamp01, DRAIN_STEPS, easeInOutCubic, hash3, HUES, stepped } from './pixelHero.ts'

/** Screens of scroll the hand takes, after the globe's story. */
export const HAND_SCREENS = 1.6

/** The hand's beats, as shares of its scroll. */
export const HAND_BEATS = {
  /** The copy, the pins and the route go. */
  out: [0, 0.12],
  /** The field drains to harbor, far cells first, in hard steps. */
  drain: [0.04, 0.34],
  /** The globe comes down into the palm as the hand comes up to meet it. */
  meet: [0.12, 0.62],
  /** The globe's light comes up on the hand and in the air. */
  light: [0.3, 0.7],
} as const satisfies Record<string, readonly [number, number]>

/**
 * The picture, in dots: its size, the rows of air added over the reference's top edge, the dither's
 * step against the dots, and, in the reference's own frame below those rows, the ball and the box
 * round the hand and the ball together. Printed by scripts/hand/trace.py.
 */
export const HAND_ART = {
  width: 478,
  height: 393,
  pad: 120,
  phase: { x: 0, y: 1 },
  ball: { x: 196.87, y: 124.83, r: 57.81 },
  hand: { left: 107, top: 67, right: 369, bottom: 233 },
} as const

/** The reference's own height, in dots: its frame, without the rows added over it. */
const FRAME = HAND_ART.height - HAND_ART.pad

/** Degrees the globe goes on turning over the hand's scroll, the way it turned before, with the scroll. */
export const HAND_TURN = 70

/** The stars past the picture: the share of dots lit, as at the reference's sides. */
const STARS = 0.0023
const SEED = 47

export type HandPose = {
  /** What's left of the story's own marks: the copy, the pins, the route. */
  keep: number
  /** How much of the field has drained, 0 to 1 in steps. */
  drain: number
  /** How far the globe has come into the palm, 0 at its rest, 1 in the palm. */
  meet: number
  disc: Disc
  /** How far under its place the hand still is, in px. */
  lift: number
  /** The globe's light on the hand and in the air, 0 to 1. */
  light: number
  /** Degrees the globe has turned on past the story's end. */
  turn: number
}

const span = (v: number, [a, b]: readonly [number, number]) => clamp01((v - a) / (b - a))
const smooth01 = (t: number) => t * t * (3 - 2 * t)

/** Room kept round the hand at the screen's edges, in px. */
const MARGIN = 16

/**
 * Where the picture goes on a screen: `px` device px a dot (`dot` CSS px), its frame's corner `x`,
 * `y` dots from the screen's, and the palm, where the globe comes to rest, in CSS px.
 */
export type HandLayout = { px: number; dot: number; x: number; y: number; palm: Disc }

/**
 * The picture on a screen `top` px of which is the bar's, at `dpr` device px to a CSS px. Its dots
 * a whole number of device px each, so every dot is the reference's; as big as has the picture fill
 * the screen's height, as the reference fills its frame, but no bigger than keeps the whole hand
 * across inside the margins. The hand in the middle across, the frame in the middle down, as the
 * reference has the ball half way down, but the hand kept under the bar.
 */
export function handLayout(width: number, height: number, top: number, dpr: number): HandLayout {
  const { ball, hand } = HAND_ART
  const cover = Math.ceil((height * dpr) / FRAME)
  const fit = Math.floor(((width - 2 * MARGIN) * dpr) / (hand.right - hand.left))
  const px = Math.max(1, Math.min(cover, fit))
  const dot = px / dpr
  const x = Math.round((width / dot - hand.left - hand.right) / 2)
  const y = Math.max(Math.round((height / dot - FRAME) / 2), Math.ceil((top + MARGIN) / dot - hand.top))
  return { px, dot, x, y, palm: { cx: (x + ball.x) * dot, cy: (y + ball.y) * dot, r: ball.r * dot } }
}

/** Everything about the hand `progress` through its scroll, 0 to 1, from the globe's `rest` to the `palm`. */
export function handPose(height: number, rest: Disc, palm: Disc, progress: number): HandPose {
  const { ball, hand } = HAND_ART
  const meet = easeInOutCubic(span(progress, HAND_BEATS.meet))
  // From just under the screen's foot.
  const under = height - (palm.cy - ((ball.y - hand.top) / ball.r) * palm.r) + 8
  return {
    keep: 1 - smooth01(span(progress, HAND_BEATS.out)),
    drain: stepped(span(progress, HAND_BEATS.drain), DRAIN_STEPS),
    meet,
    disc: between(rest, palm, meet),
    lift: (1 - meet) * under,
    light: smooth01(span(progress, HAND_BEATS.light)),
    turn: HAND_TURN * clamp01(progress),
  }
}

/** The picture's pixels, as a canvas reads them out. */
export type Art = { width: number; height: number; data: Uint8ClampedArray }

/** What paintHand needs of the screen: its dots, the globe's cells, and where the picture goes. */
export type HandScreen = {
  cols: number
  rows: number
  /** CSS px per dot. */
  dot: number
  /** CSS px per globe cell: the globe covers whole cells, so the hand gives way to it a cell at a time. */
  cell: number
  /** The globe's cells and each one's hue: a lit dot takes the hue of the cell it's in. */
  field: Grid
  layout: HandLayout
}

/** A colour as one word of RGBA pixels, as ImageData holds it. */
const wordOf = (hex: string) => {
  const v = Number.parseInt(hex.slice(1), 16)
  return (0xff000000 | ((v & 0xff) << 16) | (v & 0xff00) | (v >> 16)) >>> 0
}
/** A lit dot in each hue: the hue's light, as the globe's sea is. */
const INKS = HUES.map(({ light }) => wordOf(light))
const HARBOR = 0xff000000

/** The hue of the globe's cell at `x`, `y` CSS px, held at the field's edge past it. */
export function hueOf(field: Grid, cell: number, x: number, y: number) {
  const col = Math.min(field.cols - 1, Math.max(0, Math.floor(x / cell)))
  const row = Math.min(field.rows - 1, Math.max(0, Math.floor(y / cell)))
  return field.hues[row * field.cols + col]!
}

/** The dither's threshold at a pixel of the picture, the reference's own. */
const needAt = (x: number, y: number) => bayer(x + HAND_ART.phase.x, y + HAND_ART.phase.y)

/**
 * The hand and the light round it, a dot to a pixel, into `out` (cols × rows, RGBA as one word):
 * where a dot is lit, the light of the globe's hue there; harbor where the hand is dark; clear
 * elsewhere. The hand comes up from
 * below and the air comes down with the globe, each a whole dot at a time, its dots going with it;
 * both at the light's strength. On the globe's face neither is drawn. Past the picture, a few stars.
 */
export function paintHand(out: Uint32Array, screen: HandScreen, art: Art | null, now: HandPose) {
  const { cols, rows, dot, cell, field, layout } = screen
  const { disc } = now
  out.fill(0)
  if (now.meet <= 0 && now.light <= 0) return
  const lit = now.light
  const r2 = disc.r * disc.r
  // Where the picture's pixel for a dot is: the hand under its place by `lift`; the air as far off
  // its place as the globe still is from the palm.
  const lift = Math.round(now.lift / dot)
  const ax = layout.x + Math.round((disc.cx - layout.palm.cx) / dot)
  const ay = layout.y + Math.round((disc.cy - layout.palm.cy) / dot)
  const aw = art?.width ?? 0
  const ah = art?.height ?? 0
  const pad = HAND_ART.pad
  const data = art?.data
  // Each column's globe cell's middle, across, and the light of each column's hue in this row.
  const across = new Float32Array(cols)
  for (let col = 0; col < cols; col++) across[col] = (Math.floor(((col + 0.5) * dot) / cell) + 0.5) * cell - disc.cx
  const inks = new Uint32Array(cols)
  for (let row = 0; row < rows; row++) {
    const y = (Math.floor(((row + 0.5) * dot) / cell) + 0.5) * cell - disc.cy
    for (let col = 0; col < cols; col++) inks[col] = INKS[hueOf(field, cell, (col + 0.5) * dot, (row + 0.5) * dot)]!
    const hy = row - layout.y - lift + pad
    const handRow = data && hy >= pad && hy < ah ? hy : -1
    const airY = row - ay + pad
    const airRow = data && airY >= 0 && airY < ah ? airY : -1
    for (let col = 0; col < cols; col++) {
      const x = across[col]!
      if (x * x + y * y <= r2) continue
      const k = row * cols + col
      if (handRow >= 0) {
        const hx = col - layout.x
        if (hx >= 0 && hx < aw) {
          const i = (handRow * aw + hx) * 4
          if (data![i + 2]! >= 128) {
            out[k] = (data![i]! / 255) * lit > needAt(hx, handRow) ? inks[col]! : HARBOR
            continue
          }
        }
      }
      if (lit <= 0) continue
      const airX = col - ax
      if (airRow >= 0 && airX >= 0 && airX < aw) {
        if ((data![(airRow * aw + airX) * 4 + 1]! / 255) * lit > needAt(airX, airRow)) {
          out[k] = inks[col]!
          continue
        }
        // The reference's own stars are in it; over it and past it, ours.
        if (airRow >= pad) continue
      }
      if (hash3(col, row, SEED) < STARS * lit) out[k] = inks[col]!
    }
  }
}

/** The specks' rings round the globe, in its radii: tilted, rolled on the screen, and how long a turn takes. */
const RINGS = [
  { r: 1.3, tilt: 72, roll: -18, period: 22, count: 9 },
  { r: 1.5, tilt: 66, roll: 24, period: 31, count: 11 },
  { r: 1.75, tilt: 78, roll: 6, period: 43, count: 7 },
]

export type Speck = { x: number; y: number; size: number }

/**
 * The specks orbiting the globe at `seconds`, `turn` radians on with the scroll: each on its ring,
 * the far half of a ring hidden behind the globe. `shown` of them are out, 0 to 1, each in its
 * turn. `size` is in dots.
 */
export function specksOf(disc: Disc, seconds: number, turn: number, shown = 1): Speck[] {
  const specks: Speck[] = []
  RINGS.forEach((ring, j) => {
    const tilt = (ring.tilt * Math.PI) / 180
    const roll = (ring.roll * Math.PI) / 180
    const R = ring.r * disc.r
    for (let i = 0; i < ring.count; i++) {
      if (hash3(i, j, SEED + 3) >= shown) continue
      const theta = ((i + hash3(i, j, SEED + 1) * 0.7) / ring.count) * Math.PI * 2 + (seconds / ring.period) * Math.PI * 2 + turn
      const c = Math.cos(theta) * R
      const s = Math.sin(theta) * R
      // Along the ring's long axis, then across it, tilted toward us.
      const x = c * Math.cos(roll) - s * Math.sin(roll) * Math.cos(tilt)
      const y = c * Math.sin(roll) + s * Math.cos(roll) * Math.cos(tilt)
      const depth = s * Math.sin(tilt)
      if (depth < 0 && x * x + y * y < disc.r * disc.r) continue
      specks.push({ x: disc.cx + x, y: disc.cy - y, size: hash3(i, j, SEED + 2) < 0.3 ? 2 : 1 })
    }
  })
  return specks
}
