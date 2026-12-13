// npm test: the hand at the end of the globe's story, from the globe coming down into it to the
// dots it's drawn in.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Disc, frameOf, globePose, gridOf, type GlobeLayout, planStops, viewOf } from './pixelGlobe.ts'
import { airOf, type Art, HAND_ART, HAND_TURN, handDots, handPose, paintHand, palmOf, specksOf, type HandScreen } from './pixelHand.ts'
import { radialOrder } from './pixelHero.ts'
import { HOME_PLACE } from '../content/places.ts'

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

test('the globe leaves its rest for the palm without a jump, the copy gone before it moves', () => {
  for (const [w, h, top] of SCREENS) {
    const rest = restOf(w, h, top)
    const palm = palmOf(w, h, top)
    const first = handPose(h, rest, palm, 0)
    assert.deepEqual(first.disc, rest)
    assert.equal(first.keep, 1)
    assert.equal(first.drain, 0)
    assert.equal(first.light, 0)
    assert.equal(first.turn, 0)
    // The hand starts wholly under the screen's foot.
    assert.ok(palm.cy + first.lift - HAND_ART.reach.top * palm.r >= h, `${w}x${h}: the hand shows before it comes up`)
    const last = handPose(h, rest, palm, 1)
    assert.ok(Math.abs(last.disc.cx - palm.cx) < 1e-9 && Math.abs(last.disc.cy - palm.cy) < 1e-9)
    assert.ok(Math.abs(last.disc.r - palm.r) < 1e-9)
    assert.equal(last.keep, 0)
    assert.equal(last.drain, 1)
    assert.equal(last.lift, 0)
    assert.equal(last.light, 1)
    assert.equal(last.turn, HAND_TURN)

    let before = first
    const most = Math.max(w, h) * 0.01
    for (let p = 0.001; p <= 1 + 1e-9; p += 0.001) {
      const now = handPose(h, rest, palm, p)
      const where = `${w}x${h} at ${p.toFixed(3)}`
      assert.ok(Math.abs(now.disc.cx - before.disc.cx) <= most && Math.abs(now.disc.cy - before.disc.cy) <= most, `${where}: the globe jumps`)
      assert.ok(Math.abs(now.disc.r - before.disc.r) <= most, `${where}: the globe's size jumps`)
      assert.ok(Math.abs(now.lift - before.lift) <= most, `${where}: the hand jumps`)
      assert.ok(now.keep <= before.keep && now.drain >= before.drain && now.light >= before.light, `${where}: a beat goes back`)
      assert.ok(now.turn > before.turn, `${where}: the globe stops turning with the scroll`)
      // Nothing of the copy or the route is left once the globe moves, so it never crosses them.
      if (now.meet > 0) assert.equal(now.keep, 0, `${where}: the globe moves over the copy`)
      // The field is gone before the light is half up, so the light falls on harbor.
      if (now.light >= 0.5) assert.equal(now.drain, 1, `${where}: the light is up on the field`)
      before = now
    }
  }
})

test('in the palm, the whole hand is on the screen under the bar, and the arm runs off it', () => {
  const { width: aw, ball, reach } = HAND_ART
  for (const [w, h, top] of [...SCREENS, [2560, 1080, 112], [3440, 1440, 112], [1024, 640, 96]] as const) {
    const palm = palmOf(w, h, top)
    const where = `${w}x${h}`
    assert.ok(palm.cx - reach.left * palm.r >= 0, `${where}: the fingers are off the left edge`)
    assert.ok(palm.cx + reach.right * palm.r <= w, `${where}: the thumb is off the right edge`)
    assert.ok(palm.cy - reach.top * palm.r >= top, `${where}: the hand is under the bar`)
    assert.ok(palm.cy + reach.bottom * palm.r <= h, `${where}: the hand is off the foot`)
    // Where the picture cuts the arm off, its right edge, is off the screen, so the arm runs on out of sight.
    assert.ok(palm.cx + (aw - ball.x) * (palm.r / ball.r) >= w, `${where}: the arm is cut off on the screen`)
    // A globe that still reads, smaller than at its rest.
    assert.ok(palm.r >= 48 && palm.r <= restOf(w, h, top).r, `${where}: the globe in the palm is ${palm.r}px`)
  }
})

/** The cells a paint covers, as "col,row". */
function cellsOf(paint: Map<number, number[]>, cell: number) {
  const cells = new Set<string>()
  for (const list of paint.values())
    for (let i = 0; i < list.length; i += 4) cells.add(`${Math.round(list[i]! / cell)},${Math.round(list[i + 1]! / cell)}`)
  return cells
}

test('the field drains far cells first, and only the globe is left', () => {
  const stops = planStops([{ name: 'Providence', starts: '2027-01-15', location: 'Providence, RI' }], '2026-12-13')
  const view = viewOf(HOME_PLACE.at)
  for (const [w, h, top] of SCREENS) {
    const cell = w < 810 ? 10 : 12
    const rest = restOf(w, h, top)
    const layout: GlobeLayout = { width: w, height: h, cell, slot: { x: w * 0.6, y: h * 0.4, size: 40 }, rest }
    const grid = gridOf(w, h, cell)
    const pose = globePose(layout, 1, 1)
    const order = radialOrder(grid.cols, grid.rows, { x: rest.cx / cell, y: rest.cy / cell }, 53)
    const full = cellsOf(frameOf(layout, grid, pose, stops, view).paint, cell)
    const none = cellsOf(frameOf(layout, grid, pose, stops, view, { order, level: 0 }).paint, cell)
    assert.deepEqual(none, full, `${w}x${h}: nothing drains at the start`)

    // A first step takes some far cells and none beside the globe.
    const some = cellsOf(frameOf(layout, grid, pose, stops, view, { order, level: 1 / 7 }).paint, cell)
    assert.ok(some.size < full.size, `${w}x${h}: the first step takes nothing`)
    for (const key of full) {
      if (some.has(key)) continue
      const [col, row] = key.split(',').map(Number) as [number, number]
      const d = Math.hypot((col + 0.5) * cell - rest.cx, (row + 0.5) * cell - rest.cy)
      assert.ok(d > rest.r * 1.5, `${w}x${h}: ${key} beside the globe goes first`)
    }

    const left = cellsOf(frameOf(layout, grid, pose, stops, view, { order, level: 1 }).paint, cell)
    assert.ok(left.size > 0)
    for (const key of left) {
      const [col, row] = key.split(',').map(Number) as [number, number]
      const d = Math.hypot((col + 0.5) * cell - rest.cx, (row + 0.5) * cell - rest.cy)
      assert.ok(d <= rest.r + cell, `${w}x${h}: ${key} of the field is left`)
    }
  }
})

test('specks orbit the globe, come out in turns, and go behind it', () => {
  const disc = { cx: 400, cy: 300, r: 100 }
  assert.equal(specksOf(disc, 0, 0, 0).length, 0)
  let fewest = Infinity
  let most = 0
  for (let t = 0; t < 60; t += 0.25) {
    const all = specksOf(disc, t, 0, 1)
    const half = specksOf(disc, t, 0, 0.5)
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

/** A plain picture: the hand everywhere, lit `light` (0 to 255), in front of the ball left of `front`. */
function plainArt(light: number, front: number): Art {
  const { width, height } = HAND_ART
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      data[i] = light
      data[i + 1] = light
      data[i + 2] = x < front ? 255 : 0
      data[i + 3] = 255
    }
  return { width, height, data }
}

const FROST = 0xffffffff
const HARBOR = 0xff000000

test("the hand's dots: lit or dark with its light, and on the globe only the fingers in front of it", () => {
  // A 200 px screen in 2 px dots, the ball in the palm filling it: the picture covers all of it.
  const palm = { cx: 100, cy: 100, r: 100 }
  const cell = 10
  const screen: HandScreen = { cols: 100, rows: 100, dot: 2, cell, palm, air: airOf(100, 100, 2, palm), hand: null }
  const withArt = (base: HandScreen, light: number, front: number) => ({ ...base, hand: handDots(100, 100, 2, palm, plainArt(light, front)) })
  const now = handPose(400, { cx: 300, cy: 300, r: 140 }, palm, 1)
  const out = new Uint32Array(100 * 100)
  const onGlobe = (col: number, row: number) => {
    const x = (Math.floor(((col + 0.5) * 2) / cell) + 0.5) * cell - palm.cx
    const y = (Math.floor(((row + 0.5) * 2) / cell) + 0.5) * cell - palm.cy
    return x * x + y * y <= palm.r * palm.r
  }
  // The ball's middle is at x 240 in the picture, which is x 100 on this screen.
  const front = HAND_ART.ball.x

  // The hand's own tone, with no light in the air to show over it.
  const still = { ...screen, air: new Float32Array(100 * 100) }
  for (const light of [255, 0]) {
    paintHand(out, withArt(still, light, front), now)
    let frost = 0
    let drawn = 0
    for (let row = 0; row < 100; row++)
      for (let col = 0; col < 100; col++) {
        const x = (col + 0.5) * 2
        if (Math.abs(x - 100) < 2) continue
        const v = out[row * 100 + col]
        const where = `light ${light}, dot ${col},${row}`
        if (onGlobe(col, row) && x > 100) {
          assert.equal(v, 0, `${where}: a finger behind the globe shows`)
          continue
        }
        assert.ok(v === FROST || v === HARBOR, `${where}: the hand is ${v?.toString(16)}`)
        drawn++
        if (v === FROST) frost++
      }
    // Unlit, the hand is dark. Lit through, most of its dots are, but never all: the lattice shows.
    if (light === 0) assert.equal(frost, 0)
    else assert.ok(frost / drawn > 0.7 && frost / drawn < 0.9, `lit through, ${frost} of ${drawn} dots are lit`)
  }
  // The lit hand is an ordered lattice: no 4 × 4 block of it is solid.
  paintHand(out, withArt(still, 255, 0), now)
  for (let row = 0; row < 100; row += 4)
    for (let col = 0; col < 100; col += 4) {
      if (onGlobe(col, row) || onGlobe(col + 3, row + 3)) continue
      let lit = 0
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (out[(row + j) * 100 + col + i] === FROST) lit++
      assert.ok(lit < 16, `the block at ${col},${row} is solid`)
    }

  // With no picture, only the air: none on the globe, the glow thick round its rim up and to the
  // left, and thin down and to the right, where the hand is.
  paintHand(out, screen, now)
  const rim = { open: 0, openLit: 0, hand: 0, handLit: 0 }
  for (let row = 0; row < 100; row++)
    for (let col = 0; col < 100; col++) {
      const v = out[row * 100 + col]
      const dx = (col + 0.5) * 2 - 100
      const dy = (row + 0.5) * 2 - 100
      if (onGlobe(col, row)) assert.equal(v, 0, `dot ${col},${row}: light on the globe's face`)
      else if (Math.hypot(dx, dy) < 112) {
        const open = dx < 0 && dy < 0
        const hand = dx > 0 && dy > 0
        if (open) rim.open++
        if (hand) rim.hand++
        if (v === FROST && open) rim.openLit++
        if (v === FROST && hand) rim.handLit++
      }
    }
  const open = rim.openLit / rim.open
  const hand = rim.handLit / rim.hand
  assert.ok(open > 0.5, `the open side's glow is ${open}`)
  assert.ok(hand < open / 2, `the hand's side glows ${hand} to the open side's ${open}`)

  // Coming up, the hand is still a whole number of dots short of its place: nothing above it.
  const rising = handPose(400, { cx: 300, cy: 300, r: 140 }, palm, 0.5)
  const short = Math.round(rising.lift / 2)
  assert.ok(short >= 4 && short < 50, `the hand is ${short} dots short`)
  paintHand(out, withArt(still, 255, front), rising)
  for (let row = 0; row < short; row++)
    for (let col = 0; col < 100; col++) assert.equal(out[row * 100 + col], 0, `dot ${col},${row} is above the hand`)
  assert.ok(out.subarray(short * 100, (short + 1) * 100).some((v) => v !== 0), 'the hand starts where it has come up to')

  // Before the hand comes up or the light, nothing.
  paintHand(out, withArt(screen, 255, front), handPose(400, { cx: 300, cy: 300, r: 140 }, palm, 0))
  assert.ok(out.every((v) => v === 0))
})
