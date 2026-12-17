// Boston, as the landing's last screen draws it: its ground and its buildings, worked out once from
// the map and kept. The river and its banks, the bridges, every street, the parks and the four
// campuses' buildings are OpenStreetMap's (lib/bostonStreets, lib/bostonCampuses), traced from
// above and baked in, and so is the shore of the harbor and the bay (lib/bostonCoast); the few
// towers that make the skyline Boston's are laid down here from their latitudes and longitudes. So
// the city reads as Boston from above at night, as the map has it, without a picture of it.
//
// The Charles runs across the middle, broad between the BU Bridge and the Longfellow, narrow and
// winding up past Harvard, with Storrow Drive and the Esplanade on its Boston bank and Memorial
// Drive on its Cambridge one. The campuses are what stand up: Northeastern round Centennial Common
// on Huntington Avenue, Boston University strung along Commonwealth Avenue by the river, MIT's
// main group round the Great Dome and Killian Court, and Harvard Yard with the river houses below
// it, each building its real footprint and height, their landmarks crowned (CROWNS) and their
// lawns and quads green among them. The rest of the city lies flat as streets and
// blocks, with only its skyline's few towers standing over it, so the campuses carry the picture.
//
// Everything is on the city's plane (lib/pixelCity PLANE): kilometres east and north. The ground is
// a picture of light a texel every MAP.texel km, three amounts of light a texel as the print reads
// them, with a halved copy for every level down, so the camera far off reads it as smoothly as up
// close. The buildings are footprints, rings of points, each with a height and a tone, which
// lib/cityLight stands up and lights. No DOM here.

import { inkIndex, type InkName } from '../dither-field/dither.ts'
import { cool } from '../dither-field/shapes.ts'
import { CAMPUS_BUILDINGS, CAMPUS_LAWNS } from './bostonCampuses.ts'
import { COAST_RINGS } from './bostonCoast.ts'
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

/** How far apart the streetlights are down each class of street, km. */
const LAMPS = { avenue: 0.12, road: 0.045, bridge: 0.03 } as const

/** How wide each class of street is drawn on the ground, km, from the side streets up to the bridges. */
const STREET_WIDTH = { street: 0.014, avenue: 0.022, road: 0.03, bridge: 0.026 } as const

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
  { at: [42.34997, -71.1029], kind: KIND.tower, size: 0 },
  { at: [42.35325, -71.1178], kind: KIND.tower, size: 0 },
  { at: [42.35106, -71.10717], kind: KIND.tower, size: 0 },
]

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

/** Each line of a string of them in lib/bostonStreets' code, as points on the plane, km. */
function linesOf(code: string): [number, number][][] {
  return code.split(' ').map((one) => {
    const steps = decode(one)
    const points: [number, number][] = []
    let x = 0
    let y = 0
    for (let k = 0; k + 1 < steps.length; k += 2) {
      x += steps[k]!
      y += steps[k + 1]!
      points.push([(x * STREET_UNIT) / 1000, (y * STREET_UNIT) / 1000])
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

/** How built up the city is where it stands, 0.4 to 1: less the further out from the middle. */
const outskirts = (e: number, n: number) => Math.max(0.4, 1 - Math.hypot(e - 0.5, n) / 9)

/**
 * How much of the city's light there is out here: all of it in the middle, thinning out past the
 * core into the dark, so seen from far off the city is a patch of light that fades into the night
 * round it, as a city does from orbit, and never a square.
 */
const reachOf = (e: number, n: number) => {
  const t = Math.max(0, Math.min(1, (9.4 - Math.hypot(e - 0.5, n)) / 5))
  return t * t * (3 - 2 * t)
}

/**
 * How light the ground is, on the cool ramp: the blocks between the streets, and what share of
 * their texels in the core hold a lit window; the side streets, the avenues and the highways and
 * bridges, each a step brighter than the last and kept low, so the campuses stand out of them;
 * the parks' green, the least of it, so their trees are dark; the campuses' roofs, royal as
 * lib/cityLight lights them once they stand; and the campuses' lawns, green and blue in amounts the
 * dither lays in order, a quarter of their cells reef among dusk and night, so a quad reads as
 * grass, faintly, and never as a scatter.
 */
const CITY_GROUND = { blocks: 0.05, lit: 0.008, street: 0.15, avenue: 0.27, road: 0.34, park: 0.05, campus: [0, 1], lawn: [0.5, 0.5] } as const

/** The light of a texel by what it is, into `out` (three amounts, 0 to 1). */
function groundLight(cls: number, tone: number, e: number, n: number, k: number, out: Float64Array) {
  groundLightNear(cls, tone, e, n, k, out)
  const fall = reachOf(e, n)
  out[0] = out[0]! * fall
  out[1] = out[1]! * fall
  out[2] = out[2]! * fall
}

function groundLightNear(cls: number, tone: number, e: number, n: number, k: number, out: Float64Array) {
  const grain = hash3(k, 7, 3)
  let c: readonly number[]
  switch (cls) {
    case GROUND.water: {
      // Dark, with long faint ripples across it.
      const ripple = noise2(e * 9, n * 40, 5)
      c = cool(0.03 + 0.07 * ripple * ripple)
      break
    }
    case GROUND.park:
      // Dark green: trees, and a little of the street's light among them.
      out[0] = 0
      out[1] = CITY_GROUND.park + 0.05 * grain
      out[2] = 0.22 + 0.08 * noise2(e * 30, n * 30, 9)
      return
    case GROUND.field:
      // The ballpark's field under its lights.
      out[0] = 0
      out[1] = 0.62
      out[2] = 0.52
      return
    case GROUND.stand:
      c = cool(0.34)
      break
    case GROUND.street:
      c = cool(CITY_GROUND.street + 0.03 * noise2(e * 20, n * 20, 13))
      break
    case GROUND.avenue:
      c = cool(CITY_GROUND.avenue)
      out[0] = c[0]!
      out[1] = c[1]! + 0.02
      out[2] = c[2]!
      return
    case GROUND.road:
    case GROUND.bridge:
      c = cool(CITY_GROUND.road)
      out[0] = c[0]!
      out[1] = c[1]! + 0.05
      out[2] = c[2]!
      return
    case GROUND.campus:
      out[0] = 0
      out[1] = CITY_GROUND.campus[0]
      out[2] = CITY_GROUND.campus[1]
      return
    case GROUND.lawn:
      out[0] = 0
      out[1] = CITY_GROUND.lawn[0]
      out[2] = CITY_GROUND.lawn[1]
      return
    case GROUND.roof: {
      // A roof from above, and what light its windows give the street round it.
      c = cool(0.24 + 0.2 * (tone / 255))
      break
    }
    default: {
      // The blocks between the streets: low roofs in the dark, a scatter of lit windows among
      // them, more of them out past the core where the streets are too fine to show.
      const core = e > CORE.west && e < CORE.east && n > CORE.south && n < CORE.north
      const lit = grain < (core ? CITY_GROUND.lit : 0.05) * outskirts(e, n) ? 0.32 : 0
      c = cool(CITY_GROUND.blocks + 0.04 * noise2(e * 6, n * 6, 11) + lit)
    }
  }
  out[0] = c[0]!
  out[1] = c[1]!
  out[2] = c[2]!
}

/** The ground's light, and its levels: each half the last, a texel the mean of the four under it. */
function levelsOf(grid: Grid): GroundLevel[] {
  const finest = new Uint8Array(SIZE * SIZE * 3)
  const light = new Float64Array(3)
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const k = j * SIZE + i
      groundLight(grid.cls[k]!, grid.tone[k]!, centreE(i), centreN(j), k, light)
      finest[k * 3] = Math.round(Math.min(1, light[0]!) * 255)
      finest[k * 3 + 1] = Math.round(Math.min(1, light[1]!) * 255)
      finest[k * 3 + 2] = Math.round(Math.min(1, light[2]!) * 255)
    }
  return halvings({ size: SIZE, texel: MAP.texel, data: finest })
}

/** A picture of ground light and its halvings, each texel the mean of the four under it. */
function halvings(finest: GroundLevel): GroundLevel[] {
  const levels: GroundLevel[] = [finest]
  while (levels.at(-1)!.size > 4) {
    const from = levels.at(-1)!
    const size = from.size >> 1
    const data = new Uint8Array(size * size * 3)
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++)
        for (let c = 0; c < 3; c++) {
          const a = ((2 * j) * from.size + 2 * i) * 3 + c
          const b = ((2 * j + 1) * from.size + 2 * i) * 3 + c
          data[(j * size + i) * 3 + c] = (from.data[a]! + from.data[a + 3]! + from.data[b]! + from.data[b + 3]! + 2) >> 2
        }
    levels.push({ size, texel: from.texel * 2, data })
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

// The metro round the city, as it is seen from far off at night: the towns round Boston a scatter
// of lights thickening toward their middles, the highways out of the city and Route 128's ring
// round it as lines of light, and the sea to the east dark. The camera reads it while the city is
// small on the screen, so Boston comes up out of the night as a patch of light that grows, and
// the city's own ground takes over from it in the middle.

/**
 * The metro round the city: its picture's half side and texel, km, and the night's light on its
 * sea and land (cool ramp), as the globe's night face has it, so the two meet without an edge.
 */
export const METRO = { half: 40, texel: 0.1, night: [0.08, 0.11] as const } as const

/** The towns round Boston, and how big and how bright each is (km across its lights, 0 to 1). */
const TOWNS: readonly (readonly [lat: number, lon: number, size: number, bright: number])[] = [
  [42.36, -71.06, 9, 1],
  [42.373, -71.11, 4, 0.9],
  [42.39, -71.1, 3, 0.8],
  [42.4, -71.05, 3, 0.75],
  [42.42, -71.0, 3, 0.7],
  [42.33, -71.12, 3, 0.75],
  [42.34, -71.2, 4, 0.6],
  [42.37, -71.24, 3.5, 0.6],
  [42.25, -71.0, 4, 0.7],
  [42.28, -71.07, 4, 0.7],
  [42.46, -70.95, 4, 0.7],
  [42.52, -70.9, 3.5, 0.6],
  [42.42, -71.11, 3, 0.65],
  [42.45, -71.23, 3, 0.45],
  [42.48, -71.15, 3, 0.5],
  [42.64, -71.31, 5, 0.65],
  [42.71, -71.16, 4.5, 0.55],
  [42.08, -71.02, 5, 0.6],
  [42.28, -71.42, 4.5, 0.55],
  [42.22, -70.94, 3.5, 0.5],
  [42.25, -71.17, 3, 0.5],
  [42.3, -71.29, 3, 0.45],
]

/** The highways: Route 128 round the city, and the roads out of it. */
const HIGHWAYS: readonly (readonly LL[])[] = [
  [[42.53, -70.95], [42.5, -71.07], [42.49, -71.2], [42.44, -71.24], [42.38, -71.25], [42.34, -71.26], [42.29, -71.22], [42.24, -71.17], [42.2, -71.13], [42.22, -71.03]],
  [[42.36, -71.06], [42.42, -71.1], [42.5, -71.13], [42.62, -71.17], [42.72, -71.2]],
  [[42.35, -71.08], [42.35, -71.25], [42.3, -71.43], [42.27, -71.6], [42.24, -71.8]],
  [[42.35, -71.06], [42.29, -71.05], [42.22, -71.02], [42.15, -71.04], [42.05, -71.07]],
  [[42.37, -71.04], [42.45, -70.98], [42.55, -70.95], [42.65, -70.92], [42.75, -70.9]],
  [[42.22, -71.02], [42.15, -70.92], [42.05, -70.78], [41.95, -70.7]],
  [[42.4, -71.08], [42.47, -71.3], [42.55, -71.45], [42.64, -71.31]],
]

function metroLevels(): GroundLevel[] {
  const size = Math.round((2 * METRO.half) / METRO.texel)
  const data = new Uint8Array(size * size * 3)
  // The sea, the same shore as the city's own ground has where the two meet.
  const sea = seaOf(METRO.half, METRO.texel)
  const towns = TOWNS.map(([lat, lon, size, bright]) => {
    const [e, n] = P([lat, lon])
    return { e, n, r: size / 2, bright }
  })
  const roads = HIGHWAYS.map(path)
  const lit = new Uint8Array(size * size)
  for (const road of roads)
    for (let s = 1; s < road.length; s++) {
      const [ea, na] = road[s - 1]!
      const [eb, nb] = road[s]!
      const steps = Math.ceil(Math.hypot(eb - ea, nb - na) / (METRO.texel * 0.5))
      for (let k = 0; k <= steps; k++) {
        const i = Math.floor(((ea + ((eb - ea) * k) / steps) + METRO.half) / METRO.texel)
        const j = Math.floor((METRO.half - (na + ((nb - na) * k) / steps)) / METRO.texel)
        if (i >= 0 && j >= 0 && i < size && j < size) lit[j * size + i] = 1
      }
    }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const e = -METRO.half + (i + 0.5) * METRO.texel
      const n = METRO.half - (j + 0.5) * METRO.texel
      const k = j * size + i
      // The sea, in the night's own faint light, as the globe's night face has it.
      if (sea[k]) {
        const c = cool(METRO.night[0])
        data[k * 3] = Math.round(c[0]! * 255)
        data[k * 3 + 1] = Math.round(c[1]! * 255)
        data[k * 3 + 2] = Math.round(c[2]! * 255)
        continue
      }
      // How built up it is here: the nearest towns' lights, falling off from each middle.
      let dense = 0.06 * noise2(e / 4, n / 4, 31)
      for (const town of towns) {
        const d = Math.hypot(e - town.e, n - town.n) / town.r
        if (d < 3) dense = Math.max(dense, town.bright * Math.exp(-d * d))
      }
      dense *= 0.55 + 0.45 * noise2(e * 1.3, n * 1.3, 33)
      // The shore: a faint line of light along the water's edge, the seafront's roads and lamps,
      // which is how a coast reads from above at night. Fullest on the texels at the water, half
      // as much a texel further in.
      let shore = 0
      for (let dj = -2; dj <= 2 && shore < 1; dj++)
        for (let di = -2; di <= 2; di++) {
          const x = i + di
          const y = j + dj
          if (x < 0 || y < 0 || x >= size || y >= size || !sea[y * size + x]) continue
          shore = Math.max(shore, Math.abs(di) <= 1 && Math.abs(dj) <= 1 ? 1 : 0.5)
        }
      const spark = hash3(i, j, 35) < dense * 0.5 + 0.1 * shore ? 0.42 : 0
      const road = lit[k] ? 0.5 : 0
      const c = cool(Math.min(1, METRO.night[1] + 0.16 * dense + 0.05 * shore + spark + road * (0.4 + 0.6 * Math.min(1, dense + 0.3))))
      data[k * 3] = Math.round(c[0]! * 255)
      data[k * 3 + 1] = Math.round(Math.min(1, c[1]! + (road ? 0.1 : 0)) * 255)
      data[k * 3 + 2] = Math.round(c[2]! * 255)
    }
  return halvings({ size, texel: METRO.texel, data })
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
    for (const one of CAMPUS_BUILDINGS[key].split(' ')) {
      const ints = decode(one)
      const tall = ints[0]! / 1000
      const ringCount = ints[1]!
      const rings: [number, number][][] = []
      let at = 2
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
      const seed = hash3(builder.count, 1, 77)
      // Their tone from their height, a little each way: the taller lighter, as they catch more of the city's light.
      const tone = Math.min(1, 0.45 + tall * 4 + 0.2 * (hash3(builder.count, 2, 77) - 0.5))
      builder.add(rings, tall, tone, KIND.plain, seed, c + 1)
      stamp(grid, rings, tone, GROUND.campus)
    }
  })
  // What stands on their roofs, on the building it stands in: a dome or a spire on its roof, or a
  // tower of its own stood on the roof and crowned.
  const hosts = builder.count
  for (const crown of CROWNS) {
    const [e, n] = P(crown.at)
    for (let b = 0; b < hosts; b++) {
      const o = b * BUILDING_FLOATS
      let within = false
      for (let r = builder.data[o + 6]!; r < builder.data[o + 7]!; r++) {
        const from = builder.rings[r]!
        const to = r + 1 < builder.rings.length ? builder.rings[r + 1]! : builder.pointCount
        const ring: [number, number][] = []
        for (let p = from; p < to; p++) ring.push([builder.points[p * 2]!, builder.points[p * 2 + 1]!])
        if (inside(ring, e, n)) within = !within
      }
      if (!within) continue
      let c = o
      if (crown.tower) {
        const { side, tall } = crown.tower
        builder.add([corners(e, n, crown.tower.angle ?? 0, side / 2, side / 2)], tall, 1, crown.kind, hash3(b, 3, 77), builder.data[o + 11]!, builder.data[o + 2]!, b + 1)
        c = (builder.count - 1) * BUILDING_FLOATS
      } else builder.data[c + 4] = crown.kind
      builder.data[c + 8] = e
      builder.data[c + 9] = n
      builder.data[c + 10] = crown.size
      builder.data[c + 14] = inkIndex(crown.ink ?? 'white')
      break
    }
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

  // The marks: streetlights down the highways, the avenues and the bridges, glints on the river and
  // the harbor, and the ballpark's lights.
  const marks = new Marks()
  const lampAlong = (points: readonly (readonly [number, number])[], every: number, salt: number) => {
    let carried = 0
    for (let s = 1; s < points.length; s++) {
      const [ea, na] = points[s - 1]!
      const [eb, nb] = points[s]!
      const length = Math.hypot(eb - ea, nb - na)
      for (let t = carried; t < length; t += every) {
        const e = ea + ((eb - ea) * t) / length
        const n = na + ((nb - na) * t) / length
        if (e > CORE.west && e < CORE.east && n > CORE.south && n < CORE.north) marks.add(e, n, MARK.lamp, hash3(s, Math.round(t * 1000), salt))
      }
      carried = (((carried - length) % every) + every) % every
    }
  }
  streets.avenue.forEach((line, a) => lampAlong(line, LAMPS.avenue, a + 1))
  // Storrow Drive and Memorial Drive trace the river's banks in lights.
  streets.road.forEach((line, r) => lampAlong(line, LAMPS.road, r + 3000))
  streets.bridge.forEach((line, b) => lampAlong(line, LAMPS.bridge, b + 5000))
  for (let g = 0; g < 2600; g++) {
    const e = CORE.west + (CORE.east - CORE.west) * hash3(g, 1, 611)
    const n = CORE.south + (CORE.north - CORE.south) * hash3(g, 2, 611)
    const k = texelOf(e, n)
    if (k >= 0 && cls[k] === GROUND.water) marks.add(e, n, MARK.glint, hash3(g, 3, 611))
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
    levels: levelsOf(grid),
    metro: metroLevels(),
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
