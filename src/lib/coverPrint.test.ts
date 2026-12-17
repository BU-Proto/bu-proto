// npm test: the cover print. A cover comes out in the field's own inks and grain, laid out in its
// frame as FitPicture lays it out, lit by the picture's own light, and brought toward one
// brightness with its darks and lights kept in order.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INK_NAMES, INKS, latticeOf, type InkName } from '../dither-field/dither.ts'
import { COVER_FIT, COVER_PRINT, fillsFrame, placePicture, printCover, printDpr, printGrainPx, printLight, toneOf, type Tone } from './coverPrint.ts'

/** A picture `width` × `height`, RGBA, every pixel from `colour(x, y)`. */
function picture(width: number, height: number, colour: (x: number, y: number) => readonly [number, number, number]) {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b] = colour(x, y)
      pixels.set([r, g, b, 255], (y * width + x) * 4)
    }
  return pixels
}

/** How many px of a print are each ink, by name. */
function inkCounts(print: Uint8ClampedArray) {
  const counts = new Map<InkName, number>()
  for (let i = 0; i < print.length; i += 4) {
    const index = INKS.findIndex(([r, g, b]) => r === print[i] && g === print[i + 1] && b === print[i + 2])
    assert.ok(index >= 0, `px ${i / 4} is not one of the field's inks`)
    const name = INK_NAMES[index]!
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return counts
}

const share = (counts: Map<InkName, number>, names: readonly InkName[]) => {
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  return names.reduce((sum, name) => sum + (counts.get(name) ?? 0), 0) / total
}

const PLAIN: Tone = { low: 0, high: 1, bend: 1, exposure: 1 }

test('a cover is printed at the field’s own density and grain', () => {
  assert.equal(printDpr(1), 1)
  assert.equal(printDpr(3), 2)
  assert.equal(printDpr(0), 1)
  assert.equal(printGrainPx(1), 2)
  assert.equal(printGrainPx(2), 3)
})

test('a picture close to its frame’s shape fills it; one far from it is shown whole over its backdrop', () => {
  assert.equal(fillsFrame(3 / 2, 20 / 13), true)
  assert.equal(fillsFrame(9 / 16, 20 / 13), false)
  assert.equal(fillsFrame(4, 20 / 13), false)

  const filled = placePicture(300, 200, 200, 130)
  assert.equal(filled.backdrop, null)
  assert.ok(filled.picture.width >= 200 && filled.picture.height >= 130, 'it covers the frame')

  const whole = placePicture(90, 160, 200, 130)
  assert.ok(whole.backdrop)
  assert.ok(Math.abs(whole.picture.height - 130) < 1e-9 && whole.picture.width < 200, 'it is shown whole')
  assert.ok(Math.abs(whole.picture.x + whole.picture.width / 2 - 100) < 1e-9, 'in the middle')
  assert.ok(Math.abs(whole.backdrop.width - 200 * COVER_FIT.backdropScale) < 1e-9, 'its backdrop fills the frame and a little more')
})

test('every px of a print is one of the field’s inks, in square cells of its grain', () => {
  const width = 90
  const height = 60
  const grain = 3
  const across = Math.ceil(width / grain)
  const down = Math.ceil(height / grain)
  const source = picture(across, down, (x, y) => [x * 8, y * 12, 255 - x * 8])
  const print = printCover(source, across, down, width, height, grain)
  assert.equal(print.length, width * height * 4)
  inkCounts(print)
  for (let i = 3; i < print.length; i += 4) assert.equal(print[i], 255, 'every px is opaque')

  // Two px in the same turned cell always share its ink.
  const lattice = latticeOf(grain)
  const cells = new Map<string, string>()
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [col, row] = lattice.cellAt(x + 0.5, y + 0.5)
      const o = (y * width + x) * 4
      const ink = `${print[o]},${print[o + 1]},${print[o + 2]}`
      const key = `${col},${row}`
      assert.equal(cells.get(key) ?? ink, ink, `cell ${key}`)
      cells.set(key, ink)
    }
})

test('dark prints as the night and light as cyan and white, never magenta', () => {
  const plate = (grey: number) => {
    const source = picture(40, 30, (x) => (x < 20 ? [grey, grey, grey] : [255 - grey, 255 - grey, 255 - grey]))
    return inkCounts(printCover(source, 40, 30, 120, 90, 3))
  }
  const counts = plate(0)
  assert.ok(share(counts, ['void', 'dust', 'night', 'dusk', 'pale']) > 0.45, 'the black half is the night')
  assert.ok(share(counts, ['cyan', 'white', 'shoal']) > 0.2, 'the white half is cyan and white')
  assert.equal(counts.get('magenta') ?? 0, 0)
})

test('a warm place leans warm and a green one toward the sea, where a grey of the same brightness stays cool', () => {
  const light = (r: number, g: number, b: number) => {
    const out = new Float32Array(3)
    printLight(r, g, b, PLAIN, out, 0)
    return out
  }
  const grey = light(140, 140, 140)
  const brick = light(200, 120, 90)
  const leaf = light(70, 180, 70)
  assert.ok(brick[0]! > grey[0]! + 0.1, 'warm brings red in')
  assert.ok(leaf[1]! > grey[1]!, 'green brings the sea’s green in')
  assert.ok(leaf[2]! < grey[2]! + 0.05, 'without raising blue to royal')
  for (const value of [...grey, ...brick, ...leaf]) assert.ok(value >= 0 && value <= 1)
})

test('a dark picture is lifted and a bright one turned down toward the key, each kept in order', () => {
  const dark = toneOf(picture(20, 20, (x) => (x < 2 ? [255, 255, 255] : [20, 20, 24])))
  assert.ok(dark.bend < 1 && dark.bend >= COVER_PRINT.lift, 'a dark screenshot is lifted')
  assert.equal(dark.exposure, 1)

  const bright = toneOf(picture(20, 20, (x) => (x < 3 ? [30, 60, 160] : [240, 240, 240])))
  assert.equal(bright.bend, 1)
  assert.ok(bright.exposure < 1 && bright.exposure >= COVER_PRINT.dim, 'a white card is turned down')

  for (const tone of [dark, bright]) {
    const out = new Float32Array(6)
    printLight(40, 40, 40, tone, out, 0)
    printLight(220, 220, 220, tone, out, 3)
    assert.ok(out[2]! < out[5]!, 'its darks stay darker than its lights')
  }
})

test('the same picture always prints the same', () => {
  const source = picture(30, 20, (x, y) => [(x * 37) % 256, (y * 53) % 256, ((x + y) * 29) % 256])
  assert.deepEqual(printCover(source, 30, 20, 90, 60, 3), printCover(source, 30, 20, 90, 60, 3))
})
