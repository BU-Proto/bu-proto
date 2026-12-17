// The fine weather: the tile, the swing read from it, and what the swing does to light.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DETAIL, DETAIL_GLSL, DETAIL_LIE, detailAt, detailSwing, detailTile, weathered, weatheredLight, WEATHER_REACH } from './detail.ts'
import { driftPose } from './ambient.ts'
import { FIELD } from './settings.ts'
import { shapeFrames } from './shapes.ts'

const tile = detailTile()

test('the tile is one square of cloud, centred, using its whole range', () => {
  assert.equal(tile.length, DETAIL.size * DETAIL.size)
  let sum = 0
  let low = 255
  let high = 0
  for (const v of tile) {
    sum += v
    low = Math.min(low, v)
    high = Math.max(high, v)
  }
  assert.ok(Math.abs(sum / tile.length - 128) < 2, `mean ${(sum / tile.length).toFixed(1)}`)
  assert.ok(low < 20 && high > 235, `range ${low} to ${high}`)
})

test('the tile repeats without a seam: a reading a whole tile on is the same reading', () => {
  for (const [x, y] of [[0.3, 0.7], [100.5, 17.25], [255.6, 255.9], [-0.4, 3]] as const) {
    const here = detailAt(tile, x, y)
    assert.ok(Math.abs(here - detailAt(tile, x + DETAIL.size, y)) < 1e-9)
    assert.ok(Math.abs(here - detailAt(tile, x, y - DETAIL.size)) < 1e-9)
  }
  // Across the seam the cloud runs on as smoothly as anywhere else.
  let seam = 0
  let inside = 0
  for (let j = 0; j < DETAIL.size; j++) {
    seam += Math.abs(tile[j * DETAIL.size]! - tile[j * DETAIL.size + DETAIL.size - 1]!)
    inside += Math.abs(tile[j * DETAIL.size + 100]! - tile[j * DETAIL.size + 99]!)
  }
  assert.ok(seam < inside * 1.6, `seam ${seam}, inside ${inside}`)
})

test('the swing stays about −1 to 1, averages nothing, and is drawn out along its line', () => {
  let sum = 0
  let most = 0
  let along = 0
  let across = 0
  const n = 4000
  for (let k = 0; k < n; k++) {
    const col = (k * 37) % 1900
    const row = (k * 91) % 1300
    const here = detailSwing(tile, col, row)
    sum += here
    most = Math.max(most, Math.abs(here))
    // Six cells on along the cloud's line, and six across it.
    along += Math.abs(detailSwing(tile, col + 6 * DETAIL_LIE.cos, row + 6 * DETAIL_LIE.sin) - here)
    across += Math.abs(detailSwing(tile, col - 6 * DETAIL_LIE.sin, row + 6 * DETAIL_LIE.cos) - here)
  }
  assert.ok(Math.abs(sum / n) < 0.05, `mean ${(sum / n).toFixed(3)}`)
  assert.ok(most < 1.5, `most ${most.toFixed(2)}`)
  assert.ok(across > along * 2, `along ${(along / n).toFixed(3)}, across ${(across / n).toFixed(3)}`)
})

test('weather moves light that is part on, leaves what is whole or out, and keeps the greater the greater', () => {
  for (const swing of [-1.2, -0.4, 0, 0.5, 1.2])
    for (const amount of [0.2, 0.8]) {
      assert.equal(weathered(0, swing, amount), 0)
      assert.equal(weathered(1, swing, amount), 1)
      let last = 0
      for (let light = 0; light <= 1.0001; light += 0.02) {
        const next = weathered(Math.min(1, light), swing, amount)
        assert.ok(next >= 0 && next <= 1)
        assert.ok(next >= last - 1e-9, `order kept at ${light.toFixed(2)}, swing ${swing}, amount ${amount}`)
        last = next
      }
    }
  assert.ok(weathered(0.5, 1, 0.5) > 0.5 && weathered(0.5, -1, 0.5) < 0.5)
  // Red swings the most and blue the least.
  const [red, green, blue] = weatheredLight([0.5, 0.5, 0.5], 0.5, 0.5)
  assert.ok(red > green && green > blue && blue > 0.5)
})

test('weather leaves a faint edge going out into the dark even, and still moves what is half on', () => {
  // Nearly the fullest swing the tile gives (more than 99 in 100 of its points swing less), at the
  // field's full drift.
  const amount = FIELD.DRIFT_AMOUNT
  for (const swing of [-0.75, 0.75]) {
    // Faint light, where an edge thins out into the empty sky, moves by a small share of itself,
    // so the edge falls off at the same pace wherever the cloud is over it.
    for (const light of [0.006, 0.02, 0.04]) {
      const moved = weathered(light, swing, amount)
      assert.ok(moved > 0, `faint light at ${light} is never put out`)
      assert.ok(Math.abs(moved / light - 1) < 0.3, `${light} moved to ${moved.toFixed(4)} by a swing of ${swing}`)
    }
    // A tenth on moves by less than itself either way: never doubled, never put out.
    assert.ok(Math.abs(weathered(0.1, swing, amount) / 0.1 - 1) < 1)
  }
  // Half on, a swing moves it about as far as its amount: the grain in the light stays.
  assert.ok(weathered(0.5, 0.5, amount) - 0.5 > 0.2)
  assert.ok(0.5 - weathered(0.5, -0.5, amount) > 0.2)
  // The GPU moves light on the same scale.
  assert.ok(DETAIL_GLSL.includes(`${WEATHER_REACH.toFixed(1)} * amount * swing`))
})

test('the drift carries both readings one way, the finer faster, and stands still at time 0', () => {
  assert.deepEqual(driftPose(0, 1).flow, [0, 0])
  assert.equal(driftPose(0, 1).amount, FIELD.DRIFT_AMOUNT)
  assert.equal(driftPose(5, 0).amount, 0)
  const tileCells = DETAIL.cells * DETAIL.size * DETAIL.stretch
  const [a, b] = driftPose(2, 1).flow
  // A flow of f tiles reads the tile f further on, so the cloud is seen 1 − f back: it travels with the picture's weather.
  assert.ok(Math.abs((1 - a) * tileCells - 2 * FIELD.DRIFT_FLOW) < 1e-6)
  assert.ok(Math.abs((1 - b) * tileCells - 2 * FIELD.DRIFT_FLOW * FIELD.DRIFT_SHEAR) < 1e-6)
  // Hours in, the flow is still a fraction of a tile.
  for (const f of driftPose(36000.25, 1).flow) assert.ok(f >= 0 && f < 1)
})

test('the shader reads the tile the same way', () => {
  assert.ok(DETAIL_GLSL.includes('vec3 weather(vec3 light, vec2 cells, vec2 flow, float amount)'))
  assert.ok(DETAIL_GLSL.includes(`vec2(${(DETAIL.cells * DETAIL.size * DETAIL.stretch).toFixed(1)}, ${(DETAIL.cells * DETAIL.size).toFixed(1)})`))
  assert.ok(DETAIL_GLSL.includes(String(DETAIL.second.scale)))
  assert.ok(DETAIL_GLSL.includes(`vec3(${DETAIL.gain.map((g) => (Number.isInteger(g) ? g.toFixed(1) : String(g))).join(', ')})`))
})

test('a shape comes as two paintings and the way between them', () => {
  // A still shape: one painting, on a clock.
  const still = shapeFrames('eclipse', 3.37)
  assert.equal(still.from, still.to)
  assert.ok(still.mix >= 0 && still.mix < 1)
  assert.ok(still.fromTime <= 3.37 && still.toTime > 3.37)
  assert.deepEqual([shapeFrames('eclipse', 0).mix, shapeFrames('eclipse', 0).fromTime, shapeFrames('eclipse', 0).toTime], [0, 0, 0])
  // A moving one: two paintings in their own buffers, the later becoming the earlier.
  const first = shapeFrames('tides', 4.01)
  assert.notEqual(first.from.data, first.to.data)
  assert.ok(first.from.data.some((v, k) => Math.abs(v - first.to.data[k]!) > 0.5), 'the two paintings differ')
  assert.ok(first.mix >= 0 && first.mix < 1 && first.fromTime <= 4.01 && first.toTime > 4.01)
  const kept = Float32Array.from(first.to.data)
  const second = shapeFrames('tides', first.toTime + 0.001)
  assert.equal(second.from, first.to)
  assert.deepEqual(Float32Array.from(second.from.data), kept)
  // The still pose is one painting.
  const pose = shapeFrames('tides', 0)
  assert.equal(pose.from, pose.to)
  assert.equal(pose.mix, 0)
})
