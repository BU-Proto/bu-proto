// Boston at night in the print, at the end of the landing.
//
// Like the globe (lib/globeLight), this paints light, not colour: three amounts and a cover for
// each sample of a picture laid over the screen, which the print turns into the field's cells.
// The campuses' buildings stand up from their real footprints, each laid as cells of its own on
// the print's lattice (inkBuildings), so its edges are crisp: its roof solid royal, its walls a
// step darker and darker still toward the street, lit, side-lit or in shadow by which way they
// face, a lip of cyan where a roof's edge catches the light over a wall and a line of night round
// the rest, so each building reads as its own shape; the Great Dome white over Killian Court, the
// steeples white, Harvard's bell towers capped in their own colours; the campuses' towers show
// their floors (STOREYS), and the Center for Computing and Data Sciences stands as its stack of
// boxes, lit floor over floor through its glass (LANTERN). The skyline's few towers stand darker
// behind them, and the rest of the city lies flat as lib/bostonMap lights it: the streets in
// order from dusk to royal to the bridges' cyan, the blocks dark between them, the parks a dark
// green, the campuses' lawns a weave of green, the river and the harbor darker than anything under
// their lit banks, and Fenway's field under its lights. Over that the print sets single cells
// (cityCellsOn): the windows in rows a floor apart, white or cyan and now and then warm, the
// streetlights' gold down the streets and in rows along the bridges, the glints on the water under
// the banks, and red lights on the towers' roofs. Settled, the horizon is the curve of a small
// planet: under it the far ground is read further out than the dome is wide (FAR_GROUND), so the
// country's towns, roads and coast crowd into a band of haze along it, and over it that light goes
// up into the air and thins out through the dither into the night, brightest over the towns past
// it, with no line drawn round the ground (HORIZON).
//
// The camera is lib/pixelCity's: the plane wrapped round a sphere and seen as the globe is seen, at
// first the Earth itself, so while the globe comes down on Boston the city's light can take over
// from the globe's in place (`mix`, the two lights mixed sample by sample, so its tone changes in
// the dither's own order and nothing is scattered); then a dome a few kilometres across, seen from
// a camera hanging over it, near things bigger than far ones. The ground is read from the city's
// picture of its ground (lib/bostonMap) for each sample, as finely as the sample is wide on the
// ground and no finer, between levels as it zooms, so nothing shimmers; and past it, or where the
// sample is wider than its streets, from the metro's and the country's pictures, each read where
// its texels are about as wide as the sample (PICTURES), so from the globe down every frame has a
// coast, towns and roads about a cell fine, which sharpen as the camera comes; the buildings rise
// out of their footprints on it as the camera comes down, the far ones drawn first, each a prism
// whose walls are lit by which way they face and how far off they are: far ones dark against the
// horizon's glow, the middle distance brightest, the nearest dark and large. Their windows are
// worked out in metres on their walls, a cell or two apart at the settled scale, and only those not
// hidden behind a nearer building are kept.
//
// The picture is painted once for each pose of the camera; once the camera is still, only the
// cells move (cityCellsOn), so the city lives for the cost of some tens of thousands of cells a
// beat. No DOM here, and nothing made per frame that can be kept.

import { BLUE_STEPS, bayerRank, inkIndex, inkOf, TILT } from '../dither-field/dither.ts'
import type { LightImage } from '../dither-field/printLayer.ts'
import { cool, warm } from '../dither-field/shapes.ts'
import { BUILDING_FLOATS, cityModel, CORE, COUNTRY, KIND, MAP, MARK, MARK_FLOATS, METRO, reachOf, type CityModel, type GroundLevel } from './bostonMap.ts'
import type { CityCamera } from './pixelCity.ts'

export type { LightImage }

/** How much taller the buildings stand than they are built: enough that their walls show from the camera's height, and no more, so the campuses keep their shapes. */
export const HEIGHT = 1

/**
 * The levels of the city's ground (as many halvings of its texel as a sample is wide) over which
 * the metro's picture takes over from it as the camera draws back: the city's own is the finer
 * up close, its streets each a line; the metro's is the truer far off, where the city's streets
 * would only average out, and it has the city's lights as lights, so Boston reads from far off as
 * the brightest, densest of them. One is the other's light at the same place, so it is a crossfade.
 */
const HANDOFF = [1.5, 3] as const

/**
 * Past the city's own ground, the metro's picture and the country's round it (bostonMap's METRO and
 * COUNTRY), each four times as coarse as the last: a sample reads the finest of them that reaches
 * it, until a sample is `handoff[0]` levels coarser than its texel (nearly twice as wide as its
 * texels), and by `handoff[1]` (four times, where the next picture's texel is the sample's) the next
 * has taken over, so a road is always about a cell wide and the coast and the towns sharpen evenly
 * as the camera comes down. Each picture's light runs out over the last `edge` of its half toward
 * its square edge, and the outermost's over `rim` km toward a circle `reach` km round, past which
 * the globe holds, so neither edge shows.
 */
const PICTURES = { handoff: [0.8, 2], edge: 0.12, reach: 3150, rim: 900 } as const

/** The most samples the city's picture takes: a sample a cell on a big laptop's screen. */
export const CITY_SAMPLES = 640_000

/**
 * The scale the buildings rise between, CSS px a km: below `from` their roofs are the ground's
 * footprints; past it they grow up out of them, and stand at their full height from `full`, with
 * their windows from `windows`.
 */
export const STAND = { from: 30, full: 120, windows: 70 } as const

/**
 * How the buildings are lit, as amounts of the print's blue and green (dither's inks), which their
 * cells are laid in (inkBuildings): a blue between two of its steps (night, dusk and royal, a third
 * of the way up each) is an even weave of the two, and full blue is solid royal. The light comes from the east-south-east
 * (`light`, east and north), as the globe's came from the right, so a building's walls are lit,
 * side-lit or in shadow by which way they face (`sides`: past the first share of the light on it a
 * wall is lit, under the second it is in shadow), each a blue at its foot and at its top, darker
 * toward the street, and all a step under the roof, so a building is its roof over its walls. For
 * each, too, its roof's blue; a quarter of a tall roof's cells green (over `tall` km), so the
 * towers read lighter than the low blocks round them; whether its roof dims with the distance as
 * its walls do (a campus's stays solid royal); whether its roof is outlined (CROWN_DRAW); what share
 * of its floors have their windows lit, and of those how many windows are warm; and the least its
 * light falls off toward the horizon, so the far campuses hold. The skyline's towers are a step
 * darker throughout, so the campuses lead.
 */
const SHADE = {
  campus: {
    lit: [0.72, 0.92],
    side: [0.58, 0.76],
    shadow: [0.42, 0.58],
    roof: 1,
    roofFades: false,
    tallGreen: 0.25,
    outline: true,
    floors: 0.7,
    warm: 0.08,
    fade: 0.85,
  },
  skyline: {
    lit: [0.42, 0.62],
    side: [0.3, 0.48],
    shadow: [0.2, 0.32],
    roof: 0.6,
    roofFades: true,
    tallGreen: 0,
    outline: false,
    floors: 0.18,
    warm: 0.15,
    fade: 0,
  },
  light: [0.94, -0.34],
  sides: [0.35, -0.25],
  tall: 0.06,
} as const
type Shade = (typeof SHADE)['campus' | 'skyline']

/**
 * How a roof's outline and what crowns it are drawn, in cells on the screen: an outline (a lip of
 * cyan over each wall that shows at least `lip[0]` cells tall, night round the rest) only round a
 * roof at least `lip[1]` cells thick, its cells laid every `step` cells along each edge (under a
 * cell apart, so the line never breaks); a dome white on its lit side and cyan round its shadowed
 * one, from `light` of the way round; a cupola `cupola` cells wide.
 */
const CROWN_DRAW = { lip: [1.5, 2], step: 0.9, light: 0.15, cupola: 2 } as const

/**
 * A campus tower's floors (`from` km tall and up): its walls in bands `band` cells apart, the lower
 * `lit` of each its rows of windows, `lift` lighter than the wall's own blue, and the rest the slab
 * between, `drop` darker, so a tower reads as floors over floors and not as a dark slab against the
 * low blocks round it.
 */
const STOREYS = { from: 0.035, band: 2, lit: 0.5, lift: 0.22, drop: 0.08 } as const

/**
 * A building of glass lit from inside, floor over floor (bostonMap's KIND.lantern: the Center for
 * Computing and Data Sciences): its walls in bands `band` cells apart, running on from one of its
 * boxes to the next, the lower `lit` of each the light of its floors through the glass (`light`,
 * green and blue: cyan, a cell in a few royal) and the rest the dark of the slab between (`slab`,
 * dusk), so it reads from across the river as the one lit tower on the campus, its boxes stepping
 * out and back; and `floors` of its floors with their windows on, white over the cyan.
 */
const LANTERN = { band: 2, lit: 0.5, light: [0.85, 1], slab: [0, 0.55], floors: 0.3 } as const

/** The single cells the city holds, CITY_MARK_FLOATS each: where on the screen (x, y, CSS px), what (CITY_MARK), and a hash. */
export const CITY_MARK_FLOATS = 4
/**
 * What a mark is. Most come on with the lights; `ink` is a cell of a building that is there
 * whenever it stands (its walls and roof, its roof's outline, a spire, a cupola), in the ink whose
 * index (dither's INK_NAMES) is its hash.
 */
export const CITY_MARK = { window: 0, beacon: 1, glint: 2, lamp: 3, field: 4, cyan: 5, yellow: 6, ink: 7 } as const
/** The most cells the city's marks take. */
export const CITY_MARKS = 160_000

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
}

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

/**
 * Which wall or roof each sample shows, 0 for the ground: a wall by its first point's number and
 * one, a roof by its building's, negative, and a dome on a roof the same less the buildings' count
 * (ownerOf). Windows hidden behind a nearer building are left out by it.
 */
let ids = new Int32Array(0)

/** Which building a sample of `ids` is of, or -1 for the ground. */
const ownerOf = (id: number, count: number, owners: Int32Array) => (id < 0 ? (-id - 1) % count : id > 0 ? owners[id - 1]! : -1)
/** The box of samples the buildings cover this frame: first and last column and row. */
const built = [0, -1, 0, -1]

/** Gives a sample to a wall or roof (`id`, as `ids`), and takes it into the box the buildings cover. */
function claim(image: LightImage, k: number, id: number) {
  if (ids[k] === 0) {
    const i = k % image.width
    const j = (k - i) / image.width
    if (i < built[0]!) built[0] = i
    if (i > built[1]!) built[1] = i
    if (j < built[2]!) built[2] = j
    if (j > built[3]!) built[3] = j
  }
  ids[k] = id
}

/**
 * The light left under a building once its cells are laid (inkBuildings): the dark of the blocks
 * between the streets, so the ground's cells round its foot, read between samples, take a little
 * shadow from it rather than a fringe of its royal footprint.
 */
const BUILT_OVER = cool(0.04)

/** The buildings in sight this frame, and how near each is, to stand them up far ones first. */
let order = new Uint32Array(0)
let nearness = new Float64Array(0)
/** Every point of the buildings' outlines as seen this frame: on the ground (x, y), on the roof (x, y), and how near. */
let pointsSeen = new Float64Array(0)
/** A building's walls that face the camera this frame: their first and last points, how near each is, and their order, far ones first. */
let wallFrom = new Uint32Array(0)
let wallTo = new Uint32Array(0)
let wallNearness = new Float64Array(0)
let wallOrder = new Uint32Array(0)
/** Where a row of the screen crosses a roof's outline, CSS px. */
let crossings = new Float64Array(64)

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
      claim(image, k, id)
      shade(k * 4, s, t)
    }
  }
}

/** A line laid on the picture, a sample wide, in `light`. */
function line(image: LightImage, ax: number, ay: number, bx: number, by: number, light: ArrayLike<number>) {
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

/**
 * Which building each mark is on, counted from 1 (0 for the ground's), while the buildings stand
 * up: a mark is kept only if no nearer building has stood up over it since (keepSeen).
 */
const markOwner = new Int32Array(CITY_MARKS)

/** Adds a mark, if there is room, on building `owner` (counted from 1), or on the ground. */
function addMark(marks: CityMarks, x: number, y: number, kind: number, h: number, owner = 0) {
  if (marks.count >= CITY_MARKS) return
  markOwner[marks.count] = owner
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

/**
 * The horizon, settled: no line, but the city's light going up into the air and out into the
 * night through the dither, as the planet's air does over its crest (lib/globeLight). Over the
 * ground the air is lit from under, brightest over the towns past it and darkest over the sea
 * (cityPast, as much as `city` more than `sky` with nothing under it). Its blue is `blue` of that
 * at the curve of the ground and falls away from it as it goes up, to a share e⁻¹ every `height`
 * of the glow's height, out to `reach` glows, so at the ground it is an even weave of night and
 * dusk with a little royal over the towns, and over that it thins out cell by cell, the print's
 * scattered lowest ranks last (dither's TAIL_RANKS), into sparse cells in the night; and over the
 * brightest towns a few cells catch green (`green`, falling away `greenHeight` as fast), the far
 * city's light seen through the haze, never so many that they read as a line or a scatter. Under
 * the horizon the ground's last stretch (`deep` times the glow's height) goes into the same air,
 * `veil` of it at the horizon taken over by the air's own light there, as bright as that ground
 * is lit, so the ground and the air meet at one tone: the curve of the ground is where the haze is
 * thickest, not an edge drawn round it.
 */
const HORIZON = {
  sky: 0.45,
  city: 0.55,
  blue: 0.78,
  height: 0.5,
  reach: 2,
  green: 0.07,
  greenHeight: 0.3,
  deep: 2.2,
  veil: 0.62,
} as const

/**
 * The far ground, settled: the dome is a small planet, its horizon a few kilometres off, where from
 * a real height the ground would run out tens of kilometres to the horizon, its towns and its coast
 * crowding into the last band under it. So from `from` of the way from the ground under the camera
 * to the horizon, the ground is read further and further out, as the square of the way on, until at
 * the horizon it is `reach` km from the ground under the camera: the band under the horizon holds
 * Route 128, Lowell, the North Shore and Cape Ann, each picture read as finely as a sample is wide
 * there, so the far edge is the country's towns along its roads and its coast and not the city's
 * lamps crowded into speckle. While the dome is still big, its horizon past `reach`, the ground is
 * as it is. The streetlights thin out from `thin` of the way to where the far ground starts, and
 * none stand on it.
 */
const FAR_GROUND = { from: 0.78, reach: 120, thin: 0.6 } as const

/**
 * The far ground's stretch this frame (FAR_GROUND): where it starts and where the horizon is, km
 * round the dome from the ground under the camera, how much it stretches, and where on the plane
 * that ground under the camera is (east, north).
 */
const FAR = { from: 0, horizon: 1, stretch: 0, e: 0, n: 0 }

/**
 * A point of the plane (e, n) seen `depth` along the camera's axis (1 under the camera, `near` at
 * the horizon), read as far out as the far ground runs there (FAR_GROUND), into FAR_AT; returns
 * how much wider a sample is on the ground there for it.
 */
const FAR_AT = new Float64Array(2)
function farOut(e: number, n: number, depth: number) {
  FAR_AT[0] = e
  FAR_AT[1] = n
  if (!(FAR.stretch > 0)) return 1
  const off = Math.acos(depth < 1 ? depth : 1) * F.R
  if (off <= FAR.from) return 1
  const t = (off - FAR.from) / (FAR.horizon - FAR.from)
  const out = (FAR.from + (off - FAR.from) * (1 + FAR.stretch * t * t)) / off
  FAR_AT[0] = FAR.e + (e - FAR.e) * out
  FAR_AT[1] = FAR.n + (n - FAR.n) * out
  // Stretched out along the way from the camera, and across it by as much as it is further out:
  // a sample is as wide as the mean of the two, so the far ground is neither smeared nor speckled.
  return Math.sqrt((1 + 3 * FAR.stretch * t * t) * out)
}

/**
 * How lit the country is past the horizon, 0 to 1, under a point of the screen (X, Y, in the
 * dome's radii from its middle, rho the square of how far out) over it: where the sight grazes
 * the dome in that direction, as far out as the far ground runs there (FAR_GROUND), the light of
 * the finest picture that reaches it, read coarsely, a kilometre or two a texel.
 */
function cityPast(pictures: readonly Picture[], X: number, Y: number, rho: number, horizon: number) {
  const toward = (horizon * 0.999) / Math.sqrt(rho)
  const x = X * toward
  const y = Y * toward
  const r2 = x * x + y * y
  const near = F.near
  const disc = Math.max(0, 1 - r2 * (1 - near * near))
  const d = (r2 * near + Math.sqrt(disc)) / (r2 * near * near + 1)
  const m = 1 - near * d
  const pu = x * m * F.eU + y * m * F.nU + d * F.fU
  const pe = x * m * F.eE + y * m * F.nE + d * F.fE
  const pn = x * m * F.eN + y * m * F.nN + d * F.fN
  const s = Math.sqrt(pe * pe + pn * pn)
  const f = s > 1e-12 ? (angle(s, pu) / s) * F.R : F.R
  farOut(F.pe + pe * f, F.pn + pn * f, d)
  const e = FAR_AT[0]!
  const n = FAR_AT[1]!
  const square = Math.max(Math.abs(e), Math.abs(n))
  const picture = pictures.find((one) => square < one.half * (1 - PICTURES.edge)) ?? pictures[pictures.length - 1]!
  groundLight(picture.levels, picture.half, e, n, Math.log2(PAST_TEXEL / picture.texel))
  return clamp01((GROUND_LIGHT[2]! + GROUND_LIGHT[1]! - PAST_DARK) / PAST_SPAN)
}
/** How coarsely the country is read past the horizon, km a texel, and the light there that counts as none of its and as all of it. */
const PAST_TEXEL = 1.6
const PAST_DARK = 0.3
const PAST_SPAN = 0.4

const WHITE = [0.95, 0.96, 0.97] as const
const CABLE = [0, 0.3, 0.72] as const

/**
 * How much the haze dims a point of the screen, as paintCity's last pass dims the ground: the far
 * edge of the city settling into the dark, all but its top line, as far as `glow` px under the
 * horizon (`horizon` radii from the disc's middle), and the night closing in at the foot. 0 to 1.
 */
function dimAt(light: CityLight, x: number, y: number, horizon: number, glow: number) {
  const { camera, height } = light
  let keep = 1
  const dx = x - camera.cx
  const dy = y - camera.cy
  const below = (horizon * camera.r - Math.sqrt(dx * dx + dy * dy)) / glow
  if (below < 1 && below >= 0.08 && camera.near > 0) keep *= 1 - (1 - below) * 0.5
  if (light.fade > 0) keep *= 1 - smooth(height - light.fade, height, y)
  return 1 - keep
}

/**
 * The ink of a building's cell for its light and its threshold: red and green on or off as the
 * print has them, and blue's step dithered between the two steps either side of it only (night and
 * dusk, or dusk and royal), not across the print's wider spread, so a wall is one flat tone or an
 * even weave of two and a full blue is solid royal.
 */
function buildingInk(red: number, green: number, blue: number, threshold: number) {
  const level = Math.min(BLUE_STEPS, Math.max(0, blue * BLUE_STEPS))
  const step = Math.min(BLUE_STEPS, Math.floor(level) + (level - Math.floor(level) > threshold ? 1 : 0))
  return inkOf(red > threshold, green > threshold, step)
}

/** Room for the buildings' cells while they are laid, before the rest of the marks go over them. */
let buildingCells = new Float32Array(0)

/**
 * The buildings as cells of their own: every cell of the lattice whose middle is on a building's
 * wall, roof or dome takes the ink that sample's own light gives it against the cell's rank in the
 * matrix (buildingInk, in order all the way down, without the scattered lowest ranks the print
 * gives a fading light, so a dark wall is an even weave and not a scatter). So a building's edge is
 * the lattice's own crisp line and its faces are flat tones, where the print, reading its light
 * between samples, would blur it into the ground's round it and leave a ragged edge. Under them the
 * ground goes dark (BUILT_OVER), so nothing of a building bleeds into the cells round it. The
 * buildings' cells go first among the marks, so the windows, lips and crowns lie over them. The
 * lattice here is the print's with its first cell at the screen's corner; where the canvas sits
 * elsewhere the cells still fall one to a cell, the matrix's order a few cells along.
 */
function inkBuildings(image: LightImage, marks: CityMarks, light: CityLight, city: CityModel, horizon: number, glow: number) {
  const { width: W, data } = image
  const { grain } = light
  const fadeFrom = light.height - light.fade
  const owners = buildingOfPoints(city)
  const room = CITY_MARKS - marks.count
  if (buildingCells.length < room * CITY_MARK_FLOATS) buildingCells = new Float32Array(room * CITY_MARK_FLOATS)
  let count = 0
  // Building by building, every cell of the lattice over its box whose middle is on it: each
  // sample is one building's, so each cell is laid once.
  for (let q = 0; q < standingCount && count < room; q++) {
    const b = order[q]!
    const x0 = boxes[b * 4]!
    const x1 = boxes[b * 4 + 1]!
    const y0 = boxes[b * 4 + 2]!
    const y1 = boxes[b * 4 + 3]!
    // The lattice is turned clockwise, so a column grows with x and y, and a row with y and less x.
    const c0 = Math.floor((x0 * COS + y0 * SIN) / grain)
    const c1 = Math.ceil((x1 * COS + y1 * SIN) / grain)
    const r0 = Math.floor((y0 * COS - x1 * SIN) / grain)
    const r1 = Math.ceil((y1 * COS - x0 * SIN) / grain)
    for (let r = r0; r <= r1 && count < room; r++) {
      const v = (r + 0.5) * grain
      for (let c = c0; c <= c1; c++) {
        const u = (c + 0.5) * grain
        const x = u * COS - v * SIN
        const y = u * SIN + v * COS
        if (y > fadeFrom || x < x0 || x > x1 || y < y0 || y > y1) continue
        const sample = sampleAt(image, x, y)
        if (sample < 0) continue
        const id = ids[sample]!
        if (ownerOf(id, city.count, owners) !== b) continue
        const o = sample * 4
        const keep = 1 - dimAt(light, x, y, horizon, glow)
        const to = count++ * CITY_MARK_FLOATS
        buildingCells[to] = x
        buildingCells[to + 1] = y
        buildingCells[to + 2] = CITY_MARK.ink
        buildingCells[to + 3] = buildingInk(data[o]! * keep, data[o + 1]! * keep, data[o + 2]! * keep, (bayerRank(c & 7, r & 7) + 0.5) / 64)
        if (count >= room) break
      }
    }
  }
  // The buildings' cells first, then the marks over them.
  marks.data.copyWithin(count * CITY_MARK_FLOATS, 0, marks.count * CITY_MARK_FLOATS)
  marks.data.set(buildingCells.subarray(0, count * CITY_MARK_FLOATS), 0)
  marks.count += count
  // And under them the dark of the ground they stand on.
  for (let j = built[2]!; j <= built[3]!; j++)
    for (let k = j * W + built[0]!; k <= j * W + built[1]!; k++) if (ids[k] !== 0) put(data, k * 4, BUILT_OVER[0]!, BUILT_OVER[1]!, BUILT_OVER[2]!)
}

/** A picture of ground light round the city past its own ground: its levels, its half side and its texel, km, and that texel's log. */
type Picture = { levels: readonly GroundLevel[]; half: number; texel: number; texelLog: number }
/** The city's own ground's texel's log. */
const CITY_TEXEL_LOG = Math.log2(MAP.texel)
let picturesFor: CityModel | null = null
let pictures: Picture[] = []
/** The metro's picture and the country's, finest first, for the city they were made for. */
function picturesOf(city: CityModel): Picture[] {
  if (picturesFor !== city) {
    pictures = [METRO, ...COUNTRY].map(({ half, texel }, p) => ({ levels: p === 0 ? city.metro : city.country[p - 1]!, half, texel, texelLog: Math.log2(texel) }))
    picturesFor = city
  }
  return pictures
}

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
  FAR.horizon = camera.R * Math.acos(near)
  FAR.from = FAR_GROUND.from * FAR.horizon
  FAR.stretch = near > 0 ? Math.max(0, (FAR_GROUND.reach - FAR.from) / (FAR.horizon - FAR.from) - 1) : 0
  // The ground under the camera: along its axis from the dome's middle, on the plane.
  const under = Math.hypot(F.fE, F.fN)
  const underArc = under > 1e-12 ? (angle(under, F.fU) / under) * camera.R : 0
  FAR.e = F.pe + F.fE * underArc
  FAR.n = F.pn + F.fN * underArc
  // The streetlights thin out toward the far ground and stop short of it, which is read further
  // out than they stand: from `thin` of the way to where it starts, fewer and fewer.
  const lampsFrom = FAR.stretch > 0 ? FAR_GROUND.thin * FAR.from : Infinity
  const globe = light.globe && light.mix < 1 ? light.globe : null
  const half = MAP.half
  const r = camera.r
  const R = camera.R
  const fadeFrom = height - light.fade
  const pictures = picturesOf(city)
  const lastPicture = pictures.length - 1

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
        // Over the horizon: the air lit from under it, thinning into the night, brighter over
        // the towns past the horizon than over the sea.
        const above = ((Math.sqrt(rho) - horizon) * r) / glow
        if (above < HORIZON.reach && light.mix >= 1) {
          const past = cityPast(pictures, X, Y, rho, horizon)
          const lit = HORIZON.sky + HORIZON.city * past
          put(data, o, 0, HORIZON.green * past * Math.exp(-above / HORIZON.greenHeight), HORIZON.blue * lit * Math.exp(-above / HORIZON.height))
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
      // The far ground read further out (FAR_GROUND); and how wide the sample is on the ground:
      // wider the further off, and wider still where the ground is seen edge on toward the
      // horizon, or read further out.
      const wider = farOut(F.pe + pe * f, F.pn + pn * f, d)
      const e = FAR_AT[0]!
      const n = FAR_AT[1]!
      const across = ((scale * R * m) / (r * Math.max(0.06, d - near * 0.5))) * wider
      const out = Math.sqrt(e * e + n * n)
      let lr = 0
      let lg = 0
      let lb = 0
      // The city's own ground, its light thinning out past the core, and giving way to the
      // metro's where a sample is too wide on the ground for its streets (HANDOFF).
      const wide = Math.log2(across) - 0.3
      const level = wide - CITY_TEXEL_LOG
      const own = out < half ? 1 - smooth(HANDOFF[0], HANDOFF[1], level) : 0
      if (own > 0) {
        groundLight(city.levels, half, e, n, level)
        lr = GROUND_LIGHT[0]! * own
        lg = GROUND_LIGHT[1]! * own
        lb = GROUND_LIGHT[2]! * own
      }
      // The metro's and the country's round it, each as far as it reaches and while its texels are
      // about as fine as the sample (PICTURES), the finest first, coming in as the city's thins out.
      let rest = own > 0 ? 1 - reachOf(e, n) * own : 1
      const square = Math.max(Math.abs(e), Math.abs(n))
      for (let p = 0; p <= lastPicture && rest > 0.004; p++) {
        const picture = pictures[p]!
        const at = wide - picture.texelLog
        const w =
          rest *
          (p === lastPicture
            ? clamp01((PICTURES.reach - out) / PICTURES.rim)
            : clamp01((picture.half - square) / (picture.half * PICTURES.edge)) * (1 - smooth(PICTURES.handoff[0], PICTURES.handoff[1], at)))
        if (w <= 0) continue
        groundLight(picture.levels, picture.half, e, n, at)
        lr += GROUND_LIGHT[0]! * w
        lg += GROUND_LIGHT[1]! * w
        lb += GROUND_LIGHT[2]! * w
        rest -= w
      }
      // Past the country the globe holds; between, the two are mixed as the city's light comes
      // over the globe's.
      const ground = 1 - rest
      const w = light.mix * ground
      if (w <= 0) {
        data[o + 3] = 0
        continue
      }
      lr /= ground
      lg /= ground
      lb /= ground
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

  // The buildings, rising out of their footprints once they are big enough to.
  const standing = camera.k > STAND.from && light.mix >= 1
  if (standing) {
    built[0] = W
    built[1] = -1
    built[2] = H
    built[3] = -1
    standUp(image, marks, light, city)
  }

  // The ground's marks: the streetlights, the glints on the water, the ballpark's lights; the
  // streetlights thinning out toward the far ground, which is read further out than they stand.
  if (standing)
    for (let k = 0; k < city.markCount; k++) {
      const o = k * MARK_FLOATS
      const kind = city.marks[o + 2]!
      see(city.marks[o]!, city.marks[o + 1]!, city.marks[o + 4]! * HEIGHT)
      if (SEEN[2]! <= near) continue
      if (kind === MARK.lamp && lampsFrom < Infinity) {
        const off = Math.acos(Math.min(1, SEEN[2]!)) * R
        if (off > lampsFrom && (off - lampsFrom) / (FAR.from - lampsFrom) > city.marks[o + 3]!) continue
      }
      const x = SEEN[0]!
      const y = SEEN[1]!
      const sample = sampleAt(image, x, y)
      if (sample < 0 || y > fadeFrom) continue
      if (ids[sample] !== 0 && kind !== MARK.field) continue
      addMark(marks, x, y, kind === MARK.lamp ? CITY_MARK.lamp : kind === MARK.glint ? CITY_MARK.glint : CITY_MARK.field, city.marks[o + 3]!)
    }

  // The buildings as cells of their own, and the ground under them as it was.
  if (standing) inkBuildings(image, marks, light, city, horizon, glow)

  // The horizon's haze over what is near it, and the night closing in at the foot (dimAt).
  for (let j = 0; j < H; j++) {
    const y = (j + 0.5) * scale
    const Y = (camera.cy - y) / r
    const foot = light.fade > 0 ? smooth(fadeFrom, height, y) : 0
    for (let i = 0; i < W; i++) {
      const o = (j * W + i) * 4
      if (!(data[o + 3]! > 0)) continue
      const X = ((i + 0.5) * scale - camera.cx) / r
      const below = ((horizon - Math.sqrt(X * X + Y * Y)) * r) / (glow * HORIZON.deep)
      if (below < 1 && below > 0 && near > 0) {
        // The far edge of the city goes into the air over it: its lights' contrast less and less
        // toward the horizon, laid over with the air's own light, which is as bright as the
        // ground under it is lit, as the air over the horizon is (cityPast), so the two meet at
        // one tone.
        const veil = HORIZON.veil * (1 - below) * (1 - below)
        const air = HORIZON.blue * (HORIZON.sky + HORIZON.city * clamp01((data[o + 1]! + data[o + 2]! - PAST_DARK) / PAST_SPAN))
        data[o] = data[o]! * (1 - veil)
        data[o + 1] = data[o + 1]! * (1 - veil)
        data[o + 2] = data[o + 2]! * (1 - veil) + air * veil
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

/**
 * A roof filled sample by sample: the outline of a building's rings, `ringFrom` up to `ringTo` of
 * the city's, as seen on the roof (pointsSeen), even-odd so its courtyards stay open, each sample
 * handed to `shade`.
 */
function fillRoof(image: LightImage, city: CityModel, ringFrom: number, ringTo: number, id: number, shade: (o: number) => void) {
  const { width: W, height: H, scale } = image
  const { rings } = city
  const first = rings[ringFrom]!
  const last = rings[ringTo]!
  let minY = Infinity
  let maxY = -Infinity
  for (let p = first; p < last; p++) {
    const y = pointsSeen[p * 5 + 3]!
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  const j0 = Math.max(0, Math.floor((minY - image.y) / scale))
  const j1 = Math.min(H - 1, Math.ceil((maxY - image.y) / scale))
  if (crossings.length < last - first) crossings = new Float64Array((last - first) * 2)
  for (let j = j0; j <= j1; j++) {
    const y = image.y + (j + 0.5) * scale
    let count = 0
    for (let r = ringFrom; r < ringTo; r++) {
      const start = rings[r]!
      const end = rings[r + 1]!
      for (let p = start, q = end - 1; p < end; q = p++) {
        const ya = pointsSeen[q * 5 + 3]!
        const yb = pointsSeen[p * 5 + 3]!
        if (ya > y === yb > y) continue
        const xa = pointsSeen[q * 5 + 2]!
        const xb = pointsSeen[p * 5 + 2]!
        crossings[count++] = xa + ((y - ya) * (xb - xa)) / (yb - ya)
      }
    }
    const row = crossings.subarray(0, count).sort()
    for (let c = 0; c + 1 < count; c += 2) {
      const i0 = Math.max(0, Math.ceil((row[c]! - image.x) / scale - 0.5))
      const i1 = Math.min(W - 1, Math.floor((row[c + 1]! - image.x) / scale - 0.5))
      for (let i = i0; i <= i1; i++) {
        const k = j * W + i
        claim(image, k, id)
        shade(k * 4)
      }
    }
  }
}

/** Which building each point of the city's outlines is of, for the city it was worked out for. */
let pointBuilding = new Int32Array(0)
let pointsOf: CityModel | null = null
function buildingOfPoints(city: CityModel) {
  if (pointsOf === city) return pointBuilding
  pointBuilding = new Int32Array(city.points.length / 2)
  for (let b = 0; b < city.count; b++) {
    const o = b * BUILDING_FLOATS
    for (let p = city.rings[city.buildings[o + 6]!]!; p < city.rings[city.buildings[o + 7]!]!; p++) pointBuilding[p] = b
  }
  pointsOf = city
  return pointBuilding
}
/** When each building stood up this frame, far ones first, so a mark can tell whether what covers it is nearer. */
let drawn = new Int32Array(0)
/** How many stood up this frame (the first of `order`), and each one's box on the screen, CSS px: left, right, top and bottom. */
let standingCount = 0
let boxes = new Float64Array(0)

/**
 * Keeps the buildings' marks that are still in sight now every building stands: a mark goes if the
 * sample it is on was taken since by a nearer building's wall or roof, or by a dome.
 */
function keepSeen(image: LightImage, marks: CityMarks, city: CityModel) {
  const owners = buildingOfPoints(city)
  const { data } = marks
  let kept = 0
  for (let k = 0; k < marks.count; k++) {
    const o = k * CITY_MARK_FLOATS
    const owner = markOwner[k]! - 1
    if (owner >= 0) {
      const sample = sampleAt(image, data[o]!, data[o + 1]!)
      if (sample < 0) continue
      const id = ids[sample]!
      const over = ownerOf(id, city.count, owners)
      if (over >= 0 && over !== owner && drawn[over]! > drawn[owner]!) continue
      // A dome hides what was laid on its roof before it, its outline among them.
      if (id < -city.count && drawn[over]! >= drawn[owner]!) continue
    }
    if (kept !== k) {
      const to = kept * CITY_MARK_FLOATS
      for (let f = 0; f < CITY_MARK_FLOATS; f++) data[to + f] = data[o + f]!
    }
    kept++
  }
  marks.count = kept
}

/** Lays a line of cells in `ink` from (ax, ay) to (bx, by), on building `owner` (counted from 1), a cell apart at most so it never breaks. */
function inkLine(marks: CityMarks, ax: number, ay: number, bx: number, by: number, ink: number, owner: number, grain: number, fadeFrom: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (grain * CROWN_DRAW.step)))
  for (let k = 0; k < steps; k++) {
    const x = ax + ((bx - ax) * k) / steps
    const y = ay + ((by - ay) * k) / steps
    if (y < fadeFrom) addMark(marks, x, y, CITY_MARK.ink, ink, owner)
  }
}

/** The buildings in sight, risen as far as the scale has them, far ones first, with their windows and what stands on their roofs. */
function standUp(image: LightImage, marks: CityMarks, light: CityLight, city: CityModel) {
  const { width, height, grain, camera } = light
  const { buildings, count, points, rings } = city
  const near = camera.near
  const data = image.data
  const fadeFrom = height - light.fade
  const rise = smooth(STAND.from, STAND.full, camera.k)
  const pointCount = points.length / 2
  if (order.length < count) {
    order = new Uint32Array(count)
    nearness = new Float64Array(count)
    drawn = new Int32Array(count)
    boxes = new Float64Array(count * 4)
  }
  if (pointsSeen.length < pointCount * 5) pointsSeen = new Float64Array(pointCount * 5)
  // Which are in sight, and how near; and every point of theirs as seen, at its foot and on its roof.
  let seen = 0
  const margin = 80
  drawn.fill(-1, 0, count)
  for (let b = 0; b < count; b++) {
    const o = b * BUILDING_FLOATS
    see(buildings[o]!, buildings[o + 1]!, 0)
    if (SEEN[2]! <= near + 0.01) continue
    const x = SEEN[0]!
    const y = SEEN[1]!
    const base = buildings[o + 12]! * HEIGHT * rise
    const tall = buildings[o + 2]! * HEIGHT * rise
    const first = rings[buildings[o + 6]!]!
    const last = rings[buildings[o + 7]!]!
    let reach = 0
    for (let p = first; p < last; p++) reach = Math.max(reach, Math.abs(points[p * 2]! - buildings[o]!) + Math.abs(points[p * 2 + 1]! - buildings[o + 1]!))
    reach = (reach + base + tall) * (SEEN[3]! / camera.R)
    if (x < -margin - reach || x > width + margin + reach || y < -margin - reach || y > height + margin + reach) continue
    nearness[b] = SEEN[2]!
    for (let p = first; p < last; p++) {
      const e = points[p * 2]!
      const n = points[p * 2 + 1]!
      see(e, n, base)
      pointsSeen[p * 5] = SEEN[0]!
      pointsSeen[p * 5 + 1] = SEEN[1]!
      pointsSeen[p * 5 + 4] = SEEN[2]!
      see(e, n, base + tall)
      pointsSeen[p * 5 + 2] = SEEN[0]!
      pointsSeen[p * 5 + 3] = SEEN[1]!
    }
    drawn[b] = 0
    order[seen++] = b
  }
  // A tower on a roof stands up just after the building it is on, whichever of the two is nearer.
  for (let q = 0; q < seen; q++) {
    const b = order[q]!
    const host = buildings[b * BUILDING_FLOATS + 13]! - 1
    if (host >= 0 && drawn[host]! >= 0) nearness[b] = nearness[host]! + 1e-9
  }
  const list = order.subarray(0, seen)
  list.sort((a, b) => nearness[a]! - nearness[b]!)
  for (let q = 0; q < seen; q++) drawn[list[q]!] = q
  standingCount = seen

  const [colKm, floorKm] = light.windows
  const windowsOn = light.mix >= 1 && camera.k > STAND.windows
  let shade: Shade = SHADE.campus
  let fade = 1
  let glassy = false
  let lantern = false
  let storeys = false
  let wallTall = 0
  let wallUnder = 0
  let foot = 0
  let top = 0
  const shadeWall = (o: number, _s: number, t: number) => {
    // Darker toward the street; glass in bands a floor or so apart.
    if (lantern) {
      const lit = ((wallUnder + t * wallTall) / (grain * LANTERN.band)) % 1 < LANTERN.lit
      put(data, o, 0, (lit ? LANTERN.light[0] : LANTERN.slab[0]) * fade, (lit ? LANTERN.light[1] : LANTERN.slab[1]) * fade)
    } else if (glassy) coolOn(data, o, (0.3 + 0.16 * (((t * wallTall) / (grain * 2)) % 1 < 0.5 ? 1 : 0)) * fade)
    else if (storeys) {
      // A tower's floors: its rows of windows a step lighter than the slabs between them.
      const lit = ((wallUnder + t * wallTall) / (grain * STOREYS.band)) % 1 < STOREYS.lit
      put(data, o, 0, 0, (foot + (top - foot) * t + (lit ? STOREYS.lift : -STOREYS.drop)) * fade)
    } else put(data, o, 0, 0, (foot + (top - foot) * t) * fade)
  }
  let roofGreen = 0
  const shadeRoof = (o: number) => {
    const roofFade = shade.roofFades ? fade : 1
    put(data, o, 0, roofGreen * roofFade, shade.roof * roofFade)
  }
  const { width: W, height: H, scale } = image

  for (let q = 0; q < seen; q++) {
    const b = list[q]!
    const o = b * BUILDING_FLOATS
    const base = buildings[o + 12]! * HEIGHT * rise
    const tall = buildings[o + 2]! * HEIGHT * rise
    const kind = buildings[o + 4]!
    const seed = buildings[o + 5]!
    const ringFrom = buildings[o + 6]!
    const ringTo = buildings[o + 7]!
    const owner = b + 1
    shade = buildings[o + 11]! > 0 ? SHADE.campus : SHADE.skyline
    glassy = kind === KIND.glass
    lantern = kind === KIND.lantern
    storeys = shade.outline && buildings[o + 2]! + buildings[o + 12]! >= STOREYS.from
    fade = Math.max(shade.fade, layer(nearness[b]!, near))
    roofGreen = buildings[o + 2]! > SHADE.tall ? shade.tallGreen : 0

    // The walls that face the camera, the far ones first, then the roof over them.
    let wallCount = 0
    const most = rings[ringTo]! - rings[ringFrom]!
    if (wallFrom.length < most) {
      wallFrom = new Uint32Array(most * 2)
      wallTo = new Uint32Array(most * 2)
      wallNearness = new Float64Array(most * 2)
      wallOrder = new Uint32Array(most * 2)
    }
    // The roof's area and its outline's length on the screen, for how thick it is there, and the
    // box it all stands in.
    let roofArea = 0
    let roofEdge = 0
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (let r = ringFrom; r < ringTo; r++) {
      const start = rings[r]!
      const end = rings[r + 1]!
      for (let p = start; p < end; p++) {
        const g = p + 1 < end ? p + 1 : start
        minX = Math.min(minX, pointsSeen[p * 5]!, pointsSeen[p * 5 + 2]!)
        maxX = Math.max(maxX, pointsSeen[p * 5]!, pointsSeen[p * 5 + 2]!)
        minY = Math.min(minY, pointsSeen[p * 5 + 1]!, pointsSeen[p * 5 + 3]!)
        maxY = Math.max(maxY, pointsSeen[p * 5 + 1]!, pointsSeen[p * 5 + 3]!)
        roofArea += pointsSeen[p * 5 + 2]! * pointsSeen[g * 5 + 3]! - pointsSeen[g * 5 + 2]! * pointsSeen[p * 5 + 3]!
        roofEdge += Math.hypot(pointsSeen[g * 5 + 2]! - pointsSeen[p * 5 + 2]!, pointsSeen[g * 5 + 3]! - pointsSeen[p * 5 + 3]!)
        const sx = pointsSeen[g * 5]! - pointsSeen[p * 5]!
        const sy = pointsSeen[g * 5 + 1]! - pointsSeen[p * 5 + 1]!
        const tx = pointsSeen[p * 5 + 2]! - pointsSeen[p * 5]!
        const ty = pointsSeen[p * 5 + 3]! - pointsSeen[p * 5 + 1]!
        if (sx * ty - sy * tx >= -1e-3) continue
        wallFrom[wallCount] = p
        wallTo[wallCount] = g
        wallNearness[wallCount] = pointsSeen[p * 5 + 4]! + pointsSeen[g * 5 + 4]!
        wallOrder[wallCount] = wallCount
        wallCount++
      }
    }
    boxes[b * 4] = minX
    boxes[b * 4 + 1] = maxX
    boxes[b * 4 + 2] = minY
    boxes[b * 4 + 3] = maxY
    const facingWalls = wallOrder.subarray(0, wallCount).sort((a, c) => wallNearness[a]! - wallNearness[c]!)
    for (const w of facingWalls) {
      const p = wallFrom[w]!
      const g = wallTo[w]!
      const x0 = pointsSeen[p * 5]!
      const y0 = pointsSeen[p * 5 + 1]!
      const tx = pointsSeen[p * 5 + 2]! - x0
      const ty = pointsSeen[p * 5 + 3]! - y0
      // Lit, side-lit or in shadow, by how far the wall faces the light: outward is to the right
      // of its outline's way round, for its outer ring and its courtyards both.
      const de = points[g * 2]! - points[p * 2]!
      const dn = points[g * 2 + 1]! - points[p * 2 + 1]!
      const facing = (dn * SHADE.light[0] - de * SHADE.light[1]) / (Math.hypot(de, dn) || 1)
      const side = facing > SHADE.sides[0] ? shade.lit : facing < SHADE.sides[1] ? shade.shadow : shade.side
      foot = side[0]
      top = side[1]
      wallTall = Math.hypot(tx, ty)
      // How tall the wall would be on the screen from the ground to its foot, so a lantern's bands
      // run on from one of its boxes to the next as its floors do.
      wallUnder = tall > 0 ? (wallTall * base) / tall : 0
      fill(image, x0, y0, pointsSeen[g * 5]! - x0, pointsSeen[g * 5 + 1]! - y0, tx, ty, p + 1, shadeWall)
    }
    fillRoof(image, city, ringFrom, ringTo, -owner, shadeRoof)
    // Round the roof, so it reads as its own shape against the next: over each wall that faces the
    // camera and shows, a lip of cyan cells where the roof's edge catches the light, and round the
    // rest a line of night that parts it from whatever is behind. Not on a roof too thin to hold a
    // line and a roof inside it (its area over half its outline is about how thick it is on the
    // screen), which would be all edge.
    if (shade.outline && !lantern && Math.abs(roofArea) / (roofEdge || 1) >= grain * CROWN_DRAW.lip[1])
      for (let r = ringFrom; r < ringTo; r++) {
        const start = rings[r]!
        const end = rings[r + 1]!
        for (let p = start; p < end; p++) {
          const g = p + 1 < end ? p + 1 : start
          const sx = pointsSeen[g * 5]! - pointsSeen[p * 5]!
          const sy = pointsSeen[g * 5 + 1]! - pointsSeen[p * 5 + 1]!
          const tx = pointsSeen[p * 5 + 2]! - pointsSeen[p * 5]!
          const ty = pointsSeen[p * 5 + 3]! - pointsSeen[p * 5 + 1]!
          const shows = sx * ty - sy * tx < -1e-3 && Math.hypot(tx, ty) >= grain * CROWN_DRAW.lip[0]
          inkLine(marks, pointsSeen[p * 5 + 2]!, pointsSeen[p * 5 + 3]!, pointsSeen[g * 5 + 2]!, pointsSeen[g * 5 + 3]!, shows ? CYAN_INK : NIGHT_INK, owner, grain, fadeFrom)
        }
      }

    // What stands on the roof: a dome, a spire or a cupola.
    const crownE = buildings[o + 8]!
    const crownN = buildings[o + 9]!
    const crown = buildings[o + 10]! * rise
    const roofTop = base + tall
    if ((kind === KIND.dome || kind === KIND.gold) && crown > 0) {
      // A dome, round on the screen: lit from the upper right, white there and cyan round its
      // shadowed side, or gold.
      see(crownE, crownN, roofTop + crown * 0.3)
      const radius = (crown * SEEN[3]!) / camera.R
      const cx = SEEN[0]!
      const cy = SEEN[1]!
      boxes[b * 4] = Math.min(boxes[b * 4]!, cx - radius)
      boxes[b * 4 + 1] = Math.max(boxes[b * 4 + 1]!, cx + radius)
      boxes[b * 4 + 2] = Math.min(boxes[b * 4 + 2]!, cy - radius)
      boxes[b * 4 + 3] = Math.max(boxes[b * 4 + 3]!, cy + radius)
      const i0 = Math.max(0, Math.floor((cx - radius) / scale))
      const i1 = Math.min(W - 1, Math.ceil((cx + radius) / scale))
      const j0 = Math.max(0, Math.floor((cy - radius) / scale))
      const j1 = Math.min(H - 1, Math.ceil((cy + radius * 0.6) / scale))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const dx = ((i + 0.5) * scale - cx) / radius
          const dy = ((j + 0.5) * scale - cy) / radius
          if (dx * dx + dy * dy > 1 || dy > 0.6) continue
          const lit = dx * 0.6 - dy * 0.8
          const k = j * W + i
          claim(image, k, -owner - count)
          if (kind === KIND.gold) {
            const w = at(0.45 + 0.3 * clamp01(0.55 + 0.45 * lit))
            put(data, k * 4, WARM[w]!, WARM[w + 1]!, WARM[w + 2]! * 0.3)
          } else if (lit > -CROWN_DRAW.light) put(data, k * 4, 1, 1, 1)
          else put(data, k * 4, 0, 1, 1)
        }
      // And a cell of white at its crown.
      if (kind === KIND.dome && cy - radius < fadeFrom) addMark(marks, cx, cy - radius - grain * 0.5, CITY_MARK.ink, WHITE_INK, owner)
    } else if (kind === KIND.spire && crown > 0) {
      // A steeple: a line of white cells from the roof to its point, two cells wide at its foot.
      see(crownE, crownN, roofTop)
      const bx = SEEN[0]!
      const by = SEEN[1]!
      see(crownE, crownN, roofTop + crown * HEIGHT)
      inkLine(marks, bx, by, SEEN[0]!, SEEN[1]!, WHITE_INK, owner, grain, fadeFrom)
      const footX = bx + grain
      inkLine(marks, footX, by, footX + (SEEN[0]! - bx) * 0.35, by + (SEEN[1]! - by) * 0.35, WHITE_INK, owner, grain, fadeFrom)
    } else if (kind === KIND.cupola && crown > 0) {
      // A cupola: a few cells of its own ink on the tower's top, and a white point over them.
      const ink = buildings[o + 14]!
      see(crownE, crownN, roofTop)
      const bx = SEEN[0]!
      const by = SEEN[1]!
      see(crownE, crownN, roofTop + crown * HEIGHT)
      const ty = SEEN[1]!
      for (let c = 0; c < CROWN_DRAW.cupola; c++) {
        const x = bx + (c - (CROWN_DRAW.cupola - 1) / 2) * grain
        inkLine(marks, x, by, x, Math.min(ty, by - grain * 0.5), ink, owner, grain, fadeFrom)
      }
      if (ty - grain < fadeFrom) addMark(marks, bx, Math.min(ty, by - grain) - grain, CITY_MARK.ink, WHITE_INK, owner)
    }

    // The windows, in rows a floor apart on the walls that face the camera: a building's floors lit
    // or dark the same all the way round it, a lit floor's windows evenly along it with a few dark
    // among them, white or cyan by the building and now and then a warm one.
    if (windowsOn && (buildings[o + 2]! >= 0.008 || kind !== KIND.plain)) {
      const colour = hash(b, 5, 91) < 0.6 ? CITY_MARK.window : CITY_MARK.cyan
      for (const w of facingWalls) {
        const p = wallFrom[w]!
        const g = wallTo[w]!
        const x0 = pointsSeen[p * 5]!
        const y0 = pointsSeen[p * 5 + 1]!
        const sx = pointsSeen[g * 5]! - x0
        const sy = pointsSeen[g * 5 + 1]! - y0
        const tx = pointsSeen[p * 5 + 2]! - x0
        const ty = pointsSeen[p * 5 + 3]! - y0
        if (sx * ty - sy * tx >= -grain * grain * 2) continue
        const lengthKm = Math.hypot(points[g * 2]! - points[p * 2]!, points[g * 2 + 1]! - points[p * 2 + 1]!)
        const cols = Math.floor(lengthKm / colKm)
        const rows = Math.floor(tall / floorKm + 0.3)
        if (cols < 1 || rows < 1) continue
        for (let row = 0; row < rows; row++) {
          const floor = hash(b, row, seed * 1e6)
          if (floor > (lantern ? LANTERN.floors : glassy ? 0.3 : shade.floors)) continue
          const t = (row + 0.8) / (rows + 0.6)
          for (let col = 0; col < cols; col++) {
            const gap = hash(b, p * 4096 + row * 64 + col, seed * 1e6 + 1)
            if (gap > 0.9) continue
            const s = (col + 0.5) / cols
            const x = x0 + sx * s + tx * t
            const y = y0 + sy * s + ty * t
            if (y > fadeFrom) continue
            const sample = sampleAt(image, x, y)
            if (sample < 0 || ids[sample] !== p + 1) continue
            const ink = hash(b, p * 4096 + row * 64 + col, 17) < shade.warm ? CITY_MARK.yellow : colour
            // A floor comes on together, its windows a moment apart.
            addMark(marks, x, y, ink, Math.min(0.999, (floor / shade.floors) * 0.85 + gap * 0.15), owner)
          }
        }
      }
    }
    // A tower's red light on its roof.
    if (light.mix >= 1 && rise > 0.9 && (kind === KIND.tower || buildings[o + 2]! > 0.16)) {
      see(crownE, crownN, roofTop)
      const sample = sampleAt(image, SEEN[0]!, SEEN[1]!)
      if (sample >= 0 && SEEN[1]! < fadeFrom) addMark(marks, SEEN[0]!, SEEN[1]!, CITY_MARK.beacon, seed, owner)
    }
  }
  keepSeen(image, marks, city)

  // The Zakim's towers and their cables, over the river's mouth.
  const z = city.zakim
  const zh = z.height * HEIGHT * rise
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
  const reach = PICTURES.reach - PICTURES.rim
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
const NIGHT_INK = inkIndex('night')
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
      case CITY_MARK.glint:
        if (fract(seconds * 0.17 + h * 17) < 0.12) ink = fract(h * 5.3) < 0.5 ? PALE_INK : CYAN_INK
        break
      case CITY_MARK.lamp:
        if (fract(h * 3.7) < 0.6 * lights) ink = GOLD_INK
        break
      case CITY_MARK.field:
        ink = lights > 0.1 ? WHITE_INK : SHOAL_INK
        break
      case CITY_MARK.ink:
        ink = h
        break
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
