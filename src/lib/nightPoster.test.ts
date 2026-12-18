// npm test: the print over the landing's posters. Folded it covers the photograph whole, in the
// photograph's own lights and darks; open it is gone; and a poster without one still has its ink.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLightImage } from '../dither-field/printLayer.ts'
import { bankAt, clearing, paintPoster, type Plate, type Poster, type PosterPhoto } from './nightPoster.ts'

/** A picture dark on its left and bright on its right. */
const plate: Plate = { across: 4, down: 2, light: Float32Array.from([0, 0, 1, 1, 0, 0, 1, 1]) }
const photo = (over: Partial<PosterPhoto> = {}): PosterPhoto => ({ left: 0, top: 0, width: 400, height: 200, plate, shown: 1, ...over })

/** The light and the cover painted at a place on a 400 × 200 poster. */
function painted(over: Partial<Poster>, x: number, y: number) {
  const image = createLightImage({ x: 0, y: 0, width: 400, height: 200 }, 4)
  paintPoster(image, { x: 0, y: 0, width: 400, height: 200, hue: 'sky', clear: 0, photo: null, ...over })
  const [red, green, blue, cover] = image.data.subarray((Math.floor(y / image.scale) * image.width + Math.floor(x / image.scale)) * 4)
  return { light: red! + green! + blue!, cover: cover! }
}

test('a folded poster is its photograph in ink, dark where it is dark', () => {
  const dark = painted({ photo: photo() }, 20, 100)
  const bright = painted({ photo: photo() }, 380, 100)
  assert.equal(dark.cover, 1)
  assert.equal(bright.cover, 1)
  assert.ok(bright.light > dark.light + 0.8)
})

test('the print follows the photograph as it is cropped', () => {
  assert.ok(painted({ photo: photo({ left: -300, width: 1000 }) }, 380, 100).light > painted({ photo: photo({ width: 1000 }) }, 380, 100).light)
})

test('the print comes away evenly as a poster opens, and is gone once it has', () => {
  assert.equal(clearing(0), 0)
  assert.equal(clearing(1), 1)
  for (let step = 1; step <= 10; step++) assert.ok(clearing(step / 10) >= clearing((step - 1) / 10))
  assert.equal(painted({ photo: photo(), clear: 1 }, 200, 100).cover, 0)
})

test('with no photograph the ink stays, open or not, and is dark behind the words', () => {
  assert.equal(painted({ clear: 1 }, 200, 100).cover, 1)
  assert.ok(painted({}, 380, 10).light > 0)
  for (const u of [0, 0.25, 0.5, 0.75, 1]) assert.ok(bankAt(u, 1) < 0.02)
})
