// npm test: the page letting go of the city at the landing's end: how far it has gone, the campuses
// going the way they came in but backwards, and the night climbing the city from its foot.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LET_GO, letGoOf, nightDepth, nightImage, paintNight, placeLeft, wander } from './letGo.ts'

/** The screens the city is checked on: a laptop and a phone, with the field's grain on each. */
const SCREENS = [
  { width: 1288, height: 803, grain: 1.5 },
  { width: 390, height: 844, grain: 1.5 },
] as const

/** The night's cover at a sample of a painted picture, by its place on the canvas, CSS px; 0 off the picture. */
function coverAt(image: ReturnType<typeof nightImage>, x: number, y: number) {
  const i = Math.floor((x - image.x) / image.scale)
  const j = Math.floor((y - image.y) / image.scale)
  if (i < 0 || j < 0 || i >= image.width || j >= image.height) return 0
  return image.data[(j * image.width + i) * 4 + 3]!
}

test('the let-go runs from the held screen to its foot leaving the top', () => {
  assert.equal(letGoOf(0, 803), 0)
  assert.equal(letGoOf(12, 803), 0)
  assert.equal(letGoOf(-401.5, 803), 0.5)
  assert.equal(letGoOf(-803, 803), 1)
  assert.equal(letGoOf(-2000, 803), 1)
  assert.equal(letGoOf(-100, 0), 0)
})

test('the campuses go the way they came in, backwards, each name whole once half its pin is gone', () => {
  const count = 4
  // Held, all of them; past the places' beat, none.
  for (let i = 0; i < count; i++) {
    assert.equal(placeLeft(0, i, count), 1)
    assert.equal(placeLeft(LET_GO.places[1], i, count), 0)
  }
  // The last in is the first to go, and each is gone before the one that came in before it.
  const halfGone = (i: number) => {
    let k = 0
    while (placeLeft(k, i, count) > 0.5) k += 0.0005
    return k
  }
  for (let i = 1; i < count; i++) assert.ok(halfGone(i) < halfGone(i - 1), `place ${i} goes before ${i - 1}`)
  // Never coming back while the page goes on.
  for (let i = 0; i < count; i++) {
    let was = 1
    for (let k = 0; k <= 1; k += 0.01) {
      const left = placeLeft(k, i, count)
      assert.ok(left <= was + 1e-12)
      was = left
    }
  }
})

test('the night climbs evenly from nothing until the band is past the top', () => {
  assert.equal(nightDepth(0), 0)
  assert.equal(nightDepth(-1), 0)
  const end = nightDepth(LET_GO.night[1])
  // Far enough that the band, wandering, is over the city's top.
  assert.ok(end - LET_GO.band * (1 + LET_GO.ragged) >= 1 - 1e-9)
  assert.equal(nightDepth(2), end)
  const step = nightDepth(0.2) - nightDepth(0.1)
  assert.ok(Math.abs(nightDepth(0.6) - nightDepth(0.5) - step) < 1e-9, 'evenly with the scroll')
})

test('the band wanders, but never more than its own reach', () => {
  for (let x = 0; x < 3000; x += 7) assert.ok(Math.abs(wander(x)) <= 1)
  const seen = Array.from({ length: 200 }, (_, i) => wander(i * 6))
  assert.ok(Math.max(...seen) - Math.min(...seen) > 1, 'it moves the edge up and down across a screen')
})

test('held, nothing of the city is under the night', () => {
  for (const screen of SCREENS) {
    const image = nightImage(screen.width, screen.height, screen.grain)
    assert.equal(paintNight(image, 0, screen), 'none')
    assert.equal(image.width, 0)
  }
})

test('the night comes up out of the foot, whole under the band and none over it', () => {
  for (const screen of SCREENS) {
    const image = nightImage(screen.width, screen.height, screen.grain)
    for (const k of [0.01, 0.1, 0.3, 0.6, 0.9]) {
      assert.equal(paintNight(image, k, screen), 'part', `k ${k}`)
      const depth = nightDepth(k)
      for (let x = 1; x < screen.width; x += 37) {
        // At the foot, from the first px of the move, nearly all of it is the night.
        assert.ok(coverAt(image, x, screen.height - 1) > 0.7, `foot at k ${k}`)
        // Down the canvas it only ever thickens.
        let was = 0
        for (let y = 0; y < screen.height; y += image.scale) {
          const cover = coverAt(image, x, y)
          assert.ok(cover >= was - 1e-6, `thickens downward at k ${k}, x ${x}, y ${y}`)
          was = cover
        }
        // Over where it has reached, the city is untouched.
        const over = screen.height * (1 - depth - LET_GO.ragged * Math.min(depth, LET_GO.band)) - image.scale * 2
        if (over > 0) assert.equal(coverAt(image, x, over), 0, `over the band at k ${k}`)
      }
    }
  }
})

test('as the page goes on, the night only ever covers more', () => {
  const screen = SCREENS[0]
  const image = nightImage(screen.width, screen.height, screen.grain)
  const before = new Map<string, number>()
  for (let k = 0.02; k <= 1; k += 0.02) {
    paintNight(image, k, screen)
    for (let x = 5; x < screen.width; x += 61)
      for (let y = 5; y < screen.height; y += 29) {
        const key = `${x},${y}`
        const cover = coverAt(image, x, y)
        assert.ok(cover >= (before.get(key) ?? 0) - 1e-6, `k ${k.toFixed(2)} at ${key}`)
        before.set(key, cover)
      }
  }
})

test('by the end of the let-go the whole city is the night', () => {
  for (const screen of SCREENS) {
    const image = nightImage(screen.width, screen.height, screen.grain)
    assert.equal(paintNight(image, LET_GO.night[1], screen), 'all')
    for (let x = 1; x < screen.width; x += 23) for (let y = 1; y < screen.height; y += 19) assert.equal(coverAt(image, x, y), 1)
  }
})
