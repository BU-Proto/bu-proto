// npm test: the landing's opening builds the name from the field and nothing else.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildScene, compose, CURSOR_AT, layoutFor, WORD_COLS, WORD_ROWS, WORDMARK, type Paint } from './pixelHero.ts'

const SCREENS = [
  [1440, 900],
  [1024, 768],
  [390, 844],
  [2560, 1440],
] as const

const ink = WORDMARK.join('').split('').filter((c) => c === '#').length
const count = (paint: Paint) => [...paint.values()].reduce((sum, list) => sum + list.length / 4, 0)
const at = (progress: number) => ({ progress, fieldTime: 0, clock: 0, intro: 1, still: true })

test('every row of the wordmark is the same width', () => {
  assert.ok(WORDMARK.every((row) => row.length === WORD_COLS))
  assert.equal(WORD_ROWS, 21)
})

for (const [width, height] of SCREENS) {
  test(`at ${width}×${height} the name fits the screen`, () => {
    const layout = layoutFor(width, height)
    assert.ok(layout.wordX >= 0, 'starts on screen')
    assert.ok((layout.wordX + WORD_COLS) * layout.cell <= width, 'ends on screen')
    assert.ok(layout.wordY >= 0 && (layout.wordY + WORD_ROWS) * layout.cell < height * 0.7, 'sits above the copy')
  })

  test(`at ${width}×${height} every letter pixel comes from a lit cell of the field`, () => {
    const scene = buildScene(layoutFor(width, height))
    const cursor = scene.cursor.length
    assert.equal(scene.particles.length + cursor, ink)
    assert.ok(scene.particles.every((particle) => particle.block >= 0))
  })

  test(`at ${width}×${height} the top of the page is all field and the end is only the name`, () => {
    const scene = buildScene(layoutFor(width, height))
    const rest = compose(scene, at(0))
    assert.ok(count(rest.field) > 100, 'a field to start from')
    assert.equal(count(rest.cells), 0, 'no letters yet')

    const built = compose(scene, at(1))
    assert.equal(count(built.field), 0, 'the field has gone')
    assert.equal(count(built.cells), ink, 'every pixel of "Proto_" and nothing else')
    const cell = scene.layout.cell
    const spots = new Set<string>()
    for (const list of built.cells.values()) {
      for (let i = 0; i < list.length; i += 4) spots.add(`${list[i]! / cell},${list[i + 1]! / cell}`)
    }
    WORDMARK.forEach((row, y) => {
      for (let x = 0; x < WORD_COLS; x++) {
        if (row[x] === '#') assert.ok(spots.has(`${scene.layout.wordX + x},${scene.layout.wordY + y}`))
      }
    })
  })
}

test('the cursor comes on only at the end', () => {
  const scene = buildScene(layoutFor(1440, 900))
  const before = compose(scene, at(CURSOR_AT - 0.01))
  const after = compose(scene, at(CURSOR_AT))
  assert.equal(count(after.cells) - count(before.cells) >= scene.cursor.length, true)
})

test('the same screen always builds the same way', () => {
  const a = buildScene(layoutFor(1440, 900))
  const b = buildScene(layoutFor(1440, 900))
  assert.deepEqual(a.particles, b.particles)
})
