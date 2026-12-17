// The fine ramp as dither. Each glyph of the ramp stands for a block of square sub-cells, 6 across
// and 10 down in the ramp's 0.6-wide cell, so a sub-cell is square and a tenth of the line high.
// How dense the glyph is says how many of them are lit, and they light in an ordered-dither order:
// a quarter of the way up the ramp a block is a lattice of single squares, half way a
// checkerboard, three quarters the lattice's holes, at the top solid. The art font
// (scripts/dither-font.mjs, src/assets/fonts/proto-dither.ttf) and the canvas sheet
// (lib/glyphAtlas) both draw from this, so art set as text and art drawn on a canvas match.

/** The ramp, sparse to dense: what every picture set in characters is made of. */
export const FINE_RAMP = " .,:;'-~=+<>*xo%#@"

/** The block's sub-cells: square, 6 × 10 in a cell 0.6 em wide and 1 em high. */
export const SUB = { cols: 6, rows: 10 } as const
export const SUB_COUNT = SUB.cols * SUB.rows

/** The 2 × 2 Bayer classes, in the order they fill: one corner, its diagonal, then the other two. */
const CLASSES = [
  [0, 0],
  [1, 1],
  [1, 0],
  [0, 1],
] as const
/** The order one class's 3 × 5 lattice of sub-cells fills in, spread out so no row fills first. */
const SPREAD = [
  [1, 2],
  [0, 0],
  [2, 3],
  [2, 1],
  [1, 4],
  [0, 2],
  [1, 0],
  [0, 3],
  [2, 0],
  [2, 2],
  [0, 4],
  [1, 1],
  [1, 3],
  [0, 1],
  [2, 4],
] as const

/** Every sub-cell as [column, row] from the block's top left, in the order they light. */
export const LIGHT_ORDER: readonly (readonly [number, number])[] = CLASSES.flatMap(([ox, oy], k) =>
  SPREAD.map(([x, y]) => {
    // Each class starts its spread somewhere else, so the four don't fill in step.
    const cx = (x + k) % 3
    const cy = (y + k * 2) % 5
    return [cx * 2 + ox, cy * 2 + oy] as const
  }),
)

/** How many sub-cells glyph `g` lights, of a ramp whose densest glyph is `top` (0 is a space). */
export function litCount(g: number, top: number): number {
  if (g <= 0) return 0
  if (g >= top) return SUB_COUNT
  return Math.max(1, Math.round((g / top) * SUB_COUNT))
}

/** The sub-cells glyph `g` lights. */
export const litCells = (g: number, top: number) => LIGHT_ORDER.slice(0, litCount(g, top))
