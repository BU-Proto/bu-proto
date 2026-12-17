// The journey, live: one square of the landing's light, told in four stages as the section scrolls,
// printed in the field's own cells (dither-field/printLayer) like the hero, the planet and the dawn
// under the ask.
//
// Show up: your piece, a quarter of a square of the landing's light (the first screen's swell
// gathered into a square, the same square that flies over the planet: lib/travellerLight), and round
// it a dotted outline of where three more could go. Team up: the other three quarters come in from
// their own sides, dithering in, and click into place: the square takes the knock, a light runs
// round the piece's edges and the seams throw a few sparks. Build: the seams close and the square is
// built a week at a time: a line rises through it, and under the line the light goes quiet and the
// Proto mark (read off its own file) shines out of it, white; when it's done a light crosses it.
// Ship: the square shrinks to a tile's size and glides to the gap in a bigger picture, the dawn
// under the ask, whose eight other tiles gather round it, faint, dithering in; it settles into the
// gap, and the light runs out from it tile by tile, the seams close, and it is one picture, a light
// crossing it now and then. Build and Ship are played on the clock once the story reaches them, so
// they are seen whole however fast the page was scrolled.
//
// Nothing here is a box or an icon: every square is light, drawn by the share of cells it lights,
// and the marks of a cell or two (the outlines, the build's line, the sparks) are single cells.
// Pictures are painted into light images only when what they show changes (a square gliding moves
// its image without painting it again), and nothing is printed at all while nothing moves.
// Pure drawing: JourneyScene.tsx and JoinPiece.tsx run it.

import { cellHash, inkIndex } from '../dither-field/dither.ts'
import { createPrintLayer, ORDERED_CLEAR, printCellUnder, type FieldDensity, type LightImage } from '../dither-field/printLayer.ts'
import { cool, lit, paintShape, warm, type Light } from '../dither-field/shapes.ts'
import { fitSquare, lightImage, tilePicture, type Square, type TilePicture } from './travellerLight.ts'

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
   * the others are in, 0–3, each coming in its turn; how far Build may run once they all are, 0–1
   * (part way, it rests with its line across the square); and whether it's `set` to go, the last
   * answer in, which sets the built square off once: its edges light and spark and it hops, and its
   * edges light again now and then while it waits. The story still tells Ship.
   */
  fill(pieces: number, built: number, set?: boolean): void
  /** The pointer at (x, y) in CSS pixels from the canvas's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
  /** A press: sparks where it landed, and the piece under it lifts with its edges lit. */
  tap(x: number, y: number): void
  /** Lets go of the print layer and stops listening to the field. */
  destroy(): void
}

export const STAGES = 4

/**
 * The scene's proportions, as shares of the art's square (the largest square the canvas holds):
 * the team's square, the bigger picture Ship finishes, and the room between pieces and tiles before
 * they close, in the field's cells.
 */
export const LAYOUT = {
  team: 0.78,
  big: 0.98,
  seamCells: 2,
} as const

/**
 * How each picture is sampled: about `cells` of the field's cells from one point to the next, and
 * never more than `most` points a side (the print reads the light smoothly between points, so a
 * point every couple of cells loses nothing a cell can show).
 */
const SAMPLING = { cells: 2, most: 72 } as const

/** Where each of the four pieces sits in the square (column, row), yours first, at the top left. */
const QUARTERS: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
]
/** Where each piece comes in from, in the team square's sides away from home: from its own side. */
const FROM: readonly (readonly [number, number])[] = [
  [0, 0.06],
  [0.16, -0.1],
  [-0.16, 0.1],
  [0.12, 0.12],
]

/**
 * Team up, scrubbed by the scroll: where in it (0–1) each of the others sets off, the gaps shrinking
 * so the three read as one wave, and how much of it each takes to come in.
 */
const TEAM_DELAY = [0, 0, 0.13, 0.22] as const
const TEAM_EACH = 0.76
/** How long your piece takes to arrive, the light to run a piece's edges, and the knock a click gives (s). */
const ARRIVE_S = 1.1
const TRACE_S = 0.8
const KNOCK_S = 0.3

/**
 * Build's timing, in seconds from when the story gets to it: the seams close; then the square is
 * built from its foot to its top a week at a time, each week a quick rise and a rest; and once
 * it's built a light crosses it.
 */
export const BUILD_JOIN = 0.35
const BUILD_WEEKS = 6
const BUILD_WEEK = 0.42
const BUILD_RISE = 0.2
export const BUILD_END = BUILD_JOIN + BUILD_WEEKS * BUILD_WEEK
const BUILD_SHEEN = 0.9
const BUILD_FULL = BUILD_END + BUILD_SHEEN

/**
 * Ship's timing, in seconds from when the story gets to it: the square shrinks and glides over the
 * gap; the other tiles set off over SHIP_GATHER_SPAN, the gaps between them shrinking so they come
 * in as one wave rather than a queue, each taking this long to come in; then the square settles
 * into the gap and lands. Going back, it runs out three times as fast.
 */
const SHIP_GLIDE = 0.7
const SHIP_GATHER = 0.25
const SHIP_GATHER_SPAN = 0.56
const SHIP_GATHER_EACH = 0.6
const SHIP_SETTLE_AT = 1.45
const SHIP_SETTLE = 0.25
const SHIP_LAND = SHIP_SETTLE_AT + SHIP_SETTLE
/** How much bigger the square is while it hangs over the gap, as if nearer. */
const SHIP_NEAR = 0.07

/**
 * Once it has landed (seconds after): how long each step out from the gap waits before its tile
 * lights, how long a tile takes to light, when the seams close and how long they take, and the
 * light that crosses the finished picture: when it starts, how often, and how long it takes.
 */
const SPREAD_STEP = 0.14
const SPREAD_S = 0.5
const FUSE_AT = 0.7
const FUSE_S = 0.6
const SHEEN_AT = 1.8
const SHEEN_EVERY = 6
const SHEEN_S = 1.3
/**
 * How the crossing light looks: how wide its band is, in u + v of the picture it crosses, and how
 * far it lifts the light to white at its middle; on the bigger picture, and on the square once built.
 */
const SHEEN = { width: 0.12, lift: 0.5 } as const
const BUILT_SHEEN = { width: 0.16, lift: 0.65 } as const

/**
 * Set to go (the join form's last answer): how long its hop lasts, and how often its edges light
 * again while it waits to be sent.
 */
const SET_HOP_S = 0.5
const SET_AGAIN_S = 2.8

/**
 * The light, as the dither reads it. Built, the square's colours go into one quiet night: its light
 * read on the cool ramp from `ground[0]` (where it was darkest) to `ground[1]` (where it was
 * brightest), night and dusk with royal coming in, and the mark is its own light lifted `mark` of
 * the way to white. The bigger picture's tiles wait with only `waiting` of their cells printed, an
 * even dither of their own light, and print whole once the square is in.
 */
const LIGHT = { ground: [0.2, 0.5] as const, mark: 0.8, waiting: 0.4 } as const
/** The cool ramp, read off once at this many points, so painting never makes a new light. */
const COOL_STEPS = 64
const COOL = Float32Array.from({ length: COOL_STEPS * 3 }, (_, k) => cool(Math.floor(k / 3) / (COOL_STEPS - 1))[k % 3]!)
const WHITE: Light = [0.985, 0.91, 0.95]

/** The inks single cells are set in. */
const INK = {
  white: inkIndex('white'),
  cyan: inkIndex('cyan'),
  shoal: inkIndex('shoal'),
  pale: inkIndex('pale'),
  dusk: inkIndex('dusk'),
  royal: inkIndex('royal'),
  gold: inkIndex('gold'),
  rose: inkIndex('rose'),
} as const
/** A spark's ink: mostly white and cyan, now and then the warm accent. */
const SPARK_INKS = [INK.white, INK.white, INK.cyan, INK.pale, INK.shoal, INK.gold] as const
/** The inks the set square's sparks come in: the cool ramp and the warm accent. */
const SET_INKS = [INK.cyan, INK.gold, INK.rose] as const
/** The most sparks and edge lights alive at once, and the most single cells a frame prints. */
const MAX_SPARKS = 160
const MAX_TRACES = 8
const MAX_CELLS = 12000

/** The bigger picture's size, in tiles a side, the gap this one goes into, and the order the others come in. */
const BIG = 3
const GAP = 5
const GATHER_ORDER = [4, 8, 7, 6, 3, 0, 1, 2] as const
/** The pointer, the presses and the edge lights tell the four pieces (0–3) and the tiles (from here on) apart. */
const TILE_BASE = 4
const TARGETS = TILE_BASE + BIG * BIG
/** Which share of the dawn (dither-field's shape) the bigger picture shows: across and down, 0–1 of its canvas. */
const DAWN_CROP = { left: 0.08, right: 0.92, top: 0.02, bottom: 1 } as const
/** How far the dawn's darkest parts are held up out of the dark, so every tile prints to its edges. */
const DAWN_FLOOR = { warm: 0.3, cool: 0.42 } as const

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const ease = (q: number) => {
  const x = clamp01(q)
  return x * x * (3 - 2 * x)
}

/** How far up the mark is built, 0–1, and which week it's in, `buildT` seconds into Build. */
export function builtTo(buildT: number): { level: number; week: number } {
  const t = buildT - BUILD_JOIN
  if (t <= 0) return { level: 0, week: -1 }
  const week = Math.min(BUILD_WEEKS, Math.floor(t / BUILD_WEEK + 1e-6))
  const level = Math.min(1, (week + ease((t - week * BUILD_WEEK) / BUILD_RISE)) / BUILD_WEEKS)
  return { level, week }
}

/** A picture: how much of the mark is at (u, v) of the square, 0–1, and where on the square it sits. */
interface Figure {
  solid: (u: number, v: number) => number
  top: number
  bottom: number
}
/** A ring: what the square is built into if the Proto mark can't be read. */
const RING: Figure = { solid: (u, v) => clamp01(1 - Math.abs(Math.hypot(u - 0.5, v - 0.5) - 0.26) / 0.07), top: 0.17, bottom: 0.83 }

/** The Proto mark's file, the grid it's read onto, and how much of the square it's set across. */
const MARK_FILE = '/proto-seal.svg'
const MARK_GRID = 128
const MARK_SPAN = 0.62

/**
 * The Proto mark: its path filled on a small canvas and softened by a cell or so, so its edge runs
 * down through the dither the way the planet's limb does. Fitted to the middle of the square.
 * Resolves null if the file can't be read.
 */
async function loadMark(): Promise<Figure | null> {
  try {
    const response = await fetch(MARK_FILE)
    if (!response.ok) return null
    const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml')
    const shape = svg.querySelector('path')?.getAttribute('d')
    const box = svg.documentElement.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number) ?? []
    const [left, top, width, height] = box
    if (!shape || left === undefined || top === undefined || !width || !height) return null

    const n = MARK_GRID
    const canvas = document.createElement('canvas')
    canvas.width = n
    canvas.height = n
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    const scale = n / Math.max(width, height)
    context.setTransform(scale, 0, 0, scale, -left * scale, -top * scale)
    context.fillStyle = '#fff'
    context.fill(new Path2D(shape), 'evenodd')
    const pixels = context.getImageData(0, 0, n, n).data

    // How much of it is there, and where it sits on the grid.
    const solid = new Float32Array(n * n)
    const found = { x0: n, y0: n, x1: -1, y1: -1 }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const a = pixels[(y * n + x) * 4 + 3]! / 255
        solid[y * n + x] = a
        if (a < 0.5) continue
        found.x0 = Math.min(found.x0, x)
        found.y0 = Math.min(found.y0, y)
        found.x1 = Math.max(found.x1, x)
        found.y1 = Math.max(found.y1, y)
      }
    }
    if (found.x1 < 0) return null

    // Softened: each point the average of the few round it, across and then down.
    const reach = 1
    const across = new Float32Array(n * n)
    const soft = new Float32Array(n * n)
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let sum = 0
        for (let d = -reach; d <= reach; d++) sum += solid[y * n + Math.min(n - 1, Math.max(0, x + d))]!
        across[y * n + x] = sum / (reach * 2 + 1)
      }
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let sum = 0
        for (let d = -reach; d <= reach; d++) sum += across[Math.min(n - 1, Math.max(0, y + d)) * n + x]!
        soft[y * n + x] = sum / (reach * 2 + 1)
      }
    }

    // Its longer side set MARK_SPAN of the square across, its middle on the square's.
    const per = Math.max(found.x1 - found.x0 + 1, found.y1 - found.y0 + 1) / MARK_SPAN
    const midX = (found.x0 + found.x1 + 1) / 2
    const midY = (found.y0 + found.y1 + 1) / 2
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : soft[y * n + x]!)
    return {
      solid: (u, v) => {
        const gx = midX + (u - 0.5) * per - 0.5
        const gy = midY + (v - 0.5) * per - 0.5
        const x = Math.floor(gx)
        const y = Math.floor(gy)
        const fx = gx - x
        const fy = gy - y
        const here = at(x, y) * (1 - fx) + at(x + 1, y) * fx
        const below = at(x, y + 1) * (1 - fx) + at(x + 1, y + 1) * fx
        return clamp01(here * (1 - fy) + below * fy)
      },
      top: 0.5 + (found.y0 - midY) / per,
      bottom: 0.5 + (found.y1 + 1 - midY) / per,
    }
  } catch {
    return null
  }
}

/** A picture of light read smoothly at (u, v), each 0–1, into `out`: `size` points a side, three numbers each. */
function readLight(picture: TilePicture, u: number, v: number, out: Float32Array) {
  const { size, light } = picture
  const x = clamp01(u) * (size - 1)
  const y = clamp01(v) * (size - 1)
  const i = Math.min(size - 2, Math.floor(x))
  const j = Math.min(size - 2, Math.floor(y))
  const fx = x - i
  const fy = y - j
  const a = (j * size + i) * 3
  const b = a + 3
  const d = a + size * 3
  const e = d + 3
  for (let c = 0; c < 3; c++) {
    const top = light[a + c]! + (light[b + c]! - light[a + c]!) * fx
    out[c] = top + (light[d + c]! + (light[e + c]! - light[d + c]!) * fx - top) * fy
  }
}

/**
 * The bigger picture: the dawn under the ask (dither-field's shape) cropped to a square and held up
 * out of the dark like the traveller's square (lib/travellerLight), so each tile is printed to its
 * edges and reads as a tile, never a patch of sky. Painted once, when Ship first needs it.
 */
export function dawnPicture(): TilePicture {
  const map = paintShape('dawn', 0)
  const size = 96
  const light = new Float32Array(size * size * 3)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (DAWN_CROP.left + ((DAWN_CROP.right - DAWN_CROP.left) * i) / (size - 1)) * (map.width - 1)
      const y = (DAWN_CROP.top + ((DAWN_CROP.bottom - DAWN_CROP.top) * j) / (size - 1)) * (map.height - 1)
      const mi = Math.min(map.width - 2, Math.floor(x))
      const mj = Math.min(map.height - 2, Math.floor(y))
      const fx = x - mi
      const fy = y - mj
      const own: [number, number, number] = [0, 0, 0]
      for (let c = 0; c < 3; c++) {
        const a = map.data[(mj * map.width + mi) * 3 + c]!
        const b = map.data[(mj * map.width + mi + 1) * 3 + c]!
        const d = map.data[((mj + 1) * map.width + mi) * 3 + c]!
        const e = map.data[((mj + 1) * map.width + mi + 1) * 3 + c]!
        own[c] = ((a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy) / 255
      }
      const held = lit(own, own[0] > own[2] ? warm(DAWN_FLOOR.warm) : cool(DAWN_FLOOR.cool))
      const k = (j * size + i) * 3
      light[k] = held[0]
      light[k + 1] = held[1]
      light[k + 2] = held[2]
    }
  }
  return { size, light }
}

/** What a piece of the team's square shows this frame; painted again only when one of these changes. */
interface TeamLook {
  /** How much of it is printed, 0–1 (an even dither as it comes in), and how far its light is lifted to white. */
  cover: number
  white: number
  /** Built below this, in the square's v (past 1, nothing is built), and whether the line is still rising (its cells under it are white-hot). */
  lineV: number
  hot: number
  /** The light crossing the built square: where its middle is, along u + v (far off when there's none), how wide it is, and how far it lifts the light to white. */
  sheen: number
  sheenWidth: number
  sheenLift: number
  /** How far its quiet ground has taken on the bigger picture's light in the gap, once it has landed. */
  land: number
}

/** What a tile of the bigger picture shows this frame. */
interface TileLook {
  cover: number
  white: number
  sheen: number
}

/** A light image, and what it was last painted with, so an unchanged one is never painted again. */
interface Sheet {
  image: LightImage
  key: Float64Array
}
const KEY_SIZE = 8
/** The ways a square's edges are drawn in single cells (see edges). */
const EDGE = { dotted: 0, glint: 1, trace: 2 } as const

export function createJourneyScene(canvas: HTMLCanvasElement, options: JourneyOptions): JourneyScene | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const ctx = context
  const { still } = options
  const layer = createPrintLayer()

  /** The canvas in CSS px, its density, and the field's cell in CSS px. */
  const size = { width: 0, height: 0, dpr: 1, grain: 1.5 }
  /** The art's square: its middle and side; the team's square; the bigger picture and its tiles. */
  const layout = { cx: 0, cy: 0, art: 0, team: 0, big: 0, tile: 0, seam: 3 }

  const team: TilePicture = tilePicture()
  let dawn: TilePicture | null = null
  // The bigger picture is painted while the page is idle, so Ship never waits for it (it is painted
  // there and then if Ship comes first).
  const idle = window.requestIdleCallback ? (run: () => void) => window.requestIdleCallback(run, { timeout: 3000 }) : (run: () => void) => window.setTimeout(run, 400)
  const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout
  const dawnJob = idle(() => {
    dawn ??= dawnPicture()
  })
  /** What the square is built into: the Proto mark once it's read, the ring if it can't be, and until then nothing. */
  let figure: Figure | null = null
  void loadMark().then((mark) => {
    figure = mark ?? RING
    for (const sheet of pieces) sheet.key.fill(Number.NaN)
    state.dirty = true
    if (still) render()
  })

  const newSheet = (): Sheet => ({ image: lightImage(SAMPLING.most * SAMPLING.most), key: new Float64Array(KEY_SIZE).fill(Number.NaN) })
  const pieces = [newSheet(), newSheet(), newSheet(), newSheet()]
  const tiles = Array.from({ length: BIG * BIG }, newSheet)
  const cellList = new Int32Array(MAX_CELLS * 3)
  const cellAt = new Int32Array(2)
  const shade = new Float32Array(3)
  const other = new Float32Array(3)
  const box: Square = { x: 0, y: 0, size: 0 }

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
    /** Which piece (0–3) or tile (TILE_BASE + place) the pointer is over, or -1, and how far each is lifted for it. */
    hover: -1,
    hoverLift: new Float32Array(TARGETS),
    snapped: [true, false, false, false],
    snapAt: [-10, -10, -10, -10],
    liftAt: new Float32Array(TARGETS).fill(-10),
    /** Set by fill(): what's been answered, in place of the story's say on Team up and Build. */
    fill: null as { pieces: number; built: number; set: boolean } | null,
    /** When the built square was set off (-10 before), and when its edges last lit while it waits. */
    setAt: -10,
    setLit: -10,
    /** Under fill(), how far in each of the others has come, 0–1. */
    came: [1, 0, 0, 0],
    /** How far through Build's telling it is, in seconds (see BUILD_JOIN and the rest), and its week. */
    buildT: 0,
    buildWeek: -1,
    /** How far through Ship's telling it is, in seconds (see SHIP_GLIDE and the rest). */
    shipT: 0,
    /** When the square landed in the gap, or -1 before. */
    landAt: -1,
    /** When each tile of the bigger picture came to rest (it glints), and whether it has. */
    seatAt: new Float32Array(BIG * BIG).fill(-10),
    seated: new Uint8Array(BIG * BIG),
  }

  /**
   * Lights running round a piece's edges (every piece's, for -1, and a tile's, for TILE_BASE + place) out
   * from (x, y) on the canvas: a fixed pool, the oldest replaced first.
   */
  const traces = Array.from({ length: MAX_TRACES }, () => ({ target: 0, x: 0, y: 0, t: -10 }))
  let nextTrace = 0
  const sparks = {
    x: new Float32Array(MAX_SPARKS),
    y: new Float32Array(MAX_SPARKS),
    dx: new Float32Array(MAX_SPARKS),
    dy: new Float32Array(MAX_SPARKS),
    t: new Float32Array(MAX_SPARKS).fill(-10),
    life: new Float32Array(MAX_SPARKS),
    ink: new Uint8Array(MAX_SPARKS),
    next: 0,
  }
  /** Where each piece and tile is drawn this frame, for the pointer and the edge lights. */
  const placed = new Float32Array(TARGETS * 3)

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
    layout.team = art * LAYOUT.team
    layout.big = art * LAYOUT.big
    layout.tile = layout.big / BIG
    for (const sheet of [...pieces, ...tiles]) sheet.key.fill(Number.NaN)
    state.dirty = true
    state.refit = true
    // Drawn again at once: sizing the canvas clears it.
    render()
  }

  /** Paints a sheet only if what it shows has changed, and lays it over `square` either way. */
  function sheetFor(sheet: Sheet, square: Square, look: readonly number[], paint: (image: LightImage, index: number) => void, index: number) {
    const { image, key } = sheet
    const step = Math.max(size.grain * SAMPLING.cells, square.size / SAMPLING.most)
    let same = Math.abs(key[0]! - square.size) < 0.01
    for (let k = 0; k < look.length && same; k++) same = Math.abs(key[k + 1]! - look[k]!) < 0.002
    if (!same) {
      fitSquare(image, square, step)
      paint(image, index)
      key[0] = square.size
      for (let k = 0; k < look.length; k++) key[k + 1] = look[k]!
    }
    // Moved without painting again: only where it lies changes.
    image.x = square.x
    image.y = square.y
  }

  /**
   * Paints one piece of the team's square: its quarter of the landing's light, below the build's
   * line gone quiet round the mark, which shines out of it.
   */
  function paintPiece(image: LightImage, piece: number) {
    const [qx, qy] = QUARTERS[piece]!
    const across = image.width
    const data = image.data
    const fig = figure
    const built = look.lineV < 1
    for (let j = 0; j < across; j++) {
      const v = (qy + (j + 0.5) / across) / 2
      for (let i = 0; i < across; i++) {
        const u = (qx + (i + 0.5) / across) / 2
        readLight(team, u, v, shade)
        if (built && v >= look.lineV) {
          // Built: its light gone quiet on the cool ramp, or once it has landed the bigger
          // picture's in the gap.
          const bright = (shade[0]! + shade[1]! + shade[2]!) / 3
          const c = Math.round((LIGHT.ground[0] + (LIGHT.ground[1] - LIGHT.ground[0]) * bright) * (COOL_STEPS - 1)) * 3
          let r = COOL[c]!
          let g = COOL[c + 1]!
          let b = COOL[c + 2]!
          if (look.land > 0 && dawn) {
            readLight(dawn, ((GAP % BIG) + u) / BIG, (Math.floor(GAP / BIG) + v) / BIG, other)
            r += (other[0]! - r) * look.land
            g += (other[1]! - g) * look.land
            b += (other[2]! - b) * look.land
          }
          // The mark: the light lifted most of the way to white.
          const ink = fig ? fig.solid(u, v) : 0
          if (ink > 0) {
            r += (shade[0]! + (WHITE[0] - shade[0]!) * LIGHT.mark - r) * ink
            g += (shade[1]! + (WHITE[1] - shade[1]!) * LIGHT.mark - g) * ink
            b += (shade[2]! + (WHITE[2] - shade[2]!) * LIGHT.mark - b) * ink
          }
          // Just built, a little white-hot under the line; the crossing light brightens it again.
          const fresh = look.hot * clamp01(1 - (v - look.lineV) / 0.05) * 0.7
          const crossing = clamp01(1 - Math.abs(u + v - look.sheen) / look.sheenWidth) * look.sheenLift
          const white = Math.max(fresh, crossing)
          shade[0] = r + (WHITE[0] - r) * white
          shade[1] = g + (WHITE[1] - g) * white
          shade[2] = b + (WHITE[2] - b) * white
        }
        const o = (j * across + i) * 4
        data[o] = shade[0]! + (WHITE[0] - shade[0]!) * look.white
        data[o + 1] = shade[1]! + (WHITE[1] - shade[1]!) * look.white
        data[o + 2] = shade[2]! + (WHITE[2] - shade[2]!) * look.white
        data[o + 3] = look.cover
      }
    }
  }

  /** Paints one tile of the bigger picture: its share of the dawn, as lit as it is just now. */
  function paintTile(image: LightImage, place: number) {
    const look = tileLook
    const across = image.width
    const data = image.data
    const col = place % BIG
    const row = Math.floor(place / BIG)
    for (let j = 0; j < across; j++) {
      const v = (row + (j + 0.5) / across) / BIG
      for (let i = 0; i < across; i++) {
        const u = (col + (i + 0.5) / across) / BIG
        if (dawn) readLight(dawn, u, v, shade)
        else shade.fill(0)
        const white = Math.max(look.white, clamp01(1 - Math.abs(u + v - look.sheen) / SHEEN.width) * SHEEN.lift)
        const o = (j * across + i) * 4
        for (let c = 0; c < 3; c++) data[o + c] = shade[c]! + (WHITE[c]! - shade[c]!) * white
        data[o + 3] = look.cover
      }
    }
  }

  // Single cells: the outlines, the build's line, the edge lights and the sparks.
  let cellCount = 0
  /** Sets the cell under (x, y) on the canvas to `ink`. */
  function cell(x: number, y: number, ink: number) {
    const geometry = layer.geometry
    if (!geometry || cellCount >= MAX_CELLS) return
    printCellUnder(geometry, x, y, cellAt)
    const o = cellCount * 3
    cellList[o] = cellAt[0]!
    cellList[o + 1] = cellAt[1]!
    cellList[o + 2] = ink
    cellCount++
  }
  /**
   * Cells along a square's edges, a cell apart, drawn one of three ways (EDGE): dotted, `dash` cells
   * on and as many off, `amount` of them kept, in `ink`; glinting, `amount` of them kept at random,
   * white; or lit by the lights running round `target`'s edges (TRACE), white at their front and
   * cyan behind it.
   */
  function edges(square: Square, way: number, amount: number, ink = INK.white, dash = 2, target = 0) {
    const step = size.grain * 0.9
    const side = square.size
    const count = Math.max(4, Math.ceil(side / step))
    const reach = layout.team * 0.75
    for (let edge = 0; edge < 4; edge++) {
      for (let k = 0; k < count; k++) {
        const s = (k / count) * side
        const x = edge === 0 ? square.x + s : edge === 1 ? square.x + side : edge === 2 ? square.x + side - s : square.x
        const y = edge === 0 ? square.y : edge === 1 ? square.y + s : edge === 2 ? square.y + side : square.y + side - s
        const along = edge * side + s
        if (way === EDGE.dotted) {
          if (Math.floor(along / (size.grain * dash)) % 2 === 0 && cellHash(Math.round(along * 3), dash, 11) < amount) cell(x, y, ink)
        } else if (way === EDGE.glint) {
          if (cellHash(Math.round(x), Math.round(y), 5) < amount) cell(x, y, INK.white)
        } else {
          const light = lightAt(target, x, y, reach)
          if (light >= 0.04 && cellHash(Math.round(x * 2), Math.round(y * 2), 13) <= light * 1.4) cell(x, y, light > 0.55 ? INK.white : INK.cyan)
        }
      }
    }
  }

  /** Throws `count` sparks from (x, y): out along (nx, ny) if it's given, any way if not. */
  function throwSparks(x: number, y: number, count: number, reach: number, nx = 0, ny = 0, inks: readonly number[] = SPARK_INKS) {
    for (let i = 0; i < count; i++) {
      const aimed = nx !== 0 || ny !== 0
      const side = Math.random() < 0.5 ? -1 : 1
      const angle = aimed ? Math.atan2(ny * side, nx * side) + (Math.random() - 0.5) * 1.2 : Math.random() * Math.PI * 2
      const far = reach * (0.35 + 0.65 * Math.random())
      const k = sparks.next
      sparks.next = (k + 1) % MAX_SPARKS
      sparks.x[k] = x
      sparks.y[k] = y
      sparks.dx[k] = Math.cos(angle) * far
      sparks.dy[k] = Math.sin(angle) * far
      sparks.t[k] = state.t + Math.random() * 0.08
      sparks.life[k] = 0.45 + Math.random() * 0.35
      sparks.ink[k] = inks[Math.floor(Math.random() * inks.length)]!
    }
    busy(0.9)
  }

  /** Sets a light running round `target`'s edges (a piece, -1 for all four, TILE_BASE + place for a tile) out from (x, y). */
  function trace(target: number, x: number, y: number) {
    const slot = traces[nextTrace]!
    nextTrace = (nextTrace + 1) % MAX_TRACES
    slot.target = target
    slot.x = x
    slot.y = y
    slot.t = state.t
    busy(TRACE_S * 1.5)
  }

  /** How lit an edge cell of `target` at (x, y) is just now, by the lights running round it, 0–1. */
  function lightAt(target: number, x: number, y: number, reach: number) {
    let light = 0
    for (const slot of traces) {
      const q = (state.t - slot.t) / TRACE_S
      if (q < 0 || q > 1.5) continue
      if (slot.target !== target && !(slot.target === -1 && target < 4)) continue
      // The front runs out from where the light started; each cell lights as it passes and fades behind it.
      const behind = q * 1.25 - Math.hypot(x - slot.x, y - slot.y) / reach
      if (behind < 0) continue
      light = Math.max(light, clamp01(1 - behind / 0.35) * clamp01((1.5 - q) / 0.3))
    }
    return light
  }

  /** A piece has clicked in: its edges light from the middle of the square, and the seams it closed spark. */
  function click(piece: number) {
    state.snapAt[piece] = state.t
    trace(piece, layout.cx, layout.cy)
    const [qx, qy] = QUARTERS[piece]!
    const half = layout.team / 2
    for (let i = 0; i < 3; i++) {
      // Along its upright seam, thrown across it; along its level seam, thrown up and down.
      throwSparks(layout.cx, layout.cy + (qy ? 1 : -1) * half * (0.1 + 0.8 * Math.random()), 1, half * 0.3, 1, 0)
      throwSparks(layout.cx + (qx ? 1 : -1) * half * (0.1 + 0.8 * Math.random()), layout.cy, 1, half * 0.3, 0, 1)
    }
    busy(KNOCK_S)
    // The last one in: every piece's edges light together.
    if (state.snapped.every(Boolean)) trace(-1, layout.cx, layout.cy)
  }

  /** Where a tile of the bigger picture sits when it's home, into `box`, its seams `seam` wide. */
  function tileHome(place: number, seam: number, out: Square) {
    const left = layout.cx - layout.big / 2
    const top = layout.cy - layout.big / 2
    out.x = left + (place % BIG) * layout.tile + seam / 2
    out.y = top + Math.floor(place / BIG) * layout.tile + seam / 2
    out.size = layout.tile - seam
    return out
  }

  const look: TeamLook = { cover: 1, white: 0, lineV: 2, hot: 0, sheen: -9, sheenWidth: BUILT_SHEEN.width, sheenLift: BUILT_SHEEN.lift, land: 0 }
  const lookKey = [0, 0, 0, 0, 0, 0]
  const tileLook: TileLook = { cover: 1, white: 0, sheen: -9 }
  const tileKey = [0, 0, 0]

  /** Lays out and prints the frame, the canvas being at `where` on the screen (read afresh if not given). */
  function render(where: DOMRect = canvas.getBoundingClientRect()) {
    if (!size.width) return
    follow(where)
    const geometry = layer.geometry
    if (!geometry) return
    size.grain = geometry.grainPx / geometry.fieldDpr
    layout.seam = size.grain * LAYOUT.seamCells
    const t = state.t
    cellCount = 0
    layer.begin()

    const teamProgress = state.fill ? (state.came[1]! + state.came[2]! + state.came[3]!) / 3 : clamp01(state.at)
    const buildT = state.buildT
    const shipT = state.shipT
    const { level, week } = builtTo(buildT)
    const building = level > 0 && level < 1
    const join = ease(buildT / BUILD_JOIN)

    // The line the build has got to: up from under the mark's foot to over its top in even weeks,
    // the first bringing it in from under the square and the last taking it out over the top.
    const fig = figure ?? RING
    const dv = 1.5 / Math.max(8, layout.team / size.grain)
    const foot = fig.bottom + dv
    const head = fig.top - dv
    const step = 1 / BUILD_WEEKS
    const figureV = (q: number) => foot - q * (foot - head)
    const lineV =
      level <= 0
        ? 2
        : level < step
          ? 1 + (figureV(step) - 1) * (level / step)
          : level > 1 - step
            ? figureV(1 - step) + (-dv - figureV(1 - step)) * ((level - (1 - step)) / step)
            : figureV(level)

    // Ship: the bigger picture, once it has begun to gather.
    const landed = still ? (shipT >= SHIP_LAND ? 9 : -1) : state.landAt < 0 ? -1 : t - state.landAt
    const fuse = landed < 0 ? 0 : still ? 1 : ease((landed - FUSE_AT) / FUSE_S)
    const shipSeam = layout.seam * (1 - fuse)
    const sinceSheen = landed - SHEEN_AT
    const bigSheen = still || landed < SHEEN_AT || sinceSheen % SHEEN_EVERY > SHEEN_S ? -9 : ((sinceSheen % SHEEN_EVERY) / SHEEN_S) * 2.8 - 0.4
    if (shipT > 0 && !dawn) dawn = dawnPicture()
    if (shipT > 0 && dawn) {
      for (let place = 0; place < BIG * BIG; place++) {
        if (place === GAP) continue
        const order = GATHER_ORDER.indexOf(place as (typeof GATHER_ORDER)[number])
        const come = still ? 1 : ease((shipT - SHIP_GATHER - SHIP_GATHER_SPAN * Math.sqrt(order / (GATHER_ORDER.length - 1))) / SHIP_GATHER_EACH)
        if (come <= 0.01) continue
        if (!still && come >= 0.995 && !state.seated[place]) {
          state.seated[place] = 1
          state.seatAt[place] = t
        } else if (come < 0.9) state.seated[place] = 0
        tileHome(place, shipSeam, box)
        // From its own side, a third of a tile out, coming in as an even dither.
        const fromX = (place % BIG) - 1
        const fromY = place === 4 ? 1 : Math.floor(place / BIG) - 1
        const out = (layout.tile * 0.34 * (1 - come)) / Math.max(1, Math.hypot(fromX, fromY))
        box.x += fromX * out
        box.y += fromY * out - layout.tile * 0.04 * state.hoverLift[TILE_BASE + place]! - lifted(TILE_BASE + place)
        const steps = Math.abs((place % BIG) - (GAP % BIG)) + Math.abs(Math.floor(place / BIG) - Math.floor(GAP / BIG))
        const since = landed < 0 ? -1 : landed - steps * SPREAD_STEP
        const whole = still ? 1 : since <= 0 ? 0 : ease(since / SPREAD_S)
        const glint = still ? 0 : Math.max(clamp01(1 - (t - state.seatAt[place]!) / 0.45) * 0.2, since <= 0 ? 0 : clamp01(1 - since / 0.6) * 0.3)
        tileLook.cover = Math.round(clamp01(come * 1.6) * (LIGHT.waiting + (1 - LIGHT.waiting) * whole) * 64) / 64
        tileLook.white = Math.round(glint * 24) / 24
        tileLook.sheen = bigSheen
        tileKey[0] = tileLook.cover
        tileKey[1] = tileLook.white
        tileKey[2] = tileLook.sheen
        const sheet = tiles[place]!
        sheetFor(sheet, box, tileKey, paintTile, place)
        layer.print(sheet.image, { seed: tileLook.cover < 1 ? ORDERED_CLEAR : undefined })
        place3(TILE_BASE + place)
        // Its edges as the light gets to it.
        if (glint > 0.05) edges(box, EDGE.glint, glint)
      }
      // The gap, waiting: its outline, dotted, breathing a little.
      if (shipT < SHIP_LAND) {
        tileHome(GAP, layout.seam, box)
        const breath = still ? 0.6 : 0.45 + 0.25 * Math.sin(t * 5)
        const shown = clamp01((shipT - SHIP_GATHER) / 0.5) * breath
        edges(box, EDGE.dotted, shown, INK.pale, 3)
      }
    }

    // The team's square: where it is, and how big, on its way to the gap.
    const glide = ease(shipT / SHIP_GLIDE)
    const settle = ease((shipT - SHIP_SETTLE_AT) / SHIP_SETTLE)
    tileHome(GAP, shipSeam, box)
    const gapX = box.x + box.size / 2
    const gapY = box.y + box.size / 2
    const shipSide = box.size * (1 + SHIP_NEAR * (1 - settle))
    const side = layout.team + (shipSide - layout.team) * glide
    const midX = layout.cx + (gapX - layout.cx) * glide
    const midY = layout.cy + (gapY - layout.cy) * glide + (still ? 0 : Math.sin(t * 3.4) * layout.tile * 0.01 * glide * (1 - settle))
    // The knock: each piece going in pushes the square a little the way it came, and it settles back.
    let knockX = 0
    let knockY = 0
    for (let piece = 1; piece < 4; piece++) {
      const q = (t - state.snapAt[piece]!) / KNOCK_S
      if (q <= 0 || q >= 1) continue
      const [fx, fy] = FROM[piece]!
      const push = (Math.sin(q * Math.PI) * side * 0.012) / Math.hypot(fx, fy)
      knockX -= fx * push
      knockY -= fy * push
    }
    // Set to go: it hops.
    const sinceSet = still ? -1 : t - state.setAt
    const hop = sinceSet >= 0 && sinceSet < SET_HOP_S ? Math.sin((sinceSet / SET_HOP_S) * Math.PI) * side * 0.035 : 0
    // Between the pieces, the seams: open until Build closes them.
    const seam = layout.seam * (1 - join)
    const half = (side - seam) / 2

    // Show up: the slots the others could fill, dotted, as long as they're empty.
    const arrive = state.begun ? ease((t - state.beganAt) / ARRIVE_S) : 0
    if (shipT <= 0) {
      for (let piece = 1; piece < 4; piece++) {
        const left = state.fill ? 1 - ease(state.came[piece]!) : 1 - teamProgress
        const shown = left * arrive * 0.85
        if (shown <= 0.02) continue
        const [qx, qy] = QUARTERS[piece]!
        box.x = midX - side / 2 + qx * (half + seam)
        box.y = midY - side / 2 + qy * (half + seam)
        box.size = half
        edges(box, EDGE.dotted, shown, INK.dusk, 2)
      }
    }

    // The four pieces.
    const sheen = buildT - BUILD_END
    look.lineV = lineV
    look.hot = building ? 1 : 0
    look.sheen = still || sheen <= 0 || sheen >= BUILD_SHEEN ? -9 : (sheen / BUILD_SHEEN) * 2.6 - 0.3
    look.sheenWidth = BUILT_SHEEN.width
    look.sheenLift = BUILT_SHEEN.lift
    // Once it's in, the light that crosses the bigger picture crosses it too, where it is in that.
    if (landed >= 0 && bigSheen > -9) {
      look.sheen = bigSheen * BIG - (GAP % BIG) - Math.floor(GAP / BIG)
      look.sheenWidth = SHEEN.width * BIG
      look.sheenLift = SHEEN.lift
    }
    look.land = landed < 0 ? 0 : still ? 1 : ease(landed / 0.5)
    for (let piece = 0; piece < 4; piece++) {
      let ox = knockX
      let oy = knockY - hop
      let cover = 1
      if (piece === 0) {
        cover = arrive
        oy += (1 - arrive) * FROM[0]![1] * side
      } else {
        const p = state.fill ? ease(state.came[piece]!) : ease((teamProgress - TEAM_DELAY[piece]!) / TEAM_EACH)
        if (p <= 0) continue
        if (!still && p >= 0.995 && !state.snapped[piece]) {
          state.snapped[piece] = true
          click(piece)
        } else if (p < 0.98) state.snapped[piece] = false
        ox += FROM[piece]![0] * side * (1 - p)
        oy += FROM[piece]![1] * side * (1 - p)
        cover = clamp01(p * 1.8)
      }
      if (cover <= 0.01) continue
      oy -= side * 0.03 * state.hoverLift[piece]! + lifted(piece)
      const [qx, qy] = QUARTERS[piece]!
      box.x = midX - side / 2 + qx * (half + seam) + ox
      box.y = midY - side / 2 + qy * (half + seam) + oy
      box.size = half
      place3(piece)
      const flash = still ? 0 : clamp01(1 - (t - state.snapAt[piece]!) / 0.6) * 0.5
      look.cover = Math.round(cover * 32) / 32
      look.white = Math.round(flash * 24) / 24
      lookKey[0] = look.cover
      lookKey[1] = look.white
      lookKey[2] = look.lineV
      lookKey[3] = look.sheen
      lookKey[4] = look.land
      lookKey[5] = look.hot
      const sheet = pieces[piece]!
      sheetFor(sheet, box, lookKey, paintPiece, piece)
      layer.print(sheet.image, { seed: look.cover < 1 ? ORDERED_CLEAR : undefined })
    }

    // The build's line: a row of white cells right across the square, where it has got to; it
    // sparks where it's about to rise from as each week begins.
    if (building && shipT <= 0) {
      const y = midY - side / 2 + lineV * side
      const count = Math.ceil(side / (size.grain * 0.9))
      for (let k = 0; k <= count; k++) cell(midX - side / 2 + (k / count) * side, y, INK.white)
      if (!still && week !== state.buildWeek && week >= 0) {
        for (let i = 0; i < 5; i++) throwSparks(midX - side / 2 + side * Math.random(), y, 1, side * 0.06, 0, -1)
      }
    }
    state.buildWeek = week

    // The lights running round the pieces' and tiles' edges.
    for (let target = 0; target < TARGETS; target++) {
      const o = target * 3
      if (!placed[o + 2]) continue
      let any = false
      for (const slot of traces) if (state.t - slot.t < TRACE_S * 1.5 && (slot.target === target || (slot.target === -1 && target < 4))) any = true
      if (!any) continue
      box.x = placed[o]!
      box.y = placed[o + 1]!
      box.size = placed[o + 2]!
      edges(box, EDGE.trace, 1, INK.white, 2, target)
    }
    placed.fill(0)

    // Sparks: thrown fast, slowing as they go, thinning out as they die.
    for (let k = 0; k < MAX_SPARKS; k++) {
      const q = (t - sparks.t[k]!) / sparks.life[k]!
      if (q < 0 || q >= 1) continue
      if (q > 0.6 && cellHash(k, Math.floor(t * 30), 7) < (q - 0.6) / 0.4) continue
      const out = 1 - (1 - q) * (1 - q)
      cell(sparks.x[k]! + sparks.dx[k]! * out, sparks.y[k]! + sparks.dy[k]! * out, sparks.ink[k]!)
    }

    if (cellCount > 0) layer.cells(cellList, cellCount)
    layer.end(ctx)
    state.dirty = false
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

  /** Notes where `target` (a piece or a tile) is drawn this frame, from `box`. */
  function place3(target: number) {
    placed[target * 3] = box.x
    placed[target * 3 + 1] = box.y
    placed[target * 3 + 2] = box.size
  }

  /** How far a piece or tile pressed just now is lifted, in CSS px. */
  function lifted(target: number) {
    const q = (state.t - state.liftAt[target]!) / 0.55
    return q <= 0 || q >= 1 ? 0 : Math.sin(q * Math.PI) * layout.team * 0.04
  }

  /** Which piece (0–3) or tile (TILE_BASE + place) is at (x, y) on the canvas, or -1. */
  function under(x: number, y: number) {
    if (state.at > 2.5 && state.shipT > SHIP_GATHER) {
      const left = layout.cx - layout.big / 2
      const top = layout.cy - layout.big / 2
      const col = Math.floor((x - left) / layout.tile)
      const row = Math.floor((y - top) / layout.tile)
      if (col < 0 || row < 0 || col >= BIG || row >= BIG) return -1
      return TILE_BASE + row * BIG + col
    }
    const half = layout.team / 2
    const col = x < layout.cx - half || x > layout.cx + half ? -1 : x < layout.cx ? 0 : 1
    const row = y < layout.cy - half || y > layout.cy + half ? -1 : y < layout.cy ? 0 : 1
    return col < 0 || row < 0 ? -1 : row * 2 + col
  }

  // The field's cells, once it has drawn and whenever its density changes: the scene's are the same.
  const stopField = options.watchField?.((field) => {
    layer.setField(field)
    state.dirty = true
    state.refit = true
  })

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
      // Under fill(), the others come in one after another as they're answered for, each waiting
      // for the one before to be well on its way, and go back out faster if an answer is taken back.
      const fill = state.fill
      let came = false
      if (fill) {
        for (let piece = 1; piece < 4; piece++) {
          const to = piece <= fill.pieces ? 1 : 0
          const was = state.came[piece]!
          if (still) state.came[piece] = to
          else if (to > was) state.came[piece] = piece === 1 || state.came[piece - 1]! > 0.35 ? Math.min(1, was + dt / 0.9) : was
          else if (to < was) state.came[piece] = Math.max(0, was - dt / 0.5)
          if (state.came[piece] !== was) came = true
        }
      }
      // Build runs on the clock once the story's reached it and the pieces are all in; if the story
      // has gone on to Ship it hurries to finish; and it runs back out, quickly, if the story goes
      // back (once Ship has run back out itself). Under fill() it runs as far as it's been let.
      const buildWas = state.buildT
      const letTo = !fill || fill.pieces < 3 ? 0 : fill.built >= 1 ? BUILD_FULL : fill.built > 0 ? BUILD_JOIN + fill.built * BUILD_WEEKS * BUILD_WEEK : 0
      if (still) state.buildT = fill && state.target < 2.5 ? letTo : state.at >= 2 ? BUILD_FULL : 0
      else if (state.target >= 2.5) {
        // Under fill() the pieces may still be on their way (sent with the scene off screen): it waits for them.
        if (!fill || state.snapped.every(Boolean)) state.buildT = Math.min(BUILD_FULL, state.buildT + dt * (state.buildT < BUILD_END ? 5 : 1))
      } else if (fill) {
        const to = state.snapped.every(Boolean) ? letTo : 0
        if (state.buildT < to) state.buildT = Math.min(to, state.buildT + dt)
        else if (state.shipT <= 0) state.buildT = Math.max(to, state.buildT - dt * 3)
      } else if (state.target >= 1.5) state.buildT = state.snapped.every(Boolean) ? Math.min(BUILD_FULL, state.buildT + dt) : state.buildT
      else if (state.shipT <= 0) state.buildT = Math.max(0, state.buildT - dt * 3)
      // Set to go: once, when the last answer is in and the square stands built (after the build, if
      // they came together). Its edges light and spark in the cool ramp and the warm accent; while
      // it waits to be sent, they light again now and then. An answer taken back unsets it.
      if (!fill?.set) state.setAt = -10
      else if (!still && state.shipT <= 0 && state.target < 2.5 && state.buildT >= BUILD_FULL) {
        if (state.setAt < 0) {
          state.setAt = t
          state.setLit = t
          trace(-1, layout.cx, layout.cy)
          const half = layout.team / 2
          for (const [nx, ny] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            for (let i = 0; i < 6; i++) {
              const along = (Math.random() - 0.5) * half * 1.8
              throwSparks(layout.cx + nx * half + ny * along, layout.cy + ny * half + nx * along, 1, half * 0.5, nx, ny, SET_INKS)
            }
          }
          busy(SET_HOP_S)
        } else if (t - state.setLit > SET_AGAIN_S) {
          state.setLit = t
          trace(-1, layout.cx, layout.cy)
        }
      }
      // Ship runs on the clock once the story's reached it and the thing is built, and back out
      // quickly if the story goes back.
      const shipWas = state.shipT
      if (still) state.shipT = state.at >= STAGES - 1 ? SHIP_LAND : 0
      else if (state.target >= 2.5 && state.buildT >= BUILD_END) state.shipT = Math.min(SHIP_LAND, state.shipT + dt)
      else state.shipT = Math.max(0, state.shipT - dt * 3)
      if (state.shipT < SHIP_LAND) state.landAt = -1
      else if (!still && state.landAt < 0) {
        state.landAt = t
        // It lands: its four sides spark, into the tiles it now sits between.
        tileHome(GAP, 0, box)
        const mx = box.x + box.size / 2
        const my = box.y + box.size / 2
        for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) throwSparks(mx + (sx * box.size) / 2, my + (sy * box.size) / 2, 4, box.size * 0.5, sx, sy)
        busy(SHEEN_AT)
      }
      // The pointer's piece lifts a little, and settles when it leaves.
      let easing = false
      for (let k = 0; k < state.hoverLift.length; k++) {
        const to = k === state.hover ? 1 : 0
        const was = state.hoverLift[k]!
        if (was === to) continue
        const next = still ? to : was + (to - was) * Math.min(1, dt * 12)
        state.hoverLift[k] = Math.abs(next - to) < 0.01 ? to : next
        easing = true
      }
      // Printed only while something moves: the story changing, a stage telling itself, the pointer's
      // lift, a light or a spark, the finished picture's light crossing it, or the page moving it.
      const sinceSheen = state.landAt < 0 ? -1 : t - state.landAt - SHEEN_AT
      const sheenOn = sinceSheen >= 0 && sinceSheen % SHEEN_EVERY <= SHEEN_S + 0.1
      const moving =
        state.dirty ||
        easing ||
        came ||
        state.at !== wasAt ||
        state.buildT !== buildWas ||
        state.shipT !== shipWas ||
        t < state.busyUntil ||
        t - state.beganAt < ARRIVE_S + 0.1 ||
        (state.shipT > 0 && state.shipT < SHIP_LAND) ||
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
      state.snapped = [true, false, false, false]
      state.buildT = 0
      state.buildWeek = -1
      state.shipT = 0
      state.landAt = -1
      state.seated.fill(0)
      for (const slot of traces) slot.t = -10
      sparks.t.fill(-10)
      state.dirty = true
    },
    story(at) {
      state.target = at
      if (still) {
        state.at = Math.round(at)
        state.buildT = state.fill && state.target < 2.5 ? state.buildT : state.at >= 2 ? BUILD_FULL : 0
        state.shipT = state.at >= STAGES - 1 ? SHIP_LAND : 0
        state.dirty = true
        render()
      }
    },
    fill(count, built, set = false) {
      state.fill = { pieces: Math.max(0, Math.min(3, Math.round(count))), built: clamp01(built), set }
      state.dirty = true
    },
    pointer(x, y = 0) {
      state.hover = x === null ? -1 : under(x, y)
    },
    tap(x, y) {
      if (still) return
      throwSparks(x, y, 8, layout.team * 0.1)
      const target = under(x, y)
      if (target < 0) return
      // The piece or tile pressed lifts, and a light runs round its edges out from the press.
      if (target >= TILE_BASE || state.at < 1.5) {
        state.liftAt[target] = state.t
        trace(target, x, y)
        busy(0.6)
      }
    },
    destroy() {
      cancelIdle(dawnJob)
      stopField?.()
      layer.destroy()
    },
  }
}
