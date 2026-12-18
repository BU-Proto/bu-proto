// npm test: the traveller's light, printed the field's way. The square gathers the first screen's
// swell into it, red air over white over its sea, prints to its edges, and every mark of it is a
// cell of the field's lattice in one of the print's inks.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INK_NAMES, TILT } from '../dither-field/dither.ts'
import { CLEAR, printCells, printGeometry } from '../dither-field/printLayer.ts'
import { fitSquare, grainAt, lightImage, paintTile, tilePicture, type LightImage } from './travellerLight.ts'

const DPR = 2
const GRAIN = grainAt(DPR)
const picture = tilePicture()
const SQUARE = { x: 101.3, y: 57.9, size: 24 }

/**
 * Each ink's count over the cells under a picture, printed as the page prints it (printLayer), on a
 * canvas laid just over the picture; and how many cells whose middles are under it are clear.
 */
function printed(image: LightImage) {
  const geometry = printGeometry(image.width * image.scale, image.height * image.scale, DPR, image.x, image.y)
  const local = { ...image, x: image.x - geometry.originX, y: image.y - geometry.originY }
  const cells = printCells(local, geometry, new Uint8Array(geometry.across * geometry.down))
  const { col0, row0, across, down, grainPx, fieldDpr } = geometry
  const counts = new Map<string, number>()
  let clear = 0
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const ink = cells[j * across + i]!
      const mu = (col0 + i + 0.5) * grainPx
      const mv = (row0 + j + 0.5) * grainPx
      const x = (mu * Math.cos(TILT) - mv * Math.sin(TILT)) / fieldDpr - geometry.originX - local.x
      const y = (mu * Math.sin(TILT) + mv * Math.cos(TILT)) / fieldDpr - geometry.originY - local.y
      const under = x >= 0 && y >= 0 && x < image.width * image.scale && y < image.height * image.scale
      if (ink === CLEAR) clear += +under
      else counts.set(INK_NAMES[ink]!, (counts.get(INK_NAMES[ink]!) ?? 0) + 1)
    }
  return { counts, clear }
}

test("the square's picture is the swell's light gathered: red air over its white over its sea, never sky", () => {
  const { size, light } = picture
  assert.equal(light.length, size * size * 3)
  for (const v of light) assert.ok(v >= 0 && v <= 1, `light ${v}`)
  const mean = (row: number, c: number) => {
    let sum = 0
    for (let i = 0; i < size; i++) sum += light[(row * size + i) * 3 + c]!
    return sum / size
  }
  assert.ok(mean(0, 0) > mean(0, 2) + 0.4, 'the top is warm')
  assert.ok(mean(size - 1, 2) > mean(size - 1, 0) + 0.4, 'the foot is cool')
  // Held up off the dark everywhere: some of its light is well on at every point.
  for (let k = 0; k < size * size; k++) assert.ok(Math.max(light[k * 3]!, light[k * 3 + 2]!) >= 0.3, `point ${k}`)
})

test('the square lays its points over its box exactly, a point a cell or two', () => {
  const image = lightImage(256 * 256)
  for (const box of [SQUARE, { x: 3.3, y: 7.7, size: 1999 }]) {
    const across = fitSquare(image, box, 1.5)
    assert.equal(image.x, box.x)
    assert.equal(image.y, box.y)
    assert.ok(Math.abs(across * image.scale - box.size) < 1e-9)
    assert.ok(across * across * 4 <= image.data.length)
  }
})

test('the square prints whole, every cell under it inked, in the print\'s inks and never magenta', () => {
  const image = lightImage(128 * 128)
  for (const seconds of [0, 3.7, 41]) {
    paintTile(image, picture, { box: SQUARE, seconds }, GRAIN)
    for (let k = 0; k < image.width * image.height; k++) assert.equal(image.data[k * 4 + 3], 1)
    const { counts, clear } = printed(image)
    assert.equal(clear, 0)
    assert.equal(counts.get('magenta') ?? 0, 0)
    const warmCells = (counts.get('red') ?? 0) + (counts.get('gold') ?? 0) + (counts.get('yellow') ?? 0)
    const coolCells = (counts.get('royal') ?? 0) + (counts.get('cyan') ?? 0) + (counts.get('dusk') ?? 0)
    assert.ok(warmCells > 0 && coolCells > 0, 'warm over cool')
  }
  // A square of no size paints nothing.
  paintTile(image, picture, { box: { x: 0, y: 0, size: 0 }, seconds: 0 }, GRAIN)
  for (let k = 0; k < image.width * image.height; k++) assert.equal(image.data[k * 4 + 3], 0)
})

test("the weather keeps its size against the field's cells, at every screen density", () => {
  for (const dpr of [1, 1.25, 1.5, 2, 3]) {
    const geometry = printGeometry(100, 100, dpr)
    assert.ok(Math.abs(grainAt(dpr) - geometry.grainPx / geometry.fieldDpr) < 1e-9, `density ${dpr}`)
  }
})
