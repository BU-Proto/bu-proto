// npm test: the journey's picture. The square is built from its foot to its top a week at a time
// and is whole when Build's weeks are done; the bigger picture it goes into is printed to every
// edge of every tile, night over the dawn; and the team's square is smaller than the picture it
// finishes, which fits the art's square.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILD_END, BUILD_JOIN, builtTo, dawnPicture, LAYOUT } from './journeyScene.ts'

test('the square is built only once its seams have closed, never goes back down, and is whole at the end of Build', () => {
  assert.equal(builtTo(0).level, 0)
  assert.equal(builtTo(BUILD_JOIN).level, 0)
  let last = 0
  for (let t = BUILD_JOIN; t <= BUILD_END + 0.5; t += 0.01) {
    const { level } = builtTo(t)
    assert.ok(level >= last - 1e-9, `built to ${level} at ${t.toFixed(2)} s, under ${last} before it`)
    last = level
  }
  assert.equal(builtTo(BUILD_END).level, 1)
})

test('the square rests between weeks: the level holds still for a while in each one', () => {
  const resting = builtTo(BUILD_JOIN + 0.4).level
  assert.equal(builtTo(BUILD_JOIN + 0.38).level, resting)
  assert.ok(resting > 0 && resting < 1)
})

test('the bigger picture has light everywhere, so every tile prints to its edges, and is night over the dawn', () => {
  const { size, light } = dawnPicture()
  const brightness = (row: number) => {
    let sum = 0
    for (let i = 0; i < size; i++) sum += light[(row * size + i) * 3]! + light[(row * size + i) * 3 + 1]! + light[(row * size + i) * 3 + 2]!
    return sum / size
  }
  for (let k = 0; k < size * size; k++) {
    const most = Math.max(light[k * 3]!, light[k * 3 + 1]!, light[k * 3 + 2]!)
    assert.ok(most > 0.2, `point ${k} of the bigger picture is dark (${most.toFixed(2)})`)
  }
  assert.ok(brightness(Math.floor(size * 0.1)) < brightness(size - 2), 'the top of the bigger picture is lighter than its foot')
})

test('the team square is smaller than the picture it finishes, and both fit the art', () => {
  assert.ok(LAYOUT.team < LAYOUT.big)
  assert.ok(LAYOUT.big <= 1)
})
