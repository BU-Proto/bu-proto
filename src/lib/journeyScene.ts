// The journey, live: one jigsaw in the field's glyphs, told in four stages as the section scrolls.
// Show up: your piece, on its own, a quarter of a picture, the rest of the square only an outline
// of where other pieces could go. Team up: three more pieces, each its own colour, come in from
// the edges and click into place, and the picture is whole: the Proto mark, read off its own file.
// Build: the seams close and the four colours mix into one thing; now and then a patch goes rough
// and is done again. Ship: the square shrinks to a piece's size and lifts; a bigger puzzle comes
// together under it, eight finished projects and one empty gap; the square drops into the gap, and
// as it lands the bigger puzzle lights up piece by piece, out from the gap.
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

/** The Proto mark's file, the grid it's read onto, and how much of the square it's set across. */
const MARK_FILE = '/proto-seal.svg'
const MARK_GRID = 128
const MARK_SPAN = 0.7

/**
 * The project's picture: the Proto mark, a part of it on each piece. Its path is filled on a small
 * canvas, softened a cell or so, so its edge runs down the ramp the way a drawn line's does, and
 * fitted to the middle of the square. Resolves null if the file can't be read.
 */
async function loadMark(): Promise<Picture | null> {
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
    const reach = 2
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
    return (u, v) => {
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
    /** When the finished square landed in the row, or -1 before. */
    landAt: -1,
    /** When each place in the bigger puzzle was last pressed. */
    pressAt: new Float32Array(BIG * BIG).fill(-10),
  }

  /** The bigger puzzle's places, worked out once a frame: lit for good, and flashing just now. */
  const bigWhole = new Float32Array(BIG * BIG)
  const bigFlash = new Float32Array(BIG * BIG)
  /**
   * What the four pieces make: the Proto mark once it's read (the ring if it can't be), and until
   * then nothing, so the pieces never show one figure and change to another.
   */
  let figure: Picture | null = null
  void loadMark().then((mark) => {
    figure = mark ?? RING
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

  /** How rough a patch of the build is just now: torn out, then done again, every few seconds. */
  function roughAt(u: number, v: number, building: number) {
    if (building <= 0) return 0
    const round = Math.floor(state.t / 3.4)
    const phase = frac(state.t / 3.4)
    const pu = 0.22 + 0.56 * hash(round, 11)
    const pv = 0.22 + 0.56 * hash(round, 23)
    const inside = clamp01((0.15 - Math.hypot(u - pu, v - pv)) / 0.04)
    if (!inside) return 0
    const torn = phase < 0.3 ? ease(phase / 0.08) : 1 - ease((phase - 0.3) / 0.45)
    return building * inside * torn
  }

  /** The project: four pieces, each at its own place on the way in, then one square. */
  function drawProject(cx: number, cy: number, side: number, team: number, merge: number, alpha: number) {
    const t = state.t
    const building = clamp01(1 - Math.abs(state.at - 2) / 0.45)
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
        const p = ease((team - (piece - 1) * 0.12) / 0.76)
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
      oy -= lift * side * 0.05
      if (shown <= 0.01) continue
      const flash = clamp01(1 - (t - state.snapAt[piece]!) / 0.6)
      const lights = state.traces.length > 0
      eachCell(cx - side / 2 + ox, cy - side / 2 + oy, side, piece, (cell) => {
        const rough = roughAt(cell.u, cell.v, building)
        // The cuts are gaps until it's one thing, then fill in like the rest.
        const solid = cell.cut ? merge * (1 - rough) : 1
        if (solid > 0.02) {
          const mixed = hash(cell.col * 7 + 3, cell.row * 13 + 1) < merge * (1 - rough)
          const hue = mixed ? FROST : PIECE_HUE[cell.piece]!
          paint(cell, figure, hue, shown * solid, rough, Math.max(flash * 0.6, mixed ? merge * 0.25 : 0))
        }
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
  function paint(cell: Cell, picture: Picture | null, hue: number, alpha: number, rough = 0, white = 0) {
    const ink = picture ? picture(cell.u, cell.v) * (1 - rough) : 0
    const grain = 0.13 + 0.15 * noise(cell.u * 9 + cell.piece * 5.3, cell.v * 9 + state.t * 0.15)
    if (ink > 0.12) put(cell.x, cell.y, 0.7 + 0.3 * ink, hue, alpha, white)
    else put(cell.x, cell.y, grain * (1 - rough * 0.6), hue, alpha * 0.55, white * 0.5)
  }

  /** Where the rest of the square would go: its cuts, faintly. */
  function drawSlots(cx: number, cy: number, side: number, alpha: number) {
    if (alpha <= 0.01) return
    for (let piece = 1; piece < 4; piece++) {
      eachCell(cx - side / 2, cy - side / 2, side, piece, (cell) => {
        if (cell.edge) put(cell.x, cell.y, 0.06, FROST, alpha * 0.28)
      })
    }
  }

  /**
   * Ship's bigger puzzle: each finished project in its own colour, faint, with gaps along its cuts
   * and a dotted outline round the empty gap; with `filled` what this one brought is in the gap.
   * `landed` seconds after it went in (-1 before), the pieces light up one after another, out from
   * the gap to the ones beside it and on to the corners, each with its outline flashing white.
   */
  function drawBig(alpha: number, filled: number, landed: number) {
    const { side: bigSide, cols, rows, piece, edge, cut } = layout.big
    const left = layout.cx - bigSide / 2
    const top = layout.cy - bigSide / 2
    const cell = { u: 0, v: 0, piece: 0, edge: false, cut: false, col: 0, row: 0, x: 0, y: 0 }
    // Place by place: how far it's lit for good, and the flash going over it now.
    for (let place = 0; place < BIG * BIG; place++) {
      const steps = Math.abs((place % BIG) - (GAP % BIG)) + Math.abs(Math.floor(place / BIG) - Math.floor(GAP / BIG))
      const since = landed < 0 ? -1 : landed - steps * 0.14
      bigWhole[place] = still ? filled : since <= 0 ? 0 : ease(since / 0.6)
      const pressed = clamp01(1 - (state.t - state.pressAt[place]!) / 0.7)
      bigFlash[place] = still ? 0 : Math.max(pressed, since <= 0 ? 0 : clamp01(1 - since / 0.8))
    }
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const k = row * cols + col
        const at = piece[k]!
        if (at < 0) continue
        const x = left + ((col + 0.5) / cols) * bigSide
        const y = top + ((row + 0.5) / rows) * bigSide
        if (at === GAP && filled <= 0) {
          if (edge[k]) put(x, y, 0.08, FROST, alpha * 0.7)
          continue
        }
        if (cut[k]) continue
        cell.u = ((col + 0.5) / cols) * BIG - (at % BIG)
        cell.v = ((row + 0.5) / rows) * BIG - Math.floor(at / BIG)
        cell.piece = at
        cell.col = col
        cell.row = row
        cell.x = x
        cell.y = y
        const mine = at === GAP
        const whole = bigWhole[at]!
        const flash = bigFlash[at]!
        const hue = mine ? FROST : PIECE_HUE[at % 4]!
        const shown = mine ? 1 : alpha * (0.5 + 0.5 * whole)
        paint(cell, mine ? figure : BIG_PICTURES[at]!, hue, shown, 0, mine ? Math.max(flash, 0.25 * whole) : 0.45 * flash)
        // Its outline glints as the light gets to it: quick, and quieter than the picture.
        if (edge[k] && flash > 0.02) put(x, y, 0.55 + 0.45 * flash, FROST, shown * flash * 0.6)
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
    const at = state.at
    const team = clamp01(at)
    const merge = clamp01(at - 1)
    const ship = clamp01(at - 2)

    // Show up: the slots the others could fill.
    drawSlots(cx, cy, side, (1 - team) * (state.begun ? ease((state.t - state.beganAt) / 1.2) : 0))

    // Ship: the square shrinks to a piece's size and lifts clear; the bigger puzzle comes together
    // under it, its gap empty; the square drops into the gap, and as it lands the whole puzzle lights.
    const piece = big.side / BIG
    const gapX = cx - big.side / 2 + piece * ((GAP % BIG) + 0.5)
    const gapY = cy - big.side / 2 + piece * (Math.floor(GAP / BIG) + 0.5)
    const liftY = Math.max(piece * 0.55, cy - big.side / 2 - piece * 0.62)
    const shrink = ease(ship / 0.42)
    const around = ease((ship - 0.22) / 0.36)
    const drop = ease((ship - 0.58) / 0.36)
    if (ship < 0.9) state.landAt = -1
    else if (!still && drop > 0.995 && state.landAt < 0) {
      state.landAt = state.t
      // It lands: its four sides spark, into the pieces it now sits between.
      for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        throwSparks(gapX + (sx * piece) / 2, gapY + (sy * piece) / 2, 3, piece * 0.5, FROST, sx, sy)
      }
    }
    const filled = still ? (ship >= 1 ? 1 : 0) : state.landAt < 0 ? 0 : 1
    if (around > 0) drawBig(around, filled, state.landAt < 0 ? -1 : state.t - state.landAt)
    if (!filled) {
      const projectSide = side + (piece - side) * shrink
      const projectX = cx + (gapX - cx) * shrink
      const projectY = cy + (liftY - cy) * shrink + (gapY - liftY) * drop
      drawProject(projectX, projectY, projectSide, team, merge, 1)
    }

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
      state.landAt = -1
      state.traces = []
      state.sparks = []
    },
    story(at) {
      state.target = at
      if (still) {
        state.at = Math.round(at)
        render()
      }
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
