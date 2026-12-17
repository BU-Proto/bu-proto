// Boston, as the landing's last screen draws it: its ground and its buildings, worked out once from
// the map and kept. The river and its banks, the bridges, every street, the parks and the four
// campuses' buildings are OpenStreetMap's (lib/bostonStreets, lib/bostonCampuses), traced from
// above and baked in, and so is the shore of the harbor and the bay (lib/bostonCoast) and the
// country round the city, its highways, main roads and towns (lib/bostonMetro), and past it the
// coast, the cities, towns and highways of New England and the continent, from Natural Earth and
// OpenStreetMap (lib/bostonRegion); the few towers that make the skyline Boston's are laid down
// here from their latitudes and longitudes. So the city reads as Boston from above at night, as
// the map has it, without a picture of it.
//
// The Charles runs across the middle, broad between the BU Bridge and the Longfellow, narrow and
// winding up past Harvard, with Storrow Drive and the Esplanade on its Boston bank and Memorial
// Drive on its Cambridge one. The campuses are what stand up: Northeastern round Centennial Common
// on Huntington Avenue, Boston University strung along Commonwealth Avenue by the river, MIT's
// main group round the Great Dome and Killian Court, and Harvard Yard with the river houses below
// it, each building its real footprint and height, a few in the parts they are built in (the
// Center for Computing and Data Sciences' stacked boxes, Warren Towers' three towers over their
// base: lib/bostonCampuses' CAMPUS_PARTS), their landmarks crowned (CROWNS) and their lawns and
// quads green among them. The rest of the city lies flat, and is drawn as a city is
// seen at night: its streets in a clear order of light, side streets to highways to the bridges;
// its blocks dark between them, lighter along their street fronts and the more built up the
// neighbourhood; its parks a darker green; its water darkest, with its banks a lit line; and lamps
// down its streets and bridges. The skyline's few towers stand over it, so the campuses carry the
// picture.
//
// Everything is on the city's plane (lib/pixelCity PLANE): kilometres east and north. The ground is
// a picture of light a texel every MAP.texel km, three amounts of light a texel as the print reads
// them, with a halved copy for every level down that keeps its streets as lines (halvings), so
// the camera far off reads it as crisply as up close; past it, the metro's picture (METRO) takes
// over, and past that the country's (COUNTRY). The buildings are footprints, rings of points,
// each with a height and a tone, which lib/cityLight stands up and lights. No DOM here.

import { inkIndex, type InkName } from '../dither-field/dither.ts'
import { cool } from '../dither-field/shapes.ts'
import { CAMPUS_BUILDINGS, CAMPUS_LAWNS, CAMPUS_PARTS } from './bostonCampuses.ts'
import { COAST_RINGS } from './bostonCoast.ts'
import { METRO_PLACES, METRO_ROADS, METRO_UNIT } from './bostonMetro.ts'
import { REGION_LAKES, REGION_LAND, REGION_PLACES, REGION_ROADS, REGION_UNIT, REGION_URBAN } from './bostonRegion.ts'
import { ISLANDS, PARKS, STREET_UNIT, STREETS, WATER } from './bostonStreets.ts'
import { toPlane } from './pixelCity.ts'

/** The ground's extent, km either side of the plane's middle, and its texel's side, km. */
export const MAP = { half: 10, texel: 0.0125 } as const
const SIZE = Math.round((2 * MAP.half) / MAP.texel)

/** Where the city's lights are, past which only the metro's are: the plane's box, km, west, south, east, north. */
export const CORE = { west: -5.5, south: -4, east: 6, north: 4.5 } as const

/** What a texel of the ground is. */
export const GROUND = {
  land: 0,
  water: 1,
  park: 2,
  street: 3,
  avenue: 4,
  road: 5,
  bridge: 6,
  field: 7,
  stand: 8,
  roof: 9,
  /** A campus building's roof, lit as it is once it stands (lib/cityLight), so it rises out of its own footprint. */
  campus: 10,
  /** A campus's lawn or quad. */
  lawn: 11,
} as const

/** What a building is, beyond its walls and roof: the marks and shapes it carries. */
export const KIND = {
  plain: 0,
  /** A tower: a red light on its roof, blinking. */
  tower: 1,
  /** A white dome on its roof: MIT's. */
  dome: 2,
  /** A gold dome on its roof: the State House's. */
  gold: 3,
  /** A spire. */
  spire: 4,
  /** Glass, all of it catching the light: 200 Clarendon. */
  glass: 5,
  /** A lantern on a tower: a few cells of its own ink, a point over them. Harvard's bell towers. */
  cupola: 6,
  /** Glass lit from inside, floor over floor: the Center for Computing and Data Sciences' boxes. */
  lantern: 7,
} as const

/**
 * A building's numbers, BUILDING_FLOATS of them: the middle of its footprint (e, n), its height
 * (km, as built), its tone (0 to 1), its kind and a hash; its first ring and the ring after its last
 * (CityModel's rings); where what stands on its roof stands (e, n) and how big it is, km (a dome's
 * radius, a spire's height); which campus it is, by CITY_PLACES' order counted from 1, or 0; how
 * high its foot is, km, above the ground (a tower stood on another building's roof), and that
 * building, counted from 1, or 0; and the ink of what crowns it (dither's INK_NAMES), for a cupola.
 */
export const BUILDING_FLOATS = 15

/**
 * The marks the ground holds, MARK_FLOATS each: where (e, n, km), what (MARK), a hash, and how
 * high over the ground (km, as built). lib/cityLight lights them.
 */
export const MARK_FLOATS = 5
export const MARK = { lamp: 0, glint: 1, field: 2 } as const

export type GroundLevel = { size: number; texel: number; data: Uint8Array }

export type CityModel = {
  /** The ground's light, three bytes a texel, row by row from the north-west; each level half the last. */
  levels: GroundLevel[]
  /** The metro's light round it, as the ground's but METRO.half km either side, coarser (metroLevels). */
  metro: GroundLevel[]
  /** The country's light round the metro, as the metro's: a picture and its levels for each of COUNTRY's, finest first (countryLevels). */
  country: GroundLevel[][]
  /** What each texel of the finest level is (GROUND). */
  ground: Uint8Array
  buildings: Float32Array
  count: number
  /** The buildings' outlines: every ring's points, e and n each, km. */
  points: Float32Array
  /** Where each ring's points start (as a point's index), and after the last ring where its points end. */
  rings: Uint32Array
  marks: Float32Array
  markCount: number
  /** The Zakim's deck ends, its towers and how high they stand, km. */
  zakim: { from: [number, number]; to: [number, number]; towers: [number, number][]; height: number }
}

// Places, as latitude then longitude, the way a map reads them; all of it to the plane.
type LL = readonly [lat: number, lon: number]
const P = ([lat, lon]: LL): [number, number] => toPlane([lon, lat])
const path = (points: readonly LL[]) => points.map(P)

/**
 * The Charles below its dam, where the map's river ends and the harbor's tide comes up past the
 * locks to meet it: its middle, and how wide it is there, km.
 */
const CHARLES_MOUTH: readonly (readonly [lat: number, lon: number, wide: number])[] = [
  [42.3693, -71.0638, 0.16],
  [42.3712, -71.059, 0.2],
  [42.3735, -71.0555, 0.26],
]

/** Water the map leaves out: Fort Point Channel, and Jamaica Pond and the reservoir out past its streets. */
const CHANNEL: readonly LL[] = [
  [42.3535, -71.0495],
  [42.349, -71.0525],
  [42.344, -71.056],
  [42.341, -71.058],
]
const PONDS: readonly (readonly [lat: number, lon: number, r: number])[] = [
  [42.3162, -71.1188, 0.33],
  [42.3335, -71.1615, 0.42],
]

/** Franklin Park, far south, past the map's parks. */
const FAR_PARKS: readonly (readonly LL[])[] = [[[42.31, -71.1], [42.312, -71.085], [42.3, -71.08], [42.296, -71.096]]]

/**
 * How far apart the streetlights are down each class of street, km, from the side streets (only
 * where the city is built up, `streetDense` of the way or more, so the lamps thicken toward the
 * middle) to the bridges, whose lamps run in a row down each side of the deck, `bridgeSide` km
 * either side of its middle line.
 */
const LAMPS = { street: 0.22, streetDense: 0.5, avenue: 0.1, road: 0.045, bridge: 0.028, bridgeSide: 0.011 } as const

/**
 * The glints on the water: how many are tried across the core, and how many of those far out from
 * the shore are kept, against all of those near it (within `near` texels), so they gather where
 * the lit banks shine on the water and the open water is mostly dark.
 */
const GLINTS = { tries: 5200, near: 4, open: 0.3 } as const

/** How wide each class of street is drawn on the ground, km, from the side streets up to the bridges. */
const STREET_WIDTH = { street: 0.018, avenue: 0.022, road: 0.03, bridge: 0.034 } as const

/**
 * The box the map's streets cover, the plane's km, west, south, east, north. Past it the ground's
 * streets are worked out instead, a grid turning slowly from place to place as the outskirts' do,
 * coming in over `blend` km so there is no edge.
 */
const STREETS_BOX = { west: -3.7, south: -3.6, east: 4.1, north: 3.7, blend: 0.6 } as const

/** Fenway Park: home plate's corner of the field, and the field, about it, a quarter turn wide, facing out to centre. */
const FENWAY = { at: [42.3462, -71.0975] as LL, reach: 0.12, facing: 52 }

/**
 * What stands on a campus's roof: where (the building whose footprint it is in carries it), what
 * kind, and how big, km (a dome's radius, a spire's height over the roof or the tower it is on, a
 * cupola's height); for a cupola its ink; and for a tower of its own stood on the roof, its side and
 * how tall it is over the roof, km, and which way its sides run (degrees from east).
 */
type Crown = { at: LL; kind: number; size: number; ink?: InkName; tower?: { side: number; tall: number; angle?: number } }

/**
 * The campuses' landmarks, as the eye knows them from the river: the Great Dome over Killian Court
 * and the Green Building's radar dome; Memorial Church's steeple over Harvard Yard, Memorial Hall's
 * tower north of it, and the river houses' bell towers, Lowell's blue cupola, Dunster's red one and
 * Eliot's white; Marsh Chapel's spire over Marsh Plaza; and a red light on the tallest towers:
 * Mather House's, the Center for Computing and Data Sciences', the Student Village's and Boston
 * University's Law Tower. The domes, towers and cupolas are a little bigger than built, so they
 * read from the camera's height.
 */
const CROWNS: readonly Crown[] = [
  // MIT: the Great Dome on Building 10, and the Green Building's white radar dome.
  { at: [42.35966, -71.09199], kind: KIND.dome, size: 0.024 },
  { at: [42.36032, -71.08937], kind: KIND.dome, size: 0.008 },
  // Harvard: Memorial Church's steeple on its tower, Memorial Hall's tower, the river houses' towers.
  { at: [42.37491, -71.11628], kind: KIND.spire, size: 0.026, tower: { side: 0.009, tall: 0.02 } },
  { at: [42.37594, -71.11491], kind: KIND.spire, size: 0.012, tower: { side: 0.012, tall: 0.034, angle: 8 } },
  { at: [42.37053, -71.11835], kind: KIND.cupola, size: 0.008, ink: 'cyan', tower: { side: 0.01, tall: 0.024, angle: 30 } },
  { at: [42.36835, -71.11586], kind: KIND.cupola, size: 0.008, ink: 'red', tower: { side: 0.01, tall: 0.02, angle: 30 } },
  { at: [42.37025, -71.12090], kind: KIND.cupola, size: 0.008, ink: 'white', tower: { side: 0.01, tall: 0.02, angle: 30 } },
  // Boston University: Marsh Chapel's spire.
  { at: [42.35066, -71.10643], kind: KIND.spire, size: 0.02 },
  // The red lights on the tallest towers.
  { at: [42.36797, -71.11518], kind: KIND.tower, size: 0 },
  { at: [42.35005, -71.1031], kind: KIND.tower, size: 0 },
  { at: [42.35325, -71.1178], kind: KIND.tower, size: 0 },
  { at: [42.35106, -71.10717], kind: KIND.tower, size: 0 },
]

/**
 * The buildings drawn in parts (lib/bostonCampuses' CAMPUS_PARTS) whose parts are glass lit from
 * inside over their ground floor (KIND.lantern), by a place in each: the Center for Computing and
 * Data Sciences, whose boxes are the brightest walls on Boston University's skyline at night.
 */
const LANTERNS: readonly LL[] = [[42.35003, -71.10295]]

/** The campuses' buildings, in CITY_PLACES' order: their keys in lib/bostonCampuses. */
const CAMPUS_KEYS = ['northeastern', 'bu', 'mit', 'harvard'] as const

/**
 * The towers that make the skyline Boston's, placed one by one, the only buildings off the
 * campuses that stand up: where, how wide and deep (km), which way the width runs (degrees from
 * east), how tall (km), and what kind.
 */
type Landmark = { at: LL; size: readonly [number, number]; angle: number; tall: number; kind?: number; tone?: number }
const LANDMARKS: readonly Landmark[] = [
  // Back Bay's two towers and their neighbours.
  { at: [42.3471, -71.0825], size: [0.048, 0.048], angle: 16, tall: 0.228, kind: KIND.tower, tone: 0.75 },
  { at: [42.3467, -71.0818], size: [0.2, 0.12], angle: 16, tall: 0.03, tone: 0.5 },
  { at: [42.3493, -71.0753], size: [0.092, 0.03], angle: 62, tall: 0.241, kind: KIND.glass, tone: 0.9 },
  { at: [42.3466, -71.0803], size: [0.038, 0.038], angle: 16, tall: 0.169, kind: KIND.tower, tone: 0.7 },
  { at: [42.3472, -71.0849], size: [0.035, 0.035], angle: 30, tall: 0.226, kind: KIND.tower, tone: 0.8 },
  { at: [42.3476, -71.0772], size: [0.06, 0.04], angle: 16, tall: 0.1, tone: 0.6 },
  // Downtown's tallest.
  { at: [42.3557, -71.0597], size: [0.04, 0.035], angle: 32, tall: 0.193, kind: KIND.tower, tone: 0.85 },
  { at: [42.3557, -71.0563], size: [0.045, 0.04], angle: 32, tall: 0.211, kind: KIND.tower, tone: 0.8 },
  { at: [42.3527, -71.0567], size: [0.05, 0.045], angle: 32, tall: 0.18, kind: KIND.tower, tone: 0.75 },
  { at: [42.3561, -71.052], size: [0.05, 0.045], angle: 32, tall: 0.183, kind: KIND.tower, tone: 0.8 },
  { at: [42.3593, -71.0567], size: [0.04, 0.035], angle: 32, tall: 0.15, kind: KIND.tower, tone: 0.75 },
  { at: [42.3582, -71.0585], size: [0.04, 0.04], angle: 32, tall: 0.18, kind: KIND.tower, tone: 0.85 },
  { at: [42.3593, -71.0534], size: [0.022, 0.022], angle: 32, tall: 0.15, kind: KIND.spire, tone: 0.65 },
  { at: [42.3545, -71.0575], size: [0.045, 0.035], angle: 32, tall: 0.18, kind: KIND.tower, tone: 0.8 },
  { at: [42.3526, -71.0547], size: [0.04, 0.04], angle: 32, tall: 0.187, kind: KIND.tower, tone: 0.7 },
  { at: [42.3567, -71.0558], size: [0.04, 0.035], angle: 32, tall: 0.155, kind: KIND.tower, tone: 0.8 },
  // The State House, its gold dome over the Common.
  { at: [42.3587, -71.0638], size: [0.07, 0.04], angle: 18, tall: 0.03, kind: KIND.gold, tone: 0.55 },
  // Kendall's tallest.
  { at: [42.3628, -71.084], size: [0.04, 0.04], angle: 30, tall: 0.09, kind: KIND.tower, tone: 0.8 },
  { at: [42.364, -71.081], size: [0.045, 0.035], angle: 30, tall: 0.08, tone: 0.75 },
  // The Seaport's towers.
  { at: [42.3505, -71.0445], size: [0.05, 0.04], angle: 30, tall: 0.1, kind: KIND.tower, tone: 0.8 },
]

/**
 * A footprint's rings from the campuses' code (lib/bostonCampuses), read from `at` on: how many,
 * then each one's length and its points, metres, each after the first a step from the last, all
 * of a building's rings one walk; on the plane, km.
 */
function ringsOf(ints: readonly number[], at: number): [number, number][][] {
  const ringCount = ints[at++]!
  const rings: [number, number][][] = []
  let x = 0
  let y = 0
  for (let r = 0; r < ringCount; r++) {
    const length = ints[at++]!
    const ring: [number, number][] = []
    for (let p = 0; p < length; p++) {
      x += ints[at++]!
      y += ints[at++]!
      ring.push([x / 1000, y / 1000])
    }
    rings.push(ring)
  }
  return rings
}

/** A part of a building drawn in parts (lib/bostonCampuses' CAMPUS_PARTS): its rings, its top and its foot (km), its outline's middle, and whether a building has taken it. */
type Part = { rings: [number, number][][]; top: number; foot: number; middle: [number, number]; used: boolean }

/** A campus's parts, lowest foot first, as lib/bostonCampuses has them. */
function partsOf(code: string | undefined): Part[] {
  if (!code) return []
  return code
    .split(' ')
    .map((one) => {
      const ints = decode(one)
      const rings = ringsOf(ints, 2)
      const outer = rings[0]!
      const middle: [number, number] = [outer.reduce((sum, [e]) => sum + e, 0) / outer.length, outer.reduce((sum, [, n]) => sum + n, 0) / outer.length]
      return { rings, top: ints[0]! / 1000, foot: ints[1]! / 1000, middle, used: false }
    })
    .sort((a, b) => a.foot - b.foot)
}

/** Lines and outlines in lib/bostonStreets' and lib/bostonCampuses' code, to whole numbers. */
function decode(code: string): number[] {
  const out: number[] = []
  let value = 0
  let shift = 0
  for (let i = 0; i < code.length; i++) {
    const c = code.charCodeAt(i) - 63
    value |= (c & 31) << shift
    if (c & 32) shift += 5
    else {
      out.push(value & 1 ? ~(value >>> 1) : value >>> 1)
      value = 0
      shift = 0
    }
  }
  return out
}

/** Each line of a string of them in lib/bostonStreets' code (or another's, `unit` metres a step), as points on the plane, km. */
function linesOf(code: string, unit: number = STREET_UNIT): [number, number][][] {
  return code.split(' ').map((one) => {
    const steps = decode(one)
    const points: [number, number][] = []
    let x = 0
    let y = 0
    for (let k = 0; k + 1 < steps.length; k += 2) {
      x += steps[k]!
      y += steps[k + 1]!
      points.push([(x * unit) / 1000, (y * unit) / 1000])
    }
    return points
  })
}

/** A ring in lib/bostonCampuses' code (its length, then its points as steps, m), as points on the plane, km. */
function ringOf(ints: readonly number[]): [number, number][] {
  const ring: [number, number][] = []
  let x = 0
  let y = 0
  for (let p = 0, at = 1; p < ints[0]!; p++) {
    x += ints[at++]!
    y += ints[at++]!
    ring.push([x / 1000, y / 1000])
  }
  return ring
}

// Hashes and noise.

/** A stable random number in [0, 1) for three whole numbers. */
export function hash3(x: number, y: number, s: number) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Smooth value noise, 0 to 1. */
function noise2(x: number, y: number, s: number) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = hash3(x0, y0, s)
  const b = hash3(x0 + 1, y0, s)
  const c = hash3(x0, y0 + 1, s)
  const d = hash3(x0 + 1, y0 + 1, s)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

// The ground, as it is built.

type Grid = { cls: Uint8Array; tone: Uint8Array }

const texelOf = (e: number, n: number) => {
  const i = Math.floor((e + MAP.half) / MAP.texel)
  const j = Math.floor((MAP.half - n) / MAP.texel)
  return i >= 0 && j >= 0 && i < SIZE && j < SIZE ? j * SIZE + i : -1
}
const centreE = (i: number) => -MAP.half + (i + 0.5) * MAP.texel
const centreN = (j: number) => MAP.half - (j + 0.5) * MAP.texel

/** The texels a box on the plane covers, clamped to the ground: first and last column and row. */
function texelBox(west: number, south: number, east: number, north: number) {
  return {
    i0: Math.max(0, Math.floor((west + MAP.half) / MAP.texel)),
    i1: Math.min(SIZE - 1, Math.floor((east + MAP.half) / MAP.texel)),
    j0: Math.max(0, Math.floor((MAP.half - north) / MAP.texel)),
    j1: Math.min(SIZE - 1, Math.floor((MAP.half - south) / MAP.texel)),
  }
}

/** Whether a point is inside a polygon, by the even-odd rule. */
export function inside(points: readonly (readonly [number, number])[], e: number, n: number) {
  let within = false
  for (let a = 0, b = points.length - 1; a < points.length; b = a++) {
    const [ea, na] = points[a]!
    const [eb, nb] = points[b]!
    if (na > n !== nb > n && e < ((eb - ea) * (n - na)) / (nb - na) + ea) within = !within
  }
  return within
}

/** Sets every texel inside a polygon that `may` allows. */
function fillPolygon(grid: Uint8Array, points: readonly (readonly [number, number])[], value: number, may: (was: number) => boolean) {
  let west = Infinity
  let east = -Infinity
  let south = Infinity
  let north = -Infinity
  for (const [e, n] of points) {
    west = Math.min(west, e)
    east = Math.max(east, e)
    south = Math.min(south, n)
    north = Math.max(north, n)
  }
  const { i0, i1, j0, j1 } = texelBox(west, south, east, north)
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * SIZE + i
      if (may(grid[k]!) && inside(points, centreE(i), centreN(j))) grid[k] = value
    }
}

/** The shore's rings (bostonCoast) on the plane, as edges: four numbers each, its two ends. */
let coastEdges: Float64Array | null = null

function shoreEdges(): Float64Array {
  if (!coastEdges) {
    const edges: number[] = []
    for (const ring of COAST_RINGS) {
      const count = ring.length / 2
      for (let a = 0, b = count - 1; a < count; b = a++) {
        const [ea, na] = P([ring[2 * a]!, ring[2 * a + 1]!])
        const [eb, nb] = P([ring[2 * b]!, ring[2 * b + 1]!])
        edges.push(ea, na, eb, nb)
      }
    }
    coastEdges = Float64Array.from(edges)
  }
  return coastEdges
}

/**
 * Sets every texel inside an outline that `may` allows, a row at a time: where the row crosses
 * the outline's sides, and the texels between each pair of crossings. As fillPolygon, without
 * asking every texel of the outline's box whether it is in, so the map's long outlines are quick.
 */
function fillOutline(grid: Uint8Array, points: readonly (readonly [number, number])[], value: number, may: (was: number) => boolean) {
  let south = Infinity
  let north = -Infinity
  for (const [, n] of points) {
    south = Math.min(south, n)
    north = Math.max(north, n)
  }
  const { j0, j1 } = texelBox(0, south, 0, north)
  const crossings: number[] = []
  for (let j = j0; j <= j1; j++) {
    const n = centreN(j)
    crossings.length = 0
    for (let a = 0, b = points.length - 1; a < points.length; b = a++) {
      const [ea, na] = points[a]!
      const [eb, nb] = points[b]!
      if (na > n !== nb > n) crossings.push(((eb - ea) * (n - na)) / (nb - na) + ea)
    }
    crossings.sort((x, y) => x - y)
    for (let c = 0; c + 1 < crossings.length; c += 2) {
      const i0 = Math.max(0, Math.ceil((crossings[c]! + MAP.half) / MAP.texel - 0.5))
      const i1 = Math.min(SIZE - 1, Math.floor((crossings[c + 1]! + MAP.half) / MAP.texel - 0.5))
      for (let i = i0; i <= i1; i++) {
        const k = j * SIZE + i
        if (may(grid[k]!)) grid[k] = value
      }
    }
  }
}


/** Whether a point of the plane is in the sea: west of it, the shore's edges are crossed an even number of times. */
export function seaAt(e: number, n: number): boolean {
  const edges = shoreEdges()
  let land = false
  for (let x = 0; x < edges.length; x += 4) {
    const na = edges[x + 1]!
    const nb = edges[x + 3]!
    if (na > n === nb > n) continue
    const ea = edges[x]!
    if (ea + ((edges[x + 2]! - ea) * (n - na)) / (nb - na) < e) land = !land
  }
  return !land
}

/**
 * The sea over a square picture of the plane, `half` km either side of its middle and a texel
 * every `texel` km, row by row from the north-west: 1 where a texel's middle is in the sea. A row
 * at a time, it finds where the shore's edges cross the row, and a texel is land when an odd
 * number of crossings lie west of it, which is the even-odd rule the rings are kept for.
 */
function seaOf(half: number, texel: number): Uint8Array {
  const edges = shoreEdges()
  const size = Math.round((2 * half) / texel)
  const sea = new Uint8Array(size * size).fill(1)
  const crossings: number[] = []
  for (let j = 0; j < size; j++) {
    const n = half - (j + 0.5) * texel
    crossings.length = 0
    for (let x = 0; x < edges.length; x += 4) {
      const na = edges[x + 1]!
      const nb = edges[x + 3]!
      if (na > n === nb > n) continue
      const ea = edges[x]!
      crossings.push(ea + ((edges[x + 2]! - ea) * (n - na)) / (nb - na))
    }
    crossings.sort((a, b) => a - b)
    // Between the first crossing and the second is land, the second and the third sea, and so on.
    for (let c = 0; c + 1 < crossings.length; c += 2) {
      const i0 = Math.max(0, Math.ceil((crossings[c]! + half) / texel - 0.5))
      const i1 = Math.min(size - 1, Math.ceil((crossings[c + 1]! + half) / texel - 0.5) - 1)
      for (let i = i0; i <= i1; i++) sea[j * size + i] = 0
    }
  }
  return sea
}

/** Sets every texel within `wide` / 2 of a line through `points` (its width at each point if given) that `may` allows. */
function fillLine(grid: Uint8Array, points: readonly (readonly [number, number])[], wide: number | readonly number[], value: number, may: (was: number) => boolean) {
  for (let s = 1; s < points.length; s++) {
    const [ea, na] = points[s - 1]!
    const [eb, nb] = points[s]!
    const wa = (typeof wide === 'number' ? wide : wide[s - 1]!) / 2
    const wb = (typeof wide === 'number' ? wide : wide[s]!) / 2
    const reach = Math.max(wa, wb)
    const { i0, i1, j0, j1 } = texelBox(Math.min(ea, eb) - reach, Math.min(na, nb) - reach, Math.max(ea, eb) + reach, Math.max(na, nb) + reach)
    const de = eb - ea
    const dn = nb - na
    const length = de * de + dn * dn || 1
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const e = centreE(i)
        const n = centreN(j)
        const t = Math.max(0, Math.min(1, ((e - ea) * de + (n - na) * dn) / length))
        const d = Math.hypot(e - ea - de * t, n - na - dn * t)
        const k = j * SIZE + i
        if (d <= wa + (wb - wa) * t && may(grid[k]!)) grid[k] = value
      }
  }
}

/** Sets every texel within `r` of a point that `may` allows. */
function fillDisc(grid: Uint8Array, e: number, n: number, r: number, value: number, may: (was: number) => boolean) {
  const { i0, i1, j0, j1 } = texelBox(e - r, n - r, e + r, n + r)
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * SIZE + i
      if (Math.hypot(centreE(i) - e, centreN(j) - n) <= r && may(grid[k]!)) grid[k] = value
    }
}

const always = () => true
const onLand = (was: number) => was !== GROUND.water

/** A box's footprint on the plane: its four corners, anticlockwise. */
function corners(e: number, n: number, angle: number, hw: number, hd: number): [number, number][] {
  const ax = Math.cos((angle * Math.PI) / 180)
  const ay = Math.sin((angle * Math.PI) / 180)
  // Across the width, the depth runs a quarter turn anticlockwise.
  const bx = -ay
  const by = ax
  return [
    [e - ax * hw - bx * hd, n - ay * hw - by * hd],
    [e + ax * hw - bx * hd, n + ay * hw - by * hd],
    [e + ax * hw + bx * hd, n + ay * hw + by * hd],
    [e - ax * hw + bx * hd, n - ay * hw + by * hd],
  ]
}

/** The buildings as they are made, grown as needed: their numbers (BUILDING_FLOATS), their rings and their points. */
class Builder {
  data = new Float32Array(BUILDING_FLOATS * 1024)
  points = new Float32Array(2 * 16384)
  rings: number[] = []
  count = 0
  pointCount = 0
  /**
   * A building of outline `rings` (outer ones anticlockwise, courtyards clockwise), `tall` km high,
   * of `campus` (0 for none); standing `base` km up, on the roof of building `host` (counted from 1),
   * if it is a tower on another's roof.
   */
  add(rings: readonly (readonly (readonly [number, number])[])[], tall: number, tone: number, kind: number, seed: number, campus: number, base = 0, host = 0) {
    if ((this.count + 1) * BUILDING_FLOATS > this.data.length) {
      const grown = new Float32Array(this.data.length * 2)
      grown.set(this.data)
      this.data = grown
    }
    const o = this.count++ * BUILDING_FLOATS
    // Its middle: the mean of its outer ring's corners, weighted by the walls either side, so a
    // side drawn with many points doesn't pull it over.
    let e = 0
    let n = 0
    let weight = 0
    const outer = rings[0]!
    for (let k = 0; k < outer.length; k++) {
      const [pe, pn] = outer[k]!
      const [qe, qn] = outer[(k + 1) % outer.length]!
      const w = Math.hypot(qe - pe, qn - pn)
      e += ((pe + qe) / 2) * w
      n += ((pn + qn) / 2) * w
      weight += w
    }
    e /= weight || 1
    n /= weight || 1
    this.data[o] = e
    this.data[o + 1] = n
    this.data[o + 2] = tall
    this.data[o + 3] = tone
    this.data[o + 4] = kind
    this.data[o + 5] = seed
    this.data[o + 6] = this.rings.length
    for (const ring of rings) {
      this.rings.push(this.pointCount)
      for (const [pe, pn] of ring) {
        if ((this.pointCount + 1) * 2 > this.points.length) {
          const grown = new Float32Array(this.points.length * 2)
          grown.set(this.points)
          this.points = grown
        }
        this.points[this.pointCount * 2] = pe
        this.points[this.pointCount * 2 + 1] = pn
        this.pointCount++
      }
    }
    this.data[o + 7] = this.rings.length
    this.data[o + 8] = e
    this.data[o + 9] = n
    this.data[o + 10] = 0
    this.data[o + 11] = campus
    this.data[o + 12] = base
    this.data[o + 13] = host
    this.data[o + 14] = 0
  }
}

/** Stamps a footprint into the grid as `roof` (GROUND), its tone with it: inside its outer rings and out of its courtyards. */
function stamp(grid: Grid, rings: readonly (readonly (readonly [number, number])[])[], tone: number, roof: number) {
  let west = Infinity
  let east = -Infinity
  let south = Infinity
  let north = -Infinity
  for (const [e, n] of rings[0]!) {
    west = Math.min(west, e)
    east = Math.max(east, e)
    south = Math.min(south, n)
    north = Math.max(north, n)
  }
  const { i0, i1, j0, j1 } = texelBox(west, south, east, north)
  const t = Math.round(tone * 255)
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const e = centreE(i)
      const n = centreN(j)
      let within = false
      for (const ring of rings) if (inside(ring, e, n)) within = !within
      if (!within) continue
      const k = j * SIZE + i
      if (grid.cls[k] === GROUND.water) continue
      grid.cls[k] = roof
      grid.tone[k] = t
    }
}

/**
 * What lies round each texel, worked out once from the ground's classes, so its light can follow
 * the city's shape and not only what the texel itself is: how far it is from the nearest street
 * and from the nearest water (or, for water, from the nearest land), in texels, and how built up
 * its neighbourhood is, 0 to 1, by how much of the ground round it is street.
 */
type Surroundings = { toStreet: Uint8Array; toShore: Uint8Array; dense: Uint8Array }

/**
 * How the neighbourhood's density is read: the side of the square round a texel the share of
 * street is counted over, in texels (about 250 m), and the shares that count as open (0) and as
 * built up as Boston gets (1): an industrial edge has a street every few hundred metres, Back Bay
 * and the North End one every eighty.
 */
const DENSITY = { reach: 10, open: 0.1, full: 0.36 } as const

const isStreet = (cls: number) => cls === GROUND.street || cls === GROUND.avenue || cls === GROUND.road || cls === GROUND.bridge

/**
 * How many texels each texel of a square picture `size` texels a side is from the nearest one
 * `source` picks, to 255: a chamfer distance in two passes, from the north-west and back from the
 * south-east, a step across costing 2 and one corner to corner 3, halved at the end.
 */
function distanceFrom(cls: Uint8Array, size: number, source: (cls: number) => boolean): Uint8Array {
  const far = 510
  const d = new Uint16Array(size * size)
  for (let k = 0; k < d.length; k++) d[k] = source(cls[k]!) ? 0 : far
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = j * size + i
      let best = d[k]!
      if (best === 0) continue
      if (i > 0) best = Math.min(best, d[k - 1]! + 2)
      if (j > 0) {
        best = Math.min(best, d[k - size]! + 2)
        if (i > 0) best = Math.min(best, d[k - size - 1]! + 3)
        if (i < size - 1) best = Math.min(best, d[k - size + 1]! + 3)
      }
      d[k] = best
    }
  for (let j = size - 1; j >= 0; j--)
    for (let i = size - 1; i >= 0; i--) {
      const k = j * size + i
      let best = d[k]!
      if (best === 0) continue
      if (i < size - 1) best = Math.min(best, d[k + 1]! + 2)
      if (j < size - 1) {
        best = Math.min(best, d[k + size]! + 2)
        if (i < size - 1) best = Math.min(best, d[k + size + 1]! + 3)
        if (i > 0) best = Math.min(best, d[k + size - 1]! + 3)
      }
      d[k] = best
    }
  const out = new Uint8Array(size * size)
  for (let k = 0; k < out.length; k++) out[k] = Math.min(255, d[k]! >> 1)
  return out
}

/** How built up the ground round each texel is (DENSITY), 0 to 255, from the share of street in the square round it. */
function densityOf(cls: Uint8Array): Uint8Array {
  const streets = new Uint8Array(SIZE * SIZE)
  for (let k = 0; k < streets.length; k++) streets[k] = isStreet(cls[k]!) ? 1 : 0
  const share = shareOf(streets, SIZE, DENSITY.reach)
  const out = new Uint8Array(SIZE * SIZE)
  for (let k = 0; k < out.length; k++) {
    const t = Math.max(0, Math.min(1, (share[k]! - DENSITY.open) / (DENSITY.full - DENSITY.open)))
    out[k] = Math.round(t * t * (3 - 2 * t) * 255)
  }
  return out
}

/** What lies round every texel of the ground (Surroundings). */
function surroundingsOf(cls: Uint8Array): Surroundings {
  const toWater = distanceFrom(cls, SIZE, (c) => c === GROUND.water)
  const toLand = distanceFrom(cls, SIZE, (c) => c !== GROUND.water)
  // A texel's shore is the water's for land and the land's for water: one number either way.
  const toShore = new Uint8Array(SIZE * SIZE)
  for (let k = 0; k < toShore.length; k++) toShore[k] = cls[k] === GROUND.water ? toLand[k]! : toWater[k]!
  return { toStreet: distanceFrom(cls, SIZE, isStreet), toShore, dense: densityOf(cls) }
}

/**
 * How much of the city's own ground there is out here: all of it in the middle, thinning out past
 * the core, where the metro's (METRO) takes over from it as much as it thins (lib/cityLight), so
 * the two never both count and the city's square edge never shows.
 */
export const reachOf = (e: number, n: number) => {
  const t = Math.max(0, Math.min(1, (9.4 - Math.hypot(e - 0.5, n)) / 5))
  return t * t * (3 - 2 * t)
}

/**
 * How light the ground is, as the print's three amounts (red, green, blue), so each kind of ground
 * is its own mix of the print's inks. Blue climbs night, dusk and royal; green over it turns the
 * royal reef, shoal and cyan; red over both turns them white. So:
 *
 * - The blocks between the streets are dark, darker toward their middles, the houses along their
 *   street fronts a step up (`front`, a texel off the street and two), and the more built up the
 *   neighbourhood the more light (`dark`, `front` and `lit`, open to built up), with a scatter of
 *   lit windows (`lit`, the share of texels that hold one): mostly royal, some cyan, a few warm.
 *   So Back Bay, the South End and downtown read as close-knit and lit, and the edges as open.
 * - The streets are a clear order: the side streets dusk with a little royal, brighter where the
 *   city is built up (`street`, open to built up); the avenues royal and a touch of reef; the
 *   highways and the river's drives royal shot with cyan; the bridges the brightest of all, cyan
 *   and white over the dark water.
 * - The parks are dark and green, not blue: a dark lawn under clumps of trees whose cells catch a
 *   little reef (`trees`, where the clumps' noise is over it), their edges a faint line where a
 *   street runs by (`edge`), so the Common, the Public Garden and the Fens read as their own
 *   texture and not as blocks.
 * - The water is darkest, with long ripples on it, and lighter where it meets the land, the
 *   city's light on it under its banks (`reflection`, a texel out from the shore and on); the land
 *   at the water's edge is a bright line of reef with a fainter one of blue inside it (`bank`, a
 *   texel in and two), the embankments, the Esplanade's paths and the wharves, so the river and the
 *   harbor have their banks.
 * - The campuses' roofs are blue and green as the print's own inks (lib/cityLight lights them the
 *   same once they stand).
 */
const CITY_GROUND = {
  blocks: { dark: [0.05, 0.1], front: [[0.04, 0.08], [0.02, 0.04]], lit: [0.008, 0.05] },
  street: [0.44, 0.6],
  avenue: { green: 0.03, blue: 0.68 },
  road: { green: 0.12, blue: 0.76 },
  bridge: { red: 0.14, green: 0.55, blue: 1 },
  park: { lawn: [0.03, 0.07], trees: { over: 0.56, green: 0.12, blue: 0.16 }, edge: { green: 0, blue: 0.3 } },
  water: { dark: 0.03, ripple: 0.08, reflection: [0.2, 0.11, 0.05] },
  bank: [
    { green: 0.3, blue: 0.62 },
    { green: 0, blue: 0.34 },
  ],
  campus: [0, 1],
  lawn: [0.5, 0.5],
} as const

/** The light of a texel by what it is and what lies round it, into `out` (three amounts, 0 to 1). */
function groundLight(cls: number, tone: number, e: number, n: number, k: number, round: Surroundings, out: Float64Array) {
  groundLightNear(cls, tone, e, n, k, round, out)
  const fall = reachOf(e, n)
  out[0] = out[0]! * fall
  out[1] = out[1]! * fall
  out[2] = out[2]! * fall
}

/** Three amounts of light into `out`. */
function lay(out: Float64Array, red: number, green: number, blue: number) {
  out[0] = red
  out[1] = green
  out[2] = blue
}

function groundLightNear(cls: number, tone: number, e: number, n: number, k: number, round: Surroundings, out: Float64Array) {
  const grain = hash3(k, 7, 3)
  const dense = round.dense[k]! / 255
  const shore = round.toShore[k]!
  const toStreet = round.toStreet[k]!
  switch (cls) {
    case GROUND.water: {
      // Dark, with long faint ripples across it, and the city's light on it under the banks.
      const { dark, ripple, reflection } = CITY_GROUND.water
      const wave = noise2(e * 9, n * 40, 5)
      const under = shore >= 1 && shore <= reflection.length ? reflection[shore - 1]! : 0
      lay(out, 0, under * 0.25, dark + ripple * wave * wave + under * (0.6 + 0.4 * wave))
      return
    }
    case GROUND.park: {
      const { lawn, trees, edge } = CITY_GROUND.park
      if (shore === 1 || shore === 2) {
        // The Esplanade's, the Fens' and the harbor walk's paths along the water.
        const bank = CITY_GROUND.bank[shore - 1]!
        lay(out, 0, bank.green, bank.blue)
        return
      }
      if (toStreet === 1) {
        lay(out, 0, edge.green, edge.blue)
        return
      }
      // Clumps of trees over a dark lawn, a few of their cells catching the light.
      const clump = noise2(e * 26, n * 26, 9)
      if (clump > trees.over) lay(out, 0, trees.green * (0.5 + grain), trees.blue)
      else lay(out, 0, lawn[0] * grain, lawn[1])
      return
    }
    case GROUND.field:
      // The ballpark's field under its lights.
      lay(out, 0, 0.62, 0.52)
      return
    case GROUND.stand: {
      const c = cool(0.34)
      lay(out, c[0]!, c[1]!, c[2]!)
      return
    }
    case GROUND.street: {
      const [open, built] = CITY_GROUND.street
      lay(out, 0, 0, open + (built - open) * dense + 0.03 * (noise2(e * 20, n * 20, 13) - 0.5))
      return
    }
    case GROUND.avenue:
      lay(out, 0, CITY_GROUND.avenue.green, CITY_GROUND.avenue.blue)
      return
    case GROUND.road:
      lay(out, 0, CITY_GROUND.road.green, CITY_GROUND.road.blue)
      return
    case GROUND.bridge:
      lay(out, CITY_GROUND.bridge.red, CITY_GROUND.bridge.green, CITY_GROUND.bridge.blue)
      return
    case GROUND.campus:
      lay(out, 0, CITY_GROUND.campus[0], CITY_GROUND.campus[1])
      return
    case GROUND.lawn:
      out[0] = 0
      out[1] = CITY_GROUND.lawn[0]
      out[2] = CITY_GROUND.lawn[1]
      return
    case GROUND.roof: {
      // A roof from above, and what light its windows give the street round it.
      const c = cool(0.24 + 0.2 * (tone / 255))
      lay(out, c[0]!, c[1]!, c[2]!)
      return
    }
    default: {
      if (shore === 1 || shore === 2) {
        // The embankments and the wharves along the water.
        const bank = CITY_GROUND.bank[shore - 1]!
        lay(out, 0, bank.green, bank.blue)
        return
      }
      // The blocks between the streets: dark roofs, lighter along the street fronts, a scatter of
      // lit windows among them, all of it more where the city is built up.
      const { dark, front, lit } = CITY_GROUND.blocks
      if (grain < lit[0] + (lit[1] - lit[0]) * dense) {
        const which = hash3(k, 11, 3)
        if (which < 0.08) lay(out, 0.5, 0.5, 0.1)
        else if (which < 0.3) lay(out, 0, 0.6, 0.9)
        else lay(out, 0, 0, 0.9)
        return
      }
      const step = toStreet >= 1 && toStreet <= front.length ? front[toStreet - 1]! : null
      const lift = step ? step[0] + (step[1] - step[0]) * dense : 0
      const base = dark[0] + (dark[1] - dark[0]) * dense
      lay(out, 0, 0, base + lift + 0.05 * (noise2(e * 6, n * 6, 11) - 0.5))
    }
  }
}

/** The ground's light, and its levels: each half the last, a texel the mean of the four under it. */
function levelsOf(grid: Grid, round: Surroundings): GroundLevel[] {
  const finest = new Uint8Array(SIZE * SIZE * 3)
  const lines = new Uint8Array(SIZE * SIZE * 3)
  const light = new Float64Array(3)
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const k = j * SIZE + i
      const cls = grid.cls[k]!
      groundLight(cls, grid.tone[k]!, centreE(i), centreN(j), k, round, light)
      // The streets and the banks are the lines a coarser level keeps (halvings).
      const line = isStreet(cls) || (cls !== GROUND.water && round.toShore[k] === 1)
      for (let c = 0; c < 3; c++) {
        finest[k * 3 + c] = Math.round(Math.min(1, light[c]!) * 255)
        if (line) lines[k * 3 + c] = finest[k * 3 + c]!
      }
    }
  return halvings({ size: SIZE, texel: MAP.texel, data: finest }, lines)
}

/**
 * How much more of a thin line's light a coarser level keeps than its share of the texel: 0 is
 * the plain mean, where a street a texel wide is a quarter as bright a level up and gone a few
 * levels on, so far off the city's streets melt into an even blur; 1 would keep every line as
 * bright as it is up close. Between, the lines stay lines as the camera draws back, thinner and a
 * little dimmer each level, and the blocks between them still darken toward their own mean. It
 * keeps less each level on (`fade`, a level's share of the last's), since a texel many levels up
 * holds many lines, which only light it evenly, and the land would glow as one.
 */
const KEEP_LINES = { first: 0.45, fade: 0.75 } as const

/**
 * The same for the metro's and the country's pictures, whose lines are few (highways, main roads,
 * shores and towns' lights) and far apart: they keep most of a line's light at every level, so a
 * road or a town is as bright read from a coarse level of one picture as from the next picture's
 * own texels, and the web of light only gains lines as the camera comes down, never dims and
 * comes back.
 */
const KEEP_FAR_LINES = { first: 0.8, fade: 0.92 } as const

/**
 * A picture of ground light and its halvings, each texel the mean of the four under it; and where
 * `lines` (the same picture's lines alone, dark elsewhere) is given, each texel lifted toward the
 * brightest line under it (`keeping`, KEEP_LINES unless given), so a level's lines are as crisp as
 * its texels allow.
 */
function halvings(finest: GroundLevel, lines?: Uint8Array, keeping: { first: number; fade: number } = KEEP_LINES): GroundLevel[] {
  const levels: GroundLevel[] = [finest]
  // The plain means of the picture and of its lines, and the brightest line under each texel, level by level.
  let mean: Uint8Array = finest.data
  let lineMean = lines
  let lineMost = lines
  let from = finest.size
  let keep: number = keeping.first
  while (from > 4) {
    const size = from >> 1
    const nextMean = new Uint8Array(size * size * 3)
    const nextLineMean = lines ? new Uint8Array(size * size * 3) : undefined
    const nextLineMost = lines ? new Uint8Array(size * size * 3) : undefined
    const data = lines ? new Uint8Array(size * size * 3) : nextMean
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++)
        for (let c = 0; c < 3; c++) {
          const a = (2 * j * from + 2 * i) * 3 + c
          const b = ((2 * j + 1) * from + 2 * i) * 3 + c
          const o = (j * size + i) * 3 + c
          nextMean[o] = (mean[a]! + mean[a + 3]! + mean[b]! + mean[b + 3]! + 2) >> 2
          if (!lineMean || !lineMost || !nextLineMean || !nextLineMost) continue
          nextLineMean[o] = (lineMean[a]! + lineMean[a + 3]! + lineMean[b]! + lineMean[b + 3]! + 2) >> 2
          nextLineMost[o] = Math.max(lineMost[a]!, lineMost[a + 3]!, lineMost[b]!, lineMost[b + 3]!)
          data[o] = Math.min(255, nextMean[o]! + Math.round(keep * (nextLineMost[o]! - nextLineMean[o]!)))
        }
    levels.push({ size, texel: levels.at(-1)!.texel * 2, data })
    mean = nextMean
    lineMean = nextLineMean
    lineMost = nextLineMost
    from = size
    keep *= keeping.fade
  }
  return levels
}

/** The marks as they are made. */
class Marks {
  data = new Float32Array(MARK_FLOATS * 4096)
  count = 0
  add(e: number, n: number, kind: number, hash: number, high = 0) {
    if ((this.count + 1) * MARK_FLOATS > this.data.length) {
      const grown = new Float32Array(this.data.length * 2)
      grown.set(this.data)
      this.data = grown
    }
    const o = this.count++ * MARK_FLOATS
    this.data[o] = e
    this.data[o + 1] = n
    this.data[o + 2] = kind
    this.data[o + 3] = hash
    this.data[o + 4] = high
  }
}

// The metro round the city, as it is seen from far off at night, from the map (lib/bostonMetro):
// every city, town and neighbourhood round Boston a cluster of lights thickening toward its
// middle, the more who live there the wider and brighter; the highways, Route 128's ring and the
// roads out of the city as lines of light, the highways brightest and dotted with gold lamps, the
// main roads fainter and the lesser ones fading out into the country between the towns; the shore
// a lit line round the harbor, its islands and the bay, Nahant and Hull and Cape Ann's south
// shore drawn as the map has them; and the sea dark, a little lighter under the lit shore, with a
// few glints on it. The camera reads it while the city is small on the screen, so Boston comes up
// out of the night as a coast and a web of light that grows richer as it comes, and the city's
// own ground takes over from it in the middle.

/**
 * The metro round the city: its picture's half side and texel, km, and the night's light on its
 * sea and land (cool ramp), as the globe's night face has it, so the two meet without an edge.
 */
export const METRO = { half: 40, texel: 0.1, night: [0.08, 0.11] as const } as const

/**
 * How the metro is lit, as the print's three amounts (CITY_GROUND has why):
 *
 * - A place's lights spread round its middle (`reach`, km, for a neighbourhood, a village, a
 *   suburb, a town and a city, and `people` km more for the square root of every hundred thousand
 *   who live there) as bright as it is built up (`bright`, the same five, and `crowd` more for the
 *   square root of every hundred thousand, to `crowded` at most), so Boston is the brightest and
 *   widest and the towns round it a halo of smaller lights; where the roads are thick the ground is
 *   built up too (`roads`, how much the share of road round a texel adds, over `roadReach`
 *   texels). The ground glows with it (`glow`, the more the more built up it is, so the middles
 *   stand out), and its texels hold lights (`sparks`, likewise, the
 *   share of them at the most built up), mostly royal, some cyan (`cyan`) and a few warm (`warm`).
 * - The roads are a clear order (`highway`, `primary`, `secondary`): the highways royal and cyan
 *   with a gold lamp every so often (`lamps`, the share of their texels), the others dimmer, and
 *   the lesser ones only as bright as the places they run through.
 * - The shore is a line of reef a texel in from the water and a fainter one inside it (`shore`),
 *   brighter where it is built up; the sea is a step lighter a texel and two out from it
 *   (`reflection`) and holds a few faint glints (`glints`, the share of its texels).
 */
const METRO_LIGHT = {
  reach: [0.5, 0.8, 1, 1.6, 2.2],
  people: 1.1,
  bright: [0.14, 0.14, 0.22, 0.3, 0.42],
  crowd: 0.3,
  crowded: 0.5,
  roads: 1.6,
  roadReach: 12,
  glow: 0.24,
  sparks: 0.3,
  cyan: 0.22,
  warm: 0.1,
  highway: { green: 0.3, blue: 0.92 },
  primary: { green: 0.05, blue: 0.62 },
  secondary: { green: 0, blue: 0.46 },
  lamps: 0.16,
  shore: [
    { green: 0.45, blue: 0.8 },
    { green: 0.1, blue: 0.34 },
  ],
  reflection: [0.12, 0.05],
  glints: 0.006,
} as const

/** The share of a square picture's texels within `reach` of each that `mask` marks, 0 to 1, by running sums along the rows and then down the columns. */
function shareOf(mask: Uint8Array, size: number, reach: number): Float32Array {
  const rows = new Uint16Array(size * size)
  for (let j = 0; j < size; j++) {
    let sum = 0
    for (let i = -reach; i < size; i++) {
      const enter = i + reach
      if (enter < size) sum += mask[j * size + enter]!
      const leave = i - reach - 1
      if (leave >= 0) sum -= mask[j * size + leave]!
      if (i >= 0) rows[j * size + i] = sum
    }
  }
  const out = new Float32Array(size * size)
  const area = (2 * reach + 1) * (2 * reach + 1)
  for (let i = 0; i < size; i++) {
    let sum = 0
    for (let j = -reach; j < size; j++) {
      const enter = j + reach
      if (enter < size) sum += rows[enter * size + i]!
      const leave = j - reach - 1
      if (leave >= 0) sum -= rows[leave * size + i]!
      if (j >= 0) out[j * size + i] = sum / area
    }
  }
  return out
}

/** The metro's roads by class, as a picture `size` texels a side: 0 none, 1 secondary, 2 primary, 3 a highway, the highest kept where they cross. */
function metroRoads(size: number): Uint8Array {
  const roads = new Uint8Array(size * size)
  const classes = [METRO_ROADS.secondary, METRO_ROADS.primary, METRO_ROADS.highway]
  classes.forEach((code, c) => {
    for (const line of linesOf(code, METRO_UNIT))
      for (let s = 1; s < line.length; s++) {
        const [ea, na] = line[s - 1]!
        const [eb, nb] = line[s]!
        const steps = Math.ceil(Math.hypot(eb - ea, nb - na) / (METRO.texel * 0.5))
        for (let k = 0; k <= steps; k++) {
          const i = Math.floor((ea + ((eb - ea) * k) / steps + METRO.half) / METRO.texel)
          const j = Math.floor((METRO.half - (na + ((nb - na) * k) / steps)) / METRO.texel)
          if (i >= 0 && j >= 0 && i < size && j < size) roads[j * size + i] = Math.max(roads[j * size + i]!, c + 1)
        }
      }
  })
  return roads
}

/** How built up the metro is at each texel, 0 to 1: its places' lights spread round their middles, and its roads. */
function metroDensity(size: number, roads: Uint8Array): Float32Array {
  const { reach, people, bright, crowd, crowded } = METRO_LIGHT
  const places = decode(METRO_PLACES)
  const dense = new Float32Array(size * size)
  for (let p = 0; p + 3 < places.length; p += 4) {
    const e = places[p]! / 10
    const n = places[p + 1]! / 10
    const kind = places[p + 2]!
    const many = Math.sqrt(places[p + 3]! / 100)
    const r = reach[kind]! + people * many
    const top = bright[kind]! + Math.min(crowded, crowd * many)
    const span = Math.ceil((2.2 * r) / METRO.texel)
    const ci = Math.floor((e + METRO.half) / METRO.texel)
    const cj = Math.floor((METRO.half - n) / METRO.texel)
    for (let j = Math.max(0, cj - span); j <= Math.min(size - 1, cj + span); j++)
      for (let i = Math.max(0, ci - span); i <= Math.min(size - 1, ci + span); i++) {
        const de = -METRO.half + (i + 0.5) * METRO.texel - e
        const dn = METRO.half - (j + 0.5) * METRO.texel - n
        const lit = top * Math.exp(-(de * de + dn * dn) / (r * r))
        const k = j * size + i
        // Two places' lights where they meet add up as lights do, short of all of it.
        dense[k] = dense[k]! + lit - dense[k]! * lit
      }
  }
  const mask = new Uint8Array(size * size)
  for (let k = 0; k < mask.length; k++) mask[k] = roads[k]! > 0 ? 1 : 0
  const share = shareOf(mask, size, METRO_LIGHT.roadReach)
  for (let k = 0; k < dense.length; k++) dense[k] = Math.min(1, dense[k]! + METRO_LIGHT.roads * share[k]! * (0.4 + dense[k]!))
  return dense
}

/**
 * How far the metro's coast is generalized, in texels, as a map at its scale draws one: creeks and
 * marsh channels narrower than twice `channels` fill in as land, and specks of land narrower than
 * twice `specks` go under. Otherwise the shore's lit line, a texel wide, follows every channel of
 * the South Shore's marshes in steps, and reads as a ragged scribble rather than a coast.
 */
const COAST_GENERALIZED = { channels: 2, specks: 1 } as const

/** The sea with its narrow channels filled and its specks of land drowned (COAST_GENERALIZED). */
function generalizedSea(sea: Uint8Array, size: number): Uint8Array {
  const isSea = (s: number) => s === 1
  const isLand = (s: number) => s === 0
  const within = (mask: Uint8Array, near: (s: number) => boolean, reach: number) => {
    const distance = distanceFrom(mask, size, near)
    const out = new Uint8Array(size * size)
    for (let k = 0; k < out.length; k++) out[k] = distance[k]! <= reach ? 1 : 0
    return out
  }
  const invert = (mask: Uint8Array) => mask.map((value) => 1 - value)
  // Shrink the sea and grow it back, so water too narrow to survive the shrinking is land.
  const shrunk = invert(within(sea, isLand, COAST_GENERALIZED.channels))
  const opened = within(shrunk, isSea, COAST_GENERALIZED.channels)
  // Grow the sea and shrink it back, so land too narrow to survive the growing is sea.
  const grown = within(opened, isSea, COAST_GENERALIZED.specks)
  return invert(within(grown, isLand, COAST_GENERALIZED.specks))
}

function metroLevels(): GroundLevel[] {
  const size = Math.round((2 * METRO.half) / METRO.texel)
  const data = new Uint8Array(size * size * 3)
  const lines = new Uint8Array(size * size * 3)
  // The sea, the same shore as the city's own ground has where the two meet, drawn as a map at
  // this scale draws a coast (generalizedSea).
  const sea = generalizedSea(seaOf(METRO.half, METRO.texel), size)
  const toSea = distanceFrom(sea, size, (s) => s === 1)
  const toLand = distanceFrom(sea, size, (s) => s === 0)
  const roads = metroRoads(size)
  const dense = metroDensity(size, roads)
  const sky = cool(METRO.night[0])
  const ground = cool(METRO.night[1])
  const { shore, reflection, glints, sparks, cyan, warm, glow, lamps } = METRO_LIGHT
  const light = new Float64Array(3)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = j * size + i
      const grain = hash3(i, j, 35)
      let line = false
      if (sea[k]) {
        // The sea, in the night's own faint light, as the globe's night face has it, lighter under the shore.
        const under = toLand[k]! <= reflection.length ? reflection[toLand[k]! - 1]! : 0
        if (grain < glints) lay(light, 0, 0.3, 0.55)
        else lay(light, sky[0]!, sky[1]! + under * 0.2, sky[2]! + under)
      } else {
        const d = dense[k]!
        const road = roads[k]!
        const bank = toSea[k]! <= shore.length ? shore[toSea[k]! - 1]! : null
        line = road > 0 || toSea[k] === 1
        if (road === 3) {
          if (hash3(i, j, 36) < lamps) lay(light, 0.48, 0.48, 0.2)
          else lay(light, 0, METRO_LIGHT.highway.green, METRO_LIGHT.highway.blue)
        } else if (road > 0) {
          const kind = road === 2 ? METRO_LIGHT.primary : METRO_LIGHT.secondary
          const fade = road === 2 ? 0.55 + 0.45 * Math.min(1, d * 2) : Math.min(1, d * 2)
          lay(light, 0, kind.green * fade, ground[2]! + (kind.blue - ground[2]!) * fade)
        } else if (bank) {
          const lift = 0.6 + 0.4 * Math.min(1, d * 2)
          lay(light, 0, bank.green * lift, bank.blue * lift)
        } else if (grain < d * d * sparks) {
          // A light among the place's lights.
          const which = hash3(i, j, 37)
          if (which < warm) lay(light, 0.4, 0.4, 0.15)
          else if (which < warm + cyan) lay(light, 0, 0.35, 0.66)
          else lay(light, 0, 0, 0.66)
        } else lay(light, ground[0]!, ground[1]!, ground[2]! + glow * d * d + 0.04 * (noise2(i / 9, j / 9, 31) - 0.5) * d)
      }
      for (let c = 0; c < 3; c++) {
        data[k * 3 + c] = Math.round(Math.min(1, light[c]!) * 255)
        if (line) lines[k * 3 + c] = data[k * 3 + c]!
      }
    }
  return halvings({ size, texel: METRO.texel, data }, lines, KEEP_FAR_LINES)
}

// The country round the metro, as it is seen from higher up at night (lib/bostonRegion): the coast
// of New England and the continent, the big lakes, every city and town a cluster of lights as big
// and bright as it has people, the built-up areas between them lit, the highways as lines of light
// and the main roads fainter, and the sea dark under a lit shore. It is the same picture as the
// metro's (metroLevels), drawn three times, each four times as coarse and four times as wide as the
// last, so that coming down from the globe the camera always has a picture about as fine as the
// screen, and the coast, the lights and the roads sharpen into the metro's as it comes
// (lib/cityLight).

/**
 * The country's pictures, finest first: `half`, km either side of the plane's middle, and `texel`,
 * km. The region reaches Portland, Hartford and the end of the Cape; the nation New York, Montreal,
 * Washington and Nova Scotia; the continent the Gulf and Greenland.
 */
export const COUNTRY = [
  { half: 200, texel: 0.4 },
  { half: 800, texel: 1.6 },
  { half: 3200, texel: 6.4 },
] as const

/**
 * How the country is lit, as the metro is (METRO_LIGHT, whose roads, lights and shore it shares),
 * from what the map has of it:
 *
 * - A town's lights spread round its middle, `reach[0]` km and `reach[1]` km more for the square
 *   root of every hundred thousand who live there, as bright as `bright[0]` and `bright[1]` more
 *   for each such root, to `bright[2]` at most; where the reach is under a texel the light is
 *   spread over a texel, as much of it in all, so a small town is a faint glow and not lost.
 * - The map's built-up areas are lit `urban` at the least, their edges softened over `urbanReach` km.
 * - The roads light the ground round them (`roads`, over `roadReach` km), as the metro's do.
 * - Built-up ground glows (`townGlow`): its blue climbs toward `blue` as `gain` times its density
 *   to the `power`, and its busiest middles (`core`, from the first density to the second) take on
 *   `green`; over it its own lights (`lights`), as many as `share` of the texels times its density
 *   to the `power`, white where its density is over `white`, else cyan, royal and now and then
 *   warm. The coarser the picture, the more a texel holds of a town, so the more it glows and the
 *   more lights it holds: each of these goes by its density times `townGlow.near` at the metro's
 *   texel, rising to the whole of it at the continent's. So a city seen from high up is a patch of
 *   light with a bright heart, which opens up into its own lights and streets as the camera comes
 *   down.
 * - The highways are royal threads, a little dimmer the coarser the picture (`highwayDim` dimmer
 *   at the continent's), so from high up the cities lead and the roads tie them together.
 * - The main roads are kept within `mainFade` km and the highways within `highwayFade` km (the map
 *   has them no further), each fading out over the stretch between the two, so the web thins out
 *   into the country rather than stopping at a line.
 * - A shore is lit `shoreLift` of the way where nobody lives, and the rest as it is built up, so
 *   the coasts round the cities are bright lines and the empty north's are faint.
 * - The open sea holds fewer glints than the metro's (`glints`, the share of its texels), as each
 *   is a bigger texel.
 * - The land is a little lighter than the sea, as it is seen to be from high up: its night light
 *   (cool ramp) climbs from the metro's at the metro's texel to `land` at the continent's.
 */
const COUNTRY_LIGHT = {
  reach: [0.6, 1],
  bright: [0.08, 0.12, 0.62],
  urban: 0.5,
  urbanReach: 1.2,
  roads: 0.9,
  roadReach: 1.2,
  townGlow: { blue: 0.72, gain: 1.8, power: 1.2, near: 0.3, green: 0.5, core: [0.25, 0.7] },
  highwayDim: 0.4,
  lights: { share: 0.5, power: 1.2, white: 0.6 },
  mainFade: [450, 600],
  highwayFade: [1800, 2400],
  shoreLift: 0.35,
  glints: 0.002,
  land: 0.2,
} as const

/**
 * The box, on the plane, where the metro's own shore holds (lib/bostonCoast's: 41.97 to 42.75 N,
 * 71.62 to 70.48 W), kept `inset` km in from its edge. Within it the country draws the metro's
 * shore rather than its own, so the two agree where one gives way to the other.
 */
const METRO_SHORE = { south: 41.97, west: -71.62, north: 42.75, east: -70.48, inset: 0.5 } as const

/**
 * 1 for every texel of a square picture (`half` km either side, a texel `texel` km) whose middle is
 * inside an odd number of `rings`: each ring's sides are taken one at a time into the rows they
 * cross, so the continent's long coast costs only the rows it spans.
 */
function oddMask(rings: readonly (readonly (readonly [number, number])[])[], half: number, texel: number): Uint8Array {
  const size = Math.round((2 * half) / texel)
  const rows: number[][] = Array.from({ length: size }, () => [])
  for (const ring of rings)
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [ea, na] = ring[a]!
      const [eb, nb] = ring[b]!
      if (na === nb) continue
      const j0 = Math.max(0, Math.floor((half - Math.max(na, nb)) / texel - 0.5))
      const j1 = Math.min(size - 1, Math.ceil((half - Math.min(na, nb)) / texel - 0.5))
      for (let j = j0; j <= j1; j++) {
        const n = half - (j + 0.5) * texel
        if (na > n === nb > n) continue
        rows[j]!.push(ea + ((eb - ea) * (n - na)) / (nb - na))
      }
    }
  const mask = new Uint8Array(size * size)
  for (let j = 0; j < size; j++) {
    const row = rows[j]!.sort((x, y) => x - y)
    for (let c = 0; c + 1 < row.length; c += 2) {
      const i0 = Math.max(0, Math.ceil((row[c]! + half) / texel - 0.5))
      const i1 = Math.min(size - 1, Math.ceil((row[c + 1]! + half) / texel - 0.5) - 1)
      for (let i = i0; i <= i1; i++) mask[j * size + i] = 1
    }
  }
  return mask
}

/** The shore's rings (bostonCoast) on the plane. */
const coastRings = () => COAST_RINGS.map((ring) => Array.from({ length: ring.length / 2 }, (_, p) => P([ring[2 * p]!, ring[2 * p + 1]!])))

/** The sea, lakes and all, over one of the country's pictures: 1 where a texel is water, the metro's own shore within its box. */
function countrySea(half: number, texel: number): Uint8Array {
  const size = Math.round((2 * half) / texel)
  const land = oddMask(linesOf(REGION_LAND, REGION_UNIT), half, texel)
  const lakes = oddMask(linesOf(REGION_LAKES, REGION_UNIT), half, texel)
  const near = oddMask(coastRings(), half, texel)
  const [west, south] = P([METRO_SHORE.south, METRO_SHORE.west])
  const [east, north] = P([METRO_SHORE.north, METRO_SHORE.east])
  const inset = METRO_SHORE.inset
  const sea = new Uint8Array(size * size)
  for (let j = 0; j < size; j++) {
    const n = half - (j + 0.5) * texel
    for (let i = 0; i < size; i++) {
      const e = -half + (i + 0.5) * texel
      const k = j * size + i
      const held = e > west + inset && e < east - inset && n > south + inset && n < north - inset
      sea[k] = lakes[k] || !(held ? near[k] : land[k]) ? 1 : 0
    }
  }
  return generalizedSea(sea, size)
}

/** The country's roads over one of its pictures: 0 none, 1 a main road, 2 a highway. */
function countryRoads(half: number, texel: number): Uint8Array {
  const size = Math.round((2 * half) / texel)
  const roads = new Uint8Array(size * size)
  const draw = (lines: [number, number][][], value: number) => {
    for (const line of lines)
      for (let s = 1; s < line.length; s++) {
        const [ea, na] = line[s - 1]!
        const [eb, nb] = line[s]!
        const steps = Math.ceil(Math.hypot(eb - ea, nb - na) / (texel * 0.5))
        for (let k = 0; k <= steps; k++) {
          const i = Math.floor((ea + ((eb - ea) * k) / steps + half) / texel)
          const j = Math.floor((half - (na + ((nb - na) * k) / steps)) / texel)
          if (i >= 0 && j >= 0 && i < size && j < size) roads[j * size + i] = Math.max(roads[j * size + i]!, value)
        }
      }
  }
  draw(linesOf(REGION_ROADS.main, REGION_UNIT), 1)
  draw(linesOf(REGION_ROADS.highway, REGION_UNIT), 2)
  return roads
}

/** How built up the country is at each texel of one of its pictures, 0 to 1: its towns' lights, its built-up areas and its roads. */
function countryDensity(half: number, texel: number, roads: Uint8Array): Float32Array {
  const size = Math.round((2 * half) / texel)
  const { reach, bright } = COUNTRY_LIGHT
  const towns = new Float32Array(size * size)
  const places = decode(REGION_PLACES)
  let e = 0
  let n = 0
  for (let p = 0; p + 2 < places.length; p += 3) {
    e += places[p]!
    n += places[p + 1]!
    const many = Math.sqrt(places[p + 2]! / 1000)
    const r = reach[0] + reach[1] * many
    // Under a texel across, the same light spread over one.
    const spread = Math.max(r, texel * 0.7)
    const top = Math.min(bright[2], bright[0] + bright[1] * many) * (r / spread) ** 2
    const span = Math.ceil((2.2 * spread) / texel)
    const ci = Math.floor((e + half) / texel)
    const cj = Math.floor((half - n) / texel)
    if (ci < -span || cj < -span || ci >= size + span || cj >= size + span) continue
    for (let j = Math.max(0, cj - span); j <= Math.min(size - 1, cj + span); j++)
      for (let i = Math.max(0, ci - span); i <= Math.min(size - 1, ci + span); i++) {
        const de = -half + (i + 0.5) * texel - e
        const dn = half - (j + 0.5) * texel - n
        const lit = top * Math.exp(-(de * de + dn * dn) / (spread * spread))
        const k = j * size + i
        towns[k] = towns[k]! + lit - towns[k]! * lit
      }
  }
  const urban = shareOf(oddMask(linesOf(REGION_URBAN, REGION_UNIT), half, texel), size, Math.max(1, Math.round(COUNTRY_LIGHT.urbanReach / texel)))
  const mask = new Uint8Array(size * size)
  for (let k = 0; k < mask.length; k++) mask[k] = roads[k]! > 0 ? 1 : 0
  const share = shareOf(mask, size, Math.max(1, Math.round(COUNTRY_LIGHT.roadReach / texel)))
  // A road lights as much ground round it whatever the texel, so a coarse texel's share counts for
  // less.
  const roadWeight = COUNTRY_LIGHT.roads * Math.min(1, COUNTRY[0].texel / texel)
  const dense = new Float32Array(size * size)
  for (let k = 0; k < dense.length; k++) {
    const built = urban[k]! * COUNTRY_LIGHT.urban
    const d = towns[k]! + built - towns[k]! * built
    dense[k] = Math.min(1, d + roadWeight * share[k]! * (0.4 + d))
  }
  return dense
}

/** How far `value` is through `[from, to]`, eased at both ends, 0 to 1. */
function fadeOver(value: number, [from, to]: readonly [number, number]) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** One of the country's pictures of light, and its levels, as the metro's (metroLevels). */
function countryLevels(half: number, texel: number): GroundLevel[] {
  const size = Math.round((2 * half) / texel)
  const data = new Uint8Array(size * size * 3)
  const lines = new Uint8Array(size * size * 3)
  const sea = countrySea(half, texel)
  const toSea = distanceFrom(sea, size, (s) => s === 1)
  const toLand = distanceFrom(sea, size, (s) => s === 0)
  const roads = countryRoads(half, texel)
  const dense = countryDensity(half, texel, roads)
  const sky = cool(METRO.night[0])
  const { shore, reflection, cyan, warm, lamps } = METRO_LIGHT
  const { mainFade, highwayFade, shoreLift, townGlow, lights: townLights } = COUNTRY_LIGHT
  // How coarse the picture is, 0 at the metro's texel to 1 at the continent's (COUNTRY_LIGHT). The
  // coarser, the more of it is the main roads' web, so the dimmer each of them is, and the fewer
  // its highways' lamps.
  const coarse = Math.log2(texel / METRO.texel) / Math.log2(COUNTRY[COUNTRY.length - 1]!.texel / METRO.texel)
  const lineScale = Math.sqrt(METRO.texel / texel)
  // How much of a town a texel holds, so how much it glows and how many lights it holds
  // (COUNTRY_LIGHT).
  const seen = COUNTRY_LIGHT.townGlow.near + (1 - COUNTRY_LIGHT.townGlow.near) * coarse
  const ground = cool(METRO.night[1] + (COUNTRY_LIGHT.land - METRO.night[1]) * coarse)
  const light = new Float64Array(3)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = j * size + i
      const out = Math.max(Math.abs(-half + (i + 0.5) * texel), Math.abs(half - (j + 0.5) * texel))
      const grain = hash3(i, j, 45 + texel)
      let line = false
      if (sea[k]) {
        const under = toLand[k]! <= reflection.length ? reflection[toLand[k]! - 1]! : 0
        if (grain < COUNTRY_LIGHT.glints) lay(light, 0, 0.3, 0.55)
        else lay(light, sky[0]!, sky[1]! + under * 0.2, sky[2]! + under)
      } else {
        const d = dense[k]!
        // Past where the map has them, the roads fade into the country; and the coarser the
        // picture, the dimmer they are against its towns (COUNTRY_LIGHT).
        const highway = roads[k] === 2 ? (1 - fadeOver(out, highwayFade)) * (1 - COUNTRY_LIGHT.highwayDim * coarse) : 0
        const main = roads[k] === 1 ? (1 - fadeOver(out, mainFade)) * lineScale : 0
        const bank = toSea[k]! <= shore.length ? shore[toSea[k]! - 1]! : null
        line = highway > 0 || main > 0 || toSea[k] === 1
        // The ground under it all: dark, lit as the town round it is.
        const lit = Math.min(1, townGlow.gain * seen * Math.pow(d, townGlow.power))
        const blue = ground[2]! + (townGlow.blue - ground[2]!) * lit
        const green = townGlow.green * fadeOver(d * seen, townGlow.core)
        if (highway > 0) {
          if (hash3(i, j, 46) < lamps * highway * lineScale) lay(light, 0.48, 0.48, 0.2)
          else lay(light, 0, green + (METRO_LIGHT.highway.green * (1 - coarse) - green) * highway, blue + (METRO_LIGHT.highway.blue - blue) * highway)
        } else if (main > 0) {
          const fade = main * (0.55 + 0.45 * Math.min(1, d * 2))
          lay(light, 0, green + (METRO_LIGHT.primary.green - green) * fade, blue + (METRO_LIGHT.primary.blue - blue) * fade)
        } else if (bank) {
          const lift = shoreLift + (1 - shoreLift) * Math.min(1, d * 2)
          lay(light, 0, green + (bank.green - green) * lift, blue + (bank.blue - blue) * lift)
        } else if (grain < townLights.share * seen * Math.pow(d, townLights.power)) {
          // A light among the town's: white at its busy heart, else cyan, royal or now and then warm.
          const which = hash3(i, j, 47)
          line = true
          if (which < warm) lay(light, 0.4, 0.4, 0.15)
          else if (d * seen > townLights.white && which < 0.5) lay(light, 0.7, 0.75, 0.92)
          else if (which < warm + cyan * 2) lay(light, 0, 0.5, 0.85)
          else lay(light, 0, Math.max(green, 0.2), 0.8)
        } else lay(light, ground[0]!, green, blue + 0.04 * (noise2(i / 9, j / 9, 31) - 0.5) * d)
      }
      for (let c = 0; c < 3; c++) {
        data[k * 3 + c] = Math.round(Math.min(1, light[c]!) * 255)
        if (line) lines[k * 3 + c] = data[k * 3 + c]!
      }
    }
  return halvings({ size, texel, data }, lines, KEEP_FAR_LINES)
}

let model: CityModel | null = null

/** The city, worked out on first use and kept: a few hundred ms, best done off the page's thread. */
export function cityModel(): CityModel {
  model ??= buildCity()
  return model
}

/** Hands over a city worked out elsewhere (on another thread), so it isn't worked out again. */
export function adoptCity(made: CityModel): void {
  model ??= made
}

/** Whether the city has been worked out here. */
export const cityReady = () => model !== null

function buildCity(): CityModel {
  const grid: Grid = { cls: new Uint8Array(SIZE * SIZE), tone: new Uint8Array(SIZE * SIZE) }
  const { cls } = grid

  // Water first: the harbor and the bay from the coast (as the metro's own ground has it, so the two
  // agree where one gives way to the other), then the river and the city's other water with its
  // islands, the channel and the ponds.
  const sea = seaOf(MAP.half, MAP.texel)
  for (let k = 0; k < sea.length; k++) if (sea[k]) cls[k] = GROUND.water
  for (const ring of linesOf(WATER)) fillOutline(cls, ring, GROUND.water, always)
  for (const ring of linesOf(ISLANDS)) fillOutline(cls, ring, GROUND.land, (was) => was === GROUND.water)
  fillLine(cls, CHARLES_MOUTH.map(([lat, lon]) => P([lat, lon])), CHARLES_MOUTH.map(([, , wide]) => wide), GROUND.water, always)
  fillLine(cls, path(CHANNEL), 0.06, GROUND.water, always)
  for (const [lat, lon, r] of PONDS) {
    const [e, n] = P([lat, lon])
    fillDisc(cls, e, n, r, GROUND.water, always)
  }

  // The parks, the ponds in them kept.
  for (const ring of linesOf(PARKS)) fillOutline(cls, ring, GROUND.park, onLand)
  for (const park of FAR_PARKS) fillPolygon(cls, path(park), GROUND.park, onLand)
  // The campuses' lawns and quads.
  for (const lawn of CAMPUS_LAWNS.split(' ')) fillOutline(cls, ringOf(decode(lawn)), GROUND.lawn, onLand)

  // Fenway Park: the field, a quarter turn wide from home plate, its stands round it.
  {
    const [e, n] = P(FENWAY.at)
    const facing = (FENWAY.facing * Math.PI) / 180
    const { i0, i1, j0, j1 } = texelBox(e - 0.2, n - 0.2, e + 0.2, n + 0.2)
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const de = centreE(i) - e
        const dn = centreN(j) - n
        const d = Math.hypot(de, dn)
        const turn = Math.atan2(dn, de) - facing
        const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
        const k = j * SIZE + i
        if (off < Math.PI / 4 + 0.02 && d < FENWAY.reach) cls[k] = GROUND.field
        else if (off < Math.PI / 4 + 0.45 && d < FENWAY.reach + 0.035 && d > 0.01) cls[k] = GROUND.stand
      }
  }

  // Past the map's streets, a grid of the ground's own that turns slowly from place to place, so
  // the outskirts' streets curve; it comes in over the box's edge, a street at a time.
  const box = STREETS_BOX
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const k = j * SIZE + i
      if (cls[k] !== GROUND.land) continue
      const e = centreE(i)
      const n = centreN(j)
      const past = Math.max(box.west - e, e - box.east, box.south - n, n - box.north)
      if (past < 0 || hash3(i >> 3, j >> 3, 23) > past / box.blend) continue
      const a = 0.9 * (noise2(e / 2.2, n / 2.2, 21) - 0.5) + 0.35
      const u = e * Math.cos(a) + n * Math.sin(a)
      const v = -e * Math.sin(a) + n * Math.cos(a)
      const pu = ((u % 0.12) + 0.12) % 0.12
      const pv = ((v % 0.1) + 0.1) % 0.1
      if (pu < 0.0125 || pv < 0.0125) cls[k] = GROUND.street
    }
  // And over that grid, the metro's own roads (lib/bostonMetro) out to the ground's edge, so the
  // far side of the city runs on into the real highways and main roads toward the horizon. Only
  // their stretches past the map's streets: inside them the map has the same roads more finely.
  const metroClasses = [
    [METRO_ROADS.secondary, GROUND.street, STREET_WIDTH.street],
    [METRO_ROADS.primary, GROUND.avenue, STREET_WIDTH.avenue],
    [METRO_ROADS.highway, GROUND.road, STREET_WIDTH.road],
  ] as const
  for (const [code, value, wide] of metroClasses)
    for (const line of linesOf(code, METRO_UNIT))
      for (let s = 1; s < line.length; s++) {
        const [ea, na] = line[s - 1]!
        const [eb, nb] = line[s]!
        const e = (ea + eb) / 2
        const n = (na + nb) / 2
        if (Math.abs(e) > MAP.half + 1 || Math.abs(n) > MAP.half + 1) continue
        if (e > box.west && e < box.east && n > box.south && n < box.north) continue
        fillLine(cls, [line[s - 1]!, line[s]!], wide, value, onLand)
      }

  // The map's streets, the avenues over them, the highways over those, and the bridges over the river.
  const streets = {
    street: linesOf(STREETS.street),
    avenue: linesOf(STREETS.avenue),
    road: linesOf(STREETS.road),
    bridge: linesOf(STREETS.bridge),
  }
  for (const line of streets.street) fillLine(cls, line, STREET_WIDTH.street, GROUND.street, onLand)
  for (const line of streets.avenue) fillLine(cls, line, STREET_WIDTH.avenue, GROUND.avenue, onLand)
  for (const line of streets.road) fillLine(cls, line, STREET_WIDTH.road, GROUND.road, onLand)
  for (const line of streets.bridge) fillLine(cls, line, STREET_WIDTH.bridge, GROUND.bridge, always)

  // The buildings: the campuses' from the map, then the skyline's towers.
  const builder = new Builder()
  CAMPUS_KEYS.forEach((key, c) => {
    const parts = partsOf(CAMPUS_PARTS[key])
    for (const one of CAMPUS_BUILDINGS[key].split(' ')) {
      const ints = decode(one)
      const tall = ints[0]! / 1000
      const rings = ringsOf(ints, 1)
      const seed = hash3(builder.count, 1, 77)
      // Their tone from their height, a little each way: the taller lighter, as they catch more of the city's light.
      const tone = Math.min(1, 0.45 + tall * 4 + 0.2 * (hash3(builder.count, 2, 77) - 0.5))
      stamp(grid, rings, tone, GROUND.campus)
      // A building drawn in parts (CAMPUS_PARTS) stands as its parts, from the lowest up, each on
      // the part it stands on, so a part stands up just after the one under it (lib/cityLight)
      // and its walls and roof go over that one's: its outline is kept on the ground only.
      const mine = parts.filter((part) => !part.used && rings.some((ring) => inside(ring, part.middle[0], part.middle[1])))
      if (mine.length === 0) {
        builder.add(rings, tall, tone, KIND.plain, seed, c + 1)
        continue
      }
      const added: { part: Part; index: number }[] = []
      const lit = LANTERNS.some((at) => {
        const [e, n] = P(at)
        return rings.some((ring) => inside(ring, e, n))
      })
      for (const part of mine) {
        part.used = true
        // What it stands on: the highest part already up whose top is its foot (or under it) and
        // whose outline holds its middle.
        let host = 0
        let hostTop = 0
        for (const { part: under, index } of added)
          if (under.top <= part.foot + 0.0015 && under.top > hostTop && under.rings.some((ring) => inside(ring, part.middle[0], part.middle[1]))) {
            host = index + 1
            hostTop = under.top
          }
        builder.add(part.rings, part.top - part.foot, tone, lit && part.foot > 0 ? KIND.lantern : KIND.plain, hash3(builder.count, 1, 77), c + 1, part.foot, host)
        added.push({ part, index: builder.count - 1 })
      }
    }
  })
  // What stands on their roofs, on the building it stands in: a dome or a spire on its roof, or a
  // tower of its own stood on the roof and crowned.
  // Where a building stands in parts, what crowns it goes on its highest part over the place.
  const hosts = builder.count
  for (const crown of CROWNS) {
    const [e, n] = P(crown.at)
    let b = -1
    for (let k = 0; k < hosts; k++) {
      const o = k * BUILDING_FLOATS
      let within = false
      for (let r = builder.data[o + 6]!; r < builder.data[o + 7]!; r++) {
        const from = builder.rings[r]!
        const to = r + 1 < builder.rings.length ? builder.rings[r + 1]! : builder.pointCount
        const ring: [number, number][] = []
        for (let p = from; p < to; p++) ring.push([builder.points[p * 2]!, builder.points[p * 2 + 1]!])
        if (inside(ring, e, n)) within = !within
      }
      if (within && (b < 0 || builder.data[o + 12]! + builder.data[o + 2]! > builder.data[b * BUILDING_FLOATS + 12]! + builder.data[b * BUILDING_FLOATS + 2]!)) b = k
    }
    if (b < 0) continue
    const o = b * BUILDING_FLOATS
    let c = o
    if (crown.tower) {
      const { side, tall } = crown.tower
      builder.add([corners(e, n, crown.tower.angle ?? 0, side / 2, side / 2)], tall, 1, crown.kind, hash3(b, 3, 77), builder.data[o + 11]!, builder.data[o + 12]! + builder.data[o + 2]!, b + 1)
      c = (builder.count - 1) * BUILDING_FLOATS
    } else builder.data[c + 4] = crown.kind
    builder.data[c + 8] = e
    builder.data[c + 9] = n
    builder.data[c + 10] = crown.size
    builder.data[c + 14] = inkIndex(crown.ink ?? 'white')
  }
  LANDMARKS.forEach((landmark, index) => {
    const [e, n] = P(landmark.at)
    const tone = landmark.tone ?? 0.5
    const kind = landmark.kind ?? KIND.plain
    const footprint = corners(e, n, landmark.angle, landmark.size[0] / 2, landmark.size[1] / 2)
    builder.add([footprint], landmark.tall, tone, kind, hash3(index, 1, 78), 0)
    // A dome as wide as most of the roof's narrower side.
    if (kind === KIND.dome || kind === KIND.gold) builder.data[(builder.count - 1) * BUILDING_FLOATS + 10] = Math.min(...landmark.size) * 0.4
    if (kind === KIND.spire) builder.data[(builder.count - 1) * BUILDING_FLOATS + 10] = 0.03
    stamp(grid, [footprint], tone, GROUND.roof)
  })

  // The marks: streetlights down the highways, the avenues, the built-up side streets and both
  // sides of the bridges, glints on the river and the harbor under their banks, and the ballpark's lights.
  const marks = new Marks()
  const round = surroundingsOf(cls)
  // A lamp every `every` km down a line, `side` km to either side of it if given (a row each
  // side), and only where `may` allows (the side streets' where the city is built up).
  const lampAlong = (points: readonly (readonly [number, number])[], every: number, salt: number, side = 0, may: (k: number) => boolean = always) => {
    let carried = 0
    for (let s = 1; s < points.length; s++) {
      const [ea, na] = points[s - 1]!
      const [eb, nb] = points[s]!
      const length = Math.hypot(eb - ea, nb - na)
      const across = side / (length || 1)
      for (let t = carried; t < length; t += every) {
        const e = ea + ((eb - ea) * t) / length
        const n = na + ((nb - na) * t) / length
        if (!(e > CORE.west && e < CORE.east && n > CORE.south && n < CORE.north) || !may(texelOf(e, n))) continue
        const h = hash3(s, Math.round(t * 1000), salt)
        if (side === 0) marks.add(e, n, MARK.lamp, h)
        else
          for (const way of [-1, 1]) marks.add(e - (nb - na) * across * way, n + (eb - ea) * across * way, MARK.lamp, (h + (way + 1) * 0.37) % 1)
      }
      carried = (((carried - length) % every) + every) % every
    }
  }
  const built = (k: number) => k >= 0 && round.dense[k]! / 255 >= LAMPS.streetDense
  streets.street.forEach((line, a) => lampAlong(line, LAMPS.street, a + 7000, 0, built))
  streets.avenue.forEach((line, a) => lampAlong(line, LAMPS.avenue, a + 1))
  // Storrow Drive and Memorial Drive trace the river's banks in lights.
  streets.road.forEach((line, r) => lampAlong(line, LAMPS.road, r + 3000))
  streets.bridge.forEach((line, b) => lampAlong(line, LAMPS.bridge, b + 5000, LAMPS.bridgeSide))
  for (let g = 0; g < GLINTS.tries; g++) {
    const e = CORE.west + (CORE.east - CORE.west) * hash3(g, 1, 611)
    const n = CORE.south + (CORE.north - CORE.south) * hash3(g, 2, 611)
    const k = texelOf(e, n)
    if (k < 0 || cls[k] !== GROUND.water) continue
    if (round.toShore[k]! > GLINTS.near && hash3(g, 4, 611) > GLINTS.open) continue
    marks.add(e, n, MARK.glint, hash3(g, 3, 611))
  }
  {
    const [e, n] = P(FENWAY.at)
    const facing = (FENWAY.facing * Math.PI) / 180
    for (let l = 0; l < 6; l++) {
      const a = facing + ((l - 2.5) / 2.5) * (Math.PI / 4 + 0.3)
      marks.add(e + Math.cos(a) * (FENWAY.reach + 0.03), n + Math.sin(a) * (FENWAY.reach + 0.03), MARK.field, hash3(l, 4, 612), 0.05)
    }
  }

  const [ze, zn] = P([42.3648, -71.0605])
  const [we, wn] = P([42.3727, -71.0648])
  return {
    levels: levelsOf(grid, round),
    metro: metroLevels(),
    country: COUNTRY.map(({ half, texel }) => countryLevels(half, texel)),
    ground: grid.cls,
    buildings: builder.data.subarray(0, builder.count * BUILDING_FLOATS),
    count: builder.count,
    points: builder.points.subarray(0, builder.pointCount * 2),
    rings: Uint32Array.from([...builder.rings, builder.pointCount]),
    marks: marks.data.subarray(0, marks.count * MARK_FLOATS),
    markCount: marks.count,
    zakim: {
      from: [ze, zn],
      to: [we, wn],
      towers: [
        [ze + (we - ze) * 0.3, zn + (wn - zn) * 0.3],
        [ze + (we - ze) * 0.7, zn + (wn - zn) * 0.7],
      ],
      height: 0.09,
    },
  }
}

/** The ground's class under a point of the plane, or the land past its edge. */
export function groundAt(city: CityModel, e: number, n: number) {
  const k = texelOf(e, n)
  return k < 0 ? GROUND.land : city.ground[k]!
}
