// The hand at the end of the globe's story, drawn in the print.
//
// The print is the site's one way of drawing (dither-field/dither.ts): a lattice of small square
// cells, each one flat ink, toned only by an ordered dither of three amounts of light, red, green and
// blue. This file paints those amounts for the hand and everything round it, a light sample at a
// time, into a picture of light the renderer dithers on the same lattice as the sky behind it. It
// paints no colour itself: every tone comes out of the print's own two ramps, cool (night, dusk,
// royal, cyan, white) and warm (sparse red, red, yellow, white-hot).
//
// The hand is the team's reference: a hand in white dots on the dark, holding a glowing ball, its
// shape and its light the reference's own. scripts/hand/trace.py read the reference's dots back
// (assets/hand/hand.png), and here the hand's tone is read off them as finely as the reference's
// dither lets it be, two of its dots across: the bright top of the thumb and the broken dark along
// its outer edge, the palm's hollow, the creases, the lit edges of the curled fingers. That tone is
// printed as the globe's face is, on the field's own lattice and in its own cells, each sample of it
// a place along the cool ramp, as bright on the whole as the reference is there: its brightest white
// with cyan among it, its middle royal and cyan, its shadows dusk and night with the reference's
// sparse dots in them. Every cell of the hand is inked, so the hand is a dark shape in front of the
// light round it and the light doesn't show through it. Its shape is where the reference has its
// hand; the globe takes the ball's place, the size the ball was. A finger the reference shows in
// front of the ball is in front of the globe too.

// Round it the air holds the globe's light: a glow from the globe's edge, strongest where its limb is
// brightest and thinning into the dark, meeting the globe's own haze with no gap; the reference's
// rays fanning up out of the globe, their light pulsing outward; a sparse spray of single bright
// cells streaming out along them; embers, single cells with short trails, leaving the globe's lit
// upper edge and drifting up, going out by stepping down the warm ramp, white, yellow, gold, red,
// a flicker, gone; and specks orbiting the globe, bright in front of it and dim behind.
//
// The hand comes up out of the dark as the globe comes down into the palm, a dark shape at first,
// and the globe's light comes up on it: it climbs the ramp, its brightest first, its cells coming on
// in the dither's order, until it is the reference. Nothing fades: cells turn on or off.
//
// Its parts move as lib/pixelHand's rig says (handTurnsInto): the fingers closing round the globe,
// stroking it, the thumb holding it, the grip. Each light sample finds the point of the hand that
// has turned onto it, so a finger carries its own tone wherever it goes.
//
// No DOM here: the caller owns the pictures of light and hands them in; a frame allocates nothing.

import { BLUE_STEPS, blueShare, INK_TONE, inkFor, inkIndex, latticeOf } from '../dither-field/dither.ts'
import type { LightImage } from '../dither-field/printLayer.ts'
import { cool, fbm } from '../dither-field/shapes.ts'
import {
  type Art,
  type Disc,
  HAND_ART,
  HAND_BONES,
  HAND_SHAPE,
  handTurnsInto,
  hash3,
  type HandLayout,
  type HandPose,
  RING_SPECKS,
  ringsInto,
  SPECK_FLOATS,
} from './pixelHand.ts'

/**
 * The pictures of light are the print's (dither-field/printLayer.ts): four floats a sample, the red,
 * green and blue light and the cover, `scale` CSS px a sample, from (`x`, `y`) on the canvas.
 */
export type { LightImage }

/** What the painter needs of the screen. */
export type HandLightScene = {
  /** Where the hand's picture goes on the screen (lib/pixelHand handLayout). */
  layout: HandLayout
  /** A cell's side, in CSS px: the print's, its geometry's grainPx over its fieldDpr. */
  grain: number
  /**
   * The globe's own picture of light this frame (lib/globeLight paintGlobe), if it's painted before
   * the hand: then the glow round the globe is strongest where the globe's limb is brightest, and
   * the hand's picture carries the glow on over the globe's haze, the two lights together, so there
   * is no dark gap between the globe's edge and the air round it.
   */
  globe?: LightImage | null
}

// The light. The ramps are read from a table: a sample takes its place along one, never a colour.

const RAMP = 1024
function tableOf(ramp: (t: number) => readonly [number, number, number]) {
  const table = new Float32Array(RAMP * 3)
  for (let i = 0; i < RAMP; i++) {
    const light = ramp(i / (RAMP - 1))
    table[i * 3] = light[0]
    table[i * 3 + 1] = light[1]
    table[i * 3 + 2] = light[2]
  }
  return table
}
const COOL = tableOf(cool)
const place = (amount: number) => (amount <= 0 ? 0 : amount >= 1 ? (RAMP - 1) * 3 : ((amount * (RAMP - 1) + 0.5) | 0) * 3)

/** How finely the hand's tones are told apart on their way to the ramp. */
const TONES = 1024
/**
 * Where on the cool ramp each tone of the reference's sits, TONES + 1 of them from none of its dots
 * lit to all: the place whose cells, as the print inks them, are as bright on the whole as that
 * share of the reference's dots, white on the dark, each ink as bright as INK_TONE has it. Its
 * brightest go no further up than white, short of where the ramp's red outruns its green and puts
 * pink in it; a little short of that, cyan comes in among the white.
 */
const PLACE_OF = (() => {
  let top = 0
  while (top < RAMP - 1 && COOL[(top + 1) * 3]! <= COOL[(top + 1) * 3 + 1]!) top++
  const bright = new Float64Array(top + 1)
  for (let k = 0; k <= top; k++) {
    let sum = 0
    for (let rank = 0; rank < 64; rank++) sum += INK_TONE[inkFor(COOL[k * 3]!, COOL[k * 3 + 1]!, COOL[k * 3 + 2]!, (rank + 0.5) / 64)]!
    bright[k] = Math.max(sum / 64, k > 0 ? bright[k - 1]! : 0)
  }
  const out = new Float32Array(TONES + 1)
  for (let s = 0, k = 0; s <= TONES; s++) {
    while (k < top && bright[k]! < s / TONES) k++
    out[s] = k / (RAMP - 1)
  }
  return out
})()

/** The inks the marks are printed in, a cell each, each exactly that ink (dither-field/dither.ts INKS). */
const INK = {
  white: inkIndex('white'),
  yellow: inkIndex('yellow'),
  gold: inkIndex('gold'),
  red: inkIndex('red'),
  cyan: inkIndex('cyan'),
  royal: inkIndex('royal'),
} as const
type Exact = keyof typeof INK

/** A hand's moving parts, as lib/pixelHand HAND_SHAPE gives them: outlines in dots, in the reference's frame. */
export type HandShape = {
  readonly parts: readonly {
    readonly name: string
    readonly outline: readonly (readonly [number, number])[]
    readonly seam: readonly (readonly [number, number])[] | null
    readonly under?: { readonly from: readonly [number, number]; readonly to: readonly [number, number]; readonly radius: readonly [number, number] } | null
  }[]
}

// The hand, worked out once.

/** How far round an outline its distance is worked out exactly, in dots; past that it is only in or out. */
const BAND = 12
/** How many dots out into the air each part is carried, so its edge is found wherever it turns. */
const CARRY = 3

/** The floats kept for each pixel of the picture: how far in from the hand's edge, and from its own part's. */
const LIT = 2
/** Which: how far in from the air (dots, out past the edge negative); and how far in from its own part's edge, for a finger over the globe. */
const L = { edge: 0, own: 1 } as const

export type HandLight = {
  /** The hand's picture, in pixels: the reference's size. */
  width: number
  height: number
  /**
   * The tone of the reference's hand, 0 to 1: the share of its dots lit in each 2 × 2 of the
   * picture's pixels, of those that are the hand, held at the corner the four share, so pixel
   * (x, y) holds the point (x + 1, y + 1). Carried a little way out past its edge and under the
   * ball where a finger runs on in front of it, so the tone read between pixels at the edge is the
   * hand's own.
   */
  tone: Float32Array
  /**
   * The least of the cool ramp the hand is printed at, held at the corners as `tone` is: its
   * shadows' night, as deep as the hand round it is lit, so the palm's hollow and the creases are
   * night and dusk and the hand's dark side, lit nowhere near, goes into the ground as the
   * reference's does.
   */
  shadow: Float32Array
  /** Which part each pixel is, carried a few pixels out into the air round it: 0 none, 1 the palm, 2 + b part b. */
  owner: Uint8Array
  /**
   * How much of its part's turn each pixel takes, in 255ths: all of it for most of the part,
   * falling to none at the seam where it grows from the palm.
   */
  take: Uint8Array
  /** Which parts can turn onto each pixel, a bit for each: 1 << b for part b. */
  reach: Uint8Array
  /** The box round the whole hand and its reach, in pixels of the picture: x0, y0, x1, y1. */
  box: readonly [number, number, number, number]
  /** Along each row of the picture, the first pixel and the one past the last the hand can be on. */
  spans: Int32Array
  /**
   * For each pixel of a part, how deep a fold of skin shows there when the part has turned off it,
   * 0 to 1: the skin it grows out of, deepest at the palm, none FOLD dots from it; and well inside
   * the hand, the finger it lay over, in its shadow. Out at the hand's edge, nothing: the air.
   */
  fold: Float32Array
  /** LIT floats for each pixel of the picture, as L names them. */
  lit: Float32Array
  /**
   * For each pixel the hand can be on, what has turned onto it: part b with t 255ths of its turn as
   * b * 256 + t, PALM, FOLDED, or -1 for nothing. Found each frame where a part can turn to.
   */
  found: Int16Array
  /** The pixels a part can turn onto, row by row. */
  reached: Int32Array
  /** Where each row's pixels start in `reached`: row y's are from reachedStart[y] to reachedStart[y + 1]. */
  reachedStart: Int32Array
  /** The air's picture's size: the reference's. */
  airWidth: number
  airHeight: number
  /** The air's light, smoothed: the reference's rays and spray, as much of it as its dots stand for. */
  glow: Float32Array
  /** Along each row of the air's picture, the first pixel and the one past the last with any of that light. */
  glowSpans: Int32Array
  /**
   * The spray: the reference's own lit dots in the air, past the ball, SPRAY_FLOATS floats each:
   * which way out from the ball's middle (cos, sin), how far out (in ball radii), its draw (0 to 1),
   * how fast it streams out once alive (globe radii a second), and how far out it lasts as it goes.
   */
  spray: Float32Array
}

/** The reference's 4 × 4 ordered dither, a row out of step, as trace.py read it. */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const needAt = (x: number, y: number) => (BAYER4[((y + HAND_ART.phase.y) & 3) * 4 + ((x + HAND_ART.phase.x) & 3)]! + 0.5) / 16

/** Each part's farthest turn either way, in degrees: open, or swaying, stroking and gripping together, and some room. */
const MOST_TURN = 14

/** The least of the air's smoothed light that counts as any. */
const GLOW_LEAST = 0.004

/** How far from the palm, in dots, a part that has turned off its place leaves a fold of skin there. */
const FOLD = 9

/** Which parts are in front of the globe, a bit each: the index, middle and ring fingers. The thumb is behind it. */
const FRONT_PARTS = 0b1110
/** How far past the reference's hand, in its pixels, a finger's tone runs on over the ball before it's gone; inside the blur's reach. */
const TONE_FADE = 5.5
/** How much of its dots the skin a part has turned off loses: a crease, not a crack. */
const FOLD_SHADE = 0.3

/** Euclidean distance to the nearest pixel where `near` is set, for every pixel (Felzenszwalb and Huttenlocher's two passes). */
function distanceTo(near: Uint8Array, w: number, h: number): Float32Array {
  const BIG = 1e12
  const n = Math.max(w, h)
  const f = new Float64Array(n)
  const d = new Float64Array(n)
  const v = new Int32Array(n)
  const z = new Float64Array(n + 1)
  const grid = new Float64Array(w * h)
  for (let i = 0; i < w * h; i++) grid[i] = near[i] ? 0 : BIG
  const pass = (len: number) => {
    let k = 0
    v[0] = 0
    z[0] = -Infinity
    z[1] = Infinity
    for (let q = 1; q < len; q++) {
      let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
      while (s <= z[k]!) {
        k--
        s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
      }
      k++
      v[k] = q
      z[k] = s
      z[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < len; q++) {
      while (z[k + 1]! < q) k++
      d[q] = (q - v[k]!) ** 2 + f[v[k]!]!
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x]!
    pass(h)
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y]!
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x]!
    pass(w)
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(Math.min(d[x]!, BIG))
  }
  return out
}

/** A Gaussian blur, `sigma` pixels, edges held. Where `weight` is given, only those pixels count, so an edge doesn't darken. */
function blurred(src: Float32Array, w: number, h: number, sigma: number, weight?: Float32Array): Float32Array {
  const r = Math.max(1, Math.ceil(sigma * 2.5))
  const kernel = new Float32Array(2 * r + 1)
  for (let i = -r; i <= r; i++) kernel[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma))
  const value = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) value[i] = weight ? src[i]! * weight[i]! : src[i]!
  const pass = (from: Float32Array, to: Float32Array, across: boolean) => {
    if (across)
      for (let y = 0; y < h; y++) {
        const row = y * w
        for (let x = 0; x < w; x++) {
          let sum = 0
          for (let o = -r; o <= r; o++) {
            const xx = x + o < 0 ? 0 : x + o >= w ? w - 1 : x + o
            sum += from[row + xx]! * kernel[o + r]!
          }
          to[row + x] = sum
        }
      }
    else
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let sum = 0
          for (let o = -r; o <= r; o++) {
            const yy = y + o < 0 ? 0 : y + o >= h ? h - 1 : y + o
            sum += from[yy * w + x]! * kernel[o + r]!
          }
          to[y * w + x] = sum
        }
  }
  const scratch = new Float32Array(w * h)
  pass(value, scratch, true)
  pass(scratch, value, false)
  if (!weight) {
    // Every pixel counts: each sum is over the whole kernel, both ways.
    let total = 0
    for (let i = 0; i < kernel.length; i++) total += kernel[i]!
    for (let i = 0; i < w * h; i++) value[i] = value[i]! / (total * total)
    return value
  }
  const mass = Float32Array.from(weight)
  pass(mass, scratch, true)
  pass(scratch, mass, false)
  for (let i = 0; i < w * h; i++) value[i] = mass[i]! > 1e-6 ? value[i]! / mass[i]! : 0
  return value
}

/**
 * How far each pixel's middle is from an outline, in dots, in from it positive and out negative, to
 * within BAND of it exactly and BAND past that. The outline in dots of the reference's frame, moved
 * down `down` rows into the picture's.
 */
function outlineDistance(outline: readonly (readonly [number, number])[], down: number, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h).fill(BAND)
  const n = outline.length
  // How far from the nearest edge, round each edge.
  for (let k = 0; k < n; k++) {
    const [ax, ay0] = outline[k]!
    const [bx, by0] = outline[(k + 1) % n]!
    const ay = ay0 + down
    const by = by0 + down
    const ex = bx - ax
    const ey = by - ay
    const length2 = ex * ex + ey * ey || 1
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - BAND))
    const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + BAND))
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - BAND))
    const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + BAND))
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - ax
        const py = y + 0.5 - ay
        let t = (px * ex + py * ey) / length2
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const d = Math.hypot(px - t * ex, py - t * ey)
        if (d < out[y * w + x]!) out[y * w + x] = d
      }
  }
  // Out is negative: each row's middles inside the outline, between its crossings, keep their sign.
  const crossings: number[] = []
  for (let y = 0; y < h; y++) {
    const yc = y + 0.5 - down
    crossings.length = 0
    for (let k = 0; k < n; k++) {
      const [ax, ay] = outline[k]!
      const [bx, by] = outline[(k + 1) % n]!
      if (ay <= yc !== by <= yc) crossings.push(ax + ((yc - ay) * (bx - ax)) / (by - ay))
    }
    crossings.sort((a, b) => a - b)
    let x = 0
    for (let c = 0; c + 1 < crossings.length; c += 2) {
      const from = Math.max(0, Math.ceil(crossings[c]! - 0.5))
      const to = Math.min(w, Math.floor(crossings[c + 1]! - 0.5) + 1)
      for (; x < from; x++) out[y * w + x] = -out[y * w + x]!
      x = Math.max(x, to)
    }
    for (; x < w; x++) out[y * w + x] = -out[y * w + x]!
  }
  return out
}

/** How far each pixel's middle is from a line through points, in dots, the line in the reference's frame moved down `down` rows. */
function lineDistance(points: readonly (readonly [number, number])[], down: number, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h).fill(1e6)
  for (let k = 0; k + 1 < points.length; k++) {
    const [ax, ay0] = points[k]!
    const [bx, by0] = points[k + 1]!
    const ay = ay0 + down
    const ex = bx - ax
    const ey = by0 + down - ay
    const length2 = ex * ex + ey * ey || 1
    for (let i = 0; i < w * h; i++) {
      const px = (i % w) + 0.5 - ax
      const py = Math.floor(i / w) + 0.5 - ay
      let t = (px * ex + py * ey) / length2
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const d = Math.hypot(px - t * ex, py - t * ey)
      if (d < out[i]!) out[i] = d
    }
  }
  return out
}

/** Where each row's pixels start in a list of pixels in order, `h` rows of `w`, and one past the last. */
function rowsOf(list: readonly number[], w: number, h: number) {
  const start = new Int32Array(h + 1)
  for (let p = 0, y = 0; y <= h; y++) {
    while (p < list.length && list[p]! < y * w) p++
    start[y] = p
  }
  return start
}

const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/**
 * The hand read once for painting in the print, from the picture (`art`: the hand's tone in red, the
 * air's in green, where the hand is in blue): the hand's tone and where its edge is, and the air's
 * light. If it `moves`, its parts move, each as its outline in `shape` (lib/pixelHand HAND_SHAPE
 * unless another is given) says which of the hand is that part; if not, it is all palm and holds
 * still.
 */
export function prepareHandLight(art: Art, moves = false, shape: HandShape = HAND_SHAPE): HandLight {
  const { width: w, height: h, data } = art
  const pad = HAND_ART.pad
  const n = w * h
  const moving = moves

  // The reference's hand: where it is, and its own dots, as its dither gives them back: the tone
  // trace.py wrote for each over its place in the matrix.
  const isArt = new Uint8Array(n)
  const notArt = new Uint8Array(n)
  const dots = new Uint8Array(n)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      isArt[i] = data[i * 4 + 2]! >= 128 ? 1 : 0
      notArt[i] = 1 - isArt[i]!
      dots[i] = isArt[i] && data[i * 4]! / 255 > needAt(x, y) ? 1 : 0
    }
  // The shape: how far each pixel is from the reference hand's edge, in from it positive.
  const inward = distanceTo(notArt, w, h)
  const outward = distanceTo(isArt, w, h)
  // Its tone as finely as the dither lets it be read: the share of its dots lit in each 2 × 2 of
  // the hand's, at the corner the four share. The reference's matrix holds one place of each
  // quarter of its range in every 2 × 2, so a flat tone comes back to within a quarter, and its
  // modelling down to two of its dots across. (trace.py's tone, the share over 4 × 4 cells, keeps
  // the reference's dots but smooths its modelling away.)
  const raw = new Float32Array(n)
  const some = new Float32Array(n)
  const near = new Float32Array(n)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let hand = 0
      let lit = 0
      let nearest = Infinity
      for (let k = 0; k < 4; k++) {
        const xx = Math.min(w - 1, x + (k & 1))
        const yy = Math.min(h - 1, y + (k >> 1))
        hand += isArt[yy * w + xx]!
        lit += dots[yy * w + xx]!
        nearest = Math.min(nearest, outward[yy * w + xx]!)
      }
      raw[y * w + x] = hand > 0 ? lit / hand : 0
      some[y * w + x] = hand > 0 ? 1 : 0
      near[y * w + x] = nearest
    }
  // Past the reference's hand, where a finger runs on over the ball, its tone carried on from the
  // nearest of the hand's own and thinning out over TONE_FADE pixels: the blur alone reaches a
  // square round the hand, which would end a finger on a straight line.
  const spread = blurred(raw, w, h, 2.5, some)
  const tone = new Float32Array(n)
  for (let i = 0; i < n; i++) tone[i] = some[i] ? raw[i]! : spread[i]! * (1 - smoothstep(1, TONE_FADE, near[i]!))
  const round = blurred(raw, w, h, SKIN.round, some)
  const shadow = new Float32Array(n)
  for (let i = 0; i < n; i++) shadow[i] = some[i] ? SKIN.shadow * smoothstep(SKIN.lit[0], SKIN.lit[1], round[i]!) : 0
  const whole = new Float32Array(n)
  for (let i = 0; i < n; i++) whole[i] = Math.max(-BAND, Math.min(BAND, isArt[i] ? inward[i]! - 0.5 : 0.5 - outward[i]!))
  // Each part's outline is loose, its dark side and all: it says which of the hand is that part,
  // and the reference says where its edge is. Only over the ball, where the reference shows the ball
  // and not the fingers in front of it, does a finger's own shape add to the hand's: its outline
  // there, or, for a finger that lies on across the ball, the finger running on under its edge to
  // the knuckle, round.
  const { ball } = HAND_ART
  const ballX = ball.x
  const ballY = ball.y + pad
  const parts = shape.parts.map((part) => {
    const own = outlineDistance(part.outline, pad, w, h)
    const under = part.under
    if (!under) return own
    const [fx, fy0] = under.from
    const [tx, ty0] = under.to
    const fy = fy0 + pad
    const ex = tx - fx
    const ey = ty0 + pad - fy
    const length2 = ex * ex + ey * ey || 1
    for (let i = 0; i < n; i++) {
      const px = (i % w) + 0.5 - fx
      const py = Math.floor(i / w) + 0.5 - fy
      let t = (px * ex + py * ey) / length2
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const round = under.radius[0] + (under.radius[1] - under.radius[0]) * t - Math.hypot(px - t * ex, py - t * ey)
      const inBall = Math.hypot((i % w) + 0.5 - ballX, Math.floor(i / w) + 0.5 - ballY) < ball.r
      own[i] = inBall ? Math.min(BAND, round) : Math.max(own[i]!, Math.min(BAND, round))
    }
    return own
  })
  for (const own of parts)
    for (let i = 0; i < n; i++) {
      if (own[i]! <= whole[i]!) continue
      if (Math.hypot((i % w) + 0.5 - ballX, Math.floor(i / w) + 0.5 - ballY) < ball.r + 1) whole[i] = own[i]!
    }
  // The edge smooth between pixels: a touch of blur takes out the dots' steps.
  const edge = blurred(whole, w, h, 0.6)

  // Which part each pixel is: the frontmost part whose outline holds it, else the palm; carried a
  // few pixels out into the air as the part nearest there. Parts back to front: the thumb, the
  // ring, middle and index fingers.
  const BACK_TO_FRONT = [0, 3, 2, 1].filter((b) => b < parts.length)
  const owner = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (edge[i]! <= -CARRY) continue
    owner[i] = 1
    if (!moving) continue
    if (edge[i]! > 0) {
      for (const b of BACK_TO_FRONT) if (parts[b]![i]! > 0) owner[i] = 2 + b
    } else {
      let best = -CARRY
      for (const b of BACK_TO_FRONT)
        if (parts[b]![i]! >= best) {
          best = parts[b]![i]!
          owner[i] = 2 + b
        }
    }
  }
  // How much of its turn each pixel takes, in 255ths: all of it, but less near a seam where the part grows from the palm.
  const takes = new Uint8Array(n).fill(255)
  for (let b = 0; b < shape.parts.length; b++) {
    const seam = shape.parts[b]!.seam
    if (!seam) continue
    const d = lineDistance(seam, pad, w, h)
    for (let i = 0; i < n; i++) if (owner[i] === 2 + b) takes[i] = Math.round(Math.max(1 / 255, smoothstep(0, 10, d[i]!)) * 255)
  }

  // Which parts can turn onto each pixel: each part's pixels turned as far as it goes either way,
  // then a pixel round; and the box round all of it.
  const swept = new Uint8Array(n)
  const turns: number[] = []
  for (let deg = -MOST_TURN; deg <= MOST_TURN; deg += 0.5) turns.push((deg * Math.PI) / 180)
  for (let i = 0; i < n; i++) {
    const part = owner[i]! - 2
    if (part < 0 || !HAND_BONES[part]) continue
    const jx = HAND_BONES[part]!.joint.x
    const jy = HAND_BONES[part]!.joint.y + pad
    const x = (i % w) + 0.5 - jx
    const y = Math.floor(i / w) + 0.5 - jy
    const share = takes[i]! / 255
    for (const turn of turns) {
      const a = turn * share
      const c = Math.cos(a)
      const sn = Math.sin(a)
      const tx = Math.floor(jx + x * c - y * sn)
      const ty = Math.floor(jy + x * sn + y * c)
      if (tx >= 0 && ty >= 0 && tx < w && ty < h) swept[ty * w + tx] |= 1 << part
    }
  }
  const reach = new Uint8Array(n)
  let bx0 = w
  let by0 = h
  let bx1 = 0
  let by1 = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let bits = 0
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const xx = x + ox
          const yy = y + oy
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) bits |= swept[yy * w + xx]!
        }
      reach[y * w + x] = bits
      if (bits || owner[y * w + x]) {
        if (x < bx0) bx0 = x
        if (y < by0) by0 = y
        if (x + 1 > bx1) bx1 = x + 1
        if (y + 1 > by1) by1 = y + 1
      }
    }

  // How near each part's pixel is to the palm, for the fold it leaves as it turns, and how far in
  // from the hand's edge, where what it lay over shows.
  const palm = new Uint8Array(n)
  for (let i = 0; i < n; i++) palm[i] = owner[i] === 1 ? 1 : 0
  const toPalm = distanceTo(palm, w, h)
  const fold = new Float32Array(n)
  for (let i = 0; i < n; i++) if (owner[i]! >= 2) fold[i] = Math.max(0, 1 - toPalm[i]! / FOLD, smoothstep(1, 4, edge[i]!))

  // What is on each pixel no part can turn onto never changes: the palm, or a part's fold. The
  // rest are found each frame.
  const found = new Int16Array(n).fill(-1)
  const reached: number[] = []
  for (let i = 0; i < n; i++) {
    if (reach[i]) reached.push(i)
    else if (owner[i] === 1) found[i] = PALM
    else if (owner[i]! >= 2 && fold[i]! > 0) found[i] = FOLDED
  }
  const spans = new Int32Array(h * 2)
  for (let y = 0; y < h; y++) {
    let x0 = w
    let x1 = 0
    for (let x = 0; x < w; x++)
      if (owner[y * w + x] || reach[y * w + x]) {
        x0 = Math.min(x0, x)
        x1 = x + 1
      }
    spans[y * 2] = x0
    spans[y * 2 + 1] = x1
  }
  const lit = new Float32Array(n * LIT)
  for (let i = 0; i < n; i++) {
    const part = owner[i]! - 2
    lit[i * LIT + L.edge] = Math.max(-8, Math.min(8, edge[i]!))
    lit[i * LIT + L.own] = part >= 0 ? Math.max(-8, Math.min(8, Math.min(parts[part]![i]!, edge[i]!))) : -8
  }

  // The air: its dots as the reference's dither gives them back, how many of them are lit round each
  // pixel, and the lit ones past the ball, for the spray.
  const air = new Float32Array(n)
  const spray: number[] = []
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (isArt[i] || data[i * 4 + 1]! / 255 <= needAt(x, y)) continue
      air[i] = 1
      const dx = x + 0.5 - ball.x
      const dy = y + 0.5 - ball.y - pad
      const d = Math.hypot(dx, dy)
      if (d < ball.r * 0.9) continue
      const s = spray.length / SPRAY_FLOATS
      // Fewer of them the further out, as the reference has.
      const lasts = 1 - Math.log(Math.max(1e-6, hash3(s, 2, 87))) / 1.1
      spray.push(dx / d, dy / d, d / ball.r, hash3(x, y, 83), SPRAY.speed[0] + (SPRAY.speed[1] - SPRAY.speed[0]) * hash3(s, 1, 87), lasts)
    }
  const glow = blurred(air, w, h, 2.2)
  const glowSpans = new Int32Array(h * 2)
  for (let y = 0; y < h; y++) {
    let x0 = w
    let x1 = 0
    for (let x = 0; x < w; x++)
      if (glow[y * w + x]! > GLOW_LEAST) {
        x0 = Math.min(x0, x)
        x1 = x + 1
      }
    glowSpans[y * 2] = x0
    glowSpans[y * 2 + 1] = x1
  }

  return {
    width: w,
    height: h,
    tone,
    shadow,
    owner,
    take: takes,
    reach,
    box: [bx0, by0, bx1, by1],
    spans,
    fold,
    lit,
    found,
    reached: Int32Array.from(reached),
    reachedStart: rowsOf(reached, w, h),
    airWidth: w,
    airHeight: h,
    glow,
    glowSpans,
    spray: Float32Array.from(spray),
  }
}

// How the light looks. Lengths are in the globe's radii unless they say otherwise.

/**
 * The hand's skin: the least of the reference's tone that counts as any, short of which its very
 * edge and a finger over the globe show nothing; how far in from its edge, in CSS px, a tone of none
 * is still clear, so at the very edge, where the reference has no dots, the light round it shows;
 * and its shadows (HandLight.shadow): the place on the cool ramp where the reference has no dots,
 * night with dusk in it, where the hand round it, `round` pixels about, is lit between `lit`'s two
 * tones, and none where it is darker.
 */
const SKIN = { least: 1 / 256, edgeIn: 2, shadow: 0.16, round: 6, lit: [0.08, 0.3] } as const

/** The glow round the globe: how bright at its edge, how fast it falls off, how far it reaches, how uneven round it, its slow breath; and how much of it is left where the globe's limb is dark. */
const HALO = { peak: 0.74, fall: 0.11, reach: 0.75, uneven: 0.4, beat: 4.1, breath: 0.12, dark: 0.45 } as const

/** The rays: how bright, how far they reach, and their pulse going out (in globe radii and per second). */
const RAYS = { light: 0.82, reach: 3, pulse: 0.3, wave: 0.42, speed: 0.22 } as const

/** How many floats each of the spray's dots has. */
const SPRAY_FLOATS = 6

/** The spray: how fast it streams out (globe radii a second), how far before it starts over, and where it's white, cyan, royal. */
const SPRAY = { speed: [0.05, 0.16], span: 2.4, near: 1.35, mid: 1.9 } as const

/**
 * The embers: how many at once round a globe `size` CSS px across (more round a bigger one, fewer
 * round a small one); how long each lives (seconds); how fast it rises and drifts out (globe radii a
 * second); how far it sways (CSS px); where round the globe they leave from (radians, clockwise
 * from straight right: up and to the right, where the globe is lit) and how far either side; and
 * how many cells long its trail is.
 */
const EMBERS = { count: 38, size: 400, life: [1.6, 3.8], rise: [0.16, 0.38], drift: 0.12, sway: 6, from: -0.8, spread: 1.25, trail: 3 } as const
/** An ember's inks as it burns down, and the shares of its life it is each. */
const BURN: readonly Exact[] = ['white', 'yellow', 'gold', 'red']
const BURN_AT = [0.18, 0.42, 0.62, 0.86] as const

/** Where the parts are, front to back: the index, middle and ring fingers, then the thumb. */
const FRONT = [1, 2, 3, 0] as const

/**
 * The marks as cells: SPARSE_FLOATS numbers each, where on the canvas (CSS px, the cell the point is
 * in) and which ink (an index into dither-field/dither.ts INKS), `count` of them. Laid on the
 * lattice when printed (handCellsOn), so they need not be worked out again when the canvas moves.
 */
export type HandCells = { data: Float32Array; count: number }
const SPARSE_FLOATS = 3

/**
 * What the hand is drawn in, in the order it goes on the screen: the air round the globe, a picture
 * of smooth light at AIR_SCALE CSS px a sample, under the globe, reaching a little way in under its
 * edge so the light between samples stays bright right up to it; the hand, a picture of light over
 * the globe, clear on its face but for the fingers in front of it, and carrying the air on over the
 * globe's haze where the scene gives the globe's picture; and the marks, single cells over
 * everything, as a list of cells (`cells`).
 */
export type HandLayers = { air: LightImage; hand: LightImage; cells: HandCells }

/** How far apart the air's samples are, in CSS px: its light is smooth, so it needs few. */
const AIR_SCALE = 6

/** The most marks a frame draws. */
const MOST_MARKS = 16384

/**
 * What the hand is drawn in on a canvas `width` × `height` CSS px: the air at AIR_SCALE CSS px a
 * sample, the hand a sample a cell, at the print's `grain` (a cell's side, CSS px), and room for
 * the marks' cells.
 */
export function handLightLayers(width: number, height: number, grain = 1.5): HandLayers {
  const image = (scale: number): LightImage => {
    const w = Math.ceil(width / scale)
    const h = Math.ceil(height / scale)
    return { width: w, height: h, data: new Float32Array(w * h * 4), x: 0, y: 0, scale }
  }
  return {
    air: image(AIR_SCALE),
    hand: image(grain),
    cells: { data: new Float32Array(MOST_MARKS * SPARSE_FLOATS), count: 0 },
  }
}

/**
 * The marks' cells (HandLayers.cells) on the lattice, for a canvas whose top-left corner is at
 * (`originX`, `originY`) on the viewport (CSS px) with cells `grain` CSS px: into `out`, three
 * whole numbers a cell, its column and row on the field's lattice (dither-field/printLayer
 * printCellAt's) and its ink. How many.
 */
export function handCellsOn(layers: Pick<HandLayers, 'cells'>, originX: number, originY: number, grain: number, out: Int32Array): number {
  const { data, count } = layers.cells
  const { cos, sin } = LATTICE
  const most = Math.min(count, Math.floor(out.length / 3))
  for (let k = 0; k < most; k++) {
    const x = data[k * SPARSE_FLOATS]! + originX
    const y = data[k * SPARSE_FLOATS + 1]! + originY
    out[k * 3] = Math.floor((x * cos + y * sin) / grain)
    out[k * 3 + 1] = Math.floor((y * cos - x * sin) / grain)
    out[k * 3 + 2] = data[k * SPARSE_FLOATS + 2]!
  }
  return most
}

/** Kept between frames for each picture of light: the rows last painted. */
type Scratch = { from: number; to: number }
const scratchFor = new WeakMap<Float32Array, Scratch>()

function scratchOf(image: LightImage): Scratch {
  let scratch = scratchFor.get(image.data)
  if (!scratch) {
    scratch = { from: 0, to: image.height }
    scratchFor.set(image.data, scratch)
  }
  return scratch
}

/**
 * The rows of one of the hand's pictures of light (see HandLayers) the last frame painted anything
 * in, the first and the one past the last, into `into`; the rest of the picture is clear, so the
 * print need only read these.
 */
export function litRows(layers: HandLayers, which: 'air' | 'hand', into: Int32Array = new Int32Array(2)): Int32Array {
  const scratch = scratchFor.get(layers[which].data)
  into[0] = scratch?.from ?? 0
  into[1] = scratch ? Math.max(scratch.from, scratch.to) : 0
  return into
}

/** Clear the rows of a picture of light painted last time, and note the ones about to be. */
function clearRows(image: LightImage, scratch: Scratch, from: number, to: number) {
  const W = image.width
  if (scratch.to > scratch.from) image.data.fill(0, scratch.from * W * 4, scratch.to * W * 4)
  scratch.from = Math.max(0, Math.min(image.height, from))
  scratch.to = Math.max(scratch.from, Math.min(image.height, to))
}

/** The glow's unevenness round the globe, this frame, and its light out from the globe's edge, a step a CSS px. */
const SIDES = 256
const uneven = new Float32Array(SIDES)
const limb = new Float32Array(SIDES)
const PROFILE = 4096
const halo = new Float32Array(PROFILE)
const wave = new Float32Array(PROFILE)

/** Roughly which way round the globe, 0 to 4, without a trigonometric call: what the glow's unevenness is read by. */
function aroundOf(dx: number, dy: number) {
  const s = Math.abs(dx) + Math.abs(dy) || 1
  const t = dy / s
  return dx >= 0 ? (dy >= 0 ? t : 4 + t) : 2 - t
}

const JX = Float64Array.from(HAND_BONES, ({ joint }) => joint.x)
const JY = Float64Array.from(HAND_BONES, ({ joint }) => joint.y + HAND_ART.pad)
/** The lattice's turn, the field's own. */
const LATTICE = latticeOf(1)
/** This frame's turns, and the specks round the globe: kept, so a frame makes nothing new. */
const TURNS = new Float64Array(HAND_BONES.length)
const SPECKS = new Float64Array(RING_SPECKS * SPECK_FLOATS)

/** Where the marks go: their list of cells, a cell's side, the hand's picture they keep off, and the globe. */
type Pen = {
  cells: HandCells
  grain: number
  handOf: LightImage
  cx: number
  cy: number
  r: number
}
const PEN: Pen = {
  cells: { data: new Float32Array(0), count: 0 },
  grain: 1.5,
  handOf: { width: 0, height: 0, data: new Float32Array(0), x: 0, y: 0, scale: 1 },
  cx: 0,
  cy: 0,
  r: 0,
}

/**
 * The hand and everything round it at `seconds`, as `now` has it, into its pictures of light (see
 * HandLayers). Before the hand comes up or the light, nothing at all.
 */
export function paintHandLight(layers: HandLayers, light: HandLight | null, scene: HandLightScene, now: HandPose, seconds = 0) {
  const { air, hand, cells } = layers
  const airScratch = scratchOf(air)
  const handScratch = scratchOf(hand)
  cells.count = 0
  if (now.meet <= 0 && now.light <= 0) {
    clearRows(air, airScratch, 0, 0)
    clearRows(hand, handScratch, 0, 0)
    return
  }
  const { cx, cy, r } = now.disc
  const level = now.light
  const live = now.live
  const globe = scene.globe ?? null

  // The air: the glow round the globe and the rays, out to where they reach.
  const airOut = level > 0 ? r * Math.max(1 + HALO.reach, light ? RAYS.reach : 0) : 0
  clearRows(air, airScratch, Math.floor((cy - airOut - air.y) / air.scale), Math.ceil((cy + airOut - air.y) / air.scale))
  if (level > 0) paintAir(air, airScratch, light, scene, now, seconds, airOut, globe)

  // The hand, where it can be, and the air carried on over the globe's haze.
  const { layout } = scene
  const dot = layout.dot
  const oy = (layout.y - HAND_ART.pad) * dot + now.lift
  const box = light?.box ?? NO_BOX
  let from = Math.floor((oy + box[1] * dot - hand.y) / hand.scale)
  let to = light ? Math.ceil((oy + box[3] * dot - hand.y) / hand.scale) : 0
  const ringOut = ringOf(r)
  if (globe && level > 0) {
    from = Math.min(from, Math.floor((cy - r - ringOut - hand.y) / hand.scale))
    to = Math.max(to, Math.ceil((cy + r + ringOut - hand.y) / hand.scale))
  }
  clearRows(hand, handScratch, from, to)
  if (light) paintSkin(hand, handScratch, light, scene, now, seconds)
  if (globe && level > 0) paintRing(hand, handScratch, air, globe, now.disc, ringOut)

  // Single cells over it all: the spray, the embers, the specks.
  const pen = PEN
  pen.cells = cells
  pen.grain = scene.grain
  pen.handOf = hand
  pen.cx = cx
  pen.cy = cy
  pen.r = r

  if (light && level > 0) {
    // The spray: the reference's own dots in the air, a cell each, as many as the light is up for;
    // alive, more and more of them stream out along their ways and start again at the globe's edge.
    const spray = light.spray
    const total = spray.length / SPRAY_FLOATS
    const span = SPRAY.span
    const near = SPRAY.near
    const mid = SPRAY.mid
    for (let s = 0; s < total; s++) {
      const o = s * SPRAY_FLOATS
      const draw = spray[o + 3]!
      if (draw >= level) continue
      let out = spray[o + 2]!
      if (draw < live) {
        out = 1 + ((out - 1 + spray[o + 4]! * seconds) % span)
        if (out > spray[o + 5]!) continue
      }
      const ink: Exact = out < near ? (draw < 0.35 ? 'white' : 'cyan') : out < mid ? 'cyan' : 'royal'
      markCell(pen, cx + spray[o]! * out * r, cy + spray[o + 1]! * out * r, ink, false)
    }
  }

  if (live > 0) {
    // The embers: leaving the globe's lit upper edge, rising and drifting out and swaying, going out
    // down the warm ramp, each with a short trail a step further down it behind.
    const count = Math.round(EMBERS.count * live * Math.min(1.6, Math.max(0.35, (2 * r) / EMBERS.size)))
    for (let e = 0; e < count; e++) {
      const life = EMBERS.life[0] + (EMBERS.life[1] - EMBERS.life[0]) * hash3(e, 1, 91)
      const t = seconds / life + hash3(e, 2, 91)
      const round = Math.floor(t)
      const age = t - round
      const a = EMBERS.from + EMBERS.spread * (hash3(e, round, 92) + hash3(e, round, 98) - 1)
      const outX = Math.cos(a)
      const outY = Math.sin(a)
      const speed = (EMBERS.rise[0] + (EMBERS.rise[1] - EMBERS.rise[0]) * hash3(e, round, 94)) * r
      const gone = speed * life * age
      const sway = EMBERS.sway * Math.sin(2 * Math.PI * (age * (1.2 + hash3(e, round, 95)) + hash3(e, round, 96)))
      const x = cx + outX * r * (1.03 + 0.06 * hash3(e, round, 93)) + outX * gone * EMBERS.drift * 3 + sway
      const y = cy + outY * r * (1.03 + 0.06 * hash3(e, round, 93)) + outY * gone * EMBERS.drift * 3 - gone
      let step = 0
      while (step < BURN.length && age >= BURN_AT[step]!) step++
      // Past its last ink, a red flicker, then gone.
      if (step >= BURN.length) {
        if (hash3(e, Math.floor(seconds * 12), 97) < (1 - age) * 3) markCell(pen, x, y, 'red', false)
        continue
      }
      if (!markCell(pen, x, y, BURN[step]!, false)) continue
      // The trail, back along the way it came, a cell at a time.
      const vx = outX * EMBERS.drift * 3
      const vy = outY * EMBERS.drift * 3 - 1
      const vl = Math.hypot(vx, vy) || 1
      const length = Math.min(EMBERS.trail, BURN.length - 1 - step, Math.floor(age * 10))
      for (let k = 1; k <= length; k++) markCell(pen, x - (vx / vl) * k * pen.grain, y - (vy / vl) * k * pen.grain, BURN[step + k]!, false)
    }
  }

  if (level > 0) {
    // The specks orbiting the globe, a cell each: white in front, cyan at its sides, royal behind.
    const count = ringsInto(SPECKS, now.disc, seconds, (now.turn * Math.PI) / 90, level)
    for (let k = 0; k < count; k++) {
      const depth = SPECKS[k * SPECK_FLOATS + 2]!
      markCell(pen, SPECKS[k * SPECK_FLOATS]!, SPECKS[k * SPECK_FLOATS + 1]!, depth > 0.35 ? 'white' : depth > -0.35 ? 'cyan' : 'royal', depth > 0)
    }
  }
}

/** The box round no hand at all. */
const NO_BOX = [0, 0, 0, 0] as const

/** How far past the globe's edge the hand's picture carries the air over the globe's haze, in CSS px. */
const ringOf = (r: number) => 4 + Math.max(12, 0.12 * r)

/**
 * The glow's light round the globe, from how bright the globe's own limb is all round it: a share of
 * the brightest, into `limb`, a side at a time. All of it where there's no picture of the globe.
 */
function limbOf(globe: LightImage | null, cx: number, cy: number, r: number) {
  if (!globe || !(globe.width > 0)) {
    limb.fill(1)
    return
  }
  const { width: GW, height: GH, data, scale, x: gx, y: gy } = globe
  const at = r - Math.max(1.5 * scale, 0.04 * r)
  let most = 1e-6
  for (let k = 0; k < SIDES; k++) {
    const a = (k / SIDES) * 2 * Math.PI
    let sum = 0
    let n = 0
    // A few points just in from the limb, either side of this way round.
    for (let s = -1; s <= 1; s++) {
      const b = a + (s * Math.PI) / SIDES
      const i = Math.floor((cx + Math.cos(b) * at - gx) / scale)
      const j = Math.floor((cy + Math.sin(b) * at - gy) / scale)
      if (i < 0 || j < 0 || i >= GW || j >= GH) continue
      const o = (j * GW + i) * 4
      sum += (data[o]! + data[o + 1]! + data[o + 2]!) / 3
      n++
    }
    limb[k] = n ? sum / n : 0
    if (limb[k]! > most) most = limb[k]!
  }
  // Smoothed round, so the glow follows the limb's light and not its every cloud.
  for (let pass = 0; pass < 3; pass++) {
    let previous = limb[SIDES - 1]!
    const first = limb[0]!
    for (let k = 0; k < SIDES; k++) {
      const here = limb[k]!
      const next = k + 1 < SIDES ? limb[k + 1]! : first
      limb[k] = 0.25 * previous + 0.5 * here + 0.25 * next
      previous = here
    }
  }
  for (let k = 0; k < SIDES; k++) limb[k] = HALO.dark + (1 - HALO.dark) * Math.min(1, limb[k]! / (most * 0.8))
}

/**
 * The air round the globe, into `air`: the glow thick at its edge and thinning into the dark,
 * uneven round it, strongest where the globe's limb is brightest, and breathing; and the
 * reference's rays fanning out of it, their light pulsing outward while it's alive. All of it in the
 * cool ramp, as bright as the light is up. It goes under the globe, and starts a couple of samples
 * in under its edge.
 */
function paintAir(air: LightImage, scratch: Scratch, light: HandLight | null, scene: HandLightScene, now: HandPose, seconds: number, airOut: number, globe: LightImage | null) {
  const { width: W, data, scale } = air
  const { cx, cy, r } = now.disc
  const level = now.live > 0 || now.light > 0 ? now.light : 0
  const live = now.live
  const breath = 1 + HALO.breath * live * Math.sin((2 * Math.PI * seconds) / HALO.beat)
  limbOf(globe, cx, cy, r)
  for (let k = 0; k < SIDES; k++) {
    const a = (k / SIDES) * 2 * Math.PI
    uneven[k] = limb[k]! * breath * (1 - HALO.uneven + 2 * HALO.uneven * fbm(1.6 + 1.3 * Math.cos(a) + seconds * 0.05, 1.6 + 1.3 * Math.sin(a), 61))
  }
  // Out from the globe's edge, a step a CSS px: the glow, and the rays' pulse.
  const steps = Math.min(PROFILE, Math.ceil(airOut - r) + 2)
  const pulse = RAYS.pulse * live
  const flow = seconds * RAYS.speed
  for (let k = 0; k < steps; k++) {
    const out = k / r
    halo[k] = out < HALO.reach ? HALO.peak * Math.exp(-out / HALO.fall) * (1 - smooth01(out / HALO.reach)) : 0
    wave[k] = RAYS.light * (1 - pulse + pulse * (0.5 + 0.5 * Math.sin(2 * Math.PI * (out / RAYS.wave - flow)))) * (1 - smooth01(out / (RAYS.reach - 1)))
  }
  const glow = light?.glow ?? null
  const aw = light?.airWidth ?? 0
  const ah = light?.airHeight ?? 0
  const { ball, pad } = HAND_ART
  const ballY = ball.y + pad
  const airScale = scene.layout.palm.r / (r * scene.layout.dot)
  // From a couple of samples in under the globe's edge, so the light between samples is the edge's own there.
  const under = Math.max(0, r - 2 * scale) ** 2
  const r2 = r * r
  const haloOut = r * (1 + HALO.reach)
  const glowSpans = light?.glowSpans ?? null
  for (let j = scratch.from; j < scratch.to; j++) {
    const Y = air.y + (j + 0.5) * scale
    const dy = Y - cy
    if (Math.abs(dy) >= airOut) continue
    const gy = ballY + dy * airScale - 0.5
    const y0 = gy | 0
    const ty = gy - y0
    const glowRow = glow !== null && gy >= 0 && gy < ah - 1
    // Only out as far as the glow reaches, and along the stretch of the row the rays light.
    let from = Infinity
    let to = -Infinity
    if (Math.abs(dy) < haloOut) {
      const half = Math.sqrt(haloOut * haloOut - dy * dy)
      from = cx - half
      to = cx + half
    }
    if (glowRow && glowSpans) {
      const g0 = Math.min(glowSpans[y0 * 2]!, glowSpans[y0 * 2 + 2]!)
      const g1 = Math.max(glowSpans[y0 * 2 + 1]!, glowSpans[y0 * 2 + 3]!)
      if (g0 < g1) {
        from = Math.min(from, cx + (g0 - 1 - ball.x + 0.5) / airScale)
        to = Math.max(to, cx + (g1 + 1 - ball.x + 0.5) / airScale)
      }
    }
    if (from >= to) continue
    const c0 = Math.max(0, Math.floor((from - air.x) / scale))
    const c1 = Math.min(W, Math.ceil((to - air.x) / scale))
    for (let i = c0; i < c1; i++) {
      const X = air.x + (i + 0.5) * scale
      const dx = X - cx
      const d2 = dx * dx + dy * dy
      if (d2 < under) continue
      const step = d2 > r2 ? Math.sqrt(d2) - r : 0
      if (step >= airOut - r) continue
      const k = step | 0
      let amount = halo[k]!
      if (amount > 0) amount *= uneven[((aroundOf(dx, dy) / 4) * SIDES) & (SIDES - 1)]!
      if (glowRow) {
        const gx = ball.x + dx * airScale - 0.5
        if (gx >= 0 && gx < aw - 1) {
          const x0 = gx | 0
          const tx = gx - x0
          const g0 = y0 * aw + x0
          const g = (glow![g0]! * (1 - tx) + glow![g0 + 1]! * tx) * (1 - ty) + (glow![g0 + aw]! * (1 - tx) + glow![g0 + aw + 1]! * tx) * ty
          if (g > GLOW_LEAST) amount = 1 - (1 - amount) * (1 - g * wave[k]!)
        }
      }
      amount *= level
      if (amount <= 0.01) continue
      const at = place(amount)
      const o = (j * W + i) * 4
      data[o] = COOL[at]!
      data[o + 1] = COOL[at + 1]!
      data[o + 2] = COOL[at + 2]!
      data[o + 3] = 1
    }
  }
}

/**
 * The air carried on over the globe's haze, into the hand's picture where the hand isn't: the
 * globe's own light there and the air's together, the stronger of each (red meeting blue through
 * white, as the print has it), so the globe's edge glows on into its air with no dark between. Only
 * where the globe's picture has anything to show; past it, the air under the globe shows itself.
 */
function paintRing(hand: LightImage, scratch: Scratch, air: LightImage, globe: LightImage, disc: Disc, ringOut: number) {
  const { width: W, data, scale } = hand
  const { cx, cy, r } = disc
  const { width: GW, height: GH, data: gd, scale: gs, x: gx, y: gy } = globe
  const { width: AW, height: AH, data: ad, scale: as, x: axo, y: ayo } = air
  if (!(GW > 0 && GH > 0)) return
  const out = r + ringOut
  const r2 = r * r
  const out2 = out * out
  const j0 = Math.max(scratch.from, Math.floor((cy - out - hand.y) / scale))
  const j1 = Math.min(scratch.to, Math.ceil((cy + out - hand.y) / scale))
  for (let j = j0; j < j1; j++) {
    const Y = hand.y + (j + 0.5) * scale
    const dy = Y - cy
    if (dy * dy >= out2) continue
    const half = Math.sqrt(out2 - dy * dy)
    const inner = dy * dy < r2 ? Math.sqrt(r2 - dy * dy) : 0
    const i0 = Math.max(0, Math.floor((cx - half - hand.x) / scale))
    const i1 = Math.min(W, Math.ceil((cx + half - hand.x) / scale))
    const gj = Math.floor((Y - gy) / gs)
    if (gj < 0 || gj >= GH) continue
    // The air's row: its light read between its samples.
    const fy = Math.min(AH - 1.001, Math.max(0, (Y - ayo) / as - 0.5))
    const ay0 = fy | 0
    const aty = fy - ay0
    // Either side of the globe's face, not across it.
    const skip0 = inner > 0 ? Math.max(i0, Math.ceil((cx - inner - hand.x) / scale - 0.5)) : i1
    const skip1 = inner > 0 ? Math.min(i1, Math.floor((cx + inner - hand.x) / scale - 0.5) + 1) : i1
    for (let i = i0; i < i1; i++) {
      if (i === skip0 && skip1 > skip0) i = skip1
      if (i >= i1) break
      const X = hand.x + (i + 0.5) * scale
      const dx = X - cx
      if (dx < inner && dx > -inner) continue
      const o = (j * W + i) * 4
      if (data[o + 3]! > 0) continue
      const gi = Math.floor((X - gx) / gs)
      if (gi < 0 || gi >= GW) continue
      const go = (gj * GW + gi) * 4
      if (!(gd[go + 3]! > 0)) continue
      let red = gd[go]!
      let green = gd[go + 1]!
      let blue = gd[go + 2]!
      const fx = Math.min(AW - 1.001, Math.max(0, (X - axo) / as - 0.5))
      const ax0 = fx | 0
      const atx = fx - ax0
      const a00 = (ay0 * AW + ax0) * 4
      const a10 = a00 + 4
      const a01 = a00 + AW * 4
      const a11 = a01 + 4
      const w00 = (1 - atx) * (1 - aty)
      const w10 = atx * (1 - aty)
      const w01 = (1 - atx) * aty
      const w11 = atx * aty
      const ar = ad[a00]! * w00 + ad[a10]! * w10 + ad[a01]! * w01 + ad[a11]! * w11
      const ag = ad[a00 + 1]! * w00 + ad[a10 + 1]! * w10 + ad[a01 + 1]! * w01 + ad[a11 + 1]! * w11
      const ab = ad[a00 + 2]! * w00 + ad[a10 + 2]! * w10 + ad[a01 + 2]! * w01 + ad[a11 + 2]! * w11
      if (ar > red) red = ar
      if (ab > blue) blue = ab
      green = Math.max(green, ag, Math.min(red, blueShare(blue, BLUE_STEPS)))
      data[o] = red
      data[o + 1] = green
      data[o + 2] = blue
      data[o + 3] = 1
    }
  }
}

/** Each part's turn for every share of it a pixel can take, as cosines and sines: 256 shares a part. */
const cosTake = new Float64Array(HAND_BONES.length * 256)
const sinTake = new Float64Array(HAND_BONES.length * 256)
/** Where each of the hand's tones is on the cool ramp this frame, as far up it as the light is: its light's place in COOL. */
const shownAt = new Int32Array(TONES + 1)

/**
 * The hand into `hand`: each sample finds the point of the picture that has turned onto it, the
 * frontmost part's or the palm's, and takes the reference's tone there, between its 2 × 2s, to its
 * place on the cool ramp (PLACE_OF), as far up it as the light is; every cell of it inked. Clear on
 * the globe's face, but for the fingers in front of it.
 */
function paintSkin(hand: LightImage, scratch: Scratch, light: HandLight, scene: HandLightScene, now: HandPose, seconds: number) {
  const dot = scene.layout.dot
  const ox = scene.layout.x * dot
  const oy = (scene.layout.y - HAND_ART.pad) * dot + now.lift
  const turns = handTurnsInto(TURNS, now, seconds)
  for (let b = 0; b < HAND_BONES.length; b++)
    for (let t = 0; t < 256; t++) {
      cosTake[b * 256 + t] = Math.cos((turns[b]! * t) / 255)
      sinTake[b * 256 + t] = Math.sin((turns[b]! * t) / 255)
    }
  // The picture's rows that can reach the screen, with room for a part turned onto them.
  const room = (MOST_TURN / 57) * 120
  const rowFrom = Math.max(0, Math.floor((hand.y - oy) / dot - room))
  const rowTo = Math.min(light.height, Math.ceil((hand.y + hand.height * hand.scale - oy) / dot + room))
  findSources(light, rowFrom, rowTo)
  for (let s = 0; s <= TONES; s++) shownAt[s] = place(PLACE_OF[s]! * now.light)

  const k = SKIN_ROW
  k.W = hand.width
  k.data = hand.data
  k.scale = hand.scale
  k.handX = hand.x
  k.handY = hand.y
  k.cx = now.disc.cx
  k.cy = now.disc.cy
  k.r2 = now.disc.r * now.disc.r
  k.dot = dot
  k.ox = ox
  k.oy = oy
  k.aw = light.width
  k.ah = light.height
  k.spans = light.spans
  k.lit = light.lit
  k.tone = light.tone
  k.shadow = light.shadow
  k.fold = light.fold
  k.found = light.found
  k.owner = light.owner
  k.reach = light.reach
  k.level = now.light
  k.edgeIn = SKIN.edgeIn
  for (let j = scratch.from; j < scratch.to; j++) skinRow(k, j)
}

/** What a row of the hand needs, set once a frame: kept, so a frame makes nothing new. */
const SKIN_ROW = {
  W: 0,
  scale: 0,
  handX: 0,
  handY: 0,
  cx: 0,
  cy: 0,
  r2: 0,
  dot: 0,
  ox: 0,
  oy: 0,
  aw: 0,
  ah: 0,
  level: 0,
  edgeIn: 0,
  data: new Float32Array(0) as Float32Array<ArrayBufferLike>,
  spans: new Int32Array(0) as Int32Array<ArrayBufferLike>,
  lit: new Float32Array(0) as Float32Array<ArrayBufferLike>,
  tone: new Float32Array(0) as Float32Array<ArrayBufferLike>,
  shadow: new Float32Array(0) as Float32Array<ArrayBufferLike>,
  fold: new Float32Array(0) as Float32Array<ArrayBufferLike>,
  found: new Int16Array(0) as Int16Array<ArrayBufferLike>,
  owner: new Uint8Array(0) as Uint8Array<ArrayBufferLike>,
  reach: new Uint8Array(0) as Uint8Array<ArrayBufferLike>,
}

/** Row `j` of the hand's picture, as paintSkin says. */
function skinRow(k: typeof SKIN_ROW, j: number) {
  const { W, data, scale, handX, handY, cx, cy, r2, dot, ox, oy, aw, ah, spans, lit, tone, shadow, fold, found, owner, reach, level, edgeIn } = k
  const Y = handY + (j + 0.5) * scale
  const dy = Y - cy
  const py = (Y - oy) / dot
  const pyi = py | 0
  if (py < 0 || pyi >= ah || spans[pyi * 2]! >= spans[pyi * 2 + 1]!) return
  // Only along the stretch of the row the hand can be on.
  const c0 = Math.max(0, Math.floor((ox + spans[pyi * 2]! * dot - handX) / scale))
  const c1 = Math.min(W, Math.ceil((ox + spans[pyi * 2 + 1]! * dot - handX) / scale))
  // The globe's face across this row.
  const across = r2 - dy * dy
  const half = across > 0 ? Math.sqrt(across) : -1
  const step = scale / dot
  let px = (handX + (c0 + 0.5) * scale - ox) / dot - step
  for (let i = c0; i < c1; i++) {
    px += step
    if (px < 0 || px >= aw) continue
    const dx = handX + (i + 0.5) * scale - cx
    const here = pyi * aw + (px | 0)
    // On the globe's face only a finger in front of it shows.
    const onFace = dx < half && dx > -half
    if (onFace && !(reach[here]! & FRONT_PARTS) && !(owner[here]! >= 3)) continue
    // The point of the picture turned onto it: turned back as its pixel's part has turned, or
    // the palm's own, or the fold a part has left, a little darker.
    const code = found[here]!
    if (code < 0) continue
    let qx = px
    let qy = py
    let shade = 1
    if (code < PALM) {
      const b = code >> 8
      if (onFace && !(FRONT_PARTS & (1 << b))) continue
      const c = cosTake[code]!
      const s = sinTake[code]!
      const ux = px - JX[b]!
      const uy = py - JY[b]!
      qx = JX[b]! + ux * c + uy * s
      qy = JY[b]! - ux * s + uy * c
    } else if (onFace) continue
    else if (code === FOLDED) shade = 1 - FOLD_SHADE * fold[here]!
    // The edge there, between the picture's pixels.
    let fx = qx - 0.5
    let fy = qy - 0.5
    if (fx < 0) fx = 0
    else if (fx > aw - 1.001) fx = aw - 1.001
    if (fy < 0) fy = 0
    else if (fy > ah - 1.001) fy = ah - 1.001
    const x0 = fx | 0
    const y0 = fy | 0
    const tx = fx - x0
    const ty = fy - y0
    const w00 = (1 - tx) * (1 - ty)
    const w10 = tx * (1 - ty)
    const w01 = (1 - tx) * ty
    const w11 = tx * ty
    const p00 = y0 * aw + x0
    const p10 = p00 + 1
    const p01 = p00 + aw
    const p11 = p01 + 1
    // Over the globe, a finger's own edge is its edge.
    const e = onFace ? L.own : L.edge
    const edgePx = (lit[p00 * LIT + e]! * w00 + lit[p10 * LIT + e]! * w10 + lit[p01 * LIT + e]! * w01 + lit[p11 * LIT + e]! * w11) * dot
    if (edgePx <= 0) continue
    // The tone there, between its 2 × 2s, each held at the corner its four pixels share.
    let gx = qx - 1
    let gy = qy - 1
    if (gx < 0) gx = 0
    else if (gx > aw - 1.001) gx = aw - 1.001
    if (gy < 0) gy = 0
    else if (gy > ah - 1.001) gy = ah - 1.001
    const g0 = (gy | 0) * aw + (gx | 0)
    const ux = gx - (gx | 0)
    const uy = gy - (gy | 0)
    const v00 = (1 - ux) * (1 - uy)
    const v10 = ux * (1 - uy)
    const v01 = (1 - ux) * uy
    const v11 = ux * uy
    let shown = (tone[g0]! * v00 + tone[g0 + 1]! * v10 + tone[g0 + aw]! * v01 + tone[g0 + aw + 1]! * v11) * shade
    // Where it has no dots, over the globe, where a finger in front of it is only its dots, and at
    // its very edge, nothing.
    if (!(shown * level > SKIN.least) && (onFace || edgePx < edgeIn)) continue
    if (shown > 1) shown = 1
    // Its place on the cool ramp, as bright as the reference is there, and its shadows night, but
    // over the globe; as far up it as the light is.
    const which = (shown * TONES + 0.5) | 0
    let at = shownAt[which]!
    const along = PLACE_OF[which]!
    if (!onFace && along < SKIN.shadow) {
      const least = shadow[g0]! * v00 + shadow[g0 + 1]! * v10 + shadow[g0 + aw]! * v01 + shadow[g0 + aw + 1]! * v11
      if (along < least) at = place(least * level)
    }
    const o = (j * W + i) * 4
    data[o] = COOL[at]!
    data[o + 1] = COOL[at + 1]!
    data[o + 2] = COOL[at + 2]!
    data[o + 3] = 1
  }
}

/** What `found` holds where the palm is, and where a part has turned off its place and left its fold. */
const PALM = 1024
const FOLDED = 1025

/**
 * What has turned onto each pixel the hand can be on in the rows from `rowFrom` to `rowTo`, into
 * `light.found`: the frontmost part whose
 * pixel turns onto its middle, found by turning back by the whole turn and then, near the seam
 * where a part takes less of it, by as much as it takes there; else the palm, or the fold of skin a
 * part has turned off. Each sample then turns back by its pixel's turn alone.
 */
function findSources(light: HandLight, rowFrom: number, rowTo: number) {
  const { width: aw, height: ah, owner, take: takes, reach, reached, reachedStart, fold, found } = light
  for (let p = reachedStart[rowFrom]!, end = reachedStart[rowTo]!; p < end; p++) {
    const here = reached[p]!
    const x = here % aw
    const px = x + 0.5
    const py = (here - x) / aw + 0.5
    const parts = reach[here]!
    let code = -1
    for (let f = 0; f < 4; f++) {
      const b = FRONT[f]!
      if (!(parts & (1 << b))) continue
      const ux = px - JX[b]!
      const uy = py - JY[b]!
      let t = 255
      let k = -1
      for (let n = 0; n < 4; n++) {
        const c = cosTake[b * 256 + t]!
        const s = sinTake[b * 256 + t]!
        const sx = JX[b]! + ux * c + uy * s
        const sy = JY[b]! - ux * s + uy * c
        if (sx < 0 || sy < 0 || sx >= aw || sy >= ah) {
          k = -1
          break
        }
        k = (sy | 0) * aw + (sx | 0)
        if (owner[k] !== 2 + b || takes[k] === t) break
        t = takes[k]!
      }
      if (k < 0 || owner[k] !== 2 + b) continue
      code = b * 256 + t
      break
    }
    if (code < 0) {
      if (owner[here] === 1) code = PALM
      else if (owner[here]! >= 2 && fold[here]! > 0) code = FOLDED
    }
    found[here] = code
  }
}

/**
 * One cell lit in one ink, the cell of the lattice the point `x`, `y` (canvas CSS px) is in, into
 * the marks' cells, laid on the lattice when printed (handCellsOn). Never on the hand, and never on
 * the globe's face unless `onGlobe`. Whether it was drawn.
 */
function markCell(pen: Pen, x: number, y: number, name: Exact, onGlobe: boolean) {
  const { cells } = pen
  if (cells.count >= MOST_MARKS) return false
  const gx = x - pen.cx
  const gy = y - pen.cy
  if (!onGlobe && gx * gx + gy * gy < pen.r * pen.r) return false
  // Not on the hand, nor the haze along its edge.
  const hand = pen.handOf
  const hi = Math.floor((x - hand.x) / hand.scale)
  const hj = Math.floor((y - hand.y) / hand.scale)
  if (hi >= 0 && hj >= 0 && hi < hand.width && hj < hand.height && hand.data[(hj * hand.width + hi) * 4 + 3]! > 0) return false
  const o = cells.count++ * SPARSE_FLOATS
  cells.data[o] = x
  cells.data[o + 1] = y
  cells.data[o + 2] = INK[name]
  return true
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth01 = (t: number) => {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}
