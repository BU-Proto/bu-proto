// The site's one way of drawing light: ordered dithering, by the rule measured on the print the
// look is taken from.
//
// The screen is a lattice of small square cells, turned a few degrees, and every cell is one flat
// ink. The picture under the cells is not a colour but three amounts of light, red, green and blue,
// each from 0 to 1. A cell reads each of the three against its own rank in one 8 × 8 Bayer matrix:
// red is on in the cell when the picture's red is over the cell's threshold, green the same, and
// blue climbs three steps (night, dusk, royal) the same way. What is on in a cell picks its ink.
//
// The three share the one matrix, so they nest: under red 0.9, green 0.3, the lowest ranks are
// yellow, the next red, and the last tenth stays dark. That is the print's grain: red with dark
// gaps and yellow sparks, white with pink and a few dark cells, cyan in royal in dusk. Tone is
// never a blend, only the share of cells that are on. On the print, 96 to 98 cells in 100 of each
// of the three follow the matrix this way.
//
// Everything is here once, as numbers, so the GPU (webglRenderer), the fallback (canvasRenderer)
// and anything else that dithers draw the same.

/** How far the lattice is turned, clockwise, in degrees: measured on the reference print. */
export const TILT_DEG = 14.9
export const TILT = (TILT_DEG * Math.PI) / 180

export type RGB = readonly [number, number, number]

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** Blue's steps above the ground: night, dusk, royal. */
export const BLUE_STEPS = 3

/**
 * The inks, as measured on the print. Kept in step with the tokens in index.css.
 */
export const INK_HEX = {
  /** The ground: what a cell is when nothing is on in it. */
  void: '#0c1d27',
  night: '#0b254a',
  dusk: '#0f3559',
  royal: '#133cdc',
  /** Green without blue's last step: the print has none, so these lead up to cyan. */
  kelp: '#175f70',
  reef: '#1e859a',
  shoal: '#25b0c8',
  cyan: '#2cdaf5',
  red: '#f93b38',
  rose: '#ea3f60',
  pink: '#f54172',
  magenta: '#e84ed2',
  gold: '#e9df5c',
  yellow: '#fbf989',
  white: '#f8fafa',
  /** The ground one step up: the faint grain of an empty sky. */
  dust: '#1c2e39',
  /** A star. */
  pale: '#a8eff5',
} as const

export type InkName = keyof typeof INK_HEX
export const INK_NAMES = Object.keys(INK_HEX) as InkName[]
/** Each ink as RGB, 0–255, in INK_NAMES' order. */
export const INKS: readonly RGB[] = INK_NAMES.map((name) => hex(INK_HEX[name]))
export const inkIndex = (name: InkName) => INK_NAMES.indexOf(name)

/** An ink's luma (Rec. 709, on its encoded values), 0–1: how bright it looks. */
const lumaOf = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
/**
 * Each ink's tone, in INK_NAMES' order: how bright it looks, from the ground (0) to white (1).
 * What the cursor's zone reads the print by (see ZONE in settings).
 */
export const INK_TONE: readonly number[] = INKS.map((ink) => {
  const ground = lumaOf(INKS[inkIndex('void')]!)
  const tone = (lumaOf(ink) - ground) / (lumaOf(INKS[inkIndex('white')]!) - ground)
  return tone < 0 ? 0 : tone > 1 ? 1 : tone
})

/**
 * What is on in a cell, as one number: red (8) and green (4) off or on, plus blue's step, 0 to
 * BLUE_STEPS. Sixteen states, and the ink each is drawn in. Red and green over a blue short of
 * royal is yellow at either step, as on the print, where yellow runs up to the white.
 */
export const stateOf = (red: boolean, green: boolean, blue: number) => (red ? 8 : 0) + (green ? 4 : 0) + blue
const STATE_INKS: readonly InkName[] = [
  'void', 'night', 'dusk', 'royal',
  'kelp', 'reef', 'shoal', 'cyan',
  'red', 'rose', 'pink', 'magenta',
  'gold', 'yellow', 'yellow', 'white',
]
export const STATE_INK: readonly number[] = STATE_INKS.map(inkIndex)
/** The ink of a cell with red and green off or on and blue at a step. */
export const inkOf = (red: boolean, green: boolean, blue: number) => STATE_INK[stateOf(red, green, blue)]!

/**
 * The 8 × 8 Bayer matrix, row by row: each cell's rank, 0 to 63. Built the usual way, a bit pair
 * per level from the low bits up, so every block of 2, 4 and 8 cells is itself evenly spread. The
 * print's matrix is this one, a few cells along.
 */
export const BAYER8: readonly number[] = Array.from({ length: 64 }, (_, k) => bayerRank(k % 8, Math.floor(k / 8)))

export function bayerRank(col: number, row: number) {
  let rank = 0
  for (let bit = 0; bit < 3; bit++) {
    const x = (col >> bit) & 1
    const y = (row >> bit) & 1
    rank = (rank << 2) | ((x ^ y) << 1) | y
  }
  return rank
}

/**
 * The bottom of the matrix, scattered. Lit strictly in rank order, the faintest light is one cell
 * in every 8 × 8 block, a regular grid of lone dots that stops dead where the light drops under its
 * threshold, and the next few steps show as bands. So each block's lowest TAIL_RANKS cells take a
 * threshold of their own, at random between TAIL_FLOOR and TAIL_RANKS / 64 (a hash of the cell,
 * TAIL_SEED): the share of cells that light thins steadily with the light, from TAIL_RANKS / 64
 * down to none at TAIL_FLOOR, and the cells that stay are scattered anywhere among those ranks,
 * so the edge of a light dissolves into the dark instead of ending on a line. The floor keeps a
 * light that only fades toward nothing, as the haze over the bands does, from dusting the whole
 * sky with lone cells. From TAIL_RANKS / 64 up the matrix is ordered as before, and the scattered
 * cells are all lit before any other, so the matrix still nests.
 */
export const TAIL_RANKS = 8
export const TAIL_FLOOR = 0.006
export const TAIL_SEED = 29

/** The threshold of a cell among a block's lowest ranks, in [TAIL_FLOOR, TAIL_RANKS / 64). */
export const tailThreshold = (col: number, row: number) => TAIL_FLOOR + (TAIL_RANKS / 64 - TAIL_FLOOR) * cellHash(col, row, TAIL_SEED)

/** A cell's threshold in (0, 1) for its rank and place: a low rank lights first. */
export const thresholdOf = (rank: number, col: number, row: number) => (rank < TAIL_RANKS ? tailThreshold(col, row) : (rank + 0.5) / 64)

/** A cell's threshold in (0, 1): a low rank lights first. */
export const thresholdAt = (col: number, row: number) => thresholdOf(bayerRank(col & 7, row & 7), col, row)

/**
 * Blue's steps are dithered wider than one step apart, as on the print, where a patch of sea holds
 * royal, dusk and night at once: a cell's rank moves it this many steps from the lowest rank to
 * the highest. Of the spreads tried against the print's cells, 1.6 to 1.9 gave the most back.
 */
export const BLUE_SPREAD = 1.8
/** Blue from 0 to 1 covers the steps and the spread's two ends, so 0 is all ground and 1 all royal. */
export const BLUE_GAIN = BLUE_STEPS - 1 + BLUE_SPREAD
export const BLUE_BIAS = (BLUE_SPREAD - 1) / 2

/** Blue's step in a cell, 0 to BLUE_STEPS, for an amount of blue and the cell's threshold. */
export function blueStep(blue: number, threshold: number) {
  const step = Math.floor(blue * BLUE_GAIN - BLUE_BIAS + BLUE_SPREAD * (0.5 - threshold) + 0.5)
  return step < 0 ? 0 : step > BLUE_STEPS ? BLUE_STEPS : step
}

/** The share of cells at or over a step of blue (1 to BLUE_STEPS), for an amount of blue. */
export function blueShare(blue: number, step: number) {
  const share = (blue * BLUE_GAIN - BLUE_BIAS - step + 0.5) / BLUE_SPREAD + 0.5
  return share < 0 ? 0 : share > 1 ? 1 : share
}

/** The ink for a cell: the picture's light under it (each 0–1) against the cell's threshold. */
export function inkFor(red: number, green: number, blue: number, threshold: number) {
  return inkOf(red > threshold, green > threshold, blueStep(blue, threshold))
}

/**
 * The ink for a cell `w` of the way from one light to another (0–1), each 0–1 as inkFor reads it.
 * The two are mixed as shares of cells, not as light: red's share, green's, and the share at or
 * over each of blue's steps, each that far from the first's to the second's. So a tone changes as
 * the print changes any tone, cell by cell in the matrix's own order, and blue's steps keep pace
 * with red and green: a white fading out goes through fewer white cells and never through yellow,
 * as the lights mixed would. Where red meets blue at its full step green comes on with them, as the
 * print lays two lights on one spot (shapes.ts lit), so the two never make magenta. At 0 it is the
 * first light's ink and at 1 the second's, wherever each keeps that rule, as the print's lights do.
 */
export function inkBetween(a: RGB, b: RGB, w: number, threshold: number) {
  const red = a[0] + (b[0] - a[0]) * w
  let blue = 0
  let full = 0
  for (let step = 1; step <= BLUE_STEPS; step++) {
    const from = blueShare(a[2], step)
    const share = from + (blueShare(b[2], step) - from) * w
    if (threshold <= share) blue++
    full = share
  }
  const green = Math.max(a[1] + (b[1] - a[1]) * w, Math.min(red, full))
  return inkOf(red > threshold, green > threshold, blue)
}

/**
 * Light added on top of the picture (the cursor's wake) is cool: all of it goes to blue and some
 * to green, so a wake over empty sky climbs night, dusk, royal and turns cyan at its heart, and
 * over red it turns the red pink and then white.
 */
export const LIFT_LIGHT: RGB = [0, 0.45, 1]

/** A stable random number in [0, 1) for a cell, the same on the CPU and the GPU. */
export function cellHash(col: number, row: number, seed = 0) {
  let h = (Math.imul(col | 0, 0x27d4eb2d) ^ (Math.imul(row | 0, 0x165667b1) + 0x9e3779b9 + Math.imul(seed, 0x85ebca6b))) >>> 0
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * What an empty sky holds. Its lowest ranks are lit one step up (two cells in every 64, and a few
 * of the next two ranks), which is all the texture the dark has; and now and then a cell is a star,
 * with its beat, a few seconds lit and a moment dimmed a step.
 */
export const SKY = {
  /** Ranks below this are dust. */
  dustRanks: 2,
  /** The share of rank 2's and rank 3's cells that are dust too. */
  dustStray: [0.2, 0.1] as const,
  /** The share of cells that are stars. */
  stars: 0.00016,
} as const

/** The ink of a cell of empty sky: the ground, dust or a star. */
export function skyInk(col: number, row: number) {
  if (cellHash(col, row, 7) < SKY.stars) return inkIndex('pale')
  const rank = bayerRank(col & 7, row & 7)
  if (rank < SKY.dustRanks) return inkIndex('dust')
  const stray = SKY.dustStray[rank - SKY.dustRanks]
  return stray !== undefined && cellHash(col, row, 3) < stray ? inkIndex('dust') : inkIndex('void')
}

const VOID_INK = inkIndex('void')

/**
 * A cell's ink, whole: the picture's light under it, any light added on top (`lift`), and the
 * sky's rules where nothing is on.
 */
export function cellInk(red: number, green: number, blue: number, lift: number, col: number, row: number) {
  const ink = inkFor(red + lift * LIFT_LIGHT[0], green + lift * LIFT_LIGHT[1], blue + lift * LIFT_LIGHT[2], thresholdAt(col, row))
  return ink === VOID_INK ? skyInk(col, row) : ink
}

/**
 * The lattice: where a point on screen falls in it, and where a cell's middle is on screen. `grain`
 * is a cell's side, in the same units as the points.
 */
export function latticeOf(grain: number, tilt = TILT) {
  const c = Math.cos(tilt)
  const s = Math.sin(tilt)
  return {
    cos: c,
    sin: s,
    /** The cell under a point. */
    cellAt: (x: number, y: number): [col: number, row: number] => [Math.floor((x * c + y * s) / grain), Math.floor((-x * s + y * c) / grain)],
    /** A cell's middle. */
    middle: (col: number, row: number): [x: number, y: number] => {
      const u = (col + 0.5) * grain
      const v = (row + 0.5) * grain
      return [u * c - v * s, u * s + v * c]
    },
  }
}

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n))
const vec3 = (rgb: RGB, scale = 255) => `vec3(${rgb.map((v) => f(Math.round((v / scale) * 1e5) / 1e5)).join(', ')})`

/**
 * The same rules as GLSL ES 3.00, for a fragment shader: `ditherInk(light, lift, cell)` gives the
 * cell's ink, sky rules included, for the picture's light (each 0–1) and the light added on top,
 * and `ditherBetween(a, b, w, cell)` its ink w of the way from one light to another (inkBetween).
 */
export const DITHER_GLSL = `
const vec3 INKS[${INKS.length}] = vec3[${INKS.length}](${INKS.map((ink) => vec3(ink)).join(', ')});
const float INK_TONE[${INKS.length}] = float[${INKS.length}](${INK_TONE.map(f).join(', ')});
const int STATE_INK[16] = int[16](${STATE_INK.join(', ')});

int bayerRank(ivec2 cell) {
  ivec2 p = cell & 7;
  int rank = 0;
  for (int bit = 0; bit < 3; bit++) {
    int x = (p.x >> bit) & 1;
    int y = (p.y >> bit) & 1;
    rank = (rank << 2) | ((x ^ y) << 1) | y;
  }
  return rank;
}

float cellHash(ivec2 cell, int seed) {
  uint h = (uint(cell.x) * 0x27d4eb2du) ^ (uint(cell.y) * 0x165667b1u + 0x9e3779b9u + uint(seed) * 0x85ebca6bu);
  h ^= h >> 15;
  h *= 0x85ebca6bu;
  h ^= h >> 13;
  h *= 0xc2b2ae35u;
  h ^= h >> 16;
  return float(h) * (1.0 / 4294967296.0);
}

float cellThreshold(ivec2 cell) {
  int rank = bayerRank(cell);
  return rank < ${TAIL_RANKS} ? ${f(TAIL_FLOOR)} + ${f(TAIL_RANKS / 64 - TAIL_FLOOR)} * cellHash(cell, ${TAIL_SEED}) : (float(rank) + 0.5) / 64.0;
}

int skyInk(ivec2 cell) {
  if (cellHash(cell, 7) < ${f(SKY.stars)}) return ${inkIndex('pale')};
  int rank = bayerRank(cell);
  if (rank < ${SKY.dustRanks}) return ${inkIndex('dust')};
  if (rank == ${SKY.dustRanks} && cellHash(cell, 3) < ${f(SKY.dustStray[0])}) return ${inkIndex('dust')};
  if (rank == ${SKY.dustRanks + 1} && cellHash(cell, 3) < ${f(SKY.dustStray[1])}) return ${inkIndex('dust')};
  return ${inkIndex('void')};
}

int ditherInk(vec3 light, float lift, ivec2 cell) {
  float threshold = cellThreshold(cell);
  light += lift * ${vec3(LIFT_LIGHT, 1)};
  int blue = clamp(int(floor(light.b * ${f(BLUE_GAIN)} - ${f(BLUE_BIAS)} + ${f(BLUE_SPREAD)} * (0.5 - threshold) + 0.5)), 0, ${BLUE_STEPS});
  int ink = STATE_INK[(light.r > threshold ? 8 : 0) + (light.g > threshold ? 4 : 0) + blue];
  return ink == ${inkIndex('void')} ? skyInk(cell) : ink;
}

// The share of cells at or over each of blue's steps, for an amount of blue (blueShare).
vec3 blueShares(float blue) {
  return clamp((blue * ${f(BLUE_GAIN)} - ${f(BLUE_BIAS)} - vec3(0.5, 1.5, 2.5)) / ${f(BLUE_SPREAD)} + 0.5, 0.0, 1.0);
}

// A cell's ink w of the way from light a to light b, mixed as shares of cells (inkBetween), sky
// rules included.
int ditherBetween(vec3 a, vec3 b, float w, ivec2 cell) {
  float threshold = cellThreshold(cell);
  vec3 shares = mix(blueShares(a.b), blueShares(b.b), w);
  float red = mix(a.r, b.r, w);
  float green = max(mix(a.g, b.g, w), min(red, shares.z));
  int blue = int(threshold <= shares.x) + int(threshold <= shares.y) + int(threshold <= shares.z);
  int ink = STATE_INK[(red > threshold ? 8 : 0) + (green > threshold ? 4 : 0) + blue];
  return ink == ${inkIndex('void')} ? skyInk(cell) : ink;
}
`
