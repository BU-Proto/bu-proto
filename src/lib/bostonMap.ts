// Boston, as the landing's last screen draws it: its ground and its buildings, worked out once from
// coordinates and kept. Nothing is read from a map file: the river, the bridges, the avenues and the
// parks are laid down here from their latitudes and longitudes, the shore of the harbor and the bay
// from OpenStreetMap's coastline as lib/bostonCoast keeps it, and the blocks and buildings are grown
// over each district's own street grid, so the city reads as Boston from above at night without a
// picture of it.
//
// The Charles runs across the middle, broad between the BU Bridge and the Longfellow, narrow and
// winding up past Harvard. On its Boston bank the Esplanade, Storrow Drive and Back Bay's grid,
// Commonwealth Avenue's mall down its middle, the Prudential and 200 Clarendon standing over it;
// Kenmore, the Fens and Fenway Park to the west, Boston University strung along Commonwealth
// Avenue past Kenmore by the river, Northeastern south of Back Bay on Huntington Avenue. Over the
// river, MIT's main group round the Great Dome on Memorial Drive, Kendall's towers, Cambridge's low
// grid, and up the river Harvard Square and the Yard. East, Beacon Hill, the Common and the Public
// Garden, downtown's towers by the harbor, and the Zakim's cables over the river's mouth.
//
// Everything is on the city's plane (lib/pixelCity PLANE): kilometres east and north. The ground is
// a picture of light a texel every MAP.texel km, three amounts of light a texel as the print reads
// them, with a halved copy for every level down, so the camera far off reads it as smoothly as up
// close. The buildings are boxes, a footprint, a height and a tone each, which lib/cityLight
// stands up and lights. No DOM here.

import { cool } from '../dither-field/shapes.ts'
import { COAST_RINGS } from './bostonCoast.ts'
import { toPlane } from './pixelCity.ts'

/** The ground's extent, km either side of the plane's middle, and its texel's side, km. */
export const MAP = { half: 10, texel: 0.0125 } as const
const SIZE = Math.round((2 * MAP.half) / MAP.texel)

/** Where the buildings are grown: the plane's box, km, west, south, east, north. Past it the ground carries them as light. */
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
  block: 9,
  roof: 10,
} as const

/** What a building is, beyond a box: the marks and shapes it carries. */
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
  /** The Citgo sign on its roof. */
  sign: 5,
  /** Glass, all of it catching the light: 200 Clarendon. */
  glass: 6,
} as const

/**
 * A building's numbers, BUILDING_FLOATS of them: the middle of its footprint (e, n), the way its
 * width runs (a unit vector, ax, ay), half its width along that and half its depth across it, its
 * height (km, as built), its tone (0 to 1), its kind and a hash.
 */
export const BUILDING_FLOATS = 10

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
  marks: Float32Array
  markCount: number
  /** The Zakim's deck ends, its towers and how high they stand, km. */
  zakim: { from: [number, number]; to: [number, number]; towers: [number, number][]; height: number }
}

// Places, as latitude then longitude, the way a map reads them; all of it to the plane.
type LL = readonly [lat: number, lon: number]
const P = ([lat, lon]: LL): [number, number] => toPlane([lon, lat])
const path = (points: readonly LL[]) => points.map(P)

/** The Charles, from upstream past Harvard to its mouth by the Zakim: its middle, and how wide it is there, km. */
const CHARLES: readonly (readonly [lat: number, lon: number, wide: number])[] = [
  [42.3712, -71.1460, 0.09],
  [42.3722, -71.1380, 0.1],
  [42.3712, -71.13, 0.11],
  [42.3698, -71.124, 0.11],
  [42.3688, -71.1205, 0.11],
  [42.3665, -71.1172, 0.12],
  [42.3635, -71.116, 0.12],
  [42.359, -71.117, 0.14],
  [42.3555, -71.116, 0.15],
  [42.3532, -71.112, 0.17],
  [42.3524, -71.106, 0.24],
  [42.3527, -71.1, 0.36],
  [42.3537, -71.095, 0.52],
  [42.3545, -71.0905, 0.58],
  [42.356, -71.084, 0.6],
  [42.3578, -71.079, 0.56],
  [42.3598, -71.0755, 0.46],
  [42.3617, -71.0735, 0.34],
  [42.365, -71.0712, 0.22],
  [42.3675, -71.069, 0.16],
  [42.369, -71.064, 0.16],
  [42.3712, -71.059, 0.2],
  [42.3735, -71.0555, 0.26],
]

/** Water inland: Fort Point Channel, the Public Garden's lagoon, the Fens' reeds, Jamaica Pond and the reservoir. */
const CHANNEL: readonly LL[] = [
  [42.3535, -71.0495],
  [42.349, -71.0525],
  [42.344, -71.056],
  [42.341, -71.058],
]
const PONDS: readonly (readonly [lat: number, lon: number, r: number])[] = [
  [42.354, -71.0702, 0.045],
  [42.3445, -71.0935, 0.035],
  [42.3425, -71.0952, 0.03],
  [42.3162, -71.1188, 0.33],
  [42.3335, -71.1615, 0.42],
]

/** The parks. */
const PARKS: readonly (readonly LL[])[] = [
  // Boston Common.
  [[42.3561, -71.0698], [42.3578, -71.0631], [42.3567, -71.0622], [42.3523, -71.0632], [42.3522, -71.0687]],
  // The Public Garden.
  [[42.3562, -71.07], [42.3557, -71.0735], [42.352, -71.072], [42.3522, -71.0688]],
  // The Back Bay Fens.
  [[42.348, -71.0905], [42.3462, -71.0915], [42.3438, -71.093], [42.3415, -71.0945], [42.3392, -71.0968], [42.3386, -71.099], [42.341, -71.0988], [42.344, -71.0962], [42.3466, -71.0937], [42.3482, -71.0918]],
  // Harvard Yard.
  [[42.3762, -71.1186], [42.3764, -71.115], [42.3726, -71.1148], [42.3724, -71.1186]],
  // Cambridge Common.
  [[42.3782, -71.1218], [42.3795, -71.1195], [42.3775, -71.1185], [42.3765, -71.121]],
  // MIT's Killian Court, and Briggs Field.
  [[42.3594, -71.0934], [42.3594, -71.0912], [42.358, -71.0907], [42.358, -71.0929]],
  [[42.3588, -71.1035], [42.3592, -71.0985], [42.3573, -71.098], [42.3568, -71.1028]],
  // Magazine Beach.
  [[42.3575, -71.1175], [42.3576, -71.1135], [42.3555, -71.1128], [42.3553, -71.1165]],
  // Northeastern's Centennial Common.
  [[42.3405, -71.0902], [42.3406, -71.0884], [42.3392, -71.0882], [42.3391, -71.09]],
  // BU's Nickerson Field.
  [[42.3537, -71.1192], [42.3538, -71.1162], [42.3522, -71.1162], [42.3521, -71.119]],
  // The Riverway and Olmsted Park, south-west.
  [[42.3418, -71.1036], [42.3395, -71.1062], [42.33, -71.115], [42.3285, -71.112], [42.338, -71.104], [42.3405, -71.1015]],
  // Franklin Park, far south.
  [[42.31, -71.1], [42.312, -71.085], [42.3, -71.08], [42.296, -71.096]],
]

/** The Esplanade: the strip of park along the Boston bank between Storrow Drive and the river. */
const ESPLANADE: readonly LL[] = [
  [42.3612, -71.0718],
  [42.3588, -71.0752],
  [42.3555, -71.0812],
  [42.3532, -71.0868],
  [42.3519, -71.0925],
  [42.3515, -71.0985],
]

/** The avenues, a line of streetlights each. */
const AVENUES: readonly (readonly LL[])[] = [
  // Massachusetts Avenue, from Harvard Square through Central and MIT, over the Harvard Bridge, and down past Symphony.
  [[42.3772, -71.1196], [42.3733, -71.119], [42.3652, -71.1035], [42.3615, -71.097], [42.3592, -71.0937], [42.3576, -71.0933], [42.3511, -71.0897], [42.3487, -71.0878], [42.3474, -71.0868], [42.3427, -71.0856], [42.34, -71.081], [42.333, -71.076]],
  // Commonwealth Avenue, from the Public Garden through Back Bay, Kenmore and Boston University.
  [[42.3523, -71.0712], [42.3487, -71.0878], [42.3485, -71.0905], [42.3489, -71.0953], [42.3502, -71.106], [42.3512, -71.114], [42.352, -71.124], [42.348, -71.138], [42.343, -71.151]],
  // Beacon Street.
  [[42.3577, -71.0631], [42.3561, -71.0698], [42.3529, -71.0835], [42.3515, -71.0905], [42.349, -71.0953], [42.346, -71.105], [42.342, -71.118], [42.338, -71.135]],
  // Boylston Street.
  [[42.3523, -71.0632], [42.352, -71.0687], [42.35, -71.077], [42.3474, -71.0868], [42.3463, -71.092], [42.3445, -71.098]],
  // Huntington Avenue, from Copley past the Prudential, Symphony and Northeastern.
  [[42.3487, -71.0775], [42.3455, -71.082], [42.3427, -71.0856], [42.3392, -71.0905], [42.3378, -71.095], [42.334, -71.103], [42.33, -71.11]],
  // Columbus Avenue.
  [[42.3505, -71.069], [42.345, -71.076], [42.3395, -71.083], [42.335, -71.089], [42.324, -71.099]],
  // Tremont and Washington Streets.
  [[42.357, -71.062], [42.351, -71.065], [42.344, -71.072], [42.337, -71.079], [42.33, -71.087]],
  [[42.356, -71.059], [42.348, -71.065], [42.338, -71.076], [42.33, -71.084]],
  // Main Street, Central to Kendall to the Longfellow.
  [[42.3652, -71.1035], [42.3625, -71.086], [42.3624, -71.0776]],
  // Cambridge Street, the Longfellow to Government Center.
  [[42.3608, -71.0705], [42.3605, -71.062], [42.3593, -71.0585]],
  // Broadway and Hampshire, Cambridge.
  [[42.3628, -71.0845], [42.3685, -71.095], [42.3735, -71.107]],
  // Harvard Street and River Street.
  [[42.3733, -71.119], [42.37, -71.11], [42.3655, -71.1035]],
  [[42.3652, -71.1035], [42.3615, -71.11], [42.3602, -71.116]],
  // Vassar Street, behind MIT.
  [[42.3555, -71.1035], [42.3592, -71.096], [42.3622, -71.0895]],
  // JFK Street, the Square to the river.
  [[42.3733, -71.119], [42.3692, -71.1213]],
  // Brookline Avenue, from Kenmore to the Longwood medical area.
  [[42.3489, -71.0953], [42.344, -71.101], [42.338, -71.107]],
  // Cambridge Street, Allston, and Harvard Avenue.
  [[42.358, -71.13], [42.3535, -71.132], [42.349, -71.133]],
]

/** The highways: Storrow Drive, Memorial Drive, the Pike and the Expressway. */
const ROADS: readonly (readonly LL[])[] = [
  [[42.364, -71.068], [42.3605, -71.0728], [42.3566, -71.0792], [42.3538, -71.0852], [42.3516, -71.0905], [42.351, -71.096], [42.3513, -71.1035], [42.3518, -71.1095], [42.3545, -71.1175], [42.3605, -71.1215], [42.3655, -71.125], [42.3685, -71.1345]],
  [[42.3628, -71.0778], [42.3605, -71.081], [42.3586, -71.0855], [42.3572, -71.0935], [42.3562, -71.1005], [42.3555, -71.1085], [42.3578, -71.1188], [42.362, -71.1192], [42.366, -71.1188], [42.37, -71.1232], [42.3728, -71.1335]],
  [[42.348, -71.058], [42.3466, -71.0745], [42.347, -71.083], [42.348, -71.092], [42.3505, -71.1], [42.3527, -71.115], [42.3568, -71.13], [42.357, -71.15]],
  [[42.375, -71.068], [42.372, -71.0645], [42.3665, -71.0605], [42.3625, -71.059]],
  [[42.346, -71.059], [42.338, -71.06], [42.326, -71.063]],
]

/** The bridges over the Charles: their two ends. The Harvard Bridge carries Mass Ave; the Zakim the Expressway. */
const BRIDGES: readonly (readonly [LL, LL, number])[] = [
  [[42.3511, -71.0897], [42.3576, -71.0933], 0.03],
  [[42.3608, -71.0705], [42.3625, -71.0778], 0.035],
  [[42.3505, -71.11], [42.3548, -71.1128], 0.025],
  [[42.3613, -71.1176], [42.365, -71.114], 0.02],
  [[42.3672, -71.1223], [42.3702, -71.1198], 0.02],
  [[42.3648, -71.0605], [42.3727, -71.0648], 0.045],
  [[42.368, -71.0702], [42.3672, -71.0672], 0.025],
]

/** Fenway Park: home plate's corner of the field, and the field, about it, a quarter turn wide, facing out to centre. */
const FENWAY = { at: [42.3462, -71.0975] as LL, reach: 0.12, facing: 52 }

/**
 * The districts, each over its own street grid: its outline, which way its streets run (degrees
 * from east, anticlockwise), a point a street runs through, the blocks' length along the streets
 * and across them, the streets' width, its lots' length, how many rows of lots back to back a
 * block holds, how tall its buildings are (km, as built) and what share of its lots are built on.
 */
type District = {
  outline: readonly LL[]
  angle: number
  through: LL
  block: readonly [along: number, across: number]
  street: number
  lot: number
  rows: 1 | 2
  tall: readonly [number, number]
  fill: number
  tone: readonly [number, number]
}

const DISTRICTS: readonly District[] = [
  // Downtown and the Financial District.
  { outline: [[42.3625, -71.0615], [42.3612, -71.0505], [42.3532, -71.0505], [42.3505, -71.058], [42.354, -71.0625]], angle: 32, through: [42.3557, -71.0597], block: [0.075, 0.07], street: 0.016, lot: 0.035, rows: 2, tall: [0.04, 0.15], fill: 0.95, tone: [0.45, 0.85] },
  // Beacon Hill.
  { outline: [[42.3612, -71.0712], [42.3607, -71.0625], [42.358, -71.0628], [42.356, -71.07]], angle: 18, through: [42.3587, -71.0675], block: [0.08, 0.05], street: 0.01, lot: 0.025, rows: 2, tall: [0.012, 0.02], fill: 0.95, tone: [0.2, 0.45] },
  // The West End and North Station.
  { outline: [[42.3672, -71.0705], [42.3668, -71.0595], [42.3612, -71.0612], [42.3612, -71.0705]], angle: 28, through: [42.364, -71.065], block: [0.09, 0.07], street: 0.014, lot: 0.04, rows: 2, tall: [0.02, 0.07], fill: 0.85, tone: [0.35, 0.7] },
  // The North End.
  { outline: [[42.3695, -71.0585], [42.3682, -71.0505], [42.3622, -71.0515], [42.3625, -71.0578]], angle: 40, through: [42.365, -71.054], block: [0.05, 0.04], street: 0.009, lot: 0.02, rows: 2, tall: [0.012, 0.02], fill: 0.95, tone: [0.2, 0.45] },
  // Back Bay: rows down Beacon, Marlborough, Comm Ave, Newbury and Boylston.
  { outline: [[42.3575, -71.0722], [42.3532, -71.0895], [42.3517, -71.0905], [42.3478, -71.0892], [42.3462, -71.0868], [42.3497, -71.0712]], angle: 16.3, through: [42.3513, -71.0783], block: [0.155, 0.088], street: 0.014, lot: 0.04, rows: 2, tall: [0.015, 0.024], fill: 0.98, tone: [0.15, 0.4] },
  // The South End.
  { outline: [[42.3468, -71.0712], [42.3442, -71.0825], [42.3392, -71.0812], [42.3355, -71.0765], [42.3402, -71.0662], [42.3445, -71.0648]], angle: 45, through: [42.343, -71.072], block: [0.13, 0.06], street: 0.012, lot: 0.03, rows: 2, tall: [0.013, 0.022], fill: 0.95, tone: [0.15, 0.4] },
  // Kenmore and the Fenway.
  { outline: [[42.3515, -71.0905], [42.3492, -71.0985], [42.3452, -71.1015], [42.344, -71.0975], [42.3462, -71.0918], [42.3482, -71.0905]], angle: 12, through: [42.348, -71.095], block: [0.1, 0.07], street: 0.014, lot: 0.04, rows: 2, tall: [0.02, 0.045], fill: 0.85, tone: [0.3, 0.6] },
  // Boston University, between Commonwealth Avenue and the river.
  { outline: [[42.3517, -71.0965], [42.3533, -71.106], [42.3538, -71.1185], [42.3508, -71.119], [42.3496, -71.106], [42.3483, -71.0965]], angle: 171, through: [42.3502, -71.106], block: [0.11, 0.075], street: 0.014, lot: 0.05, rows: 2, tall: [0.025, 0.06], fill: 0.85, tone: [0.4, 0.75] },
  // Northeastern and Symphony, along Huntington Avenue.
  { outline: [[42.3445, -71.0855], [42.3415, -71.0935], [42.3365, -71.0945], [42.3355, -71.089], [42.3385, -71.0835], [42.3428, -71.0832]], angle: 45, through: [42.3398, -71.0892], block: [0.12, 0.09], street: 0.016, lot: 0.06, rows: 2, tall: [0.02, 0.05], fill: 0.8, tone: [0.4, 0.75] },
  // The Longwood medical area and Mission Hill.
  { outline: [[42.344, -71.1015], [42.3385, -71.111], [42.331, -71.1045], [42.335, -71.095], [42.3385, -71.0985]], angle: 40, through: [42.337, -71.105], block: [0.1, 0.08], street: 0.014, lot: 0.05, rows: 2, tall: [0.025, 0.07], fill: 0.8, tone: [0.35, 0.7] },
  // Kendall Square.
  { outline: [[42.3665, -71.0885], [42.3652, -71.0782], [42.3628, -71.0782], [42.3605, -71.0865]], angle: 30, through: [42.3625, -71.086], block: [0.1, 0.08], street: 0.016, lot: 0.05, rows: 2, tall: [0.035, 0.085], fill: 0.9, tone: [0.45, 0.85] },
  // MIT, round the main group.
  { outline: [[42.3622, -71.0985], [42.3628, -71.0882], [42.3598, -71.0868], [42.3574, -71.0945], [42.3572, -71.099]], angle: 20, through: [42.3597, -71.0921], block: [0.12, 0.08], street: 0.016, lot: 0.06, rows: 2, tall: [0.02, 0.035], fill: 0.85, tone: [0.35, 0.65] },
  // East Cambridge.
  { outline: [[42.3725, -71.0835], [42.3718, -71.071], [42.3655, -71.0745], [42.366, -71.0835]], angle: 35, through: [42.369, -71.078], block: [0.09, 0.07], street: 0.014, lot: 0.04, rows: 2, tall: [0.015, 0.05], fill: 0.85, tone: [0.25, 0.55] },
  // Harvard Square and the river houses.
  { outline: [[42.3795, -71.1255], [42.3795, -71.1095], [42.3705, -71.1105], [42.3688, -71.1155], [42.3695, -71.125]], angle: 4, through: [42.3734, -71.1189], block: [0.1, 0.08], street: 0.012, lot: 0.04, rows: 2, tall: [0.014, 0.028], fill: 0.85, tone: [0.3, 0.6] },
  // The Seaport.
  { outline: [[42.3528, -71.0485], [42.35, -71.0345], [42.3445, -71.0395], [42.3468, -71.0505]], angle: 30, through: [42.35, -71.045], block: [0.11, 0.09], street: 0.016, lot: 0.05, rows: 2, tall: [0.03, 0.09], fill: 0.85, tone: [0.45, 0.85] },
  // Charlestown.
  { outline: [[42.3815, -71.071], [42.3805, -71.0565], [42.3745, -71.0585], [42.3742, -71.0678]], angle: 25, through: [42.378, -71.063], block: [0.07, 0.05], street: 0.01, lot: 0.025, rows: 2, tall: [0.01, 0.018], fill: 0.9, tone: [0.15, 0.4] },
]

/**
 * The buildings that make the city Boston, placed one by one: where, how wide and deep (km),
 * which way the width runs (degrees from east), how tall (km), and what kind.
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
  { at: [42.3497, -71.0768], size: [0.05, 0.04], angle: 16, tall: 0.03, tone: 0.45 },
  { at: [42.3492, -71.0782], size: [0.065, 0.06], angle: 16, tall: 0.022, tone: 0.4 },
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
  { at: [42.3575, -71.0605], size: [0.04, 0.035], angle: 32, tall: 0.12, tone: 0.7 },
  // The State House, its gold dome over the Common.
  { at: [42.3587, -71.0638], size: [0.07, 0.04], angle: 18, tall: 0.03, kind: KIND.gold, tone: 0.55 },
  // The Garden and the Museum of Science on the dam.
  { at: [42.3662, -71.0621], size: [0.11, 0.08], angle: 28, tall: 0.04, tone: 0.55 },
  { at: [42.3677, -71.071], size: [0.1, 0.04], angle: 70, tall: 0.025, tone: 0.5 },
  // MIT: the Great Dome over Killian Court, the main group round it, the Green Building, Stata.
  { at: [42.3598, -71.0922], size: [0.045, 0.06], angle: 20, tall: 0.036, kind: KIND.dome, tone: 0.75 },
  { at: [42.3604, -71.0945], size: [0.1, 0.028], angle: 20, tall: 0.028, tone: 0.55 },
  { at: [42.361, -71.0898], size: [0.1, 0.028], angle: 20, tall: 0.028, tone: 0.55 },
  { at: [42.3588, -71.0935], size: [0.025, 0.07], angle: 20, tall: 0.026, tone: 0.55 },
  { at: [42.3582, -71.0911], size: [0.025, 0.07], angle: 20, tall: 0.026, tone: 0.55 },
  { at: [42.3604, -71.0895], size: [0.03, 0.022], angle: 20, tall: 0.09, kind: KIND.tower, tone: 0.65 },
  { at: [42.3617, -71.0906], size: [0.07, 0.05], angle: 20, tall: 0.03, tone: 0.6 },
  { at: [42.3592, -71.0955], size: [0.05, 0.035], angle: 20, tall: 0.022, tone: 0.5 },
  // Kendall's tallest.
  { at: [42.3628, -71.084], size: [0.04, 0.04], angle: 30, tall: 0.09, kind: KIND.tower, tone: 0.8 },
  { at: [42.364, -71.081], size: [0.045, 0.035], angle: 30, tall: 0.08, tone: 0.75 },
  // Harvard: Memorial Church's spire and Widener in the Yard, the Yard's halls, the river houses' towers.
  { at: [42.3743, -71.1162], size: [0.03, 0.045], angle: 4, tall: 0.022, kind: KIND.spire, tone: 0.6 },
  { at: [42.3733, -71.1166], size: [0.06, 0.045], angle: 4, tall: 0.025, tone: 0.6 },
  { at: [42.3755, -71.1178], size: [0.06, 0.016], angle: 4, tall: 0.018, tone: 0.45 },
  { at: [42.3745, -71.1182], size: [0.016, 0.06], angle: 4, tall: 0.018, tone: 0.45 },
  { at: [42.3757, -71.1158], size: [0.05, 0.016], angle: 4, tall: 0.018, tone: 0.45 },
  { at: [42.3731, -71.1181], size: [0.016, 0.04], angle: 4, tall: 0.018, tone: 0.45 },
  { at: [42.3709, -71.1182], size: [0.08, 0.06], angle: 4, tall: 0.02, kind: KIND.spire, tone: 0.55 },
  { at: [42.3702, -71.1215], size: [0.07, 0.06], angle: 4, tall: 0.02, kind: KIND.spire, tone: 0.5 },
  { at: [42.3686, -71.1163], size: [0.07, 0.06], angle: 4, tall: 0.02, kind: KIND.spire, tone: 0.5 },
  { at: [42.3772, -71.1162], size: [0.08, 0.05], angle: 4, tall: 0.026, tone: 0.55 },
  // Boston University: Marsh Chapel and the law tower, the Center for Computing and Data
  // Sciences, Warren Towers, Myles Standish, and StuVi by the river.
  { at: [42.3505, -71.1068], size: [0.03, 0.04], angle: 171, tall: 0.03, kind: KIND.spire, tone: 0.55 },
  { at: [42.3509, -71.1079], size: [0.03, 0.03], angle: 171, tall: 0.08, kind: KIND.tower, tone: 0.7 },
  { at: [42.3497, -71.103], size: [0.034, 0.034], angle: 171, tall: 0.093, kind: KIND.tower, tone: 0.85 },
  { at: [42.3489, -71.1046], size: [0.025, 0.035], angle: 171, tall: 0.06, tone: 0.7 },
  { at: [42.3486, -71.1036], size: [0.025, 0.035], angle: 171, tall: 0.06, tone: 0.7 },
  { at: [42.3488, -71.0985], size: [0.04, 0.03], angle: 171, tall: 0.04, tone: 0.6 },
  { at: [42.3527, -71.1177], size: [0.035, 0.035], angle: 171, tall: 0.085, kind: KIND.tower, tone: 0.8 },
  { at: [42.3521, -71.1158], size: [0.03, 0.03], angle: 171, tall: 0.07, tone: 0.75 },
  { at: [42.3512, -71.1118], size: [0.06, 0.03], angle: 171, tall: 0.03, tone: 0.55 },
  // Kenmore: the Citgo sign over the square.
  { at: [42.3488, -71.0955], size: [0.04, 0.03], angle: 12, tall: 0.03, kind: KIND.sign, tone: 0.45 },
  // Northeastern: Snell Library, the Curry Student Center, ISEC and West Village; Symphony Hall; the MFA.
  { at: [42.3384, -71.0882], size: [0.06, 0.04], angle: 45, tall: 0.025, tone: 0.6 },
  { at: [42.3392, -71.0872], size: [0.05, 0.03], angle: 45, tall: 0.02, tone: 0.55 },
  { at: [42.3378, -71.0865], size: [0.06, 0.035], angle: 45, tall: 0.03, tone: 0.7 },
  { at: [42.3375, -71.0915], size: [0.035, 0.035], angle: 45, tall: 0.06, kind: KIND.tower, tone: 0.7 },
  { at: [42.3412, -71.0912], size: [0.035, 0.03], angle: 45, tall: 0.05, tone: 0.65 },
  { at: [42.3426, -71.0858], size: [0.06, 0.03], angle: 45, tall: 0.025, tone: 0.5 },
  { at: [42.3394, -71.094], size: [0.15, 0.07], angle: 45, tall: 0.025, tone: 0.5 },
  // The Seaport's towers.
  { at: [42.3505, -71.0445], size: [0.05, 0.04], angle: 30, tall: 0.1, kind: KIND.tower, tone: 0.8 },
]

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

type Grid = { cls: Uint8Array; district: Uint8Array; tone: Uint8Array }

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

/** A box's footprint on the plane: its four corners, anticlockwise from the back left. */
function corners(e: number, n: number, ax: number, ay: number, hw: number, hd: number): [number, number][] {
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

/** Whether a box's footprint falls only on open ground: its middle, its corners and the middles of its sides. */
function free(grid: Grid, e: number, n: number, ax: number, ay: number, hw: number, hd: number) {
  const bx = -ay
  const by = ax
  for (let u = -1; u <= 1; u++)
    for (let v = -1; v <= 1; v++) {
      const k = texelOf(e + ax * hw * u + bx * hd * v, n + ay * hw * u + by * hd * v)
      if (k < 0) return false
      const c = grid.cls[k]!
      if (c !== GROUND.land && c !== GROUND.block) return false
    }
  return true
}

/** The buildings as they are made, grown as needed. */
class Builder {
  data = new Float32Array(BUILDING_FLOATS * 4096)
  count = 0
  add(e: number, n: number, angle: number, hw: number, hd: number, tall: number, tone: number, kind: number, seed: number) {
    if ((this.count + 1) * BUILDING_FLOATS > this.data.length) {
      const grown = new Float32Array(this.data.length * 2)
      grown.set(this.data)
      this.data = grown
    }
    const o = this.count++ * BUILDING_FLOATS
    const a = (angle * Math.PI) / 180
    this.data[o] = e
    this.data[o + 1] = n
    this.data[o + 2] = Math.cos(a)
    this.data[o + 3] = Math.sin(a)
    this.data[o + 4] = hw
    this.data[o + 5] = hd
    this.data[o + 6] = tall
    this.data[o + 7] = tone
    this.data[o + 8] = kind
    this.data[o + 9] = seed
  }
}

/** Stamps a building's footprint into the grid as roof, its tone with it. */
function stamp(grid: Grid, e: number, n: number, angle: number, hw: number, hd: number, tone: number) {
  const a = (angle * Math.PI) / 180
  const points = corners(e, n, Math.cos(a), Math.sin(a), hw, hd)
  const reach = Math.hypot(hw, hd)
  const { i0, i1, j0, j1 } = texelBox(e - reach, n - reach, e + reach, n + reach)
  const t = Math.round(tone * 255)
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      if (!inside(points, centreE(i), centreN(j))) continue
      const k = j * SIZE + i
      grid.cls[k] = GROUND.roof
      grid.tone[k] = t
    }
}

/** How tall a generic building is, km, where it stands: lower the further out from the middle. */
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
      out[1] = 0.1 + 0.08 * grain
      out[2] = 0.2 + 0.08 * noise2(e * 30, n * 30, 9)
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
      c = cool(0.13 + 0.03 * noise2(e * 20, n * 20, 13))
      break
    case GROUND.avenue:
      c = cool(0.4)
      out[0] = c[0]!
      out[1] = c[1]! + 0.12
      out[2] = c[2]!
      return
    case GROUND.road:
    case GROUND.bridge:
      c = cool(0.48)
      out[0] = c[0]!
      out[1] = c[1]! + 0.16
      out[2] = c[2]!
      return
    case GROUND.roof: {
      // A roof from above, and what light its windows give the street round it.
      c = cool(0.24 + 0.2 * (tone / 255))
      break
    }
    case GROUND.block:
      c = cool(0.04)
      break
    default: {
      // Beyond the buildings: low roofs and streets, a scatter of lit windows among them.
      const core = e > CORE.west && e < CORE.east && n > CORE.south && n < CORE.north
      const lit = !core && grain < 0.05 * outskirts(e, n) ? 0.32 : 0
      c = cool(0.05 + 0.04 * noise2(e * 6, n * 6, 11) + lit)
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
  const grid: Grid = { cls: new Uint8Array(SIZE * SIZE), district: new Uint8Array(SIZE * SIZE), tone: new Uint8Array(SIZE * SIZE) }
  const { cls } = grid

  // Water first: the harbor and the bay, the river, the channel and the ponds.
  const sea = seaOf(MAP.half, MAP.texel)
  for (let k = 0; k < sea.length; k++) if (sea[k]) cls[k] = GROUND.water
  fillLine(cls, CHARLES.map(([lat, lon]) => P([lat, lon])), CHARLES.map(([, , wide]) => wide), GROUND.water, always)
  fillLine(cls, path(CHANNEL), 0.06, GROUND.water, always)

  // The parks, the Esplanade along the river, and the ponds in them.
  for (const park of PARKS) fillPolygon(cls, path(park), GROUND.park, onLand)
  fillLine(cls, path(ESPLANADE), 0.075, GROUND.park, onLand)
  for (const [lat, lon, r] of PONDS) {
    const [e, n] = P([lat, lon])
    fillDisc(cls, e, n, r, GROUND.water, always)
  }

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

  // The districts, each over its own grid.
  const outlines = DISTRICTS.map((district) => path(district.outline))
  outlines.forEach((outline, d) => fillPolygon(grid.district, outline, d + 1, (was) => was === 0))

  // The streets: each district's grid, and past them a grid of their own that turns slowly from
  // place to place, so the outskirts' streets curve.
  const grids = DISTRICTS.map((district) => {
    const a = (district.angle * Math.PI) / 180
    const [e, n] = P(district.through)
    return { c: Math.cos(a), s: Math.sin(a), e, n, along: district.block[0], across: district.block[1], street: district.street }
  })
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const k = j * SIZE + i
      if (cls[k] !== GROUND.land) continue
      const e = centreE(i)
      const n = centreN(j)
      const d = grid.district[k]!
      let u: number
      let v: number
      let along: number
      let across: number
      let street: number
      if (d > 0) {
        const g = grids[d - 1]!
        u = (e - g.e) * g.c + (n - g.n) * g.s
        v = -(e - g.e) * g.s + (n - g.n) * g.c
        along = g.along
        across = g.across
        street = g.street
      } else {
        const a = 0.9 * (noise2(e / 2.2, n / 2.2, 21) - 0.5) + 0.35
        u = e * Math.cos(a) + n * Math.sin(a)
        v = -e * Math.sin(a) + n * Math.cos(a)
        along = 0.12
        across = 0.1
        street = 0.0125
      }
      const pu = ((u % along) + along) % along
      const pv = ((v % across) + across) % across
      if (pu < street || pv < street) cls[k] = GROUND.street
      else if (d > 0) cls[k] = GROUND.block
    }

  // The avenues and highways over the grids, and the bridges over the river.
  for (const avenue of AVENUES) fillLine(cls, path(avenue), 0.022, GROUND.avenue, onLand)
  // Commonwealth Avenue's mall down its middle through Back Bay.
  fillLine(cls, path([[42.3523, -71.0712], [42.3487, -71.0878], [42.3485, -71.0905]]), 0.05, GROUND.avenue, onLand)
  fillLine(cls, path([[42.3523, -71.0712], [42.3487, -71.0878], [42.3485, -71.0905]]), 0.022, GROUND.park, onLand)
  for (const road of ROADS) fillLine(cls, path(road), 0.03, GROUND.road, onLand)
  for (const [from, to, wide] of BRIDGES) fillLine(cls, [P(from), P(to)], wide, GROUND.bridge, always)

  // The buildings: the landmarks first, then each district's lots, then the core's outskirts.
  const builder = new Builder()
  LANDMARKS.forEach((landmark, index) => {
    const [e, n] = P(landmark.at)
    const tone = landmark.tone ?? 0.5
    builder.add(e, n, landmark.angle, landmark.size[0] / 2, landmark.size[1] / 2, landmark.tall, tone, landmark.kind ?? KIND.plain, hash3(index, 1, 77))
    stamp(grid, e, n, landmark.angle, landmark.size[0] / 2, landmark.size[1] / 2, tone)
  })
  DISTRICTS.forEach((district, d) => {
    const g = grids[d]!
    const outline = outlines[d]!
    // The district's box in its own grid's terms.
    let u0 = Infinity
    let u1 = -Infinity
    let v0 = Infinity
    let v1 = -Infinity
    for (const [e, n] of outline) {
      const u = (e - g.e) * g.c + (n - g.n) * g.s
      const v = -(e - g.e) * g.s + (n - g.n) * g.c
      u0 = Math.min(u0, u)
      u1 = Math.max(u1, u)
      v0 = Math.min(v0, v)
      v1 = Math.max(v1, v)
    }
    const [along, across] = district.block
    const lots = Math.max(1, Math.round((along - district.street) / district.lot))
    const lotLength = (along - district.street) / lots
    const rowDepth = (across - district.street) / district.rows
    for (let bi = Math.floor(u0 / along); bi <= Math.ceil(u1 / along); bi++)
      for (let bj = Math.floor(v0 / across); bj <= Math.ceil(v1 / across); bj++)
        for (let l = 0; l < lots; l++)
          for (let row = 0; row < district.rows; row++) {
            const seed = hash3(bi * 31 + l, bj * 7 + row, d + 101)
            if (seed > district.fill) continue
            const u = bi * along + district.street + (l + 0.5) * lotLength
            const v = bj * across + district.street + (row + 0.5) * rowDepth
            const e = g.e + u * g.c - v * g.s
            const n = g.n + u * g.s + v * g.c
            if (!inside(outline, e, n)) continue
            const shrink = 0.86 + 0.1 * hash3(bi, bj, l + 7)
            const hw = (lotLength / 2) * shrink
            const hd = (rowDepth / 2) * (0.82 + 0.12 * hash3(bj, bi, row + 9))
            if (!free(grid, e, n, g.c, g.s, hw, hd)) continue
            const [lo, hi] = district.tall
            const tallness = hash3(bi + l, bj + row, d + 303)
            const tall = lo + (hi - lo) * tallness * tallness
            const [tl, th] = district.tone
            const tone = tl + (th - tl) * hash3(l, row, bi * 13 + bj)
            builder.add(e, n, district.angle, hw, hd, tall, tone, tall > 0.1 ? KIND.tower : KIND.plain, seed)
            stamp(grid, e, n, district.angle, hw, hd, tone)
          }
  })
  // The outskirts within the core: houses and low blocks along the curving streets.
  const step = 0.032
  for (let n = CORE.south; n < CORE.north; n += step)
    for (let e = CORE.west; e < CORE.east; e += step) {
      const ix = Math.round(e / step)
      const iy = Math.round(n / step)
      const h = hash3(ix, iy, 404)
      const ce = e + (hash3(ix, iy, 405) - 0.5) * step * 0.4
      const cn = n + (hash3(ix, iy, 406) - 0.5) * step * 0.4
      const k = texelOf(ce, cn)
      if (k < 0 || cls[k] !== GROUND.land || grid.district[k] !== 0) continue
      if (h > 0.9 * outskirts(ce, cn)) continue
      const a = 0.9 * (noise2(ce / 2.2, cn / 2.2, 21) - 0.5) + 0.35
      const angle = (a * 180) / Math.PI
      const hw = 0.009 + 0.01 * hash3(ix, iy, 407)
      const hd = 0.008 + 0.006 * hash3(ix, iy, 408)
      if (!free(grid, ce, cn, Math.cos(a), Math.sin(a), hw, hd)) continue
      const tall = (0.008 + 0.012 * hash3(ix, iy, 409) ** 2) * (0.6 + 0.4 * outskirts(ce, cn))
      const tone = 0.1 + 0.3 * hash3(ix, iy, 410)
      builder.add(ce, cn, angle, hw, hd, tall, tone, KIND.plain, h)
      stamp(grid, ce, cn, angle, hw, hd, tone)
    }

  // The marks: streetlights down the avenues and the bridges, glints on the river and the harbor,
  // and the ballpark's lights.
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
  AVENUES.forEach((avenue, a) => lampAlong(path(avenue), 0.045, a + 1))
  // Storrow Drive and Memorial Drive trace the river's banks in lights.
  ROADS.forEach((road, r) => lampAlong(path(road), 0.035, r + 30))
  BRIDGES.forEach(([from, to], b) => lampAlong([P(from), P(to)], 0.03, b + 50))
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
