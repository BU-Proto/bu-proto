// npm test: the landing's opening takes its caption away, drains its sky into the tile, and the tile lands in the slot after the tagline.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildScene, CAPTION, CELL, DRAIN_STEPS, emptyPose, FLASH, FLIGHT, flightBox, type Layout, pose, SWAP, TILE_CELLS } from './pixelHero.ts'

/** A layout like the page's (see PixelHero.module.css): the seal in the middle of the screen. */
function layoutFor(width: number, height: number): Layout {
  const phone = width < 810
  const cell = phone ? 16 : CELL
  // The seal is fourteen cells across and 0.6546 of that down, in the middle across, and the tile
  // hides behind it. The tagline takes its place in two lines of Inter Light, 1.06 em apart; its
  // second, "build anything", is about 6.1 em across, and the slot after it is 0.075 em on, a cap
  // (0.727 em) a side, on the baseline.
  const font = Math.min(106, width * 0.126)
  const sealW = 14 * cell
  const sealH = sealW * 0.6546
  const cap = font * 0.727
  const lineH = font * 1.06
  const lineW = font * (6.1 + 0.075) + cap
  const pad = phone ? 64 : 72
  const middle = pad + (height - pad - 104) / 2
  const title = { x: (width - sealW) / 2, y: middle - sealH / 2, w: sealW, h: sealH }
  const slot = { x: (width + lineW) / 2 - cap, y: middle + (lineH - cap) / 2, size: cap }
  return { width, height, cell, title, slot }
}

const SIZES = [
  [1440, 900],
  [1000, 640],
  [390, 664],
  [2560, 1440],
] as const

for (const [width, height] of SIZES) {
  test(`${width}×${height}: the tile at home is centred on the seal's box, its width a side`, () => {
    const scene = buildScene(layoutFor(width, height))
    const { home, layout } = scene
    assert.equal(home.size, TILE_CELLS * layout.cell)
    assert.ok(Math.abs(home.size - layout.title.w) < 1e-9)
    assert.ok(Math.abs(home.x + home.size / 2 - (layout.title.x + layout.title.w / 2)) < 1e-9)
    assert.ok(Math.abs(home.y + home.size / 2 - (layout.title.y + layout.title.h / 2)) < 1e-9)
  })

  test(`${width}×${height}: at rest the field stands whole and the tile is hidden`, () => {
    const scene = buildScene(layoutFor(width, height))
    const now = pose(scene, 0, Infinity)
    assert.equal(now.threshold, 1)
    assert.equal(now.at, 1)
  })

  test(`${width}×${height}: at the end the field is gone and the whole tile is in the slot`, () => {
    const scene = buildScene(layoutFor(width, height))
    const now = pose(scene, 1, Infinity)
    assert.equal(now.threshold, 0)
    assert.equal(now.at, 0)
    const { slot } = scene.layout
    assert.ok(Math.abs(now.box.x - slot.x) < 1e-6)
    assert.ok(Math.abs(now.box.size - slot.size) < 1e-6)
    assert.ok(Math.abs(now.box.y - slot.y) < 1e-6)
  })
}

test('the drain ticks in its steps, and the tile fills as the field goes', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const levels: number[] = []
  const shown: number[] = []
  for (let p = 0; p <= 0.6; p += 0.01) {
    const now = pose(scene, p, Infinity)
    levels.push(now.threshold)
    shown.push(1 - now.at)
  }
  assert.ok(new Set(levels).size <= DRAIN_STEPS + 1, `${new Set(levels).size} levels`)
  assert.ok(
    levels.every((n, i) => i === 0 || n <= levels[i - 1]!),
    'never comes back on the way down',
  )
  assert.ok(
    shown.every((n, i) => i === 0 || n >= shown[i - 1]!),
    'the tile only fills',
  )
  assert.equal(levels.at(-1), 0)
  assert.equal(shown.at(-1), 1)
  assert.equal(pose(scene, 0.12, 0).at, 1)
  assert.equal(pose(scene, 0.13, 0).at, (DRAIN_STEPS - 1) / DRAIN_STEPS)
})

test('the line swaps, the tile flies on an arc and lands, in that order', () => {
  const scene = buildScene(layoutFor(1440, 900))
  assert.equal(pose(scene, SWAP - 0.001, 0).swapped, false)
  assert.equal(pose(scene, SWAP, 0).swapped, true)
  assert.deepEqual(pose(scene, 0.6, 0).box, scene.home)
  const mid = pose(scene, 0.725, 0)
  const straight = scene.home.y + (scene.layout.slot.y - scene.home.y) * mid.et
  assert.ok(straight - mid.box.y > 900 * 0.079, 'lifted at the top of the arc')
  assert.equal(pose(scene, 0.849, 0).landed, false)
  assert.equal(pose(scene, 0.85, 0).landed, true)
})

test("the tile's square in flight is the pose's, from home to the slot", () => {
  const scene = buildScene(layoutFor(1440, 900))
  assert.deepEqual(flightBox(scene, 0), scene.home)
  const { slot } = scene.layout
  const end = flightBox(scene, 1)
  assert.ok(Math.abs(end.x - slot.x) < 1e-9 && Math.abs(end.y - slot.y) < 1e-9 && Math.abs(end.size - slot.size) < 1e-9)
  for (let p = 0.55; p <= 0.9; p += 0.01) {
    const now = pose(scene, p, Infinity)
    assert.deepEqual(now.box, flightBox(scene, now.flight))
  }
  assert.equal(pose(scene, FLIGHT[0], Infinity).flight, 0)
  assert.equal(pose(scene, FLIGHT[1], Infinity).flight, 1)
})

test('the tile lands white-hot and cools in ticks, and only once it has landed', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const flashes: number[] = []
  for (let p = 0; p <= 1.0001; p += 0.0025) flashes.push(pose(scene, Math.min(1, p), Infinity).flash)
  const landing = Math.round(FLIGHT[1] / 0.0025)
  assert.ok(flashes.slice(0, landing).every((v) => v === 0), 'nothing before the landing')
  assert.equal(pose(scene, FLIGHT[1], Infinity).flash, 1)
  const after = flashes.slice(landing)
  assert.ok(after.every((v, i) => i === 0 || v <= after[i - 1]!), 'it only cools')
  assert.ok(new Set(after).size <= FLASH.steps + 1, 'a tick, not a fade')
  assert.equal(pose(scene, FLIGHT[1] + FLASH.span + 0.001, Infinity).flash, 0)
  assert.equal(pose(scene, 1, Infinity).flash, 0, 'reduced motion lands it settled')
})

test('on load the field comes up out from the tile, in steps', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const at = (ms: number) => pose(scene, 0, ms).threshold
  assert.equal(at(0), 0)
  assert.ok(at(320) > 0 && at(320) < at(620) && at(620) <= at(900))
  assert.equal(at(360), at(320), 'a tick, not a fade')
  assert.equal(at(900), 1)
})

test('reduced motion is the end: no field, the line swapped, the tile landed, the caption gone', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const now = pose(scene, 1, Infinity)
  assert.equal(now.threshold, 0)
  assert.equal(now.swapped, true)
  assert.equal(now.landed, true)
  assert.equal(now.untyped, 1)
})

test('the caption types in with the field on load, in its steps, and goes as the hold begins', () => {
  const scene = buildScene(layoutFor(1440, 900))
  assert.equal(pose(scene, 0, 0).typed, 0)
  assert.equal(pose(scene, 0, 360).typed, pose(scene, 0, 320).typed, 'a tick, not a fade')
  assert.equal(pose(scene, 0, 900).typed, 1)
  assert.equal(pose(scene, 0, Infinity).untyped, 0)
  assert.ok(pose(scene, CAPTION / 2, Infinity).untyped > 0)
  assert.equal(pose(scene, CAPTION, Infinity).untyped, 1)
})

test('a pose written into one kept object is the same as a new one, and makes nothing new', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const kept = emptyPose()
  const box = kept.box
  for (const p of [0, 0.2, 0.61, 0.7, 0.86, 1]) {
    const into = pose(scene, p, 500, kept)
    assert.equal(into, kept)
    assert.equal(into.box, box)
    assert.deepEqual({ ...into, box: { ...into.box } }, pose(scene, p, 500))
  }
})
