// Boston at night in the print, at the end of the landing.
//
// Like the globe (lib/globeLight), this paints light, not colour: three amounts and a cover for
// each sample of a picture laid over the screen, which the print turns into the field's cells.
// The buildings are dark shapes in the cool ramp's lower steps, night, dusk and royal, their top
// edges catching a line of cyan; the streets are faint lines of royal with the avenues a step
// brighter; the parks are a dark green, the river and the harbor darker than anything, and
// Fenway's field glows under its lights. Over that the print sets single cells (cityCellsOn): the
// windows in rows of white, cyan and a little yellow, the streetlights' gold along the avenues, the
// glints on the river, and red lights on the towers' roofs and the corners of the taller blocks.
//
// The camera is lib/pixelCity's: the plane wrapped round a sphere and seen as the globe is seen,
// at first the Earth itself, so while the globe comes down on Boston the city's light can take
// over from the globe's in place (`mix`, the two lights mixed sample by sample, so its tone
// changes in the dither's own order and nothing is scattered); then a dome a few kilometres across,
// seen from a camera hanging over it, near things bigger than far ones. The ground is read from
// the city's picture of its ground (lib/bostonMap) for each sample, as finely as the sample is
// wide on the ground and no finer, between levels as it zooms, so nothing shimmers; the buildings
// are stood up, the far ones first, as boxes whose faces are lit by which way they face and how far
// off they are: far ones dark against the horizon's glow, the middle distance brightest, the
// nearest dark and large. Their windows are worked out in metres on their faces, a cell or two
// apart at the settled scale, and only those not hidden behind a nearer building are kept.
//
// The picture is painted once for each pose of the camera; once the camera is still, only the
// cells move (cityCellsOn), so the city lives for the cost of a few thousand cells a frame. No DOM
// here, and nothing made per frame that can be kept.

import { inkIndex, TILT } from '../dither-field/dither.ts'
import type { LightImage } from '../dither-field/printLayer.ts'
import { cool, warm } from '../dither-field/shapes.ts'
import { BUILDING_FLOATS, cityModel, CORE, KIND, MAP, MARK, MARK_FLOATS, METRO, type CityModel, type GroundLevel } from './bostonMap.ts'
import type { CityCamera } from './pixelCity.ts'

export type { LightImage }

/** How much taller the buildings stand than they are built: the print's skyline, not the survey's. */
export const HEIGHT = 3.2

/** The most samples the city's picture takes: a sample a cell on a big laptop's screen. */
export const CITY_SAMPLES = 640_000

/** The scale the buildings stand up from, CSS px a km: below it their roofs are the ground's. */
export const STAND_FROM = 30

/** The single cells the city holds, CITY_MARK_FLOATS each: where on the screen (x, y, CSS px), what (CITY_MARK), and a hash. */
export const CITY_MARK_FLOATS = 4
export const CITY_MARK = { window: 0, beacon: 1, glint: 2, lamp: 3, field: 4, corner: 5, cyan: 6, yellow: 7, beam: 8 } as const
/** The most cells the city's marks take. */
export const CITY_MARKS = 90_000

export type CityMarks = { data: Float32Array; count: number }

/** What the painter needs of the screen. */
export type CityLight = {
  camera: CityCamera
  /** The screen, CSS px, and a cell's side. */
  width: number
  height: number
  grain: number
  /** How far the city's light has taken over from the globe's, 0 to 1 (pixelCity's mix). */
  mix: number
  /** The globe's own picture this frame, while the city takes over from it; read where the city mixes into it. */
  globe?: LightImage | null
  /** How far apart the windows are on a face, km: across, and up (as drawn, HEIGHT included). */
  windows: readonly [number, number]
  /** How far up from the screen's foot the night closes over the city, CSS px: it meets the seam under the screen. */
  fade: number
  /** The most samples the picture may take. */
  most?: number
  /**
   * Boston's glow while the camera comes down on it (pixelCity's halo): where, on the plane (km),
   * how strong, 0 to 1, and its radius, CSS px. Left out or at 0, there is none.
   */
  halo?: { e: number; n: number; shown: number; size: number } | null
  /**
   * The campuses, on the plane (km), and how far each has come in, 0 to 1: their buildings lit
   * warm and their ground glowing, so they stand out of the blue city, and a beam of light standing
   * up out of each as its marker.
   */
  campuses?: readonly { e: number; n: number; shown: number }[] | null
}

/**
 * How a campus stands out: how far round its middle its buildings and ground are lit, km; how
 * much lighter its buildings' faces are; its beam, how tall at the most, CSS px, and how many
 * cells wide; and how much fewer of the rest of the city's floors are lit once they are in.
 */
export const CAMPUS = { radius: 0.38, faces: 0.16, beam: 72, beamCells: 2, dim: 0.14 } as const
/** How flat a campus's pool of light is seen, up and down against across: the view leans out over the ground. */
const POOL_FLAT = 0.55

/** A picture of light with room for a screen `width` × `height` CSS px at a sample a cell. */
export function cityImage(width: number, height: number, grain = 1.5): LightImage {
  const across = Math.ceil(width / grain) + 1
  const down = Math.ceil(height / grain) + 1
  return { width: 0, height: 0, data: new Float32Array(Math.min(CITY_SAMPLES, across * down) * 4), x: 0, y: 0, scale: grain }
}

/** Room for the city's marks. */
export const cityMarks = (): CityMarks => ({ data: new Float32Array(CITY_MARKS * CITY_MARK_FLOATS), count: 0 })

// The ramps, read once into tables.

const STEPS = 512
const COOL = new Float32Array(STEPS * 3)
const WARM = new Float32Array(STEPS * 3)
for (let k = 0; k < STEPS; k++) {
  const c = cool(k / (STEPS - 1))
  const w = warm(k / (STEPS - 1))
  for (let i = 0; i < 3; i++) {
    COOL[k * 3 + i] = c[i]!
    WARM[k * 3 + i] = w[i]!
  }
}
/** The night's own faint light on the metro's sea (bostonMap's METRO.night): what the far-off brightening leaves as it is. */
const NIGHT_BASE = cool(METRO.night[0])
const at = (amount: number) => (amount <= 0 ? 0 : amount >= 1 ? (STEPS - 1) * 3 : ((amount * (STEPS - 1) + 0.5) | 0) * 3)

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
function hash(a: number, b: number, c: number) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 982451653)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** The angle of (x, y), as Math.atan2 has it to within a hundred-thousandth of a radian, for y ≥ 0. */
function angle(y: number, x: number) {
  const ax = Math.abs(x)
  const big = Math.max(ax, y)
  if (big === 0) return 0
  const a = Math.min(ax, y) / big
  const s = a * a
  let r = ((((-0.0117212 * s + 0.05265332) * s - 0.11643287) * s + 0.19354346) * s - 0.33262347) * s * a + 0.99997726 * a
  if (y > ax) r = Math.PI / 2 - r
  if (x < 0) r = Math.PI - r
  return r
}

/**
 * What every sample of a frame shares: the camera's numbers worked out for the frame. The ground
 * is read through `F`, so its look-ups are plain numbers.
 */
const F = {
  cx: 0, cy: 0, r: 1, near: 0, R: 1, pe: 0, pn: 0,
  // The view's east, north and forward, each as its part along the pole's up, east and north.
  eU: 0, eE: 0, eN: 0, nU: 0, nE: 0, nN: 0, fU: 0, fE: 0, fN: 0,
  // And the pole's up, east and north as seen: x, y and depth.
  Ux: 0, Uy: 0, Ud: 0, Ex: 0, Ey: 0, Ed: 0, Nx: 0, Ny: 0, Nd: 0,
}

/** Where a point of the plane `h` km over the ground is seen, into SEEN: x, y, its depth (unit) and how much bigger nearness draws it. */
const SEEN = new Float64Array(4)
function see(e: number, n: number, h: number) {
  const de = e - F.pe
  const dn = n - F.pn
  const d = Math.sqrt(de * de + dn * dn)
  const a = d / F.R
  const c = Math.cos(a)
  const s = d > 1e-12 ? Math.sin(a) / d : 1 / F.R
  const lift = 1 + h / F.R
  const u = c * lift
  const pe = s * de * lift
  const pn = s * dn * lift
  const x = u * F.Ux + pe * F.Ex + pn * F.Nx
  const y = u * F.Uy + pe * F.Ey + pn * F.Ny
  const depth = u * F.Ud + pe * F.Ed + pn * F.Nd
  const big = F.r / (1 - F.near * depth)
  SEEN[0] = F.cx + x * big
  SEEN[1] = F.cy - y * big
  SEEN[2] = depth / lift
  SEEN[3] = big
}

/**
 * A picture of ground's light (the city's, or the metro's round it, `half` km either side) at a
 * point of the plane, `level` levels down (fractions read between two), into GROUND_LIGHT.
 */
const GROUND_LIGHT = new Float64Array(3)
function groundLight(levels: readonly GroundLevel[], half: number, e: number, n: number, level: number) {
  const top = levels.length - 1
  const l0 = level <= 0 ? 0 : level >= top ? top : level | 0
  const w = level <= 0 || level >= top ? 0 : level - l0
  bilinear(levels[l0]!, half, e, n)
  if (w > 0.02) {
    const r = GROUND_LIGHT[0]!
    const g = GROUND_LIGHT[1]!
    const b = GROUND_LIGHT[2]!
    bilinear(levels[l0 + 1]!, half, e, n)
    GROUND_LIGHT[0] = r + (GROUND_LIGHT[0]! - r) * w
    GROUND_LIGHT[1] = g + (GROUND_LIGHT[1]! - g) * w
    GROUND_LIGHT[2] = b + (GROUND_LIGHT[2]! - b) * w
  }
}
function bilinear({ size, texel, data }: GroundLevel, half: number, e: number, n: number) {
  let fx = (e + half) / texel - 0.5
  let fy = (half - n) / texel - 0.5
  fx = fx < 0 ? 0 : fx > size - 1.001 ? size - 1.001 : fx
  fy = fy < 0 ? 0 : fy > size - 1.001 ? size - 1.001 : fy
  const i = fx | 0
  const j = fy | 0
  const u = fx - i
  const v = fy - j
  const o = (j * size + i) * 3
  const o2 = o + size * 3
  for (let c = 0; c < 3; c++) {
    const a = data[o + c]! + (data[o + 3 + c]! - data[o + c]!) * u
    const b = data[o2 + c]! + (data[o2 + 3 + c]! - data[o2 + c]!) * u
    GROUND_LIGHT[c] = (a + (b - a) * v) / 255
  }
}

/** Reads the globe's picture at a point of the screen, into GLOBE_LIGHT (light and cover). */
const GLOBE_LIGHT = new Float64Array(4)
function globeAt(image: LightImage, x: number, y: number) {
  const { width: W, height: H, data, scale } = image
  let fx = (x - image.x) / scale - 0.5
  let fy = (y - image.y) / scale - 0.5
  if (!(W > 1 && H > 1) || fx < -0.5 || fy < -0.5 || fx > W - 0.5 || fy > H - 0.5) {
    GLOBE_LIGHT.fill(0)
    return
  }
  fx = fx < 0 ? 0 : fx > W - 1.001 ? W - 1.001 : fx
  fy = fy < 0 ? 0 : fy > H - 1.001 ? H - 1.001 : fy
  const i = fx | 0
  const j = fy | 0
  const u = fx - i
  const v = fy - j
  const o = (j * W + i) * 4
  const o2 = o + W * 4
  for (let c = 0; c < 4; c++) {
    const a = data[o + c]! + (data[o + 4 + c]! - data[o + c]!) * u
    const b = data[o2 + c]! + (data[o2 + 4 + c]! - data[o2 + c]!) * u
    GLOBE_LIGHT[c] = a + (b - a) * v
  }
}

/** Which face of which building each sample shows, 0 for the ground: windows hidden behind a nearer building are left out by it. */
let ids = new Int32Array(0)
/** The buildings in sight this frame, and how near each is, to stand them up far ones first. */
let order = new Uint32Array(0)
let nearness = new Float64Array(0)
/** Each building's corners as seen this frame: eight points, the ground's four then the roof's, x and y each. */
let cornersSeen = new Float64Array(0)

/**
 * How bright a building is for how far off it is: the far skyline dark against the horizon's glow,
 * the middle distance brightest, the nearest dark and large. `depth` is how near, 0 at the
 * horizon to 1 under the camera.
 */
const layer = (depth: number, near: number) => {
  if (near <= 0) return 1
  const far = smooth(near, near + 0.3, depth)
  const close = smooth(0.8, 1, depth)
  return 0.55 + 0.45 * far - 0.35 * close
}

/** Lays light on a sample, with its cover. */
function put(data: Float32Array, o: number, r: number, g: number, b: number) {
  data[o] = r
  data[o + 1] = g
  data[o + 2] = b
  data[o + 3] = 1
}
/** Lays a place on the cool ramp on a sample. */
function coolOn(data: Float32Array, o: number, amount: number) {
  const k = at(amount)
  put(data, o, COOL[k]!, COOL[k + 1]!, COOL[k + 2]!)
}

/**
 * A cool glow round a point (x, y, CSS px): bright within `size` CSS px of it, thinning through
 * the cool ramp into the night, laid over what is there wherever it is the brighter.
 */
function haloOn(image: LightImage, x: number, y: number, size: number, strength: number) {
  const { width: W, height: H, data, scale } = image
  const reach = size * 2.4
  const i0 = Math.max(0, Math.floor((x - reach) / scale))
  const i1 = Math.min(W - 1, Math.ceil((x + reach) / scale))
  const j0 = Math.max(0, Math.floor((y - reach) / scale))
  const j1 = Math.min(H - 1, Math.ceil((y + reach) / scale))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const dx = ((i + 0.5) * scale - x) / size
      const dy = ((j + 0.5) * scale - y) / size
      const amount = 0.92 * strength * Math.exp(-(dx * dx + dy * dy) * 0.8)
      if (amount < 0.02) continue
      const o = (j * W + i) * 4
      const k = at(amount)
      const lit = data[o + 3]! > 0
      data[o] = lit ? Math.max(data[o]!, COOL[k]!) : COOL[k]!
      data[o + 1] = lit ? Math.max(data[o + 1]!, COOL[k + 1]!) : COOL[k + 1]!
      data[o + 2] = lit ? Math.max(data[o + 2]!, COOL[k + 2]!) : COOL[k + 2]!
      data[o + 3] = 1
    }
}

/**
 * A campus's ground glowing: a pool of the cool ramp's cyan round (x, y), `radius` CSS px across
 * and `flat` of that up and down (the ground seen at a slant), brightest in the middle, laid over
 * what is there wherever it is the brighter, `strength` 0 to 1.
 */
function poolOn(image: LightImage, x: number, y: number, radius: number, flat: number, strength: number) {
  const { width: W, height: H, data, scale } = image
  const ry = Math.max(1, radius * flat)
  const i0 = Math.max(0, Math.floor((x - radius) / scale))
  const i1 = Math.min(W - 1, Math.ceil((x + radius) / scale))
  const j0 = Math.max(0, Math.floor((y - ry) / scale))
  const j1 = Math.min(H - 1, Math.ceil((y + ry) / scale))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const dx = ((i + 0.5) * scale - x) / radius
      const dy = ((j + 0.5) * scale - y) / ry
      const d = dx * dx + dy * dy
      if (d >= 1) continue
      const amount = strength * (0.46 + 0.3 * (1 - d)) * (1 - d * d)
      if (amount < 0.05) continue
      const o = (j * W + i) * 4
      const k = at(amount)
      const lit = data[o + 3]! > 0
      data[o] = lit ? Math.max(data[o]!, COOL[k]!) : COOL[k]!
      data[o + 1] = lit ? Math.max(data[o + 1]!, COOL[k + 1]!) : COOL[k + 1]!
      data[o + 2] = lit ? Math.max(data[o + 2]!, COOL[k + 2]!) : COOL[k + 2]!
      data[o + 3] = 1
    }
}

/**
 * A campus's beam: single cells (CITY_MARK.beam) in a column `cells` wide standing `tall` CSS px up
 * from (x, y), thinning out toward its top. Each holds how far up it is, so it is lit white at the
 * foot, cyan above, and scattered toward the top.
 */
function beamMarks(marks: CityMarks, image: LightImage, x: number, y: number, tall: number, grain: number, which: number) {
  const steps = Math.floor(tall / grain)
  for (let s = 0; s < steps; s++) {
    const up = s / Math.max(1, steps - 1)
    for (let c = 0; c < CAMPUS.beamCells; c++) {
      const h = hash(which * 97 + c, s, 211)
      if (h > 1 - up * 0.75) continue
      const px = x + (c - (CAMPUS.beamCells - 1) / 2) * grain
      const py = y - s * grain
      if (sampleAt(image, px, py) < 0) continue
      addMark(marks, px, py, CITY_MARK.beam, Math.min(0.999, up))
    }
  }
}

/**
 * A parallelogram of the screen filled sample by sample: its corner (ox, oy) and its two sides
 * (ax, ay) and (bx, by), each sample handed to `shade` with how far along each side it is, 0 to 1.
 */
function fill(image: LightImage, ox: number, oy: number, ax: number, ay: number, bx: number, by: number, id: number, shade: (o: number, s: number, t: number) => void) {
  const det = ax * by - ay * bx
  if (Math.abs(det) < 1e-6) return
  const { width: W, height: H, scale } = image
  const minX = Math.min(ox, ox + ax, ox + bx, ox + ax + bx)
  const maxX = Math.max(ox, ox + ax, ox + bx, ox + ax + bx)
  const minY = Math.min(oy, oy + ay, oy + by, oy + ay + by)
  const maxY = Math.max(oy, oy + ay, oy + by, oy + ay + by)
  const i0 = Math.max(0, Math.floor((minX - image.x) / scale))
  const i1 = Math.min(W - 1, Math.ceil((maxX - image.x) / scale))
  const j0 = Math.max(0, Math.floor((minY - image.y) / scale))
  const j1 = Math.min(H - 1, Math.ceil((maxY - image.y) / scale))
  const inv = 1 / det
  for (let j = j0; j <= j1; j++) {
    const y = image.y + (j + 0.5) * scale - oy
    for (let i = i0; i <= i1; i++) {
      const x = image.x + (i + 0.5) * scale - ox
      const s = (x * by - y * bx) * inv
      if (s < 0 || s > 1) continue
      const t = (ax * y - ay * x) * inv
      if (t < 0 || t > 1) continue
      const k = j * W + i
      ids[k] = id
      shade(k * 4, s, t)
    }
  }
}

/** A line laid on the picture, a sample wide, in `light`. */
function line(image: LightImage, ax: number, ay: number, bx: number, by: number, light: readonly number[]) {
  const { width: W, height: H, data, scale } = image
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / (scale * 0.5)) + 1
  for (let k = 0; k <= steps; k++) {
    const x = ax + ((bx - ax) * k) / steps
    const y = ay + ((by - ay) * k) / steps
    const i = Math.floor((x - image.x) / scale)
    const j = Math.floor((y - image.y) / scale)
    if (i < 0 || j < 0 || i >= W || j >= H) continue
    put(data, (j * W + i) * 4, light[0]!, light[1]!, light[2]!)
  }
}

/** Adds a mark, if there is room. */
function addMark(marks: CityMarks, x: number, y: number, kind: number, h: number) {
  if (marks.count >= CITY_MARKS) return
  const o = marks.count++ * CITY_MARK_FLOATS
  marks.data[o] = x
  marks.data[o + 1] = y
  marks.data[o + 2] = kind
  marks.data[o + 3] = h
}

/** The sample a point of the screen falls in, or -1 off the picture. */
function sampleAt(image: LightImage, x: number, y: number) {
  const i = Math.floor((x - image.x) / image.scale)
  const j = Math.floor((y - image.y) / image.scale)
  return i < 0 || j < 0 || i >= image.width || j >= image.height ? -1 : j * image.width + i
}

const WHITE = [0.95, 0.96, 0.97] as const
const CABLE = [0, 0.3, 0.72] as const

/**
 * The city as light, for the camera: its ground, its buildings and its glow over the horizon, into
 * `image`, and its single cells into `marks`. Placed over the whole screen; where the city's
 * ground runs out (past MAP.half), or while the globe's light still holds (`mix`), the cover
 * falls away and the globe printed under it shows. Returns whether it painted anything.
 */
export function paintCity(image: LightImage, marks: CityMarks, light: CityLight, city: CityModel = cityModel()): boolean {
  const { camera, width, height, grain } = light
  marks.count = 0
  // The picture over the screen, a sample a cell where it can be, else as few cells a sample as fit.
  const room = Math.min(light.most ?? CITY_SAMPLES, image.data.length / 4)
  let scale = grain
  while ((Math.ceil(width / scale) + 1) * (Math.ceil(height / scale) + 1) > room) scale += grain / 4
  image.scale = scale
  image.x = 0
  image.y = 0
  image.width = Math.ceil(width / scale) + 1
  image.height = Math.ceil(height / scale) + 1
  const { width: W, height: H, data } = image
  if (light.mix <= 0) {
    image.width = image.height = 0
    return false
  }
  if (ids.length < W * H) ids = new Int32Array(W * H)
  ids.fill(0, 0, W * H)

  // The frame's numbers.
  const { view, U, E, N } = camera
  const d3 = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
  F.cx = camera.cx
  F.cy = camera.cy
  F.r = camera.r
  F.near = camera.near
  F.R = camera.R
  F.pe = camera.pole[0]
  F.pn = camera.pole[1]
  F.eU = d3(view.east, U)
  F.eE = d3(view.east, E)
  F.eN = d3(view.east, N)
  F.nU = d3(view.north, U)
  F.nE = d3(view.north, E)
  F.nN = d3(view.north, N)
  F.fU = d3(view.forward, U)
  F.fE = d3(view.forward, E)
  F.fN = d3(view.forward, N)
  F.Ux = F.eU
  F.Uy = F.nU
  F.Ud = F.fU
  F.Ex = F.eE
  F.Ey = F.nE
  F.Ed = F.fE
  F.Nx = F.eN
  F.Ny = F.nN
  F.Nd = F.fN
  const near = camera.near
  const keep = 1 - near * near
  const horizon = 1 / Math.sqrt(keep)
  const glow = Math.max(grain * 5, Math.min(36, height * 0.045))
  const globe = light.globe && light.mix < 1 ? light.globe : null
  const half = MAP.half
  const edge = 12
  const texel = MAP.texel
  const r = camera.r
  const R = camera.R
  const fadeFrom = height - light.fade
  // Far off, the city is a patch of light in the night, brighter than its streets are close in, as
  // a city seen from orbit is: its light comes down to its own as the camera comes in.
  const far = 1 + 4.5 * (1 - smooth(Math.log(0.12), Math.log(12), Math.log(camera.k)))

  // The ground, a sample at a time: the point of the plane under it, and its light there.
  for (let j = 0; j < H; j++) {
    const y = (j + 0.5) * scale
    const Y = (camera.cy - y) / r
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) * scale
      const X = (x - camera.cx) / r
      const o = (j * W + i) * 4
      const rho = X * X + Y * Y
      const disc = 1 - rho * keep
      if (disc < 0) {
        // Over the horizon: the city's glow, thinning into the night.
        const past = ((Math.sqrt(rho) - horizon) * r) / glow
        if (past < 1 && light.mix >= 1) {
          coolOn(data, o, 0.3 * (1 - past) * (1 - past))
          data[o + 3] = 1
        } else data[o + 3] = 0
        continue
      }
      const d = (rho * near + Math.sqrt(disc)) / (rho * near * near + 1)
      const m = 1 - near * d
      const ux = X * m
      const uy = Y * m
      const pu = ux * F.eU + uy * F.nU + d * F.fU
      const pe = ux * F.eE + uy * F.nE + d * F.fE
      const pn = ux * F.eN + uy * F.nN + d * F.fN
      const s = Math.sqrt(pe * pe + pn * pn)
      const f = s > 1e-12 ? (angle(s, pu) / s) * R : R
      const e = F.pe + pe * f
      const n = F.pn + pn * f
      // How wide the sample is on the ground: wider the further off, and wider still where the
      // ground is seen edge on toward the horizon.
      const across = (scale * R * m) / (r * Math.max(0.06, d - near * 0.5))
      const out = Math.sqrt(e * e + n * n)
      let lr = 0
      let lg = 0
      let lb = 0
      // The city's own ground, its light thinning out past the core.
      if (out < half) {
        groundLight(city.levels, half, e, n, Math.log2(across / texel) - 0.3)
        lr = GROUND_LIGHT[0]!
        lg = GROUND_LIGHT[1]!
        lb = GROUND_LIGHT[2]!
      }
      // The metro round it, coming in where the city's thins out.
      const metro = 1 - smooth(half - 5.6, half - 0.6, half - out)
      if (metro > 0 && out < METRO.half) {
        groundLight(city.metro, METRO.half, e, n, Math.log2(across / METRO.texel) - 0.3)
        lr += GROUND_LIGHT[0]! * metro
        lg += GROUND_LIGHT[1]! * metro
        lb += GROUND_LIGHT[2]! * metro
      }
      // Far off, its lights brighter, but not the night's own faint light under them.
      lr = Math.min(1, NIGHT_BASE[0]! + Math.max(0, lr - NIGHT_BASE[0]!) * far)
      lg = Math.min(1, NIGHT_BASE[1]! + Math.max(0, lg - NIGHT_BASE[1]!) * far)
      lb = Math.min(1, NIGHT_BASE[2]! + Math.max(0, lb - NIGHT_BASE[2]!) * far)
      // The metro runs out round its edge, and the globe holds past it.
      const inside = clamp01((METRO.half - 1 - out) / edge)
      const w = light.mix * inside
      if (w <= 0) {
        data[o + 3] = 0
        continue
      }
      if (w < 1) {
        if (!globe) {
          // Without the globe's picture to mix into, the city's own thins out over the globe
          // printed under it, a cell at a time, rather than going dark.
          put(data, o, lr, lg, lb)
          data[o + 3] = w
          continue
        }
        globeAt(globe, x, y)
        const g = GLOBE_LIGHT[3]! > 0 ? 1 : 0
        lr = GLOBE_LIGHT[0]! * g * (1 - w) + lr * w
        lg = GLOBE_LIGHT[1]! * g * (1 - w) + lg * w
        lb = GLOBE_LIGHT[2]! * g * (1 - w) + lb * w
      }
      put(data, o, lr, lg, lb)
    }
  }

  // Boston's glow, in the city's own light, until its streets are big enough to hold the eye.
  const halo = light.halo
  if (halo && halo.shown > 0.01 && halo.size > 0) {
    see(halo.e, halo.n, 0)
    if (SEEN[2]! > near) haloOn(image, SEEN[0]!, SEEN[1]!, halo.size, halo.shown)
  }

  // The campuses' ground glowing under them, before their buildings stand up over it.
  const campuses = light.mix >= 1 ? light.campuses : null
  if (campuses)
    for (const campus of campuses) {
      if (!(campus.shown > 0)) continue
      see(campus.e, campus.n, 0)
      if (SEEN[2]! <= near) continue
      const radius = (CAMPUS.radius * SEEN[3]!) / camera.R
      poolOn(image, SEEN[0]!, SEEN[1]!, radius, POOL_FLAT, campus.shown)
    }

  // The buildings, stood up once they are big enough to.
  const standing = camera.k >= STAND_FROM && light.mix >= 1
  if (standing) standUp(image, marks, light, city)

  // Each campus's beam, standing up out of it: its marker.
  if (campuses)
    for (let i = 0; i < campuses.length; i++) {
      const campus = campuses[i]!
      if (!(campus.shown > 0)) continue
      see(campus.e, campus.n, 0)
      if (SEEN[2]! <= near) continue
      beamMarks(marks, image, SEEN[0]!, SEEN[1]!, CAMPUS.beam * campus.shown, grain, i)
    }

  // The ground's marks: the streetlights, the glints on the water, the ballpark's lights.
  if (standing)
    for (let k = 0; k < city.markCount; k++) {
      const o = k * MARK_FLOATS
      const kind = city.marks[o + 2]!
      see(city.marks[o]!, city.marks[o + 1]!, city.marks[o + 4]! * HEIGHT)
      if (SEEN[2]! <= near) continue
      const x = SEEN[0]!
      const y = SEEN[1]!
      const sample = sampleAt(image, x, y)
      if (sample < 0 || y > fadeFrom) continue
      if (ids[sample] !== 0 && kind !== MARK.field) continue
      addMark(marks, x, y, kind === MARK.lamp ? CITY_MARK.lamp : kind === MARK.glint ? CITY_MARK.glint : CITY_MARK.field, city.marks[o + 3]!)
    }

  // The horizon's haze over what is near it, and the night closing in at the foot.
  for (let j = 0; j < H; j++) {
    const y = (j + 0.5) * scale
    const Y = (camera.cy - y) / r
    const foot = light.fade > 0 ? smooth(fadeFrom, height, y) : 0
    for (let i = 0; i < W; i++) {
      const o = (j * W + i) * 4
      if (!(data[o + 3]! > 0)) continue
      const X = ((i + 0.5) * scale - camera.cx) / r
      const below = ((horizon - Math.sqrt(X * X + Y * Y)) * r) / (glow * 1.6)
      if (below < 1 && below > 0 && near > 0) {
        // The far edge of the city settles into the dark, all but its top line.
        const dim = below < 0.08 ? 0 : (1 - below) * 0.5
        data[o] = data[o]! * (1 - dim)
        data[o + 1] = data[o + 1]! * (1 - dim)
        data[o + 2] = data[o + 2]! * (1 - dim)
      }
      if (foot > 0) {
        data[o] = data[o]! * (1 - foot)
        data[o + 1] = data[o + 1]! * (1 - foot)
        data[o + 2] = data[o + 2]! * (1 - foot)
      }
    }
  }
  return true
}

/** The buildings in sight, stood up far ones first, with their windows and their roofs' lights. */
function standUp(image: LightImage, marks: CityMarks, light: CityLight, city: CityModel) {
  const { width, height, grain, camera } = light
  const { buildings, count } = city
  const near = camera.near
  const data = image.data
  const fadeFrom = height - light.fade
  if (order.length < count) {
    order = new Uint32Array(count)
    nearness = new Float64Array(count)
    cornersSeen = new Float64Array(count * 16)
  }
  // Which are in sight, and how near.
  let seen = 0
  const margin = 80
  for (let b = 0; b < count; b++) {
    const o = b * BUILDING_FLOATS
    const e = buildings[o]!
    const n = buildings[o + 1]!
    const ax = buildings[o + 2]!
    const ay = buildings[o + 3]!
    const hw = buildings[o + 4]!
    const hd = buildings[o + 5]!
    const tall = buildings[o + 6]! * HEIGHT
    see(e, n, 0)
    if (SEEN[2]! <= near + 0.01) continue
    const reach = (Math.hypot(hw, hd) + tall) * (SEEN[3]! / camera.R)
    if (SEEN[0]! < -margin - reach || SEEN[0]! > width + margin + reach || SEEN[1]! < -margin - reach || SEEN[1]! > height + margin + reach) continue
    nearness[b] = SEEN[2]!
    const c = b * 16
    // Across the width, the depth runs a quarter turn anticlockwise: the corners go round anticlockwise from the back left.
    const bx = -ay
    const by = ax
    for (let k = 0; k < 4; k++) {
      const su = k === 1 || k === 2 ? 1 : -1
      const sv = k >= 2 ? 1 : -1
      const ce = e + ax * hw * su + bx * hd * sv
      const cn = n + ay * hw * su + by * hd * sv
      see(ce, cn, 0)
      cornersSeen[c + k * 2] = SEEN[0]!
      cornersSeen[c + k * 2 + 1] = SEEN[1]!
      see(ce, cn, tall)
      cornersSeen[c + 8 + k * 2] = SEEN[0]!
      cornersSeen[c + 8 + k * 2 + 1] = SEEN[1]!
    }
    order[seen++] = b
  }
  const list = order.subarray(0, seen)
  list.sort((a, b) => nearness[a]! - nearness[b]!)

  const [colKm, floorKm] = light.windows
  let campus = 0
  let rim = 0
  let tone = 0
  let fade = 1
  let faceKind = 0
  let faceLength = 0
  let faceTall = 0
  let facing = 0
  const shadeFace = (o: number, s: number, t: number) => {
    // Darker toward the street, its top edge catching the light.
    const fromTop = (1 - t) * faceTall
    if (fromTop < rim && faceTall > rim * 3) {
      coolOn(data, o, 0.74 * fade + 0.1)
      return
    }
    let amount = (0.3 + 0.18 * tone + 0.07 * facing + CAMPUS.faces * campus) * fade * (0.68 + 0.32 * t)
    if (faceKind === KIND.glass) amount = (0.3 + 0.16 * (((t * faceTall) / (grain * 2)) % 1 < 0.5 ? 1 : 0)) * fade
    coolOn(data, o, amount)
    void s
    void faceLength
  }
  const shadeRoof = (o: number, s: number, t: number) => {
    const edgeS = Math.min(s, 1 - s) * faceLength
    const edgeT = Math.min(t, 1 - t) * faceTall
    if (Math.min(edgeS, edgeT) < rim && Math.min(faceLength, faceTall) > rim * 4) {
      coolOn(data, o, 0.62 * fade + 0.06)
      return
    }
    coolOn(data, o, (0.36 + 0.16 * tone + CAMPUS.faces * campus) * fade)
  }

  const campuses = light.campuses ?? null
  let campusesIn = 0
  if (campuses) for (const place of campuses) campusesIn = Math.max(campusesIn, place.shown)
  for (let q = 0; q < seen; q++) {
    const b = list[q]!
    const o = b * BUILDING_FLOATS
    const c = b * 16
    const kind = buildings[o + 8]!
    // How much it is a campus's: in full near its middle, falling off to its edge.
    campus = 0
    if (campuses)
      for (const place of campuses) {
        if (!(place.shown > 0)) continue
        const d = Math.hypot(buildings[o]! - place.e, buildings[o + 1]! - place.n) / CAMPUS.radius
        if (d < 1) campus = Math.max(campus, place.shown * (1 - smooth(0.6, 1, d)))
      }
    const tall = buildings[o + 6]! * HEIGHT
    const seed = buildings[o + 9]!
    tone = buildings[o + 7]!
    faceKind = kind
    fade = layer(nearness[b]!, near)
    rim = grain * 1.05
    const ax = buildings[o + 2]!
    const ay = buildings[o + 3]!
    // The faces that face the camera, then the roof over them.
    for (let f = 0; f < 4; f++) {
      const g = (f + 1) % 4
      const x0 = cornersSeen[c + f * 2]!
      const y0 = cornersSeen[c + f * 2 + 1]!
      const sx = cornersSeen[c + g * 2]! - x0
      const sy = cornersSeen[c + g * 2 + 1]! - y0
      const tx = cornersSeen[c + 8 + f * 2]! - x0
      const ty = cornersSeen[c + 8 + f * 2 + 1]! - y0
      if (sx * ty - sy * tx >= -1e-3) continue
      // East-facing faces a little lighter: the light is from the right, as the globe's was.
      const outE = f === 0 ? ay : f === 1 ? ax : f === 2 ? -ay : -ax
      facing = outE
      faceLength = Math.hypot(sx, sy)
      faceTall = Math.hypot(tx, ty)
      fill(image, x0, y0, sx, sy, tx, ty, b * 5 + f + 1, shadeFace)
    }
    {
      const x0 = cornersSeen[c + 8]!
      const y0 = cornersSeen[c + 9]!
      const sx = cornersSeen[c + 10]! - x0
      const sy = cornersSeen[c + 11]! - y0
      const tx = cornersSeen[c + 14]! - x0
      const ty = cornersSeen[c + 15]! - y0
      faceLength = Math.hypot(sx, sy)
      faceTall = Math.hypot(tx, ty)
      fill(image, x0, y0, sx, sy, tx, ty, b * 5 + 5, shadeRoof)
    }
    // What stands on the roof.
    const e = buildings[o]!
    const n = buildings[o + 1]!
    if (kind === KIND.dome || kind === KIND.gold) {
      const size = Math.min(buildings[o + 4]!, buildings[o + 5]!) * 0.8
      see(e, n, tall + size * 0.5)
      const radius = (size * SEEN[3]!) / camera.R
      const cx = SEEN[0]!
      const cy = SEEN[1]!
      const { width: W, height: H, scale } = image
      const i0 = Math.max(0, Math.floor((cx - radius) / scale))
      const i1 = Math.min(W - 1, Math.ceil((cx + radius) / scale))
      const j0 = Math.max(0, Math.floor((cy - radius) / scale))
      const j1 = Math.min(H - 1, Math.ceil((cy + radius * 0.6) / scale))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const dx = ((i + 0.5) * scale - cx) / radius
          const dy = ((j + 0.5) * scale - cy) / radius
          if (dx * dx + dy * dy > 1 || dy > 0.6) continue
          const lit = clamp01(0.55 + 0.45 * (dx * 0.6 - dy * 0.8))
          const k = j * W + i
          ids[k] = b * 5 + 5
          if (kind === KIND.gold) {
            const w = at(0.45 + 0.3 * lit)
            put(data, k * 4, WARM[w]!, WARM[w + 1]!, WARM[w + 2]! * 0.3)
          } else coolOn(data, k * 4, 0.62 + 0.36 * lit)
        }
    } else if (kind === KIND.spire) {
      see(e, n, tall)
      const bx = SEEN[0]!
      const by = SEEN[1]!
      see(e, n, tall + 0.03 * HEIGHT)
      line(image, bx, by, SEEN[0]!, SEEN[1]!, WHITE)
    } else if (kind === KIND.sign) {
      // The Citgo sign: a square of red standing on the roof, facing the square.
      see(e - ax * 0.009, n - ay * 0.009, tall)
      const x0 = SEEN[0]!
      const y0 = SEEN[1]!
      see(e + ax * 0.009, n + ay * 0.009, tall)
      const sx = SEEN[0]! - x0
      const sy = SEEN[1]! - y0
      see(e - ax * 0.009, n - ay * 0.009, tall + 0.016 * HEIGHT)
      fill(image, x0, y0, sx, sy, SEEN[0]! - x0, SEEN[1]! - y0, b * 5 + 5, (k) => put(data, k, 1, 0.06, 0.12))
    }

    // The windows, on the faces that face the camera, where nothing nearer hides them.
    if (light.mix >= 1 && camera.k > STAND_FROM * 2 && (buildings[o + 6]! >= 0.016 || kind !== KIND.plain))
      for (let f = 0; f < 4; f++) {
        const g = (f + 1) % 4
        const x0 = cornersSeen[c + f * 2]!
        const y0 = cornersSeen[c + f * 2 + 1]!
        const sx = cornersSeen[c + g * 2]! - x0
        const sy = cornersSeen[c + g * 2 + 1]! - y0
        const tx = cornersSeen[c + 8 + f * 2]! - x0
        const ty = cornersSeen[c + 8 + f * 2 + 1]! - y0
        if (sx * ty - sy * tx >= -grain * grain * 2) continue
        const lengthKm = (f % 2 === 0 ? buildings[o + 4]! : buildings[o + 5]!) * 2
        const cols = Math.floor(lengthKm / colKm)
        const rows = Math.floor(tall / floorKm - 0.4)
        if (cols < 1 || rows < 1) continue
        const glassy = kind === KIND.glass
        // Lit a floor at a time: a floor's windows in a strip of one colour, a few dark among them,
        // and some floors dark.
        for (let row = 0; row < rows; row++) {
          const floor = hash(b, f * 64 + row, seed * 1e6)
          // A campus's are nearly all lit, and warm: they stand out of the blue city.
          // The rest of the city a little darker once the campuses are in, so they stand out of it.
          if (floor > (glassy ? 0.3 : 0.62) - CAMPUS.dim * campusesIn + (0.33 + CAMPUS.dim * campusesIn) * campus) continue
          const t = (row + 0.8) / (rows + 0.6)
          const colour = hash(b, f * 64 + row, 91)
          const warm = hash(b, f * 64 + row, 93) < campus * 0.85
          const ink = warm ? (colour < 0.3 ? CITY_MARK.window : CITY_MARK.yellow) : colour < 0.5 ? CITY_MARK.window : colour < 0.86 ? CITY_MARK.cyan : CITY_MARK.yellow
          for (let col = 0; col < cols; col++) {
            const gap = hash(b, f * 4096 + row * 64 + col, seed * 1e6 + 1)
            if (gap > 0.86) continue
            const s = (col + 0.5) / cols
            const x = x0 + sx * s + tx * t
            const y = y0 + sy * s + ty * t
            if (y > fadeFrom) continue
            const sample = sampleAt(image, x, y)
            if (sample < 0 || ids[sample] !== b * 5 + f + 1) continue
            // A floor comes on together, its windows a moment apart.
            addMark(marks, x, y, ink, Math.min(0.999, (floor / 0.62) * 0.85 + gap * 0.15))
          }
        }
      }
    // A tower's red light, and red on the front corners of the taller roofs.
    if (light.mix >= 1) {
      if (kind === KIND.tower || tall > 0.16) {
        see(e, n, tall)
        const sample = sampleAt(image, SEEN[0]!, SEEN[1]!)
        if (sample >= 0 && SEEN[1]! < fadeFrom) addMark(marks, SEEN[0]!, SEEN[1]!, CITY_MARK.beacon, seed)
      }
      if (tall > 0.07 * HEIGHT && seed < 0.6)
        for (const corner of [8, 10]) {
          const x = cornersSeen[c + corner]!
          const y = cornersSeen[c + corner + 1]!
          const sample = sampleAt(image, x, y)
          if (sample >= 0 && y < fadeFrom && ids[sample] === b * 5 + 5) addMark(marks, x, y, CITY_MARK.corner, (seed * 7.31 + corner) % 1)
        }
    }
  }

  // The Zakim's towers and their cables, over the river's mouth.
  const z = city.zakim
  const zh = z.height * HEIGHT
  for (const [te, tn] of z.towers) {
    see(te, tn, 0)
    const bx = SEEN[0]!
    const by = SEEN[1]!
    if (SEEN[2]! <= near) continue
    see(te, tn, zh)
    const topX = SEEN[0]!
    const topY = SEEN[1]!
    line(image, bx, by, topX, topY, WHITE)
    for (let k = 1; k <= 4; k++)
      for (const way of [-1, 1]) {
        const t = way * k * 0.075
        const along = Math.hypot(z.to[0] - z.from[0], z.to[1] - z.from[1])
        const de = ((z.to[0] - z.from[0]) / along) * t
        const dn = ((z.to[1] - z.from[1]) / along) * t
        see(te + de, tn + dn, 0.01)
        line(image, topX, topY, SEEN[0]!, SEEN[1]!, CABLE)
      }
    if (topY < fadeFrom) addMark(marks, topX, topY, CITY_MARK.beacon, te % 1)
  }
}

/** Whether the city's ground covers the whole screen, so the globe under it needn't be painted. */
export function cityCovers(camera: CityCamera, width: number, height: number): boolean {
  const r = camera.r
  const near = camera.near
  const keep = 1 - near * near
  const reach = METRO.half - 9.5
  for (const [x, y] of [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
    [width / 2, 0],
    [width / 2, height],
    [0, height / 2],
    [width, height / 2],
  ] as const) {
    const X = (x - camera.cx) / r
    const Y = (camera.cy - y) / r
    const rho = X * X + Y * Y
    const disc = 1 - rho * keep
    // Over the horizon is the night, which the globe isn't painted for either.
    if (disc < 0) {
      if (near > 0) continue
      return false
    }
    const d = (rho * near + Math.sqrt(disc)) / (rho * near * near + 1)
    const m = 1 - near * d
    const p = [X * m, Y * m, d]
    const { view, U, E, N } = camera
    const vec = (k: number) => view.east[k]! * p[0]! + view.north[k]! * p[1]! + view.forward[k]! * p[2]!
    const v = [vec(0), vec(1), vec(2)]
    const pu = v[0]! * U[0] + v[1]! * U[1] + v[2]! * U[2]
    const pe = v[0]! * E[0] + v[1]! * E[1] + v[2]! * E[2]
    const pn = v[0]! * N[0] + v[1]! * N[1] + v[2]! * N[2]
    const s = Math.hypot(pe, pn)
    const f = s > 1e-12 ? (Math.atan2(s, pu) / s) * camera.R : camera.R
    if (Math.hypot(camera.pole[0] + pe * f, camera.pole[1] + pn * f) > reach) return false
  }
  return true
}

const WHITE_INK = inkIndex('white')
const CYAN_INK = inkIndex('cyan')
const YELLOW_INK = inkIndex('yellow')
const GOLD_INK = inkIndex('gold')
const RED_INK = inkIndex('red')
const PALE_INK = inkIndex('pale')
const SHOAL_INK = inkIndex('shoal')
const COS = Math.cos(TILT)
const SIN = Math.sin(TILT)
const fract = (v: number) => v - Math.floor(v)

/** How alive the city's cells are: how far its windows have come on, 0 to 1, and the time, s. */
export type CityLife = { lights: number; seconds: number }

/**
 * The city's marks as single cells on the lattice, for a canvas whose top-left corner is at
 * (`originX`, `originY`) on the viewport, a cell `grain` CSS px a side, at `life`: three numbers a
 * cell into `out` (PrintLayer.cells), and how many. The windows come on as `lights` rises, each at
 * its own point, white, cyan and a little yellow; a few of them go off and on again over a minute
 * or two; the towers' red lights blink; the river glints; the avenues' lamps are gold.
 */
export function cityCellsOn(marks: CityMarks, life: CityLife, originX: number, originY: number, grain: number, out: Int32Array): number {
  const { data, count } = marks
  const { lights, seconds } = life
  const most = Math.floor(out.length / 3)
  let n = 0
  for (let k = 0; k < count && n < most; k++) {
    const o = k * CITY_MARK_FLOATS
    const kind = data[o + 2]!
    const h = data[o + 3]!
    let ink = -1
    switch (kind) {
      case CITY_MARK.window:
      case CITY_MARK.cyan:
      case CITY_MARK.yellow: {
        if (h >= lights) break
        // A few go off for a while, and come back.
        if (fract(h * 331.3) < 0.12) {
          const period = 30 + 80 * fract(h * 57.1)
          if (fract(seconds / period + h * 91.7) < 0.3) break
        }
        ink = kind === CITY_MARK.window ? WHITE_INK : kind === CITY_MARK.cyan ? CYAN_INK : YELLOW_INK
        break
      }
      case CITY_MARK.beacon:
        if (lights > h * 0.6 && fract(seconds / 2.6 + h) < 0.5) ink = RED_INK
        break
      case CITY_MARK.corner:
        if (lights > 0.3 + 0.6 * h) ink = RED_INK
        break
      case CITY_MARK.glint:
        if (fract(seconds * 0.17 + h * 17) < 0.12) ink = fract(h * 5.3) < 0.5 ? PALE_INK : CYAN_INK
        break
      case CITY_MARK.lamp:
        if (fract(h * 3.7) < 0.6 * lights) ink = GOLD_INK
        break
      case CITY_MARK.field:
        ink = lights > 0.1 ? WHITE_INK : SHOAL_INK
        break
      case CITY_MARK.beam: {
        // White at its foot, cyan up it, a slow shimmer running up it.
        const run = fract(h * 3 - seconds * 0.35)
        if (h > 0.55 && run < 0.25) break
        ink = h < 0.3 ? WHITE_INK : h < 0.7 ? CYAN_INK : SHOAL_INK
        break
      }
    }
    if (ink < 0) continue
    const x = data[o]! + originX
    const y = data[o + 1]! + originY
    out[n * 3] = Math.floor((x * COS + y * SIN) / grain)
    out[n * 3 + 1] = Math.floor((y * COS - x * SIN) / grain)
    out[n * 3 + 2] = ink
    n++
  }
  return n
}

/** The windows' spacing for a settled frame: a little over two cells apart across and up, at its scale and lean. */
export function windowsFor(k: number, lean: number, grain: number): [number, number] {
  return [(2.2 * grain) / k, (2.1 * grain) / (k * Math.max(0.3, Math.sin(lean)))]
}

/** The city's core, for the tests: where the buildings are grown. */
export { CORE }
