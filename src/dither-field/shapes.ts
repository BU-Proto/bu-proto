import { BLUE_STEPS, blueShare, type RGB } from './dither.ts'

/**
 * The shapes the field's light can take. Each is a small picture of light: three amounts, red,
 * green and blue, that the renderer reads cell by cell and dithers by the print's rule (see
 * dither.ts). They are painted here and stretched over the screen, so only the silhouette changes
 * from page to page, never the inks.
 */
export const SHAPES = [
  'tides',
  'limb',
  'eclipse',
  'trails',
  'ripple',
  'aurora',
  'rays',
  'strata',
  'dawn',
  'swell',
] as const
export type ShapeName = (typeof SHAPES)[number]

/**
 * A grid of light, row-major, top to bottom: red, green and blue for each point, 0–255 for none
 * to all. Sampled bilinearly over the viewport.
 */
export interface GradientMap {
  readonly width: number
  readonly height: number
  readonly data: Float32Array
}

/** Light at a point: how much of red, green and blue is on there, each 0–1. */
export type Light = RGB

const VOID: Light = [0, 0, 0]

/** Painted shapes are drawn on a 16:10 canvas, the hero's own proportion. */
const PW = 96
const PH = 60
const ASPECT = PW / PH

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const gauss = (t: number) => Math.exp(-t * t)
const mix = (a: Light, b: Light, t: number): Light => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** Lay `light` over `base` with opacity `a`. */
const over = (base: Light, light: Light, a: number): Light => mix(base, light, clamp01(a))
/**
 * Two lights on the same spot: the stronger of each, so neither dims the other. Where red meets
 * blue at its full step, green comes on with them, so the two make white as on the print, and not
 * magenta.
 */
export function lit(a: Light, b: Light): Light {
  const red = Math.max(a[0], b[0])
  const blue = Math.max(a[2], b[2])
  return [red, Math.max(a[1], b[1], Math.min(red, blueShare(blue, BLUE_STEPS))), blue]
}
export const dim = (a: Light, by: number): Light => [a[0] * by, a[1] * by, a[2] * by]

export type Stop = readonly [at: number, red: number, green: number, blue: number]

/** A run of light through stops: the amount picks a place along it. */
export function ramp(stops: readonly Stop[]) {
  return (amount: number): Light => {
    const a = clamp01(amount)
    let i = 0
    while (i < stops.length - 2 && a >= stops[i + 1]![0]) i++
    const p = stops[i]!
    const q = stops[i + 1]!
    const t = (a - p[0]) / (q[0] - p[0])
    return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t]
  }
}

/**
 * The two ways out of the dark, read off the print across its planet's edge, in shares of cells.
 *
 * Warm, from the sky down to the edge: red alone for a long way (sparse red cells, then red with
 * dark gaps, never quite whole), then green coming in under it (yellow sparks, then yellow), then
 * blue under that (white), up to a white with a tenth of its cells pink and a few dark.
 */
export const warm = ramp([
  [0, 0, 0, 0],
  [0.16, 0.16, 0, 0],
  [0.3, 0.5, 0, 0],
  [0.42, 0.75, 0.08, 0],
  [0.52, 0.88, 0.34, 0.1],
  [0.62, 0.94, 0.6, 0.3],
  [0.72, 0.96, 0.76, 0.62],
  [0.82, 0.97, 0.86, 0.86],
  [1, 0.985, 0.91, 0.95],
])
/**
 * Cool, from the night side up to the same white: night and dusk, royal coming in among them,
 * cyan among the royal, and red last, which turns the cyan white.
 */
export const cool = ramp([
  [0, 0, 0, 0],
  [0.14, 0, 0, 0.3],
  [0.28, 0, 0, 0.45],
  [0.42, 0, 0, 0.62],
  [0.56, 0, 0.04, 0.74],
  [0.68, 0, 0.25, 0.82],
  [0.78, 0, 0.5, 0.89],
  [0.86, 0.26, 0.6, 0.89],
  [0.93, 0.7, 0.73, 0.92],
  [1, 0.985, 0.91, 0.95],
])
const HOT = warm(1)

// Noise for weather: an integer hash, gradient noise over it, three octaves of that. Gradient
// noise and not value noise: its swells are round, where value noise's are square to its lattice
// and show through the dither as lozenges.

function hash(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Sixty-four directions round the circle, as (x, y) pairs. */
const SLOPES = Float32Array.from({ length: 128 }, (_, k) => (k % 2 ? Math.sin : Math.cos)((Math.floor(k / 2) / 64) * Math.PI * 2))

function slope(i: number, j: number, dx: number, dy: number, s: number) {
  const k = Math.floor(hash(i, j, s) * 64) * 2
  return SLOPES[k]! * dx + SLOPES[k + 1]! * dy
}

/** Smooth noise, 0 to 1 around a half. */
export function noise(x: number, y: number, s: number) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const top = slope(x0, y0, fx, fy, s) + (slope(x0 + 1, y0, fx - 1, fy, s) - slope(x0, y0, fx, fy, s)) * sx
  const bottom = slope(x0, y0 + 1, fx, fy - 1, s) + (slope(x0 + 1, y0 + 1, fx - 1, fy - 1, s) - slope(x0, y0 + 1, fx, fy - 1, s)) * sx
  return clamp01(0.5 + 0.75 * (top + (bottom - top) * sy))
}

/** Three octaves of the noise: the print's weather and cloud. */
export const fbm = (x: number, y: number, s: number) => 0.55 * noise(x, y, s) + 0.3 * noise(x * 2.1, y * 2.1, s + 1) + 0.15 * noise(x * 4.3, y * 4.3, s + 2)

/**
 * Paint a shape on a `width` × `height` map: `paint` gets x in 0–1.6 (so circles stay round) and
 * y in 0–1, and returns the light there.
 */
function painted(paint: (x: number, y: number) => Light, width = PW, height = PH, into?: Float32Array): GradientMap {
  const data = into ?? new Float32Array(width * height * 3)
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const c = paint((i / (width - 1)) * ASPECT, j / (height - 1))
      const o = (j * width + i) * 3
      data[o] = c[0] * 255
      data[o + 1] = c[1] * 255
      data[o + 2] = c[2] * 255
    }
  }
  return { width, height, data }
}

/** Gaussian blur in place (separable, edges clamped), sigma in map pixels. */
function soften(map: GradientMap, sigma: number, scratch: Float32Array): GradientMap {
  const { width: W, height: H, data } = map
  const r = Math.ceil(sigma * 2.5)
  const kernel = new Float32Array(2 * r + 1)
  let sum = 0
  for (let i = -r; i <= r; i++) sum += kernel[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma))
  for (let i = 0; i < kernel.length; i++) kernel[i] = kernel[i]! / sum
  const pass = (from: Float32Array, to: Float32Array, horizontal: boolean) => {
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        let r0 = 0
        let g0 = 0
        let b0 = 0
        for (let o = -r; o <= r; o++) {
          const ii = horizontal ? Math.min(W - 1, Math.max(0, i + o)) : i
          const jj = horizontal ? j : Math.min(H - 1, Math.max(0, j + o))
          const at = (jj * W + ii) * 3
          const w = kernel[o + r]!
          r0 += from[at]! * w
          g0 += from[at + 1]! * w
          b0 += from[at + 2]! * w
        }
        const out = (j * W + i) * 3
        to[out] = r0
        to[out + 1] = g0
        to[out + 2] = b0
      }
    }
  }
  pass(data, scratch, true)
  pass(scratch, data, false)
  return map
}

/**
 * The tides: the landing's first screen, in the shape it has always had. Four currents of light,
 * spread wide on the left, draw together as they cross the screen and leave through the right edge
 * as one tight, bright bundle. Each is a round tube, lit down one side.
 *
 * Their light is the print's, in the print's order from the sky down. The top current is the air:
 * red, thinning up into the empty sky and heating toward the current under it. That one is
 * white-hot. Then ice and cyan, then royal blue, each one's underside falling back toward the
 * dark, over a sea that fills the rest of the screen and goes out at its foot. Red and blue never
 * touch, as on the print: white is between them.
 *
 * The currents stay where they are. Their width ripples in place, swelling at some points as it
 * settles at others, exactly two ripples to the screen's width; and weather drifts through all of
 * it, as it does through the print: cloud that thins the red in patches and breaks the blue into
 * cyan and night.
 */
const TIDES = {
  /** Painted finer than the other shapes, so the currents' lit sides stay crisp, and softened a little. */
  width: 128,
  height: 80,
  soften: 1.5,
  /** The ripples: how far they swell and settle a current (a share of its radius), and how long one swell takes, in seconds. */
  ripple: 0.28,
  period: 10,
  /** The red's haze into the sky above the top current: how strong at the current, and how far it reaches, in screen heights. */
  haze: [0.34, 0.11] as const,
  /** Where the sea goes out at the foot of the screen, so the page under it starts on plain ground. */
  foot: [0.7, 1] as const,
  /** The most light the open sea takes: cyan among royal, short of white. */
  sea: 0.84,
  /** The weather: how far it moves the warm light and the cool, and the screen widths of it that pass in a second. */
  weather: [0.2, 0.34] as const,
  wind: 0.004,
} as const

/**
 * Each current: where it runs at the left edge, which way out of the dark its light is, how much
 * of it from the left edge to the bundle and the most its weather can bring it to, the share of
 * that its far side keeps, how much more its lit side catches, and whether the lamp over it is
 * turned over (the air is lit from below, by the white under it).
 */
const CURRENTS = [
  { base: 0.06, light: warm, amounts: [0.66, 0.56, 0.5], most: 1, shade: 0.4, shine: 0.12, lamp: 1 },
  { base: 0.22, light: warm, amounts: [0.84, 0.94, 1], most: 1, shade: 0.78, shine: 0.1, lamp: -1 },
  { base: 0.38, light: cool, amounts: [0.97, 0.92, 0.87], most: 1, shade: 0.7, shine: 0.1, lamp: -1 },
  { base: 0.54, light: cool, amounts: [0.7, 0.75, 0.8], most: TIDES.sea, shade: 0.7, shine: 0.08, lamp: -1 },
].map((current, k) => ({ ...current, warm: current.light === warm, R: 0.08 + 0.012 * k }))

/** Two whole ripples across the screen, so their effect on a current's area always cancels. */
const RIPPLE_K = (2 * 2 * Math.PI) / ASPECT

/** Light for the currents: from the upper left and front, like a studio render. */
type Vec3 = readonly [number, number, number]
const unit = (x: number, y: number, z: number): Vec3 => {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}
const LAMP = unit(-0.45, -0.7, 0.6)
const HALF = unit(LAMP[0], LAMP[1], LAMP[2] + 1)
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** An amount picked along a current, t in 0–1. */
function along(amounts: readonly number[], t: number) {
  const x = clamp01(t) * (amounts.length - 1)
  const i = Math.min(amounts.length - 2, Math.floor(x))
  return amounts[i]! + (amounts[i + 1]! - amounts[i]!) * (x - i)
}

/**
 * The currents sweep: low on the left, rising to the right in one arc that flattens as it goes,
 * the way the print's bands round its planet. The arc is steep at the left edge, so the bands
 * have climbed clear of the middle of the screen, where the seal stands, before they reach it.
 * How far it drops the left edge and lifts the right, in screen heights, and how sharply it bends.
 */
const SWEEP = { left: 0.3, right: -0.11, bend: 3 } as const
type Sweep = { readonly left: number; readonly right: number; readonly bend: number }
const sweepAt = (u: number, sweep: Sweep = SWEEP) => sweep.right + (sweep.left - sweep.right) * (1 - clamp01(u / ASPECT)) ** sweep.bend

/**
 * Where current `k` runs at `u` (measured from the left edge, 0, to the right, 1.6, so the bundle
 * sits on the right). It never moves: a gentle wave on the left that settles as they gather, on
 * the sweep they all share.
 */
function currentY(style: TideStyle, k: number, u: number): number {
  const { base } = style.currents[k]!
  const pull = smooth(style.pull[0], style.pull[1], u)
  const meet = style.meet + (k - (style.currents.length - 1) / 2) * style.gather
  return base + (meet - base) * pull + style.wave * Math.sin(style.waveFreq * u + k * 1.3) * (1 - pull) + sweepAt(u, style.sweep)
}

/** The sea under the tides, before its weather: royal, a little brighter toward the bundle. */
const seaAt = (style: TideStyle, x: number, y: number) => style.seaLevel + 0.1 * smooth(0, ASPECT, x + 0.15 * y)

/**
 * The seal stands in the middle of the first screen, in white. The most light the blue takes is
 * held lower behind it, so the brightest cloud keeps to either side: how much lower at the middle,
 * and how far that reaches across and down, in screen heights.
 */
const BERTH = { x: ASPECT / 2, y: 0.5, deep: 0.4, across: 0.3, down: 0.2 } as const
const berthAt = (x: number, y: number) => BERTH.deep * gauss(Math.hypot((x - BERTH.x) / BERTH.across, (y - BERTH.y) / BERTH.down))

/**
 * The weather at a point, about −1 to 1: broad fronts with finer cloud in them, drifting along the
 * currents.
 */
function weatherAt(style: TideStyle, x: number, y: number, blow: number) {
  // Measured from the sweep, so the fronts lie along the currents.
  const down = y - sweepAt(x, style.sweep)
  const fronts = fbm(x * style.fronts[0] - blow, down * style.fronts[1] + 0.3 * x, 11)
  const cloud = fbm(x * style.cloud[0] - blow * 1.7, down * style.cloud[1] + 0.8 * x, 23)
  return 1.3 * (fronts - 0.5) + 1.1 * (cloud - 0.5)
}

type Current = (typeof CURRENTS)[number]

/**
 * Everything that makes the tides the tides, so a picture can be the tides with one thing changed:
 * the currents, the sweep they lie on, where and how tightly they gather, the wave and ripple in
 * them, the haze over them and the sea under them, and their weather.
 */
interface TideStyle {
  readonly currents: readonly Current[]
  readonly sweep: Sweep
  /** Where the bundle runs at the right edge, how far apart the currents are in it, and where along the screen they gather. */
  readonly meet: number
  readonly gather: number
  readonly pull: readonly [number, number]
  /** The gentle wave on the left: how high, and how many to the screen. */
  readonly wave: number
  readonly waveFreq: number
  /** The ripples: how far they swell a current (a share of its radius), and how long one swell takes, in seconds. */
  readonly ripple: number
  readonly period: number
  readonly haze: readonly [number, number]
  /** The most light the open sea takes, and its light before its weather. */
  readonly sea: number
  readonly seaLevel: number
  /** How far the weather moves the warm light and the cool, how fast it blows, and its scale: fronts and cloud, along and across. */
  readonly weather: readonly [number, number]
  readonly wind: number
  readonly fronts: readonly [number, number]
  readonly cloud: readonly [number, number]
  /**
   * Night sky over the tides, as on the print: the whole picture let down `drop` screen heights
   * and pressed to `squeeze` of its height, so the top of the screen is dark ground.
   */
  readonly sky?: { readonly drop: number; readonly squeeze: number }
  /** Where the sea goes out at the foot of the screen, from and to, in screen heights. */
  readonly foot: readonly [number, number]
  /** Patches of deep navy in the blue, as on the print: how far they take its light down, 0–1. */
  readonly shadows: number
}

/** Where a point down the screen falls on the picture: a night sky lets the picture down and presses it. */
const pictureY = (style: TideStyle, screenY: number) => (style.sky ? (screenY - style.sky.drop) / style.sky.squeeze : screenY)

const TIDE: TideStyle = {
  currents: CURRENTS,
  sweep: SWEEP,
  meet: 0.3,
  gather: 0.045,
  pull: [-0.1, 1.75],
  wave: 0.035,
  waveFreq: 2.4,
  ripple: TIDES.ripple,
  period: TIDES.period,
  haze: TIDES.haze,
  sea: TIDES.sea,
  seaLevel: 0.54,
  weather: TIDES.weather,
  wind: TIDES.wind,
  fronts: [1.5, 3.4],
  cloud: [3.9, 8.1],
  foot: TIDES.foot,
  shadows: 0,
}

/**
 * The landing's picture: the tides under a night sky, as the print has them. The bands are let
 * down to the lower half of the screen on a flatter arc, rising a little to the right, the sky
 * over them dark, the blue under them patched with deep navy, and the sea reaching further down
 * before it goes out. The currents roll in waves all the way across and gather late, their width
 * swelling further, and the weather is calmer.
 */
const SWELL: TideStyle = {
  ...TIDE,
  sweep: { left: 0.14, right: -0.04, bend: 2 },
  sky: { drop: 0.47, squeeze: 0.64 },
  foot: [0.88, 1],
  shadows: 0.6,
  wave: 0.045,
  waveFreq: 4.6,
  pull: [0.2, 3.2],
  gather: 0.045,
  ripple: 0.44,
  period: 7,
  weather: [0.14, 0.24],
}

const TIDE_STYLES = {
  tides: TIDE,
  swell: SWELL,
} satisfies Record<string, TideStyle>

type TideName = keyof typeof TIDE_STYLES

/**
 * The landing's swell as two lines across the screen, where they run at rest: `red`, the upper
 * edge of its top current, where the red air turns from sparse cells to whole ones, and `crest`,
 * the middle of the white-hot current under it. `x` is across the screen, 0 to 1, and `span` the
 * part of the picture's width the screen shows (FieldSettings.span); each line is a share of the
 * screen's height down. What a page bends the field by to meet a picture of its own (the landing's
 * planet, whose air has the same two lines: renderer's FieldPicture).
 */
export function swellLines(x: number, span: readonly [number, number] = [0, 1]): { red: number; crest: number } {
  const style = SWELL
  const sky = style.sky!
  const u = (span[0] + (span[1] - span[0]) * clamp01(x)) * ASPECT
  return {
    red: sky.drop + sky.squeeze * (currentY(style, 0, u) - style.currents[0]!.R),
    crest: sky.drop + sky.squeeze * currentY(style, 1, u),
  }
}

/** Each style's buffers, repainted in place. */
const tideBuffers = new Map<TideName, { data: Float32Array; scratch: Float32Array }>()

function paintTides(time: number): GradientMap {
  return paintTideStyle('tides', time)
}

function paintTideStyle(name: TideName, time: number): GradientMap {
  const style: TideStyle = TIDE_STYLES[name]
  const CURRENTS = style.currents
  const W = TIDES.width
  const H = TIDES.height
  const n = CURRENTS.length
  let buffers = tideBuffers.get(name)
  if (!buffers) tideBuffers.set(name, (buffers = { data: new Float32Array(W * H * 3), scratch: new Float32Array(W * H * 3) }))
  const data = buffers.data
  const swell = (time * 2 * Math.PI) / style.period
  const blow = time * style.wind
  const [warmWeather, coolWeather] = style.weather

  // Each column's slice of each current: its centre, which way is "across" it, its radius and light.
  const centres = new Float32Array(W * n)
  const acrossX = new Float32Array(W * n)
  const acrossY = new Float32Array(W * n)
  const radii = new Float32Array(W * n)
  const amounts = new Float32Array(W * n)
  for (let i = 0; i < W; i++) {
    const u = (i / (W - 1)) * ASPECT
    const far = clamp01((u + 0.15) / 1.9)
    for (let k = 0; k < n; k++) {
      const o = i * n + k
      const slope = (currentY(style, k, u + 0.002) - currentY(style, k, u - 0.002)) / 0.004
      const len = Math.sqrt(1 + slope * slope)
      centres[o] = currentY(style, k, u)
      acrossX[o] = -slope / len
      acrossY[o] = 1 / len
      // The current's width ripples up and down in place: its ripples sit still along it and swell
      // and settle in turn. Neighbouring currents swell in opposite turns, so as one swells the next
      // settles and the two warm ones never grow together.
      radii[o] = CURRENTS[k]!.R * (1 + style.ripple * Math.sin(RIPPLE_K * u + k * 1.1) * Math.sin(swell + k * Math.PI))
      amounts[o] = along(CURRENTS[k]!.amounts, far)
    }
  }

  const offsets = new Float32Array(n)
  for (let j = 0; j < H; j++) {
    // Down the screen, and down the picture, which a night sky lets down and presses.
    const screenY = j / (H - 1)
    const y = pictureY(style, screenY)
    const foot = 1 - smooth(style.foot[0], style.foot[1], screenY)
    for (let i = 0; i < W; i++) {
      const x = (i / (W - 1)) * ASPECT
      const weather = weatherAt(style, x, y, blow)
      const berth = berthAt(x, screenY)
      for (let k = 0; k < n; k++) offsets[k] = (y - centres[i * n + k]!) * acrossY[i * n + k]!
      // Above the top current, its red thins out into the sky; under the lowest, the sea, lit a
      // little by the blue over it.
      const top = i * n
      const low = top + n - 1
      let c: Light = VOID
      if (offsets[0]! < 0) {
        const reach = Math.exp((offsets[0]! + radii[top]!) / style.haze[1])
        c = warm(style.haze[0] * reach * (1 + warmWeather * 2 * weather))
      } else if (offsets[n - 1]! > 0) {
        const under = offsets[n - 1]! - radii[low]!
        c = dim(cool(Math.min(style.sea - berth, seaAt(style, x, y) + amounts[low]! * 0.2 * gauss(under / 0.16) + coolWeather * weather)), foot)
      }
      // Then the currents themselves, the lower ones in front.
      for (let k = 0; k < n; k++) {
        const o = i * n + k
        const across = Math.abs(offsets[k]!) / radii[o]!
        if (across >= 1.06) continue
        const t = Math.min(1, across)
        const side = Math.sign(offsets[k]!) * t
        const current = CURRENTS[k]!
        // The lamp is above; turned over, it lights the current from below instead.
        const normal = unit(acrossX[o]! * side * -current.lamp, acrossY[o]! * side * -current.lamp, Math.sqrt(1 - t * t))
        const facing = clamp01(dot(normal, LAMP))
        const catches = Math.pow(clamp01(dot(normal, HALF)), 26)
        const shaded = amounts[o]! * (current.shade + (1 - current.shade) * facing) + current.shine * catches
        // Weather moves a current most where it is part lit, and leaves what is white-hot alone.
        const moved = shaded + (current.warm ? warmWeather : coolWeather) * weather * (1 - smooth(0.82, 1, shaded))
        c = over(c, current.light(Math.min(moved, current.most - berth)), smooth(1.06, 0.88, across) * 0.97)
      }
      if (style.shadows > 0) {
        // Deep navy in the blue, drifting with the weather; the warm light keeps clear of it.
        const patch = smooth(0.46, 0.7, fbm(x * 1.7 - blow * 0.8, y * 4.2 + 0.4 * x, 41))
        c = dim(c, 1 - style.shadows * patch * smooth(0, 0.35, c[2] - c[0]))
      }
      const p = (j * W + i) * 3
      data[p] = c[0] * 255
      data[p + 1] = c[1] * 255
      data[p + 2] = c[2] * 255
    }
  }
  return soften({ width: W, height: H, data }, TIDES.soften, buffers.scratch)
}

/**
 * The limb: a planet's edge from low orbit, as on the print. Empty sky above; then the air at the
 * edge, a long red haze, yellow, white-hot; then cloud and sea going down through cyan and royal
 * blue into the night side at the foot of the screen. It's lit from the right, so the red band
 * runs wide on the left and the right is white almost at once, and its weather drifts.
 */
const LIMB = {
  /** Painted finer than the other shapes: its edge is a thin band of the screen. */
  width: 192,
  height: 120,
  /** The planet's top, its middle and its radius, in screen heights. */
  top: 0.705,
  centre: 0.94,
  radius: 3.3,
  /** How deep the warm air runs, at the dark end and at the lit end. */
  air: [0.16, 0.07] as const,
  /** How deep the day runs under the air before night. */
  day: 0.27,
  /** The haze just outside the edge. */
  haze: 0.03,
  /** Screen widths of weather that pass in a second. */
  wind: 0.006,
} as const

let limbData: Float32Array | null = null

function paintLimb(time: number): GradientMap {
  limbData ??= new Float32Array(LIMB.width * LIMB.height * 3)
  const blow = time * LIMB.wind
  return painted(
    (x, y) => {
      const sun = smooth(0, ASPECT, x)
      const fronts = fbm(x * 1.6 + blow, y * 3.2, 11)
      const cloud = fbm(x * 4.1 - blow * 1.7, y * 8.3, 23)
      // How far under the edge, the edge itself rolling a little with the weather.
      const depth = LIMB.radius - Math.hypot(x - LIMB.centre, y - (LIMB.top + LIMB.radius)) + 0.026 * (fronts - 0.5)
      if (depth <= 0) return warm(0.3 * Math.exp(depth / LIMB.haze))
      const air = LIMB.air[0] + (LIMB.air[1] - LIMB.air[0]) * sun
      // Night comes up from the foot of the screen, whatever is there.
      const dusk = 1 - smooth(0.92, 1, y)
      if (depth < air) {
        // Slow through the red where it's dark, quick to white where it's lit.
        const rise = Math.pow(depth / air, 2.1 - 1.2 * sun)
        return dim(warm(0.3 + 0.7 * rise + 0.1 * (cloud - 0.5) * rise), dusk)
      }
      const down = (depth - air) / LIMB.day
      // Cloud lifts the sea toward white, more near the top of the day than toward night.
      const day = 1 - smooth(0, 1, down) + (0.5 * (cloud - 0.45) + 0.3 * (fronts - 0.5)) * (1 - 0.6 * down)
      return dim(cool(clamp01(0.16 + 0.84 * clamp01(day))), dusk)
    },
    LIMB.width,
    LIMB.height,
    limbData,
  )
}

/**
 * Where a page's copy stands: its title and lede run down the left of the first screen, so a
 * shape's light is held down there and comes up to full toward the right. Every page but the
 * landing is painted through it.
 */
const COPY = { dark: 0.14, from: 0.42, to: 1.2 } as const
const aside = (paint: (x: number, y: number) => Light) => (x: number, y: number) =>
  dim(paint(x, y), COPY.dark + (1 - COPY.dark) * smooth(COPY.from, COPY.to, x))

/** The trails' climb: about twenty degrees above level. */
const TRAIL_COS = Math.cos(0.36)
const TRAIL_SIN = Math.sin(0.36)
/** Each trail: where it runs across the climb, where its head is, its length, width, light, strength. */
const TRAILS: readonly [at: number, head: number, length: number, width: number, light: typeof warm, amount: number][] = [
  [0.3, 1.52, 1.3, 0.05, cool, 0.7],
  [0.5, 1.3, 1.3, 0.075, warm, 0.95],
  [0.7, 1.46, 1.6, 0.06, warm, 0.6],
  [0.93, 1.22, 1.35, 0.08, cool, 0.8],
  [1.12, 1.4, 1.5, 0.06, warm, 0.75],
]


/**
 * The dawn under the ask (the end of a page), on the painted canvas (x across 0 to ASPECT, y down 0
 * to 1). Its horizon is a wide, low U: `foot` down the middle, rising by `lift` to the screen's
 * sides, so the light cradles the ask from below. Under the horizon it is a band of warm light,
 * `heat` of the way to white down the middle and up the sides (gold, near white only at the
 * sides), settling by `settle` toward red over `deep` below it as the sea's blue (`sea`) comes up
 * under it. Above it the warm light dies out within `warm` and the blue dusk within `dusk`
 * (`blue` its strength), so the words stand in calm blue and the top stays night. `shafts` faint
 * shafts fan up from under the foot. Sized so that, with the ask settled mid-screen, the light
 * sits under the button and round the footer, well clear of the words.
 *
 * It moves, slowly: the horizon breathes by `breathe` and rolls by `roll` along its length, cloud
 * drifts through the band and the dusk (`cloud` how much it thins them), and the shafts sway.
 * Speeds are in cycles a second or canvas units a second, all slow enough to read as calm.
 */
const DAWN = {
  foot: 0.83,
  lift: 0.39,
  warm: [0.185, 0.15] as const,
  dusk: 0.54,
  blue: 0.32,
  heat: [0.64, 0.87] as const,
  settle: 0.58,
  deep: 0.44,
  sea: 0.28,
  shafts: 11,
  breathe: 0.014,
  roll: 0.03,
  cloud: 0.35,
  drift: 0.05,
} as const

const PAINTERS: Record<ShapeName, (time: number) => GradientMap> = {
  // Currents of light flowing across the landing's first screen (see paintTides).
  tides: paintTides,

  limb: paintLimb,

  // A ring of warm light around a dark disc, high on the right: the corona of an eclipse, lit
  // hottest on its lower-left rim, with a bright bead where the sun breaks through.
  eclipse: () =>
    painted(aside((x, y) => {
      const cx = 1.12
      const cy = 0.26
      const R = 0.2
      const dx = x - cx
      const dy = y - cy
      const d = Math.hypot(dx, dy)
      // 1 on the lower-left of the rim, 0 on the upper-right.
      const hot = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) - 2.4)
      if (d < R * 0.93) return VOID
      let c = cool(0.4 * gauss((d - R) / 0.34))
      c = lit(c, warm((0.55 + 0.45 * hot) * gauss((d - R) / (0.05 + 0.07 * hot))))
      const bead = Math.hypot(x - (cx + R * Math.cos(-0.75)), y - (cy + R * Math.sin(-0.75)))
      return lit(c, dim(HOT, gauss(bead / 0.07)))
    })),

  // Light trails climbing from the lower left to the upper right, like a long exposure of
  // departures: each a soft streak with a faint tail and a brighter head, bending upward as it
  // goes. No object anywhere, only the way out. For the fund, which pays for getting there.
  trails: () =>
    painted(aside((x, y) => {
      // Along the climb (u) and across it (v); the climb is tilted up to the right.
      const u = x * TRAIL_COS - y * TRAIL_SIN
      const v = x * TRAIL_SIN + y * TRAIL_COS
      // A blue dusk over the upper right, so the trails have something to climb into.
      let c = cool(0.3 * smooth(0.1, 1.3, u) * smooth(0.95, 0.2, v))
      for (const [at, head, length, width, light, amount] of TRAILS) {
        const run = (u - (head - length)) / length
        // Each trail lifts off its line as it goes, so the bundle fans a little toward the top.
        const lift = 0.3 * run * run
        const across = (v - at + lift) / (width * (0.55 + 0.45 * clamp01(run)))
        const body = gauss(across) * smooth(0, 0.7, run) * smooth(1.12, 0.96, run)
        // The head: white where the trail is newest.
        const head2 = gauss(across * 1.5) * gauss((run - 0.97) / 0.1)
        c = lit(c, light(Math.min(1, body * amount * (0.35 + 0.65 * clamp01(run)) + head2)))
      }
      return c
    })),

  // Rings rolling out from beyond the top-right corner, as if something dropped in just off the
  // page: hot near the source, cooling to blue, fading as they spread.
  ripple: () =>
    painted(aside((x, y) => {
      const d = Math.hypot(x - 1.42, y + 0.14)
      const swell = Math.pow(0.5 + 0.5 * Math.cos((2 * Math.PI * d) / 0.22), 2.4)
      const fade = smooth(1.35, 0.05, d)
      const heat = smooth(0.5, 0.12, d)
      return lit(cool(swell * fade * (0.8 - 0.45 * heat)), warm(swell * fade * heat))
    })),

  // Curtains of light hanging across the top of the page: each has a sharp, bright lower hem and
  // a long glow rising above it, warm at the left and cool at the right.
  aurora: () =>
    painted(aside((x, y) => {
      let c: Light = VOID
      const curtain = (hem: number, amp: number, phase: number, strength: number, turn: number) => {
        const edge = hem + amp * Math.sin(2.1 * x + phase) + amp * 0.45 * Math.sin(5.3 * x + phase * 1.7)
        const dy = y - edge
        // Below the hem the light stops sharply; above it, it fades slowly.
        const folds = 0.6 + 0.4 * Math.sin(11 * x + 3 * Math.sin(4 * x) + phase)
        const a = (dy > 0 ? gauss(dy / 0.05) : Math.exp(dy / 0.24) * folds) * strength
        const side = smooth(turn - 0.25, turn + 0.25, x / ASPECT)
        c = lit(c, lit(warm(a * (1 - side)), cool(a * side)))
      }
      curtain(0.2, 0.05, 2.6, 0.55, 0.25)
      curtain(0.4, 0.08, 0.4, 0.95, 0.55)
      return c
    })),

  // Shafts of light fanning down from the top-right corner, like sun through a high window:
  // white at the source, yellow and red along the shafts, a blue haze between them.
  rays: () =>
    painted(aside((x, y) => {
      const dx = x - 1.42
      const dy = y + 0.12
      const len = Math.hypot(dx, dy)
      const angle = Math.atan2(dy, dx)
      const shafts = [
        [2.02, 0.11, 1],
        [2.3, 0.08, 0.8],
        [2.52, 0.13, 1],
        [2.8, 0.08, 0.75],
        [3.0, 0.1, 0.7],
      ] as const
      let light = 0
      for (const [a, w, s] of shafts) light += s * gauss((angle - a) / w)
      light = Math.min(1, light) * smooth(1.9, 0.2, len)
      const haze = gauss((angle - 2.45) / 0.5) * smooth(1.8, 0.1, len)
      return lit(lit(cool(haze * 0.45), warm(light * (0.45 + 0.4 * smooth(1.3, 0.2, len)))), dim(HOT, gauss(len / 0.3)))
    })),

  // Bands of light laid one over another like sediment or dunes, their edges rolling, each crest
  // catching a thin line of white.
  strata: () =>
    painted(aside((x, y) => {
      const bands: readonly [base: number, amp: number, freq: number, phase: number, light: typeof warm, amount: number][] = [
        [0.07, 0.03, 2.2, 0.3, cool, 0.5],
        [0.15, 0.04, 1.7, 1.9, cool, 0.76],
        [0.24, 0.045, 2.6, 4.1, warm, 0.82],
        [0.33, 0.04, 1.9, 2.7, warm, 0.4],
        [0.43, 0.04, 2.3, 5.2, cool, 0.36],
        [0.56, 0.035, 1.6, 0.9, cool, 0.16],
      ]
      let c: Light = VOID
      for (const [base, amp, freq, phase, light, amount] of bands) {
        const edge = base + amp * Math.sin(freq * x + phase) + amp * 0.4 * Math.sin(4.7 * x + phase * 2)
        c = mix(c, light(amount), smooth(edge - 0.02, edge + 0.05, y))
        c = lit(c, dim(HOT, gauss((y - edge) / 0.012) * 0.8))
      }
      return dim(c, 1 - smooth(0.6, 0.78, y))
    })),

  // A dawn for the end of a page, coming up from the foot: a warm glow along a wide, low horizon
  // that rises a little up the screen's sides, red over it, then a blue dusk fanned with faint
  // shafts that fades out well short of the top, which stays night. It breathes and drifts (DAWN).
  dawn: (time) =>
    painted((x, y) => {
      const across = (x - ASPECT / 2) / (ASPECT / 2)
      // The horizon breathes as a whole and rolls along its length, slowly.
      const roll = noise(across * 1.6 + time * DAWN.drift, time * DAWN.drift * 0.6, 7) - 0.5
      const horizon = DAWN.foot - DAWN.lift * across * across + DAWN.breathe * Math.sin(time * 0.4) + DAWN.roll * roll
      // How far under the horizon the point is: under 0 above it, in screen heights.
      const under = y - horizon
      // Cloud drifting through it, thinning the light in soft patches.
      const cloud = 1 - DAWN.cloud * smooth(0.35, 0.75, fbm(x * 1.8 - time * DAWN.drift, y * 2.6 + time * DAWN.drift * 0.4, 11))
      const angle = Math.atan2(y - 1.35, x - ASPECT / 2)
      const sway = 0.5 * Math.sin(time * 0.13)
      const shafts = 0.5 + 0.5 * Math.cos((angle + Math.PI / 2) * DAWN.shafts + sway)
      const sky = cool(smooth(-DAWN.dusk, 0, under) * DAWN.blue * (0.75 + 0.25 * shafts) * (0.6 + 0.4 * cloud))
      // The warm light is a band along the horizon, settling toward red deeper down, where the
      // blue of the sea comes up under it: colour all the way down, not a sheet of white.
      const heat = DAWN.heat[0] + (DAWN.heat[1] - DAWN.heat[0]) * across * across
      const band = heat * cloud * smooth(-DAWN.warm[0], DAWN.warm[1], under) * (1 - DAWN.settle * smooth(DAWN.warm[1], DAWN.deep, under))
      const sea = cool(DAWN.sea * smooth(DAWN.warm[1] * 0.5, DAWN.deep, under))
      return lit(lit(sky, sea), warm(band))
    }),

  // The landing's: the tides under a night sky, rolling in waves.
  swell: (time) => paintTideStyle('swell', time),
}

/** Shapes that move on their own, and how many times a second they're repainted. */
const MOVING: Partial<Record<ShapeName, number>> = { tides: 12, limb: 8, swell: 12, dawn: 6 }

const cache = new Map<ShapeName, GradientMap>()
/** For a moving shape: which repaint its cached map is. */
const steps = new Map<ShapeName, number>()

/**
 * The light of a shape at `time` (seconds; 0 is the still pose). A still shape is painted the
 * first time it's asked for. A moving one is repainted a few times a second (into the same
 * buffer), and each repaint comes back as a new object, so a renderer can tell it has changed.
 */
export function shapeMap(name: ShapeName, time = 0): GradientMap {
  const cached = cache.get(name)
  const rate = MOVING[name]
  const step = rate ? Math.floor(time * rate) : 0
  if (cached && steps.get(name) === step) return cached
  const map = PAINTERS[name](rate ? step / rate : 0)
  cache.set(name, map)
  steps.set(name, step)
  return map
}

/**
 * A shape between two paintings: both, how far the picture is from the first to the second (0 to
 * 1), and the times they are painted for. A renderer blends them, so the picture changes every
 * frame though it is painted a few times a second. A shape that doesn't move is one painting on
 * the same clock, and time 0 is the still pose.
 */
export interface ShapeFrames {
  from: GradientMap
  to: GradientMap
  mix: number
  fromTime: number
  toTime: number
}

/** Paintings a second for a shape that doesn't move: the clock its sway is read on. */
const STILL_RATE = 12
const pairs = new Map<ShapeName, { step: number; from: GradientMap; to: GradientMap }>()

/** A moving shape painted at `time`, as a new map of its own (a moving shape paints into one buffer, so this is a copy). */
export function paintShape(name: ShapeName, time: number): GradientMap {
  const map = PAINTERS[name](time)
  return { width: map.width, height: map.height, data: map.data.slice() }
}

/**
 * A moving shape's paintings made ahead of time, off the page's thread (shapes.worker.ts): a
 * painting of the landing's swell takes a few ms, a long frame's worth on a slow laptop, twelve
 * times a second. The renderer asks for the painting after next as each comes due, and finds it
 * waiting; one that isn't back yet is painted here, as it was before there was a worker. Where
 * there are no workers (tests, an old browser) every painting is made here.
 */
const ahead = {
  worker: undefined as Worker | null | undefined,
  /** Paintings back from the worker, by `name:step`, and those asked for and not back yet. */
  ready: new Map<string, GradientMap>(),
  asked: new Set<string>(),
}

function painter(): Worker | null {
  if (ahead.worker !== undefined) return ahead.worker
  ahead.worker = null
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return null
  try {
    const worker = new Worker(new URL('./shapes.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<{ key: string; map: GradientMap }>) => {
      const { key, map } = event.data
      if (ahead.asked.delete(key)) ahead.ready.set(key, map)
    }
    // A worker that can't start (a strict policy) leaves every painting to the page.
    worker.onerror = () => {
      worker.terminate()
      ahead.worker = null
      ahead.asked.clear()
    }
    ahead.worker = worker
  } catch {
    ahead.worker = null
  }
  return ahead.worker
}

/** Painting `step` of a moving shape: the worker's, if it has come back, else painted here. */
function paintingAt(name: ShapeName, step: number, rate: number): GradientMap {
  const key = `${name}:${step}`
  const made = ahead.ready.get(key)
  if (made) {
    ahead.ready.delete(key)
    return made
  }
  ahead.asked.delete(key)
  return paintShape(name, step / rate)
}

/** Asks the worker for painting `step` of a moving shape, if it isn't asked for already, and forgets those already past. */
function paintAhead(name: ShapeName, step: number, rate: number): void {
  const worker = painter()
  if (!worker) return
  for (const key of ahead.ready.keys()) {
    const [shape, at] = key.split(':')
    if (shape !== name || Number(at) < step - 1) ahead.ready.delete(key)
  }
  const key = `${name}:${step}`
  if (ahead.asked.has(key) || ahead.ready.has(key)) return
  ahead.asked.add(key)
  worker.postMessage({ key, name, time: step / rate })
}

export function shapeFrames(name: ShapeName, time = 0): ShapeFrames {
  const rate = MOVING[name]
  if (!rate) {
    const map = shapeMap(name)
    const step = Math.floor(time * STILL_RATE)
    const mix = time === 0 ? 0 : time * STILL_RATE - step
    return { from: map, to: map, mix, fromTime: step / STILL_RATE, toTime: (step + (time === 0 ? 0 : 1)) / STILL_RATE }
  }
  const step = Math.floor(time * rate)
  let pair = pairs.get(name)
  if (!pair || pair.step !== step) {
    // Each painting is a map of its own; the two after next are asked for now, so each has two
    // paintings' time to be ready when it comes due.
    const next = pair && pair.step === step - 1
    const from = next ? pair!.to : paintingAt(name, step, rate)
    pair = { step, from, to: paintingAt(name, step + 1, rate) }
    pairs.set(name, pair)
    if (time !== 0) {
      paintAhead(name, step + 2, rate)
      paintAhead(name, step + 3, rate)
    }
  }
  if (time === 0) return { from: pair.from, to: pair.from, mix: 0, fromTime: 0, toTime: 0 }
  return { from: pair.from, to: pair.to, mix: time * rate - step, fromTime: step / rate, toTime: (step + 1) / rate }
}
