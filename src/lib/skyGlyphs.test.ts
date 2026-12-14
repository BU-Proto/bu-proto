import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HUES } from './pixelHero.ts'
import { markOf, SKY_GLYPHS } from './skyGlyphs.ts'

const glyph = (mark: ReturnType<typeof markOf>) => (mark ? SKY_GLYPHS[mark.glyph] : null)

test('the light is typed densest, and bare ground not at all', () => {
  for (let hue = 0; hue < HUES.length; hue++) {
    for (let col = 0; col < 40; col++) {
      for (let row = 0; row < 40; row++) {
        assert.ok('@#%'.includes(glyph(markOf(hue, 0, col, row))!))
        assert.ok('%ox'.includes(glyph(markOf(hue, 1, col, row))!))
        assert.ok('x*+o'.includes(glyph(markOf(hue, 2, col, row))!))
        assert.equal(markOf(hue, 4, col, row), null)
      }
    }
  }
})

test('the faintest squares are typed one in two, like the checkers they stand for', () => {
  for (let col = 0; col < 40; col++) {
    for (let row = 0; row < 40; row++) {
      const mark = markOf(1, 3, col, row)
      if ((col + row) & 1) assert.ok('+=:'.includes(glyph(mark)!))
      else assert.equal(mark, null)
    }
  }
})

test("each square keeps its glyph, in its own hue's colours", () => {
  for (let hue = 0; hue < HUES.length; hue++) {
    for (let tone = 0; tone < 4; tone++) {
      const mark = markOf(hue, tone, 7, 11)
      if (!mark) continue
      assert.deepEqual(markOf(hue, tone, 7, 11), mark)
      assert.ok(mark.colour === hue * 2 || mark.colour === hue * 2 + 1)
    }
  }
})
