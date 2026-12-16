// The dither's rules: the matrix, the three lights read against it, the sky and the lattice.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BAYER8,
  BLUE_STEPS,
  blueShare,
  blueStep,
  cellInk,
  DITHER_GLSL,
  INK_HEX,
  INK_NAMES,
  inkFor,
  inkIndex,
  inkOf,
  INKS,
  latticeOf,
  LIFT_LIGHT,
  SKY,
  skyInk,
  STATE_INK,
  thresholdAt,
  TILT_DEG,
  type InkName,
} from './dither.ts'

const named = (ink: number) => INK_NAMES[ink]!
/** The inks an 8 × 8 block of cells takes for one flat light, each with the ranks it took. */
function block(red: number, green: number, blue: number) {
  const ranks = new Map<InkName, number[]>()
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const name = named(inkFor(red, green, blue, thresholdAt(col, row)))
      ranks.set(name, [...(ranks.get(name) ?? []), BAYER8[row * 8 + col]!])
    }
  return ranks
}
const count = (ranks: Map<InkName, number[]>, name: InkName) => ranks.get(name)?.length ?? 0

test('the matrix is the standard 8 × 8 Bayer: every rank once, the usual first row', () => {
  assert.deepEqual([...BAYER8].sort((a, b) => a - b), Array.from({ length: 64 }, (_, k) => k))
  assert.deepEqual(BAYER8.slice(0, 8), [0, 32, 8, 40, 2, 34, 10, 42])
  // Every 2 × 2 block holds one cell from each quarter of the ranks, so tone spreads evenly.
  for (let row = 0; row < 8; row += 2)
    for (let col = 0; col < 8; col += 2) {
      const quarters = [0, 1, 8, 9].map((o) => Math.floor(BAYER8[row * 8 + col + o]! / 16)).sort()
      assert.deepEqual(quarters, [0, 1, 2, 3])
    }
})

test('the numbers measured on the print: the tilt, the ground, blue in three steps', () => {
  assert.equal(TILT_DEG, 14.9)
  assert.equal(INK_HEX.void, '#0c1d27')
  assert.equal(BLUE_STEPS, 3)
  assert.equal(INKS.length, INK_NAMES.length)
})

test('what is on in a cell picks its ink: each light alone, in pairs, and all three', () => {
  const ink = (red: boolean, green: boolean, blue: number) => named(inkOf(red, green, blue))
  assert.equal(ink(false, false, 0), 'void')
  assert.deepEqual([1, 2, 3].map((step) => ink(false, false, step)), ['night', 'dusk', 'royal'])
  assert.equal(ink(true, false, 0), 'red')
  assert.equal(ink(false, true, 3), 'cyan')
  assert.equal(ink(true, true, 3), 'white')
  // Red and green over a blue short of royal is yellow at either step, as on the print.
  assert.deepEqual([1, 2].map((step) => ink(true, true, step)), ['yellow', 'yellow'])
  assert.equal(STATE_INK.length, 16)
})

test('a light that is whole is one ink in every cell', () => {
  const whole = (red: number, green: number, blue: number) => [...block(red, green, blue).keys()]
  assert.deepEqual(whole(0, 0, 0), ['void'])
  assert.deepEqual(whole(1, 0, 0), ['red'])
  assert.deepEqual(whole(0, 0, 1), ['royal'])
  assert.deepEqual(whole(0, 1, 1), ['cyan'])
  assert.deepEqual(whole(1, 1, 1), ['white'])
})

test('tone is the share of cells that are on, never a blend', () => {
  for (let red = 0; red <= 1.0001; red += 0.05) {
    const ranks = block(red, 0, 0)
    assert.deepEqual([...ranks.keys()].sort(), red < 0.01 ? ['void'] : red > 0.995 ? ['red'] : ['red', 'void'], `at ${red.toFixed(2)}`)
    assert.ok(Math.abs(count(ranks, 'red') - red * 64) <= 1, `red ${red.toFixed(2)}: ${count(ranks, 'red')} cells`)
  }
})

test('the three lights share the one matrix, so they nest: sparks inside the red, gaps outside it', () => {
  // Red 0.9 over green 0.3: the lowest ranks take both (the print's yellow sparks), the next
  // only red, and the last tenth stays dark.
  const ranks = block(0.9, 0.3, 0)
  assert.deepEqual([...ranks.keys()].sort(), ['gold', 'red', 'void'])
  assert.ok(Math.abs(count(ranks, 'gold') - 0.3 * 64) <= 1)
  assert.ok(Math.abs(count(ranks, 'void') - 0.1 * 64) <= 1)
  assert.ok(Math.max(...ranks.get('gold')!) < Math.min(...ranks.get('red')!))
  assert.ok(Math.max(...ranks.get('red')!) < Math.min(...ranks.get('void')!))
  // Near white, green a little short of red and blue leaves pink sparks, as on the print.
  const white = block(1, 0.9, 1)
  assert.deepEqual([...white.keys()].sort(), ['magenta', 'white'])
  assert.ok(count(white, 'white') > 54)
})

test('blue climbs three steps, a patch holding neighbouring steps at once', () => {
  const steps = (blue: number) => {
    const seen: number[] = []
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) seen.push(blueStep(blue, thresholdAt(col, row)))
    return seen
  }
  assert.ok(steps(0).every((step) => step === 0))
  assert.ok(steps(1).every((step) => step === BLUE_STEPS))
  let last = -1
  for (let blue = 0; blue <= 1.0001; blue += 0.025) {
    const seen = steps(blue)
    const mean = seen.reduce((sum, step) => sum + step, 0) / 64
    assert.ok(mean >= last, `the mean step never falls: ${blue.toFixed(3)}`)
    last = mean
    const kinds = [...new Set(seen)].sort()
    assert.ok(kinds.length <= 3 && kinds.at(-1)! - kinds[0]! === kinds.length - 1, `neighbouring steps at ${blue.toFixed(3)}: ${kinds.join()}`)
    // The share of cells at or over each step is what blueShare says it is.
    for (let step = 1; step <= BLUE_STEPS; step++) {
      const share = seen.filter((at) => at >= step).length / 64
      assert.ok(Math.abs(share - blueShare(blue, step)) <= 1.5 / 64, `step ${step} at ${blue.toFixed(3)}`)
    }
  }
  // A low rank lights first: the cell with the lowest threshold is never a step behind another.
  assert.ok(blueStep(0.5, thresholdAt(0, 0)) >= blueStep(0.5, thresholdAt(1, 1)))
})

test('light added to an empty sky is cool: blue first, cyan at its heart, never red', () => {
  assert.equal(LIFT_LIGHT[0], 0)
  const cool = new Set<InkName>(['void', 'dust', 'pale', 'night', 'dusk', 'royal', 'kelp', 'reef', 'shoal', 'cyan'])
  for (const lift of [0.05, 0.15, 0.3, 0.5, 0.7, 1]) {
    const seen = new Set<InkName>()
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) seen.add(named(cellInk(0, 0, 0, lift, col, row)))
    for (const name of seen) assert.ok(cool.has(name), `${name} at lift ${lift}`)
    if (lift === 1) assert.deepEqual([...seen].sort(), ['cyan', 'royal'])
  }
})

test('an empty sky is ground with a little dust and a rare star, the same every time', () => {
  const counts = new Map<number, number>()
  const size = 400
  for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) counts.set(skyInk(col, row), (counts.get(skyInk(col, row)) ?? 0) + 1)
  const share = (name: InkName) => (counts.get(inkIndex(name)) ?? 0) / (size * size)
  assert.deepEqual([...counts.keys()].sort(), [inkIndex('void'), inkIndex('dust'), inkIndex('pale')].sort())
  // Two ranks in 64, and a few strays of the next two.
  assert.ok(share('dust') > 2 / 64 && share('dust') < 2.5 / 64, `dust ${share('dust')}`)
  assert.ok(share('pale') > SKY.stars * 0.4 && share('pale') < SKY.stars * 2.5, `stars ${share('pale')}`)
  assert.equal(skyInk(12, 34), skyInk(12, 34))
  // A cell with no light on it takes the sky's rule; a lit one never does.
  assert.equal(cellInk(0, 0, 0, 0, 12, 34), skyInk(12, 34))
  assert.equal(cellInk(1, 1, 1, 0, 0, 0), inkIndex('white'))
})

test('the lattice is tilted 14.9 degrees, and a cell holds its own middle', () => {
  const lattice = latticeOf(7)
  for (const [col, row] of [
    [0, 0],
    [5, -3],
    [-40, 12],
    [300, 180],
  ] as const)
    assert.deepEqual(lattice.cellAt(...lattice.middle(col, row)), [col, row])
  // One cell along a row is a step of the grain, turned by the tilt.
  const [x0, y0] = lattice.middle(0, 0)
  const [x1, y1] = lattice.middle(1, 0)
  assert.ok(Math.abs(Math.hypot(x1 - x0, y1 - y0) - 7) < 1e-9)
  assert.ok(Math.abs((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI - 14.9) < 1e-9)
})

test('the shader is handed the same table: every ink, and the ink of every state', () => {
  assert.ok(DITHER_GLSL.includes(`const vec3 INKS[${INKS.length}]`))
  assert.ok(DITHER_GLSL.includes(`int[16](${STATE_INK.join(', ')})`))
  assert.ok(DITHER_GLSL.includes('int ditherInk(vec3 light, float lift, ivec2 cell)'))
})
