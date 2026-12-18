// npm test: the ways the landing's first screen turns into the cover (lib/pixelGlobe's
// TRANSITIONS), and the reassembly's particles (lib/reassemble).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inkIndex, INKS } from '../dither-field/dither.ts'
import { ASSEMBLE } from '../dither-field/settings.ts'
import {
  curtainInto,
  DEFAULT_TRANSITION,
  discThrough,
  gatherInto,
  GATHER,
  IRIS,
  limbOf,
  morphPose,
  PULL,
  ROLL,
  tileOf,
  TRANSITIONS,
  transitionOf,
  type GlobeLayout,
  type Lines,
  type Transition,
} from './pixelGlobe.ts'
import { arrivalAt, assemble, assemblyCells, DEPART, departureAt } from './reassemble.ts'

const SCREENS = [
  [1288, 803],
  [390, 844],
] as const

const layoutOf = (width: number, height: number): GlobeLayout => ({ width, height, cell: 12, rest: { cx: width / 2, cy: height * 0.4, r: height * 0.2 } })

test('a transition is named by its letter, any case, and nothing else', () => {
  for (const key of Object.keys(TRANSITIONS)) assert.equal(transitionOf(key.toUpperCase()), key)
  assert.equal(transitionOf('z'), null)
  assert.equal(transitionOf(''), null)
  assert.equal(transitionOf(null), null)
  assert.ok(DEFAULT_TRANSITION in TRANSITIONS)
})

test('every transition starts on the hero and ends exactly on the cover', () => {
  for (const [w, h] of SCREENS) {
    const layout = layoutOf(w, h)
    const start = discThrough(w, h, (x) => h * 0.4 - Math.sin((x / w) * Math.PI) * h * 0.08)
    const cover = limbOf(w, h)
    for (const kind of Object.keys(TRANSITIONS) as Transition[]) {
      const first = morphPose(layout, 0, start, undefined, kind)
      assert.equal(first.mix, 0, `${kind} has taken nothing at the start`)
      assert.equal(first.bend, 0, `${kind} has bent nothing at the start`)
      if (kind === 'a') assert.equal(first.gather, 0, 'the swell is where it is')
      const last = morphPose(layout, 1, start, undefined, kind)
      assert.equal(last.mix, 1, `${kind} has taken every cell at the end`)
      for (const key of ['cx', 'cy', 'r'] as const) assert.ok(Math.abs(last.disc[key] - cover[key]) < 1e-6, `${kind} ends on the cover's ${key}`)
    }
  }
})

test('every transition moves on smoothly, with no step between two points of the scroll', () => {
  const [w, h] = SCREENS[0]
  const layout = layoutOf(w, h)
  const start = discThrough(w, h, (x) => h * 0.4 - Math.sin((x / w) * Math.PI) * h * 0.08)
  for (const kind of Object.keys(TRANSITIONS) as Transition[]) {
    let was = morphPose(layout, 0, start, undefined, kind)
    for (let k = 1; k <= 400; k++) {
      const now = morphPose(layout, k / 400, start, undefined, kind)
      assert.ok(Math.abs(now.mix - was.mix) < 0.02, `${kind}'s mix steps at ${k / 400}`)
      assert.ok(Math.abs(now.disc.r - was.disc.r) / was.disc.r < 0.03, `${kind}'s disc jumps at ${k / 400}`)
      was = { ...now, disc: { ...now.disc } }
    }
  }
})

test("each transition's beats lie within the morph and in order", () => {
  for (const beats of [GATHER.gather, GATHER.round, GATHER.swell, PULL.bend, PULL.settle, PULL.front, IRIS.open, ROLL.bend, ROLL.rise])
    assert.ok(beats[0] >= 0 && beats[0] < beats[1] && beats[1] <= 1)
  assert.ok(GATHER.gather[1] > GATHER.round[0], 'the square starts rounding before the gather has quite finished')
  assert.ok(GATHER.round[1] > GATHER.swell[0], 'the planet starts swelling before it has quite rounded')
})

test('the gather reads the swell where it is at first, and the band of it in the square at the end', () => {
  const [w, h] = SCREENS[0]
  const tile = tileOf(w, h)
  const out = new Float32Array(8)
  assert.deepEqual([...gatherInto(out, 0, tile, w, h)].map((v) => v + 0), [1, 1, 0, 0, 0, 0, w, h])
  gatherInto(out, 1, tile, w, h)
  const read = (x: number, y: number) => [x * out[0]! + out[2]!, y * out[1]! + out[3]!]
  const [x0, y0] = read(tile.cx - tile.half, tile.cy - tile.half)
  const [x1, y1] = read(tile.cx + tile.half, tile.cy + tile.half)
  assert.ok(Math.abs(x0!) < 1e-3 && Math.abs(x1! - w) < 1e-3, 'the square holds the swell from side to side')
  assert.ok(Math.abs(y0! - h * GATHER.top) < 1e-3 && Math.abs(y1! - h * GATHER.bottom) < 1e-3, 'and its band, top to bottom')
  assert.ok(Math.abs(out[4]! - (tile.cx - tile.half)) < 1e-3 && Math.abs(out[7]! - (tile.cy + tile.half)) < 1e-3, 'and only the square is kept')
})

test("the roll-up's blind rises from under the screen, along the crest, to over its top", () => {
  const height = 800
  const swell: Lines[] = [0, 1, 2].map(() => ({ red: 300, crest: 360 }))
  const planet: Lines[] = [0, 1, 2].map((_, k) => ({ red: 240 + k * 10, crest: 280 + k * 10 }))
  const out = new Float32Array(12)
  curtainInto(out, swell, planet, 0, 0, height, 4)
  for (let k = 0; k < 3; k++) {
    assert.equal(out[k * 4 + 1], out[k * 4], 'nothing is bent at the start')
    assert.ok(out[k * 4 + 3]! > height, 'the edge is under the screen')
  }
  curtainInto(out, swell, planet, 1, ROLL.limb, height, 4)
  for (let k = 0; k < 3; k++) assert.equal(out[k * 4 + 3], planet[k]!.crest + 4, 'the edge lies along the crest')
  curtainInto(out, swell, planet, 1, 1, height, 4)
  for (let k = 0; k < 3; k++) assert.ok(out[k * 4 + 3]! < 0, 'the edge is over the top')
})

/** A field drawn as bands of ink, red over white over blue under a night sky, read back as pixels. */
function bandedField(width: number, height: number, dpr: number) {
  const pw = width * dpr
  const ph = height * dpr
  const pixels = new Uint8Array(pw * ph * 4)
  const band = (y: number) => (y < 0.3 ? 'void' : y < 0.4 ? 'red' : y < 0.5 ? 'white' : 'royal')
  for (let j = 0; j < ph; j++) {
    const rgb = INKS[inkIndex(band(1 - (j + 0.5) / ph))]!
    for (let i = 0; i < pw; i++) pixels.set([rgb[0], rgb[1], rgb[2], 255], (j * pw + i) * 4)
  }
  return { pixels, pixelWidth: pw, pixelHeight: ph, width, height, dpr, grainPx: 3 }
}

test('the reassembly starts as the field is and lands every particle on the planet', () => {
  const field = bandedField(320, 200, 2)
  const cover = limbOf(320, 200)
  const assembly = assemble(field, { ...cover, reach: 10, picture: null })
  assert.ok(assembly.count > 0)
  // At the start each particle is in its own cell, in its own ink: the field as it was.
  const n = assemblyCells(assembly, 0)
  assert.equal(n, assembly.count)
  const red = inkIndex('red')
  let reds = 0
  for (let k = 0; k < n; k++) if (assembly.list[k * 3 + 2] === red) reds++
  assert.ok(reds > 0 && reds < n)
  for (let p = 0; p < assembly.count; p++) {
    assert.ok(assembly.depart[p]! >= DEPART[0] && assembly.depart[p]! <= DEPART[1])
    assert.ok(assembly.arrive[p]! > assembly.depart[p]!, 'each sets off before it lands')
    assert.ok(assembly.arrive[p]! >= ASSEMBLE.arrive[0] && assembly.arrive[p]! <= ASSEMBLE.arrive[1])
  }
  // By the end all have landed: the field shows the planet itself.
  assert.equal(assemblyCells(assembly, 1), 0)
})

test("down each lane the swell's bands keep their order: the red lands farther out than the blue", () => {
  const field = bandedField(320, 200, 2)
  const cover = limbOf(320, 200)
  const assembly = assemble(field, { ...cover, reach: 10, picture: null })
  const far = (p: number) => Math.hypot(assembly.toX[p]! - cover.cx, assembly.toY[p]! - cover.cy)
  let red = 0
  let redN = 0
  let blue = 0
  let blueN = 0
  for (let p = 0; p < assembly.count; p++) {
    if (assembly.ink[p] === inkIndex('red')) {
      red += far(p)
      redN++
    } else if (assembly.ink[p] === inkIndex('royal')) {
      blue += far(p)
      blueN++
    }
  }
  assert.ok(red / redN > blue / blueN)
})

test('the whole planet arrives at once, a cell early or late only by its rank', () => {
  const cx = 160
  const cy = 600
  const outer = 470
  // The same cell of the matrix arrives at the same moment in the air and at the screen's foot.
  assert.equal(arrivalAt(160, 140, 0, 0, cx, cy, outer, 200), arrivalAt(160, 199, 0, 0, cx, cy, outer, 200))
  assert.equal(arrivalAt(10, 60, 3, 5, cx, cy, outer, 200), arrivalAt(300, 190, 3, 5, cx, cy, outer, 200))
  // Cells of different ranks spread over the window, never out of it.
  const all = new Set<number>()
  for (let col = 0; col < 8; col++)
    for (let row = 0; row < 8; row++) {
      const at = arrivalAt(160, 150, col, row, cx, cy, outer, 200)
      assert.ok(at >= ASSEMBLE.arrive[0] && at <= ASSEMBLE.arrive[1])
      all.add(at)
    }
  assert.equal(all.size, 64)
})

test('the particles set off in a dithered band, the top of the screen first', () => {
  const top = departureAt(0, 200, 0.5)
  const foot = departureAt(200, 200, 0.5)
  assert.ok(top < foot)
  // At one height, cells of different ranks set off at different moments, within DEPART.
  assert.ok(departureAt(100, 200, 0) < departureAt(100, 200, 1))
  for (const rank of [0, 0.5, 1]) {
    for (const y of [0, 100, 200]) {
      const at = departureAt(y, 200, rank)
      assert.ok(at >= DEPART[0] && at <= DEPART[1])
    }
  }
})

test("a particle's fill under it comes on as it goes, not the moment it sets off", () => {
  const field = bandedField(320, 200, 2)
  const cover = limbOf(320, 200)
  const assembly = assemble(field, { ...cover, reach: 10, picture: null })
  // Halfway through the setting off, those on their way have barely moved: few fills yet.
  const t = 0.15
  let moving = 0
  for (let p = 0; p < assembly.count; p++) if (t > assembly.depart[p]! && t < assembly.arrive[p]!) moving++
  const n = assemblyCells(assembly, t)
  const fills = n - assembly.count
  assert.ok(moving > 0)
  assert.ok(fills < moving * 0.25, `fills ${fills} of ${moving} moving`)
})
