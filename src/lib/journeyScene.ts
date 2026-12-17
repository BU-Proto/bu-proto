// The journey, live: a record like the one the Voyagers carry, told in four stages as the section
// scrolls, printed in the field's own cells (dither-field/printLayer) like the hero, the planet and
// the dawn under the ask.
//
// Show up: your piece, a blank record, dark and glassy, comes up out of the night over the Earth's
// lit edge, tilted back, as if it had just turned toward us. Team up: a gold ring sweeps in round it,
// and the others' pieces are cut into it one after another, each a drawing from the Voyager record's
// cover (lib/goldenRecord): how to play it, how to make pictures of it, the hydrogen clock. Build: it
// turns to face us, and week by week the pulsar map is cut, a few lines at a time, out from the Sun;
// when it's done a light crosses it. Ship: light runs in from every drawing to the record's middle,
// the ring swings level round it, and the Proto mark (read off its own file) is struck there: it
// flashes white and settles gold, a ring of light runs out over the cut lines, the ring's light runs
// once round, fast, and the sun comes up over the Earth's edge. Build and Ship are played on the clock once the story reaches them, so
// they are seen whole however fast the page was scrolled. The ring goes round all the while, a light
// riding it.
//
// The record and the Earth are light, painted into light images only when what they show changes;
// every line cut into the record, its rim, the ring and the sparks are single cells, a cell wide,
// laid on the field's lattice, so they stay sharp however small. Nothing is printed at all while
// nothing moves, and the ring's light is printed again only when it has moved a cell.
// Pure drawing: JourneyScene.tsx and JoinPiece.tsx run it.

import { BRAND } from '../content/site.ts'
import { BLUE_STEPS, blueShare, cellHash, inkIndex } from '../dither-field/dither.ts'
import { createPrintLayer, ORDERED_CLEAR, printCellUnder, type FieldDensity, type LightImage, type PrintGeometry } from '../dither-field/printLayer.ts'
import { cool, warm } from '../dither-field/shapes.ts'
import { DRAWING, DRAWINGS, engrave, MARK_SPAN, markAt, PULSAR_LINES, PULSAR_SUN, readMark, type Engraving, type Mark } from './goldenRecord.ts'
import { lightImage } from './travellerLight.ts'

export interface JourneyOptions {
  /** Reduced motion: whole stages only, each one a still picture. */
  still: boolean
  /**
   * The page's field, so the scene's cells are the field's on any screen (Layout's
   * watchFieldGeometry): called with a listener, returns a function to stop.
   */
  watchField?: (listener: (field: FieldDensity) => void) => () => void
}

export interface JourneyScene {
  /** Fits the canvas to its box, and lays the scene out again for the new size. */
  resize(): void
  /** Draws the frame at `now` (ms). */
  frame(now: number): void
  /** Your piece arrives. */
  begin(): void
  /** Back to the start at once, a new piece arriving: for the story going round again on its own. */
  restart(): void
  /** Where the story is, 0–3: whole numbers are the stages, in between a change under way. */
  story(at: number): void
  /**
   * For a page where answers bring the pieces in (the join form) instead of the story: how many of
   * the others are in, 0–3, each cut into the record in its turn; how far Build may run once they
   * all are, 0–1 (part way, the pulsar map is part cut); and whether it's `set` to go, the last
   * answer in, which sets the finished record off once: a light runs round its rim, it sparks and
   * hops, and its rim lights again now and then while it waits. The story still tells Ship.
   */
  fill(pieces: number, built: number, set?: boolean): void
  /** The pointer at (x, y) in CSS pixels from the canvas's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
  /** A press: sparks where it landed, and on the record, a ring of light running out over its lines. */
  tap(x: number, y: number): void
  /** Lets go of the print layer and stops listening to the field. */
  destroy(): void
}

export const STAGES = 4

/**
 * The scene's proportions, as shares of the art's square (the largest square the canvas holds),
 * but where said otherwise: the record's radius and how far its middle sits above the art's; the
 * ring's radius, in the record's radii; the record's thickness, in its radii (the sliver of its
 * edge seen while it's tilted); and the Earth's radius and how far under the art's middle the top
 * of its limb is.
 */
export const LAYOUT = {
  disc: 0.3,
  discRise: 0.05,
  ring: 1.36,
  thickness: 0.035,
  earth: 1.15,
  limb: 0.08,
} as const

/**
 * How the record and the ring are turned, in degrees: tipped back (pitch, 0 faces us), turned in
 * the screen's plane (roll, clockwise), and turned about its upright (yaw). The record arrives from
 * nearly edge on and a little lower (`rise`, of the art), rests tipped back, comes round a little as
 * the team gathers, and faces us once it's built. The ring rests steeply tipped and turned; Ship
 * swings it level, round the mark.
 */
const POSE = {
  arriving: { pitch: 80, roll: -24, yaw: 0, rise: 0.09 },
  shown: { pitch: 62, roll: -13, yaw: 0 },
  teamed: { pitch: 55, roll: -9, yaw: 0 },
  facing: { pitch: 14, roll: -4, yaw: -7 },
} as const
const RING_POSE = {
  swept: { pitch: 73, roll: -17 },
  level: { pitch: 76, roll: -5 },
} as const
/** How far the record leans toward the pointer over it (degrees), and how quickly it follows (per s). */
const LEAN = { most: 8, rate: 7 } as const

/** How long your record takes to arrive (s). */
const ARRIVE_S = 1.6
/**
 * Team up, scrubbed by the scroll: where in it (0–1) the ring sweeps in, and each of the others'
 * drawings is cut, from and to; they overlap, so the three read as one wave. However fast the story
 * gets through it (a click, the story going on by itself), it takes `least` seconds at the least,
 * so the drawings are seen being cut; going back, a third of that. Under fill(), how long each
 * takes to come in (s), and how far in one must be before the next starts.
 */
const TEAM = {
  ring: [0, 0.42],
  drawings: [
    [0.08, 0.5],
    [0.3, 0.77],
    [0.55, 1],
  ],
  fillEach: 1.4,
  least: 2.2,
  fillAfter: 0.3,
} as const

/**
 * Build's timing, in seconds from when the story gets to it: the record turns to face us; the
 * pulsar map is cut from the start of the first week, a week at a time, its fifteen lines shared
 * over the weeks, each line a quick cut out from the Sun, a few in a week just apart, then a rest;
 * once it's cut a light crosses the record.
 */
const TURN_S = 1.2
export const BUILD_START = 0.45
const BUILD_WEEKS = 6
const BUILD_WEEK = 0.42
const BUILD_CUT = 0.24
const BUILD_STAGGER = 0.06
export const BUILD_END = BUILD_START + BUILD_WEEKS * BUILD_WEEK
const BUILD_SHEEN = 1.1
const BUILD_FULL = BUILD_END + BUILD_SHEEN

/**
 * Ship's timing, in seconds from when the story gets to it: light runs in from the drawings to the
 * middle over `gather`; the ring swings level over `swing`; the mark's outline is cut from `cut`,
 * and it's struck at `strike`: it flashes and settles over `settle`, when it has landed. Going
 * back, it runs out three times as fast.
 */
const SHIP = { gather: 0.75, swing: 1.3, cut: 0.4, strike: 0.85, settle: 0.7 } as const
const SHIP_LAND = SHIP.strike + SHIP.settle

/**
 * Once it has landed (seconds after): how long the sun takes to come up, and the light that crosses
 * the record now and then: when first, how often, and how long it takes to cross.
 */
const SUNRISE_S = 1.6
const SHEEN_AT = 1.6
const SHEEN_EVERY = 6
const SHEEN_S = 1.4
/**
 * The crossing light: how wide its band is, across the record (in its radii). It catches the gold:
 * the record's lines and rim light white in its middle and yellow either side as it passes. It
 * crosses aslant, from the record's top right to its foot's left (see slant).
 */
const SHEEN = { width: 0.3 } as const
/** How far (u, v) on the record is along the crossing light's way, in its radii. */
const slant = (u: number, v: number) => (u - v) * Math.SQRT1_2

/** How long the ring's light takes to go round (s), and how long a light takes to run round the rim. */
const ORBIT_S = 36
const RIM_S = 0.9
/**
 * The ring: how much wider it is as it starts to sweep in (of its radius); where round it its light
 * starts (radians); how long the light is, and its trail (radians round the ring); how much of its
 * far side shows, at the very back; and how much of it shows through the record's glass behind it.
 */
const RING = { wider: 0.3, from: -0.6, light: 0.05, trail: 0.6, far: 0.75, through: 0.28 } as const
/**
 * Printed on the CPU, where a frame costs more, the ring's light is printed again only once it has
 * moved this many cells, not each one.
 */
const ORBIT_CPU_STRIDE = 2
/**
 * The lines cut in the record: how much of its drawing a cut's white-hot front is (yellow behind
 * its first part, white), how near the pointer (in the record's radii) the lines catch its light,
 * and the radius of the small circle in the record's middle.
 */
const LINES = { hot: 0.035, glint: 0.22, hole: 0.035 } as const
/** A press's ring of light: how fast it runs out (art per s), how wide it is (of the art), and how long it lasts (s). */
const RIPPLE = { speed: 0.65, width: 0.05, life: 1.1 } as const

/**
 * Set to go (the join form's last answer): how long its hop lasts and how high it hops (of the
 * art), and how often its rim lights again while it waits to be sent.
 */
const SET_HOP_S = 0.5
const SET_HOP = 0.025
const SET_AGAIN_S = 2.8

/**
 * The record's light, on the cool ramp: its glass at `base`, lifted by up to `sheen` where the light
 * catches it (round `highlight`, in its own u, v, as far as `spread`), and toward its rim by up to
 * `rim`; the Earth's light shows through it at `through` of its strength; and as the mark is
 * struck, a pulse of up to `pulse` goes out through it from the middle.
 */
const DISC = { base: 0.12, sheen: 0.3, highlight: [-0.45, -0.55], spread: 0.55, rim: 0.1, through: 0.8, pulse: 0.45 } as const
/**
 * The Earth: its lit limb falls off round it with angle from the top (radians, as a bell's width),
 * its bright edge and the glow over it fade out over these shares of the art, and its night side
 * shows faintly under the edge, down to `depth` of the art under its top (past there it's too faint
 * to print a cell, so it isn't painted at all); all of it fades out over `sides` of the art before
 * the art's sides, and over `foot` before its foot.
 */
const EARTH = { spread: 0.33, edge: 0.92, edgeFade: 0.008, glow: 0.42, glowFade: 0.045, inner: 0.5, innerFade: 0.02, night: 0.12, nightFade: 0.16, depth: 0.3, sides: 0.14, foot: 0.16 } as const
/**
 * The sun coming up over the Earth's edge at Ship: where along the edge, off the art's middle (of
 * the art); its core, how far it spreads along the edge and up off it; the flare it throws along the
 * edge either way, and how high that stands; all in shares of the art; and how strong it is.
 */
const SUN = { at: -0.33, core: 0.03, coreHeight: 0.022, flare: 0.2, flareHeight: 0.007, flareShare: 0.55, strength: 1 } as const
/**
 * The mark: its red and green (full, so it prints gold, yellow or white, never red), how far it's
 * lifted to white as it's struck, and how much blue it takes at its foot and where it catches the
 * light toward its top left: yellow, whitening toward the light, like the site's own white mark,
 * over the gold lines round it.
 */
const MARK = { gold: [1, 1] as const, flash: 0.85, blue: [0.42, 0.95] as const } as const

/**
 * How strong the sun's light is `along` the Earth's edge from it and `above` the edge (shares of
 * the art; under the edge, negative, it's hidden), its core and its flare along the edge.
 */
function sunlight(along: number, above: number) {
  if (above < 0) return 0
  const core = (along / SUN.core) ** 2 + (above / SUN.coreHeight) ** 2
  const flare = (along / SUN.flare) ** 2 + above / SUN.flareHeight
  return SUN.strength * (Math.exp(-core) + SUN.flareShare * Math.exp(-flare))
}

/** The ramps, read off once at this many points, so painting never makes a new light. */
const STEPS = 96
const rampTable = (ramp: (amount: number) => readonly number[]) => Float32Array.from({ length: STEPS * 3 }, (_, k) => ramp(Math.floor(k / 3) / (STEPS - 1))[k % 3]!)
const COOL = rampTable(cool)
const WARM = rampTable(warm)
const WHITE = [0.985, 0.91, 0.95] as const

/** The inks single cells are set in. */
const INK = {
  white: inkIndex('white'),
  yellow: inkIndex('yellow'),
  gold: inkIndex('gold'),
  cyan: inkIndex('cyan'),
  shoal: inkIndex('shoal'),
  rose: inkIndex('rose'),
} as const
/** A spark's ink: mostly gold and white, now and then the cool ramp's cyan. */
const SPARK_INKS = [INK.gold, INK.gold, INK.yellow, INK.white, INK.white, INK.cyan] as const
/** The inks the set record's sparks come in: the warm accent and the cool ramp. */
const SET_INKS = [INK.gold, INK.cyan, INK.rose] as const

/**
 * Sampling: the record's and the Earth's light about `cells` of the field's cells apart (the print
 * reads the light smoothly between points), never more than `disc` or `earth` points a side; the
 * lines a little under a cell apart (`line`, in cells), so every cell under a line is set.
 */
const SAMPLING = { cells: 1.6, disc: 200, earth: 240, line: 0.7 } as const
/** A spark drawn in leaves a trail of this many cells, each this much of its life behind the one before. */
const TRAIL = { cells: 3, step: 0.035 } as const
/**
 * The most sparks alive at once, and the most single cells a frame sets: under the record (the
 * Earth's edge), cut into it (its lines and rim), and on the move over it (the ring and the sparks).
 */
const MAX_SPARKS = 260
const MAX_UNDER = 6000
const MAX_ETCHED = 24000
const MAX_MOVING = 8000

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const ease = (q: number) => {
  const x = clamp01(q)
  return x * x * (3 - 2 * x)
}
const mix = (a: number, b: number, q: number) => a + (b - a) * q
const RADIANS = Math.PI / 180

/** The week a line of the pulsar map is cut in, and the first line of that week. */
const weekOf = (line: number) => Math.floor((line * BUILD_WEEKS) / PULSAR_LINES)
const firstOf = (week: number) => Math.ceil((week * PULSAR_LINES) / BUILD_WEEKS)

/** How far a line of the pulsar map (0 the line to the galaxy's middle, then the pulsars) is cut, 0–1, `buildT` seconds into Build. */
export function pulsarCut(buildT: number, line: number): number {
  const week = weekOf(line)
  const start = BUILD_START + week * BUILD_WEEK + (line - firstOf(week)) * BUILD_STAGGER
  return ease((buildT - start) / BUILD_CUT)
}

/**
 * A pose, as the record's (or the ring's) own axes seen on the screen: where its across (a) and its
 * down (b) point, x and y on the screen and z toward us. Turned by `yaw` about its upright, then
 * tipped back by `pitch`, then turned by `roll` in the screen's plane.
 */
interface Pose {
  ax: number
  ay: number
  az: number
  bx: number
  by: number
  bz: number
}
function orient(out: Pose, pitch: number, roll: number, yaw: number) {
  const cp = Math.cos(pitch * RADIANS)
  const sp = Math.sin(pitch * RADIANS)
  const cr = Math.cos(roll * RADIANS)
  const sr = Math.sin(roll * RADIANS)
  const cy = Math.cos(yaw * RADIANS)
  const sy = Math.sin(yaw * RADIANS)
  // Across: yaw turns it to (cos, 0, -sin); the tip back moves its depth into the screen's down; the roll turns it.
  const ay = sy * sp
  const az = -sy * cp
  out.ax = cy * cr - ay * sr
  out.ay = cy * sr + ay * cr
  out.az = az
  // Down: (0, 1, 0), untouched by the yaw, tipped back and turned.
  out.bx = -cp * sr
  out.by = cp * cr
  out.bz = sp
  return out
}

/** Lays a picture over a box, its points tiling it exactly, as near `step` apart as `most` a side allows. */
function fitBox(image: LightImage, x: number, y: number, width: number, height: number, step: number, most: number) {
  const scale = Math.max(step, width / most, height / most)
  image.width = Math.max(1, Math.ceil(width / scale))
  image.height = Math.max(1, Math.ceil(height / scale))
  image.x = x
  image.y = y
  image.scale = scale
}

/** A light image's light read smoothly at (x, y) on the canvas into `out`, none outside it. */
function readImage(image: LightImage, x: number, y: number, out: Float32Array) {
  const gx = (x - image.x) / image.scale - 0.5
  const gy = (y - image.y) / image.scale - 0.5
  const { width, height, data } = image
  if (gx < 0 || gy < 0 || gx >= width - 1 || gy >= height - 1) {
    out.fill(0)
    return
  }
  const i = Math.floor(gx)
  const j = Math.floor(gy)
  const fx = gx - i
  const fy = gy - j
  const a = (j * width + i) * 4
  const b = a + 4
  const d = a + width * 4
  const e = d + 4
  for (let c = 0; c < 3; c++) {
    const top = data[a + c]! + (data[b + c]! - data[a + c]!) * fx
    out[c] = top + (data[d + c]! + (data[e + c]! - data[d + c]!) * fx - top) * fy
  }
}

/** A ramp's light at `amount` (0–1) from its table into `out` at `o`. */
function rampAt(table: Float32Array, amount: number, out: Float32Array, o: number) {
  const k = Math.round(clamp01(amount) * (STEPS - 1)) * 3
  out[o] = table[k]!
  out[o + 1] = table[k + 1]!
  out[o + 2] = table[k + 2]!
}

/**
 * Two lights on the same spot, as dither-field's `lit`: the stronger of each, and where red meets
 * blue at its full step, green with them, so the two make white and not magenta. Into `out` at `o`.
 */
function litInto(out: Float32Array, o: number, r: number, g: number, b: number) {
  const red = Math.max(out[o]!, r)
  const blue = Math.max(out[o + 2]!, b)
  out[o] = red
  out[o + 1] = Math.max(out[o + 1]!, g, Math.min(red, blueShare(blue, BLUE_STEPS)))
  out[o + 2] = blue
}

/**
 * Single cells set together, kept from frame to frame where they can be: the list (three numbers a
 * cell, as the print layer takes them), how many there are and the most there can be, what they
 * were set from and the lattice they were set on, and what they'd be set from this frame.
 */
interface CellList {
  data: Int32Array
  count: number
  max: number
  key: Float64Array
  next: Float64Array
  on: PrintGeometry | null
}
/**
 * How many numbers the record's lines and rim are set from: how far each drawing is cut, then its
 * pose and place, how far it has arrived, the mark, the crossing light and the pointer (see render).
 */
const ETCHED_KEY = DRAWINGS + 14

/** What the record shows this frame: its glass is painted again only when its cover or the mark changes. */
interface DiscLook {
  /** How much of it is printed, 0–1 (an even dither as it arrives). */
  cover: number
  /** The crossing light, on its lines and rim: where its middle is across the record, in its radii (far off when there's none). */
  sheen: number
  /** How much of the mark is lit, 0–1, and how far it's lifted to white. */
  mark: number
  flash: number
}

export function createJourneyScene(canvas: HTMLCanvasElement, options: JourneyOptions): JourneyScene | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const ctx = context
  const { still } = options
  const layer = createPrintLayer()

  /** The canvas in CSS px, its density, and the field's cell in CSS px. */
  const size = { width: 0, height: 0, dpr: 1, grain: 1.5 }
  /** The art's square: its middle and side; the record's radius; the Earth's middle and radius. */
  const layout = { cx: 0, cy: 0, art: 0, r: 0, earthX: 0, earthY: 0, earthR: 0 }

  /** The cover's drawings, cut into points for the record's size (made again when it changes), and the step they were cut at. */
  let lines: Engraving | null = null
  let linesFor = 0
  /**
   * The Proto mark's file once it's fetched; the mark read off it, its outline cut into points
   * (null until then, or if it can't be read); and the step it was cut at.
   */
  let markText: string | null = null
  let mark: Mark | null = null
  let markFor = Number.NaN
  void fetch(BRAND.seal)
    .then((response) => (response.ok ? response.text() : null))
    .then((text) => {
      markText = text
      markFor = Number.NaN
      state.dirty = true
      if (still) render()
    })
    .catch(() => undefined)

  const earth = { image: lightImage(SAMPLING.earth * SAMPLING.earth), key: new Float64Array(3).fill(Number.NaN) }
  const disc = { image: lightImage(SAMPLING.disc * SAMPLING.disc), key: new Float64Array(10).fill(Number.NaN) }
  /** What the record would be painted with this frame, against what it was (disc.key). */
  const discKey = new Float64Array(10)
  // Single cells, in three lists: the Earth's edge and the record's lines and rim are kept from
  // frame to frame and set again only when what they show changes (keyed by what they're set
  // from); the ring and the sparks are set afresh each frame.
  const under: CellList = { data: new Int32Array(MAX_UNDER * 3), count: 0, max: MAX_UNDER, key: new Float64Array(3), next: new Float64Array(3), on: null }
  const etched: CellList = { data: new Int32Array(MAX_ETCHED * 3), count: 0, max: MAX_ETCHED, key: new Float64Array(ETCHED_KEY), next: new Float64Array(ETCHED_KEY), on: null }
  const moving: CellList = { data: new Int32Array(MAX_MOVING * 3), count: 0, max: MAX_MOVING, key: new Float64Array(0), next: new Float64Array(0), on: null }
  const cellAt = new Int32Array(2)
  const shade = new Float32Array(3)
  const pose: Pose = { ax: 1, ay: 0, az: 0, bx: 0, by: 1, bz: 0 }
  const ringPose: Pose = { ax: 1, ay: 0, az: 0, bx: 0, by: 1, bz: 0 }
  /** Where the record's middle is on the canvas this frame, and how far each of its drawings is cut, 0–1. */
  const place = { x: 0, y: 0 }
  const cut = new Float32Array(DRAWINGS)
  const look: DiscLook = { cover: 1, sheen: -9, mark: 0, flash: 0 }

  const state = {
    target: 0,
    at: 0,
    t: 0,
    last: 0,
    begun: still,
    beganAt: -10,
    /** Whether the next frame must be printed even if nothing moved, and whether the lattice must be found again first. */
    dirty: true,
    refit: true,
    /** Until when something is on the move, so frames are printed (s). */
    busyUntil: 0,
    /** The pointer over the record, -1–1 each way from its middle, or null; and how far it leans to it. */
    pointer: null as { x: number; y: number } | null,
    lean: { x: 0, y: 0 },
    /** Set by fill(): what's been answered, in place of the story's say on Team up and Build. */
    fill: null as { pieces: number; built: number; set: boolean } | null,
    /** When the finished record was set off (-10 before), and when its rim last lit while it waits. */
    setAt: -10,
    setLit: -10,
    /** Under fill(), how far each of the others' drawings has come in, 0–1 (the first is yours, always in). */
    came: [1, 0, 0, 0],
    /** How far through Team up the picture is, 0–1: the story's place, at no more than TEAM.least's pace. */
    team: 0,
    /** How far through Build's telling it is, in seconds (see BUILD_START and the rest). */
    buildT: 0,
    /** Which week of Build it was in last frame, for the sparks a week's cut throws. */
    buildWeek: -1,
    /** How far through Ship's telling it is, in seconds (see SHIP), and when it landed, or -1 before. */
    shipT: 0,
    landAt: -1,
    /** Whether Ship's light has been sent in from the drawings, and the mark struck. */
    gathered: false,
    struck: false,
    /** Where the ring's light was last printed, in cells round the ring, so it prints again only once it has moved one. */
    orbitCell: Number.NaN,
    /** A light running round the rim: when, and from which angle; a press's ring of light: when, and where. */
    rimAt: -10,
    rimFrom: 0,
    rippleAt: -10,
    rippleX: 0,
    rippleY: 0,
  }

  const sparks = {
    x: new Float32Array(MAX_SPARKS),
    y: new Float32Array(MAX_SPARKS),
    dx: new Float32Array(MAX_SPARKS),
    dy: new Float32Array(MAX_SPARKS),
    t: new Float32Array(MAX_SPARKS).fill(-10),
    life: new Float32Array(MAX_SPARKS),
    ink: new Uint8Array(MAX_SPARKS),
    /** Whether it's drawn in to where it's going, quickening, rather than thrown out, slowing. */
    inward: new Uint8Array(MAX_SPARKS),
    next: 0,
  }

  /** Keeps frames coming for `seconds` more. */
  const busy = (seconds: number) => {
    state.busyUntil = Math.max(state.busyUntil, state.t + seconds)
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = window.devicePixelRatio || 1
    const pixelWidth = Math.round(width * size.dpr)
    const pixelHeight = Math.round(height * size.dpr)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    // The art's square, the largest the canvas holds, in its middle.
    const art = Math.min(width, height)
    layout.cx = width / 2
    layout.cy = height / 2
    layout.art = art
    layout.r = art * LAYOUT.disc
    layout.earthR = art * LAYOUT.earth
    layout.earthX = layout.cx
    layout.earthY = layout.cy + art * LAYOUT.limb + layout.earthR
    earth.key.fill(Number.NaN)
    disc.key.fill(Number.NaN)
    state.dirty = true
    state.refit = true
    // Drawn again at once: sizing the canvas clears it.
    render()
  }

  /** The drawings and the mark cut into points a little under a cell apart on the record as big as it is now. */
  function cutLines() {
    const step = (size.grain * SAMPLING.line) / Math.max(1, layout.r)
    if (!lines || linesFor !== step) {
      lines = engrave(step)
      linesFor = step
    }
    if (markText && markFor !== step) {
      mark = readMark(markText, step)
      markFor = step
    }
  }

  /**
   * Paints the Earth under the record: its limb lit from behind, brightest at the top and falling
   * off round it, a bright edge with a glow over it, its night side faint under the edge, fading
   * out before the art's sides and foot; and at Ship the sun coming up over its edge.
   */
  function paintEarth(sun: number) {
    const { image } = earth
    const { cx, cy, art, earthX, earthY, earthR } = layout
    const top = cy + art * (LAYOUT.limb - EARTH.glowFade * 4)
    const bottom = cy + art * Math.min(0.5, LAYOUT.limb + EARTH.depth)
    fitBox(image, cx - art / 2, top, art, bottom - top, size.grain * SAMPLING.cells, SAMPLING.earth)
    const { width, height, data, scale } = image
    const sunAngle = Math.asin((art * SUN.at) / earthR)
    for (let j = 0; j < height; j++) {
      const y = top + (j + 0.5) * scale
      const foot = ease((cy + art / 2 - y) / (art * EARTH.foot))
      for (let i = 0; i < width; i++) {
        const x = image.x + (i + 0.5) * scale
        const dx = x - earthX
        const dy = y - earthY
        const above = (Math.hypot(dx, dy) - earthR) / art
        const angle = Math.atan2(dx, -dy) / EARTH.spread
        const side = ease((art * 0.5 - Math.abs(x - cx)) / (art * EARTH.sides))
        const lit = Math.exp(-angle * angle) * side * foot
        const amount =
          above >= 0
            ? lit * (EARTH.edge * Math.exp(-above / EARTH.edgeFade) + EARTH.glow * Math.exp(-above / EARTH.glowFade))
            : lit * EARTH.inner * Math.exp(above / EARTH.innerFade) + Math.sqrt(lit) * EARTH.night * Math.exp(above / EARTH.nightFade)
        const o = (j * width + i) * 4
        rampAt(COOL, amount, data, o)
        let warmth = 0
        if (sun > 0) {
          warmth = sun * sunlight((Math.atan2(dx, -dy) - sunAngle) * (earthR / art), above) * side
          if (warmth > 0.01) {
            const k = Math.round(clamp01(warmth) * (STEPS - 1)) * 3
            litInto(data, o, WARM[k]!, WARM[k + 1]!, WARM[k + 2]!)
          }
        }
        data[o + 3] = amount > 0.02 || warmth > 0.02 ? 1 : 0
      }
    }
  }

  /**
   * Paints the record: its glass, catching the light toward the top and its rim, with the Earth's
   * light through it; and the mark in its middle, struck white and settling yellow, whitening toward the light.
   */
  function paintDisc() {
    const { image } = disc
    const { r } = layout
    const { ax, ay, bx, by } = pose
    // The record on the screen is an ellipse: its box.
    const halfX = r * Math.hypot(ax, bx) + size.grain * 2
    const halfY = r * Math.hypot(ay, by) + size.grain * 2
    fitBox(image, place.x - halfX, place.y - halfY, halfX * 2, halfY * 2, size.grain * SAMPLING.cells, SAMPLING.disc)
    const { width, height, data, scale } = image
    const det = ax * by - bx * ay
    const [hu, hv] = DISC.highlight
    const spread = DISC.spread * DISC.spread
    const marked = mark && look.mark > 0 ? mark : null
    for (let j = 0; j < height; j++) {
      const y = image.y + (j + 0.5) * scale
      const dy = (y - place.y) / r
      for (let i = 0; i < width; i++) {
        const x = image.x + (i + 0.5) * scale
        const dx = (x - place.x) / r
        const u = (dx * by - dy * bx) / det
        const v = (ax * dy - ay * dx) / det
        const o = (j * width + i) * 4
        const out = u * u + v * v
        if (out > 1) {
          data[o + 3] = 0
          continue
        }
        const glance = Math.exp(-((u - hu) * (u - hu) + (v - hv) * (v - hv)) / spread)
        // As the mark is struck, a pulse of light goes out through the glass from the middle.
        const pulse = look.flash * DISC.pulse * Math.exp(-out * 2.5)
        rampAt(COOL, DISC.base + DISC.sheen * glance + DISC.rim * out * out + pulse, data, o)
        readImage(earth.image, x, y, shade)
        litInto(data, o, shade[0]! * DISC.through, shade[1]! * DISC.through, shade[2]! * DISC.through)
        if (marked) {
          const solid = markAt(marked, u, v) * look.mark
          if (solid > 0) {
            // Over the glass, its own light: red and green full, and its blue rising toward the light.
            const shine = clamp01(0.5 - (u + v) / (MARK_SPAN * 4))
            data[o] = mix(data[o]!, MARK.gold[0], solid)
            data[o + 1] = mix(data[o + 1]!, MARK.gold[1], solid)
            data[o + 2] = mix(data[o + 2]!, mix(MARK.blue[0], MARK.blue[1], shine), solid)
            if (look.flash > 0) for (let c = 0; c < 3; c++) data[o + c] = mix(data[o + c]!, WHITE[c]!, solid * look.flash)
          }
        }
        data[o + 3] = look.cover
      }
    }
  }

  /** Sets the cell under (x, y) on the canvas to `ink`, in `list`. */
  function cell(x: number, y: number, ink: number, list: CellList = moving) {
    const geometry = layer.geometry
    if (!geometry || list.count >= list.max) return
    printCellUnder(geometry, x, y, cellAt)
    const o = list.count * 3
    list.data[o] = cellAt[0]!
    list.data[o + 1] = cellAt[1]!
    list.data[o + 2] = ink
    list.count++
  }

  /**
   * Whether a kept list must be set again: the lattice has moved under it, or what it's set from
   * (its `next` key, filled in by the caller) has changed since it was. If so, it's emptied, ready.
   */
  function stale(list: CellList, always = false) {
    const geometry = layer.geometry
    let same = !always && list.on === geometry
    for (let k = 0; k < list.next.length && same; k++) same = list.key[k] === list.next[k]
    if (same) return false
    list.key.set(list.next)
    list.on = geometry
    list.count = 0
    return true
  }

  /** Throws `count` sparks from (x, y): out along (nx, ny) if it's given, any way if not. */
  function throwSparks(x: number, y: number, count: number, reach: number, nx = 0, ny = 0, inks: readonly number[] = SPARK_INKS) {
    for (let i = 0; i < count; i++) {
      const aimed = nx !== 0 || ny !== 0
      const angle = aimed ? Math.atan2(ny, nx) + (Math.random() - 0.5) * 1.1 : Math.random() * Math.PI * 2
      const far = reach * (0.35 + 0.65 * Math.random())
      spark(x, y, Math.cos(angle) * far, Math.sin(angle) * far, 0.45 + Math.random() * 0.35, inks[Math.floor(Math.random() * inks.length)]!, false)
    }
  }
  /** Sends a spark from (x, y) on by (dx, dy) over `life` seconds, `delay` seconds from now: drawn in to there, or thrown. */
  function spark(x: number, y: number, dx: number, dy: number, life: number, ink: number, inward: boolean, delay = Math.random() * 0.08) {
    const k = sparks.next
    sparks.next = (k + 1) % MAX_SPARKS
    sparks.x[k] = x
    sparks.y[k] = y
    sparks.dx[k] = dx
    sparks.dy[k] = dy
    sparks.t[k] = state.t + delay
    sparks.life[k] = life
    sparks.ink[k] = ink
    sparks.inward[k] = inward ? 1 : 0
    busy(delay + life + 0.1)
  }

  /** Where (u, v) on the record is on the canvas, into `onScreen`. */
  const onScreen = { x: 0, y: 0 }
  function project(u: number, v: number) {
    onScreen.x = place.x + layout.r * (u * pose.ax + v * pose.bx)
    onScreen.y = place.y + layout.r * (u * pose.ay + v * pose.by)
  }

  /** Lays out and prints the frame, the canvas being at `where` on the screen (read afresh if not given). */
  function render(where: DOMRect = canvas.getBoundingClientRect()) {
    if (!size.width) return
    follow(where)
    const geometry = layer.geometry
    if (!geometry) return
    size.grain = geometry.grainPx / geometry.fieldDpr
    cutLines()
    const t = state.t
    const { r, art } = layout
    moving.count = 0
    layer.begin()

    // Where the story is: the record arriving, the team (the ring and the others' drawings), the
    // build (the turn and the pulsar map), and the ship (the gathering, the ring's swing, the mark).
    const arrive = still ? (state.begun ? 1 : 0) : state.begun ? ease((t - state.beganAt) / ARRIVE_S) : 0
    const team = state.team
    const fill = state.fill
    const ringIn = fill ? ease(state.came[1]! * 2) : ease((team - TEAM.ring[0]) / (TEAM.ring[1] - TEAM.ring[0]))
    for (let k = 0; k < 3; k++) {
      const [from, to] = TEAM.drawings[k]!
      cut[DRAWING.record + k] = fill ? clamp01(state.came[k + 1]!) : clamp01((team - from) / (to - from))
    }
    const buildT = state.buildT
    for (let k = 0; k < PULSAR_LINES; k++) cut[DRAWING.firstPulsar + k] = pulsarCut(buildT, k)
    const turn = ease(buildT / TURN_S)
    const shipT = state.shipT
    const swing = ease(shipT / SHIP.swing)
    const markCut = clamp01((shipT - SHIP.cut) / (SHIP.strike - SHIP.cut))
    const settle = clamp01((shipT - SHIP.strike) / SHIP.settle)
    const landed = still ? (shipT >= SHIP_LAND ? SHEEN_AT + SHEEN_S : -1) : state.landAt < 0 ? -1 : t - state.landAt
    const sun = landed < 0 ? 0 : still ? 1 : ease(landed / SUNRISE_S)

    // The record's pose, from arriving to facing us, leaning toward the pointer.
    const from = POSE.arriving
    const pitch = mix(mix(from.pitch, mix(POSE.shown.pitch, POSE.teamed.pitch, team), arrive), POSE.facing.pitch, turn) - state.lean.y * LEAN.most
    const roll = mix(mix(from.roll, mix(POSE.shown.roll, POSE.teamed.roll, team), arrive), POSE.facing.roll, turn)
    const yaw = mix(0, POSE.facing.yaw, turn) + state.lean.x * LEAN.most
    orient(pose, pitch, roll, yaw)
    const sinceSet = still ? -1 : t - state.setAt
    const hop = sinceSet >= 0 && sinceSet < SET_HOP_S ? Math.sin((sinceSet / SET_HOP_S) * Math.PI) * art * SET_HOP : 0
    place.x = layout.cx
    place.y = layout.cy - art * LAYOUT.discRise + (1 - arrive) * art * from.rise - hop

    // The Earth, painted again only when the sun has come up a step further.
    const sunStep = Math.round(sun * 24) / 24
    if (earth.key[0] !== art || earth.key[1] !== sunStep || earth.key[2] !== size.grain) {
      paintEarth(sunStep)
      earth.key[0] = art
      earth.key[1] = sunStep
      earth.key[2] = size.grain
    }
    layer.print(earth.image)
    // Its edge, a cell or two of white and cyan where it's lit most, under the record.
    under.next[0] = art
    under.next[1] = sunStep
    under.next[2] = size.grain
    if (stale(under)) limbEdge(sunStep)
    if (under.count > 0) layer.cells(under.data, under.count)

    // The record, painted again only when what it shows has changed.
    const buildSheen = buildT - BUILD_END
    const sinceSheen = landed - SHEEN_AT
    look.sheen =
      !still && buildSheen > 0 && buildSheen < BUILD_SHEEN && shipT <= 0
        ? (buildSheen / BUILD_SHEEN) * 3 - 1.5
        : !still && landed >= SHEEN_AT && sinceSheen % SHEEN_EVERY < SHEEN_S
          ? ((sinceSheen % SHEEN_EVERY) / SHEEN_S) * 3 - 1.5
          : -9
    look.cover = Math.round(arrive * 32) / 32
    look.mark = mark ? (still ? (shipT >= SHIP_LAND ? 1 : 0) : Math.round(ease(settle * 3) * 16) / 16) : 0
    look.flash = still ? 0 : Math.round(clamp01(1 - settle) * (settle > 0 ? MARK.flash : 0) * 16) / 16
    const next = discKey
    next[0] = r
    next[1] = pose.ax
    next[2] = pose.ay
    next[3] = pose.bx
    next[4] = pose.by
    next[5] = place.y
    next[6] = look.cover
    next[7] = look.mark
    next[8] = look.flash
    next[9] = size.grain
    let same = true
    for (let k = 0; k < next.length && same; k++) same = Math.abs(disc.key[k]! - next[k]!) < 1e-4
    if (!same) {
      paintDisc()
      disc.key.set(next)
    }
    if (arrive > 0) layer.print(disc.image, { seed: look.cover < 1 ? ORDERED_CLEAR : undefined })

    // Over it: its rim, its lines and the mark's outline, set again only when they've changed (or
    // while a light runs over them); then the ring and the sparks.
    if (arrive > 0) {
      const key = etched.next
      key.set(cut)
      key[DRAWINGS] = pose.ax
      key[DRAWINGS + 1] = pose.ay
      key[DRAWINGS + 2] = pose.bx
      key[DRAWINGS + 3] = pose.by
      key[DRAWINGS + 4] = place.x
      key[DRAWINGS + 5] = place.y
      key[DRAWINGS + 6] = arrive
      key[DRAWINGS + 7] = markCut
      key[DRAWINGS + 8] = look.sheen
      key[DRAWINGS + 9] = look.flash
      key[DRAWINGS + 10] = lines?.count ?? 0
      key[DRAWINGS + 11] = mark?.outline.count ?? 0
      key[DRAWINGS + 12] = state.pointer?.x ?? -9
      key[DRAWINGS + 13] = state.pointer?.y ?? -9
      const lit = t - state.rippleAt < RIPPLE.life || (t - state.rimAt) / RIM_S < 1.4
      if (stale(etched, lit)) {
        rim(arrive, t)
        engraving(arrive, markCut, t)
      }
      if (etched.count > 0) layer.cells(etched.data, etched.count)
    }
    if (ringIn > 0) ring(ringIn, swing, still ? 0 : ease(settle), t)

    // A week's cut throws a few sparks from the Sun as it begins.
    const week = buildT <= BUILD_START ? -1 : Math.min(BUILD_WEEKS - 1, Math.floor((buildT - BUILD_START) / BUILD_WEEK))
    if (!still && week !== state.buildWeek && week >= 0 && buildT < BUILD_END) {
      project(PULSAR_SUN[0], PULSAR_SUN[1])
      throwSparks(onScreen.x, onScreen.y, 5, r * 0.18)
    }
    state.buildWeek = week

    // Sparks: thrown fast and slowing, or drawn in and quickening, thinning out as they die.
    for (let k = 0; k < MAX_SPARKS; k++) {
      const q = (t - sparks.t[k]!) / sparks.life[k]!
      if (q < 0 || q >= 1) continue
      if (q > 0.6 && cellHash(k, Math.floor(t * 30), 7) < (q - 0.6) / 0.4 && !sparks.inward[k]) continue
      const out = sparks.inward[k] ? q * q : 1 - (1 - q) * (1 - q)
      cell(sparks.x[k]! + sparks.dx[k]! * out, sparks.y[k]! + sparks.dy[k]! * out, sparks.ink[k]!)
      // Drawn in, a spark streaks: a short trail behind it, as long as it's quick.
      if (sparks.inward[k]) {
        for (let back = 1; back <= TRAIL.cells; back++) {
          const was = Math.max(0, q - back * TRAIL.step)
          const behind = was * was
          cell(sparks.x[k]! + sparks.dx[k]! * behind, sparks.y[k]! + sparks.dy[k]! * behind, back > 1 ? INK.gold : sparks.ink[k]!)
        }
      }
    }

    if (moving.count > 0) layer.cells(moving.data, moving.count)
    layer.end(ctx)
    state.dirty = false
  }

  /** The Earth's lit edge: a line of cells along its limb, white at the top fading to cyan and out round it; warm where the sun is up. */
  function limbEdge(sun: number) {
    const { art, earthX, earthY, earthR, cx } = layout
    const span = Math.asin(Math.min(1, (art * 0.5) / earthR))
    const steps = Math.ceil((span * 2 * earthR) / (size.grain * SAMPLING.line))
    const sunAngle = Math.asin((art * SUN.at) / earthR)
    for (let k = 0; k <= steps; k++) {
      const angle = -span + (2 * span * k) / steps
      const x = earthX + Math.sin(angle) * earthR
      const y = earthY - Math.cos(angle) * earthR
      const side = ease((art * 0.5 - Math.abs(x - cx)) / (art * EARTH.sides))
      const fall = angle / EARTH.spread
      const lit = Math.exp(-fall * fall) * side
      const warmth = sun * sunlight((angle - sunAngle) * (earthR / art), 0) * side
      if (cellHash(Math.round(x * 3), 3, 19) > Math.max(lit, warmth) * 1.6) continue
      cell(x, y, warmth > 0.75 ? INK.white : warmth > 0.4 ? INK.yellow : warmth > 0.15 ? INK.rose : lit > 0.62 ? INK.white : lit > 0.35 ? INK.cyan : INK.shoal, under)
    }
  }

  /**
   * The record's rim, a line of gold cells, and the sliver of its edge where it's tilted away; a
   * light runs round it when it's set to go.
   */
  function rim(arrive: number, t: number) {
    const { r } = layout
    const steps = Math.ceil((Math.PI * 2 * r) / (size.grain * SAMPLING.line))
    const { ax, ay, az, bx, by, bz } = pose
    // The edge's far face is this far behind the near one, along the record's normal.
    const nx = ay * bz - az * by
    const ny = az * bx - ax * bz
    const thick = r * LAYOUT.thickness
    const run = (t - state.rimAt) / RIM_S
    for (let k = 0; k < steps; k++) {
      const angle = (k / steps) * Math.PI * 2
      const u = Math.cos(angle)
      const v = Math.sin(angle)
      if (arrive < 1 && cellHash(k, 1, 23) > arrive) continue
      project(u, v)
      let ink: number = INK.gold
      const off = Math.abs(slant(u, v) - look.sheen) / SHEEN.width
      if (off < 0.6) ink = off < 0.25 ? INK.white : INK.yellow
      if (run > 0 && run < 1.4) {
        // Out both ways round from where it started, white at its front, fading behind it.
        let apart = Math.abs(angle - state.rimFrom) % (Math.PI * 2)
        if (apart > Math.PI) apart = Math.PI * 2 - apart
        const behind = run * Math.PI - apart
        if (behind > 0 && behind < 0.9) ink = behind < 0.25 ? INK.white : INK.yellow
      }
      cell(onScreen.x, onScreen.y, ink, etched)
      // The far face's rim shows past the near one only along the side tipped toward us.
      const fx = onScreen.x - nx * thick
      const fy = onScreen.y - ny * thick
      if (u * az + v * bz > 0.05 && cellHash(k, 2, 23) < 0.6) cell(fx, fy, INK.gold, etched)
    }
  }

  /**
   * The lines cut into the record: each drawing as far as it's cut, white-hot at the cut's front;
   * the crossing light, a press's ring of light and the pointer catch them; and the mark's outline,
   * cut at Ship.
   */
  function engraving(arrive: number, markCut: number, t: number) {
    if (!lines) return
    const { r } = layout
    const { ax, ay, bx, by } = pose
    const { hot, glint } = LINES
    const ripple = (t - state.rippleAt) * RIPPLE.speed * layout.art
    const rippling = t - state.rippleAt < RIPPLE.life
    const rippleWidth = RIPPLE.width * layout.art
    const pointer = state.pointer
    for (let k = 0; k < lines.count; k++) {
      const drawing = lines.drawing[k]!
      const through = lines.through[k]!
      const reached = cut[drawing]!
      if (through > reached) continue
      if (arrive < 1 && cellHash(k, 4, 23) > arrive) continue
      const u = lines.u[k]!
      const v = lines.v[k]!
      const x = place.x + r * (u * ax + v * bx)
      const y = place.y + r * (u * ay + v * by)
      let ink: number = INK.gold
      if (reached < 1 && reached - through < hot) ink = reached - through < hot * 0.4 ? INK.white : INK.yellow
      else {
        // The crossing light catches the gold most: white in its middle, yellow either side.
        const off = Math.abs(slant(u, v) - look.sheen) / SHEEN.width
        if (off < 0.6) ink = off < 0.25 ? INK.white : INK.yellow
      }
      if (rippling && Math.abs(Math.hypot(x - state.rippleX, y - state.rippleY) - ripple) < rippleWidth) ink = INK.white
      else if (pointer && (u - pointer.x) ** 2 + (v - pointer.y) ** 2 < glint * glint * cellHash(k, 5, 23)) ink = INK.yellow
      cell(x, y, ink, etched)
    }
    // The record's middle: a small circle, until the mark is struck over it.
    if (markCut < 1) {
      const steps = Math.ceil((Math.PI * 2 * r * LINES.hole) / (size.grain * SAMPLING.line))
      for (let k = 0; k < steps; k++) {
        if (arrive < 1 && cellHash(k, 6, 23) > arrive) continue
        project(Math.cos((k / steps) * Math.PI * 2) * LINES.hole, Math.sin((k / steps) * Math.PI * 2) * LINES.hole)
        cell(onScreen.x, onScreen.y, INK.gold, etched)
      }
    }
    const outline = mark?.outline
    if (outline && markCut > 0) {
      for (let k = 0; k < outline.count; k++) {
        const through = outline.through[k]!
        if (through > markCut) continue
        project(outline.u[k]!, outline.v[k]!)
        cell(onScreen.x, onScreen.y, markCut < 1 && markCut - through < hot ? INK.white : look.flash > 0.3 ? INK.white : INK.yellow, etched)
      }
    }
  }

  /**
   * The ring: a circle round the record, tipped and turned, a line of gold cells, a light riding it
   * with a trail behind; where it passes behind the record it shows faintly through the glass. It
   * sweeps in round from the light, from wider; at Ship it swings level round the mark, and its
   * light runs once round it, fast, as the mark is struck (`lap`, 0–1).
   */
  function ring(sweep: number, swing: number, lap: number, t: number) {
    const { r } = layout
    orient(ringPose, mix(RING_POSE.swept.pitch, RING_POSE.level.pitch, swing), mix(RING_POSE.swept.roll, RING_POSE.level.roll, swing), 0)
    const radius = r * LAYOUT.ring * (1 + RING.wider * (1 - sweep))
    const steps = Math.ceil((Math.PI * 2 * radius) / (size.grain * SAMPLING.line))
    const head = RING.from + (still ? 0 : (t / ORBIT_S + lap) * Math.PI * 2)
    const { ax, ay, az, bx, by, bz } = ringPose
    const det = pose.ax * pose.by - pose.bx * pose.ay
    for (let k = 0; k < steps; k++) {
      const angle = (k / steps) * Math.PI * 2
      // How far behind the light this point is, round the ring, 0–2π.
      const behind = (((head - angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
      if (behind > sweep * Math.PI * 2) continue
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      const x = place.x + radius * (c * ax + s * bx)
      const y = place.y + radius * (c * ay + s * by)
      const z = radius * (c * az + s * bz)
      // Behind the record's glass here?
      const dx = (x - place.x) / r
      const dy = (y - place.y) / r
      const u = (dx * pose.by - dy * pose.bx) / det
      const v = (pose.ax * dy - pose.ay * dx) / det
      const hidden = u * u + v * v < 1 && z < r * (u * pose.az + v * pose.bz)
      if (hidden && cellHash(k, 8, 23) > RING.through) continue
      // The far side of the ring is a little fainter than the near, and gold where the near side is
      // yellow, brighter than the lines cut in the record; the light riding it white, its trail yellow.
      if (!hidden && z < 0 && cellHash(k, 9, 23) > RING.far + ((1 - RING.far) * (z + radius)) / radius) continue
      const trail = behind < RING.trail && cellHash(k, 10, 23) < 1 - behind / RING.trail
      const ink = hidden ? INK.gold : behind < RING.light ? INK.white : trail ? (behind < RING.trail / 3 ? INK.white : INK.yellow) : z < 0 ? INK.gold : INK.yellow
      cell(x, y, ink)
    }
  }

  /**
   * Keeps the print's lattice on the screen's as the canvas moves, the canvas being at `where`.
   * Whether it moved on the lattice, so what it shows must be printed again. Printed on the CPU, a
   * canvas that has only moved keeps what it shows and goes with the page, as the hero's do
   * (PixelHero's follow): printing it all again every frame of a scroll would hold the scroll up,
   * and on the dark the lattice slipping by a fraction of a cell doesn't show.
   */
  function follow(where: DOMRect) {
    const was = layer.geometry
    if (!state.refit && layer.kind === 'canvas2d' && was && was.width === size.width && was.height === size.height && was.dpr === size.dpr) return false
    state.refit = false
    return layer.resize(size.width, size.height, size.dpr, where.left, where.top)
  }

  /** (x, y) on the canvas on the record's face, as -1–1 from its middle each way, or null if it's off the record. */
  function onDisc(x: number, y: number) {
    const dx = (x - place.x) / layout.r
    const dy = (y - place.y) / layout.r
    const det = pose.ax * pose.by - pose.bx * pose.ay
    const u = (dx * pose.by - dy * pose.bx) / det
    const v = (pose.ax * dy - pose.ay * dx) / det
    return u * u + v * v <= 1 ? { x: u, y: v } : null
  }

  // The field's cells, once it has drawn and whenever its density changes: the scene's are the same.
  const stopField = options.watchField?.((field) => {
    layer.setField(field)
    state.dirty = true
    state.refit = true
  })

  /** Ship's light running in from the drawings to the record's middle. */
  function gather() {
    if (!lines) return
    for (let i = 0; i < 120; i++) {
      const k = Math.floor(Math.random() * lines.count)
      project(lines.u[k]!, lines.v[k]!)
      spark(onScreen.x, onScreen.y, place.x - onScreen.x, place.y - onScreen.y, 0.45 + Math.random() * 0.25, i % 3 ? INK.gold : INK.white, true, Math.random() * (SHIP.gather - 0.7))
    }
  }

  /** The mark struck: sparks out from it, and a ring of light out over the lines. */
  function strike() {
    for (let i = 0; i < 40; i++) throwSparks(place.x, place.y, 1, layout.r * 0.7)
    state.rippleAt = state.t
    state.rippleX = place.x
    state.rippleY = place.y
    busy(SHIP.settle + 0.2)
  }

  return {
    resize,
    frame(now) {
      if (!size.width) resize()
      const t = now / 1000
      const dt = state.last ? Math.min(0.1, t - state.last) : 0
      state.last = t
      state.t = t
      const wasAt = state.at
      state.at = still ? Math.round(state.target) : state.at + (state.target - state.at) * Math.min(1, dt * 5)
      if (Math.abs(state.target - state.at) < 0.0005) state.at = state.target
      // Under fill(), the others' drawings are cut one after another as they're answered for, each
      // waiting for the one before to be well on its way, and go back out faster if an answer is taken back.
      const fill = state.fill
      let came = false
      if (fill) {
        for (let piece = 1; piece < 4; piece++) {
          const to = piece <= fill.pieces ? 1 : 0
          const was = state.came[piece]!
          if (still) state.came[piece] = to
          else if (to > was) state.came[piece] = piece === 1 || state.came[piece - 1]! > TEAM.fillAfter ? Math.min(1, was + dt / TEAM.fillEach) : was
          else if (to < was) state.came[piece] = Math.max(0, was - dt / 0.5)
          if (state.came[piece] !== was) came = true
        }
      }
      // Team up follows the story, but never faster than it can be seen being cut.
      const teamWas = state.team
      const teamTo = clamp01(state.at)
      if (still || fill) state.team = teamTo
      else if (teamTo > state.team) state.team = Math.min(teamTo, state.team + dt / TEAM.least)
      else state.team = Math.max(teamTo, state.team - (dt * 3) / TEAM.least)
      const allIn = fill ? state.came[1]! >= 1 && state.came[2]! >= 1 && state.came[3]! >= 1 : state.team >= 1
      // Build runs on the clock once the story's reached it and the others are all in; if the story
      // has gone on to Ship it hurries to finish; and it runs back out, quickly, if the story goes
      // back (once Ship has run back out itself). Under fill() it runs as far as it's been let.
      const buildWas = state.buildT
      const letTo = !fill || fill.pieces < 3 ? 0 : fill.built >= 1 ? BUILD_FULL : fill.built > 0 ? BUILD_START + fill.built * BUILD_WEEKS * BUILD_WEEK : 0
      if (still) state.buildT = fill && state.target < 2.5 ? letTo : state.at >= 2 ? BUILD_FULL : 0
      else if (state.target >= 2.5) {
        if (allIn) state.buildT = Math.min(BUILD_FULL, state.buildT + dt * (state.buildT < BUILD_END ? 5 : 1))
      } else if (fill) {
        const to = allIn ? letTo : 0
        if (state.buildT < to) state.buildT = Math.min(to, state.buildT + dt)
        else if (state.shipT <= 0) state.buildT = Math.max(to, state.buildT - dt * 3)
      } else if (state.target >= 1.5) {
        if (allIn) state.buildT = Math.min(BUILD_FULL, state.buildT + dt)
      } else if (state.shipT <= 0) state.buildT = Math.max(0, state.buildT - dt * 3)
      // Set to go: once, when the last answer is in and the record stands finished (after the
      // build, if they came together). A light runs round its rim from the top and it sparks in the
      // warm accent and the cool ramp; while it waits to be sent, its rim lights again now and then.
      if (!fill?.set) state.setAt = -10
      else if (!still && state.shipT <= 0 && state.target < 2.5 && state.buildT >= BUILD_FULL) {
        if (state.setAt < 0) {
          state.setAt = t
          state.setLit = t
          state.rimAt = t
          state.rimFrom = -Math.PI / 2
          for (let i = 0; i < 24; i++) {
            const angle = Math.random() * Math.PI * 2
            const u = Math.cos(angle)
            const v = Math.sin(angle)
            project(u, v)
            throwSparks(onScreen.x, onScreen.y, 1, layout.r * 0.4, onScreen.x - place.x, onScreen.y - place.y, SET_INKS)
          }
          busy(SET_HOP_S + RIM_S)
        } else if (t - state.setLit > SET_AGAIN_S) {
          state.setLit = t
          state.rimAt = t
          busy(RIM_S * 1.5)
        }
      }
      // Ship runs on the clock once the story's reached it and the thing is built, and back out
      // quickly if the story goes back.
      const shipWas = state.shipT
      if (still) state.shipT = state.at >= STAGES - 1 ? SHIP_LAND : 0
      else if (state.target >= 2.5 && state.buildT >= BUILD_END) state.shipT = Math.min(SHIP_LAND, state.shipT + dt)
      else state.shipT = Math.max(0, state.shipT - dt * 3)
      if (!still) {
        if (state.shipT > 0 && shipWas <= 0 && !state.gathered) {
          state.gathered = true
          gather()
        } else if (state.shipT <= 0) state.gathered = false
        if (state.shipT >= SHIP.strike && shipWas < SHIP.strike && !state.struck) {
          state.struck = true
          strike()
        } else if (state.shipT < SHIP.strike) state.struck = false
      }
      if (state.shipT < SHIP_LAND) state.landAt = -1
      else if (!still && state.landAt < 0) {
        state.landAt = t
        busy(SUNRISE_S + 0.1)
      }
      // The record leans toward the pointer over it, and back when it leaves.
      const { lean } = state
      const [leanX, leanY] = [lean.x, lean.y]
      const toward = (was: number, to: number) => {
        const next = was + (to - was) * Math.min(1, dt * LEAN.rate)
        return Math.abs(next - to) < 0.004 ? to : next
      }
      lean.x = toward(leanX, still || !state.pointer ? 0 : state.pointer.x)
      lean.y = toward(leanY, still || !state.pointer ? 0 : state.pointer.y)
      const leaning = lean.x !== leanX || lean.y !== leanY
      // The ring's light goes round all the while once the ring is in: printed again each time it
      // has moved a cell round the ring (a few, on the CPU).
      const ringIn = fill ? state.came[1]! > 0 : state.team > TEAM.ring[0]
      const stride = size.grain * (layer.kind === 'canvas2d' ? ORBIT_CPU_STRIDE : 1)
      const orbitCell = !ringIn || still ? 0 : Math.floor(((t / ORBIT_S) * Math.PI * 2 * layout.r * LAYOUT.ring) / stride)
      const orbiting = orbitCell !== state.orbitCell
      state.orbitCell = orbitCell
      // Printed only while something moves: the story changing, a stage telling itself, the lean,
      // a light or a spark, the crossing light, the ring's light, or the page moving it.
      const sinceSheen = state.landAt < 0 ? -1 : t - state.landAt - SHEEN_AT
      const sheenOn = sinceSheen >= 0 && sinceSheen % SHEEN_EVERY <= SHEEN_S + 0.1
      const moving =
        state.dirty ||
        leaning ||
        came ||
        orbiting ||
        state.team !== teamWas ||
        state.at !== wasAt ||
        state.buildT !== buildWas ||
        state.shipT !== shipWas ||
        t < state.busyUntil ||
        t - state.beganAt < ARRIVE_S + 0.1 ||
        sheenOn
      // Where it is on the screen: the lattice is the screen's, so a canvas the page has moved is printed again.
      const where = canvas.getBoundingClientRect()
      if (follow(where)) state.dirty = true
      if (moving || state.dirty) render(where)
    },
    begin() {
      if (state.begun) return
      state.begun = true
      state.beganAt = state.t || performance.now() / 1000
      state.dirty = true
    },
    restart() {
      state.at = 0
      state.target = 0
      state.begun = true
      state.beganAt = state.t || performance.now() / 1000
      state.team = 0
      state.buildT = 0
      state.buildWeek = -1
      state.shipT = 0
      state.landAt = -1
      state.gathered = false
      state.struck = false
      sparks.t.fill(-10)
      state.dirty = true
    },
    story(at) {
      state.target = at
      if (still) {
        state.at = Math.round(at)
        state.team = clamp01(state.at)
        state.buildT = state.fill && state.target < 2.5 ? state.buildT : state.at >= 2 ? BUILD_FULL : 0
        state.shipT = state.at >= STAGES - 1 ? SHIP_LAND : 0
        state.dirty = true
        render()
      }
    },
    fill(pieces, built, set = false) {
      state.fill = { pieces: Math.max(0, Math.min(3, Math.round(pieces))), built: clamp01(built), set }
      state.dirty = true
    },
    pointer(x, y = 0) {
      state.pointer = x === null ? null : onDisc(x, y)
    },
    tap(x, y) {
      if (still) return
      throwSparks(x, y, 8, layout.art * 0.06)
      if (!onDisc(x, y)) return
      // A ring of light runs out from the press over the lines cut in the record.
      state.rippleAt = state.t
      state.rippleX = x
      state.rippleY = y
      busy(RIPPLE.life)
    },
    destroy() {
      stopField?.()
      layer.destroy()
    },
  }
}
