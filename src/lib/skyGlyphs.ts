// The hero's sky in characters: every square of it is typed as one glyph, in its hue, on black.
// Each square keeps its hue and tone (see pixelHero's Paint); this says only which glyph and which
// of its hue's two colours it's typed in. The light is dense (@ # %), and it thins through o x * +
// toward the window round the name, where the faintest squares are typed one in two, like the
// checkers they stand for. PixelHero draws them.

import { hash3 } from './pixelHero.ts'

/** Every glyph the sky is typed in, densest first. */
export const SKY_GLYPHS = '@#%ox*+=:'

/** A glyph, by its place in SKY_GLYPHS, and a colour: its hue's light at hue × 2, its deep after. */
export type Mark = { glyph: number; colour: number }

/** One of a band's glyphs for a square, the same one every frame. */
const pick = (band: string, col: number, row: number) => SKY_GLYPHS.indexOf(band[Math.floor(hash3(col, row, 29) * band.length)]!)

/**
 * The mark for a square of the sky, by its hue and tone (0 the strongest, 4 bare ground), at its
 * column and row on the sky's grid. Bare ground and half the faintest squares have none.
 */
export function markOf(hue: number, tone: number, col: number, row: number): Mark | null {
  const light = hue * 2
  const deep = light + 1
  const odd = (col + row) & 1
  if (tone === 0) return { glyph: pick('@#%', col, row), colour: light }
  if (tone === 1) return { glyph: pick('%ox', col, row), colour: light }
  if (tone === 2) return { glyph: pick('x*+o', col, row), colour: odd ? light : deep }
  if (tone === 3) return odd ? { glyph: pick('+=:', col, row), colour: deep } : null
  return null
}
