// The pictures the field dithers: light in three amounts, the landing's in the shape it has always
// had, the other pages' kept off the side their copy stands on.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shapeMap, SHAPES, type GradientMap, type ShapeName } from './shapes.ts'

/** The light at a point of a map, each of red, green and blue 0–1. */
const at = (map: GradientMap, u: number, v: number) => {
  const i = Math.round(u * (map.width - 1))
  const j = Math.round(v * (map.height - 1))
  const o = (j * map.width + i) * 3
  return [map.data[o]! / 255, map.data[o + 1]! / 255, map.data[o + 2]! / 255] as const
}
/** Mean of the strongest light over a part of a map, in shares of its width and height. */
function mean(map: GradientMap, u0: number, u1: number, v0 = 0, v1 = 1) {
  let sum = 0
  let n = 0
  for (let j = Math.floor(v0 * (map.height - 1)); j <= Math.floor(v1 * (map.height - 1)); j++)
    for (let i = Math.floor(u0 * (map.width - 1)); i <= Math.floor(u1 * (map.width - 1)); i++) {
      const o = (j * map.width + i) * 3
      sum += Math.max(map.data[o]!, map.data[o + 1]!, map.data[o + 2]!) / 255
      n++
    }
  return sum / n
}
/** Every point of a map: where it is, in shares of the map, and its light. */
function* points(map: GradientMap) {
  for (let j = 0; j < map.height; j++)
    for (let i = 0; i < map.width; i++) {
      const o = (j * map.width + i) * 3
      yield [i / (map.width - 1), j / (map.height - 1), map.data[o]! / 255, map.data[o + 1]! / 255, map.data[o + 2]! / 255] as const
    }
}

for (const name of SHAPES)
  test(`${name}: every point is three amounts of light, none to all`, () => {
    const map = shapeMap(name, 0)
    assert.equal(map.data.length, map.width * map.height * 3)
    for (const v of map.data) assert.ok(Number.isFinite(v) && v >= 0 && v <= 255.001)
  })

// Where the landing's four currents have always run: spread down the left edge, drawn into a
// bundle at the right. The same course the first field's currents took, at five places across,
// on the one arc they all sweep along: low on the left, risen clear of the seal by the middle.
const smooth = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
const BASES = [0.06, 0.22, 0.38, 0.54]
function course(k: number, u: number) {
  const pull = smooth(-0.1, 1.75, u * 1.6)
  const meet = 0.3 + (k - 1.5) * 0.045
  return BASES[k]! + (meet - BASES[k]!) * pull + 0.035 * Math.sin(2.4 * u * 1.6 + k * 1.3) * (1 - pull) + sweep(u)
}
const sweep = (u: number) => -0.11 + 0.41 * (1 - u) ** 3

test('the tides run the course they always have: spread wide on the left, one bundle on the right', () => {
  const spread = (u: number) => course(3, u) - course(0, u)
  assert.ok(spread(0) > 0.44, `wide at the left: ${spread(0).toFixed(3)}`)
  assert.ok(spread(1) < 0.15, `a bundle at the right: ${spread(1).toFixed(3)}`)
  assert.ok(sweep(0) > 0.25 && sweep(0.5) < 0 && sweep(1) < sweep(0.5), 'the sweep: low on the left, risen by the middle, flat at the right')
  for (const time of [0, 7.3, 60]) {
    const map = shapeMap('tides', time)
    // The top current is the air, red; where it runs clear of the one under it, it is red alone.
    for (const u of [0, 0.25]) {
      const [r, g, b] = at(map, u, course(0, u))
      assert.ok(r > 0.5 && r > g + 0.3 && b < 0.3, `red air at ${u}, time ${time}: ${[r, g, b].map((v) => v.toFixed(2))}`)
    }
    // Under it, white-hot: all three lights well on.
    for (const u of [0, 0.25]) assert.ok(Math.min(...at(map, u, course(1, u))) > 0.4, `white-hot at ${u}, time ${time}`)
    // Then ice and cyan, then royal blue: blue on, red out.
    for (const u of [0, 0.25, 0.5, 0.75]) {
      const [r, g, b] = at(map, u, course(2, u))
      assert.ok(b > 0.7 && g > 0.25 && r < 0.4, `ice and cyan at ${u}, time ${time}: ${[r, g, b].map((v) => v.toFixed(2))}`)
    }
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const [r, , b] = at(map, u, course(3, u))
      assert.ok(b > 0.6 && r < 0.1, `blue at ${u}, time ${time}`)
    }
  }
})

test('the tides are the print’s light: empty sky over red, never red on blue, plain ground at the foot', () => {
  for (const time of [0, 7.3, 60]) {
    const map = shapeMap('tides', time)
    for (const [u, v, r, g, b] of points(map)) {
      // Red and blue meet only through white: where both are on, so is green.
      assert.ok(Math.min(r, b) - g < 0.15, `red on blue at ${u.toFixed(2)}, ${v.toFixed(2)}, time ${time}`)
      // The top row is the air thinning into the sky: red alone, or nothing.
      if (v === 0) assert.ok(b < 0.05 && g < 0.2, `sky at ${u.toFixed(2)}`)
      // The last row is plain ground, for the page under it to start on.
      if (v === 1) assert.ok(Math.max(r, g, b) < 0.02, `foot at ${u.toFixed(2)}`)
      // Behind the seal, in the middle of the screen, the blue stays well short of white.
      if (u > 0.4 && u < 0.6 && v > 0.37 && v < 0.6) assert.ok(r < 0.2 && g < 0.5, `behind the seal at ${u.toFixed(2)}, ${v.toFixed(2)}`)
    }
    // The screen is full: the sea fills what the currents leave, down to where it goes out.
    assert.ok(mean(map, 0, 1, 0.1, 0.7) > 0.7, `the field is lit across: ${mean(map, 0, 1, 0.1, 0.7).toFixed(2)}`)
  }
})

test('the tides move: weather drifts through them, in the same buffer, a few times a second', () => {
  const a = Float32Array.from(shapeMap('tides', 0).data)
  const still = shapeMap('tides', 0.01)
  assert.deepEqual(Float32Array.from(still.data), a, 'the same picture inside one beat')
  const later = shapeMap('tides', 60)
  assert.notDeepEqual(Float32Array.from(later.data), a)
  assert.notEqual(later, still, 'a new map tells the renderer to upload it')
})

test('the limb is a planet seen from orbit: night sky above, a hot edge, blue under it, night at the foot', () => {
  const map = shapeMap('limb', 0)
  // The top half is empty sky.
  assert.ok(mean(map, 0, 1, 0, 0.5) < 0.01, 'the sky is clear')
  // (At the far left the edge is so low that the screen's foot cuts it off in its red.)
  for (const u of [0.3, 0.55, 0.9]) {
    // Down a column: the whitest point is near white, red above it and blue below.
    let peak = 0
    let peakV = 0
    for (let v = 0.5; v <= 1; v += 0.005) {
      const white = Math.min(...at(map, u, v))
      if (white > peak) {
        peak = white
        peakV = v
      }
    }
    assert.ok(peak > 0.7, `a white-hot edge at ${u}: ${peak.toFixed(2)}`)
    assert.ok(peakV > 0.62 && peakV < 0.95, `the edge sits low on the screen at ${u}: ${peakV.toFixed(2)}`)
    const [r, , b] = at(map, u, peakV - 0.04)
    assert.ok(r > b, `red above the edge at ${u}`)
    const below = at(map, u, Math.min(0.97, peakV + 0.12))
    assert.ok(below[2] > below[0], `blue below the edge at ${u}`)
    assert.ok(Math.max(...at(map, u, 1)) < 0.25, `night at the foot at ${u}`)
  }
  // Lit from the right: the red air runs deeper on the left.
  const redDepth = (u: number) => {
    let n = 0
    for (let v = 0.5; v <= 1; v += 0.004) {
      const [r, g, b] = at(map, u, v)
      if (r > 0.45 && g < 0.4 && b < 0.3) n++
    }
    return n
  }
  assert.ok(redDepth(0.06) > redDepth(0.94) * 1.5, `${redDepth(0.06)} against ${redDepth(0.94)}`)
})

/** The pictures made for the landing stand round the seal, not to one side of a page's copy. */
/** The landing's pictures (the tides, and swell, the tides under a night sky) span the whole screen, with no copy to one side. */
const forLanding = (shape: ShapeName) => shape === 'tides' || shape === 'swell'

for (const name of SHAPES.filter((shape) => shape !== 'limb' && shape !== 'dawn' && !forLanding(shape)))
  test(`${name}: its light stays off the side the page's copy stands on`, () => {
    const map = shapeMap(name, 0)
    const left = mean(map, 0, 0.3, 0, 0.6)
    const right = mean(map, 0.6, 1, 0, 0.6)
    assert.ok(left < 0.12, `the copy's side is near dark: ${left.toFixed(3)}`)
    assert.ok(right > left * 2.5, `the light is on the right: ${right.toFixed(3)} against ${left.toFixed(3)}`)
  })

for (const name of SHAPES.filter((shape) => shape !== 'tides' && shape !== 'limb'))
  test(`${name}: red meets full blue only through white`, () => {
    // Red over night and dusk is the print's pink; over royal the two would make magenta.
    for (const [u, v, r, g, b] of points(shapeMap(name, 0))) if (b > 0.9) assert.ok(r - g < 0.25, `magenta at ${u.toFixed(2)}, ${v.toFixed(2)}`)
  })

test('swell, the landing’s: the tides under a night sky, rolling in waves, ending on plain ground, and moving', () => {
  for (const time of [0, 4.2, 31]) {
    const map = shapeMap('swell', time)
    // Night sky over the upper part of the screen, as on the print.
    const sky = mean(map, 0, 1, 0.04, 0.3)
    assert.ok(sky < 0.06, `the sky: ${sky.toFixed(3)}`)
    // The foot goes out to ground, so the page under it starts on it.
    const foot = mean(map, 0.2, 0.8, 0.985, 1)
    assert.ok(foot < 0.25, `at the foot: ${foot.toFixed(3)}`)
    // Red air over the blue, as in the tides.
    let red = 0
    for (const [, , r, g, b] of points(map)) if (r > 0.3 && g < 0.4 && b < 0.3) red++
    assert.ok(red > map.width * 2, `red air: ${red}`)
  }
  const still = shapeMap('swell', 0).data.slice()
  const later = shapeMap('swell', 4.2).data
  let moved = 0
  for (let k = 0; k < still.length; k++) if (Math.abs(still[k]! - later[k]!) > 8) moved++
  assert.ok(moved > still.length * 0.02, `${moved} of ${still.length} amounts moved`)
  // Not the tides themselves.
  const tides = shapeMap('tides', 0).data
  let apart = 0
  for (let k = 0; k < still.length; k++) if (Math.abs(still[k]! - tides[k]!) > 40) apart++
  assert.ok(apart > still.length * 0.005, `not the tides themselves: ${apart} of ${still.length} amounts apart`)
})

test('dawn, the end of a page’s: its light low and up the sides, night over the top, the words in dusk, and moving', () => {
  for (const time of [0, 3.7, 40]) {
    const map = shapeMap('dawn', time)
    const top = mean(map, 0.2, 0.8, 0, 0.15)
    const words = mean(map, 0.3, 0.7, 0.2, 0.6)
    const sides = Math.min(mean(map, 0, 0.12, 0.65, 0.95), mean(map, 0.88, 1, 0.65, 0.95))
    assert.ok(top < 0.06, `night over the top: ${top.toFixed(3)}`)
    assert.ok(words < 0.2, `dusk round the words: ${words.toFixed(3)}`)
    assert.ok(sides > words * 2, `the light low on the sides: ${sides.toFixed(3)} against ${words.toFixed(3)}`)
  }
  const a = Float32Array.from(shapeMap('dawn', 0).data)
  assert.notDeepEqual(Float32Array.from(shapeMap('dawn', 20).data), a, 'it drifts')
})
