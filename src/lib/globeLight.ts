// The globe in the print: the planet, the night it hangs in, and the strip under the screen, as
// light for the print to draw (dither-field/printLayer.ts).
//
// Nothing here is a colour. Each painter writes three amounts of light, red, green and blue, and a
// cover, into a picture of light laid over the screen, and the print turns that into its cells:
// square, on the field's tilted lattice, one ink each, toned only by the Bayer matrix. So the globe
// is drawn in the same grain as the first screen's sky, and its cells line up with the field's.
//
// The planet is the poster's planet, seen whole. Its face is calm and cool: the sea royal, a little
// brighter over the shelves along the coasts, the land under it a deeper blue speckled with the
// green steps (kelp, reef, shoal), so the continents read as a cooler, grainier ground rather than
// as a colour of their own, and the ice pale. Cloud is one material over land and sea alike: big
// soft masses and swirls that lift whatever is under them up the cool ramp toward white. The warm
// ramp has one place only, the air at the lit edge, as on the poster: red thinning out into the
// sky, then yellow, then white, and the white running on inside into the cyan of the day.
//
// The light comes from the upper right and in front while the globe is small, and from behind the
// planet while it fills the screen, so at the cover the face is brightest under the lit edge and
// falls away toward the foot of the screen, as on the poster. Across the
// line between day and night the light eases down through the ramps to the night ground, a soft
// twilight with a faint warm glow in it where it catches the cloud tops; the night side is the
// print's own dark, a little earthshine near the line, a faint rim at the edge, and its towns a
// scatter of warm sparks. Round the edge the air dims, reddens and draws in as the edge turns
// from the light, until it is a thin red line that goes out into the night's rim.
//
// The surface is worked out once, as maps of the world: the land a quarter of a degree to a texel,
// its tone and the cloud half a degree, with a coarser copy of each for every halving, so a small
// globe reads a map as fine as its samples and no finer. The coast comes from a degree mask, by the
// distance to the far side of its edge, smoothed and read between texels, so it runs in curves and
// not in steps. Each frame only looks up what lies under each point of the disc and lights it.
//
// The landing's first screen turns into this planet in place (lib/pixelGlobe's morph): the field's
// swell is pulled onto the planet's air and its light passes over to the planet's. For that the
// planet keeps the cover's air while its disc settles from a far bigger one (GlobeLight.air), and
// limbLines says where its two lines are, the red edge of the air and the white crest under it, so
// the swell's red edge and crest can be laid on them.
//
// Behind the globe is the night (paintSky): the print's empty sky and its stars, with one
// faint current drifting across the middle, an echo of the first screen's swell, which drains away
// far samples first as the globe comes down on the city. Under the held screen the seam (paintSeam) lets that night
// thin out, cell by cell, into the page's own ground. Over the globe the route and the pins
// (paintMarks) are drawn in whole cells too.
//
// No DOM here, and nothing made per frame: the caller owns the pictures, PixelHero prints them.

import { BLUE_BIAS, BLUE_GAIN, BLUE_SPREAD, BLUE_STEPS, TILT } from '../dither-field/dither.ts'
import type { LightImage } from '../dither-field/printLayer.ts'
import { cool, warm } from '../dither-field/shapes.ts'
import { HOME_PLACE, WORLD_PLACES, type LonLat } from '../content/places.ts'
import { isLand } from './landMask.ts'

export type { LightImage }

/** A disc on the screen, in CSS px. */
export type GlobeDisc = { cx: number; cy: number; r: number }
/** Looking straight down at a place: the way to it, and east and north across the screen (pixelGlobe's View). */
export type GlobeView = { forward: readonly number[]; east: readonly number[]; north: readonly number[] }
/** A point on the screen, CSS px, and whether it's in sight (pixelGlobe's Point). */
export type MarkPoint = { x: number; y: number; seen: boolean }
/** A box on the screen, CSS px. */
export type GlobeBox = { left: number; top: number; right: number; bottom: number }

/**
 * A picture of light with room for `width` × `height` CSS px at `scale` CSS px a sample, empty.
 * The painters here move it and size it within that room each frame.
 */
export function lightImage(width: number, height: number, scale: number): LightImage {
  const across = Math.ceil(width / scale) + 2
  const down = Math.ceil(height / scale) + 2
  return { width: across, height: down, data: new Float32Array(across * down * 4), x: 0, y: 0, scale }
}

// The print's two ramps out of the dark, read once into tables, so a point's light is a look-up.

const STEPS = 256
const TOP = STEPS - 1
const WARM = new Float64Array(STEPS * 3)
const COOL = new Float64Array(STEPS * 3)
for (let k = 0; k < STEPS; k++) {
  const w = warm(k / TOP)
  const c = cool(k / TOP)
  for (let i = 0; i < 3; i++) {
    WARM[k * 3 + i] = w[i]!
    COOL[k * 3 + i] = c[i]!
  }
}
/** A ramp's row for an amount of light, 0 to 1. */
const at = (amount: number) => (amount <= 0 ? 0 : amount >= 1 ? TOP * 3 : ((amount * TOP + 0.5) | 0) * 3)

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}

// The light at the point being painted, built up by `lay`: the print's way of putting two lights
// on one spot (shapes.ts lit). The stronger of each amount wins, and where red meets blue at its
// full step, green comes on with them, so the two make white and never magenta. Green's rule only
// ever raises green as red and blue rise, so it is applied once, when the point is done (`done`).
const LIGHT = new Float64Array(3)
function lay(ramp: Float64Array, amount: number, by: number) {
  const k = at(amount)
  const r = ramp[k]! * by
  const g = ramp[k + 1]! * by
  const b = ramp[k + 2]! * by
  if (r > LIGHT[0]!) LIGHT[0] = r
  if (g > LIGHT[1]!) LIGHT[1] = g
  if (b > LIGHT[2]!) LIGHT[2] = b
}
/**
 * The air's light where the edge is turned `facing` toward the light (0 to 1): warm where it faces
 * it, and handing over to the cool ramp as it turns away, so the air fades out along the edge into
 * the night in the blues, a soft rim as the Earth's own is from orbit, rather than thinning into
 * loose red cells (a faint warm light is printed as a few red cells on the night's ground).
 */
function layAir(amount: number, by: number, facing: number) {
  const warmShare = smooth(GLOBE.airTurn[0], GLOBE.airTurn[1], facing)
  if (warmShare > 0) lay(WARM, amount * warmShare, by)
  if (warmShare < 1) lay(COOL, amount * GLOBE.airCool * (1 - warmShare), by)
}

/** Writes the point's light, green's rule applied, and its cover. */
function done(data: Float32Array, o: number, cover: number) {
  const r = LIGHT[0]!
  const b = LIGHT[2]!
  let g = LIGHT[1]!
  const share = (b * BLUE_GAIN - BLUE_BIAS - BLUE_STEPS + 0.5) / BLUE_SPREAD + 0.5
  const white = r < share ? r : share
  if (white > g) g = white
  data[o] = r
  data[o + 1] = g
  data[o + 2] = b
  data[o + 3] = cover
  LIGHT[0] = LIGHT[1] = LIGHT[2] = 0
}

// Noise. For the sky and the seam: the print's gradient noise (shapes.ts noise), made to repeat on
// a tile and read from it ever after. For the surface: gradient noise in three dimensions, read at
// each place's own point on the sphere, so it has no seams, no grain along the meridians and no
// pinch at the poles.

const TILE = 256
const TILE_MASK = TILE - 1

function tileHash(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Gradient noise repeating every `period` lattice cells, about −0.7 to 0.7. */
function tiledNoise(x: number, y: number, period: number, seed: number) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const i0 = ((x0 % period) + period) % period
  const j0 = ((y0 % period) + period) % period
  const i1 = (i0 + 1) % period
  const j1 = (j0 + 1) % period
  const a = tileHash(i0, j0, seed) * Math.PI * 2
  const b = tileHash(i1, j0, seed) * Math.PI * 2
  const c = tileHash(i0, j1, seed) * Math.PI * 2
  const d = tileHash(i1, j1, seed) * Math.PI * 2
  const sa = Math.cos(a) * fx + Math.sin(a) * fy
  const sb = Math.cos(b) * (fx - 1) + Math.sin(b) * fy
  const sc = Math.cos(c) * fx + Math.sin(c) * (fy - 1)
  const sd = Math.cos(d) * (fx - 1) + Math.sin(d) * (fy - 1)
  const top = sa + (sb - sa) * sx
  const bottom = sc + (sd - sc) * sx
  return top + (bottom - top) * sy
}

/** The tile's octaves: waves across it, and each one's weight. */
const OCTAVES = [
  [3, 1],
  [6, 0.55],
  [12, 0.32],
] as const

/** One row of a noise tile, raw. */
function tileRow(j: number, seed: number, tile: Float32Array) {
  for (let i = 0; i < TILE; i++) {
    let v = 0
    for (let k = 0; k < OCTAVES.length; k++) {
      const [waves, weight] = OCTAVES[k]!
      v += weight * tiledNoise(((i + 0.5) / TILE) * waves, ((j + 0.5) / TILE) * waves, waves, seed + waves)
    }
    tile[j * TILE + i] = v
  }
}

/** A raw tile evened out to about a half, give or take 0.14, as the print's fbm is. */
function evenTile(tile: Float32Array) {
  let sum = 0
  let squares = 0
  for (let k = 0; k < tile.length; k++) {
    sum += tile[k]!
    squares += tile[k]! * tile[k]!
  }
  const mean = sum / tile.length
  const spread = Math.sqrt(squares / tile.length - mean * mean)
  for (let k = 0; k < tile.length; k++) tile[k] = 0.5 + ((tile[k]! - mean) / spread) * 0.14
}

/** The tile at a point, in tiles (it repeats every 1), read between texels. */
function tileAt(tile: Float32Array, x: number, y: number) {
  const tx = x * TILE - 0.5
  const ty = y * TILE - 0.5
  const x0 = Math.floor(tx)
  const y0 = Math.floor(ty)
  const fx = tx - x0
  const fy = ty - y0
  const i0 = x0 & TILE_MASK
  const i1 = (x0 + 1) & TILE_MASK
  const j0 = (y0 & TILE_MASK) * TILE
  const j1 = ((y0 + 1) & TILE_MASK) * TILE
  const a = tile[j0 + i0]! + (tile[j0 + i1]! - tile[j0 + i0]!) * fx
  const b = tile[j1 + i0]! + (tile[j1 + i1]! - tile[j1 + i0]!) * fx
  return a + (b - a) * fy
}

const SEED = 71

/** The shuffled lattice of the noise in three dimensions: each of 256 numbers once, twice over. */
const PERM = new Uint8Array(512)
{
  for (let i = 0; i < 256; i++) PERM[i] = i
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(tileHash(i, 7, SEED) * (i + 1))
    const swap = PERM[i]!
    PERM[i] = PERM[j]!
    PERM[j] = swap
  }
  for (let i = 0; i < 256; i++) PERM[i + 256] = PERM[i]!
}

/** A lattice corner's slope toward a point: one of twelve edges of a cube, as Perlin's noise has it. */
function slope3(hash: number, x: number, y: number, z: number) {
  const h = hash & 15
  const u = h < 8 ? x : y
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v)
}

/** Gradient noise in three dimensions, about −1 to 1. */
function noise3(x: number, y: number, z: number) {
  const fx0 = Math.floor(x)
  const fy0 = Math.floor(y)
  const fz0 = Math.floor(z)
  const X = fx0 & 255
  const Y = fy0 & 255
  const Z = fz0 & 255
  x -= fx0
  y -= fy0
  z -= fz0
  const u = x * x * x * (x * (x * 6 - 15) + 10)
  const v = y * y * y * (y * (y * 6 - 15) + 10)
  const w = z * z * z * (z * (z * 6 - 15) + 10)
  const A = PERM[X]! + Y
  const AA = PERM[A]! + Z
  const AB = PERM[A + 1]! + Z
  const B = PERM[X + 1]! + Y
  const BA = PERM[B]! + Z
  const BB = PERM[B + 1]! + Z
  const x1 = x - 1
  const y1 = y - 1
  const z1 = z - 1
  const a0 = slope3(PERM[AA]!, x, y, z)
  const b0 = slope3(PERM[BA]!, x1, y, z)
  const c0 = slope3(PERM[AB]!, x, y1, z)
  const d0 = slope3(PERM[BB]!, x1, y1, z)
  const a1 = slope3(PERM[AA + 1]!, x, y, z1)
  const b1 = slope3(PERM[BA + 1]!, x1, y, z1)
  const c1 = slope3(PERM[AB + 1]!, x, y1, z1)
  const d1 = slope3(PERM[BB + 1]!, x1, y1, z1)
  const e0 = a0 + (b0 - a0) * u
  const f0 = c0 + (d0 - c0) * u
  const e1 = a1 + (b1 - a1) * u
  const f1 = c1 + (d1 - c1) * u
  const g0 = e0 + (f0 - e0) * v
  const g1 = e1 + (f1 - e1) * v
  return g0 + (g1 - g0) * w
}

/** `octaves` of the noise, each twice as fine and a little under half as strong: about 0 to 1 round a half. */
function fbm3(x: number, y: number, z: number, octaves: number) {
  let sum = 0
  let weight = 0.5
  let total = 0
  for (let k = 0; k < octaves; k++) {
    sum += weight * noise3(x, y, z)
    total += weight
    weight *= 0.48
    x *= 2.03
    y *= 2.03
    z *= 2.03
  }
  return 0.5 + (0.5 * sum) / total
}

// The surface.

/**
 * The land's map: texels round the globe, and down it. Its rows are even steps of height up the
 * axis rather than of latitude, so finding a point's row needs no arcsine; they are finest at the
 * equator and a third coarser at Boston's latitude.
 */
const LAND_ACROSS = 1440
const LAND_DOWN = 720
/** The tone's and the cloud's maps: half as fine, as both are soft. */
const SKIN_ACROSS = 720
const SKIN_DOWN = 360
/** Coarser copies of each map, each half the last. */
const LEVELS = 5

/** One of the maps: `across` × `down` texels, each one or two bytes (the second the high byte of a word). */
type GlobeMap<Data extends Uint8Array | Uint16Array = Uint8Array | Uint16Array> = { across: number; down: number; data: Data }

/**
 * The world, worked out once. `land`: how much of each texel is land (a half is the coast, and the
 * value runs a degree either side of it by the distance to the coast) in its low byte, and the
 * light of its towns at night in its high byte. `skin`: the land's tone, low (0 the green lowland,
 * up through drier and higher ground to 1 the ice), and the sea's light, high. `cloud`: the cloud's
 * cover. Each 0 to 255, and each map with its coarser copies.
 */
export type GlobeSurface = { land: GlobeMap<Uint16Array>[]; skin: GlobeMap<Uint16Array>[]; cloud: GlobeMap<Uint8Array>[] }

/** The latitude of a map's row, in degrees, for a map `down` rows tall. */
const latOfRow = (j: number, down: number) => (Math.asin(1 - ((j + 0.5) * 2) / down) * 180) / Math.PI

/** How far the coast's distance reaches, in degree cells: past this a cell is simply land or sea. */
const REACH = 7
/** The coast's distance across the land map's values: a whole degree either side of the coast. */
const COAST_SPAN = 1

/** Home and every city an arc runs out to, each a bright knot of town light. */
const TOWNS: readonly LonLat[] = [HOME_PLACE.at, ...WORLD_PLACES.map((place) => place.at)]

/**
 * Storms whose arms wind the cloud round them: where each is, its size and its strength, in
 * radians, and which way it turns (anticlockwise in the north, as seen from over it).
 */
const STORMS: readonly [lon: number, lat: number, size: number, strength: number][] = [
  [-38, 52, 0.2, 3.4],
  [-150, 46, 0.24, 3],
  [150, 38, 0.17, 2.6],
  [60, -48, 0.22, 3.2],
  [-105, -56, 0.26, 3],
  [-62, 18, 0.09, 4],
  [128, 16, 0.1, 3.6],
  [10, 62, 0.16, 2.4],
]
const STORM_AXES = new Float64Array(STORMS.length * 3)
STORMS.forEach(([lon, lat], k) => {
  const p = (lat * Math.PI) / 180
  const l = (lon * Math.PI) / 180
  STORM_AXES[k * 3] = Math.cos(p) * Math.cos(l)
  STORM_AXES[k * 3 + 1] = Math.cos(p) * Math.sin(l)
  STORM_AXES[k * 3 + 2] = Math.sin(p)
})

/** The work of making the surface, a piece at a time (prepareGlobe). */
type Making = {
  stage: number
  row: number
  sky: Float32Array
  /** The degree mask: 1 on land, 0 at sea. */
  mask: Float32Array
  /** The distance to the coast, in degree cells, positive on land, and the same smoothed. */
  distance: Float32Array
  smoothed: Float32Array
  spare: Float32Array
  land: Uint16Array
  skin: Uint16Array
  cloud: Uint8Array
  /** The maps at each level, as they are halved. */
  levels: GlobeSurface
}

let making: Making | null = null
let surface: GlobeSurface | null = null

/** The land mask, a degree to a cell: 1 on land, 0 at sea. */
function landMask(field: Float32Array) {
  for (let row = 0; row < 180; row++) for (let col = 0; col < 360; col++) field[row * 360 + col] = isLand(col - 180 + 0.5, 89.5 - row) ? 1 : 0
}

/**
 * One row of the coast's distance: for each degree cell, how far its middle is from the edge
 * between land and sea, which runs halfway between a land cell and the nearest sea cell; positive
 * on land, negative at sea, in cells, and no further than REACH.
 */
function distanceRow(m: Making, row: number) {
  const { mask, distance } = m
  for (let col = 0; col < 360; col++) {
    const here = mask[row * 360 + col]!
    let nearest = REACH * REACH
    for (let dj = -REACH; dj <= REACH; dj++) {
      const r = row + dj
      if (r < 0 || r > 179) continue
      for (let di = -REACH; di <= REACH; di++) {
        const d2 = di * di + dj * dj
        if (d2 >= nearest) continue
        const c = (col + di + 360) % 360
        if (mask[r * 360 + c] !== here) nearest = d2
      }
    }
    const d = Math.sqrt(nearest) - 0.5
    distance[row * 360 + col] = here ? d : -d
  }
}

const TAPS = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16] as const

/**
 * One pass of a five-tap blur over a field a degree to a cell, across (wrapping round the globe)
 * or down: smoothing the distance takes the steps out of the coast and rounds its corners by about
 * a degree, and keeps everything bigger than that.
 */
function blurPass(from: Float32Array, to: Float32Array, across: boolean) {
  for (let row = 0; row < 180; row++)
    for (let col = 0; col < 360; col++) {
      let sum = 0
      for (let k = -2; k <= 2; k++)
        sum += TAPS[k + 2] * (across ? from[row * 360 + ((col + k + 360) % 360)]! : from[Math.min(179, Math.max(0, row + k)) * 360 + col]!)
      to[row * 360 + col] = sum
    }
}

/** Catmull-Rom's weights for a point `t` of the way between the middle two of four. */
const CR = new Float64Array(4)
function catmullRom(t: number) {
  const t2 = t * t
  const t3 = t2 * t
  CR[0] = -0.5 * t3 + t2 - 0.5 * t
  CR[1] = 1.5 * t3 - 2.5 * t2 + 1
  CR[2] = -1.5 * t3 + 2 * t2 + 0.5 * t
  CR[3] = 0.5 * t3 - 0.5 * t2
}

/** A field a degree to a cell at a point, read smoothly between its cells (Catmull-Rom), in its own units. */
function fieldAt(field: Float32Array, lon: number, lat: number) {
  const x = lon + 179.5
  const y = 89.5 - lat
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  catmullRom(x - x0)
  const wx0 = CR[0]!
  const wx1 = CR[1]!
  const wx2 = CR[2]!
  const wx3 = CR[3]!
  catmullRom(y - y0)
  let sum = 0
  for (let k = 0; k < 4; k++) {
    const r = Math.min(179, Math.max(0, y0 - 1 + k)) * 360
    const c0 = (x0 - 1 + 720) % 360
    const c1 = (x0 + 720) % 360
    const c2 = (x0 + 1 + 720) % 360
    const c3 = (x0 + 2 + 720) % 360
    sum += CR[k]! * (wx0 * field[r + c0]! + wx1 * field[r + c1]! + wx2 * field[r + c2]! + wx3 * field[r + c3]!)
  }
  return sum
}

/**
 * One row of the land's map: the coast from the smoothed distance, with a little roughness at the
 * finest scale so it reads as a coast close in, and the towns.
 */
function landRow(m: Making, j: number) {
  const { smoothed, land } = m
  const lat = latOfRow(j, LAND_DOWN)
  const a = Math.abs(lat)
  const z = Math.sin((lat * Math.PI) / 180)
  const across = Math.cos((lat * Math.PI) / 180)
  // Where people live: most in the temperate north, some in the tropics, none on the ice.
  const settled = Math.exp(-(((lat - 38) / 14) ** 2)) + 0.45 * Math.exp(-(((a - 12) / 14) ** 2))
  for (let c = 0; c < LAND_ACROSS; c++) {
    const lon = ((c + 0.5) / LAND_ACROSS) * 360 - 180
    const l = (lon * Math.PI) / 180
    const x = across * Math.cos(l)
    const y = across * Math.sin(l)
    let distance = fieldAt(smoothed, lon, lat)
    if (distance > -2 && distance < 2) distance += 0.16 * (fbm3(x * 38 + 3.1, y * 38, z * 38, 2) - 0.5) * 2
    const value = clamp01(0.5 + distance / (2 * COAST_SPAN))
    // Towns: a sparse scatter over settled land, in knots where the noise is high.
    let towns = 0
    if (distance > 0) {
      const people = smooth(0.54, 0.7, fbm3(x * 22, y * 22 + 5.3, z * 22, 2)) * settled
      if (tileHash(c, j, SEED + 1) < people * 0.45) towns = Math.round(255 * (0.45 + 0.55 * tileHash(c, j, SEED + 2)))
    }
    land[j * LAND_ACROSS + c] = Math.round(value * 255) | (towns << 8)
  }
}

/** Each known place a bright knot of town light, so the arcs' towns glow at night. */
function knotTowns(land: Uint16Array) {
  for (const [lon, lat] of TOWNS) {
    const c = Math.floor(((lon + 180) / 360) * LAND_ACROSS)
    const j = Math.floor(((1 - Math.sin((lat * Math.PI) / 180)) / 2) * LAND_DOWN)
    for (let dj = -1; dj <= 1; dj++)
      for (let dc = -1; dc <= 1; dc++) {
        const k = Math.min(LAND_DOWN - 1, Math.max(0, j + dj)) * LAND_ACROSS + ((c + dc + LAND_ACROSS) % LAND_ACROSS)
        const glow = Math.round(255 * (dc === 0 && dj === 0 ? 1 : 0.6))
        if (glow > land[k]! >> 8) land[k] = (land[k]! & 255) | (glow << 8)
      }
  }
}

/**
 * One row of the tone's map. The land: low and green near the coasts and in the wet belts, drier
 * and higher inland in the subtropics, and ice toward the poles. The sea: royal in the deep,
 * brighter over the shelves within a few degrees of land, a slow swell in it, and pale over the pack.
 */
function skinRow(m: Making, j: number) {
  const { smoothed, skin } = m
  const lat = latOfRow(j, SKIN_DOWN)
  const a = Math.abs(lat)
  const z = Math.sin((lat * Math.PI) / 180)
  const across = Math.cos((lat * Math.PI) / 180)
  const polar = smooth(58, 72, a)
  const pack = smooth(70, 82, a)
  const subtropic = Math.exp(-(((a - 24) / 10) ** 2))
  for (let c = 0; c < SKIN_ACROSS; c++) {
    const lon = ((c + 0.5) / SKIN_ACROSS) * 360 - 180
    const l = (lon * Math.PI) / 180
    const x = across * Math.cos(l)
    const y = across * Math.sin(l)
    const distance = fieldAt(smoothed, lon, lat)
    const ground = fbm3(x * 9 + 11, y * 9, z * 9, 4)
    const dry = subtropic * smooth(0.5, 4, distance) + 0.5 * smooth(0.45, 0.7, ground) * smooth(1, 5, distance)
    const land = clamp01(0.12 + 0.4 * dry + 0.55 * (ground - 0.5))
    const shelf = smooth(-4.5, -0.6, distance)
    const swell = fbm3(x * 3 + 7, y * 3, z * 3 - 4, 4) - 0.5
    const sea = 0.48 + 0.1 * shelf + 0.3 * swell
    skin[j * SKIN_ACROSS + c] = Math.round(clamp01(land + (1 - land) * polar) * 255) | (Math.round(clamp01(sea + (0.9 - sea) * pack) * 255) << 8)
  }
}

/**
 * The cloud's cover at a point on the sphere: big soft masses, wound into the arms of a few storms
 * and swirled by the noise itself, thickest along the storm tracks of the middle latitudes and the
 * band of rain at the equator, thinnest over the subtropics.
 */
function cloudAt(px: number, py: number, pz: number, lat: number) {
  // Each storm turns the sky round it, most at its eye, less and less further out, so what is
  // carried round winds into arms.
  for (let k = 0; k < STORMS.length; k++) {
    const ax = STORM_AXES[k * 3]!
    const ay = STORM_AXES[k * 3 + 1]!
    const az = STORM_AXES[k * 3 + 2]!
    const along = px * ax + py * ay + pz * az
    if (along < 0.6) continue
    const [, slat, size, strength] = STORMS[k]!
    const off = Math.acos(Math.min(1, along)) / size
    const angle = strength * Math.exp(-off * off) * (slat > 0 ? 1 : -1)
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    // Rodrigues' turn of the point about the storm's axis.
    const cx = ay * pz - az * py
    const cy = az * px - ax * pz
    const cz = ax * py - ay * px
    const keep = along * (1 - cos)
    const nx = px * cos + cx * sin + ax * keep
    const ny = py * cos + cy * sin + ay * keep
    const nz = pz * cos + cz * sin + az * keep
    px = nx
    py = ny
    pz = nz
  }
  // Swirl: the point moved by a slow noise of its own before the cloud is read there.
  const wx = fbm3(px * 1.6 + 4.1, py * 1.6, pz * 1.6, 3) - 0.5
  const wy = fbm3(px * 1.6, py * 1.6 + 8.3, pz * 1.6, 3) - 0.5
  const wz = fbm3(px * 1.6, py * 1.6, pz * 1.6 - 6.7, 3) - 0.5
  const qx = px + 0.6 * wx
  const qy = py + 0.6 * wy
  const qz = pz + 0.6 * wz
  const mass = fbm3(qx * 2.1, qy * 2.1, qz * 2.1, 6)
  // Inside the masses, thinner and thicker streaks, drawn out along the same swirl.
  const grain = fbm3(qx * 7.5 + 2.2, qy * 7.5, qz * 7.5, 3)
  const a = Math.abs(lat)
  const belt = 0.045 * Math.exp(-((lat / 8) ** 2)) + 0.05 * Math.exp(-(((a - 55) / 13) ** 2)) - 0.055 * Math.exp(-(((a - 24) / 9) ** 2))
  return clamp01(smooth(0.4, 0.68, mass + belt) * (1 + 0.9 * (grain - 0.5)))
}

/** A copy of a map half the size, each texel the mean of the four under it, byte by byte. */
function halve<Data extends Uint8Array | Uint16Array>(map: GlobeMap<Data>, make: (n: number) => Data): GlobeMap<Data> {
  const across = map.across >> 1
  const down = map.down >> 1
  const from = map.data
  const data = make(across * down)
  const stride = map.across
  for (let j = 0; j < down; j++)
    for (let c = 0; c < across; c++) {
      const o = 2 * j * stride + 2 * c
      const a = from[o]!
      const b = from[o + 1]!
      const d = from[o + stride]!
      const e = from[o + stride + 1]!
      const low = ((a & 255) + (b & 255) + (d & 255) + (e & 255) + 2) >> 2
      const high = ((a >> 8) + (b >> 8) + (d >> 8) + (e >> 8) + 2) >> 2
      data[j * across + c] = low | (high << 8)
    }
  return { across, down, data }
}

/** The making's stages: how many steps each takes, and a step. None takes more than a millisecond or two. */
const STAGES: readonly (readonly [steps: number, step: (m: Making, k: number) => void])[] = [
  [TILE, (m, j) => tileRow(j, SEED + 1, m.sky)],
  [
    1,
    (m) => {
      evenTile(m.sky)
      skyTile ??= m.sky
    },
  ],
  [1, (m) => landMask(m.mask)],
  [180, distanceRow],
  [2, (m, k) => (k === 0 ? blurPass(m.distance, m.spare, true) : blurPass(m.spare, m.smoothed, false))],
  [LAND_DOWN, landRow],
  [1, (m) => knotTowns(m.land)],
  [SKIN_DOWN, skinRow],
  [SKIN_DOWN * 2, (m, k) => cloudHalfRow(m, k)],
  // The coarser copies, a map at a level a step.
  [
    (LEVELS - 1) * 3,
    (m, k) => {
      const level = Math.floor(k / 3) + 1
      const { land, skin, cloud } = m.levels
      if (level === 1 && k === 0) {
        land.push({ across: LAND_ACROSS, down: LAND_DOWN, data: m.land })
        skin.push({ across: SKIN_ACROSS, down: SKIN_DOWN, data: m.skin })
        cloud.push({ across: SKIN_ACROSS, down: SKIN_DOWN, data: m.cloud })
      }
      if (k % 3 === 0) land.push(halve(land[level - 1]!, (n) => new Uint16Array(n)))
      else if (k % 3 === 1) skin.push(halve(skin[level - 1]!, (n) => new Uint16Array(n)))
      else cloud.push(halve(cloud[level - 1]!, (n) => new Uint8Array(n)))
    },
  ],
]

/** Half a row of the cloud at a step, so no step runs long. */
function cloudHalfRow(m: Making, k: number) {
  const j = k >> 1
  const half = SKIN_ACROSS >> 1
  const from = (k & 1) * half
  const { cloud } = m
  const lat = latOfRow(j, SKIN_DOWN)
  const z = Math.sin((lat * Math.PI) / 180)
  const across = Math.cos((lat * Math.PI) / 180)
  for (let c = from; c < from + half; c++) {
    const l = (((c + 0.5) / SKIN_ACROSS) * 360 - 180) * (Math.PI / 180)
    cloud[j * SKIN_ACROSS + c] = Math.round(cloudAt(across * Math.cos(l), across * Math.sin(l), z, lat) * 255)
  }
}

/**
 * Works on the surface for about `budget` ms and says whether it's ready. Call it in idle time
 * before the globe is needed, a few ms at a time: no single step of it takes more than a
 * millisecond or two, so it never runs much past its budget. paintGlobe finishes whatever is left
 * at once, unless it is given a budget of its own (GlobeLight.budget).
 */
export function prepareGlobe(budget = Infinity): boolean {
  if (surface) return true
  const start = performance.now()
  const degrees = 360 * 180
  making ??= {
    stage: 0,
    row: 0,
    sky: new Float32Array(TILE * TILE),
    mask: new Float32Array(degrees),
    distance: new Float32Array(degrees),
    smoothed: new Float32Array(degrees),
    spare: new Float32Array(degrees),
    land: new Uint16Array(LAND_ACROSS * LAND_DOWN),
    skin: new Uint16Array(SKIN_ACROSS * SKIN_DOWN),
    cloud: new Uint8Array(SKIN_ACROSS * SKIN_DOWN),
    levels: { land: [], skin: [], cloud: [] },
  }
  const m = making
  while (m.stage < STAGES.length) {
    const [steps, step] = STAGES[m.stage]!
    while (m.row < steps) {
      step(m, m.row++)
      if (performance.now() - start >= budget) return false
    }
    m.stage++
    m.row = 0
  }
  surface = m.levels
  making = null
  return true
}

/** Whether the surface is ready, without doing any of the work. */
export const globeReady = () => surface !== null

/** What the globe is made of, the surface and the night's noise, once made: to hand to another thread (adoptGlobe there). */
export type GlobeMade = { surface: GlobeSurface; sky: Float32Array }

/** The surface and the night's noise as made here, or null before they are. */
export function globeMade(): GlobeMade | null {
  return surface && skyTile ? { surface, sky: skyTile } : null
}

/** Takes the surface as made on another thread (globeMade there), so this one need not make its own. */
export function adoptGlobe(made: GlobeMade): void {
  if (surface) return
  surface = made.surface
  skyTile ??= made.sky
  making = null
}

/** The surface, worked out on first use if prepareGlobe hasn't finished it, and kept. */
export function globeSurface(): GlobeSurface {
  prepareGlobe()
  return surface!
}

// The globe.

const unit = (x: number, y: number, z: number) => {
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l] as const
}
/** Where the light comes from, as seen, while the globe is small: from the right, a little above, and in front. */
const SUN_NEAR = unit(0.6, 0.4, 0.68)
/** And once it fills the screen: from above and a little right, behind the planet, as on the poster. */
const SUN_FAR = unit(0.32, 0.8, -0.36)

export const GLOBE = {
  /** The day's light, from the night side's edge to full, in the sun's height over the ground, near and far. */
  day: [-0.03, 0.34] as const,
  dayFar: [-0.06, 0.62] as const,
  /** How big the disc is against the screen's diagonal when the light starts to swing round behind it, and when it is all the way. */
  orbit: [0.3, 0.75] as const,
  /** The sea's light by day (cool ramp): its tone from the map, kept within these. */
  sea: [0.42, 0.7] as const,
  /** The land's blue (cool ramp) and its green, at the land's lowest tone and its highest. */
  landBlue: [0.4, 0.5] as const,
  landGreen: [0.24, 0.08] as const,
  /** The ice: the light the land's tone climbs to at 1. */
  ice: 0.86,
  /**
   * The other way to print the land, kept to compare: 0 prints it cool, in deeper blue with green
   * in it; 1 prints it as sparse dark red on the night's blue, the way the poster prints its warm
   * ground. It is cool: the red read as heat on a planet's face.
   */
  landWarm: 0 as number,
  /** Cloud: the cool light of its thinnest and its thickest, which it lifts what is under it toward. */
  cloud: [0.66, 0.97] as const,
  /** The cloud's drift on its own, in degrees of longitude a second. */
  drift: 0.4,
  /**
   * How the day comes up out of the night: the share of its way over which it eases in rather than
   * starting at once, so the line between day and night is a soft twilight and not an edge.
   */
  dayToe: 0.3,
  /**
   * The dusk's cool glow: where it lies across the line between day and night and its half-width,
   * in the sun's height; its light on clear ground and over thick cloud. It is wide and faint, a
   * tint the twilight passes through, not a line drawn along it.
   */
  dusk: [-0.015, 0.12] as const,
  duskLight: [0.01, 0.06] as const,
  /** The earthshine on the night side, and how far past the line it reaches, in the sun's height. */
  earth: [0.2, 0.22] as const,
  /**
   * The night face, on the cool ramp, by the light of the sky: the sea's, the land's and the
   * cloud's, faint, so the continents and the weather still read in the dark, and how far past the
   * line it takes to come in, in the sun's height.
   */
  night: { sea: 0.05, land: 0.1, cloud: 0.13, from: 0.18 },
  /** The night side's faint rim: its light, and its depth in airs. */
  nightRim: [0.2, 0.3] as const,
  /** The towns' light at night. */
  towns: 0.7,
  /** The air's depth at the lit edge, as a share of the radius, small and filling the screen, and the least, in CSS px. */
  air: [0.03, 0.13] as const,
  airLeast: 3,
  /**
   * How the air draws in where the edge has turned from the light: the share of its depth left at
   * the last of the light, and how far toward the light (in how much it faces it, 0 to 1) it has
   * its whole depth again.
   */
  airTaper: [0.35, 0.4] as const,
  /** The white running on inside the air into the day, in airs. */
  glow: 1.1,
  /** The red haze outside the edge: its light at the edge, and how far it falls off, in airs. */
  haze: [0.3, 0.42] as const,
  /** How far out the haze reaches where the edge has turned from the light, as a share of how far it reaches where the edge faces it. */
  hazeDraw: 0.35,
  /**
   * How far the edge is turned toward the light where its air is all warm, and where it has handed
   * over all to the cool ramp; and how strong the cool is against the warm it takes over from.
   */
  airTurn: [0.12, 0.5] as const,
  airCool: 0.8,
  /** The towns' lights at night: how much of a texel's light it takes to show one, and how bright it shows (warm ramp). */
  townLights: [0.3, 0.62] as const,
  /** The sea's glint: how bright, near and far. */
  glint: 0.12,
} as const

/** A place glowing on the globe as a warm spark, and how far it has come in, 0 to 1. */
export type Spark = { at: LonLat; shown: number }

export type GlobeLight = {
  disc: GlobeDisc
  view: GlobeView
  /** Seconds since the page opened: the cloud's own drift and the sparks' flicker. Hold it at 0 to keep them still. */
  seconds: number
  /** The screen, in CSS px: the picture is kept within it. */
  width: number
  height: number
  /** A dither cell's side, in CSS px (the field's grain): a sample is a whole number of cells. */
  grain?: number
  /** The places to glow, home first. */
  sparks?: readonly Spark[]
  /**
   * A box the light falls away under (the top bar's), CSS px: within it the light is let down
   * through the ramps toward the night, and it comes back up over BAR.reach outside it.
   */
  bar?: GlobeBox | null
  /** The arcs flown so far (pixelGlobe's frame.flown), one after another, broken by a point out of sight: the light is let down a little in a corridor along them, so the line holds. */
  route?: readonly MarkPoint[] | null
  /**
   * How much of the route is left, 0 to 1, as the marks' `trail` is: the corridor lets the light
   * down only as far as the line still shows, so when the route goes (into the city) no dark track
   * of it is left on the planet.
   */
  trail?: number
  /**
   * The air's depth at the lit edge, CSS px, if not the disc's own (airAt): the landing's first
   * screen settles into a disc far bigger than the cover's with the cover's air, so its bands keep
   * their width as the edge rounds.
   */
  air?: number
  /**
   * How far round behind the planet the light has swung, 0 to 1, if not as far as the disc's size
   * has it (orbitOf): the landing's city lets night fall on Boston as the globe turns back to it.
   */
  orbit?: number
  /**
   * How much of the towns' light at night shows, 0 to 1 (all of it if left out): the landing's city
   * lets it go as the globe comes down on Boston, where a town's few warm texels would otherwise
   * grow into blots, and its own lights come up instead.
   */
  towns?: number
  /**
   * If given, the most ms paintGlobe may spend finishing the surface. If that isn't enough it paints
   * nothing, leaves the picture empty and returns false; call again next frame. Without it the
   * surface is finished at once.
   */
  budget?: number
}

/** How the bar's box lets the light down: how much, and over how far outside it, CSS px. */
export const BAR = { depth: 0.82, reach: 48 } as const

/** The route's corridor: how far either side of the line, in cells, and how much of the light it takes. */
export const CORRIDOR = { cells: 3, depth: 0.3 } as const

/**
 * The most samples the globe's picture takes, past which a sample spans more cells: about 4 ms of
 * painting on a laptop. A small globe is a sample a cell; one filling the screen two or three.
 */
export const GLOBE_SAMPLES = 56_000

/** How big a disc is against the screen, 0 small to 1 filling it: how far round behind it the light has swung. */
export const orbitOf = (r: number, width: number, height: number) => smooth(GLOBE.orbit[0], GLOBE.orbit[1], r / Math.max(1, Math.hypot(width, height)))

/** The air's depth at the lit edge, CSS px, for a disc of radius `r` this far round (orbitOf). */
const airOf = (r: number, orbit: number) => Math.max(GLOBE.airLeast, r * (GLOBE.air[0] + (GLOBE.air[1] - GLOBE.air[0]) * orbit))

/** The air's depth at the lit edge, CSS px, of a disc of radius `r` on a `width` × `height` screen. */
export const airAt = (r: number, width: number, height: number) => airOf(r, orbitOf(r, width, height))

/** How far past the rim the picture reaches, in CSS px, for air `air` deep: the haze, and a cell or two to spare. */
const reachOf = (air: number) => air * GLOBE.haze[1] * 4.2 + 3

/** How far past the rim the picture reaches, in CSS px: the haze, and a cell or two to spare. */
export const hazeReach = (r: number, orbit = 0) => reachOf(airOf(r, orbit))

/** Where the light comes from across the screen, for a disc this far round (orbitOf): x right, y up. */
function sunAcross(orbit: number): [number, number] {
  const x = SUN_NEAR[0] + (SUN_FAR[0] - SUN_NEAR[0]) * orbit
  const y = SUN_NEAR[1] + (SUN_FAR[1] - SUN_NEAR[1]) * orbit
  const flat = Math.hypot(x, y) || 1
  return [x / flat, y / flat]
}

/**
 * How deep the air runs at a point of the edge, CSS px, for air `air` deep where it faces the light
 * and `facing`, how much it faces it (0 to 1). It runs deeper where the edge is turned from the
 * light, as on the poster, where the red is wide on the dark side and the lit side is white almost
 * at once. Past the line between day and night, where the edge has all but left the light, it draws
 * in again as it dims (GLOBE.airTaper), so it ends in a thin red line along the edge and not in a
 * wide spray of loose cells.
 */
function airDepth(air: number, facing: number) {
  const [taperTo, taperFrom] = GLOBE.airTaper
  return air * (1.55 - 0.85 * facing) * (taperTo + (1 - taperTo) * smooth(0, taperFrom, facing))
}

/**
 * Where the white of the air begins under the lit edge, in airs of depth at the top of the disc:
 * the air's light is past the warm ramp's white there. The landing's swell's white-hot current
 * meets the planet here (limbLines).
 */
export const CREST_DEPTH = 0.8

/**
 * The planet's air as two lines across the screen, CSS px down, in column `x` of a `width` ×
 * `height` screen, over the top of the disc: `red`, its edge, where the red air is half its cells
 * as the swell's top current's upper edge is, and `crest`, where its white begins, which runs
 * deeper where the edge is turned from the light, as paintGlobe paints it. The lines are the
 * disc's own circle and one inside it; a column past the disc's side reads them at its side.
 * `air` is the air's depth if not the disc's own. What the landing bends its first screen's swell
 * to meet (shapes.ts swellLines).
 */
export function limbLines(disc: GlobeDisc, x: number, width: number, height: number, air?: number): { red: number; crest: number } {
  const { cx, cy, r } = disc
  const orbit = orbitOf(r, width, height)
  const deepest = air ?? airOf(r, orbit)
  const u = Math.max(-0.98, Math.min(0.98, (x - cx) / r))
  const v = Math.sqrt(1 - u * u)
  const [lx, ly] = sunAcross(orbit)
  const facing = smooth(-0.25, 0.85, u * lx + v * ly)
  const depth = Math.min(r * 0.5, CREST_DEPTH * airDepth(deepest, facing))
  const dx = u * r
  return { red: cy - r * v, crest: cy - Math.sqrt(Math.max(0, (r - depth) ** 2 - dx * dx)) }
}

/** The box the globe's picture must cover: the disc and its haze, within the screen. */
function globeBox(light: GlobeLight, into: GlobeBox): GlobeBox {
  const { cx, cy, r } = light.disc
  const reach = r + reachOf(light.air ?? airOf(r, orbitOf(r, light.width, light.height)))
  into.left = Math.max(0, cx - reach)
  into.top = Math.max(0, cy - reach)
  into.right = Math.min(light.width, cx + reach)
  into.bottom = Math.min(light.height, cy + reach)
  return into
}
const BOX: GlobeBox = { left: 0, top: 0, right: 0, bottom: 0 }

/**
 * Moves and sizes the picture over the globe: a sample a cell where it can, else two, three, four,
 * whatever keeps it under GLOBE_SAMPLES and within its room. Its corner sits on the samples' own
 * grid, so a globe that holds still has samples that hold still against the cells.
 */
export function placeGlobe(image: LightImage, light: GlobeLight) {
  place(image, globeBox(light, BOX), light.grain ?? 1.5, GLOBE_SAMPLES)
}

/** Moves and sizes a picture over a box, its samples as few cells across as `most` samples allow. */
function place(image: LightImage, box: GlobeBox, grain: number, most: number) {
  const { left, top, right, bottom } = box
  const room = Math.min(most, image.data.length / 4)
  let scale = grain
  for (let k = 1; k < 16; k += 0.25) {
    scale = grain * k
    const x = Math.floor(left / scale) * scale
    const y = Math.floor(top / scale) * scale
    if ((Math.ceil((right - x) / scale) + 1) * (Math.ceil((bottom - y) / scale) + 1) <= room) break
  }
  image.scale = scale
  image.x = Math.floor(left / scale) * scale
  image.y = Math.floor(top / scale) * scale
  const across = right > left && bottom > top ? Math.ceil((right - image.x) / scale) + 1 : 0
  const down = across > 0 ? Math.ceil((bottom - image.y) / scale) + 1 : 0
  const fits = across * down <= image.data.length / 4
  image.width = fits ? across : 0
  image.height = fits ? down : 0
}

/**
 * What every row of a frame of the globe shares: the view, the disc, the picture, the maps at the
 * level the disc needs, and the light's numbers worked out for the frame. Filled by paintGlobe, read
 * by paintGlobeRow, which is its own function so the engine optimises it whole.
 */
const FRAME = {
  ex: 0, ey: 0, ez: 0, nx: 0, ny: 0, nz: 0, fx: 0, fy: 0, fz: 0,
  cx: 0, cy: 0, r: 1, scale: 1, x0: 0, y0: 0, W: 0,
  landData: new Uint16Array(1) as Uint16Array, landAcross: 1, landDown: 1,
  skinData: new Uint16Array(1) as Uint16Array, skinAcross: 1, skinDown: 1, cloudData: new Uint8Array(1) as Uint8Array,
  drift: 0, step: 1, coastLow: 0, coastRate: 1,
  sx: 0, sy: 0, sz: 0, gx: 0, gy: 0, gz: 0, lx: 0, ly: 0,
  day0: 0, dayRate: 1, air: 1, glow: 1, haze: 1, reach: 1, rimFrom: 1, glint: 0, towns: 1,
  barOn: false, barLeft: 0, barTop: 0, barRight: 0, barBottom: 0,
  corridor: false,
}

/** The route's corridor, a sample at a time over the picture: the share of the light kept. */
let corridor = new Float32Array(0)

const HALF_PI = Math.PI / 2
/** The angle of (x, y), as Math.atan2 has it to within a hundred-thousandth of a radian, faster. */
function angle(y: number, x: number) {
  const ax = Math.abs(x)
  const ay = Math.abs(y)
  const big = Math.max(ax, ay)
  if (big === 0) return 0
  const a = Math.min(ax, ay) / big
  const s = a * a
  let r = ((((-0.0117212 * s + 0.05265332) * s - 0.11643287) * s + 0.19354346) * s - 0.33262347) * s * a + 0.99997726 * a
  if (ay > ax) r = HALF_PI - r
  if (x < 0) r = Math.PI - r
  return y < 0 ? -r : r
}

/**
 * The globe as light: the disc lit from the upper right (or, filling the screen, from beyond its
 * top edge), its air and the haze of it, and its sparks. Places the picture (placeGlobe) and paints
 * every sample of it: off the globe and its haze the cover is 0, so whatever is behind shows.
 * Returns whether it painted (see GlobeLight.budget).
 */
export function paintGlobe(image: LightImage, light: GlobeLight): boolean {
  if (!surface && !prepareGlobe(light.budget ?? Infinity)) {
    image.width = image.height = 0
    return false
  }
  const { land: lands, skin: skins, cloud: clouds } = surface!
  placeGlobe(image, light)
  const { cx, cy, r } = light.disc
  const { width: W, height: H, data, scale } = image
  if (W <= 0 || H <= 0) return true
  if (!(r > 0)) {
    data.fill(0, 0, W * H * 4)
    return true
  }
  const F = FRAME
  const east = light.view.east
  const north = light.view.north
  const forward = light.view.forward
  F.ex = east[0]!
  F.ey = east[1]!
  F.ez = east[2]!
  F.nx = north[0]!
  F.ny = north[1]!
  F.nz = north[2]!
  F.fx = forward[0]!
  F.fy = forward[1]!
  F.fz = forward[2]!

  // The maps as fine as a sample's width on the ground at the middle of the face, and no finer.
  const texel = (r * 2 * Math.PI) / LAND_ACROSS
  const level = Math.max(0, Math.min(LEVELS - 1, Math.floor(Math.log2(Math.max(1, scale / texel)))))
  const softLevel = Math.max(0, Math.min(LEVELS - 1, Math.floor(Math.log2(Math.max(1, scale / (texel * 2))))))
  const landMap = lands[level]!
  const skinMap = skins[softLevel]!
  F.landData = landMap.data
  F.landAcross = landMap.across
  F.landDown = landMap.down
  F.skinData = skinMap.data
  F.skinAcross = skinMap.across
  F.skinDown = skinMap.down
  F.cloudData = clouds[softLevel]!.data
  // How sharp the coast is: the land's value runs COAST_SPAN degrees either side of it, so a
  // sample's width in degrees, or a map texel's at this level if that is wider, is its edge.
  const degree = (r * Math.PI) / 180
  const edge = Math.max(scale / degree, (0.25 * (1 << level)) / 2) / (2 * COAST_SPAN)
  const coast = Math.max(0.02, Math.min(0.5, edge))
  F.coastLow = 0.5 - coast
  F.coastRate = 1 / (2 * coast)
  F.drift = ((((light.seconds * GLOBE.drift) / 360) % 1) + 1) % 1

  // The light: how far round behind the planet it has swung, and so where it comes from.
  const orbit = light.orbit ?? orbitOf(r, light.width, light.height)
  let sx = SUN_NEAR[0] + (SUN_FAR[0] - SUN_NEAR[0]) * orbit
  let sy = SUN_NEAR[1] + (SUN_FAR[1] - SUN_NEAR[1]) * orbit
  let sz = SUN_NEAR[2] + (SUN_FAR[2] - SUN_NEAR[2]) * orbit
  const length = Math.hypot(sx, sy, sz)
  sx /= length
  sy /= length
  sz /= length
  F.sx = sx
  F.sy = sy
  F.sz = sz
  const half = Math.hypot(sx, sy, sz + 1)
  F.gx = sx / half
  F.gy = sy / half
  F.gz = (sz + 1) / half
  // The way across the screen toward the light, for which part of the edge it catches.
  const flat = Math.hypot(sx, sy) || 1
  F.lx = sx / flat
  F.ly = sy / flat
  const day0 = GLOBE.day[0] + (GLOBE.dayFar[0] - GLOBE.day[0]) * orbit
  const day1 = GLOBE.day[1] + (GLOBE.dayFar[1] - GLOBE.day[1]) * orbit
  F.day0 = day0
  F.dayRate = 1 / (day1 - day0)
  F.glint = GLOBE.glint * (1 - orbit)
  F.towns = (GLOBE.towns / 255) * clamp01(light.towns ?? 1)

  const air = light.air ?? airOf(r, orbit)
  F.air = air
  F.glow = air * GLOBE.glow
  F.haze = air * GLOBE.haze[1]
  F.reach = reachOf(air)
  // Points this far out from the middle (squared) are within the air, the white under it or the night's rim.
  F.rimFrom = Math.max(0, 1 - (air * 6) / r) ** 2
  F.cx = cx
  F.cy = cy
  F.r = r
  F.scale = scale
  F.x0 = image.x
  F.y0 = image.y
  F.W = W
  F.step = scale / r

  const bar = light.bar
  F.barOn = !!bar && bar.bottom > bar.top && bar.right > bar.left
  if (bar) {
    F.barLeft = bar.left
    F.barTop = bar.top
    F.barRight = bar.right
    F.barBottom = bar.bottom
  }
  F.corridor = paintCorridor(image, light)

  for (let j = 0; j < H; j++) paintGlobeRow(data, j)
  if (light.sparks) paintSparks(image, light)
  return true
}

/**
 * Lays the route's corridor over the picture: the share of the light each sample keeps, falling to
 * 1 − CORRIDOR.depth (less as the route goes, by `trail`) within CORRIDOR.cells of the line. Whether there is
 * any route.
 */
function paintCorridor(image: LightImage, light: GlobeLight) {
  const points = light.route
  const depth = CORRIDOR.depth * clamp01(light.trail ?? 1)
  if (!points || points.length < 2 || depth <= 0) return false
  const { width: W, height: H, scale } = image
  if (corridor.length < W * H) corridor = new Float32Array(W * H)
  corridor.fill(1, 0, W * H)
  const grain = light.grain ?? 1.5
  const reach = grain * (CORRIDOR.cells + 1)
  const inner = grain * CORRIDOR.cells
  let any = false
  for (let n = 1; n < points.length; n++) {
    const a = points[n - 1]!
    const b = points[n]!
    if (!a.seen || !b.seen) continue
    any = true
    const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - image.x) / scale))
    const i1 = Math.min(W - 1, Math.ceil((Math.max(a.x, b.x) + reach - image.x) / scale))
    const j0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - reach - image.y) / scale))
    const j1 = Math.min(H - 1, Math.ceil((Math.max(a.y, b.y) + reach - image.y) / scale))
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = dx * dx + dy * dy || 1
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = image.x + (i + 0.5) * scale
        const y = image.y + (j + 0.5) * scale
        const along = clamp01(((x - a.x) * dx + (y - a.y) * dy) / length)
        const d = Math.hypot(x - a.x - dx * along, y - a.y - dy * along)
        if (d >= reach) continue
        const keep = 1 - depth * (1 - smooth(inner, reach, d))
        if (keep < corridor[j * W + i]!) corridor[j * W + i] = keep
      }
  }
  return any
}

/** One row of the globe's picture, by FRAME. */
function paintGlobeRow(data: Float32Array, j: number) {
  const { ex, ey, ez, nx, ny, nz, fx, fy, fz, cx, cy, r, scale, x0, y0, W } = FRAME
  const { landData, landAcross, landDown, skinData, skinAcross, skinDown, cloudData, drift, step, coastLow, coastRate } = FRAME
  const { sx, sy, sz, gx, gy, gz, lx, ly, day0, dayRate, air, glow, haze, reach, rimFrom, glint } = FRAME
  const y = y0 + (j + 0.5) * scale
  const v = (cy - y) / r
  const vv = v * v
  const rowX = v * nx
  const rowY = v * ny
  const rowZ = v * nz
  const rowSun = v * sy
  const rowGlint = v * gy
  const rowFacing = v * ly
  // The bar's box lets the light down under it, and for BAR.reach round it.
  let barRow = -1
  if (FRAME.barOn) {
    const below = y - FRAME.barBottom
    const above = FRAME.barTop - y
    const out = below > above ? below : above
    barRow = out >= BAR.reach ? -1 : out <= 0 ? 0 : out
  }
  const lane = FRAME.corridor
  const [seaLow, seaHigh] = GLOBE.sea
  let u = (x0 + 0.5 * scale - cx) / r
  for (let i = 0, o = j * W * 4; i < W; i++, o += 4, u += step) {
    // How much of the light is kept here: under the bar's box, along the route.
    let shade = 1
    if (barRow >= 0) {
      const x = cx + u * r
      const side = x < FRAME.barLeft ? FRAME.barLeft - x : x > FRAME.barRight ? x - FRAME.barRight : 0
      const out = side > barRow ? side : barRow
      if (out < BAR.reach) shade = 1 - BAR.depth * (1 - smooth(0, BAR.reach, out))
    }
    if (lane) shade *= corridor[j * W + i]!
    const t = u * u + vv
    if (t >= 1) {
      // Off the globe: the red haze of its air on the lit side, thinning out into the sky. Its
      // cover follows its light, so where it is faint whatever is behind it shows, cell by cell,
      // right up to it.
      const rho = Math.sqrt(t)
      const out = (rho - 1) * r
      if (out >= reach) {
        data[o] = data[o + 1] = data[o + 2] = data[o + 3] = 0
        continue
      }
      // Where the edge turns from the light the haze draws in toward it as well as dimming
      // (GLOBE.hazeDraw), so it thins out along the edge into the night rather than leaving its
      // last faint cells strewn out in the sky past the disc.
      const facing = smooth(-0.25, 0.85, (u * lx + rowFacing) / rho)
      const amount = GLOBE.haze[0] * Math.exp(-out / (haze * (GLOBE.hazeDraw + (1 - GLOBE.hazeDraw) * facing))) * facing * shade
      if (amount < 0.006) {
        data[o] = data[o + 1] = data[o + 2] = data[o + 3] = 0
        continue
      }
      layAir(amount, 1, facing)
      done(data, o, smooth(0.006, 0.07, amount))
      continue
    }
    const w = Math.sqrt(1 - t)
    const px = u * ex + rowX + w * fx
    const py = u * ey + rowY + w * fy
    const pz = u * ez + rowZ + w * fz
    // The place under the point: its longitude in turns from 180° west, a whole turn on so it is
    // never below 0, and how far down the axis.
    const turn = angle(py, px) * (0.5 / Math.PI) + 1.5
    const fall = (1 - pz) * 0.5

    // The land, read between the four texels round the point; the towns at the nearest.
    let mx = turn * landAcross - 0.5
    let my = fall * landDown + 0.5
    let c0 = mx | 0
    let r0 = my | 0
    let ax = mx - c0
    let ay = my - r0
    c0 -= landAcross
    if (c0 < 0) c0 += landAcross
    let c1 = c0 + 1 === landAcross ? 0 : c0 + 1
    r0 -= 1
    let r1 = r0 + 1 < landDown ? r0 + 1 : landDown - 1
    if (r0 < 0) r0 = 0
    let a = landData[r0 * landAcross + c0]!
    let b = landData[r0 * landAcross + c1]!
    let c = landData[r1 * landAcross + c0]!
    let d = landData[r1 * landAcross + c1]!
    let top = (a & 255) + ((b & 255) - (a & 255)) * ax
    let bottom = (c & 255) + ((d & 255) - (c & 255)) * ax
    const landValue = (top + (bottom - top) * ay) * (1 / 255)
    // The nearest of the four, picked by arithmetic rather than by branches, which the engine
    // would guess wrong half the time.
    const townLight = landData[(r0 + ((ay * 2) | 0) * (r1 - r0)) * landAcross + c0 + ((ax * 2) | 0) * (c1 - c0)]! >> 8

    // The tone of land and sea.
    mx = turn * skinAcross - 0.5
    my = fall * skinDown + 0.5
    c0 = mx | 0
    r0 = my | 0
    ax = mx - c0
    ay = my - r0
    c0 -= skinAcross
    if (c0 < 0) c0 += skinAcross
    c1 = c0 + 1 === skinAcross ? 0 : c0 + 1
    r0 -= 1
    r1 = r0 + 1 < skinDown ? r0 + 1 : skinDown - 1
    if (r0 < 0) r0 = 0
    const row0 = r0 * skinAcross
    const row1 = r1 * skinAcross
    a = skinData[row0 + c0]!
    b = skinData[row0 + c1]!
    c = skinData[row1 + c0]!
    d = skinData[row1 + c1]!
    top = (a & 255) + ((b & 255) - (a & 255)) * ax
    bottom = (c & 255) + ((d & 255) - (c & 255)) * ax
    const landTone = (top + (bottom - top) * ay) * (1 / 255)
    top = (a >> 8) + ((b >> 8) - (a >> 8)) * ax
    bottom = (c >> 8) + ((d >> 8) - (c >> 8)) * ax
    const seaTone = (top + (bottom - top) * ay) * (1 / 255)

    // The cloud, drifting east on its own.
    mx = (turn + drift) * skinAcross - 0.5
    c0 = mx | 0
    ax = mx - c0
    c0 %= skinAcross
    c1 = c0 + 1 === skinAcross ? 0 : c0 + 1
    top = cloudData[row0 + c0]! + (cloudData[row0 + c1]! - cloudData[row0 + c0]!) * ax
    bottom = cloudData[row1 + c0]! + (cloudData[row1 + c1]! - cloudData[row1 + c0]!) * ax
    const cloud = (top + (bottom - top) * ay) * (1 / 255)

    // The sun's height over the ground here, and the day it makes.
    const sun = u * sx + rowSun + w * sz
    let day = (sun - day0) * dayRate
    // Quick to come up, as the day is on the poster, but from a soft start (GLOBE.dayToe), so the
    // face doesn't break out of the night at full slope along a line.
    day = day <= 0 ? 0 : day >= 1 ? 1 : day * (2 - day) * (day < GLOBE.dayToe ? smooth(0, GLOBE.dayToe, day) : 1)
    let land = (landValue - coastLow) * coastRate
    land = land <= 0 ? 0 : land >= 1 ? 1 : land * land * (3 - 2 * land)

    // The face by day, on the cool ramp: the sea's tone, the land's deeper blue with its green in
    // it, and the cloud over both lifting either toward white.
    const sea = seaLow + (seaHigh - seaLow) * seaTone
    const iced = landTone > 0.6 ? (landTone - 0.6) * 2.5 : 0
    const ground = landTone < 0.6 ? landTone * (1 / 0.6) : 1
    const landBlue = GLOBE.landBlue[0] + (GLOBE.landBlue[1] - GLOBE.landBlue[0]) * ground
    const landAmount = landBlue + (GLOBE.ice - landBlue) * iced
    let amount = sea + (landAmount - sea) * land
    let green = (GLOBE.landGreen[0] + (GLOBE.landGreen[1] - GLOBE.landGreen[0]) * ground) * (1 - iced) * land
    const warmLand = GLOBE.landWarm * land * (1 - iced)
    if (warmLand > 0) {
      amount *= 1 - 0.85 * warmLand
      green *= 1 - warmLand
    }
    const lift = GLOBE.cloud[0] + (GLOBE.cloud[1] - GLOBE.cloud[0]) * cloud
    if (lift > amount) amount += (lift - amount) * cloud
    green *= 1 - cloud
    // The sea throws the sun back where it faces halfway between the sun and the eye.
    if (glint > 0 && land < 1) {
      const halfway = u * gx + rowGlint + w * gz
      if (halfway > 0.95) {
        const h4 = halfway * halfway * halfway * halfway
        const h16 = h4 * h4 * h4 * h4
        amount += h16 * h16 * glint * (1 - cloud) * (1 - land)
      }
    }
    amount *= day
    green *= day

    // At the edge: the air, and the light running on inside it.
    let airLight = 0
    let airBy = 1
    let airFacing = 1
    let nightRim = 0
    if (t > rimFrom) {
      const rho = Math.sqrt(t)
      const depth = (1 - rho) * r
      const facing = smooth(-0.25, 0.85, (u * lx + rowFacing) / rho)
      airFacing = facing
      if (facing > 0) {
        const deep = airDepth(air, facing)
        if (depth < deep) {
          // Slow through the red where the edge is turned from the light, quick to white where it
          // faces it. The face under it is lost in it toward the edge.
          const rise = Math.pow(depth / deep, 2.1 - 1.2 * facing)
          airLight = (0.3 + 0.7 * rise) * facing
          const keep = 1 - facing * (1 - smooth(0.35, 1, depth / deep))
          amount *= keep
          green *= keep
        } else if (depth < deep * 1.8) {
          // Its light goes on a little way inside, thinning evenly, so the face's own white and
          // cyan take over from it without a line between them. It goes on in the air's own colour
          // where the air leaves off, white where the edge faces the light and down the warm ramp
          // as the edge turns from it. Were it white turned down instead, the white's red and green
          // would light without its blue and print a strip of yellow along the edge, cut off
          // where the air above it is red. Where the edge is turned from the light there is no
          // white under it to hand over to, so it goes on less far, and the red stays a band at
          // the edge rather than spreading over the night as loose cells.
          airLight = facing
          airBy = 1 - smooth(deep, deep * (1 + 0.8 * facing), depth)
        }
        // The white running on inside the air into the day: slowly down through white and cyan,
        // then away into the face's own light.
        const past = depth - deep * 0.8
        const white =
          facing * (past <= 0 ? 0.97 * smooth(0.45, 0.8, depth / deep) : past < glow ? 0.97 - 0.19 * (past / glow) : 0.78 * Math.exp((glow - past) / (glow * 0.8)))
        if (white > amount) amount = white
      }
      if (facing < 1) nightRim = (1 - facing) * GLOBE.nightRim[0] * Math.exp(-depth / (air * GLOBE.nightRim[1]))
    }

    let k = at(amount * shade)
    LIGHT[0] = COOL[k]!
    LIGHT[1] = COOL[k + 1]! > green * shade ? COOL[k + 1]! : green * shade
    LIGHT[2] = COOL[k + 2]!
    if (warmLand > 0) lay(WARM, 0.3 * day * (1 - cloud) * shade, warmLand)
    if (airLight > 0) layAir(airLight * shade, airBy, airFacing)
    if (nightRim > 0) lay(COOL, nightRim * shade, 1)

    // The dusk: a faint cool glow across the line between day and night, brightest over cloud, so
    // the day gives way to the night in the blues, with no loose red cells along the line.
    const dusk = (sun - GLOBE.dusk[0]) * (1 / GLOBE.dusk[1])
    if (dusk > -1 && dusk < 1) {
      const band = (1 - dusk * dusk) * (1 - dusk * dusk)
      lay(COOL, band * (GLOBE.duskLight[0] + (GLOBE.duskLight[1] - GLOBE.duskLight[0]) * cloud) * shade, 1)
    }
    // Earthshine, fading away from the line into the night. It reaches back over the line as far as
    // the day's soft start (GLOBE.dayToe), and the day takes over from it where the day's own light
    // is the stronger, so between the two there is neither a dark gap nor a step.
    if (sun < day0 + GLOBE.dayToe / dayRate) {
      const earth = GLOBE.earth[0] * smooth(-GLOBE.earth[1], day0 + 0.02, sun)
      if (earth > 0.01) {
        k = at(earth * shade)
        if (COOL[k + 2]! > LIGHT[2]!) LIGHT[2] = COOL[k + 2]!
      }
    }
    // Night: the night face, the land, sea and cloud still there in the dark, and the towns through
    // what cloud there is.
    if (sun < day0 + 0.02) {
      const { night } = GLOBE
      const dark = smooth(day0 + 0.02, day0 - night.from, sun)
      if (dark > 0) lay(COOL, (night.sea + (night.land - night.sea) * land + night.cloud * cloud) * dark * shade, 1)
      // A town shows as a light of its own, gold, where enough of it comes through the cloud, never
      // as the scatter of red cells a faint warm light is printed as.
      const town = townLight * FRAME.towns * (1 - 0.85 * cloud)
      if (town > GLOBE.townLights[0] && land > 0.5) lay(WARM, GLOBE.townLights[1] * shade, smooth(day0 + 0.02, day0 - 0.1, sun))
    }
    done(data, o, 1)
  }
}

const sunWorld = new Float64Array(3)

/** How a spark looks: its glow's radius at the least and as a share of the globe's, in CSS px. */
const SPARK = { least: 2.5, share: 0.012 } as const

/**
 * Each place shown as a warm spark, white-hot at its heart and red round it, where it is on the
 * globe's face; behind the globe it doesn't show. It flickers a little, with the time.
 */
function paintSparks(image: LightImage, light: GlobeLight) {
  const { cx, cy, r } = light.disc
  const { east, north, forward } = light.view
  const size = Math.max(SPARK.least, r * SPARK.share)
  // The light's way in the world's own axes: the screen's sun turned back through the view.
  const { sx, sy, sz } = FRAME
  sunWorld[0] = sx * east[0]! + sy * north[0]! + sz * forward[0]!
  sunWorld[1] = sx * east[1]! + sy * north[1]! + sz * forward[1]!
  sunWorld[2] = sx * east[2]! + sy * north[2]! + sz * forward[2]!
  const sparks = light.sparks!
  for (let n = 0; n < sparks.length; n++) {
    const { at: place, shown } = sparks[n]!
    if (!(shown > 0)) continue
    const lat = (place[1] * Math.PI) / 180
    const lon = (place[0] * Math.PI) / 180
    const vx = Math.cos(lat) * Math.cos(lon)
    const vy = Math.cos(lat) * Math.sin(lon)
    const vz = Math.sin(lat)
    const depth = vx * forward[0]! + vy * forward[1]! + vz * forward[2]!
    if (depth <= 0.05) continue
    const x = cx + (vx * east[0]! + vy * east[1]! + vz * east[2]!) * r
    const y = cy - (vx * north[0]! + vy * north[1]! + vz * north[2]!) * r
    // A town's light shows only where it is getting dark: by day its pin marks it.
    const sun = vx * sunWorld[0] + vy * sunWorld[1] + vz * sunWorld[2]
    const dark = smooth(0.12, -0.02, sun)
    if (!(dark > 0)) continue
    const flicker = 0.92 + 0.08 * Math.sin(light.seconds * 4.7 + n * 2.1)
    glow(image, x, y, size, shown * flicker * dark * smooth(0.05, 0.35, depth))
  }
}

/** A warm glow round a point: white-hot within `size` CSS px of it, falling through red to nothing. */
function glow(image: LightImage, x: number, y: number, size: number, strength: number) {
  const { width: W, height: H, data, scale } = image
  const reach = size * 2.2
  const i0 = Math.max(0, Math.floor((x - reach - image.x) / scale))
  const i1 = Math.min(W - 1, Math.ceil((x + reach - image.x) / scale))
  const j0 = Math.max(0, Math.floor((y - reach - image.y) / scale))
  const j1 = Math.min(H - 1, Math.ceil((y + reach - image.y) / scale))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const dx = (image.x + (i + 0.5) * scale - x) / size
      const dy = (image.y + (j + 0.5) * scale - y) / size
      const amount = strength * Math.exp(-(dx * dx + dy * dy) * 0.9)
      if (amount < 0.02) continue
      const o = (j * W + i) * 4
      LIGHT[0] = data[o]!
      LIGHT[1] = data[o + 1]!
      LIGHT[2] = data[o + 2]!
      lay(WARM, amount, 1)
      done(data, o, 1)
    }
}

// The sky the globe hangs in: the story screen's backdrop.

/**
 * The night the story's globe hangs in. Mostly it is the ground and its stars (the
 * print's empty sky). Across its middle, behind the globe, runs one faint current, an echo of the
 * first screen's swell at a fifth of its light: rising to the right on the swell's sweep, its body
 * the cool ramp's night and dusk with a little royal at its heart, broken into fronts and cloud by
 * the swell's own weather, and along its upper edge a thread of red where a broad warm front lies
 * over it, as the poster's horizon has. It is kept well clear of the bar above and the copy below.
 */
export const SKY = {
  /** Cells to a sample: the weather is soft, so its picture is coarse. */
  cells: 4,
  /** The body's light at its heart (cool ramp), and the red edge's at its strongest (warm ramp). */
  band: 0.25,
  thread: 0.2,
  /** The body's half-width, as a share of the screen's height, and its slope, down per across. */
  wide: 0.13,
  slope: -0.16,
  /** The swell's own gentle wave along it: how high, in screen heights, and how many to the screen's height. */
  wave: 0.035,
  waves: 2.2,
  /** Where the red edge lies over the body, and its half-width, in body half-widths. */
  edge: [-1.05, 0.15] as const,
  /** How far the red edge keeps from the globe's middle, from where it starts thinning to where it is whole, in radii. */
  clear: [1.25, 2.1] as const,
  /** How fast the weather drifts east, CSS px a second. */
  speed: 3,
  /** How far the current keeps from the bar and from the copy, CSS px. */
  keep: 48,
  /** The drain's ragged front, as a share of the way, and how soft its edge is. */
  ragged: 0.22,
  soft: 0.08,
} as const

export type SkyLight = {
  /** The screen, CSS px. */
  width: number
  height: number
  /** Seconds since the page opened: the weather drifts with them. Hold it at 0 to keep it still. */
  seconds: number
  /** A dither cell's side, CSS px (the field's grain). */
  grain?: number
  /** Where the weather may lie: below the bar and above the copy, CSS px from the top. */
  top: number
  bottom: number
  /** The point the band runs through, the globe's middle at rest. */
  through: { x: number; y: number }
  /** How much of the weather is on, 0 to 1: it comes up with the story. */
  shown?: number
  /** The drain as the city comes, 0 to 1: the weather goes out far samples first, toward `through`. */
  drain?: number
  /**
   * Whether the sky prints its empty ground too, cover 1 everywhere (the default); or only the
   * band's lit samples, cover 0 elsewhere, over a field already drained to the same ground, whose
   * cells are the same cells.
   */
  ground?: boolean
  /** A box the light falls away under, as GlobeLight's. */
  bar?: GlobeBox | null
  /**
   * The globe's disc as it is now, if it is up: the red edge keeps off it and off a ring of air
   * round it, so the planet's own limb is the only warm thing at its edge.
   */
  disc?: GlobeDisc | null
}

/** The least light a sample of the band holds for the sky to print it over a field's own ground. */
const SKY_LEAST = 0.006

/** A picture with room for the whole screen at the sky's scale. */
export function skyImage(width: number, height: number, grain = 1.5): LightImage {
  return lightImage(width, height, grain * SKY.cells)
}

let skyTile: Float32Array | null = null

/** The sky's noise: made with the surface (prepareGlobe), or at once if the sky comes first. */
function skyNoise() {
  if (!skyTile) {
    const tile = new Float32Array(TILE * TILE)
    for (let j = 0; j < TILE; j++) tileRow(j, SEED + 1, tile)
    evenTile(tile)
    skyTile = tile
  }
  return skyTile
}

/**
 * The sky as light over the whole screen, cover 1 everywhere: the ground's stars, and the
 * current. Its weather drains far samples first, each sample's light falling through the ramps to
 * the ground as the drain's ragged front passes it. Without its `ground`, only the current's lit
 * samples are covered. Whether any sample is.
 */
export function paintSky(image: LightImage, sky: SkyLight): boolean {
  const tile = skyNoise()
  const scale = (sky.grain ?? 1.5) * SKY.cells
  const across = Math.ceil(sky.width / scale) + 1
  // A row above the screen's top as well: where another canvas ends just over it (held still, the
  // opening's screen), a cell cut by the edge whose middle is just above it is printed here too,
  // so its lower part is the same cell as its upper part.
  const down = Math.ceil(sky.height / scale) + 2
  const fits = across * down * 4 <= image.data.length
  image.scale = scale
  image.x = 0
  image.y = -scale
  image.width = fits ? across : 0
  image.height = fits ? down : 0
  if (!fits) return false
  const { data } = image
  const ground = sky.ground ?? true
  const shown = clamp01(sky.shown ?? 1)
  const drain = clamp01(sky.drain ?? 0)
  // Nothing of the current to show: only the ground, or nothing at all.
  if (shown <= 0 || drain >= 1) {
    if (!ground) {
      image.width = image.height = 0
      return false
    }
    for (let k = 0, n = across * down * 4; k < n; k += 4) {
      data[k] = data[k + 1] = data[k + 2] = 0
      data[k + 3] = 1
    }
    return true
  }
  const bare = ground ? 1 : 0
  let inked = ground
  const { x: tx, y: ty } = sky.through
  const H = sky.height
  const wide = Math.max(1, H * SKY.wide)
  const shift = (sky.seconds * SKY.speed) / H
  const far = Math.max(Math.hypot(tx, ty), Math.hypot(sky.width - tx, ty), Math.hypot(tx, H - ty), Math.hypot(sky.width - tx, H - ty), 1)
  // The drain's front, from past the farthest corner in to past the middle.
  const front = 1 + SKY.ragged / 2 + SKY.soft - drain * (1 + SKY.ragged + SKY.soft * 2)
  const from = sky.top + SKY.keep / 2
  const to = sky.bottom - SKY.keep / 2
  const bar = sky.bar
  const disc = sky.disc && sky.disc.r > 0 ? sky.disc : null
  const [edgeAt, edgeWide] = SKY.edge
  for (let j = 0; j < down; j++) {
    const y = (j - 0.5) * scale
    // Clear of the bar and the copy: the weather thins out over `keep` before either.
    const room = smooth(from - SKY.keep / 2, from + SKY.keep / 2, y) * smooth(to + SKY.keep / 2, to - SKY.keep / 2, y)
    for (let i = 0, o = j * across * 4; i < across; i++, o += 4) {
      if (room <= 0) {
        data[o] = data[o + 1] = data[o + 2] = 0
        data[o + 3] = bare
        continue
      }
      const x = (i + 0.5) * scale
      const u = x / H
      const v = y / H
      // The current's line: through the globe's resting middle, rising to the right, waving a little.
      const line = ty + SKY.slope * (x - tx) + H * SKY.wave * Math.sin(SKY.waves * (u - shift * 0.5) * Math.PI)
      const off = (y - line) / wide
      if (off < -2.2 || off > 2.6) {
        data[o] = data[o + 1] = data[o + 2] = 0
        data[o + 3] = bare
        continue
      }
      let left = 1
      if (drain > 0) {
        const order = Math.hypot(x - tx, y - ty) / far + SKY.ragged * (tileAt(tile, u + 0.37, v + 0.61) - 0.5) * 3
        left = clamp01((front - order) / SKY.soft)
      }
      let lit = shown * left * room
      if (bar) {
        const side = x < bar.left ? bar.left - x : x > bar.right ? x - bar.right : 0
        const below = y - bar.bottom
        const above = bar.top - y
        const out = Math.max(side, below > above ? below : above, 0)
        if (out < BAR.reach) lit *= 1 - BAR.depth * (1 - smooth(0, BAR.reach, out))
      }
      // The swell's weather, at its own scale: broad fronts with finer cloud in them, drifting east.
      const fronts = tileAt(tile, (u - shift) * 0.42, off * 0.16 + u * 0.12 + 0.13)
      const cloud = tileAt(tile, (u - shift * 1.7) * 1.3 + 0.5, off * 0.45 + u * 0.3 + 0.29)
      const weather = 1.3 * (fronts - 0.5) + 1.1 * (cloud - 0.5)
      const body = Math.exp(-1.6 * off * off)
      lay(COOL, SKY.band * body * clamp01(0.62 + 1.6 * weather) * lit, 1)
      // Its upper edge: red, only where a broad warm front lies over it, broken by the cloud. The
      // fronts are read by how far out from the globe they are, either side the same, so the red
      // lies balanced on both sides of it and drifts out from it both ways.
      const e = (off - edgeAt - 0.25 * (cloud - 0.5)) / edgeWide
      let clear = 1
      if (disc) {
        const reach = Math.hypot(x - disc.cx, y - disc.cy) / disc.r
        clear = smooth(SKY.clear[0], SKY.clear[1], reach)
      }
      if (e > -2 && e < 2 && clear > 0) {
        const out = Math.abs(x - tx) / H
        const warmFront = smooth(0.44, 0.58, tileAt(tile, (out - shift * 0.8) * 0.3 + 0.71, 0.43 + out * 0.05))
        lay(WARM, SKY.thread * Math.exp(-e * e) * warmFront * clamp01(0.45 + 2.2 * (cloud - 0.42)) * clear * lit, 1)
      }
      done(data, o, 1)
      if (!ground) {
        const any = data[o]! + data[o + 1]! + data[o + 2]! >= SKY_LEAST
        data[o + 3] = any ? 1 : 0
        if (any) inked = true
      }
    }
  }
  return inked
}

// The seam: the strip under the held screen, handing its sky over to the page.

/** The seam's depth for a screen this tall, CSS px. */
export const seamDepth = (height: number) => Math.round(Math.min(160, Math.max(64, height * 0.15)))

/** Cells to a sample in the seam's picture. */
const SEAM_CELLS = 2

/** A picture with room for the seam at its scale. */
export function seamImage(width: number, height: number, grain = 1.5): LightImage {
  return lightImage(width, seamDepth(height), grain * SEAM_CELLS)
}

/**
 * The seam as light: the screen's night carried on under it, its stars thinning out cell
 * by cell, down a ragged edge, until the page's own ground is all that's left. The light is 0
 * throughout; only the cover falls, so the cells go out in the print's hash order. `shift` moves the
 * ragged edge along with the drift, CSS px.
 */
export function paintSeam(image: LightImage, seam: { width: number; height: number; grain?: number; shift?: number }) {
  const tile = skyNoise()
  const scale = (seam.grain ?? 1.5) * SEAM_CELLS
  const depth = seamDepth(seam.height)
  const across = Math.ceil(seam.width / scale) + 1
  // A row above the seam's top as well: a cell the screen's foot cuts whose middle is just above it
  // is printed here too, so its lower part, on the seam, is the same cell as its upper part.
  const down = Math.ceil(depth / scale) + 2
  const fits = across * down * 4 <= image.data.length
  image.scale = scale
  image.x = 0
  image.y = -scale
  image.width = fits ? across : 0
  image.height = fits ? down : 0
  if (!fits) return
  const { data } = image
  const shift = seam.shift ?? 0
  for (let j = 0; j < down; j++) {
    const v = ((j - 0.5) * scale) / depth
    for (let i = 0, o = j * across * 4; i < across; i++, o += 4) {
      const x = ((i + 0.5) * scale + shift) / depth
      const ragged = (tileAt(tile, x * 0.22 + 0.71, 0.43) - 0.5) * 1.6 + (tileAt(tile, x * 0.9, v * 0.5 + 0.17) - 0.5) * 0.7
      data[o] = data[o + 1] = data[o + 2] = 0
      // The edge goes ragged only on the way down: along the screen's foot every cell is still the
      // screen's night, so the seam meets it with no cell cut in two.
      data[o + 3] = 1 - smooth(0.08, 0.92, v + ragged * 0.35 * (v <= 0 ? 0 : v < 0.25 ? v * 4 : 1))
    }
  }
}

// The marks over the globe: the route and the pins, in whole cells.

/**
 * A place's pin as seen (pixelGlobe's frame.pins), how far it has come in, 0 to 1, and how far it
 * has turned blue, 0 to 1 (none if left out): home's, as night falls on it on the way down to the city.
 */
export type Pin = MarkPoint & { shown: number; blue?: number }

/** A leader from a pin out to its chip (pixelGlobe's chipPlaces), CSS px. */
export type Leader = { fromX: number; fromY: number; toX: number; toY: number }

export type GlobeMarks = {
  /** The screen, CSS px. */
  width: number
  height: number
  /** A dither cell's side, CSS px, and where the lattice's corner is on this canvas. */
  grain?: number
  originX?: number
  originY?: number
  /** A pin's side, CSS px (the globe's --globe-cell). */
  cell: number
  pins?: readonly Pin[]
  /** The arcs flown so far (pixelGlobe's frame.flown), broken where a point is out of sight, and how much of them is left, 0 to 1. */
  route?: readonly MarkPoint[]
  trail?: number
  /**
   * The traveller's square, CSS px, and how far it is in, 0 to 1. Its ring is printed here: the
   * square grown by MARKS.ring cells on every side, the night ground, closed, for the tile to be
   * printed in; and a pin it sits over gives way to it, cell by cell, until it has flown on.
   */
  traveller?: { x: number; y: number; size: number; shown: number } | null
  /** Leaders from pins out to chips pushed off them, drawn a cell wide in white. */
  leaders?: readonly Leader[] | null
}

/**
 * The marks' look: the route a white line two cells wide with a cell of night either side, so it
 * reads over land, sea and cloud alike; a pin a square on the lattice, a cyan heart in a white ring,
 * cased the same; the traveller's ring two cells of the night ground. The line is always at least a
 * sample wide where its picture is coarser than a cell. `most` is the samples the picture may take.
 */
export const MARKS = { core: 1, casing: 1, ring: 2, leader: 0.5, most: 160_000 } as const

const MARK_WHITE = [0.985, 0.95, 0.95] as const
/** The casing: the night ground with its first step of blue among it. */
const MARK_NIGHT = [0, 0, 0.26] as const
const MARK_DARK = [0, 0, 0] as const
const MARK_CYAN = [0, 1, 1] as const

/** The box the marks need, within the screen. */
function marksBox(marks: GlobeMarks, grain: number, into: GlobeBox): GlobeBox {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  const route = marks.route
  if (route && (marks.trail ?? 1) > 0) {
    const reach = grain * (MARKS.core + MARKS.casing + 1) + 2
    for (let n = 0; n < route.length; n++) {
      const p = route[n]!
      if (!p.seen) continue
      if (p.x - reach < left) left = p.x - reach
      if (p.x + reach > right) right = p.x + reach
      if (p.y - reach < top) top = p.y - reach
      if (p.y + reach > bottom) bottom = p.y + reach
    }
  }
  const pins = marks.pins
  if (pins) {
    const reach = marks.cell + 4
    for (let n = 0; n < pins.length; n++) {
      const p = pins[n]!
      if (!p.seen || !(p.shown > 0)) continue
      if (p.x - reach < left) left = p.x - reach
      if (p.x + reach > right) right = p.x + reach
      if (p.y - reach < top) top = p.y - reach
      if (p.y + reach > bottom) bottom = p.y + reach
    }
  }
  const traveller = marks.traveller
  if (traveller && traveller.shown > 0) {
    const reach = grain * (MARKS.ring + 1)
    if (traveller.x - reach < left) left = traveller.x - reach
    if (traveller.x + traveller.size + reach > right) right = traveller.x + traveller.size + reach
    if (traveller.y - reach < top) top = traveller.y - reach
    if (traveller.y + traveller.size + reach > bottom) bottom = traveller.y + traveller.size + reach
  }
  const leaders = marks.leaders
  if (leaders)
    for (let n = 0; n < leaders.length; n++) {
      const l = leaders[n]!
      left = Math.min(left, l.fromX - 2, l.toX - 2)
      right = Math.max(right, l.fromX + 2, l.toX + 2)
      top = Math.min(top, l.fromY - 2, l.toY - 2)
      bottom = Math.max(bottom, l.fromY + 2, l.toY + 2)
    }
  into.left = Math.max(0, left)
  into.top = Math.max(0, top)
  into.right = Math.min(marks.width, right)
  into.bottom = Math.min(marks.height, bottom)
  return into
}
const MARKS_BOX: GlobeBox = { left: 0, top: 0, right: 0, bottom: 0 }

/** Lays a mark's light on a sample, the strongest of each amount winning, and its cover. */
function mark(data: Float32Array, o: number, light: readonly number[], cover: number) {
  if (light[0]! > data[o]!) data[o] = light[0]!
  if (light[1]! > data[o + 1]!) data[o + 1] = light[1]!
  if (light[2]! > data[o + 2]!) data[o + 2] = light[2]!
  if (cover > data[o + 3]!) data[o + 3] = cover
}

/** A line from a to b laid on the picture: `light` within `core` CSS px of it, `casing` light out to `reach`. */
function line(
  image: LightImage,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  core: number,
  reach: number,
  light: readonly number[],
  casing: readonly number[] | null,
  cover: number,
) {
  const { width: W, height: H, data, scale } = image
  const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - image.x) / scale))
  const i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + reach - image.x) / scale))
  const j0 = Math.max(0, Math.floor((Math.min(ay, by) - reach - image.y) / scale))
  const j1 = Math.min(H - 1, Math.ceil((Math.max(ay, by) + reach - image.y) / scale))
  const dx = bx - ax
  const dy = by - ay
  const length = dx * dx + dy * dy || 1
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const x = image.x + (i + 0.5) * scale
      const y = image.y + (j + 0.5) * scale
      const along = clamp01(((x - ax) * dx + (y - ay) * dy) / length)
      const d = Math.hypot(x - ax - dx * along, y - ay - dy * along)
      if (d >= reach) continue
      if (d <= core) mark(data, (j * W + i) * 4, light, cover)
      else if (casing) mark(data, (j * W + i) * 4, casing, cover)
    }
}

/**
 * The route, the pins, the traveller's ring and the chips' leaders as light, in a picture of their
 * own to print over the globe's: a sample a cell, cover 0 off the marks. Where a mark comes in or
 * goes (a pin's `shown`, the route's `trail`, the traveller's `shown`), its cells come and go in the
 * print's hash order rather than fading.
 */
export function paintMarks(image: LightImage, marks: GlobeMarks) {
  const grain = marks.grain ?? 1.5
  place(image, marksBox(marks, grain, MARKS_BOX), grain, MARKS.most)
  const { width: W, height: H, data, scale } = image
  if (W <= 0 || H <= 0) return
  data.fill(0, 0, W * H * 4)
  // A cell's middle is within `core` of the line for two cells across it; where a sample spans
  // more than a cell, the line is kept at least a sample wide, so it never breaks into dashes.
  const core = Math.max(grain * MARKS.core, 0.75 * scale)
  const reach = Math.max(core + grain * MARKS.casing, core + scale)
  const trail = clamp01(marks.trail ?? 1)
  const route = marks.route
  if (route && trail > 0)
    for (let n = 1; n < route.length; n++) {
      const a = route[n - 1]!
      const b = route[n]!
      if (a.seen && b.seen) line(image, a.x, a.y, b.x, b.y, core, reach, MARK_WHITE, MARK_NIGHT, trail)
    }
  const leaders = marks.leaders
  if (leaders)
    for (let n = 0; n < leaders.length; n++) {
      const l = leaders[n]!
      line(image, l.fromX, l.fromY, l.toX, l.toY, Math.max(grain * MARKS.leader, 0.5 * scale), Math.max(grain * MARKS.leader, 0.5 * scale) + grain, MARK_WHITE, MARK_NIGHT, 1)
    }
  const traveller = marks.traveller && marks.traveller.shown > 0 ? marks.traveller : null
  const ring = grain * MARKS.ring
  if (marks.pins) {
    // Squares on the lattice, not the screen: measured along its turned rows and columns.
    const c = Math.cos(TILT)
    const s = Math.sin(TILT)
    const ox = marks.originX ?? 0
    const oy = marks.originY ?? 0
    for (let n = 0; n < marks.pins.length; n++) {
      const pin = marks.pins[n]!
      if (!pin.seen || !(pin.shown > 0)) continue
      // The pin grows in as it comes, and sits on a cell's middle.
      const grow = 0.6 + 0.4 * (1 - (1 - Math.min(1, pin.shown)) ** 3)
      const side = marks.cell * grow
      let cover = Math.min(1, pin.shown)
      // Under the traveller it gives way, and comes back cell by cell as the traveller flies off.
      if (traveller) {
        const mx = traveller.x + traveller.size / 2
        const my = traveller.y + traveller.size / 2
        const away = Math.max(Math.abs(pin.x - mx), Math.abs(pin.y - my)) - traveller.size / 2 - ring - side / 2
        cover *= 1 - traveller.shown * (1 - smooth(0, grain * 4, away))
      }
      if (!(cover > 0)) continue
      const pu = (pin.x - ox) * c + (pin.y - oy) * s
      const pv = -(pin.x - ox) * s + (pin.y - oy) * c
      const mu = (Math.floor(pu / grain) + 0.5) * grain
      const mv = (Math.floor(pv / grain) + 0.5) * grain
      // Turning blue, its cyan heart fills out to a cell inside its white edge and its casing goes:
      // a blue marker, with nothing round it.
      const blue = clamp01(pin.blue ?? 0)
      const heart = side / 4 + (side / 2 - grain - side / 4) * blue
      const out = side / 2 + grain * 1.5 * (1 - blue)
      const i0 = Math.max(0, Math.floor((pin.x - out * 1.3 - image.x) / scale))
      const i1 = Math.min(W - 1, Math.ceil((pin.x + out * 1.3 - image.x) / scale))
      const j0 = Math.max(0, Math.floor((pin.y - out * 1.3 - image.y) / scale))
      const j1 = Math.min(H - 1, Math.ceil((pin.y + out * 1.3 - image.y) / scale))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = image.x + (i + 0.5) * scale - ox
          const y = image.y + (j + 0.5) * scale - oy
          const d = Math.max(Math.abs(x * c + y * s - mu), Math.abs(-x * s + y * c - mv))
          if (d >= out) continue
          const o = (j * W + i) * 4
          // A pin sits over the route: its light replaces the line's.
          const light = d <= heart ? MARK_CYAN : d <= side / 2 ? MARK_WHITE : MARK_NIGHT
          data[o] = light[0]
          data[o + 1] = light[1]
          data[o + 2] = light[2]
          data[o + 3] = Math.max(cover, d > side / 2 ? data[o + 3]! : 0)
        }
    }
  }
  if (traveller) {
    // The traveller's ring: its square grown by `ring` on every side, all of it the night ground,
    // over the route and the pins, closed, so the tile printed over it is ringed exactly.
    const i0 = Math.max(0, Math.floor((traveller.x - ring - image.x) / scale))
    const i1 = Math.min(W - 1, Math.ceil((traveller.x + traveller.size + ring - image.x) / scale))
    const j0 = Math.max(0, Math.floor((traveller.y - ring - image.y) / scale))
    const j1 = Math.min(H - 1, Math.ceil((traveller.y + traveller.size + ring - image.y) / scale))
    const cover = Math.min(1, traveller.shown)
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        // Every sample that touches the ring's box, so the ring is closed whatever cells its samples hold.
        const x = image.x + i * scale
        const y = image.y + j * scale
        if (x + scale <= traveller.x - ring || x >= traveller.x + traveller.size + ring || y + scale <= traveller.y - ring || y >= traveller.y + traveller.size + ring) continue
        const o = (j * W + i) * 4
        data[o] = MARK_DARK[0]
        data[o + 1] = MARK_DARK[1]
        data[o + 2] = MARK_DARK[2]
        data[o + 3] = cover
      }
  }
}
