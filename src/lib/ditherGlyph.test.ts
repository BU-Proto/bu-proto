// The ramp as dither: the order a glyph's squares light in, and the art font built from it.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { FINE_RAMP, LIGHT_ORDER, litCells, litCount, SUB, SUB_COUNT } from './ditherGlyph.ts'

const TOP = FINE_RAMP.length - 1
const key = ([col, row]: readonly [number, number]) => row * SUB.cols + col

test('every sub-cell lights once, and a sub-cell is square in the mono cell', () => {
  assert.equal(new Set(LIGHT_ORDER.map(key)).size, SUB_COUNT)
  for (const [col, row] of LIGHT_ORDER) assert.ok(col >= 0 && col < SUB.cols && row >= 0 && row < SUB.rows)
  // The cell is 0.6 em by 1 em.
  assert.ok(Math.abs(0.6 / SUB.cols - 1 / SUB.rows) < 1e-12)
})

test('the ramp climbs: a space is empty, each glyph at least as dense as the last, the top solid', () => {
  assert.equal(litCount(0, TOP), 0)
  assert.equal(litCount(TOP, TOP), SUB_COUNT)
  for (let g = 1; g <= TOP; g++) {
    assert.ok(litCount(g, TOP) >= litCount(g - 1, TOP), `glyph ${g}`)
    assert.ok(litCount(g, TOP) >= 1)
    // A denser glyph keeps every square a sparser one lit, so a gradient never flickers.
    const below = new Set(litCells(g - 1, TOP).map(key))
    const here = new Set(litCells(g, TOP).map(key))
    for (const cell of below) assert.ok(here.has(cell))
  }
})

test('it dithers in order: a quarter is a lattice of single squares, half a checkerboard', () => {
  const quarter = LIGHT_ORDER.slice(0, SUB_COUNT / 4)
  for (const [col, row] of quarter) assert.ok(col % 2 === 0 && row % 2 === 0)
  const half = LIGHT_ORDER.slice(0, SUB_COUNT / 2)
  for (const [col, row] of half) assert.equal((col + row) % 2, 0)
  // No lit square of a sparse glyph touches another, edge or corner, across cells either.
  const sparse = litCells(3, TOP)
  for (const a of sparse)
    for (const b of sparse) {
      if (a === b) continue
      const dx = Math.min(Math.abs(a[0] - b[0]), SUB.cols - Math.abs(a[0] - b[0]))
      const dy = Math.min(Math.abs(a[1] - b[1]), SUB.rows - Math.abs(a[1] - b[1]))
      assert.ok(Math.max(dx, dy) >= 2, `${a} and ${b}`)
    }
})

test('the art font on disk is the one the script builds now', async () => {
  // Run `node scripts/dither-font.mjs` after changing the ramp or the order.
  const script: { buildFont(): Uint8Array } = await import(new URL('../../scripts/dither-font.mjs', import.meta.url).href)
  const built = Buffer.from(script.buildFont())
  const file = readFileSync(new URL('../assets/fonts/proto-dither.ttf', import.meta.url))
  assert.ok(built.equals(file), 'src/assets/fonts/proto-dither.ttf is out of date')
  // A TrueType file, with one glyph for each of the ramp's characters and .notdef.
  assert.equal(file.readUInt32BE(0), 0x00010000)
})
