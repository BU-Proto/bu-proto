// npm test: the lead's tiles are drawn in the print's own inks on its tilted lattice, come in as an
// even dither, hold their sizes to a sensible number of cells, and keep each tile with its word.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOME_LEAD } from '../content/home.ts'
import { INKS, INK_NAMES } from '../dither-field/dither.ts'
import { isStill, LEAD_TILE, printTile, splitLastWord, tileGrain, tileWindow, type LeadTileName } from './leadTiles.ts'

const NAMES: LeadTileName[] = ['ask', 'idea', 'pattern', 'mark', 'globe']
/** A cell's word back to its ink's name, or 'clear'. */
const inkName = (word: number) => {
  if (word === 0) return 'clear'
  const at = INKS.findIndex(([r, g, b]) => word === (((255 << 24) | (b << 16) | (g << 8) | r) >>> 0))
  return at < 0 ? 'unknown' : INK_NAMES[at]!
}
/** The ink of the cell whose middle is nearest a point of the tile, (x, y) each 0–1 from its top left. */
function inkAt(name: LeadTileName, size: number, x: number, y: number, mark: ((x: number, y: number) => number) | null = null) {
  const grain = tileGrain(size, 2)
  const printed = printTile(name, size, grain, 0, 1, mark)
  const cos = Math.cos((14.9 * Math.PI) / 180)
  const sin = Math.sin((14.9 * Math.PI) / 180)
  const px = x * size
  const py = y * size
  const col = Math.floor((px * cos + py * sin) / grain)
  const row = Math.floor((-px * sin + py * cos) / grain)
  return inkName(printed.words[col - printed.col0 + (row - printed.row0) * printed.across]!)
}

test('a tile keeps between the fewest and the most cells across, on whole device pixels', () => {
  for (const dpr of [1, 2, 3]) {
    for (const size of [22, 27, 40, 52, 70, 90]) {
      const grain = tileGrain(size, dpr)
      assert.ok(Number.isInteger(Math.round(grain * dpr * 1e6) / 1e6), `${size}px at ${dpr}x: ${grain} is not whole device px`)
      const cells = size / grain
      // Snapping to device pixels can move it a little past either end, never far.
      assert.ok(cells >= LEAD_TILE.fewestCells * 0.75 && cells <= LEAD_TILE.mostCells * 1.25, `${size}px at ${dpr}x: ${cells} cells`)
    }
  }
  // At an ordinary size the cells are the field's own grain.
  assert.equal(tileGrain(46, 2), LEAD_TILE.grain)
})

test("the lattice window covers every corner of the tile, turned", () => {
  const size = 46
  const grain = 1.5
  const { col0, row0, across, down } = tileWindow(size, grain)
  const cos = Math.cos((14.9 * Math.PI) / 180)
  const sin = Math.sin((14.9 * Math.PI) / 180)
  for (const [x, y] of [[0, 0], [size, 0], [0, size], [size, size]] as const) {
    const col = Math.floor((x * cos + y * sin) / grain)
    const row = Math.floor((-x * sin + y * cos) / grain)
    assert.ok(col >= col0 && col < col0 + across && row >= row0 && row < row0 + down, `corner ${x},${y}`)
  }
})

test('nothing prints at no cover, every cell at full cover, and about that share between', () => {
  for (const name of NAMES) {
    const none = printTile(name, 46, 1.5, 0, 0)
    assert.ok(none.words.every((word) => word === 0), `${name} printed cells at no cover`)
    const all = printTile(name, 46, 1.5, 0, 1)
    assert.ok(all.words.every((word) => word !== 0), `${name} left cells clear at full cover`)
    const half = printTile(name, 46, 1.5, 0, 0.5)
    const share = half.words.filter((word) => word !== 0).length / half.words.length
    assert.ok(share > 0.4 && share < 0.6, `${name} at half cover printed ${share}`)
  }
})

test('every cell is one of the print inks', () => {
  for (const name of NAMES) {
    const printed = printTile(name, 46, 1.5, 0.3, 1)
    for (const word of printed.words) assert.notEqual(inkName(word), 'unknown', name)
  }
})

test('each tile is the picture it says it is', () => {
  // The idea: a gold filament in white glass, a dark screw base under it, on rose.
  assert.ok(['gold', 'yellow'].includes(inkAt('idea', 46, 0.5, 0.4)))
  assert.ok(['white', 'yellow'].includes(inkAt('idea', 46, 0.38, 0.3)))
  assert.ok(['void', 'night', 'dusk'].includes(inkAt('idea', 46, 0.5, 0.76)))
  assert.ok(['red', 'rose'].includes(inkAt('idea', 46, 0.1, 0.9)))
  // The ask: a white bubble with a royal question mark, a royal answer bubble, on cyan.
  assert.equal(inkAt('ask', 46, 0.66, 0.36), 'white')
  assert.equal(inkAt('ask', 46, 0.4, 0.2 + 0.32 * 0.1), 'royal')
  assert.equal(inkAt('ask', 46, 0.42, 0.84), 'royal')
  assert.equal(inkAt('ask', 46, 0.9, 0.08), 'cyan')
  // The mark: royal where the seal is, white paper round it.
  const seal = (x: number, y: number) => (Math.abs(x - 0.5) < 0.2 && Math.abs(y - 0.5) < 0.2 ? 1 : 0)
  assert.equal(inkAt('mark', 46, 0.5, 0.5, seal), 'royal')
  assert.equal(inkAt('mark', 46, 0.1, 0.1, seal), 'white')
  // The pattern's ground is royal, its letters cyan or white.
  const pattern = printTile('pattern', 46, 1.5, 0, 1)
  const inks = new Set(Array.from(pattern.words, inkName))
  assert.deepEqual([...inks].sort(), ['cyan', 'royal', 'white'])
})

test('only the mark stands still', () => {
  assert.deepEqual(NAMES.filter(isStill), ['mark'])
})

test('a print is kept with the word before it', () => {
  assert.deepEqual(splitLastWord('Building is easier with people'), ['Building is easier with ', 'people'])
  assert.deepEqual(splitLastWord('alone'), ['', 'alone'])
})

test('the lead keeps every fact of what Proto is, reads as sentences without its prints, and zigzags them', () => {
  const text = HOME_LEAD.map((line) => `${line.before} ${line.after}`).join(' ')
  for (const fact of ['people to ask', 'idea', 'learn to build', 'already making', 'each week', 'other builders', 'any school or none'])
    assert.ok(text.includes(fact), `missing "${fact}" in: ${text}`)
  assert.equal(text, 'Building is easier with people to ask. Bring an idea and learn to build it, or bring the thing you’re already making. At Proto each week, work on it beside other builders, at any school or none.')
  // One print a line, each a different one, always between words: toward the back of a line, then
  // toward the front of the next, by turns.
  assert.equal(new Set(HOME_LEAD.map((line) => line.tile)).size, HOME_LEAD.length)
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length
  HOME_LEAD.forEach((line, index) => {
    assert.ok(words(line.before) > 0 && words(line.after) > 0, `line ${index} puts its print at an end`)
    const place = words(line.before) / (words(line.before) + words(line.after))
    if (index % 2 === 0) assert.ok(place > 0.5, `line ${index}'s print should sit toward its back`)
    else assert.ok(place < 0.5, `line ${index}'s print should sit toward its front`)
  })
})
