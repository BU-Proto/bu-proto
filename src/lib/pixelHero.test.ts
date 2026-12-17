// npm test: the landing's first screen comes up on load, its tagline with it, and the tagline goes as the scroll begins.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyOpening, opening, SPREAD_MS, stepped, STEPS } from './pixelHero.ts'

test('on load the field comes up out from the middle, in steps', () => {
  const at = (ms: number) => opening(ms, 0).field
  assert.equal(at(0), 0)
  assert.ok(at(320) > 0 && at(320) < at(620) && at(620) <= at(SPREAD_MS))
  assert.equal(at(360), at(320), 'a tick, not a fade')
  assert.equal(at(SPREAD_MS), 1)
  // Every value it takes is one of its steps.
  for (let ms = 0; ms <= SPREAD_MS; ms += 37) assert.equal(at(ms), stepped(at(ms), STEPS))
})

test('the tagline types in with the field on load, in its steps, and goes as the scroll takes it', () => {
  assert.equal(opening(0, 0).typed, 0)
  assert.equal(opening(360, 0).typed, opening(320, 0).typed, 'a tick, not a fade')
  assert.equal(opening(SPREAD_MS, 0).typed, 1)
  assert.equal(opening(Infinity, 0).untyped, 0)
  assert.equal(opening(Infinity, 0.4).untyped, 0.4)
  assert.equal(opening(Infinity, 1).untyped, 1)
  assert.equal(opening(Infinity, 2).untyped, 1)
})

test('reduced motion is the first screen whole: the field all up and the tagline in', () => {
  const now = opening(Infinity, 0)
  assert.equal(now.field, 1)
  assert.equal(now.typed, 1)
  assert.equal(now.untyped, 0)
})

test('an opening written into one kept object is the same as a new one', () => {
  const kept = emptyOpening()
  for (const [ms, gone] of [[0, 0], [400, 0.2], [Infinity, 0.7]] as const) {
    assert.equal(opening(ms, gone, kept), kept)
    assert.deepEqual({ ...kept }, opening(ms, gone))
  }
})
