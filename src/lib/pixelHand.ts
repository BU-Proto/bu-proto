// The hand at the end of the globe's story, as data. Once the globe has drawn back and the copy has
// come up, scrolling on takes the copy, the pins and the route away and drains the weather off the
// night, far samples first, as the opening's sky drained. A hand comes up out of the dark to meet
// the globe as it comes down into the palm, and the light comes up with it. The globe keeps turning
// in the palm with the scroll, and specks orbit it.
//
// The hand and the light round it are the reference the team gave: a hand holding a glowing ball.
// scripts/hand/trace.py reads its dots back and writes assets/hand/hand.png, a pixel to a dot, the
// tone each dot stood for: red the hand's tone, green the light in the air round the ball (its rays,
// the spray, the stars), blue where the hand is. The globe takes the reference's ball's place, the
// size it is. The hand is drawn as the reference draws it, its own dots of its own tone, in the
// print's cells; the outlines trace.py traced over the reference (HAND_SHAPE) say which of it is
// which moving part.
//
// And it lives. The thumb, the index finger, the middle finger and the ring finger each turn at
// their joints (HAND_SHAPE's parts say which dots are which, and where each grows out of the
// palm): open as the hand comes up, closing round the globe as it lands; then, only a little and
// always round the reference's own pose, the fingers stroke the globe, back and forth, one after
// another, while the thumb holds it, swaying faintly, and now and then the fingers squeeze it and
// let go. No tip ever goes more than a dot and a half off where the reference has it, so the hand
// alive is still the reference's hand.
//
// The hand is drawn in the print (lib/handLight): this file keeps what the hand is and how it
// moves, its layout, beats, rig and specks. No DOM here: PixelHero loads the pictures, measures and
// prints.
//
// It leans on nothing else in lib: the few small helpers it needs, and the globe's disc, are its own
// copies here, so the globe and the tile can change round it.

/** A disc on the screen, in CSS px: the globe's, as lib/pixelGlobe has it. */
export type Disc = { cx: number; cy: number; r: number }

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
/** v in [0, 1] rounded up to the next of `steps` steps, so it moves in ticks. */
const stepped = (v: number, steps: number) => (v <= 0 ? 0 : v >= 1 ? 1 : Math.ceil(v * steps) / steps)
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** Partway from one disc to another: the centre in a straight line, the size by equal ratios, so it zooms evenly. */
const between = (a: Disc, b: Disc, t: number): Disc => ({ cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t, r: a.r * (b.r / a.r) ** t })
/** A stable random number in [0, 1) for three whole numbers. */
export function hash3(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** The steps the weather drains in, as many as the opening's sky drains in. */
const DRAIN_STEPS = 7

/** Screens of scroll the hand takes, after the globe's story. */
export const HAND_SCREENS = 1.6

/** The hand's beats, as shares of its scroll. */
export const HAND_BEATS = {
  /** The copy, the pins and the route go. */
  out: [0, 0.12],
  /** The weather drains off the night, far samples first, in hard steps. */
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

/**
 * The hand's moving parts, in dots, in the reference's frame as HAND_BONES is, in HAND_BONES' order:
 * the outline that says which of the hand is that part (loose, its dark side too: the reference's
 * own hand says where its edge is), the seam where it grows out of the palm, if it does outside the
 * ball, and for a finger that lies on across the ball in front of it, where it runs under the
 * ball's edge, from where it goes under to its knuckle, and how thick, a radius at each end.
 * Printed by scripts/hand/outline.mjs from trace.py's outlines.
 */
export const HAND_SHAPE = {
  parts: [
    { name: 'thumb', outline: [[266.4, 90.6], [289.2, 89.3], [310.7, 92.6], [330.3, 105.6], [349.8, 125.2], [369.4, 151.2], [382.4, 180.6], [386.3, 194.9], [354.4, 193.6], [328.3, 191.7], [305.5, 190.3], [301.6, 184.5], [298.3, 176.7], [295.1, 168.8], [290.5, 161], [286, 154.5], [269, 149.3]], seam: [[299.6, 179.3], [301.6, 184.5], [305.5, 190.3], [328.3, 191.7], [354.4, 193.6], [386.3, 194.9]], under: null },
    { name: 'index', outline: [[98.3, 132.3], [129.6, 127.8], [153, 129.1], [171.3, 138.8], [186.9, 155.8], [190.8, 170.1], [170, 170.1], [155.6, 167.5], [142.6, 164.9], [131.5, 162.3], [117.8, 158.4], [103.5, 153.8], [97, 144.1]], seam: null, under: { from: [141, 150], to: [194.7, 170.1], radius: [10.4, 8.8] } },
    { name: 'middle', outline: [[131.5, 162.3], [142.6, 164.9], [155.6, 167.5], [158.9, 168.2], [166.7, 185.1], [172.6, 201.4], [176.5, 219.7], [170, 219], [159.5, 214.5], [151.7, 202.7], [142.6, 188.4], [134.8, 175.4], [128.3, 166.2]], seam: null, under: null },
    { name: 'ring', outline: [[158.2, 168.2], [170, 170.1], [194.7, 175.4], [206.5, 189.7], [209.1, 206.6], [202.5, 218.4], [188.2, 219.7], [175.8, 219.7], [171.9, 201.4], [166, 185.1]], seam: [[206.5, 189.7], [209.1, 206.6], [202.5, 218.4]], under: null },
  ],
} as const

/**
 * How each part moves. `open`, in degrees about its joint, is how far it's open, away from the
 * globe, as the hand comes up; it has closed by the time the globe lands.
 *
 * Alive, the hand keeps to the reference's own pose and only breathes round it. The reference is
 * what the hand is to look like, so a part that turns far reads as a hand off it, and a part that
 * turns more one way than the other holds it off the reference on the whole. So each part's turn
 * comes to nothing over time, and no dot of it ever goes more than a dot and a half from where the
 * reference has it, the thumb's under a dot (a dot is about three CSS px on a laptop). These are in
 * dots at the part's far end (REACH), not degrees, so a long finger turns less than a short one
 * and every tip goes about as far: `sway`, how far it sways in two slow waves of `waves` seconds;
 * `stroke`, how far it strokes the globe and back once every STROKE.every seconds, `lag` of a
 * stroke after the index finger; and `grip`, how far it squeezes the globe when the hand grips.
 * A finger's three come to under a dot and a half even when they all peak at once, the thumb's
 * sway alone to under a dot. The fingers stroke one after another, as fingers do resting on
 * something in the hand; the thumb holds it, only swaying, slower.
 */
const MOTION = [
  { open: 9, sway: 0.6, waves: [7.3, 4.3], stroke: 0, lag: 0, grip: 0 },
  { open: 12, sway: 0.35, waves: [4.1, 2.3], stroke: 0.7, lag: 0, grip: 0.4 },
  { open: 10, sway: 0.35, waves: [6.7, 3.7], stroke: 0.7, lag: 0.17, grip: 0.4 },
  { open: 10, sway: 0.35, waves: [5.9, 3.1], stroke: 0.7, lag: 0.34, grip: 0.4 },
] as const
/** The fingers' strokes: one every `every` seconds, slow, coming in bouts, stronger and lighter, every `bouts`. */
const STROKE = { every: 3.1, bouts: 9.7 }
/**
 * Now and then, every `every` seconds, the fingers grip the globe: over `takes` seconds they close
 * on it, open as far past the reference's pose, and settle back on it, so the grip, like the rest
 * of the motion, pulls the hand neither way on the whole.
 */
const GRIP = { every: 8.3, takes: 3 }
/** The most of 2 sin³ cos, at 60°: what the grip's squeeze is divided by to come to 1 at its fullest. */
const GRIP_PEAK = (3 * Math.sqrt(3)) / 8
/** Which way each part turns to close on the globe: a turn one way takes its tip toward the ball. */
const TOWARD = HAND_BONES.map(({ joint, tip }) => {
  const { ball } = HAND_ART
  return Math.sign(-(tip.y - joint.y) * (ball.x - tip.x) + (tip.x - joint.x) * (ball.y - tip.y))
})
/**
 * How far each part reaches from its joint, in dots: its outline's farthest corner from it, past
 * its tip. A turn of `a` radians takes no dot of the part further than `a` times this, so MOTION's
 * dots over it make a turn that takes no dot of the part further than that many dots.
 */
const REACH = HAND_SHAPE.parts.map(({ outline }, b) => {
  const { joint } = HAND_BONES[b]!
  return Math.max(...outline.map(([x, y]) => Math.hypot(x - joint.x, y - joint.y)))
})

/** The reference's own height, in dots: its frame, without the rows added over it. */
const FRAME = HAND_ART.height - HAND_ART.pad

/** Degrees the globe goes on turning over the hand's scroll, the way it turned before, with the scroll. */
export const HAND_TURN = 70

const SEED = 47

export type HandPose = {
  /** What's left of the story's own marks: the copy, the pins, the route. */
  keep: number
  /** How much of the weather has drained, 0 to 1 in steps. */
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
 * The picture on a screen `top` px of which is the bar's, at `dpr` device px to a CSS px. The hand
 * is printed in the print's own cells, not a cell a dot, so a dot is any size: as big as has the
 * picture fill the screen's height, as the reference fills its frame, but no bigger than keeps the
 * whole hand across inside the margins. The hand in the middle across, the frame in the middle
 * down, as the reference has the ball half way down, but the hand kept under the bar. The palm is
 * where the globe comes to rest, where the reference's ball was and as big.
 */
export function handLayout(width: number, height: number, top: number, dpr: number): HandLayout {
  const { ball, hand } = HAND_ART
  const cover = height / FRAME
  const fit = (width - 2 * MARGIN) / (hand.right - hand.left)
  const dot = Math.max(1 / dpr, Math.min(cover, fit))
  const x = (width / dot - hand.left - hand.right) / 2
  const y = Math.max((height / dot - FRAME) / 2, (top + MARGIN) / dot - hand.top)
  return {
    px: dot * dpr,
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

/**
 * Each moving part's turn about its joint at `seconds`, in radians, toward the globe: open as the
 * hand comes up, and alive, its sway, its strokes and the grip, small and round the reference's
 * pose (MOTION). Into `out`, a turn a part in HAND_BONES' order.
 */
export function handTurnsInto(out: Float64Array, now: HandPose, seconds: number): Float64Array {
  // The grip, -1 to 1: none most of the time, then a squeeze and a letting go as far, smooth at
  // both ends, the one half the other's mirror.
  const u = (seconds % GRIP.every) / GRIP.takes
  const s = u < 1 ? Math.sin(Math.PI * u) : 0
  const gripping = (2 * s * s * s * Math.cos(Math.PI * u)) / GRIP_PEAK
  const bout = 0.7 + 0.3 * Math.sin((2 * Math.PI * seconds) / STROKE.bouts)
  for (let b = 0; b < MOTION.length; b++) {
    const { open, sway, waves, stroke, lag, grip } = MOTION[b]!
    const wave =
      0.65 * Math.sin((2 * Math.PI * seconds) / waves[0] + b * 1.7) + 0.35 * Math.sin((2 * Math.PI * seconds) / waves[1] + b * 3.4)
    const strokes = stroke * bout * Math.sin(2 * Math.PI * (seconds / STROKE.every - lag))
    // Alive, how far its far end goes, in dots, and so the turn that takes it there.
    const dots = sway * wave + strokes + grip * gripping
    out[b] = TOWARD[b]! * ((-open * now.open * Math.PI) / 180 + (now.live * dots) / REACH[b]!)
  }
  return out
}

/** The specks' rings round the globe, in its radii: tilted, rolled on the screen, and how long a turn takes. */
const RINGS = [
  { r: 1.3, tilt: 72, roll: -18, period: 22, count: 9 },
  { r: 1.5, tilt: 66, roll: 24, period: 31, count: 11 },
  { r: 1.75, tilt: 78, roll: 6, period: 43, count: 7 },
]

/**
 * How many specks the rings hold at most, and how many numbers each speck takes in ringsInto: where
 * it is (x, y); how near it is, 1 straight in front of the globe's middle, -1 straight behind it;
 * and its size, one cell or two.
 */
export const RING_SPECKS = RINGS.reduce((sum, ring) => sum + ring.count, 0)
export const SPECK_FLOATS = 4

/**
 * The specks orbiting the globe at `seconds`, `turn` radians on with the scroll, with how near each
 * is: each on its ring, the far half of a ring hidden behind the globe. `shown` of them are out, 0
 * to 1, each in its turn. Into `out` (RING_SPECKS × SPECK_FLOATS long), SPECK_FLOATS numbers a
 * speck; how many there are.
 */
export function ringsInto(out: Float64Array, disc: Disc, seconds: number, turn: number, shown = 1): number {
  let count = 0
  for (let j = 0; j < RINGS.length; j++) {
    const ring = RINGS[j]!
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
      const o = count++ * SPECK_FLOATS
      out[o] = disc.cx + x
      out[o + 1] = disc.cy - y
      out[o + 2] = depth / R
      out[o + 3] = hash3(i, j, SEED + 2) < 0.3 ? 2 : 1
    }
  }
  return count
}
