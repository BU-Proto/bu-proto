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
// the hand and the light are the globe's colours and meet it without a seam.
//
// And it lives. The thumb, the index finger, the middle finger and the ring finger each turn at
// their joints (assets/hand/bones.png says which dots are which, and how much of its turn each
// takes): open as the hand comes up, closing round the globe as it lands; then the fingers stroke
// the globe, back and forth, one after another, while the thumb holds it, swaying slowly, and now
// and then all of them grip it. A part carries its own dots as it turns, each of the reference's
// dots in it drawn once, no dot doubled or lost, so a finger is the reference's finger wherever it
// is; only near the seam where it grows out of the palm does it bend, so it doesn't tear from it.
// The light streams out from the globe: its dots go out along their ways at the embers' pace, as
// many as the light there stands for, so the glow thins into the dots leaving it with no edge
// between; an atmosphere round the globe's edge meets its stepped cells, and embers leave the edge
// where the reference's light goes. The globe's own rim thins into that light: over its last few
// dots fewer and fewer of its dots are left, down to as many as the light just past its edge has,
// and they go out with the light's, so the globe's edge is the light coming off it, with no step.
// Held still (`live` 0, `open` 0), off the globe it's the reference exactly.
// No DOM here: PixelHero loads the pictures, measures and paints.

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
  /** The fingers, open as the hand comes up, close round the globe as it lands. */
  close: [0.42, 0.7],
  /** The hand and the light come alive. */
  live: [0.45, 0.75],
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

/**
 * The parts of the hand that move: where each bends and its tip, in dots, in the reference's frame
 * as `ball` is. Printed by scripts/hand/trace.py, which draws assets/hand/bones.png: in red which
 * part a dot is, 50 a part (the thumb 50, the index finger 100, the middle finger 150, the ring
 * finger 200), in green how much of its part's turn it takes.
 */
export const HAND_BONES = [
  { name: 'thumb', joint: { x: 328.3, y: 198.2 }, tip: { x: 290.5, y: 100.4 } },
  { name: 'index', joint: { x: 194.7, y: 170.1 }, tip: { x: 108.7, y: 145.4 } },
  { name: 'middle', joint: { x: 180.4, y: 227.5 }, tip: { x: 138.0, y: 167.5 } },
  { name: 'ring', joint: { x: 214.3, y: 217.7 }, tip: { x: 176.5, y: 179.3 } },
] as const
const PARTS = HAND_BONES.length

/**
 * How each part moves, in degrees about its joint, toward the globe: `open`, how far it's open as
 * the hand comes up; and alive, `sway`, how far it sways in two slow waves of `waves` seconds, and
 * `stroke`, how far it strokes the globe and back once every STROKE.every seconds, `lag` of a
 * stroke after the index finger. The fingers stroke the globe one after another, as fingers do
 * playing over something in the hand; the thumb holds it, only swaying.
 */
const MOTION = [
  { open: 9, sway: 2.4, waves: [5.3, 2.9], stroke: 0, lag: 0 },
  { open: 12, sway: 1.4, waves: [4.1, 2.3], stroke: 4, lag: 0 },
  { open: 10, sway: 1.2, waves: [6.7, 3.7], stroke: 4.5, lag: 0.17 },
  { open: 10, sway: 1.2, waves: [5.9, 3.1], stroke: 4.5, lag: 0.34 },
] as const
/** The fingers' strokes: one every `every` seconds, coming in bouts, stronger and lighter, every `bouts`. */
const STROKE = { every: 2.4, bouts: 9.7 }
/** Now and then, every `every` seconds, all of them closing on the globe together. */
const GRIP = { deg: 4, every: 7.9 }
/** The parts front to back, where one turns over another: the index, middle and ring fingers, the thumb. */
const FRONT = [1, 2, 3, 0] as const
/** Which way each part turns to close on the globe: a turn one way takes its tip toward the ball. */
const TOWARD = HAND_BONES.map(({ joint, tip }) => {
  const { ball } = HAND_ART
  return Math.sign(-(tip.y - joint.y) * (ball.x - tip.x) + (tip.x - joint.x) * (ball.y - tip.y))
})

/**
 * The light streaming out from the globe: its dots go out from the globe's middle at `speed` dots a
 * second, as the embers do, out to `out` dots past the globe's edge; over the next `fade` dots
 * fewer and fewer of them stream, and past that the light holds still and its stars twinkle.
 */
const GLOW = { speed: 7, out: 95, fade: 40 }
/** Two steps of the plastic number's sequence: thresholds spread evenly however they're taken. */
const R2 = [0.7548776662466927, 0.5698402909980532] as const
/**
 * The globe's rim, in dots: over its last `width`, its cells thin to the light's own dots, as many
 * as the light there stands for at its edge, and go out with it; what's under them shows through.
 */
const RIM = { width: 14 }
/** The atmosphere at the globe's edge: its tone there, how fast it falls off in dots, its slow pulse. */
const HALO = { peak: 0.5, fall: 4, beat: 3.9, pulse: 0.2 }
/** The embers leaving the globe's edge: how many, how long each lives, how fast it goes in dots a second. */
const EMBERS = { count: 170, life: [2.2, 4.8], speed: [4, 12] } as const
/** The globe's edge cut into this many ways out, for where the embers go. */
const WAYS = 180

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
  /** How open the fingers still are, 1 as the hand comes up, 0 closed on the globe. */
  open: number
  /** How alive the hand and the light are: 0 still, 1 the fingers stroking the globe and the light streaming out. */
  live: number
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
  return {
    px,
    dot,
    x,
    y,
    palm: { cx: (x + ball.x) * dot, cy: (y + ball.y) * dot, r: ball.r * dot },
  }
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
    open: 1 - smooth01(span(progress, HAND_BEATS.close)),
    live: smooth01(span(progress, HAND_BEATS.live)),
  }
}

/** A picture's pixels, as a canvas reads them out. */
export type Art = { width: number; height: number; data: Uint8ClampedArray }

/** The pictures read for painting: each layer's tone, where the hand is, how the parts move, and the light's ways out. */
export type HandArt = {
  width: number
  height: number
  /** The hand's tone, the air's (filled in under the hand), 0 to 1, and where the hand is. */
  hand: Float32Array
  air: Float32Array
  isHand: Uint8Array
  /**
   * Which part each pixel of the hand is: 0 none, 1 the palm, 2 + b the moving part b; how much of
   * its part's turn each takes; each part's pixels; and the box round those of each that bend,
   * taking less than the whole of its turn (none, -1s).
   */
  owner: Uint8Array
  take: Float32Array | null
  members: Int32Array[]
  bending: Int32Array
  /**
   * The air's tone smoothed, as the reference's dots stand for it, before the dither: what the light
   * streams in. Each pixel's distance from the ball's middle, in dots; the way out from it that it's
   * on, a lane about a dot wide; and how alive the hand must be before its light streams.
   */
  glow: Float32Array
  rho: Float32Array
  lane: Int32Array
  calm: Float32Array
  /** The share of the light that leaves the globe's edge up to each of WAYS ways out, rising to 1. */
  ways: Float32Array
}

/** The pictures read once for painting: the hand's, and its moving parts' if they came. */
export function prepareArt(art: Art, rig: Art | null = null): HandArt {
  const { width: w, height: h, data } = art
  const n = w * h
  const hand = new Float32Array(n)
  const air = new Float32Array(n)
  const isHand = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    hand[i] = data[i * 4]! / 255
    air[i] = data[i * 4 + 1]! / 255
    isHand[i] = data[i * 4 + 2]! >= 128 ? 1 : 0
  }
  // The palm, unless the rig says the pixel is one of the parts, and how much of its turn it takes.
  let take: Float32Array | null = null
  const owner = new Uint8Array(n)
  const lists: number[][] = HAND_BONES.map(() => [])
  const bending = new Int32Array(PARTS * 4)
  for (let b = 0; b < PARTS; b++) bending.set([w, h, -1, -1], b * 4)
  if (rig && rig.width === w && rig.height === h) take = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    if (!isHand[i]) continue
    owner[i] = 1
    if (!take) continue
    const b = Math.round(rig!.data[i * 4]! / 50) - 1
    if (b < 0 || b >= PARTS) continue
    owner[i] = 2 + b
    take[i] = rig!.data[i * 4 + 1]! / 255
    lists[b]!.push(i)
    if (take[i]! >= 1) continue
    const x = i % w
    const y = (i - x) / w
    bending[b * 4] = Math.min(bending[b * 4]!, x)
    bending[b * 4 + 1] = Math.min(bending[b * 4 + 1]!, y)
    bending[b * 4 + 2] = Math.max(bending[b * 4 + 2]!, x)
    bending[b * 4 + 3] = Math.max(bending[b * 4 + 3]!, y)
  }
  const members = lists.map((list) => Int32Array.from(list))
  const { ball, pad } = HAND_ART
  const bx = ball.x
  const by = ball.y + pad
  // The air's own dots, as the dither gives them back, and the share of them lit in the 4 x 4 cells
  // that hold each pixel, averaged: the tone they stand for, smooth, as trace.py reads it.
  const sum = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++)
    for (let x = 0, row = 0; x < w; x++) {
      row += air[y * w + x]! > needAt(x, y) ? 1 : 0
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1]! + row
    }
  // Lit dots in the w x h box from x, y, the picture's edge carried on past it.
  const box = (x0: number, y0: number) => {
    const at = (x: number, y: number) => {
      const cx = Math.min(w, Math.max(0, x))
      const cy = Math.min(h, Math.max(0, y))
      return sum[cy * (w + 1) + cx]!
    }
    return at(x0 + 4, y0 + 4) - at(x0, y0 + 4) - at(x0 + 4, y0) + at(x0, y0)
  }
  const glow = new Float32Array(n)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let lit = 0
      for (let oy = -3; oy <= 0; oy++) for (let ox = -3; ox <= 0; ox++) lit += box(x + ox, y + oy)
      glow[y * w + x] = lit / 256
    }
  // The ways out from the ball's middle, in lanes about a dot wide: a dot wide at its edge, and split
  // into more every fifth or so farther out, staggered way by way so no ring shows where they split.
  // How far out each pixel is; and from how alive it streams, by chance, all of it out to GLOW.out
  // past the edge and fewer of it to none past GLOW.fade more.
  const lanes = 2 * Math.PI * ball.r
  const rho = new Float32Array(n)
  const lane = new Int32Array(n)
  const calm = new Float32Array(n)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const d = Math.hypot(x + 0.5 - bx, y + 0.5 - by)
      const way = (Math.atan2(y + 0.5 - by, x + 0.5 - bx) / (2 * Math.PI) + 1) % 1
      const ring = Math.max(0, Math.floor(4 * Math.log2(Math.max(1, d) / ball.r) + hash3(Math.floor(way * 96), 0, SEED + 41)))
      rho[i] = d
      lane[i] = ring * 100_000 + Math.floor(way * Math.round(lanes * 2 ** (ring / 4)))
      const share = 1 - smooth01(clamp01((d - ball.r - GLOW.out) / GLOW.fade))
      calm[i] = share > 0 ? hash3(x, y, SEED + 40) / share : Infinity
    }
  // The light just past the ball's edge, way by way round it, where the hand isn't.
  const ways = new Float32Array(WAYS)
  for (let y = Math.max(0, Math.floor(by - ball.r - 30)); y < Math.min(h, by + ball.r + 30); y++)
    for (let x = Math.max(0, Math.floor(bx - ball.r - 30)); x < Math.min(w, bx + ball.r + 30); x++) {
      const d = Math.hypot(x + 0.5 - bx, y + 0.5 - by)
      if (d < ball.r + 2 || d > ball.r + 28 || isHand[y * w + x]) continue
      const way = Math.floor(((Math.atan2(y + 0.5 - by, x + 0.5 - bx) / (2 * Math.PI) + 1) % 1) * WAYS) % WAYS
      ways[way] += air[y * w + x]!
    }
  let total = 0
  for (let i = 0; i < WAYS; i++) total += ways[i]!
  for (let i = 0, sum = 0; i < WAYS; i++) {
    sum += total > 0 ? ways[i]! / total : 1 / WAYS
    ways[i] = sum
  }
  ways[WAYS - 1] = 1
  return {
    width: w,
    height: h,
    hand,
    air,
    isHand,
    owner,
    take,
    members,
    bending,
    glow,
    rho,
    lane,
    calm,
    ways,
  }
}

/**
 * Each moving part's turn about its joint at `seconds`, in radians, toward the globe: open as the
 * hand comes up, and alive, its sway and the grip.
 */
export function handTurns(now: HandPose, seconds: number) {
  const grip = (0.5 - 0.5 * Math.cos((2 * Math.PI * seconds) / GRIP.every)) ** 4
  const bout = 0.7 + 0.3 * Math.sin((2 * Math.PI * seconds) / STROKE.bouts)
  return MOTION.map(({ open, sway, waves, stroke, lag }, b) => {
    const wave =
      0.65 * Math.sin((2 * Math.PI * seconds) / waves[0] + b * 1.7) + 0.35 * Math.sin((2 * Math.PI * seconds) / waves[1] + b * 3.4)
    const strokes = stroke * bout * Math.sin(2 * Math.PI * (seconds / STROKE.every - lag))
    const deg = -open * now.open + now.live * (sway * wave + strokes + GRIP.deg * grip)
    return TOWARD[b]! * ((deg * Math.PI) / 180)
  })
}

const EMPTY = new Float32Array(0)
const NONE = new Uint8Array(0)
const NO_LANES = new Int32Array(0)

/** A part's weight between pixels: how much of its turn it takes there, none off it or off the picture. */
function weightAt(take: Float32Array, owner: Uint8Array, w: number, h: number, b: number, x: number, y: number) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const at = (u: number, v: number) => (u >= 0 && u < w && v >= 0 && v < h && owner[v * w + u] === 2 + b ? take[v * w + u]! : 0)
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
}

/** Where each part's pixels have turned to, a picture's worth, kept to reuse for each picture. */
const placed = new WeakMap<HandArt, Int32Array>()
const NOWHERE = new Int32Array(0)

/**
 * For each pixel of the picture, the pixel of a part that has turned onto it, or -1: the parts
 * back to front, so the one in front shows. A part turns by whole dots, by two shears, its rows of
 * dots slid along and then its columns, so each of its pixels lands on one of its own and none
 * moves more than a dot as the turn goes on a little; held still, each is where it was. Near its
 * seam a part turns less, as its weight there says, so it bends out of the palm, and the pixels it
 * opens up as it bends are each found back from where they are.
 */
function placeParts(art: HandArt, turns: readonly number[]): Int32Array {
  const { width: w, height: h, owner, take: takes, members, bending } = art
  if (!takes) return NOWHERE
  let map = placed.get(art)
  if (!map) {
    map = new Int32Array(w * h)
    placed.set(art, map)
  }
  map.fill(-1)
  const { pad } = HAND_ART
  for (let n = FRONT.length - 1; n >= 0; n--) {
    const b = FRONT[n]!
    const own = members[b]!
    const turn = turns[b]!
    const jx = Math.round(HAND_BONES[b].joint.x)
    const jy = Math.round(HAND_BONES[b].joint.y + pad)
    const whole = Math.sin(turn)
    for (let m = 0; m < own.length; m++) {
      const i = own[m]!
      const take = takes[i]!
      const sin = take >= 1 ? whole : Math.sin(turn * take)
      const x = i % w
      const X = x - jx
      const Y = (i - x) / w - jy
      const across = X - Math.round(sin * Y)
      const down = Y + Math.round(sin * across)
      const tx = jx + across
      const ty = jy + down
      if (tx >= 0 && tx < w && ty >= 0 && ty < h) map[ty * w + tx] = i
    }
    if (turn === 0 || bending[b * 4 + 2]! < 0) continue
    // Where it bends, the pixels it has opened up: its own that no pixel of its own has come to,
    // as far round the seam as the seam's pixels go.
    const [x0, y0, x1, y1] = [bending[b * 4]!, bending[b * 4 + 1]!, bending[b * 4 + 2]!, bending[b * 4 + 3]!]
    const far = Math.max(
      Math.hypot(x0 - jx, y0 - jy),
      Math.hypot(x1 - jx, y0 - jy),
      Math.hypot(x0 - jx, y1 - jy),
      Math.hypot(x1 - jx, y1 - jy),
    )
    const more = Math.ceil(Math.abs(turn) * far) + 2
    for (let y = Math.max(0, y0 - more); y <= Math.min(h - 1, y1 + more); y++)
      for (let x = Math.max(0, x0 - more); x <= Math.min(w - 1, x1 + more); x++) {
        const i = y * w + x
        if (owner[i] !== 2 + b) continue
        const there = map[i]!
        if (there >= 0 && owner[there] === 2 + b) continue
        const from = bentBack(art, b, turn, jx, jy, x, y)
        if (from >= 0) map[i] = from
      }
  }
  return map
}

/**
 * Which pixel of part `b`, bending near its seam as it turns by `turn` about its joint, has come
 * to pixel `x`, `y`, or -1 if none has. It's the one that takes as much of the turn as turning
 * back by that much finds: too little, and the pixel found takes more; too much, and it takes
 * less; so halving the gap between them finds it, however much the seam stretches.
 */
function bentBack(art: HandArt, b: number, turn: number, jx: number, jy: number, x: number, y: number) {
  const { width: w, height: h, owner, take: takes } = art
  const X = x - jx
  const Y = y - jy
  let lo = 0
  let hi = 1
  for (let n = 0; n < 12; n++) {
    const share = (lo + hi) / 2
    const c = Math.cos(turn * share)
    const sn = Math.sin(turn * share)
    if (share < weightAt(takes!, owner, w, h, b, jx + c * X + sn * Y, jy - sn * X + c * Y)) lo = share
    else hi = share
  }
  const share = (lo + hi) / 2
  // Back by the two shears, the other way round from how a pixel goes on.
  const sin = Math.sin(turn * share)
  const down = Y - Math.round(sin * X)
  const qx = jx + X + Math.round(sin * down)
  const qy = jy + down
  if (qx < 0 || qx >= w || qy < 0 || qy >= h) return -1
  const q = qy * w + qx
  // Only a pixel that does bend, and by about that much.
  const take = takes![q]!
  return owner[q] === 2 + b && take < 1 && Math.abs(take - share) < 0.25 ? q : -1
}

/** What a screen keeps between paintings: each dot's ink, and the dots a star may be lit on, with each one's draw. */
type Kept = { inks: Uint32Array; stars: Int32Array; draws: Float32Array }
const kept = new WeakMap<HandScreen, Kept>()
function keptFor(screen: HandScreen): Kept {
  let k = kept.get(screen)
  if (k) return k
  const { cols, rows, dot, cell, field } = screen
  const inks = new Uint32Array(cols * rows)
  const stars: number[] = []
  const draws: number[] = []
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      inks[row * cols + col] = INKS[hueOf(field, cell, (col + 0.5) * dot, (row + 0.5) * dot)]!
      const draw = hash3(col, row, SEED)
      if (draw < STARS) {
        stars.push(row * cols + col)
        draws.push(draw)
      }
    }
  k = { inks, stars: Int32Array.from(stars), draws: Float32Array.from(draws) }
  kept.set(screen, k)
  return k
}

export type Ember = { x: number; y: number }

/**
 * The embers out at `seconds`, in the picture's dots (pad rows and all): each leaves the ball's edge
 * on a way out the light goes, slowing, curling a little, until it goes out. Each comes round again
 * on a new way when it's out. `live` of them are about.
 */
export function embersOf(art: HandArt, seconds: number, live: number): Ember[] {
  const { ball, pad } = HAND_ART
  const embers: Ember[] = []
  const count = Math.round(EMBERS.count * live)
  for (let i = 0; i < count; i++) {
    const life = EMBERS.life[0] + (EMBERS.life[1] - EMBERS.life[0]) * hash3(i, 1, SEED + 20)
    const t = seconds / life + hash3(i, 2, SEED + 20)
    const round = Math.floor(t)
    const age = t - round
    if (age < 0.04 || age > 0.45 + 0.55 * hash3(i, round, SEED + 25)) continue
    const u = hash3(i, round, SEED + 21)
    let way = 0
    while (way < WAYS - 1 && art.ways[way]! < u) way++
    const angle = ((way + hash3(i, round, SEED + 22)) / WAYS) * 2 * Math.PI
    const speed = EMBERS.speed[0] + (EMBERS.speed[1] - EMBERS.speed[0]) * hash3(i, round, SEED + 23)
    const out = 1 + speed * life * age * (1 - 0.35 * age)
    const curl = angle + ((hash3(i, round, SEED + 24) - 0.5) * 0.6 * out) / 40
    embers.push({
      x: ball.x + Math.cos(curl) * (ball.r + out),
      y: ball.y + pad + Math.sin(curl) * (ball.r + out),
    })
  }
  return embers
}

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
 * The hand and the light round it at `seconds`, a dot to a pixel, into `out` (cols × rows, RGBA as
 * one word): where a dot is lit, the light of the globe's hue there; harbor where the hand is dark;
 * clear elsewhere. The hand comes up from below and the air comes down with the globe, each a whole
 * dot at a time; both at the light's strength. The moving parts bend the hand's tone under its
 * dots, the air's tone flows out from the globe, the atmosphere is laid over it at the globe's
 * edge, and the embers go over the air. On the globe's face none of it is drawn, but at its rim,
 * which thins into the light, harbor or the hand under it where the globe gives way. Past the picture,
 * a few stars, twinkling.
 */
export function paintHand(out: Uint32Array, screen: HandScreen, art: HandArt | null, now: HandPose, seconds = 0) {
  const { cols, rows, dot, cell, layout } = screen
  const { disc } = now
  out.fill(0)
  if (now.meet <= 0 && now.light <= 0) return
  const { inks, stars, draws } = keptFor(screen)
  const lit = now.light
  const live = now.live
  const r2 = disc.r * disc.r
  // Where the picture's pixel for a dot is: the hand under its place by `lift`; the air as far off
  // its place as the globe still is from the palm.
  const lift = Math.round(now.lift / dot)
  const ax = layout.x + Math.round((disc.cx - layout.palm.cx) / dot)
  const ay = layout.y + Math.round((disc.cy - layout.palm.cy) / dot)
  const aw = art?.width ?? 0
  const ah = art?.height ?? 0
  const { pad } = HAND_ART
  // Where each part has turned to now.
  const parts = art ? placeParts(art, handTurns(now, seconds)) : NOWHERE
  const owner = art?.owner ?? NONE
  // How far the light has streamed out, in dots.
  const flowing = live > 0
  const travel = seconds * GLOW.speed
  // The atmosphere, in the screen's dots.
  const cx = disc.cx / dot
  const cy = disc.cy / dot
  const rd = disc.r / dot
  const halo = HALO.peak * live * (1 + HALO.pulse * Math.sin((2 * Math.PI * seconds) / HALO.beat))
  const haloOut = rd + HALO.fall * 6
  const rd2 = rd * rd
  const rimIn = Math.max(0, rd - RIM.width)
  const rimIn2 = rimIn * rimIn
  // The rim gives way only once the light's up and its picture's in.
  const rimmed = art !== null && lit > 0
  // Only the rows and columns the picture or the atmosphere reach need looking at; past them, stars.
  let top = rows
  let bottom = 0
  let left = cols
  let right = 0
  const reach = (r0: number, r1: number, c0: number, c1: number) => {
    top = Math.min(top, Math.max(0, Math.floor(r0)))
    bottom = Math.max(bottom, Math.min(rows, Math.ceil(r1)))
    left = Math.min(left, Math.max(0, Math.floor(c0)))
    right = Math.max(right, Math.min(cols, Math.ceil(c1)))
  }
  if (art) {
    reach(layout.y + lift, layout.y + lift + ah - pad, layout.x, layout.x + aw)
    if (lit > 0) reach(ay - pad, ay - pad + ah, ax, ax + aw)
  }
  if (halo > 0) reach(cy - haloOut, cy + haloOut, cx - haloOut, cx + haloOut)
  // The picture's layers, to hand.
  const handTone = art?.hand ?? EMPTY
  const airTone = art?.air ?? EMPTY
  const glow = art?.glow ?? EMPTY
  const rho = art?.rho ?? EMPTY
  const lane = art?.lane ?? NO_LANES
  const calm = art?.calm ?? EMPTY
  // Each column's globe cell's middle, across; the dither's four thresholds along a row.
  const across = new Float32Array(cols)
  for (let col = left; col < right; col++) across[col] = (Math.floor(((col + 0.5) * dot) / cell) + 0.5) * cell - disc.cx
  const handNeed = new Float32Array(4)
  const airNeed = new Float32Array(4)
  for (let row = top; row < bottom; row++) {
    const y = (Math.floor(((row + 0.5) * dot) / cell) + 0.5) * cell - disc.cy
    const y2 = y * y
    const hy = row - layout.y - lift + pad
    const handRow = art && hy >= pad && hy < ah ? hy : -1
    const airY = row - ay + pad
    const airRow = art && airY >= 0 && airY < ah ? airY : -1
    for (let j = 0; j < 4; j++) {
      handNeed[(j + layout.x) & 3] = needAt(j, hy)
      airNeed[(j + ax) & 3] = needAt(j, airY)
    }
    const hdy = row + 0.5 - cy
    const nearHalo = halo > 0 && Math.abs(hdy) < haloOut
    const inRim = rimmed && Math.abs(hdy) < rd
    for (let col = left; col < right; col++) {
      const x = across[col]!
      const face = x * x + y2 <= r2
      // How much of the globe's own is left at the dot: all of it inside its rim, thinning to none
      // at its edge, as the light comes up.
      let body = 0
      if (inRim) {
        const hdx = col + 0.5 - cx
        const e2 = hdx * hdx + hdy * hdy
        if (e2 < rimIn2) body = 1
        else if (e2 < rd2) body = 1 - smooth01((Math.sqrt(e2) - rimIn) / RIM.width)
      }
      if (face && (!rimmed || body >= 1)) continue
      const k = row * cols + col
      // The hand's dot here, if the hand is here: on the globe's face, under it.
      let mine = -1
      if (handRow >= 0) {
        const hx = col - layout.x
        if (hx >= 0 && hx < aw) {
          // A part turned over this dot, the frontmost: the dot of its own that's come here, as it was.
          const i = handRow * aw + hx
          const from = parts.length > 0 ? parts[i]! : -1
          if (from >= 0) {
            const qx = from % aw
            mine = handTone[from]! * lit > needAt(qx, (from - qx) / aw) ? inks[k]! : HARBOR
          }
          // Else the palm, which stays; where a part has turned away from, the air under it.
          else if (owner[i] === 1) mine = handTone[i]! * lit > handNeed[col & 3]! ? inks[k]! : HARBOR
        }
      }
      if (!face && mine !== -1) {
        out[k] = mine
        continue
      }
      if (lit <= 0) continue
      const airX = col - ax
      let tone = 0
      let need = airNeed[col & 3]!
      let streams = false
      const inArt = airRow >= 0 && airX >= 0 && airX < aw
      if (inArt) {
        const i = airRow * aw + airX
        // Streaming, a dot is lit where the light is brighter than the threshold its way out has
        // brought to it: each way's thresholds go out a dot at a time, so its dots go out with them,
        // as many as the light there stands for, thinning as it does.
        streams = flowing && calm[i]! < live
        if (!streams) tone = airTone[i]!
        else {
          tone = glow[i]!
          const t = lane[i]! * R2[0] + Math.floor(rho[i]! - travel) * R2[1]
          need = t - Math.floor(t)
        }
      }
      // The atmosphere: thick at the globe's edge and in the corners its cells leave, thinning out,
      // its breath a little uneven round the globe.
      if (nearHalo) {
        const hdx = col + 0.5 - cx
        if (hdx < haloOut && hdx > -haloOut) {
          const d = Math.sqrt(hdx * hdx + hdy * hdy)
          if (d < haloOut) {
            const a = Math.atan2(hdy, hdx)
            const uneven = 0.7 + 0.3 * Math.sin(5 * a + 1.3 * seconds) * Math.sin(3 * a - 0.7 * seconds)
            const h = halo * uneven * Math.exp(-Math.max(0, d - rd) / HALO.fall)
            tone = 1 - (1 - tone) * (1 - h)
          }
        }
      }
      // In the rim, the globe's own and the light's together: at its edge, the light's alone, so the
      // globe's dots there are the light's, going out with it.
      if (body > 0) tone = 1 - (1 - tone) * (1 - body)
      if (face) {
        // The globe's dot stays where it's lit; else it's gone, and what's under it shows: the hand,
        // or the dark.
        if (1 - lit * (1 - tone) > need) continue
        out[k] = mine !== -1 ? mine : HARBOR
        continue
      }
      if (inArt && tone * lit > need) {
        // Out where the light holds still, its dots twinkle: now and then one goes out for a moment.
        if (flowing && !streams && hash3(col, row, SEED + 7 + Math.floor(seconds * 1.3 + hash3(col, row, SEED + 8) * 9)) < 0.25 * live)
          continue
        out[k] = inks[k]!
      }
    }
  }
  if (lit <= 0) return
  // The stars past the picture: the reference's own are in it, over it and past it ours, each
  // going out now and then for a moment while it's alive.
  const twinkle = Math.floor(seconds * 1.3)
  for (let s = 0; s < stars.length; s++) {
    const draw = draws[s]!
    if (draw >= STARS * lit) continue
    const k = stars[s]!
    if (out[k] !== 0) continue
    const col = k % cols
    const row = (k - col) / cols
    const airX = col - ax
    const airY = row - ay + pad
    if (art && airY >= pad && airY < ah && airX >= 0 && airX < aw) continue
    const x = (Math.floor(((col + 0.5) * dot) / cell) + 0.5) * cell - disc.cx
    const y = (Math.floor(((row + 0.5) * dot) / cell) + 0.5) * cell - disc.cy
    if (x * x + y * y <= r2) continue
    if (live > 0 && hash3(col, row, SEED + 5 + twinkle + Math.floor(draw * 4000)) < 0.25 * live) continue
    out[k] = inks[k]!
  }
  // The embers, over the air: never on the globe, the hand, or a dot already lit.
  if (!art || live <= 0) return
  for (const ember of embersOf(art, seconds, live)) {
    const col = Math.floor(ember.x) + ax
    const row = Math.floor(ember.y) + ay - pad
    if (col < 0 || col >= cols || row < 0 || row >= rows) continue
    const x = (Math.floor(((col + 0.5) * dot) / cell) + 0.5) * cell - disc.cx
    const y = (Math.floor(((row + 0.5) * dot) / cell) + 0.5) * cell - disc.cy
    const k = row * cols + col
    if (x * x + y * y <= r2 || out[k] !== 0) continue
    out[k] = inks[k]!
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
