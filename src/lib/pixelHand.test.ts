// npm test: the hand at the end of the globe's story: where it is on the screen, how the globe
// comes down into it, and how its parts move. Its light is lib/handLight's, tested there.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type Disc,
  HAND_ART,
  HAND_BONES,
  HAND_SHAPE,
  HAND_TURN,
  handLayout,
  handPose,
  handTurnsInto,
  type HandPose,
  RING_SPECKS,
  ringsInto,
  SPECK_FLOATS,
} from './pixelHand.ts'

/** Each moving part's turn at `seconds`, as a list. */
const handTurns = (now: HandPose, seconds: number) => Array.from(handTurnsInto(new Float64Array(HAND_BONES.length), now, seconds))

/** How far each moving part reaches from its joint, in dots: its tip or its outline's farthest corner, whichever is further. */
const REACH = HAND_BONES.map(({ joint, tip }, b) =>
  Math.max(
    Math.hypot(tip.x - joint.x, tip.y - joint.y),
    ...HAND_SHAPE.parts[b]!.outline.map(([x, y]) => Math.hypot(x - joint.x, y - joint.y)),
  ),
)
/** How far a turn of `turn` radians takes a point `reach` dots from the joint, in dots. */
const travel = (turn: number, reach: number) => 2 * reach * Math.sin(Math.abs(turn) / 2)

/** The specks orbiting the globe, as a list. */
function ringsOf(disc: Disc, seconds: number, turn: number, shown = 1) {
  const out = new Float64Array(RING_SPECKS * SPECK_FLOATS)
  const count = ringsInto(out, disc, seconds, turn, shown)
  return Array.from({ length: count }, (_, k) => ({
    x: out[k * SPECK_FLOATS]!,
    y: out[k * SPECK_FLOATS + 1]!,
    depth: out[k * SPECK_FLOATS + 2]!,
    size: out[k * SPECK_FLOATS + 3]!,
  }))
}

/** Screens like the page's, with how far down the globe's room starts, under the top bar. */
const SCREENS: [number, number, number][] = [
  [1920, 1080, 112],
  [1440, 900, 108],
  [1180, 820, 96],
  [820, 1180, 96],
  [390, 844, 76],
  [360, 740, 76],
]

/** Where the globe rests over the copy, as PixelHero measures it. */
function restOf(width: number, height: number, top: number): Disc {
  const room = height - top - 220
  const r = Math.max(48, Math.min(height * 0.27, width * 0.34, room / 2))
  return { cx: width / 2, cy: top + Math.max(room, r * 2) / 2, r }
}

/** The landed pose, the picture's frame at the screen's corner a dot to a CSS px, with the hand as open and as alive as asked. */
function screenOf() {
  const { height: ah, pad, ball } = HAND_ART
  const palm = { cx: ball.x, cy: ball.y, r: ball.r }
  const rows = ah - pad + 40
  const pose = (open: number, live: number): HandPose => ({ ...handPose(rows, { cx: 600, cy: 40, r: 60 }, palm, 1), open, live })
  return { pose }
}

test('the globe leaves its rest for the palm without a jump, the copy gone before it moves', () => {
  for (const [w, h, top] of SCREENS) {
    const rest = restOf(w, h, top)
    const palm = handLayout(w, h, top, 2).palm
    const first = handPose(h, rest, palm, 0)
    assert.deepEqual(first.disc, rest)
    assert.equal(first.keep, 1)
    assert.equal(first.drain, 0)
    assert.equal(first.light, 0)
    assert.equal(first.turn, 0)
    assert.equal(first.open, 1)
    assert.equal(first.live, 0)
    // The hand starts wholly under the screen's foot.
    const reach = (HAND_ART.ball.y - HAND_ART.hand.top) / HAND_ART.ball.r
    assert.ok(palm.cy + first.lift - reach * palm.r >= h, `${w}x${h}: the hand shows before it comes up`)
    const last = handPose(h, rest, palm, 1)
    assert.ok(Math.abs(last.disc.cx - palm.cx) < 1e-9 && Math.abs(last.disc.cy - palm.cy) < 1e-9)
    assert.ok(Math.abs(last.disc.r - palm.r) < 1e-9)
    assert.equal(last.keep, 0)
    assert.equal(last.drain, 1)
    assert.equal(last.lift, 0)
    assert.equal(last.light, 1)
    assert.equal(last.turn, HAND_TURN)
    assert.equal(last.open, 0)
    assert.equal(last.live, 1)

    let before = first
    const most = Math.max(w, h) * 0.01
    for (let p = 0.001; p <= 1 + 1e-9; p += 0.001) {
      const now = handPose(h, rest, palm, p)
      const where = `${w}x${h} at ${p.toFixed(3)}`
      assert.ok(
        Math.abs(now.disc.cx - before.disc.cx) <= most && Math.abs(now.disc.cy - before.disc.cy) <= most,
        `${where}: the globe jumps`,
      )
      assert.ok(Math.abs(now.disc.r - before.disc.r) <= most, `${where}: the globe's size jumps`)
      assert.ok(Math.abs(now.lift - before.lift) <= most, `${where}: the hand jumps`)
      assert.ok(now.keep <= before.keep && now.drain >= before.drain && now.light >= before.light, `${where}: a beat goes back`)
      assert.ok(now.open <= before.open && now.live >= before.live, `${where}: the hand goes back`)
      assert.ok(Math.abs(now.open - before.open) <= 0.01 && Math.abs(now.live - before.live) <= 0.01, `${where}: the hand jumps`)
      // The fingers close on the globe as it lands, and the hand comes alive only once it's lit.
      if (now.meet >= 1) assert.ok(now.open < 0.5, `${where}: the fingers are open with the globe in the palm`)
      if (now.live > 0) assert.ok(now.light > 0.3, `${where}: the hand moves in the dark`)
      assert.ok(now.turn > before.turn, `${where}: the globe stops turning with the scroll`)
      // Nothing of the copy or the route is left once the globe moves, so it never crosses them.
      if (now.meet > 0) assert.equal(now.keep, 0, `${where}: the globe moves over the copy`)
      // The field is gone before the light is half up, so the light falls on harbor.
      if (now.light >= 0.5) assert.equal(now.drain, 1, `${where}: the light is up on the field`)
      before = now
    }
  }
})

test('the picture: the whole hand on the screen under the bar, filling the height where it can', () => {
  const { ball, hand, height: ah, pad } = HAND_ART
  const frame = ah - pad
  for (const [w, h, top] of [...SCREENS, [2560, 1080, 112], [3440, 1440, 112], [1024, 640, 96]] as const)
    for (const dpr of [1, 2, 3]) {
      const at = handLayout(w, h, top, dpr)
      const where = `${w}x${h}@${dpr}`
      assert.ok(at.dot > 0 && Math.abs(at.px - at.dot * dpr) < 1e-9, `${where}: a dot is ${at.dot} CSS px, ${at.px} device px`)
      assert.ok((at.x + hand.left) * at.dot >= -1e-9 && (at.x + hand.right) * at.dot <= w + 1e-9, `${where}: the hand runs off the side`)
      assert.ok((at.y + hand.top) * at.dot >= top - 1e-9, `${where}: the hand is under the bar`)
      assert.ok((at.y + hand.bottom) * at.dot <= h + 1e-9, `${where}: the hand runs off the foot`)
      assert.ok(Math.abs(at.palm.cx - (at.x + ball.x) * at.dot) < 1e-9 && Math.abs(at.palm.cy - (at.y + ball.y) * at.dot) < 1e-9)
      assert.ok(Math.abs(at.palm.r - ball.r * at.dot) < 1e-9)
      // On a screen wider than tall, the reference fills its height, as it fills its own frame.
      if (w >= h * 1.25)
        assert.ok(at.y * at.dot <= 1e-9 && (at.y + frame) * at.dot >= h - 1e-9, `${where}: the picture is short of the screen's height`)
      // The globe is the reference's whole ball, the size it is, and big enough to read.
      assert.ok(at.palm.r >= 54, `${where}: the globe in the palm is ${at.palm.r}px`)
    }
})

test('the hand grows with the screen smoothly, never in jumps', () => {
  // Across widths and heights a pixel at a time, at every density: the hand's size and place move
  // by no more than the screen did.
  for (const dpr of [1, 2, 3]) {
    for (const h of [740, 900, 1180]) {
      let before = handLayout(360, h, 96, dpr)
      for (let w = 361; w <= 2560; w++) {
        const now = handLayout(w, h, 96, dpr)
        const grew = (HAND_ART.hand.right - HAND_ART.hand.left) * (now.dot - before.dot)
        assert.ok(grew >= -1e-9 && grew <= 1.01, `${w}x${h}@${dpr}: the hand grows ${grew}px across for a px of screen`)
        assert.ok(Math.abs(now.palm.cx - before.palm.cx) <= 1.01 && Math.abs(now.palm.cy - before.palm.cy) <= 1.01, `${w}x${h}@${dpr}: the palm jumps`)
        before = now
      }
    }
    for (const w of [390, 1440]) {
      let before = handLayout(w, 600, 96, dpr)
      for (let h = 601; h <= 1600; h++) {
        const now = handLayout(w, h, 96, dpr)
        assert.ok(Math.abs(HAND_ART.height * (now.dot - before.dot)) <= 1.51, `${w}x${h}@${dpr}: the picture's height jumps`)
        before = now
      }
    }
  }
})

test('specks orbit the globe, come out in turns, and go behind it', () => {
  const disc = { cx: 400, cy: 300, r: 100 }
  assert.equal(ringsOf(disc, 0, 0, 0).length, 0)
  let fewest = Infinity
  let most = 0
  for (let t = 0; t < 60; t += 0.25) {
    const all = ringsOf(disc, t, 0, 1)
    const half = ringsOf(disc, t, 0, 0.5)
    assert.ok(half.length <= all.length)
    for (const speck of all) {
      const d = Math.hypot(speck.x - disc.cx, speck.y - disc.cy)
      assert.ok(d <= disc.r * 1.75 + 1e-9, `a speck strays ${d}px out`)
      assert.ok(speck.size === 1 || speck.size === 2)
    }
    fewest = Math.min(fewest, all.length)
    most = Math.max(most, all.length)
  }
  // Some are always out, and some go behind the globe as they come round.
  assert.ok(fewest > 0 && fewest < most)
})

test('each speck knows how far in front of the globe or behind it it is, and none behind shows over it', () => {
  const disc = { cx: 400, cy: 300, r: 100 }
  for (let t = 0; t < 30; t += 0.5)
    for (const speck of ringsOf(disc, t, 0.4, 1)) {
      assert.ok(speck.depth >= -1 - 1e-9 && speck.depth <= 1 + 1e-9, `a speck ${speck.depth} deep`)
      if (speck.depth < 0) assert.ok(Math.hypot(speck.x - disc.cx, speck.y - disc.cy) >= disc.r, 'a speck behind the globe shows through it')
    }
})

test("alive, the hand keeps to the reference's pose: no tip ever a dot and a half off it, the thumb's not a dot, every part's turn centred on it", () => {
  const { pose } = screenOf()
  const alive = pose(0, 1)
  // Twenty minutes at sixty frames a second: every wave, stroke, bout and grip comes round many times.
  const frames = 20 * 60 * 60
  const most = HAND_BONES.map(() => 0)
  const sum = HAND_BONES.map(() => 0)
  const out = new Float64Array(HAND_BONES.length)
  for (let k = 0; k < frames; k++) {
    handTurnsInto(out, alive, k / 60)
    for (let b = 0; b < HAND_BONES.length; b++) {
      most[b] = Math.max(most[b]!, Math.abs(out[b]!))
      sum[b] = sum[b]! + out[b]!
    }
  }
  for (const [b, { name }] of HAND_BONES.entries()) {
    // Every dot of the part, out to its tip and its outline's farthest corner, stays this close to
    // where the reference has it.
    const far = travel(most[b]!, REACH[b]!)
    assert.ok(far <= (name === 'thumb' ? 1 : 1.5), `the ${name}'s far end goes ${far.toFixed(2)} dots off the reference's pose`)
    // And over time it turns as far one way as the other: on the whole it sits on the reference's pose.
    const mean = sum[b]! / frames
    assert.ok(
      Math.abs(mean * REACH[b]!) < 0.01,
      `the ${name} sits ${((mean * 180) / Math.PI).toFixed(4)} degrees, ${(mean * REACH[b]!).toFixed(3)} dots at its far end, off the reference's pose on the whole`,
    )
  }
})

test('as the hand comes up, the fingers are open as wide as ever, and still', () => {
  const { pose } = screenOf()
  const open = handTurns(pose(1, 0), 0)
  for (const [b, { name }] of HAND_BONES.entries()) {
    assert.ok(Math.abs(open[b]!) >= (8 * Math.PI) / 180, `the ${name} opens only ${((Math.abs(open[b]!) * 180) / Math.PI).toFixed(1)} degrees`)
    for (let t = 0; t < 20; t += 0.37) assert.equal(handTurns(pose(1, 0), t)[b], open[b], `the ${name} moves before the hand is alive`)
  }
})

test('alive, every part moves enough to see, the thumb least, and none holds still', () => {
  const { pose } = screenOf()
  assert.ok(new Set([0, 1, 2, 3, 4, 5].map((t) => handTurns(pose(0, 1), t)[1]!.toFixed(5))).size > 4, 'the index finger holds still')
  // Over twenty seconds each part's far end goes back and forth over a dot, the thumb's over half of one.
  for (const [b, { name }] of HAND_BONES.entries()) {
    const ends = Array.from({ length: 24 * 20 }, (_, n) => handTurns(pose(0, 1), n / 24)[b]! * REACH[b]!)
    const span = Math.max(...ends) - Math.min(...ends)
    assert.ok(span > (name === 'thumb' ? 0.5 : 1), `the ${name}'s far end moves over only ${span.toFixed(2)} dots in 20 s`)
  }
})

test('alive, the fingers stroke the globe back and forth, one after another; the thumb holds it', () => {
  const { pose } = screenOf()
  // Where each part's far end is, in dots round the reference's pose, every 24th of a second for twenty seconds.
  const turns = (b: number) => Array.from({ length: 24 * 20 }, (_, n) => handTurns(pose(0, 1), n / 24)[b]! * REACH[b]!)
  // Times a part turns back the other way, over the twenty seconds.
  const back = (t: number[]) => t.slice(2).filter((v, n) => (v - t[n + 1]!) * (t[n + 1]! - t[n]!) < 0).length
  const fingers = [1, 2, 3].map(turns)
  for (const [n, t] of fingers.entries()) {
    const name = HAND_BONES[n + 1].name
    // Back and forth every three seconds or so: six or seven strokes, a dozen or so turns back.
    assert.ok(back(t) >= 10 && back(t) <= 20, `the ${name} finger turns back ${back(t)} times in 20 s`)
    assert.ok(Math.max(...t) - Math.min(...t) > 1, `the ${name} finger strokes over ${(Math.max(...t) - Math.min(...t)).toFixed(2)} dots`)
    // Slowly: its far end never goes faster than three and a half dots a second, about ten CSS px.
    for (let k = 1; k < t.length; k++) {
      const step = Math.abs(t[k]! - t[k - 1]!)
      assert.ok(step < 3.5 / 24, `the ${name} finger's far end goes ${step.toFixed(3)} dots in a 24th of a second at ${(k / 24).toFixed(2)}s`)
    }
  }
  // One after another: the middle finger's strokes follow the index finger's, the ring finger's the
  // middle's, each a fraction of a second behind, read off where the two most alike.
  const lag = (a: number[], b: number[]) => {
    let best = 0
    let most = -Infinity
    for (let d = 0; d < 24 * 1.2; d++) {
      let sum = 0
      for (let k = 0; k + d < a.length; k++) sum += a[k]! * b[k + d]!
      if (sum > most) [best, most] = [d, sum]
    }
    return best / 24
  }
  const strokeOf = (t: number[]) => {
    const mean = t.reduce((sum, v) => sum + v, 0) / t.length
    return t.map((v) => v - mean)
  }
  const [index, middle, ring] = fingers.map(strokeOf)
  for (const [a, b, names] of [
    [index, middle, 'the middle finger after the index'],
    [middle, ring, 'the ring finger after the middle'],
  ] as const) {
    const behind = lag(a!, b!)
    assert.ok(behind > 0.2 && behind < 0.8, `${names}: ${behind.toFixed(2)}s behind`)
  }
  // The thumb only sways, holding the globe: it goes far slower than a finger strokes.
  const pace = (t: number[]) => t.slice(1).reduce((sum, v, k) => sum + Math.abs(v - t[k]!), 0) / 20
  for (const t of fingers)
    assert.ok(pace(turns(0)) < pace(t) * 0.6, `the thumb at ${pace(turns(0)).toFixed(2)} dots/s, a finger at ${pace(t).toFixed(2)} dots/s`)
})
