// The journey, live: one jigsaw in the field's glyphs, told in four stages as the section scrolls.
// Show up: your piece, on its own, a quarter of a picture, the rest of the square only an outline
// of where other pieces could go. Team up: three more pieces, each its own colour, come in from
// the edges and click into place, and the picture is whole: the Proto mark, read off its own file,
// so far only drawn in outline, a plan of it. Build: the cuts close, and the plan is built: a line
// rises through it a week at a time, and under the line the mark is solid and white, the four
// colours gone into one thing; halfway up a patch of what's built is torn out and done again; and
// when it's done a light crosses it. Like Ship, Build is played on the clock, so it's seen being
// built however the page got there. Ship: the square shrinks to a piece's size and flies up; a bigger puzzle
// gathers under it, eight finished projects coming in from every side to leave one gap; the square
// hangs over the gap, then drops in. The puzzle takes the knock, and lights up piece by piece out
// from the gap, each figure running through the field's glyphs as the light gets to it; then its
// cuts close, and it's one thing, a light crossing it now and then. Ship is played rather than
// scrubbed: it runs on the clock once the story reaches it, so it's seen whole however fast the
// page was scrolled.
//
// A piece going in is a click, drawn the way the rest of the landing lights things: the square
// takes the knock and settles, a light runs from the middle along the piece's cuts and round its
// outline, and the seams it closed throw a few sparks. With the last one in, the light runs along
// every cut and round the whole square at once. Nothing spreads out in a ring.
// Pure drawing: JourneyScene.tsx runs it.

import { hash } from './glyphArt'
import { FROST, GLYPH_HUES, drawAtlas, drawSprite, glyphOf, noise, type Atlas } from './glyphAtlas'

export interface JourneyOptions {
  /** Reduced motion: whole stages only, each one a still picture. */
  still: boolean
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
   * answer in, which sets the built square off once: the others' colours run back through it, its
   * sides spark and it hops, and its outline lights now and then while it waits. The story still
   * tells Ship.
   */
  fill(pieces: number, built: number, set?: boolean): void
  /** The pointer at (x, y) in CSS pixels from the canvas's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
  /** A press: sparks where it landed, and the piece under it lifts with its outline lit. */
  tap(x: number, y: number): void
}

export const STAGES = 4

const SKY = GLYPH_HUES.indexOf('sky')
const IRIS = GLYPH_HUES.indexOf('iris')
const ROSE = GLYPH_HUES.indexOf('rose')
/** Each piece's colour: yours (white) at the top left, then the top right, bottom left, bottom right. */
const PIECE_HUE = [FROST, SKY, IRIS, ROSE] as const
/** The bands of colour that cross the square when it's set to go, front to back, and how wide each is (in u + v). */
const SET_HUES = [SKY, IRIS, ROSE] as const
const SET_BANDS = SET_HUES.length
const SET_BAND = 0.24
/** Where the other three come in from, in square widths from home. */
const FROM: readonly (readonly [number, number])[] = [
  [0, 0],
  [1.15, -0.75],
  [-1.15, 0.85],
  [1.05, 0.95],
]

/** How long the light takes to run a piece's outline (s), and the knock a click gives the square. */
const TRACE_S = 0.7
const KNOCK_S = 0.3
/**
 * Build's timing, in seconds from when the story gets to it: the cuts close; then the square is
 * built from its foot to its top a week at a time, each week a quick rise and a rest; after a few
 * weeks it stops while a patch is torn out and done again; and once it's built a light crosses it.
 */
const BUILD_JOIN = 0.35
const BUILD_WEEKS = 6
const BUILD_WEEK = 0.42
const BUILD_RISE = 0.2
const BUILD_REDO_AFTER = 3
const BUILD_REDO = 0.7
const BUILD_END = BUILD_JOIN + BUILD_WEEKS * BUILD_WEEK + BUILD_REDO
const BUILD_SHEEN = 0.9
const BUILD_FULL = BUILD_END + BUILD_SHEEN

/** How far up the mark is built, 0–1, and which week it's in, `buildT` seconds into Build. */
function builtTo(buildT: number): { level: number; week: number; redo: number } {
  const t = buildT - BUILD_JOIN
  if (t <= 0) return { level: 0, week: -1, redo: -1 }
  const before = BUILD_REDO_AFTER * BUILD_WEEK
  const run = t <= before ? t : Math.max(before, t - BUILD_REDO)
  const week = Math.min(BUILD_WEEKS, Math.floor(run / BUILD_WEEK + 1e-6))
  const level = Math.min(1, (week + ease((run - week * BUILD_WEEK) / BUILD_RISE)) / BUILD_WEEKS)
  return { level, week, redo: t > before && t < before + BUILD_REDO ? (t - before) / BUILD_REDO : -1 }
}

/**
 * Ship's timing, in seconds from when the story gets to it: the square's flight up to wait over
 * the gap; the others setting off, each a little after the one before and taking this long to come
 * in; then the drop, and the moment it lands. Going back, it runs out three times as fast.
 */
const SHIP_LIFT = 0.6
const SHIP_GATHER = 0.2
const SHIP_GATHER_STEP = 0.085
const SHIP_GATHER_EACH = 0.6
const SHIP_DROP_AT = 1.7
const SHIP_DROP = 0.3
const SHIP_LAND = SHIP_DROP_AT + SHIP_DROP
/**
 * Set to go (the join form's last answer): how long the colours take to cross the built square,
 * how long its hop lasts, and how often its outline lights again while it waits to be sent.
 */
const SET_S = 1.6
const SET_HOP_S = 0.5
const SET_AGAIN_S = 2.8
/** A spark's glyphs, as ramp values: a dot, a tick, a plus, a star. */
const SPARK_GLYPHS = [0.06, 0.3, 0.53, 0.71] as const

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const ease = (q: number) => {
  const x = clamp01(q)
  return x * x * (3 - 2 * x)
}
const frac = (v: number) => v - Math.floor(v)

/**
 * The cut: four quarters of a square, each with one knob into a neighbour and one socket for
 * another's, so each piece fits only where it goes. Knobs are [piece, centre u, centre v], the
 * square being 1 on a side.
 */
const KNOB = 0.085
const KNOBS: readonly (readonly [number, number, number])[] = [
  [0, 0.5 + KNOB * 0.7, 0.25],
  [1, 0.75, 0.5 + KNOB * 0.7],
  [3, 0.5 - KNOB * 0.7, 0.75],
  [2, 0.25, 0.5 - KNOB * 0.7],
]

/** Which piece (u, v) is on, or -1 off the square. */
function owner(u: number, v: number): number {
  if (u < 0 || v < 0 || u > 1 || v > 1) return -1
  for (const [piece, ku, kv] of KNOBS) if (Math.hypot(u - ku, v - kv) < KNOB) return piece
  return (v < 0.5 ? 0 : 2) + (u < 0.5 ? 0 : 1)
}

/** A picture: how much ink is at (u, v), 0–1. */
type Picture = (u: number, v: number) => number
const stroke = (distance: number) => clamp01(1 - distance / 0.07)
function toSegment(u: number, v: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax
  const dy = by - ay
  const along = clamp01(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy))
  return Math.hypot(u - ax - along * dx, v - ay - along * dy)
}
/** A ring, the field's own figure: what the pieces make if the Proto mark can't be read. */
const RING: Picture = (u, v) => stroke(Math.abs(Math.hypot(u - 0.5, v - 0.5) - 0.28))

/**
 * What the four pieces make, two ways: `plan`, its outline, which is all they carry until it's
 * built, and `solid`, the thing itself. With where it sits on the square (the build rises from its
 * foot to its top, across its width) and a spot low down on it, for the patch that's done again.
 */
interface Figure {
  plan: Picture
  solid: Picture
  left: number
  right: number
  top: number
  bottom: number
  redo: readonly [number, number]
}
const RING_FIGURE: Figure = { plan: RING, solid: RING, left: 0.19, right: 0.81, top: 0.19, bottom: 0.81, redo: [0.5, 0.78] }

/** The Proto mark's file, the grid it's read onto, and how much of the square it's set across. */
const MARK_FILE = '/proto-seal.svg'
const MARK_GRID = 128
const MARK_SPAN = 0.7

/**
 * The project's figure: the Proto mark, a part of it on each piece. Its path is filled on a small
 * canvas and softened twice: a cell or so for the solid mark, so its edge runs down the ramp the
 * way a drawn line's does, and a little more for the plan, whose line is where that softer one is
 * half there. Fitted to the middle of the square. Resolves null if the file can't be read.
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

    // Softened: each cell the average of the few round it, across and then down.
    const softened = (reach: number) => {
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
      return soft
    }
    const fine = softened(2)
    const wide = softened(4)

    // Its longer side set MARK_SPAN of the square across, its middle on the square's.
    const per = Math.max(found.x1 - found.x0 + 1, found.y1 - found.y0 + 1) / MARK_SPAN
    const midX = (found.x0 + found.x1 + 1) / 2
    const midY = (found.y0 + found.y1 + 1) / 2
    const read = (grid: Float32Array) => {
      const at = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : grid[y * n + x]!)
      return (u: number, v: number) => {
        const gx = midX + (u - 0.5) * per - 0.5
        const gy = midY + (v - 0.5) * per - 0.5
        const x = Math.floor(gx)
        const y = Math.floor(gy)
        const fx = gx - x
        const fy = gy - y
        const here = at(x, y) * (1 - fx) + at(x + 1, y) * fx
        const below = at(x, y + 1) * (1 - fx) + at(x + 1, y + 1) * fx
        return clamp01(here * (1 - fy) + below * fy)
      }
    }
    const whole = read(fine)
    const edge = read(wide)
    const toU = (x: number) => 0.5 + (x - midX) / per
    const toV = (y: number) => 0.5 + (y - midY) / per

    // A spot on the mark a quarter of the way up it: where the patch is torn out and done again.
    const low = Math.round(found.y1 - (found.y1 - found.y0) * 0.25)
    const spot = { x: Math.round(midX), reach: n }
    for (let x = found.x0; x <= found.x1; x++) {
      if (solid[low * n + x]! < 0.5 || Math.abs(x - midX) >= spot.reach) continue
      spot.x = x
      spot.reach = Math.abs(x - midX)
    }
    return {
      plan: (u, v) => clamp01((1 - Math.abs(2 * edge(u, v) - 1)) * 1.7),
      solid: whole,
      left: toU(found.x0),
      right: toU(found.x1 + 1),
      top: toV(found.y0),
      bottom: toV(found.y1 + 1),
      redo: [toU(spot.x + 0.5), toV(low + 0.5)],
    }
  } catch {
    return null
  }
}
const CHEVRON: Picture = (u, v) => stroke(Math.min(toSegment(u, v, 0.34, 0.24, 0.66, 0.5), toSegment(u, v, 0.66, 0.5, 0.34, 0.76)))
const BAR: Picture = (u, v) => stroke(toSegment(u, v, 0.24, 0.5, 0.76, 0.5))
const DIAMOND: Picture = (u, v) => stroke(Math.abs(Math.abs(u - 0.5) + Math.abs(v - 0.5) - 0.28))
const PLUS: Picture = (u, v) => stroke(Math.min(toSegment(u, v, 0.5, 0.24, 0.5, 0.76), toSegment(u, v, 0.24, 0.5, 0.76, 0.5)))
const SLASH: Picture = (u, v) => stroke(toSegment(u, v, 0.28, 0.72, 0.72, 0.28))
const DOT: Picture = (u, v) => stroke(Math.max(0, Math.hypot(u - 0.5, v - 0.5) - 0.12))
const TRIANGLE: Picture = (u, v) =>
  stroke(Math.min(toSegment(u, v, 0.5, 0.26, 0.76, 0.72), toSegment(u, v, 0.76, 0.72, 0.24, 0.72), toSegment(u, v, 0.24, 0.72, 0.5, 0.26)))
const WAVE: Picture = (u, v) => (u < 0.2 || u > 0.8 ? 0 : stroke(Math.abs(v - 0.5 - 0.12 * Math.sin((u - 0.5) * 11))))

/**
 * Ship's bigger puzzle: three by three, cut like the first (a knob across every seam, each way
 * chosen once), every place a finished project with its own figure and colour but one, the middle
 * right, the gap this one goes into.
 */
const BIG = 3
const GAP = 5
const BIG_KNOB = KNOB / BIG
const BIG_KNOBS: readonly (readonly [number, number, number])[] = (() => {
  const knobs: [number, number, number][] = []
  for (let ty = 0; ty < BIG; ty++) {
    for (let tx = 0; tx < BIG; tx++) {
      const here = ty * BIG + tx
      if (tx < BIG - 1) {
        const out = hash(tx * 7 + 1, ty * 3 + 5) < 0.5 ? 1 : -1
        knobs.push([out > 0 ? here : here + 1, (tx + 1) / BIG + out * BIG_KNOB * 0.7, (ty + 0.5) / BIG])
      }
      if (ty < BIG - 1) {
        const out = hash(tx * 5 + 9, ty * 11 + 2) < 0.5 ? 1 : -1
        knobs.push([out > 0 ? here : here + BIG, (tx + 0.5) / BIG, (ty + 1) / BIG + out * BIG_KNOB * 0.7])
      }
    }
  }
  return knobs
})()
function bigOwner(u: number, v: number): number {
  if (u < 0 || v < 0 || u > 1 || v > 1) return -1
  for (const [piece, ku, kv] of BIG_KNOBS) if (Math.hypot(u - ku, v - kv) < BIG_KNOB) return piece
  return Math.min(BIG - 1, Math.floor(v * BIG)) * BIG + Math.min(BIG - 1, Math.floor(u * BIG))
}
/** The order the others come in: the middle, then round the outside, the last one beside the gap. */
const GATHER_ORDER = [4, 8, 7, 6, 3, 0, 1, 2] as const
/** The others' figures, place by place (the gap's is whatever this one brings: see `figure`). */
const BIG_PICTURES: readonly Picture[] = [BAR, CHEVRON, DIAMOND, PLUS, SLASH, RING, DOT, TRIANGLE, WAVE]

interface Cell {
  u: number
  v: number
  piece: number
  /** On the piece's own outline (beside the square's edge or another piece). */
  edge: boolean
  /** On a cut: the cell beside it to the right or below is another piece's, so a gap is left. */
  cut: boolean
  col: number
  row: number
  x: number
  y: number
}

export function createJourneyScene(canvas: HTMLCanvasElement, options: JourneyOptions): JourneyScene | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const ctx = context
  const { still } = options
  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0 }
  /** The square's size and middle, and the bigger puzzle's: its size and, cell by cell, its cut. */
  const layout = {
    side: 0,
    cx: 0,
    cy: 0,
    big: { side: 0, cols: 0, rows: 0, piece: new Int8Array(0), edge: new Uint8Array(0), cut: new Uint8Array(0) },
  }
  let atlas: Atlas | null = null
  const state = {
    target: 0,
    at: 0,
    t: 0,
    last: 0,
    begun: still,
    beganAt: -10,
    px: null as number | null,
    py: 0,
    /** Lights running a piece's outline (every piece's, for -1) out from (u, v) on the square. */
    traces: [] as { piece: number; u: number; v: number; t: number }[],
    /** Sparks: thrown from (x, y) by (dx, dy), each its own glyph and colour. */
    sparks: [] as { x: number; y: number; dx: number; dy: number; t: number; life: number; glyph: number; hue: number }[],
    snapped: [true, false, false, false],
    snapAt: [-10, -10, -10, -10],
    liftAt: [-10, -10, -10, -10],
    /** Set by fill(): what's been answered, in place of the story's say on Team up and Build. */
    fill: null as { pieces: number; built: number; set: boolean } | null,
    /** When the built square was set off (-10 before), and when its outline last lit while it waits. */
    setAt: -10,
    setLit: -10,
    /** Under fill(), how far in each of the others has come, 0–1. */
    came: [1, 0, 0, 0],
    /** How far through Build's telling it is, in seconds (see BUILD_JOIN and the rest), and its week. */
    buildT: 0,
    buildWeek: -1,
    /** How far through Ship's telling it is, in seconds (see SHIP_LIFT and the rest). */
    shipT: 0,
    /** When the finished square landed in the gap, or -1 before. */
    landAt: -1,
    /** When each place in the bigger puzzle was last pressed, and when its piece came to rest. */
    pressAt: new Float32Array(BIG * BIG).fill(-10),
    seatAt: new Float32Array(BIG * BIG).fill(-10),
    seated: new Uint8Array(BIG * BIG),
    /** Where the square has just been, newest last, for the lines it trails as it flies. */
    wake: [] as { x: number; y: number; side: number; t: number }[],
  }

  /**
   * The bigger puzzle's places, worked out once a frame: how far each has come in and from where,
   * how lit it is for good, the flash on it just now, and how far its figure is still running
   * through glyphs.
   */
  const bigIn = new Float32Array(BIG * BIG)
  const bigX = new Float32Array(BIG * BIG)
  const bigY = new Float32Array(BIG * BIG)
  const bigWhole = new Float32Array(BIG * BIG)
  const bigFlash = new Float32Array(BIG * BIG)
  const bigRun = new Float32Array(BIG * BIG)
  /**
   * What the four pieces make: the Proto mark once it's read (the ring if it can't be), and until
   * then nothing, so the pieces never show one figure and change to another.
   */
  let figure: Figure | null = null
  void loadMark().then((mark) => {
    figure = mark ?? RING_FIGURE
    if (still) render()
  })

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.min(2, window.devicePixelRatio || 1)
    size.cellH = Math.max(10, Math.min(22, width / 50, height / 44))
    size.cellW = size.cellH * 0.6
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH.toFixed(1)}px ${family}`, size.cellW, size.cellH, size.dpr, Math.max(3, size.cellH * 0.5))
    // The square a little below the middle, the caption under it.
    const side = Math.min(width * 0.72, height * 0.62)
    layout.side = side
    layout.cx = width / 2
    layout.cy = height * 0.56
    // The bigger puzzle, round the same middle, a little larger; its cut worked out once, cell by cell.
    const bigSide = Math.min(width * 0.86, height * 0.68)
    const cols = Math.max(9, Math.round(bigSide / size.cellW))
    const rows = Math.max(9, Math.round(bigSide / size.cellH))
    const big = { side: bigSide, cols, rows, piece: new Int8Array(cols * rows), edge: new Uint8Array(cols * rows), cut: new Uint8Array(cols * rows) }
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const u = (col + 0.5) / cols
        const v = (row + 0.5) / rows
        const piece = bigOwner(u, v)
        const right = bigOwner(u + 1 / cols, v)
        const below = bigOwner(u, v + 1 / rows)
        const k = row * cols + col
        big.piece[k] = piece
        big.edge[k] = right !== piece || below !== piece || bigOwner(u - 1 / cols, v) !== piece || bigOwner(u, v - 1 / rows) !== piece ? 1 : 0
        big.cut[k] = (right >= 0 && right !== piece) || (below >= 0 && below !== piece) ? 1 : 0
      }
    }
    layout.big = big
    // Drawn again at once: sizing the canvas clears it, and a resize that lands after a frame's
    // drawing (the steps beside it opening, on a phone) would otherwise show it empty for a frame.
    render()
  }

  /** One glyph, brighter where the pointer is. */
  function put(x: number, y: number, value: number, hue: number, alpha: number, white = 0) {
    if (!atlas) return
    let v = value
    let w = white
    if (state.px !== null) {
      const d = Math.hypot(x - state.px, y - state.py) / (size.cellH * 6)
      if (d < 1) {
        const light = (1 - d) * (1 - d)
        v += 0.3 * light
        w = Math.max(w, 0.55 * light)
      }
    }
    const glyph = glyphOf(v)
    if (!glyph) return
    drawSprite(ctx, atlas, size.dpr, hue, false, glyph, x, y, alpha)
    if (w > 0.03) drawSprite(ctx, atlas, size.dpr, FROST, false, glyph, x, y, alpha * w)
  }

  /** Every cell of a square drawn `side` wide from (left, top), or of one piece of it. */
  function eachCell(left: number, top: number, side: number, only: number, look: (cell: Cell) => void) {
    const cols = Math.max(4, Math.round(side / size.cellW))
    const rows = Math.max(4, Math.round(side / size.cellH))
    const du = 1 / cols
    const dv = 1 / rows
    let c0 = 0
    let c1 = cols
    let r0 = 0
    let r1 = rows
    if (only >= 0) {
      const qu = only % 2 ? 0.5 : 0
      const qv = only >= 2 ? 0.5 : 0
      c0 = Math.max(0, Math.floor((qu - KNOB * 2) * cols))
      c1 = Math.min(cols, Math.ceil((qu + 0.5 + KNOB * 2) * cols))
      r0 = Math.max(0, Math.floor((qv - KNOB * 2) * rows))
      r1 = Math.min(rows, Math.ceil((qv + 0.5 + KNOB * 2) * rows))
    }
    for (let row = r0; row < r1; row++) {
      for (let col = c0; col < c1; col++) {
        const u = (col + 0.5) * du
        const v = (row + 0.5) * dv
        const piece = owner(u, v)
        if (piece < 0 || (only >= 0 && piece !== only)) continue
        const right = owner(u + du, v)
        const below = owner(u, v + dv)
        const edge = right !== piece || below !== piece || owner(u - du, v) !== piece || owner(u, v - dv) !== piece
        const cut = (right >= 0 && right !== piece) || (below >= 0 && below !== piece)
        look({ u, v, piece, edge, cut, col, row, x: left + u * side, y: top + v * side })
      }
    }
  }

  /** How lit an outline cell at (u, v) of `piece` is just now, by the lights running through it. */
  function lightAt(piece: number, u: number, v: number) {
    let lit = 0
    for (const trace of state.traces) {
      if (trace.piece >= 0 && trace.piece !== piece) continue
      const q = (state.t - trace.t) / TRACE_S
      // The front runs out from where the light started; each cell lights as it passes and fades behind it.
      const behind = q * 1.25 - Math.hypot(u - trace.u, v - trace.v) / 0.72
      if (behind < 0) continue
      lit = Math.max(lit, clamp01(1 - behind / 0.3) * clamp01((1.5 - q) / 0.3))
    }
    return lit
  }

  /** Throws `count` sparks from (x, y): out along (nx, ny) if it's given, any way if not. */
  function throwSparks(x: number, y: number, count: number, reach: number, hue: number, nx = 0, ny = 0) {
    for (let i = 0; i < count; i++) {
      const aimed = nx !== 0 || ny !== 0
      const side = Math.random() < 0.5 ? -1 : 1
      const angle = aimed ? Math.atan2(ny * side, nx * side) + (Math.random() - 0.5) * 1.3 : Math.random() * Math.PI * 2
      const far = reach * (0.35 + 0.65 * Math.random())
      state.sparks.push({
        x,
        y,
        dx: Math.cos(angle) * far,
        dy: Math.sin(angle) * far,
        t: state.t + Math.random() * 0.08,
        life: 0.45 + Math.random() * 0.35,
        glyph: SPARK_GLYPHS[Math.floor(Math.random() * SPARK_GLYPHS.length)]!,
        hue: Math.random() < 0.5 ? FROST : hue,
      })
    }
  }

  /** A piece has clicked in: its outline lights from the middle, and the two seams it closed spark. */
  function click(piece: number, cx: number, cy: number, side: number) {
    const t = state.t
    state.snapAt[piece] = t
    state.traces.push({ piece, u: 0.5, v: 0.5, t })
    const left = cx - side / 2
    const top = cy - side / 2
    const qu = piece % 2 ? 0.5 : 0
    const qv = piece >= 2 ? 0.5 : 0
    for (let i = 0; i < 3; i++) {
      // Down its upright seam, thrown across it; along its level seam, thrown up and down.
      throwSparks(left + side * 0.5, top + side * (qv + 0.08 + 0.34 * Math.random()), 1, side * 0.16, PIECE_HUE[piece]!, 1, 0)
      throwSparks(left + side * (qu + 0.08 + 0.34 * Math.random()), top + side * 0.5, 1, side * 0.16, PIECE_HUE[piece]!, 0, 1)
    }
    // The last one in: every cut and the whole outline light together.
    if (state.snapped.every(Boolean)) state.traces.push({ piece: -1, u: 0.5, v: 0.5, t })
  }

  /** How torn a patch round (pu, pv) is at (u, v), `q` of the way through being torn out and done again. */
  function tornAt(u: number, v: number, pu: number, pv: number, q: number) {
    const inside = clamp01((0.13 - Math.hypot(u - pu, v - pv)) / 0.04)
    if (!inside) return 0
    return inside * (q < 0.3 ? ease(q / 0.1) : 1 - ease((q - 0.3) / 0.55))
  }

  /**
   * The project: four pieces, each at its own place on the way in, then one square. Until it's
   * built the pieces carry the figure's plan, each in its own colour; Build closes the cuts and
   * raises a line through it, under which it's the thing itself, solid and white.
   */
  function drawProject(cx: number, cy: number, side: number, team: number, alpha: number) {
    const t = state.t
    const fig = figure
    const buildT = state.buildT
    const join = ease(buildT / BUILD_JOIN)
    const { level, week, redo } = builtTo(buildT)
    const dv = 1 / Math.max(4, Math.round(side / size.cellH))
    // The line the build has got to. It crosses the figure in even steps, a week at a time; the
    // first week's rise brings it up from under the square and the last takes it out over the top,
    // so by the end the whole square is built and white, not only as high as the figure goes.
    const foot = (fig?.bottom ?? 0.8) + dv
    const head = (fig?.top ?? 0.2) - dv
    const step = 1 / BUILD_WEEKS
    const figureV = (q: number) => foot - q * (foot - head)
    const lineV =
      level < step
        ? 1 + dv + (figureV(step) - (1 + dv)) * (level / step)
        : level > 1 - step
          ? figureV(1 - step) + (-dv - figureV(1 - step)) * ((level - (1 - step)) / step)
          : figureV(level)
    const building = level > 0 && level < 1
    // A week begins: the line sparks where it's about to rise from.
    if (!still && fig && building && week !== state.buildWeek && week >= 0 && state.shipT <= 0) {
      for (let i = 0; i < 4; i++) {
        throwSparks(cx - side / 2 + side * Math.random(), cy - side / 2 + side * Math.min(1, lineV), 1, side * 0.07, FROST, 0, 1)
      }
    }
    state.buildWeek = week
    // Once it's built: the light that crosses it, corner to corner; and, left on Build, a patch
    // torn out and done again every few seconds, somewhere on the figure.
    const done = buildT - BUILD_END
    const sheen = still || done <= 0 || done >= BUILD_SHEEN ? -9 : (done / BUILD_SHEEN) * 2.6 - 0.3
    const resting = !still && buildT >= BUILD_FULL && state.shipT <= 0 && state.target < 2.5
    const round = Math.floor(t / 3.4)
    const again: [number, number] = [0.5, 0.5]
    if (resting && fig) {
      for (let tries = 0; tries < 8; tries++) {
        again[0] = fig.left + (fig.right - fig.left) * hash(round, 11 + tries)
        again[1] = fig.top + (fig.bottom - fig.top) * hash(round, 23 + tries)
        if (fig.solid(again[0], again[1]) > 0.6) break
      }
    }
    // Set to go: the colours the others brought run back through the white square, corner to
    // corner, in three bands behind a bright front, the glyphs running as they pass; and it hops.
    const since = still ? -1 : t - state.setAt
    const wave = since >= 0 && since < SET_S ? (since / SET_S) * 3.1 - 0.5 : -9
    const hop = since >= 0 && since < SET_HOP_S ? Math.sin((since / SET_HOP_S) * Math.PI) * side * 0.035 : 0
    // The knock: each piece going in pushes the square a little the way it came, and it settles back.
    let knockX = 0
    let knockY = 0
    for (let piece = 1; piece < 4; piece++) {
      const q = (t - state.snapAt[piece]!) / KNOCK_S
      if (q <= 0 || q >= 1) continue
      const [fx, fy] = FROM[piece]!
      const push = (Math.sin(q * Math.PI) * side * 0.014) / Math.hypot(fx, fy)
      knockX -= fx * push
      knockY -= fy * push
    }
    for (let piece = 0; piece < 4; piece++) {
      let ox = knockX
      let oy = knockY
      let shown = alpha
      if (piece === 0) {
        const arrive = state.begun ? ease((t - state.beganAt) / 1.2) : 0
        shown *= arrive
        oy += (1 - arrive) * side * 0.08 + Math.sin(t * 1.3) * side * 0.012 * (1 - team)
      } else {
        const p = state.fill ? ease(state.came[piece]!) : ease((team - (piece - 1) * 0.12) / 0.76)
        if (p <= 0) continue
        if (!still && p >= 0.995 && !state.snapped[piece]) {
          state.snapped[piece] = true
          click(piece, cx, cy, side)
        } else if (p < 0.98) state.snapped[piece] = false
        ox += FROM[piece]![0] * side * (1 - p)
        oy += FROM[piece]![1] * side * (1 - p)
        shown *= clamp01(p * 2.5)
      }
      const lift = Math.sin(clamp01((t - state.liftAt[piece]!) / 0.55) * Math.PI)
      oy -= lift * side * 0.05 + hop
      if (shown <= 0.01) continue
      const flash = clamp01(1 - (t - state.snapAt[piece]!) / 0.6)
      const lights = state.traces.length > 0
      eachCell(cx - side / 2 + ox, cy - side / 2 + oy, side, piece, (cell) => {
        const built = level > 0 && cell.v >= lineV
        const rough = !built || !fig ? 0 : redo >= 0 ? tornAt(cell.u, cell.v, fig.redo[0], fig.redo[1], redo) : resting ? tornAt(cell.u, cell.v, again[0], again[1], frac(t / 3.4)) : 0
        // The cuts are gaps until it's one thing, then fill in like the rest.
        const solid = cell.cut ? join * (1 - rough) : 1
        if (solid > 0.02) {
          // Just built, a cell is white-hot; the crossing light brightens it again at the end.
          const fresh = built && building ? clamp01(1 - (cell.v - lineV) / (dv * 4)) * 0.7 : 0
          const across = sheen < -1 ? 0 : clamp01(1 - Math.abs(cell.u + cell.v - sheen) / 0.14) * 0.8
          const white = Math.max(flash * 0.6, fresh, built ? across : 0)
          // How far behind the wave's front this cell is: just behind it, one of the three colours.
          const behind = wave < -1 || !built ? -1 : wave - (cell.u + cell.v)
          if (behind >= 0 && behind < SET_BANDS * SET_BAND) {
            const band = Math.min(SET_BANDS - 1, Math.floor(behind / SET_BAND))
            paint(cell, fig?.solid ?? null, SET_HUES[band]!, shown * solid, rough, Math.max(white, clamp01(1 - behind / 0.07) * 0.85), 1 - behind / (SET_BANDS * SET_BAND))
          } else if (built) paint(cell, fig?.solid ?? null, FROST, shown * solid, rough, white)
          else paint(cell, fig?.plan ?? null, PIECE_HUE[cell.piece]!, shown * solid, 0, white)
        }
        // The line itself: a bright row right across the square, where the build has got to.
        if (building && Math.abs(cell.v - lineV) < dv * 0.5) put(cell.x, cell.y, 0.94, FROST, shown)
        // A light running the outline, over the cuts too: dense where it is, thinning out behind.
        const lit = lights && cell.edge ? lightAt(cell.piece, cell.u, cell.v) : 0
        if (lit > 0.02) put(cell.x, cell.y, 0.55 + 0.45 * lit, FROST, shown * lit)
      })
    }
  }

  /**
   * A cell of a piece: its grain, faint, in its colour, and over it the picture's line in dense
   * glyphs. A rough patch thins to dots.
   */
  function paint(cell: Cell, picture: Picture | null, hue: number, alpha: number, rough = 0, white = 0, run = 0) {
    const ink = picture ? picture(cell.u, cell.v) * (1 - rough) : 0
    const grain = 0.13 + 0.15 * noise(cell.u * 9 + cell.piece * 5.3, cell.v * 9 + state.t * 0.15)
    if (ink > 0.12) {
      // Still running: the line's glyphs change about twenty times a second, settling as it ends.
      const set = 0.7 + 0.3 * ink
      const loose = 0.42 + 0.58 * hash(cell.col * 13 + Math.floor(state.t * 22), cell.row * 7 + cell.piece)
      put(cell.x, cell.y, run > 0.02 ? set + (loose - set) * run : set, hue, alpha, white)
    } else put(cell.x, cell.y, grain * (1 - rough * 0.6), hue, alpha * 0.55, white * 0.5)
  }

  /** Where the rest of the square would go: its cuts, faintly. */
  function drawSlots(cx: number, cy: number, side: number, alpha: number) {
    if (alpha <= 0.01) return
    for (let piece = 1; piece < 4; piece++) {
      // Under fill(), a slot stays until its own piece is in.
      const left = state.fill ? alpha * (1 - ease(state.came[piece]!)) : alpha
      if (left <= 0.01) continue
      eachCell(cx - side / 2, cy - side / 2, side, piece, (cell) => {
        if (cell.edge) put(cell.x, cell.y, 0.06, FROST, left * 0.28)
      })
    }
  }

  /**
   * Ship's bigger puzzle, `shipT` seconds into Ship's telling: each finished project in its own
   * colour, faint, with gaps along its cuts, coming in from its own side of the square in turn and
   * glinting as it comes to rest, round a dotted outline where the gap is. With `filled`, what this
   * one brought is in the gap. `landed` seconds after it went in (-1 before): the puzzle takes the
   * knock; the pieces light up one after another, out from the gap to the ones beside it and on to
   * the corners, each outline flashing white and each figure running through glyphs before it
   * settles; then the cuts close; and after that a light crosses the whole of it now and then.
   */
  function drawBig(shipT: number, filled: number, landed: number) {
    const { side: bigSide, cols, rows, piece, edge, cut } = layout.big
    const t = state.t
    const left = layout.cx - bigSide / 2
    const knock = landed >= 0 && landed < 0.32 ? Math.sin((landed / 0.32) * Math.PI) * (bigSide / BIG) * 0.05 : 0
    const top = layout.cy - bigSide / 2 + knock
    const fuse = still ? filled : landed < 0 ? 0 : ease((landed - 0.6) / 0.9)
    // The light that crosses it once it's whole: corner to corner, every few seconds.
    const band = still || landed < 1.6 ? -9 : frac((landed - 1.6) / 2.8) * 2.9 - 0.4
    const cell = { u: 0, v: 0, piece: 0, edge: false, cut: false, col: 0, row: 0, x: 0, y: 0 }
    // Place by place: where it is on its way in, how far it's lit for good, and the flash on it now.
    for (let place = 0; place < BIG * BIG; place++) {
      const order = GATHER_ORDER.indexOf(place as (typeof GATHER_ORDER)[number])
      const come = still || order < 0 ? 1 : ease((shipT - SHIP_GATHER - order * SHIP_GATHER_STEP) / SHIP_GATHER_EACH)
      // From its own side of the square (the middle one from below), about a puzzle's width out.
      const fromX = (place % BIG) - 1
      const fromY = place === 4 ? 1 : Math.floor(place / BIG) - 1
      const far = (bigSide * 0.85 * (1 - come)) / Math.max(1, Math.hypot(fromX, fromY))
      bigIn[place] = come
      bigX[place] = fromX * far
      bigY[place] = fromY * far
      if (!still && come >= 0.995 && !state.seated[place]) {
        state.seated[place] = 1
        state.seatAt[place] = t
      } else if (come < 0.9) state.seated[place] = 0
      const steps = Math.abs((place % BIG) - (GAP % BIG)) + Math.abs(Math.floor(place / BIG) - Math.floor(GAP / BIG))
      const since = landed < 0 ? -1 : landed - steps * 0.14
      bigWhole[place] = still ? filled : since <= 0 ? 0 : ease(since / 0.6)
      const pressed = clamp01(1 - (t - state.pressAt[place]!) / 0.7)
      const rested = place === GAP ? 0 : clamp01(1 - (t - state.seatAt[place]!) / 0.4) * 0.5
      bigFlash[place] = still ? 0 : Math.max(pressed, rested, since <= 0 ? 0 : clamp01(1 - since / 0.8))
      bigRun[place] = still || since <= 0 ? 0 : clamp01(1 - since / 0.55)
    }
    const waiting = clamp01((shipT - SHIP_GATHER) / 0.5) * (0.5 + 0.2 * Math.sin(t * 5))
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const k = row * cols + col
        const at = piece[k]!
        if (at < 0) continue
        const mine = at === GAP
        const come = mine ? 1 : bigIn[at]!
        if (come <= 0.01) continue
        const x = left + ((col + 0.5) / cols) * bigSide + (mine ? 0 : bigX[at]!)
        const y = top + ((row + 0.5) / rows) * bigSide + (mine ? 0 : bigY[at]!)
        if (mine && filled <= 0) {
          // The gap, waiting: its outline, breathing a little.
          if (edge[k]) put(x, y, 0.08, FROST, still ? 0.7 : waiting)
          continue
        }
        // The cuts are gaps until the puzzle's whole, then close like the rest.
        const joined = cut[k] ? fuse : 1
        if (joined <= 0.02) continue
        cell.u = ((col + 0.5) / cols) * BIG - (at % BIG)
        cell.v = ((row + 0.5) / rows) * BIG - Math.floor(at / BIG)
        cell.piece = at
        cell.col = col
        cell.row = row
        cell.x = x
        cell.y = y
        const whole = bigWhole[at]!
        const flash = bigFlash[at]!
        const across = band < -1 ? 0 : clamp01(1 - Math.abs((col + 0.5) / cols + (row + 0.5) / rows - band) / 0.16)
        const hue = mine ? FROST : PIECE_HUE[at % 4]!
        const shown = (mine ? 1 : clamp01(come * 2.2) * (0.5 + 0.5 * whole)) * joined
        paint(cell, mine ? (figure?.solid ?? null) : BIG_PICTURES[at]!, hue, shown, 0, Math.max(across * 0.5, mine ? Math.max(flash, 0.25 * whole) : 0.45 * flash), bigRun[at]!)
        // Its outline glints as the light gets to it: quick, and quieter than the picture.
        if (edge[k] && flash > 0.02) put(x, y, 0.55 + 0.45 * flash, FROST, shown * flash * 0.6)
        // The crossing light, on the grain as well as the figures: a few cells wide, soft-edged.
        if (across > 0.02) put(x, y, 0.2 + 0.25 * across, FROST, shown * across * 0.5)
      }
    }
  }

  function render() {
    if (!atlas || !size.width) return
    const { width, height, dpr } = size
    const { side, cx, cy, big } = layout
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, width * dpr, height * dpr)
    const team = state.fill ? (state.came[1]! + state.came[2]! + state.came[3]!) / 3 : clamp01(state.at)
    const shipT = state.shipT

    // Show up: the slots the others could fill.
    drawSlots(cx, cy, side, (state.fill ? 1 : 1 - team) * (state.begun ? ease((state.t - state.beganAt) / 1.2) : 0))

    // Ship: the square shrinks to a piece's size and flies up to hang over the gap, a touch larger
    // than a piece, as if nearer; the bigger puzzle gathers under it; it draws back a little, then
    // falls faster and faster into the gap, trailing lines, and lands.
    const piece = big.side / BIG
    const gapX = cx - big.side / 2 + piece * ((GAP % BIG) + 0.5)
    const gapY = cy - big.side / 2 + piece * (Math.floor(GAP / BIG) + 0.5)
    const hangY = Math.max(piece * 0.6, cy - big.side / 2 - piece * 0.62)
    const lift = ease(shipT / SHIP_LIFT)
    const fall = clamp01((shipT - SHIP_DROP_AT) / SHIP_DROP)
    const drop = fall * fall
    const back = ease((shipT - (SHIP_DROP_AT - 0.24)) / 0.24) * (1 - clamp01(fall * 5))
    if (shipT < SHIP_LAND) state.landAt = -1
    else if (!still && state.landAt < 0) {
      state.landAt = state.t
      // It lands: its four sides spark, into the pieces it now sits between.
      for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        throwSparks(gapX + (sx * piece) / 2, gapY + (sy * piece) / 2, 4, piece * 0.6, FROST, sx, sy)
      }
    }
    const filled = shipT >= SHIP_LAND ? 1 : 0
    if (shipT > SHIP_GATHER * 0.5) drawBig(shipT, filled, still ? (filled ? 9 : -1) : state.landAt < 0 ? -1 : state.t - state.landAt)
    if (!filled) {
      const hanging = lift * (1 - fall)
      const projectSide = side + (piece * (1 + 0.14 * (1 - drop)) - side) * lift
      const projectX = cx + (gapX - cx) * lift
      const bob = Math.sin(state.t * 3.6) * piece * 0.014 * hanging
      const projectY = cy + (hangY - cy) * lift + (gapY - hangY) * drop - back * piece * 0.09 + bob
      // The lines it trails: where it's just been, drawn thin and fading, only while it's moving fast.
      const wake = state.wake
      if (shipT <= 0 || still) wake.length = 0
      else if (!wake.length || state.t - wake[wake.length - 1]!.t > 0.012) {
        wake.push({ x: projectX, y: projectY, side: projectSide, t: state.t })
        if (wake.length > 10) wake.shift()
      }
      const before = wake[wake.length - 2]
      if (before) {
        const dx = projectX - before.x
        const dy = projectY - before.y
        const speed = Math.hypot(dx, dy) / Math.max(0.008, state.t - before.t)
        const fast = clamp01((speed - size.cellH * 22) / (size.cellH * 40))
        if (fast > 0.02) {
          const len = Math.hypot(dx, dy) || 1
          for (let i = wake.length - 2; i >= 0; i--) {
            const was = wake[i]!
            const age = (wake.length - 1 - i) / wake.length
            for (let lane = -2; lane <= 2; lane++) {
              const off = lane * was.side * 0.2
              put(was.x + (-dy / len) * off, was.y + (dx / len) * off, 0.3 - 0.22 * age, FROST, fast * (1 - age) * 0.55)
            }
          }
        }
      }
      drawProject(projectX, projectY, projectSide, team, 1)
    } else state.wake.length = 0

    // Sparks: thrown fast, slowing as they go, gone in under a second. Lights that have run out go too.
    state.traces = state.traces.filter((trace) => state.t - trace.t < TRACE_S * 1.5)
    state.sparks = state.sparks.filter((spark) => state.t - spark.t < spark.life)
    for (const spark of state.sparks) {
      const q = (state.t - spark.t) / spark.life
      if (q < 0) continue
      const out = 1 - (1 - q) * (1 - q)
      put(spark.x + spark.dx * out, spark.y + spark.dy * out, spark.glyph, spark.hue, 1 - q * q)
    }
    ctx.globalAlpha = 1
  }

  return {
    resize,
    frame(now) {
      if (!size.width) resize()
      const t = now / 1000
      const dt = state.last ? Math.min(0.1, t - state.last) : 0
      state.last = t
      state.t = t
      state.at = still ? Math.round(state.target) : state.at + (state.target - state.at) * Math.min(1, dt * 5)
      // Under fill(), the others come in one after another as they're answered for, each waiting
      // for the one before to be well on its way, and go back out faster if an answer is taken back.
      const fill = state.fill
      if (fill) {
        for (let piece = 1; piece < 4; piece++) {
          const to = piece <= fill.pieces ? 1 : 0
          const was = state.came[piece]!
          if (still) state.came[piece] = to
          else if (to > was) state.came[piece] = piece === 1 || state.came[piece - 1]! > 0.35 ? Math.min(1, was + dt / 0.9) : was
          else if (to < was) state.came[piece] = Math.max(0, was - dt / 0.5)
        }
      }
      // Build runs on the clock once the story's reached it and the pieces are all in; if the story
      // has gone on to Ship it hurries to finish; and it runs back out, quickly, if the story goes
      // back (once Ship has run back out itself). Under fill() it runs as far as it's been let,
      // resting on the week before the patch is done again until the last answer is in.
      const letTo = !fill || fill.pieces < 3 ? 0 : fill.built >= 1 ? BUILD_FULL : fill.built > 0 ? BUILD_JOIN + Math.min(fill.built * BUILD_WEEKS, BUILD_REDO_AFTER) * BUILD_WEEK : 0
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
      // they came together). Its sides spark in the others' colours and its outline lights; while
      // it waits to be sent, the outline lights again now and then. An answer taken back unsets it.
      if (!fill?.set) state.setAt = -10
      else if (!still && state.shipT <= 0 && state.target < 2.5 && state.buildT >= BUILD_FULL) {
        const { side, cx, cy } = layout
        if (state.setAt < 0) {
          state.setAt = t
          state.setLit = t
          state.traces.push({ piece: -1, u: 0.5, v: 0.5, t })
          for (const [nx, ny] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            for (let i = 0; i < 6; i++) {
              const along = (Math.random() - 0.5) * side * 0.9
              throwSparks(cx + (nx * side) / 2 + ny * along, cy + (ny * side) / 2 + nx * along, 1, side * 0.24, SET_HUES[i % SET_BANDS]!, nx, ny)
            }
          }
        } else if (t - state.setLit > SET_AGAIN_S) {
          state.setLit = t
          state.traces.push({ piece: -1, u: 0.5, v: 0.5, t })
        }
      }
      // Ship runs on the clock once the story's reached it and the thing is built, and back out
      // quickly if the story goes back.
      if (still) state.shipT = state.at >= STAGES - 1 ? SHIP_LAND : 0
      else if (state.target >= 2.5 && state.buildT >= BUILD_END) state.shipT = Math.min(SHIP_LAND, state.shipT + dt)
      else state.shipT = Math.max(0, state.shipT - dt * 3)
      render()
    },
    begin() {
      if (state.begun) return
      state.begun = true
      state.beganAt = state.t || performance.now() / 1000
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
      state.wake = []
      state.traces = []
      state.sparks = []
    },
    story(at) {
      state.target = at
      if (still) {
        state.at = Math.round(at)
        state.buildT = state.at >= 2 ? BUILD_FULL : 0
        state.shipT = state.at >= STAGES - 1 ? SHIP_LAND : 0
        render()
      }
    },
    fill(pieces, built, set = false) {
      state.fill = { pieces: Math.max(0, Math.min(3, Math.round(pieces))), built: clamp01(built), set }
    },
    pointer(x, y = 0) {
      state.px = x
      state.py = y
    },
    tap(x, y) {
      if (still) return
      throwSparks(x, y, 7, layout.side * 0.16, FROST)
      // On the bigger puzzle, the place pressed flashes its outline.
      if (state.at > 2.5) {
        const { side: bigSide } = layout.big
        const place = bigOwner((x - layout.cx) / bigSide + 0.5, (y - layout.cy) / bigSide + 0.5)
        if (place >= 0) state.pressAt[place] = state.t
        return
      }
      // On the square, the piece pressed lifts, and a light runs its outline out from the press.
      const u = (x - layout.cx) / layout.side + 0.5
      const v = (y - layout.cy) / layout.side + 0.5
      const piece = owner(u, v)
      if (piece < 0 || state.at >= 1.5) return
      state.liftAt[piece] = state.t
      if (piece === 0 || state.snapped[piece]) state.traces.push({ piece, u, v, t: state.t })
    },
  }
}
