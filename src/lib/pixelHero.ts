// The landing's opening, as data. A sky of square cells fills the first screen, with a window of
// harbor carved out around the name. Scrolling drains the sky from its far corners in hard steps
// while a 14 × 14 tile, hidden in the window behind the name, fills in from its edge; then the
// tile flies on an arc into the square slot after "Proto". No DOM here: PixelHero measures,
// scrolls and paints.
//
// The sequence, its noise and its timing follow andreas.vision's opening, used with its author's
// permission. Proto's part is the colour: the sky takes the field's sweep (sky, iris, rose,
// lagoon) on harbor, so the window and the drained screen are harbor rather than paper white.

/**
 * CSS px per cell of the layout: the measure the window, the horizon and the tile are set out in.
 * The stylesheet sets it (see .stage's --cell), smaller on a phone.
 */
export const CELL = 22
/**
 * Sky squares per side of a layout cell. The sky is drawn this much finer than the layout it's
 * set out in, so every square of it splits in four while its clouds, its window and its horizon
 * keep their places.
 */
export const SPLIT = 2
/** The sky's squares, in CSS px, for a layout's cell. */
export const grainOf = (cell: number) => cell / SPLIT
/** Squares per side of the tile that flies into the slot: fourteen layout cells, at the sky's grain. */
export const ACROSS = 14 * SPLIT
export const SEED = 12
/**
 * The sky's ragged bottom edge: where it comes lowest it stops at least this many cells above the
 * screen's foot, so a strip of harbor always runs under it, and elsewhere it rises up to WOBBLE
 * more.
 */
export const FLOOR = 0.5
export const WOBBLE = 3
/** The clouds drift one screen width in this many seconds. */
export const WIND = 40
/** The sky comes up on load over this long, in this many steps, out from the tile. */
export const SPREAD_MS = 900
export const STEPS = 12
/** The drain's steps: a tick, not a fade. */
export const DRAIN_STEPS = Math.max(2, Math.round(STEPS * 0.6))
/** Where in the hold the second line comes in. */
export const SWAP = 0.62
/** When the opening has finished coming up. */
export const ARRIVED_MS = SPREAD_MS + 300
/** The drift redraws at most this many times a second. */
export const DRIFT_FPS = 24
/** Cells per side of the little tile each letter's mark is drawn from. */
export const SEED_ACROSS = 4
/** The tone that is the ground itself: drawn as nothing. */
export const GROUND = 4
/**
 * A patch of sky this many squares or fewer (three layout cells' worth), cut off from the rest by
 * the ground or the window, isn't drawn: it would read as a stray pixel, not a cloud.
 */
export const LOOSE = 3 * SPLIT * SPLIT

export type Rect = { x: number; y: number; w: number; h: number }
export type Box = { x: number; y: number; size: number }
/** One cell of the sky: tone 0 is the strongest colour, 4 the harbor ground. */
export type Spot = Rect & { tone: number }
export type Cell = Spot & { hue: number }
export type TileCell = { tone: number; hue: number; order: number }

/** The screen and where its copy sits, in CSS px from the top left of the held screen. */
export type Layout = {
  width: number
  height: number
  /** CSS px per cell. */
  cell: number
  /** The name: the window is carved around it. */
  title: Rect
  /** The square after "Proto" the tile lands in. */
  slot: Box
}

/** The window's tone at a point, its ragged edge slid `shift` px with the clouds: -1 is open sky. */
export type Carve = (x: number, y: number, shift?: number) => number

export type Scene = {
  layout: Layout
  carve: Carve
  /** The tile's square at rest: centred on the name, snapped to the grid. */
  home: Box
  /** The sky's cells, by their index in the full grid: every cell outside the tile's square. */
  keep: number[]
  /** When each kept cell drains, 0 by the tile to 1 at the far corners. */
  order: Float32Array
  /** Each cell's hue in the full grid: fixed to the screen, so the clouds drift through it. */
  hues: Uint8Array
  /**
   * The sky's squares, fixed to the screen with their hues; each skyAt gives them the tones of its
   * moment, so a sky holds only until the next one is made.
   */
  squares: Cell[]
  /** How much each square's noise is pulled toward colour, by how near the name it is (see FILL). */
  pull: Float32Array
  /** The tile in its own colours. */
  tile: TileCell[]
  /** Each tile cell's index in the full grid where the tile rests, -1 off the screen. */
  under: Int32Array
}

/**
 * The sky at one moment of its drift: the kept cells, and the cells under the tile's square, which
 * the tile wears until its own colours come through, so it moves with the clouds and can't be seen.
 * null is no cell.
 */
export type Sky = { cells: (Cell | null)[]; camo: (Cell | null)[] }

export type Pose = {
  /** How far the sky has come up on load, and the tile with it. */
  ge: number
  fe: number
  /** The drain, 1 to 0 in DRAIN_STEPS steps. */
  at: number
  /** The flight, eased, 0 at home to 1 in the slot. */
  et: number
  /** Sky cells with an order below this are drawn. */
  threshold: number
  box: Box
  landed: boolean
  swapped: boolean
  /** The first line's way out, 0 to 1. */
  out: number
}

/** Rects to fill, flat [x, y, w, h, …] in CSS px, by fill: hue × 5 + tone. */
export type Paint = Map<number, number[]>
export type Frame = { sky: Paint; tile: Paint }

// Colour. Tones 0 and 2 are a hue's light and deep, 1 and 3 their checkers (light with deep, deep
// with harbor), 4 the harbor itself. Toward harbor is toward the window.

/** The field's samples, as in index.css. Lagoon has no light there; this is it lifted the same way. */
export const HUES = [
  { name: 'sky', light: '#7cc7f4', deep: 'rgb(26 143 192)' },
  { name: 'iris', light: '#ab9dff', deep: 'rgb(122 110 224)' },
  { name: 'rose', light: '#f4a2c0', deep: 'rgb(194 64 122)' },
  { name: 'lagoon', light: '#8cd4e3', deep: 'rgb(63 184 208)' },
] as const
export const HARBOR = '#000'

/** --field-sweep: 115deg, sky at 0%, iris at 38%, rose at 62%, lagoon at 100%. */
const SWEEP = (115 * Math.PI) / 180
const SWEEP_X = Math.sin(SWEEP)
const SWEEP_Y = -Math.cos(SWEEP)
const STOPS = [0, 0.38, 0.62, 1]
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** A 4 × 4 ordered-dither threshold for a cell, in (0, 1). */
export const bayer = (col: number, row: number) => (BAYER[(row & 3) * 4 + (col & 3)]! + 0.5) / 16

/** Where a point falls along the sweep, in stops: 0 sky, 1 iris, 2 rose, 3 lagoon. */
export function sweepAt(x: number, y: number, width: number, height: number) {
  const length = Math.abs(width * SWEEP_X) + Math.abs(height * SWEEP_Y)
  const t = clamp01(((x - width / 2) * SWEEP_X + (y - height / 2) * SWEEP_Y) / length + 0.5)
  let i = 1
  while (i < STOPS.length - 1 && t > STOPS[i]!) i++
  return i - 1 + clamp01((t - STOPS[i - 1]!) / (STOPS[i]! - STOPS[i - 1]!))
}

/** A cell's hue: solid through the middle of each stretch of the sweep, dithered across its seams. */
export function hueAt(col: number, row: number, cols: number, rows: number) {
  const along = sweepAt(col + 0.5, row + 0.5, cols, rows)
  const base = Math.min(2, Math.floor(along))
  return smooth(0.3, 0.7, along - base) > bayer(col, row) ? base + 1 : base
}

// Noise: an integer hash, value noise over it, and three octaves of that.

export function hash3(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function valueNoise(x: number, y: number, s: number) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = hash3(x0, y0, s) + (hash3(x0 + 1, y0, s) - hash3(x0, y0, s)) * sx
  const bottom = hash3(x0, y0 + 1, s) + (hash3(x0 + 1, y0 + 1, s) - hash3(x0, y0 + 1, s)) * sx
  return top + (bottom - top) * sy
}

export const fbm = (x: number, y: number, s: number) =>
  0.6 * valueNoise(x, y, s) + 0.3 * valueNoise(x * 2, y * 2, s + 1) + 0.1 * valueNoise(x * 4, y * 4, s + 2)

/** How much an edge has moved under the drift: 0 when nothing drifts. */
function edgeNoise(x: number, y: number, shift: number, s: number) {
  if (shift === 0) return 0
  const o = shift / 48
  return valueNoise(x + o, y, s) - valueNoise(x, y, s)
}

const CUTS = [0.42, 0.49, 0.55, 0.61]
/** A noise value to a tone: low is the strongest colour, high is the ground. */
export function toneOf(v: number) {
  let tone = 0
  while (tone < CUTS.length && v >= CUTS[tone]!) tone++
  return tone
}

/** A seeded run of numbers in [0, 1). */
export function sequence(seed: number) {
  let t = seed >>> 0
  return () => {
    t = (t + 1831565813) >>> 0
    let n = Math.imul(t ^ (t >>> 15), t | 1)
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

/** v in [0, 1] rounded up to the next of `steps` steps, so it moves in ticks. */
export const stepped = (v: number, steps: number) => (v <= 0 ? 0 : v >= 1 ? 1 : Math.ceil(v * steps) / steps)
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

// The sky.

/**
 * The sky's tones, cell by cell, row by row. The noise is stretched wide and flat, scales with the
 * screen's width rather than the cell, and in places snaps to blocks of three cells. `shift` slides
 * the noise under the grid, so the clouds step across a whole cell at a time.
 */
export function field(width: number, height: number, cell: number, seed: number, shift = 0): Spot[] {
  const cells: Spot[] = []
  for (let y = 0; y < height; y += cell)
    for (let x = 0; x < width; x += cell) {
      const w = Math.min(cell, width - x)
      const h = Math.min(cell, height - y)
      cells.push({ x, y, w, h, tone: toneAt(x + w / 2, y + h / 2, width, cell, seed, shift) })
    }
  return cells
}

/** The field's tone at a cell's middle (sx, sy) for a screen `width` wide (see field). */
function toneAt(mx: number, sy: number, width: number, cell: number, seed: number, shift: number, pull = 0) {
  const c = 2.4 / width
  const block = cell * 3
  const sx = mx + shift
  const blocky = valueNoise(sx * c * 1.3, sy * c * 1.3, seed + 7) > 0.6
  const nx = blocky ? Math.floor(sx / block) * block + block / 2 : sx
  const ny = blocky ? Math.floor(sy / block) * block + block / 2 : sy
  return toneOf(fbm(nx * c, ny * c * 2.2, seed) - pull)
}

/**
 * The sky's bottom edge, over squares `cell` px a side set out in layout cells of `unit` px. It sits
 * on `line`, dropping up to `wobble` further in places; above it a layout cell's depth of ground
 * and of checker, below it a few stray squares of ground, then nothing. Its shape is the layout's;
 * only its steps are the squares'.
 */
export function horizon(cells: Spot[], cell: number, line: number, wobble: number, seed: number, shift = 0, unit = cell) {
  const per = Math.max(1, Math.round(unit / cell))
  const base = Math.floor(line / cell)
  const rows = Math.max(1, Math.round(wobble / cell))
  const off = shift / unit
  // Each column's edge row, worked out once for the column.
  const edges = new Map<number, number>()
  const edgeRow = (col: number) => {
    let edge = edges.get(col)
    if (edge === undefined) {
      const d = col / per + off
      const p = clamp01((fbm(d * 0.09, 0.5, seed) + 0.45 * hash3(Math.floor(d / 3), 0, seed + 9) - 0.42) / 0.7)
      edges.set(col, (edge = base + Math.round((1 - p) * rows)))
    }
    return edge
  }
  return cells.map((spot): Spot | null => {
    const col = Math.round(spot.x / cell)
    const row = Math.round(spot.y / cell)
    const edge = edgeRow(col)
    if (row < edge - 2 * per) return spot
    const h = edgeNoise((col / per) * 0.35, (row / per) * 0.8, shift, seed + 4)
    if (row >= edge - per && row < edge) return { ...spot, tone: GROUND }
    if (row < edge - per && hash3(Math.floor(col / 2), row, seed + 7) < 0.5 + h) return { ...spot, tone: 3 }
    if (row < edge) return spot
    if (row < edge + 3 * per && hash3(col, row, seed + 5) < 0.05 + h) return { ...spot, tone: GROUND }
    return null
  })
}

const MARGIN = 1.5
const JITTER = 2
/** However the edge is roughened, the window stays open this many cells around the copy. */
export const CLEAR = 1.5
/**
 * Round the window, the sky's own holes fill in: its noise is pulled toward colour by `lift` out
 * to `near` cells from the name, less and less out to `far`, so a hole drifting toward the name
 * closes up as it comes, and the window is the only harbor beside it.
 */
export const FILL = { lift: 0.12, near: 4, far: 13 }
const RINGS = [GROUND, 3, 2, 1]

/**
 * The window around the copy: ground inside the rects and for a cell and a half to three and a
 * half around them, then a ring each of tones 3, 2 and 1, its edge roughened by noise. -1 where the
 * window doesn't reach. The roughness rides on the clouds (`shift`, as the sky's), so the edge
 * stirs as they pass; it never comes in closer than CLEAR cells to the copy, so the name keeps a
 * little room, and no farther out than that, so the sky stays close round it.
 */
export function carve(rects: Rect[], cell: number, seed: number): Carve {
  return (x, y, shift = 0) => {
    let near = Infinity
    for (const r of rects)
      near = Math.min(near, Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)))
    const d = near / cell
    if (d <= CLEAR) return GROUND
    // Past the farthest the roughened rings can reach, there's no need to roughen them.
    if (d - MARGIN - JITTER > RINGS.length - 1) return -1
    const jitter = (fbm((x + shift) / (cell * 4), y / (cell * 3), seed + 21) - 0.5) * 2 * JITTER
    const a = Math.max(0, d - MARGIN + Math.min(jitter, MARGIN - CLEAR))
    return a === 0 ? GROUND : (RINGS[Math.ceil(a)] ?? -1)
  }
}

/**
 * When each cell of a cols × rows grid goes, by its distance from `centre` (in cells) against the
 * farthest corner's, with a little noise: 0 by the centre, 1 at the far corners.
 */
export function radialOrder(cols: number, rows: number, centre: { x: number; y: number }, seed: number) {
  const next = sequence(seed)
  const far = Math.max(
    Math.hypot(centre.x, centre.y),
    Math.hypot(cols - centre.x, centre.y),
    Math.hypot(centre.x, rows - centre.y),
    Math.hypot(cols - centre.x, rows - centre.y),
  )
  const order = new Float32Array(cols * rows)
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++)
      order[row * cols + col] = Math.min(1, (Math.hypot(col + 0.5 - centre.x, row + 0.5 - centre.y) / far) * 0.82 + next() * 0.18)
  return order
}

/**
 * A square tile of `across` cells: the same sky at a size of one, with no ground in it, its own
 * sweep of hues, and its cells ordered out from its centre, so it fills from its edge inward.
 */
export function tileOf(across: number, seed: number): TileCell[] {
  const c = 2.4 / across
  const half = across / 2
  const cells: TileCell[] = []
  for (let row = 0; row < across; row++)
    for (let col = 0; col < across; col++) {
      const x = col + 0.5
      const y = row + 0.5
      const blocky = valueNoise(x * c * 1.3, y * c * 1.3, seed + 7) > 0.6
      const nx = blocky ? Math.floor(x / 3) * 3 + 1.5 : x
      const ny = blocky ? Math.floor(y / 3) * 3 + 1.5 : y
      const tone = toneOf(fbm(nx * c, ny * c * 2.2, seed))
      const spread = Math.min(1, Math.hypot((x - half) / half, (y - half) / half) / Math.SQRT2) * 0.82
      cells.push({
        tone: tone === GROUND ? 3 : tone,
        hue: hueAt(col, row, across, across),
        order: spread + hash3(Math.round(x), Math.round(y), seed + 3) * 0.18,
      })
    }
  return cells
}

export function buildScene(layout: Layout): Scene {
  const { width, height, title, cell } = layout
  const grain = grainOf(cell)
  const carveAt = carve([title], cell, SEED)
  const grid = field(width, height, grain, SEED)
  const cols = Math.ceil(width / grain)
  const rows = Math.ceil(height / grain)

  const hues = new Uint8Array(grid.length)
  grid.forEach((spot, i) => (hues[i] = hueAt(Math.round(spot.x / grain), Math.round(spot.y / grain), cols, rows)))

  const size = ACROSS * grain
  const home = {
    x: Math.round(width / 2 / grain - ACROSS / 2) * grain,
    y: Math.round((title.y + title.h / 2) / grain - ACROSS / 2) * grain,
    size,
  }
  const inside = (s: Spot) => s.x >= home.x && s.x < home.x + size && s.y >= home.y && s.y < home.y + size
  const keep = grid.flatMap((spot, i) => (inside(spot) ? [] : [i]))
  const radial = radialOrder(cols, rows, { x: (home.x + size / 2) / grain, y: (home.y + size / 2) / grain }, SEED)
  const order = Float32Array.from(keep, (i) => radial[Math.floor(grid[i]!.y / grain) * cols + Math.floor(grid[i]!.x / grain)]!)

  const tile = tileOf(ACROSS, SEED)
  const homeCol = home.x / grain
  const homeRow = home.y / grain
  const under = Int32Array.from(tile, (_, k) => {
    const col = homeCol + (k % ACROSS)
    const row = homeRow + Math.floor(k / ACROSS)
    return col >= 0 && col < cols && row >= 0 && row < rows ? row * cols + col : -1
  })

  const squares = grid.map((spot, i): Cell => ({ ...spot, hue: hues[i]! }))
  const pull = Float32Array.from(squares, (square) => {
    const x = square.x + square.w / 2
    const y = square.y + square.h / 2
    const d = Math.hypot(Math.max(title.x - x, 0, x - title.x - title.w), Math.max(title.y - y, 0, y - title.y - title.h)) / cell
    const t = clamp01((d - FILL.near) / (FILL.far - FILL.near))
    return FILL.lift * (1 - t * t * (3 - 2 * t))
  })
  return { layout, carve: carveAt, home, keep, order, hues, squares, pull, tile, under }
}

/**
 * Clears every patch of LOOSE cells or fewer from a cols × rows grid of cells (null and ground are
 * gaps; cells touching at a corner are one patch), in place.
 */
export function sweepLoose<T extends Spot>(grid: (T | null)[], cols: number, rows: number) {
  const on = new Uint8Array(grid.length)
  for (let i = 0; i < grid.length; i++) {
    const spot = grid[i]
    on[i] = spot && spot.tone !== GROUND ? 1 : 0
  }
  // A cell is marked as it's reached, so `on` doubles as not-yet-seen; one stack serves every patch.
  const stack = new Int32Array(grid.length)
  for (let start = 0; start < grid.length; start++) {
    if (!on[start]) continue
    on[start] = 0
    let size = 0
    stack[size++] = start
    for (let n = 0; n < size; n++) {
      const col = stack[n]! % cols
      const row = (stack[n]! - col) / cols
      for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++)
        for (let c = Math.max(0, col - 1); c <= Math.min(cols - 1, col + 1); c++) {
          const i = r * cols + c
          if (!on[i]) continue
          on[i] = 0
          stack[size++] = i
        }
    }
    if (size <= LOOSE) for (let n = 0; n < size; n++) grid[stack[n]!] = null
  }
  return grid
}

/**
 * The sky with the clouds slid `shift` px, cut at the horizon, carved and swept of loose cells, in
 * and out of the tile's square.
 */
export function skyAt(scene: Scene, shift: number): Sky {
  const { width, height, cell } = scene.layout
  const grain = grainOf(cell)
  // The scene's own squares, toned for this moment in place: the sky redraws many times a
  // second, and making its every square anew each time keeps the collector busy.
  scene.squares.forEach((square, i) => {
    square.tone = toneAt(square.x + square.w / 2, square.y + square.h / 2, width, grain, SEED, shift, scene.pull[i])
  })
  const cells = horizon(scene.squares, grain, horizonLine(height, cell), cell * WOBBLE, SEED, shift, cell) as (Cell | null)[]
  // Each lifted toward the ground by the window, never the other way.
  const grid = cells.map((square) => {
    if (!square) return null
    const tone = scene.carve(square.x + square.w / 2, square.y + square.h / 2, shift)
    if (tone > square.tone) square.tone = tone
    return square
  })
  sweepLoose(grid, Math.ceil(width / grain), Math.ceil(height / grain))
  const at = (i: number) => (i < 0 ? null : (grid[i] ?? null))
  return { cells: scene.keep.map(at), camo: Array.from(scene.under, at) }
}

/**
 * Where the horizon sits for a screen `height` tall: WOBBLE - 1 rows above the lowest the sky may
 * come, which keeps FLOOR cells of harbor under it.
 */
export const horizonLine = (height: number, cell: number) => (Math.floor((height - FLOOR * cell) / cell) - WOBBLE + 1) * cell

/** Where the drift has the clouds after `ms` on screen. */
export const driftAt = (width: number, ms: number) => (ms / 1000) * (width / WIND)

/**
 * Everything about the opening at a point in the hold (`progress`, 0 to 1) and a time since it
 * mounted (`ms`; Infinity under reduced motion, which also holds progress at 1).
 */
export function pose(scene: Scene, progress: number, ms: number): Pose {
  const { home, layout } = scene
  const { slot, height } = layout
  const ge = stepped(clamp01(ms / SPREAD_MS), STEPS)
  const fe = clamp01(ge / 0.3)
  const at = stepped(1 - clamp01((progress - 0.05) / 0.5), DRAIN_STEPS)
  const et = easeInOutCubic(clamp01((progress - 0.6) / 0.25))
  const arc = Math.sin(Math.PI * et) * height * 0.08
  return {
    ge,
    fe,
    at,
    et,
    threshold: Math.min(ge, at),
    box: {
      x: home.x + (slot.x - home.x) * et,
      y: home.y + (slot.y - home.y) * et - arc,
      size: home.size + (slot.size - home.size) * et,
    },
    landed: et >= 1,
    swapped: progress >= SWAP,
    out: clamp01(progress / 0.3),
  }
}

/**
 * Whether a cell of the landed tile has turned into globe at `turn` (see lib/pixelGlobe): the
 * corners go first, so the square rounds off, and the middle last.
 */
export function tileTurned(col: number, row: number, across: number, turn: number) {
  const half = across / 2
  const out = Math.hypot(col + 0.5 - half, row + 0.5 - half) / (half * Math.SQRT2)
  return turn >= 1 || turn > 1 - out
}

/** Whether a tile cell shows its own colour yet: the outer cells turn first, a ring closing in. */
export const tileShows = (cell: TileCell, at: number) => at < 1 && 1 - at >= (1 - cell.order) * 0.9

function add(paint: Paint, fill: number, x: number, y: number, w: number, h: number) {
  let list = paint.get(fill)
  if (!list) paint.set(fill, (list = []))
  list.push(x, y, w, h)
}

/**
 * The rects to fill for a pose: the sky still standing, then the tile in its box, wearing the sky
 * under it until its own colours come through. Past the landing, `turn` takes the tile's cells away
 * as the globe grows out of it.
 */
export function compose(scene: Scene, sky: Sky, now: Pose, turn = 0): Frame {
  const skyPaint: Paint = new Map()
  sky.cells.forEach((cell, k) => {
    if (!cell || cell.tone === GROUND || scene.order[k]! >= now.threshold) return
    add(skyPaint, cell.hue * 5 + cell.tone, cell.x, cell.y, cell.w, cell.h)
  })
  const tilePaint: Paint = new Map()
  const unit = now.box.size / ACROSS
  scene.tile.forEach((own, k) => {
    if (own.order > now.fe || (turn > 0 && tileTurned(k % ACROSS, Math.floor(k / ACROSS), ACROSS, turn))) return
    const cell = tileShows(own, now.at) ? own : sky.camo[k]
    if (!cell || cell.tone === GROUND) return
    add(tilePaint, cell.hue * 5 + cell.tone, now.box.x + (k % ACROSS) * unit, now.box.y + Math.floor(k / ACROSS) * unit, unit, unit)
  })
  return { sky: skyPaint, tile: tilePaint }
}

/** The little tile each letter's mark is cut from: the sky again, four cells a side. */
export const seedTile = () => tileOf(SEED_ACROSS, SEED)
