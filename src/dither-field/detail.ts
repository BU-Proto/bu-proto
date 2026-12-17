// The fine weather in the picture: what keeps its tone from being smooth.
//
// A picture painted in smooth gradients dithers into the matrix's own regular weave, and reads as
// a grid of squares. The print doesn't: its tone moves at every scale down to a few cells, so its
// cells gather and thin like stipple. Measured on the print, tone eight cells across differs from
// tone thirty-two across by about 0.07 of full (red), 0.04 (green and blue), and by twice that
// between sixteen cells and sixty-four.
//
// So a second, finer layer goes through every picture before it is dithered: one small tile of
// cloud, repeated, read twice at two scales, in dither cells so it keeps its size against the
// grain. It swells and thins light that is part on and leaves alone what is fully on or fully
// off, so the empty sky stays empty and white stays white.
//
// The print's cloud is drawn out along its bands, in streaks, so the tile is too: it lies along
// one line across the screen (`lie`), stretched along it, and drifts along it. That drift is the
// field's steady motion: the grain streams one way, and because each cell has its own threshold,
// a swell passing over lights its cells one at a time, in rank order. Both renderers read the
// same tile.

import { TILT } from './dither.ts'

export const DETAIL = {
  /** The tile's side in texels. It repeats, so every octave's waves divide it. */
  size: 256,
  /** Dither cells to a texel. */
  cells: 2,
  /** Each octave: waves across the tile, and its weight. Wavelengths 128, 64, 32, 16 and 8 cells. */
  octaves: [
    [4, 1],
    [8, 0.7],
    [16, 0.5],
    [32, 0.36],
    [64, 0.26],
  ] as const,
  /** The second reading of the tile: how much finer, and how much of it. */
  second: { scale: 1.83, weight: 0.6 },
  /**
   * How much of the swing each of red, green and blue takes, set so each matches the print's
   * measure. Red takes the most, as on the print, where the red air is the most broken. Blue
   * takes the least: its steps are dithered steeply (dither's BLUE_SPREAD), so the same swing
   * moves twice the cells.
   */
  gain: [1, 0.8, 0.4],
  /** The line the cloud lies along, in degrees on screen (below zero rises to the right), and how far it is drawn out along it. */
  lie: -10,
  stretch: 4,
} as const

/** The line the cloud lies along, measured from the lattice's rows. */
const TURN = (DETAIL.lie * Math.PI) / 180 - TILT
export const DETAIL_LIE = { cos: Math.cos(TURN), sin: Math.sin(TURN) } as const

function hash(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Gradient noise that repeats every `period` lattice cells, about −0.7 to 0.7 around 0. Gradient
 * and not value noise: its swells are round, where value noise's are square to its lattice and
 * would show as a second grid under the dither's.
 */
function tiled(x: number, y: number, period: number, seed: number) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const slope = (i: number, j: number, dx: number, dy: number) => {
    const turn = hash(((i % period) + period) % period, ((j % period) + period) % period, seed) * Math.PI * 2
    return Math.cos(turn) * dx + Math.sin(turn) * dy
  }
  const top = slope(x0, y0, fx, fy) + (slope(x0 + 1, y0, fx - 1, fy) - slope(x0, y0, fx, fy)) * sx
  const bottom = slope(x0, y0 + 1, fx, fy - 1) + (slope(x0 + 1, y0 + 1, fx - 1, fy - 1) - slope(x0, y0 + 1, fx, fy - 1)) * sx
  return top + (bottom - top) * sy
}

let tile: Uint8Array | null = null

/**
 * The tile, one byte a texel, row by row: the octaves summed, centred on 128 and stretched so its
 * values spread two and a half deviations either side.
 */
export function detailTile(): Uint8Array {
  if (tile) return tile
  const { size, octaves } = DETAIL
  const raw = new Float32Array(size * size)
  let sum = 0
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let v = 0
      octaves.forEach(([waves, weight], k) => {
        v += weight * tiled(((i + 0.5) / size) * waves, ((j + 0.5) / size) * waves, waves, 31 + k)
      })
      raw[j * size + i] = v
      sum += v
    }
  const mean = sum / raw.length
  let spread = 0
  for (const v of raw) spread += (v - mean) ** 2
  const scale = 127 / (2.5 * Math.sqrt(spread / raw.length))
  tile = new Uint8Array(size * size)
  for (let k = 0; k < raw.length; k++) tile[k] = Math.max(0, Math.min(255, Math.round(128 + (raw[k]! - mean) * scale)))
  return tile
}

/** The tile at a point in texels (a texel's middle is a whole number), 0–1, round its edges. */
export function detailAt(data: Uint8Array, x: number, y: number) {
  const size = DETAIL.size
  const mask = size - 1
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const i0 = x0 & mask
  const j0 = (y0 & mask) * size
  const i1 = (x0 + 1) & mask
  const j1 = ((y0 + 1) & mask) * size
  const top = data[j0 + i0]! + (data[j0 + i1]! - data[j0 + i0]!) * fx
  const bottom = data[j1 + i0]! + (data[j1 + i1]! - data[j1 + i0]!) * fx
  return (top + (bottom - top) * fy) / 255
}

const SECOND = DETAIL.second
/** Brings the two readings' sum back to about −1 to 1. */
export const DETAIL_NORM = 2 / (1 + SECOND.weight)

/**
 * The swing at a point of the lattice (in cells, a cell's middle on the half), about −1 to 1: the
 * tile read there and again, finer. `flow` is how far each reading has drifted along the cloud's
 * line, in tiles.
 */
export function detailSwing(data: Uint8Array, col: number, row: number, flow: readonly [number, number] = [0, 0]) {
  const { cells, size, stretch } = DETAIL
  const x = (col * DETAIL_LIE.cos + row * DETAIL_LIE.sin) / (cells * stretch) - 0.5
  const y = (row * DETAIL_LIE.cos - col * DETAIL_LIE.sin) / cells - 0.5
  const first = detailAt(data, x + flow[0] * size, y) - 0.5
  const second = detailAt(data, (x + 0.5) * SECOND.scale - 0.5 + flow[1] * size, (y + 0.5) * SECOND.scale - 0.5) - 0.5
  return (first + SECOND.weight * second) * DETAIL_NORM
}

/**
 * How far a swing of 1 moves light, on the scale it is moved along: light is read as
 * 1/(1 − light) − 1/light, which runs from −∞ when it is out to ∞ when it is whole, the swing
 * is added there, and the sum is read back. At a half on, that moves it by `amount × swing`, as
 * far as it always has; toward the dark, by the square of how much is on, so a faint edge going
 * out into the empty sky keeps the even falloff the picture gives it instead of breaking into
 * patches the size of the cloud: a tenth on moves about a twelfth as far as a half on does.
 */
export const WEATHER_REACH = 8

/** Light moved by `push` along that scale; fully on and out stay as they are. */
export function pushLight(light: number, push: number) {
  if (light <= 0) return 0
  if (light >= 1) return 1
  const y = 1 / (1 - light) - 1 / light + push
  return 2 / (Math.sqrt(4 + y * y) - y + 2)
}

/**
 * One amount of light with the swing through it: most at a half on, less and less toward fully
 * on or out, and none there. It never changes which of two amounts is the greater, so what nests
 * in the picture still nests, and it never puts out light that is on, or fills what is not whole.
 */
export const weathered = (light: number, swing: number, amount: number) => pushLight(light, WEATHER_REACH * amount * swing)

/** Light in its three amounts with the swing through it, each by its gain. */
export const weatheredLight = (light: readonly [number, number, number], swing: number, amount: number): [number, number, number] => [
  weathered(light[0], swing, amount * DETAIL.gain[0]),
  weathered(light[1], swing, amount * DETAIL.gain[1]),
  weathered(light[2], swing, amount * DETAIL.gain[2]),
]

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n))

/**
 * The same in GLSL: `weather(light, cells, flow, amount)` for a point of the lattice in cells,
 * the tile on `uDetail` (repeating, linear), and the two readings' drift in tiles.
 */
export const DETAIL_GLSL = `
uniform sampler2D uDetail;

vec3 weather(vec3 light, vec2 cells, vec2 flow, float amount) {
  vec2 lie = vec2(cells.x * ${f(DETAIL_LIE.cos)} + cells.y * ${f(DETAIL_LIE.sin)}, cells.y * ${f(DETAIL_LIE.cos)} - cells.x * ${f(DETAIL_LIE.sin)});
  vec2 st = lie / vec2(${f(DETAIL.cells * DETAIL.size * DETAIL.stretch)}, ${f(DETAIL.cells * DETAIL.size)});
  float first = texture(uDetail, st + vec2(flow.x, 0.0)).r - 0.5;
  float second = texture(uDetail, st * ${f(SECOND.scale)} + vec2(flow.y, 0.0)).r - 0.5;
  float swing = (first + ${f(SECOND.weight)} * second) * ${f(DETAIL_NORM)};
  // Moved on the scale weathered() moves it on (detail.ts), and only what is part on.
  vec3 part = clamp(light, 1e-4, 1.0 - 1e-4);
  vec3 y = 1.0 / (1.0 - part) - 1.0 / part + ${f(WEATHER_REACH)} * amount * swing * vec3(${DETAIL.gain.map(f).join(', ')});
  vec3 moved = 2.0 / (sqrt(4.0 + y * y) - y + 2.0);
  return mix(moved, light, vec3(lessThanEqual(light, vec3(0.0))) + vec3(greaterThanEqual(light, vec3(1.0))));
}
`
