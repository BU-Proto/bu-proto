// npm test: the hand at the end of the globe's story, from the globe coming down into it to the
// dots it's drawn in.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Disc, frameOf, globePose, gridOf, type GlobeLayout, planStops, viewOf } from './pixelGlobe.ts'
import {
  type Art,
  embersOf,
  HAND_ART,
  HAND_BONES,
  HAND_TURN,
  handLayout,
  handPose,
  handTurns,
  paintHand,
  prepareArt,
  specksOf,
  type HandPose,
  type HandScreen,
} from './pixelHand.ts'
import { hash3, HUES, radialOrder } from './pixelHero.ts'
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

test('the picture: whole dots, the whole hand on the screen under the bar, filling the height where it can', () => {
  const { ball, hand, height: ah, pad } = HAND_ART
  const frame = ah - pad
  for (const [w, h, top] of [...SCREENS, [2560, 1080, 112], [3440, 1440, 112], [1024, 640, 96]] as const)
    for (const dpr of [1, 2, 3]) {
      const at = handLayout(w, h, top, dpr)
      const where = `${w}x${h}@${dpr}`
      assert.ok(Number.isInteger(at.px) && at.px >= 1, `${where}: a dot is ${at.px} device px`)
      assert.equal(at.dot, at.px / dpr)
      assert.ok(Number.isInteger(at.x) && Number.isInteger(at.y), `${where}: the picture is off the dots' grid`)
      assert.ok((at.x + hand.left) * at.dot >= 0 && (at.x + hand.right) * at.dot <= w, `${where}: the hand runs off the side`)
      assert.ok((at.y + hand.top) * at.dot >= top, `${where}: the hand is under the bar`)
      assert.ok((at.y + hand.bottom) * at.dot <= h, `${where}: the hand runs off the foot`)
      assert.ok(Math.abs(at.palm.cx - (at.x + ball.x) * at.dot) < 1e-9 && Math.abs(at.palm.cy - (at.y + ball.y) * at.dot) < 1e-9)
      assert.ok(Math.abs(at.palm.r - ball.r * at.dot) < 1e-9)
      // On a screen wider than tall, the reference fills its height, as it fills its own frame.
      if (w >= h * 1.25)
        assert.ok(at.y * at.dot <= 0 && (at.y + frame) * at.dot >= h, `${where}: the picture is short of the screen's height`)
      // The globe is the reference's whole ball, the size it is, and big enough to read.
      assert.ok(at.palm.r >= 54, `${where}: the globe in the palm is ${at.palm.r}px`)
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

/** The 4 × 4 ordered dither, as the reference has it: the usual matrix, a row out of step. */
const MATRIX = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
]
const rankAt = (x: number, y: number) => MATRIX[(y + 1) % 4]![x % 4]!

/**
 * A picture the size of the real one, traced from dots `on(x, y)` the way the real one is: each
 * pixel's tone just over its dot's threshold where the dot is lit, just under it where it isn't.
 * The hand fills the box `hand`; the air is everywhere else, the rows over the reference's frame
 * included.
 */
function tracedArt(on: (x: number, y: number) => boolean, hand: { x0: number; y0: number; x1: number; y1: number }): Art {
  const { width, height } = HAND_ART
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const edge = Math.floor(((rankAt(x, y) + 0.5) / 16) * 255)
      const tone = on(x, y) ? edge + 1 : edge
      const isHand = x >= hand.x0 && x < hand.x1 && y >= hand.y0 && y < hand.y1
      data[i] = isHand ? tone : 0
      data[i + 1] = isHand ? 0 : tone
      data[i + 2] = isHand ? 255 : 0
      data[i + 3] = 255
    }
  return { width, height, data }
}

const HARBOR = 0xff000000
/** A hue's light as the pixel a canvas would hold, read back as one word. */
const lightOf = (hue: number) => {
  const hex = HUES[hue]!.light
  const bytes = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
  return new Uint32Array(new Uint8ClampedArray([...bytes, 255]).buffer)[0]!
}
const LIGHTS = HUES.map((_, hue) => lightOf(hue))
const isLit = (v: number) => LIGHTS.includes(v)

test("in the palm at full light, the picture's own dots come back in the globe's colours, and none on the globe", () => {
  const { width: aw, height: ah, pad, ball } = HAND_ART
  // The screen a dot to a CSS px, the picture's frame at its corner, so a dot is the picture's own.
  const layout = { px: 1, dot: 1, x: 0, y: 0, palm: { cx: ball.x, cy: ball.y, r: ball.r } }
  const cell = 1
  const cols = aw + 40
  const rows = ah - pad + 40
  const field = gridOf(cols, rows, cell)
  const screen: HandScreen = { cols, rows, dot: 1, cell, field, layout }
  // A lit dot is the light of the hue the globe's cell under it has.
  const litAt = (col: number, row: number) => LIGHTS[field.hues[row * field.cols + col]!]
  const rest = { cx: 600, cy: 40, r: 60 }
  // Held still, so the picture is the reference's own.
  const pose = (p: number): HandPose => ({ ...handPose(rows, rest, layout.palm, p), open: 0, live: 0 })
  const onGlobe = (col: number, row: number, disc = layout.palm) =>
    (col + 0.5 - disc.cx) ** 2 + (row + 0.5 - disc.cy) ** 2 <= disc.r * disc.r
  const box = { x0: 120, y0: pad + 120, x1: 360, y1: pad + 230 }
  const isHand = (col: number, row: number) => col >= box.x0 && col < box.x1 && row + pad >= box.y0 && row + pad < box.y1
  const on = (x: number, y: number) => hash3(x, y, 9) < 0.45
  const art = prepareArt(tracedArt(on, box))
  const out = new Uint32Array(cols * rows)

  paintHand(out, screen, art, pose(1))
  let stars = 0
  const hues = new Set<number>()
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const v = out[row * cols + col]
      const where = `dot ${col},${row}`
      if (onGlobe(col, row)) {
        assert.equal(v, 0, `${where}: drawn on the globe's face`)
        continue
      }
      if (col >= aw || row >= ah - pad) {
        if (v !== 0) {
          assert.equal(v, litAt(col, row), `${where}: a star not in the globe's colour there`)
          stars++
        }
        continue
      }
      const want = on(col, row + pad)
      if (want) hues.add(field.hues[row * field.cols + col]!)
      if (isHand(col, row)) assert.equal(v, want ? litAt(col, row) : HARBOR, `${where}: the hand's dot isn't the picture's`)
      else assert.equal(v, want ? litAt(col, row) : 0, `${where}: the air's dot isn't the picture's`)
    }
  // The picture spans the sweep, so its dots come in more than one of the globe's colours.
  assert.ok(hues.size >= 3, `the picture's dots are in ${hues.size} hues`)
  // Past the picture, only a few stars.
  const past = cols * rows - aw * (ah - pad)
  assert.ok(stars > 0 && stars / past < 0.01, `past the picture, ${stars} of ${past} dots are lit`)

  // Dimmer, fewer dots, and only ones lit at full light.
  const full = out.slice()
  paintHand(out, screen, art, { ...pose(1), light: 0.5 })
  let dim = 0
  let bright = 0
  for (let k = 0; k < out.length; k++) {
    if (isLit(full[k]!)) bright++
    if (!isLit(out[k]!)) continue
    dim++
    const col = k % cols
    const row = Math.floor(k / cols)
    if (col < aw && row < ah - pad) assert.equal(full[k], out[k], `dot ${col},${row} is lit dim but not bright`)
  }
  assert.ok(dim > 0 && dim < bright * 0.8, `${dim} dots lit dim, ${bright} bright`)
  // Unlit, the hand is a dark shape and there's no light anywhere.
  paintHand(out, screen, art, { ...pose(1), light: 0 })
  assert.ok(!out.some(isLit))
  assert.ok(out.includes(HARBOR))

  // Coming up, the hand is still a whole number of dots short of its place: none of it above that.
  const rising = pose(0.5)
  const short = Math.round(rising.lift)
  assert.ok(short >= 4 && short < 100, `the hand is ${short} dots short`)
  paintHand(out, screen, art, { ...rising, light: 0 })
  const first = box.y0 - pad + short
  for (let row = 0; row < first; row++)
    for (let col = 0; col < cols; col++) assert.notEqual(out[row * cols + col], HARBOR, `dot ${col},${row} is above the hand`)
  assert.ok(out.subarray(first * cols, (first + 1) * cols).includes(HARBOR), 'the hand starts where it has come up to')

  // With no picture yet, only stars, never on the globe.
  paintHand(out, screen, null, pose(1))
  for (let k = 0; k < out.length; k++) {
    if (out[k] === 0) continue
    assert.equal(out[k], litAt(k % cols, Math.floor(k / cols)))
    assert.ok(!onGlobe(k % cols, Math.floor(k / cols)), 'a star on the globe')
  }

  // Before the hand comes up or the light, nothing.
  paintHand(out, screen, art, pose(0))
  assert.ok(out.every((v) => v === 0))
})

/** The screen for the living hand's tests: a dot to a CSS px, the picture's frame at its corner. */
function screenOf() {
  const { width: aw, height: ah, pad, ball } = HAND_ART
  const layout = { px: 1, dot: 1, x: 0, y: 0, palm: { cx: ball.x, cy: ball.y, r: ball.r } }
  const cols = aw + 40
  const rows = ah - pad + 40
  const screen: HandScreen = { cols, rows, dot: 1, cell: 1, field: gridOf(cols, rows, 1), layout }
  const pose = (open: number, live: number): HandPose => ({
    ...handPose(rows, { cx: 600, cy: 40, r: 60 }, layout.palm, 1),
    open,
    live,
  })
  const onGlobe = (k: number) => {
    const col = k % cols
    const row = Math.floor(k / cols)
    return (col + 0.5 - ball.x) ** 2 + (row + 0.5 - ball.y) ** 2 <= ball.r * ball.r
  }
  return { screen, cols, rows, pose, onGlobe }
}

/** A picture with `hand`, `air` and where the hand is given pixel by pixel, in the picture's own pixels. */
function artOf(at: (x: number, y: number) => { hand?: number; air?: number; isHand?: boolean }): Art {
  const { width, height } = HAND_ART
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = at(x, y)
      const i = (y * width + x) * 4
      data[i] = Math.round((v.hand ?? 0) * 255)
      data[i + 1] = Math.round((v.air ?? 0) * 255)
      data[i + 2] = v.isHand ? 255 : 0
      data[i + 3] = 255
    }
  return { width, height, data }
}

test('the parts of the hand bend at their joints, the way and as far as they turn, and nothing else moves', () => {
  const { pad } = HAND_ART
  const { screen, cols, pose } = screenOf()
  // A dark hand with a bright bar across the thumb, near its tip, and a bright patch on the palm.
  const { joint, tip } = HAND_BONES[0]
  const bar = { x: tip.x + (joint.x - tip.x) * 0.2, y: tip.y + pad + (joint.y - tip.y) * 0.2 }
  const inBar = (x: number, y: number) => Math.abs(x + 0.5 - bar.x) <= 6 && Math.abs(y + 0.5 - bar.y) <= 3
  const inPalm = (x: number, y: number) => x >= 330 && x < 350 && y >= pad + 230 && y < pad + 245
  const thumb = (x: number, y: number) => x >= 260 && x < 340 && y >= pad + 80 && y < pad + 190
  const art = prepareArt(
    artOf((x, y) => ({ isHand: x >= 240 && x < 360 && y >= pad + 70 && y < pad + 250, hand: inBar(x, y) || inPalm(x, y) ? 1 : 0 })),
    artOf((x, y) => ({ hand: thumb(x, y) ? 1 : 0 })),
  )
  const lit = (out: Uint32Array, inside: (col: number, row: number) => boolean) => {
    let n = 0
    let sx = 0
    let sy = 0
    for (let k = 0; k < out.length; k++) {
      const col = k % cols
      const row = Math.floor(k / cols)
      if (out[k] === 0 || out[k] === 0xff000000 || !inside(col, row)) continue
      n++
      sx += col + 0.5
      sy += row + pad + 0.5
    }
    return { n, x: sx / n, y: sy / n }
  }
  const near = (col: number, row: number) => Math.abs(col + 0.5 - bar.x) < 20 && Math.abs(row + pad + 0.5 - bar.y) < 20
  const palm = (col: number, row: number) => inPalm(col, row + pad)
  const still = new Uint32Array(screen.cols * screen.rows)
  paintHand(still, screen, art, pose(0, 0), 0)
  const at = lit(still, near)
  assert.ok(Math.abs(at.x - bar.x) < 0.6 && Math.abs(at.y - bar.y) < 0.6, 'held still, the bar is where it was')

  // Open, the thumb turns away from the globe about its joint, the bar with it.
  const open = pose(1, 0)
  const [turn] = handTurns(open, 0)
  const out = new Uint32Array(still.length)
  paintHand(out, screen, art, open, 0)
  const moved = lit(out, near)
  const vx = at.x - joint.x
  const vy = at.y - (joint.y + pad)
  const want = { x: joint.x + vx * Math.cos(turn!) - vy * Math.sin(turn!), y: joint.y + pad + vx * Math.sin(turn!) + vy * Math.cos(turn!) }
  const far = Math.hypot(want.x - at.x, want.y - at.y)
  assert.ok(far > 8 && far < 20, `the thumb's tip moves ${far} dots open`)
  // Within a dot or so: a part turns by whole dots, in two shears, which squash it a little, a
  // dot at most this far out at this turn.
  assert.ok(Math.hypot(moved.x - want.x, moved.y - want.y) < 1.5, `the bar is at ${moved.x},${moved.y}, not ${want.x},${want.y}`)
  const ball = { x: HAND_ART.ball.x, y: HAND_ART.ball.y + pad }
  assert.ok(
    Math.hypot(moved.x - ball.x, moved.y - ball.y) > Math.hypot(at.x - ball.x, at.y - ball.y),
    'open, the thumb goes toward the globe',
  )
  // The palm, which no part moves, stays dot for dot.
  const a = lit(still, palm)
  const b = lit(out, palm)
  assert.ok(a.n > 100 && a.n === b.n && a.x === b.x && a.y === b.y, 'the palm moved')
  // Closed and alive, it sways round where it was, never far.
  for (let t = 0; t < 12; t += 0.37) {
    const [sway] = handTurns(pose(0, 1), t)
    assert.ok(Math.abs(sway!) <= ((2.4 + 4) * Math.PI) / 180 + 1e-9, `the thumb sways ${sway} at ${t}s`)
  }
  assert.ok(new Set([0, 1, 2, 3, 4, 5].map((t) => handTurns(pose(0, 1), t)[1]!.toFixed(4))).size > 4, 'the index finger holds still')
  // And it moves enough to see: alive, each part's turn spans degrees, not a fraction of one.
  for (let b = 0; b < 3; b++) {
    const turns = Array.from({ length: 240 }, (_, n) => (handTurns(pose(0, 1), n / 12)[b]! * 180) / Math.PI)
    assert.ok(Math.max(...turns) - Math.min(...turns) > 5, `part ${b} turns over ${Math.max(...turns) - Math.min(...turns)} degrees alive`)
  }
})

test('a turning part carries its own dots, each once: none doubled, none lost', () => {
  const { pad } = HAND_ART
  const { screen, pose } = screenOf()
  // A dark hand right of the globe, the thumb's part of it sprinkled with lit dots, each its own.
  const seam = pad + 185
  const inPart = (x: number, y: number) => x >= 270 && x < 345 && y >= pad + 90 && y < seam
  const isHand = (x: number, y: number) => x >= 260 && x < 360 && y >= pad + 80 && y < pad + 250
  // Stiff, the whole part takes the whole turn. Hinged, it takes none of it at its seam and the
  // whole of it ten dots up, so near the seam it stretches on one side and squeezes on the other.
  const ramp = (y: number) => {
    const t = Math.min(1, Math.max(0, (seam - y) / 10))
    return Math.max(t * t * (3 - 2 * t), 1 / 255)
  }
  for (const [rigged, take, give] of [
    ['stiff', () => 1, 0],
    ['hinged', ramp, 0.05],
  ] as const) {
    const rig = artOf((x, y) => ({ hand: inPart(x, y) ? take(y) : 0 }))
    const art = prepareArt(
      artOf((x, y) => ({ isHand: isHand(x, y), hand: inPart(x, y) && hash3(x, y, 9) < 0.3 ? 1 : 0 })),
      rig,
    )
    // The same hand with no dots lit, to tell the hand's dots from the light's, which comes alive too.
    const blank = prepareArt(
      artOf((x, y) => ({ isHand: isHand(x, y) })),
      rig,
    )
    const count = (out: Uint32Array) => out.reduce((n, v) => n + (v !== 0 && v !== 0xff000000 ? 1 : 0), 0)
    const lit = (out: Uint32Array, open: number, live: number, t: number) => {
      const none = new Uint32Array(out.length)
      paintHand(none, screen, blank, pose(open, live), t)
      return count(out) - count(none)
    }
    const still = new Uint32Array(screen.cols * screen.rows)
    paintHand(still, screen, art, pose(0, 0), 0)
    const was = lit(still, 0, 0, 0)
    for (const [open, live, t] of [
      [1, 0, 0],
      [0.5, 0, 0],
      [0, 1, 1.3],
      [0, 1, 3.95],
      [0, 1, 6.1],
    ] as const) {
      const out = new Uint32Array(still.length)
      paintHand(out, screen, art, pose(open, live), t)
      const at = `${rigged}, open ${open}, alive ${live} at ${t}s`
      assert.notDeepEqual(out, still, `${at}: the thumb didn't turn`)
      // Stiff, every dot comes through once. Hinged, the seam may give a few dots more or fewer as it stretches.
      const is = lit(out, open, live, t)
      assert.ok(Math.abs(is - was) <= give * was, `${at}: the thumb's dots doubled or lost: ${is} lit, ${was} held still`)
    }
  }
})

test('near its seam a part bends out of the palm and never tears from it; held still, it is the picture', () => {
  const { pad } = HAND_ART
  const { screen, cols, pose } = screenOf()
  // A hand lit all over, its top the thumb, growing out of the palm along a seam across it: the
  // thumb takes none of its turn at the seam and the whole of it ten dots up.
  const seam = pad + 190
  const inHand = (x: number, y: number) => x >= 250 && x < 370 && y >= pad + 120 && y < pad + 240
  const take = (y: number) => {
    const t = Math.min(1, Math.max(0, (seam - y) / 10))
    return t * t * (3 - 2 * t)
  }
  const hinged = prepareArt(
    artOf((x, y) => ({ isHand: inHand(x, y), hand: inHand(x, y) ? 1 : 0 })),
    artOf((x, y) => ({ hand: inHand(x, y) && y < seam ? Math.max(take(y), 1 / 255) : 0 })),
  )
  const across = (out: Uint32Array) => {
    let dark = 0
    for (let row = 180; row < 200; row++)
      for (let col = 270; col < 350; col++) if (out[row * cols + col] === 0 || out[row * cols + col] === 0xff000000) dark++
    return dark
  }
  for (const [open, live, t] of [
    [1, 0, 0],
    [0, 1, 3.95],
    [0, 1, 1.3],
  ] as const) {
    const out = new Uint32Array(screen.cols * screen.rows)
    paintHand(out, screen, hinged, pose(open, live), t)
    assert.equal(across(out), 0, `open ${open}, alive ${live} at ${t}s: the thumb tears from the palm`)
  }
  // Without the bend at the seam it would tear: the test sees a tear.
  const stiff = prepareArt(
    artOf((x, y) => ({ isHand: inHand(x, y), hand: inHand(x, y) ? 1 : 0 })),
    artOf((x, y) => ({ hand: inHand(x, y) && y < seam ? 1 : 0 })),
  )
  const torn = new Uint32Array(screen.cols * screen.rows)
  paintHand(torn, screen, stiff, pose(1, 0), 0)
  assert.ok(across(torn) > 20, 'a stiff thumb should tear')
  // Held still, every dot, those at the seam too, is the picture's.
  const grain = prepareArt(
    artOf((x, y) => ({ isHand: inHand(x, y), hand: inHand(x, y) ? hash3(x, y, 4) : 0 })),
    artOf((x, y) => ({ hand: inHand(x, y) && y < seam ? Math.max(take(y), 1 / 255) : 0 })),
  )
  const plain = prepareArt(artOf((x, y) => ({ isHand: inHand(x, y), hand: inHand(x, y) ? hash3(x, y, 4) : 0 })))
  const a = new Uint32Array(screen.cols * screen.rows)
  const b = new Uint32Array(screen.cols * screen.rows)
  paintHand(a, screen, grain, pose(0, 0), 0)
  paintHand(b, screen, plain, pose(0, 0), 0)
  assert.deepEqual(a, b)
})

test('alive, the hand and the light move a little each frame, flow out, and never onto the globe', () => {
  const { pad, ball } = HAND_ART
  const { screen, cols, pose, onGlobe } = screenOf()
  // The light only off the globe's right side, grainy as the reference's spray is; the hand a
  // patch of grain under it, rigged as the fingers.
  const art = prepareArt(
    artOf((x, y) => {
      const d = Math.hypot(x + 0.5 - ball.x, y + 0.5 - ball.y - pad)
      const isHand = x >= 120 && x < 220 && y >= pad + 170 && y < pad + 240
      const glow = d > ball.r && x > ball.x + 20 ? Math.max(0, 0.9 - (d - ball.r) / 60) : 0
      return { isHand, hand: isHand && hash3(x, y, 3) < 0.06 ? 1 : 0, air: glow * (hash3(x >> 1, y >> 1, 5) < 0.5 ? 1 : 0.15) }
    }),
    artOf((x, y) => ({ air: x >= 110 && x < 230 && y >= pad + 160 && y < pad + 250 ? 1 : 0 })),
  )
  const still = new Uint32Array(screen.cols * screen.rows)
  paintHand(still, screen, art, pose(0, 0), 0)
  const count = (out: Uint32Array) => out.reduce((n, v) => n + (v !== 0 && v !== 0xff000000 ? 1 : 0), 0)
  const calm = count(still)
  // Where the hand can go, and where its dots are clear of the globe's edge and the light.
  const handWay = (k: number) => {
    const col = k % cols
    const row = Math.floor(k / cols) + pad
    return col >= 90 && col < 250 && row >= pad + 140 && row < pad + 270
  }
  const clear = (k: number) => {
    const col = k % cols
    const row = Math.floor(k / cols)
    return handWay(k) && col < 160 && Math.hypot(col + 0.5 - ball.x, row + 0.5 - ball.y) > ball.r + 16
  }
  const lights = (out: Uint32Array, k: number) => out[k] !== 0 && out[k] !== 0xff000000
  let last: Uint32Array | null = null
  let changed = 0
  for (let frame = 0; frame < 24 * 6; frame += 5) {
    const out = new Uint32Array(still.length)
    paintHand(out, screen, art, pose(0, 1), frame / 24)
    for (let k = 0; k < out.length; k++)
      if (out[k] !== 0) assert.ok(!onGlobe(k), `frame ${frame}: dot ${k % cols},${Math.floor(k / cols)} on the globe`)
    const n = count(out)
    assert.ok(n > calm * 0.8 && n < calm * 1.6, `frame ${frame}: ${n} dots lit, ${calm} still`)
    // The next frame, a 24th of a second on: the light nearly the same, and each of the hand's dots
    // a dot at most from where it was.
    const next = new Uint32Array(still.length)
    paintHand(next, screen, art, pose(0, 1), (frame + 1) / 24)
    let differ = 0
    let light = 0
    for (let k = 0; k < out.length; k++) {
      if (handWay(k)) continue
      if (lights(out, k)) light++
      if (out[k] !== next[k]) differ++
    }
    assert.ok(differ < light * 0.12, `frame ${frame}: ${differ} of ${light} dots of light change in a 24th of a second`)
    for (let k = 0; k < out.length; k++) {
      if (!clear(k) || !lights(next, k)) continue
      let was = false
      for (let dy = -1; dy <= 1 && !was; dy++) for (let dx = -1; dx <= 1 && !was; dx++) was = lights(out, k + dy * cols + dx)
      assert.ok(was, `frame ${frame}: the hand's dot at ${k % cols},${Math.floor(k / cols)} jumps`)
    }
    if (last) for (let k = 0; k < out.length; k++) if (out[k] !== last[k]) changed++
    last = out
  }
  assert.ok(changed > calm, 'the hand and the light hold still')

  // An atmosphere at the globe's edge, all round it, even where the picture has no light.
  const out = new Uint32Array(still.length)
  paintHand(out, screen, art, pose(0, 1), 1.5)
  let rim = 0
  let rimStill = 0
  let left = 0
  for (let k = 0; k < out.length; k++) {
    const col = k % cols
    const row = Math.floor(k / cols)
    const d = Math.hypot(col + 0.5 - ball.x, row + 0.5 - ball.y) - ball.r
    if (d < 0 || d > 2 || onGlobe(k)) continue
    if (out[k] !== 0) rim++
    if (still[k] !== 0) rimStill++
    if (out[k] !== 0 && col + 0.5 < ball.x - ball.r * 0.5) left++
  }
  assert.ok(rim > rimStill + 40 && left > 10, `${rim} dots lit at the globe's edge, ${rimStill} still, ${left} on its dark side`)

  // The embers leave the edge where the light goes, and go on smoothly.
  for (let t = 0.5; t < 6; t += 0.71) {
    const now = embersOf(art, t, 1)
    const then = embersOf(art, t + 1 / 24, 1)
    assert.ok(now.length > 40, `${now.length} embers at ${t}s`)
    for (const e of now) {
      const dx = e.x - ball.x
      const dy = e.y - ball.y - pad
      assert.ok(Math.hypot(dx, dy) > ball.r, 'an ember inside the globe')
      assert.ok(dx > -ball.r * 0.6, `an ember off the globe's dark side at ${Math.round(dx)},${Math.round(dy)}`)
    }
    const kept = then.filter((e) => now.some((f) => Math.hypot(e.x - f.x, e.y - f.y) < 1)).length
    assert.ok(kept > then.length * 0.85, `${kept} of ${then.length} embers go on from where they were`)
  }

  // With the globe's cells bigger than a dot, as on a screen, nothing lands on a cell it covers.
  const coarse = { ...screen, cell: 6, field: gridOf(screen.cols, screen.rows, 6) }
  const covered = (k: number) => {
    const x = (Math.floor((k % cols) / 6) + 0.5) * 6 - ball.x
    const y = (Math.floor(Math.floor(k / cols) / 6) + 0.5) * 6 - ball.y
    return x * x + y * y <= ball.r * ball.r
  }
  for (let t = 0.2; t < 5; t += 0.53) {
    const on = new Uint32Array(still.length)
    paintHand(on, coarse, art, pose(0, 1), t)
    for (let k = 0; k < on.length; k++)
      if (on[k] !== 0) assert.ok(!covered(k), `${t}s: dot ${k % cols},${Math.floor(k / cols)} on the globe's cell`)
  }

  // Still, it's the picture exactly, embers and all gone.
  const again = new Uint32Array(still.length)
  paintHand(again, screen, art, pose(0, 0), 3.3)
  assert.deepEqual(again, still)
})
