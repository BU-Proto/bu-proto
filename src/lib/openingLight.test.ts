// npm test: the opening's light, printed the field's way. The tile gathers the field's light into
// a square, condenses out of the field as it drains, a dissolve on the night, lands as the
// tagline's full stop with a flash that cools, and gives way to the globe corners first; the
// letters' marks are squares of whole cells that step up the warm ramp and go out; and every mark
// of it is a cell of the field's lattice in one of the print's inks.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INK_NAMES, latticeOf, TILT } from '../dither-field/dither.ts'
import { CLEAR, printCells, printGeometry } from '../dither-field/printLayer.ts'
import {
  arrivalHeat,
  fitMarks,
  fitSquare,
  grainAt,
  letterAt,
  lightImage,
  MARK,
  markCells,
  markState,
  MARKS_MS,
  marksRoom,
  paintMarks,
  paintTile,
  paintTileLayers,
  paintWake,
  TILE,
  tileCover,
  tileLayers,
  tilePicture,
  tileShare,
  TYPE,
  type LightImage,
  type MarkPlace,
  type TileState,
} from './openingLight.ts'
import { buildScene, DRAIN_STEPS, flightBox, pose, type Layout } from './pixelHero.ts'

const DPR = 2
const GRAIN = grainAt(DPR)

/** The page's layout at 1440 × 900 (see pixelHero.test.ts): the seal in the middle, the slot after the tagline. */
const LAYOUT: Layout = {
  width: 1440,
  height: 900,
  cell: 22,
  title: { x: 566, y: 249, w: 308, h: 201.6 },
  slot: { x: 1002.7, y: 451.4, size: 77.1 },
}
const scene = buildScene(LAYOUT)
const picture = tilePicture()

const tileAt = (state: Partial<TileState>, image = lightImage(256 * 256)) => {
  paintTile(image, picture, { box: scene.home, at: 0, fe: 1, turn: 0, flash: 0, seconds: 0, ...state }, GRAIN)
  return image
}

/** Every point's cover, summed. */
const covered = (image: LightImage) => {
  let sum = 0
  for (let k = 0; k < image.width * image.height; k++) sum += image.data[k * 4 + 3]!
  return sum
}

/**
 * Each ink's count over the cells under a picture, printed as the page prints it (printLayer), on a
 * canvas laid just over the picture; and how many cells whose middles are under it are clear.
 */
function printed(image: LightImage, dpr = DPR) {
  const geometry = printGeometry(image.width * image.scale, image.height * image.scale, dpr, image.x, image.y)
  const local = { ...image, x: image.x - geometry.originX, y: image.y - geometry.originY }
  const cells = printCells(local, geometry, new Uint8Array(geometry.across * geometry.down))
  const { col0, row0, across, down, grainPx, fieldDpr } = geometry
  const counts = new Map<string, number>()
  let clear = 0
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const ink = cells[j * across + i]!
      const mu = (col0 + i + 0.5) * grainPx
      const mv = (row0 + j + 0.5) * grainPx
      const x = (mu * Math.cos(TILT) - mv * Math.sin(TILT)) / fieldDpr - geometry.originX - local.x
      const y = (mu * Math.sin(TILT) + mv * Math.cos(TILT)) / fieldDpr - geometry.originY - local.y
      const under = x >= 0 && y >= 0 && x < image.width * image.scale && y < image.height * image.scale
      if (ink === CLEAR) clear += +under
      else counts.set(INK_NAMES[ink]!, (counts.get(INK_NAMES[ink]!) ?? 0) + 1)
    }
  const inked = [...counts.values()].reduce((a, b) => a + b, 0)
  return { counts, clear, inked, share: (name: string) => (counts.get(name) ?? 0) / Math.max(1, inked) }
}

test("the tile's picture is the field's light gathered: red air over its white over its sea, printed to its edges", () => {
  const { size, light, ramp, amount } = picture
  assert.equal(light.length, size * size * 3)
  for (const v of light) assert.ok(v >= 0 && v <= 1, `light ${v}`)
  for (const v of amount) assert.ok(v >= 0 && v <= 1, `amount ${v}`)
  const mean = (row: number, c: number) => {
    let sum = 0
    for (let i = 0; i < size; i++) sum += light[(row * size + i) * 3 + c]!
    return sum / size
  }
  assert.ok(mean(0, 0) > mean(0, 2) + 0.4, 'the top is warm')
  assert.ok(mean(size - 1, 2) > mean(size - 1, 0) + 0.4, 'the foot is cool')
  // Every point at least its ramp's floor: nowhere is it sky.
  for (let k = 0; k < size * size; k++) assert.ok(amount[k]! >= 0.35, `point ${k} at ${amount[k]} on ${ramp[k] ? 'cool' : 'warm'}`)
})

test('the tile lays its points over its square exactly, a point a cell or two', () => {
  const image = lightImage(256 * 256)
  for (const box of [scene.home, LAYOUT.slot, { x: 3.3, y: 7.7, size: 1999 }]) {
    const across = fitSquare(image, box, 1.5)
    assert.equal(image.x, box.x)
    assert.equal(image.y, box.y)
    assert.ok(Math.abs(across * image.scale - box.size) < 1e-9)
    assert.ok(across * across * 4 <= image.data.length)
  }
  tileAt({})
  const home = tileAt({})
  assert.ok(home.scale >= 1.5 && home.scale <= 3, `home ${home.scale}`)
})

test('at rest the tile is hidden; drained, it is whole, every cell of its square inked', () => {
  assert.equal(covered(tileAt({ at: 1 })), 0)
  const whole = tileAt({ at: 0 })
  assert.equal(covered(whole), whole.width * whole.height)
  const { clear } = printed(whole)
  assert.equal(clear, 0)
})

/** The cells a picture inks, printed on a canvas laid over `box`, as a set of their places in its window. */
function inkedCells(image: LightImage, box: { x: number; y: number; size: number }) {
  const geometry = printGeometry(box.size + 8, box.size + 8, DPR, box.x - 4, box.y - 4)
  const local = { ...image, x: image.x - geometry.originX, y: image.y - geometry.originY }
  const cells = printCells(local, geometry, new Uint8Array(geometry.across * geometry.down))
  const inked = new Set<number>()
  for (let k = 0; k < cells.length; k++) if (cells[k] !== CLEAR) inked.add(k)
  return inked
}

test('the tile condenses as a dissolve: each step brings cells in all over it, and a cell once in stays in', () => {
  let last = new Set<number>()
  for (let step = DRAIN_STEPS - 1; step >= 0; step--) {
    const image = tileAt({ at: step / DRAIN_STEPS })
    const inked = inkedCells(image, scene.home)
    for (const k of last) assert.ok(inked.has(k), `step ${step}: a cell went out again`)
    assert.ok(inked.size > last.size, `step ${step}: ${inked.size} after ${last.size}`)
    last = inked
    // Half way, the middle is about as much in as the edge: no ring, no hole.
    const share = tileShare(step / DRAIN_STEPS, 1)
    if (share > 0.4 && share < 0.6) {
      const n = image.width
      let edge = 0
      let middle = 0
      let edges = 0
      let middles = 0
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const d = Math.max(Math.abs((2 * (i + 0.5)) / n - 1), Math.abs((2 * (j + 0.5)) / n - 1))
          const cover = image.data[(j * n + i) * 4 + 3]!
          if (d > 0.85) {
            edge += cover
            edges++
          }
          if (d < 0.3) {
            middle += cover
            middles++
          }
        }
      assert.ok(middle / middles > 0.3, `middle ${middle / middles}`)
      assert.ok(edge / edges >= middle / middles, 'the edge a little ahead')
      assert.ok(edge / edges - middle / middles < 0.35, 'but only a little')
    }
  }
  // Every share's cover only grows with it, everywhere.
  for (const edge of [0, 0.4, 1]) for (let s = 0; s < 1; s += 0.05) assert.ok(tileCover(s + 0.05, edge) >= tileCover(s, edge))
  assert.equal(tileCover(0, 1), 0)
  assert.equal(tileCover(1, 0), 1)
})

test("the night goes from under the tile ahead of it, and each step's newest cells come in hot and cool in ticks", () => {
  const layers = tileLayers()
  const state = { box: scene.home, at: 4 / DRAIN_STEPS, fe: 1, turn: 0, flash: 0, seconds: 0, was: 5 / DRAIN_STEPS, since: 0 }
  paintTileLayers(layers, picture, state, GRAIN)
  const ground = inkedCells(layers.ground, scene.home)
  const fresh = inkedCells(layers.fresh, scene.home)
  const settled = inkedCells(layers.tile, scene.home)
  for (const k of settled) assert.ok(fresh.has(k), 'the settled cells are among the newest layer')
  for (const k of fresh) assert.ok(ground.has(k), "the tile's cells are among the night's")
  assert.ok(ground.size > fresh.size * 1.2, `night ${ground.size}, tile ${fresh.size}`)
  assert.ok(fresh.size > settled.size, 'some cells are new this step')
  // The newest run hotter than the rest: more white among them.
  const white = (image: LightImage) => printed(image).share('white')
  assert.ok(white(layers.fresh) > white(layers.tile) + 0.05, `${white(layers.fresh)} against ${white(layers.tile)}`)
  // In ticks, and then not at all; nor going back up the drain.
  assert.equal(arrivalHeat(0), TILE.arrive)
  assert.equal(arrivalHeat(TILE.tick * 0.5), TILE.arrive)
  assert.ok(arrivalHeat(TILE.tick) < TILE.arrive)
  assert.equal(arrivalHeat(TILE.tick * TILE.cool), 0)
  paintTileLayers(layers, picture, { ...state, since: TILE.tick * TILE.cool }, GRAIN)
  assert.equal(inkedCells(layers.fresh, scene.home).size, 0)
  paintTileLayers(layers, picture, { ...state, was: 3 / DRAIN_STEPS }, GRAIN)
  assert.equal(inkedCells(layers.fresh, scene.home).size, 0)
  // At rest and drained there is no night of its own: the field, or the tile whole.
  paintTileLayers(layers, picture, { ...state, at: 1, was: 1 }, GRAIN)
  assert.equal(covered(layers.ground), 0)
  paintTileLayers(layers, picture, { ...state, at: 0, was: 1 / DRAIN_STEPS, since: 1e6 }, GRAIN)
  assert.equal(covered(layers.ground), 0)
  assert.equal(covered(layers.tile), layers.tile.width * layers.tile.height)
})

test('the tile gives way to the globe corners first, and is gone when the turn is done', () => {
  let last = Infinity
  for (let turn = 0; turn <= 1.0001; turn += 1 / 12) {
    const image = tileAt({ box: LAYOUT.slot, turn })
    const sum = covered(image)
    assert.ok(sum <= last, `turn ${turn.toFixed(2)}`)
    last = sum
    if (turn > 0.1 && turn < 0.9) {
      const n = image.width
      assert.ok(image.data[3]! < image.data[(Math.floor(n / 2) * n + Math.floor(n / 2)) * 4 + 3]!, 'a corner goes before the middle')
    }
  }
  assert.equal(last, 0)
})

test('landed, the flash is white-hot and cools back in its ticks; no ink outside the print, and never magenta', () => {
  const landed = (progress: number) => {
    const now = pose(scene, progress, Infinity)
    const image = tileAt({ box: now.box, at: now.at, flash: now.flash })
    return { now, ...printed(image) }
  }
  const hot = landed(0.85)
  assert.equal(hot.now.flash, 1)
  assert.ok(hot.share('white') > 0.75, `white ${hot.share('white')}`)
  const settled = landed(0.95)
  assert.equal(settled.now.flash, 0)
  assert.ok(settled.share('white') < 0.3, `white ${settled.share('white')}`)
  for (const name of ['red', 'yellow', 'cyan', 'royal']) assert.ok(settled.share(name) > 0.03, `${name} ${settled.share(name)}`)
  for (const progress of [0.3, 0.58, 0.72, 0.85, 0.86, 0.875, 0.95]) {
    const { counts } = landed(progress)
    assert.ok((counts.get('magenta') ?? 0) === 0, `magenta at ${progress}`)
  }
})

test('the wake is behind the tile and only while it flies, longest where it is fastest', () => {
  const wake = lightImage(256 * 256)
  paintWake(wake, picture, scene, 0)
  assert.equal(wake.width * wake.height, 0)
  paintWake(wake, picture, scene, 1)
  assert.equal(wake.width * wake.height, 0)
  const lengths: number[] = []
  for (const flight of [0.05, 0.5, 0.95]) {
    paintWake(wake, picture, scene, flight)
    const box = flightBox(scene, flight)
    let inked = 0
    for (let j = 0; j < wake.height; j++)
      for (let i = 0; i < wake.width; i++) {
        const cover = wake.data[(j * wake.width + i) * 4 + 3]!
        if (cover <= 0) continue
        inked += cover
        const x = wake.x + (i + 0.5) * wake.scale
        const y = wake.y + (j + 0.5) * wake.scale
        assert.ok(x < box.x || y < box.y || x >= box.x + box.size || y >= box.y + box.size, 'never under the tile')
      }
    lengths.push(inked)
  }
  assert.ok(lengths[1]! > lengths[0]! && lengths[1]! > lengths[2]!, lengths.join(' '))
})

test("the marks keep the stylesheet's time: in as their letter is due, up the warm ramp as it lands, out after", () => {
  assert.equal(letterAt(0), TYPE.delay)
  assert.equal(letterAt(1), TYPE.delay + TYPE.span)
  assert.equal(MARKS_MS, TYPE.delay + TYPE.span + TYPE.word)
  const whole = 7
  const at = (p: number) => ({ ...markState(0.5, letterAt(0.5) + p * TYPE.word, whole) })
  assert.equal(at(-0.01).cells, 0)
  // Coming in: growing to its whole side and stepping up the ramp at each of the letter's ticks.
  const rising = [0.05, 0.2, 0.35, 0.5].map(at)
  rising.forEach((state, k) => {
    assert.equal(state.cover, 1)
    if (k > 0) assert.ok(state.level > rising[k - 1]!.level && state.cells >= rising[k - 1]!.cells, `tick ${k}`)
  })
  assert.equal(rising[3]!.cells, whole)
  assert.ok(rising[0]!.level <= 0.35 && rising[3]!.level >= 0.85, 'red to white')
  // Going out: fewer cells and further down each tick, gone after its last.
  const settled = MARK.steps[MARK.steps.length - 1]!
  const out = [0.02, 0.12, 0.22].map((d) => at(settled + d))
  out.forEach((state, k) => {
    assert.equal(state.cells, whole)
    if (k > 0) assert.ok(state.cover < out[k - 1]!.cover && state.level < out[k - 1]!.level, `out ${k}`)
  })
  assert.equal(at(settled + MARK.outSpan + 0.01).cells, 0)
  assert.ok(settled + MARK.outSpan <= 1, 'gone by the time MARKS_MS says')
})

test('each mark is a square of whole cells on the lattice, in warm inks only, and the marks paint only while one shows', () => {
  const grain = GRAIN
  const places: MarkPlace[] = [
    { x: 100.3, y: 200.7, size: 17, side: -1, f: 0 },
    { x: 300.9, y: 201.2, size: 17, side: 1, f: 1 },
  ]
  const image = lightImage(marksRoom(places, grain))
  fitMarks(image, places, grain)
  assert.ok(image.scale <= grain / 2 + 1e-9, 'half a cell a point')
  const lattice = { grain, originX: 0, originY: 0 }
  assert.equal(paintMarks(image, places, -1, lattice), false)
  assert.equal(covered(image), 0)
  // The first mark whole and white: print it, and find its cells on the lattice.
  const ms = letterAt(0) + 0.5 * TYPE.word
  assert.equal(paintMarks(image, places, ms, lattice), true)
  const geometry = printGeometry(500, 300, DPR, 0, 0)
  const cells = printCells(image, geometry, new Uint8Array(geometry.across * geometry.down))
  const cols: number[] = []
  const rows: number[] = []
  const names = new Set<string>()
  for (let j = 0; j < geometry.down; j++)
    for (let i = 0; i < geometry.across; i++) {
      const ink = cells[j * geometry.across + i]!
      if (ink === CLEAR) continue
      const [x] = latticeOf(grain).middle(geometry.col0 + i, geometry.row0 + j)
      if (x > 200) continue
      cols.push(geometry.col0 + i)
      rows.push(geometry.row0 + j)
      names.add(INK_NAMES[ink]!)
    }
  const n = markCells(places[0]!, grain)
  assert.equal(cols.length, n * n, `${cols.length} cells for ${n} a side`)
  assert.equal(Math.max(...cols) - Math.min(...cols) + 1, n)
  assert.equal(Math.max(...rows) - Math.min(...rows) + 1, n)
  // The print's white has a few pink and dark cells in it; nothing of the cool ramp's middle, and no magenta.
  for (const name of names) assert.ok(['white', 'yellow', 'gold', 'red', 'rose', 'pink', 'void', 'night', 'dusk', 'dust', 'pale'].includes(name), name)
  assert.ok(names.has('white'))
  assert.equal(paintMarks(image, places, MARKS_MS + 1, lattice), false)
  assert.equal(covered(image), 0)
})

test("the weather keeps its size against the field's cells, at every screen density", () => {
  for (const dpr of [1, 1.25, 1.5, 2, 3]) {
    const geometry = printGeometry(100, 100, dpr)
    assert.ok(Math.abs(grainAt(dpr) - geometry.grainPx / geometry.fieldDpr) < 1e-9, `density ${dpr}`)
  }
})
