// npm test: the landing's opening drains its sky into the tile, and the tile lands in the slot.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ACROSS,
  buildScene,
  carve,
  CELL,
  compose,
  DRAIN_STEPS,
  driftAt,
  field,
  GROUND,
  horizon,
  hueAt,
  type Layout,
  PEEK,
  pose,
  SEED,
  seedTile,
  skyAt,
  SWAP,
  tileOf,
  tileShows,
} from './pixelHero.ts'

/**
 * A layout like the page's (see PixelHero.module.css): the name over its line, centred above the
 * peek, the gap between them wide enough that the tile at home clears the line.
 */
function layoutFor(width: number, height: number): Layout {
  const phone = width < 810
  const cell = phone ? 16 : CELL
  const font = phone ? Math.min(112, Math.max(64, width * 0.26)) : Math.min(280, Math.max(76, width * 0.14))
  const titleW = font * 3.3
  const titleH = font * 1.12
  const bioH = 35
  const gap = Math.max(phone ? 20 : 32, cell * 7 + 16 - font * 0.56)
  const top = (phone ? 64 : 72) + (height - (phone ? 64 : 72) - (PEEK + 24) - (titleH + gap + bioH)) / 2
  const title = { x: (width - titleW) / 2, y: top, w: titleW, h: titleH }
  const bio = { x: (width - Math.min(460, width - 40)) / 2, y: top + titleH + gap, w: Math.min(460, width - 40), h: bioH }
  const cap = font * 0.72
  const slot = { x: title.x + titleW - cap, y: top + (titleH - cap) / 2, size: cap }
  return { width, height, cell, title, bio, slot }
}

const SIZES = [
  [1440, 900],
  [1000, 640],
  [390, 664],
  [2560, 1440],
] as const

const rects = (paint: Map<number, number[]>) => [...paint.values()].reduce((n, list) => n + list.length / 4, 0)

test("the marks' tile is the sky's at four cells a side, tone for tone", () => {
  assert.deepEqual(
    seedTile().map((cell) => cell.tone),
    [0, 0, 2, 3, 1, 3, 3, 0, 2, 1, 1, 1, 3, 3, 3, 2],
  )
})

test('the tile closes in from its edge, step by step, until it is whole', () => {
  const tile = tileOf(ACROSS, SEED)
  const shown: number[] = []
  for (let step = DRAIN_STEPS - 1; step >= 1; step--) shown.push(tile.filter((cell) => tileShows(cell, step / DRAIN_STEPS)).length)
  assert.deepEqual(shown, [7, 39, 110, 159, 186, 196])
  assert.ok(tile.every((cell) => cell.tone !== GROUND), 'no ground in the tile')
  assert.equal(tile.filter((cell) => tileShows(cell, 1)).length, 0, 'hidden at rest')
})

test('the sweep runs sky at the top left to lagoon at the bottom right', () => {
  assert.equal(hueAt(0, 0, 60, 40), 0)
  assert.equal(hueAt(59, 39, 60, 40), 3)
  assert.ok([1, 2].includes(hueAt(30, 20, 60, 40)), 'iris and rose meet in the middle')
})

test('the window is ground over the copy and lets go a few cells out', () => {
  const at = carve([{ x: 100, y: 100, w: 200, h: 100 }], CELL, SEED)
  assert.equal(at(150, 150), GROUND)
  assert.equal(at(150, 100 + 100 + CELL * 12), -1)
})

test('nothing of the sky stands far under its horizon', () => {
  const height = 900
  const cells = horizon(field(1440, height, CELL, SEED), CELL, height - PEEK - CELL, CELL * 3, SEED)
  const lowest = Math.floor((height - PEEK - CELL) / CELL) + 3 + 3
  cells.forEach((cell, i) => {
    if (cell) assert.ok(cell.y / CELL < lowest, `cell ${i} at row ${cell.y / CELL}`)
  })
})

for (const [width, height] of SIZES) {
  test(`${width}×${height}: the tile sits on the grid, behind the name, out of the sky`, () => {
    const scene = buildScene(layoutFor(width, height))
    const { home, layout } = scene
    const { cell } = layout
    assert.equal(home.size, ACROSS * cell)
    assert.equal(home.x % cell, 0)
    assert.equal(home.y % cell, 0)
    assert.ok(Math.abs(home.x + home.size / 2 - width / 2) <= cell / 2)
    assert.ok(Math.abs(home.y + home.size / 2 - (layout.title.y + layout.title.h / 2)) <= cell / 2)
    assert.ok(home.y + home.size <= layout.bio!.y, 'the line under the name stays clear of the tile')
    const cells = Math.ceil(width / cell) * Math.ceil(height / cell)
    assert.ok(cells - scene.keep.length <= ACROSS * ACROSS)
    assert.ok(scene.order.every((o) => o >= 0 && o <= 1))
  })

  test(`${width}×${height}: at rest the sky stands and the tile hides in the window`, () => {
    const scene = buildScene(layoutFor(width, height))
    const frame = compose(scene, skyAt(scene, 0), pose(scene, 0, Infinity))
    assert.ok(rects(frame.sky) > 100)
    // Whatever of the tile shows at rest wears the window's tone where it sits, never its own.
    for (const [fill, list] of frame.tile) {
      for (let i = 0; i < list.length; i += 4) {
        const { cell } = scene.layout
        const k = Math.round((list[i + 1]! - scene.home.y) / cell) * ACROSS + Math.round((list[i]! - scene.home.x) / cell)
        assert.equal(fill, scene.camo[k]!.hue * 5 + scene.camo[k]!.tone)
      }
    }
  })

  test(`${width}×${height}: at the end the sky is gone and the whole tile is in the slot`, () => {
    const scene = buildScene(layoutFor(width, height))
    const now = pose(scene, 1, Infinity)
    const frame = compose(scene, skyAt(scene, driftAt(width, 5000)), now)
    assert.equal(rects(frame.sky), 0)
    assert.equal(rects(frame.tile), ACROSS * ACROSS)
    const { slot } = scene.layout
    assert.ok(Math.abs(now.box.x - slot.x) < 1e-6)
    assert.ok(Math.abs(now.box.size - slot.size) < 1e-6)
    assert.ok(Math.abs(now.box.y - slot.y) < 1e-6)
  })
}

test('the drain ticks in its steps, far corners first', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const sky = skyAt(scene, 0)
  const counts: number[] = []
  for (let p = 0; p <= 0.6; p += 0.01) counts.push(rects(compose(scene, sky, pose(scene, p, Infinity)).sky))
  assert.ok(new Set(counts).size <= DRAIN_STEPS + 1, `${new Set(counts).size} levels`)
  assert.ok(
    counts.every((n, i) => i === 0 || n <= counts[i - 1]!),
    'never comes back on the way down',
  )
  assert.equal(counts.at(-1), 0)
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

test('on load the sky comes up out from the tile, in steps', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const sky = skyAt(scene, 0)
  const at = (ms: number) => rects(compose(scene, sky, pose(scene, 0, ms)).sky)
  assert.equal(at(0), 0)
  assert.ok(at(320) > 0 && at(320) < at(620) && at(620) <= at(900))
  assert.equal(at(360), at(320), 'a tick, not a fade')
})

test('reduced motion is the end: no sky, the line swapped, the tile landed', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const now = pose(scene, 1, Infinity)
  assert.equal(now.threshold, 0)
  assert.equal(now.swapped, true)
  assert.equal(now.landed, true)
  assert.equal(now.out, 1)
  assert.equal(now.bio, 1)
})
