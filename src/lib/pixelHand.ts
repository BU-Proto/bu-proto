// The hand at the end of the globe's story, as data. Once the globe has drawn back and the copy has
// come up, scrolling on takes the copy, the pins and the route away and drains the field to harbor,
// far cells first, as the opening's sky drained. A hand comes up out of the dark to meet the globe
// as it comes down into the palm, and the light comes up with it: the hand in an ordered dither,
// the light in the air round the globe a random spray leaning up and to the left, with rays and a
// few stars, frost on harbor, as the reference is white dots on black. The globe keeps turning in
// the palm with the scroll, and specks orbit it.
//
// The hand is a picture, assets/hand/hand.webp, made by scripts/hand/render.py: a hand modelled in
// signed distances, posed and lit after the reference: the ball up on the fingers, the palm open
// beside it in the ball's shadow, the thumb up beyond. Its channels are the ball's own light (red),
// the key light from up and to the left (green), where the hand is in front of the ball (blue) and
// the hand's shape (alpha). No DOM here: PixelHero loads the picture, measures and paints.

import { between, type Disc } from './pixelGlobe.ts'
import { bayer, clamp01, DRAIN_STEPS, easeInOutCubic, hash3, stepped } from './pixelHero.ts'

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
 * The picture: its size in px, the ball in it, and how far the hand, not counting its arm, reaches
 * from the ball's middle, in its radii. The arm runs down and to the right and is cut off by the
 * picture's right edge, and only that one, so that edge is always kept off the screen.
 */
export const HAND_ART = {
  width: 1000,
  height: 1000,
  ball: { x: 250, y: 230, r: 100 },
  reach: { left: 2.33, top: 1.96, right: 4.02, bottom: 3.3 },
} as const

/** CSS px per dot of the hand and its light: the globe's checkers' own block. */
export const DOT = 2

/** Degrees the globe goes on turning over the hand's scroll, the way it turned before, with the scroll. */
export const HAND_TURN = 70

/**
 * The hand's light, matched to the reference's dot density by overlay: mostly the key, so the
 * palm's hollow in the ball's shadow stays black, with a little of the ball's own light.
 */
const GAIN = 3
const KEY = 1.2
const BALL = 0.15
/** How much of the air's light shows over the hand's dark, in front of it. */
const HAZE = 0.35
/** The hand's tone that is still no dot: the lattice starts a little above black. */
const FLOOR = 0.03
/** The most of the hand's dots ever lit, so the lattice shows even where it's brightest. */
const CAP = 0.82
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
 * Where the globe sits in the palm on a screen `top` px of which is the bar's: the whole hand as
 * big as fits under the bar and across, but the globe no more than a sixth of the screen's height,
 * and the hand in the middle, as the reference has it; moved right only as far as keeps the
 * picture's right edge, where the arm is cut off, off the screen.
 */
export function palmOf(width: number, height: number, top: number): Disc {
  const { width: w, ball, reach } = HAND_ART
  const r = Math.min(
    height * 0.16,
    (height - top - MARGIN) / (reach.top + reach.bottom),
    (width - 2 * MARGIN) / (reach.left + reach.right),
  )
  const cx = Math.max(width / 2 - ((reach.right - reach.left) / 2) * r, width - ((w - ball.x) / ball.r) * r)
  const cy = (top + height) / 2 - ((reach.bottom - reach.top) / 2) * r
  return { cx, cy, r }
}

/** Everything about the hand `progress` through its scroll, 0 to 1, from the globe's `rest` to the `palm`. */
export function handPose(height: number, rest: Disc, palm: Disc, progress: number): HandPose {
  const meet = easeInOutCubic(span(progress, HAND_BEATS.meet))
  // From just under the screen's foot.
  const under = height - (palm.cy - HAND_ART.reach.top * palm.r) + 8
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

/** Rays off the ball, as the reference's: one long one up, a spray up and left, a few short. */
const RAYS = [
  { at: -70, width: 6, length: 2.2, strength: 0.85 },
  { at: -152, width: 14, length: 0.9, strength: 0.5 },
  { at: -120, width: 5, length: 0.8, strength: 0.3 },
  { at: -35, width: 5, length: 0.6, strength: 0.12 },
  { at: 172, width: 7, length: 0.6, strength: 0.25 },
].map((ray) => {
  const at = (ray.at * Math.PI) / 180
  const width = (ray.width * Math.PI) / 180
  // Past three widths off a ray, it adds nothing that shows.
  return { ...ray, x: Math.cos(at), y: Math.sin(at), width, near: Math.cos(Math.min(Math.PI, width * 3)) }
})

/**
 * The glow leans up and to the left, off the open side of the hand, as the reference's does: at
 * full strength there, a fifth of it down and to the right, where the hand is, so the hand's
 * edges and the gap by the thumb stay dark.
 */
const LEAN = (-130 * Math.PI) / 180
const LEAN_X = Math.cos(LEAN)
const LEAN_Y = Math.sin(LEAN)
const SHADE = 0.2
/** The stars: the chance of a dot anywhere being lit at full light. */
const STARS = 0.003
/** The air is worked out every so many dots and filled in between: it's soft but for the rays. */
const AIR_STEP = 2

/** The air's light at a point `dx`, `dy` CSS px from the middle of a ball of radius `r`. */
function airAt(dx: number, dy: number, r: number) {
  const d = Math.hypot(dx, dy) || 1e-6
  const out = Math.max(0, d - r) / r
  const ux = dx / d
  const uy = dy / d
  const side = SHADE + (1 - SHADE) * (0.5 + 0.5 * (ux * LEAN_X + uy * LEAN_Y))
  let v = side * (0.85 * Math.exp(-out / 0.22) + 0.14 * Math.exp(-out / 0.55))
  for (const ray of RAYS) {
    const along = ux * ray.x + uy * ray.y
    if (along < ray.near) continue
    const off = Math.atan2(ux * ray.y - uy * ray.x, along) / ray.width
    v += ray.strength * Math.exp(-off * off - out / ray.length)
  }
  return Math.min(1, v) + STARS
}

/**
 * The light in the air round the ball in the palm, a dot at a time (`dot` CSS px a side, cols ×
 * rows of them): the chance each dot is lit at full light. A glow off the rim, the rays, and a few
 * stars everywhere.
 */
export function airOf(cols: number, rows: number, dot: number, palm: Disc): Float32Array {
  const across = Math.ceil(cols / AIR_STEP) + 1
  const down = Math.ceil(rows / AIR_STEP) + 1
  const coarse = new Float32Array(across * down)
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++)
      coarse[j * across + i] = airAt((i * AIR_STEP + 0.5) * dot - palm.cx, (j * AIR_STEP + 0.5) * dot - palm.cy, palm.r)
  const air = new Float32Array(cols * rows)
  for (let row = 0; row < rows; row++) {
    const j = Math.floor(row / AIR_STEP)
    const fy = row / AIR_STEP - j
    for (let col = 0; col < cols; col++) {
      const i = Math.floor(col / AIR_STEP)
      const fx = col / AIR_STEP - i
      const k = j * across + i
      air[row * cols + col] =
        (coarse[k]! * (1 - fx) + coarse[k + 1]! * fx) * (1 - fy) + (coarse[k + across]! * (1 - fx) + coarse[k + across + 1]! * fx) * fy
    }
  }
  return air
}

/** The picture's pixels, as a canvas reads them out. */
export type Art = { width: number; height: number; data: Uint8ClampedArray }

/**
 * The hand laid on the screen's dots once, in its place in the palm: each dot's light at full
 * light, -1 off the hand, and whether it's in front of the ball. Coming up, it moves a whole dot at
 * a time, as the lattice it's drawn in is fixed to the screen.
 */
export type HandDots = { light: Float32Array; front: Uint8Array }

/** What paintHand needs of the screen: its dots, the globe's cells, the air and the hand. */
export type HandScreen = {
  cols: number
  rows: number
  /** CSS px per dot. */
  dot: number
  /** CSS px per globe cell: the globe covers whole cells, so the hand gives way to it a cell at a time. */
  cell: number
  palm: Disc
  air: Float32Array
  /** The hand, once its picture is in. */
  hand: HandDots | null
}

/** The picture read onto `cols` × `rows` dots of `dot` CSS px, the ball on the `palm`. */
export function handDots(cols: number, rows: number, dot: number, palm: Disc, art: Art): HandDots {
  const { ball } = HAND_ART
  const { width: aw, height: ah, data } = art
  const light = new Float32Array(cols * rows).fill(-1)
  const front = new Uint8Array(cols * rows)
  const scale = ball.r / palm.r
  const ox = ball.x - palm.cx * scale - 0.5
  const oy = ball.y - palm.cy * scale - 0.5
  for (let row = 0; row < rows; row++) {
    const v = (row + 0.5) * dot * scale + oy
    if (v < 0 || v >= ah - 1) continue
    const v0 = v | 0
    const fv = v - v0
    for (let col = 0; col < cols; col++) {
      const u = (col + 0.5) * dot * scale + ox
      if (u < 0 || u >= aw - 1) continue
      // Read between the picture's pixels.
      const u0 = u | 0
      const fu = u - u0
      const i00 = (v0 * aw + u0) * 4
      const i01 = i00 + aw * 4
      const w00 = (1 - fu) * (1 - fv)
      const w10 = fu * (1 - fv)
      const w01 = (1 - fu) * fv
      const w11 = fu * fv
      const at = (c: number) => data[i00 + c]! * w00 + data[i00 + 4 + c]! * w10 + data[i01 + c]! * w01 + data[i01 + 4 + c]! * w11
      if (at(3) < 128) continue
      const k = row * cols + col
      light[k] = (at(0) / 255) * 1.1 * BALL + (at(1) / 255) * KEY
      front[k] = at(2) >= 128 ? 1 : 0
    }
  }
  return { light, front }
}

const FROST = 0xffffffff
const HARBOR = 0xff000000

/**
 * For each of the 16 places in the 4 × 4 ordered dither, the light a dot of the hand needs to be
 * lit at `lit`: the tone curve turned round, so each dot is one comparison.
 */
function needs(lit: number) {
  const need = new Float32Array(16)
  for (let k = 0; k < 16; k++) {
    const b = bayer(k & 3, k >> 2)
    need[k] = b >= CAP || lit <= 0 ? Infinity : -Math.log(1 - FLOOR - b * (1 - FLOOR)) / GAIN / lit
  }
  return need
}

/**
 * The hand and the light round it, a dot to a pixel, into `out` (cols × rows, RGBA as one word):
 * frost where a dot is lit, harbor where the hand is dark, clear elsewhere. On the globe's face
 * only the fingers in front of it are drawn; the air keeps off it, and over the hand's dark only a
 * little of it shows.
 */
export function paintHand(out: Uint32Array, screen: HandScreen, now: HandPose) {
  const { cols, rows, dot, cell, palm, air, hand } = screen
  const { disc } = now
  out.fill(0)
  if (now.meet <= 0 && now.light <= 0) return
  const lit = now.light
  const need = needs(lit)
  // The hand comes up a whole dot at a time; the air follows the globe down the same way.
  const lift = Math.round(now.lift / dot)
  const ax = Math.round((disc.cx - palm.cx) / dot)
  const ay = Math.round((disc.cy - palm.cy) / dot)
  const r2 = disc.r * disc.r
  // Each column's globe cell's middle, across.
  const across = new Float32Array(cols)
  for (let col = 0; col < cols; col++) across[col] = (Math.floor(((col + 0.5) * dot) / cell) + 0.5) * cell - disc.cx
  for (let row = 0; row < rows; row++) {
    const y = (Math.floor(((row + 0.5) * dot) / cell) + 0.5) * cell - disc.cy
    const from = row - lift
    const handRow = hand && from >= 0 && from < rows ? from * cols : -1
    const ar = row - ay
    const airRow = ar >= 0 && ar < rows ? ar * cols : -1
    const phase = (row & 3) * 4
    for (let col = 0; col < cols; col++) {
      const x = across[col]!
      const onGlobe = x * x + y * y <= r2
      const k = row * cols + col
      let dark = false
      if (handRow >= 0) {
        const light = hand!.light[handRow + col]!
        if (light >= 0) {
          if (onGlobe && !hand!.front[handRow + col]) continue
          if (light > need[phase + (col & 3)]!) {
            out[k] = FROST
            continue
          }
          out[k] = HARBOR
          dark = true
        }
      }
      if (onGlobe || lit <= 0) continue
      const ac = col - ax
      const a = airRow >= 0 && ac >= 0 && ac < cols ? air[airRow + ac]! : STARS
      // Over the hand's dark, a little of the light in the air in front of it, as the reference's.
      if (hash3(col, row, SEED) < a * lit * (dark ? HAZE : 1)) out[k] = FROST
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
