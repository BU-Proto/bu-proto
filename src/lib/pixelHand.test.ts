// npm test: the hand at the end of the globe's story, from the globe coming down into it to the
// dots it's drawn in.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Disc, frameOf, globePose, gridOf, type GlobeLayout, planStops, viewOf } from './pixelGlobe.ts'
import { type Art, HAND_ART, HAND_TURN, handLayout, handPose, paintHand, specksOf, type HandScreen } from './pixelHand.ts'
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
      if (w >= h * 1.25) assert.ok(at.y * at.dot <= 0 && (at.y + frame) * at.dot >= h, `${where}: the picture is short of the screen's height`)
      // A globe that still reads, no bigger than at its rest.
      assert.ok(at.palm.r >= 36 && at.palm.r <= restOf(w, h, top).r, `${where}: the globe in the palm is ${at.palm.r}px`)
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
  const pose = (p: number) => handPose(rows, rest, layout.palm, p)
  const onGlobe = (col: number, row: number, disc = layout.palm) =>
    (col + 0.5 - disc.cx) ** 2 + (row + 0.5 - disc.cy) ** 2 <= disc.r * disc.r
  const box = { x0: 120, y0: pad + 120, x1: 360, y1: pad + 230 }
  const isHand = (col: number, row: number) => col >= box.x0 && col < box.x1 && row + pad >= box.y0 && row + pad < box.y1
  const on = (x: number, y: number) => hash3(x, y, 9) < 0.45
  const art = tracedArt(on, box)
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
