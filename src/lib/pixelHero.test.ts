// npm test: the landing's opening drains its sky into the tile, and the tile lands in the slot.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ACROSS,
  buildScene,
  carve,
  CELL,
  CLEAR,
  compose,
  DRAIN_STEPS,
  driftAt,
  FILL,
  field,
  FLOOR,
  grainOf,
  GROUND,
  horizon,
  horizonLine,
  hueAt,
  LOOSE,
  type Layout,
  pose,
  SEED,
  seedTile,
  SPLIT,
  skyAt,
  sweepLoose,
  SWAP,
  tileOf,
  tileShows,
  WOBBLE,
} from './pixelHero.ts'

/** A layout like the page's (see PixelHero.module.css): the name in the middle of the screen. */
function layoutFor(width: number, height: number): Layout {
  const phone = width < 810
  const cell = phone ? 16 : CELL
  // The pixel face's squares are 75/1400 em, sized to the sky's: one square on a desktop, half on a phone.
  const square = phone ? 4 : CELL / 2
  const font = (square * 1400) / 75
  // "Proto" is 37 of its squares, ten high; the second line adds a square's gap and the slot, ten
  // squares a side. Each line in the middle across; the window is carved round the first's letters,
  // cap top to baseline, as PixelHero measures them.
  const lineW = square * (37 + 1 + 10)
  const lineH = font * 1.12
  const pad = phone ? 64 : 72
  const top = pad + (height - pad - 104 - lineH) / 2
  const cap = square * 10
  const capTop = top + (lineH - cap) / 2
  const title = { x: (width - square * 37) / 2, y: capTop, w: square * 37, h: cap }
  const slot = { x: (width + lineW) / 2 - cap, y: capTop, size: cap }
  return { width, height, cell, title, slot }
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
  assert.deepEqual(shown, [22, 151, 431, 636, 758, 783])
  assert.ok(
    tile.every((cell) => cell.tone !== GROUND),
    'no ground in the tile',
  )
  assert.equal(tile.filter((cell) => tileShows(cell, 1)).length, 0, 'hidden at rest')
})

test('the sky is drawn finer than its layout: a cell splits into SPLIT × SPLIT squares', () => {
  for (const [width, height] of SIZES) {
    const scene = buildScene(layoutFor(width, height))
    const grain = grainOf(scene.layout.cell)
    assert.equal(grain * SPLIT, scene.layout.cell)
    assert.equal(scene.squares.length, Math.ceil(width / grain) * Math.ceil(height / grain))
    assert.ok(scene.squares.every((square) => square.w <= grain && square.h <= grain && square.x % grain === 0 && square.y % grain === 0))
  }
})

test('the sweep runs sky at the top left to lagoon at the bottom right', () => {
  assert.equal(hueAt(0, 0, 60, 40), 0)
  assert.equal(hueAt(59, 39, 60, 40), 3)
  assert.ok([1, 2].includes(hueAt(30, 20, 60, 40)), 'iris and rose meet in the middle')
})

test('the window is ground over the copy and lets go a few cells out', () => {
  const at = carve([{ x: 100, y: 100, w: 200, h: 100 }], CELL, SEED)
  assert.equal(at(150, 150), GROUND)
  // However the clouds lie, its ground reaches no more than a few cells out, and it's gone a few more past that.
  for (let shift = 0; shift < 1440; shift += CELL * 0.7)
    for (let x = 60; x < 340; x += CELL / 2) {
      assert.notEqual(at(x, 200 + CELL * 3.6, shift), GROUND, `at ${x}, the window's ground runs 3.6 cells out`)
      assert.equal(at(x, 200 + CELL * 7, shift), -1, `at ${x}, the window reaches 7 cells out`)
    }
})

test('the sky comes down near the foot of the screen, and never all the way', () => {
  for (const [width, height, cell] of [
    [1440, 900, 22],
    [1440, 880, 22],
    [1000, 640, 22],
    [390, 664, 16],
    [2560, 1440, 22],
  ] as const) {
    const sky = horizon(field(width, height, cell, SEED), cell, horizonLine(height, cell), cell * WOBBLE, SEED)
    let lowest = 0
    for (const spot of sky) if (spot && spot.tone !== GROUND) lowest = Math.max(lowest, spot.y + spot.h)
    assert.ok(lowest <= height - FLOOR * cell, `${height}: down to ${lowest}`)
    assert.ok(lowest >= height - 2 * cell, `${height}: only down to ${lowest}`)
  }
})

for (const [width, height] of SIZES) {
  test(`${width}×${height}: the tile sits on the grid, behind the name, out of the sky`, () => {
    const scene = buildScene(layoutFor(width, height))
    const { home, layout } = scene
    const grain = grainOf(layout.cell)
    // Fourteen layout cells a side, on the sky's grain.
    assert.equal(home.size, 14 * layout.cell)
    assert.equal(home.size, ACROSS * grain)
    assert.equal(home.x % grain, 0)
    assert.equal(home.y % grain, 0)
    assert.ok(Math.abs(home.x + home.size / 2 - width / 2) <= grain / 2)
    assert.ok(Math.abs(home.y + home.size / 2 - (layout.title.y + layout.title.h / 2)) <= grain / 2)
    const cells = Math.ceil(width / grain) * Math.ceil(height / grain)
    assert.ok(cells - scene.keep.length <= ACROSS * ACROSS)
    assert.ok(scene.order.every((o) => o >= 0 && o <= 1))
  })

  test(`${width}×${height}: at rest the sky stands and the tile hides in the window`, () => {
    const scene = buildScene(layoutFor(width, height))
    const sky = skyAt(scene, 0)
    const frame = compose(scene, sky, pose(scene, 0, Infinity))
    assert.ok(rects(frame.sky) > 100)
    // Whatever of the tile shows at rest wears the sky under it, never its own colours.
    for (const [fill, list] of frame.tile) {
      for (let i = 0; i < list.length; i += 4) {
        const grain = grainOf(scene.layout.cell)
        const k = Math.round((list[i + 1]! - scene.home.y) / grain) * ACROSS + Math.round((list[i]! - scene.home.x) / grain)
        const under = sky.camo[k]!
        assert.equal(fill, under.hue * 5 + under.tone)
      }
    }
  })

  test(`${width}×${height}: the window stays clear of the name however the clouds lie`, () => {
    const scene = buildScene(layoutFor(width, height))
    const { cell, title } = scene.layout
    for (let shift = 0; shift < width; shift += cell * 0.7)
      for (let y = title.y - CLEAR * cell; y <= title.y + title.h + CLEAR * cell; y += cell / 2)
        for (let x = title.x - CLEAR * cell; x <= title.x + title.w + CLEAR * cell; x += cell / 2) {
          const d = Math.hypot(Math.max(title.x - x, 0, x - title.x - title.w), Math.max(title.y - y, 0, y - title.y - title.h))
          if (d <= CLEAR * cell) assert.equal(scene.carve(x, y, shift), GROUND)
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

test('at rest the tile drifts with the clouds: what it wears is the sky under it at that moment', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const worn = (ms: number) =>
    skyAt(scene, driftAt(1440, ms))
      .camo.map((c) => (c ? c.hue * 5 + c.tone : -1))
      .join()
  const seen = new Set([0, 1000, 2000, 3000, 4000, 5000].map(worn))
  assert.ok(seen.size > 1, 'the cells over the tile never change')
})

/** The sizes of the patches of shown cells in a sky, cells touching at a corner counting as one. */
function patches(scene: ReturnType<typeof buildScene>, shift: number) {
  const { width, height, cell } = scene.layout
  const cols = Math.ceil(width / grainOf(cell))
  const rows = Math.ceil(height / grainOf(cell))
  const sky = skyAt(scene, shift)
  const on = new Uint8Array(cols * rows)
  scene.keep.forEach((i, k) => (on[i] = sky.cells[k] && sky.cells[k]!.tone !== GROUND ? 1 : 0))
  scene.under.forEach((i, k) => i >= 0 && (on[i] = sky.camo[k] && sky.camo[k]!.tone !== GROUND ? 1 : 0))
  const sizes: number[] = []
  const seen = new Uint8Array(on.length)
  for (let s = 0; s < on.length; s++) {
    if (!on[s] || seen[s]) continue
    seen[s] = 1
    const patch = [s]
    for (let n = 0; n < patch.length; n++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const c = (patch[n]! % cols) + dx
          const r = Math.floor(patch[n]! / cols) + dy
          const i = r * cols + c
          if (c >= 0 && r >= 0 && c < cols && r < rows && on[i] && !seen[i]) {
            seen[i] = 1
            patch.push(i)
          }
        }
    sizes.push(patch.length)
  }
  return sizes
}

for (const [width, height] of SIZES)
  test(`${width}×${height}: no stray pixels: every patch of sky is bigger than LOOSE cells, however the clouds lie`, () => {
    const scene = buildScene(layoutFor(width, height))
    for (let shift = 0; shift < width * 2; shift += width / 23) {
      const sizes = patches(scene, shift)
      assert.ok(sizes.length > 0)
      assert.ok(Math.min(...sizes) > LOOSE, `a patch of ${Math.min(...sizes)} at shift ${shift}`)
    }
  })

test('sweeping loose cells leaves a long thin cloud whole', () => {
  const long = LOOSE + 2
  const row = (tone: number) => Array.from({ length: long }, (_, x) => ({ x, y: 0, w: 1, h: 1, tone }))
  const line = [...row(0), ...row(GROUND).map((s) => ({ ...s, y: 1 }))]
  assert.equal(sweepLoose([...line], long, 2).filter((s) => s && s.tone !== GROUND).length, long)
  const dot = [...row(GROUND), ...row(GROUND).map((s) => ({ ...s, y: 1 }))]
  dot[long + 2] = { x: 2, y: 1, w: 1, h: 1, tone: 1 }
  assert.equal(sweepLoose([...dot], long, 2).filter((s) => s && s.tone !== GROUND).length, 0)
})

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
})

for (const [width, height] of SIZES) {
  test(`${width}×${height}: round the window the sky's own holes fill in, so the window is the harbor by the name`, () => {
    const scene = buildScene(layoutFor(width, height))
    const { title, cell } = scene.layout
    const plain = { ...scene, pull: new Float32Array(scene.pull.length) }
    const from = (c: { x: number; y: number; w: number; h: number }) => {
      const x = c.x + c.w / 2
      const y = c.y + c.h / 2
      return Math.hypot(Math.max(title.x - x, 0, x - title.x - title.w), Math.max(title.y - y, 0, y - title.y - title.h)) / cell
    }
    // Just past the window's reach, out to FILL.near and a little more: the share that's harbor of the sky's own.
    const near = [0, 0]
    const nearPlain = [0, 0]
    for (let t = 0; t < 30; t++) {
      const shift = driftAt(width, t * 1300)
      // A sky holds only until the next is made, so this one's tones are read off before the next.
      const sky = skyAt(scene, shift).cells.map((c) => (c ? { ...c } : null))
      const was = skyAt(plain, shift).cells.map((c) => (c ? c.tone : -1))
      sky.forEach((c, k) => {
        if (!c || c.y + c.h / 2 > height * 0.8 || scene.carve(c.x + c.w / 2, c.y + c.h / 2, shift) !== -1) return
        const d = from(c)
        // Far from the name, the sky is its own.
        if (d >= FILL.far) assert.equal(c.tone, was[k], `${d.toFixed(1)} cells out, the sky changed`)
        if (d > FILL.near + 4) return
        near[0] += c.tone === GROUND ? 1 : 0
        near[1]++
        nearPlain[0] += was[k] === GROUND ? 1 : 0
        nearPlain[1]++
      })
    }
    const share = near[0]! / near[1]!
    const plainShare = nearPlain[0]! / nearPlain[1]!
    assert.ok(
      share < 0.07 && share < plainShare * 0.45,
      `by the name, ${share.toFixed(3)} of the sky is its own harbor, ${plainShare.toFixed(3)} unfilled`,
    )
  })
}
