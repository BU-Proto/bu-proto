// The journey, live: one jigsaw in the field's glyphs, told in four stages as the section scrolls.
// Show up: your piece, on its own, a quarter of a picture, the rest of the square only an outline
// of where other pieces could go. Team up: three more pieces, each its own colour, come in from
// the edges and click into place, and the picture (a ring, the field's own figure) is whole.
// Build: the seams close and the four colours mix into one thing; now and then a patch goes rough
// and is done again. Ship: the finished square goes up on the shelf beside what was made before,
// and goes out from there: wave after wave runs down from it over the people scattered below, and
// each one it reaches lights up in a team colour, the people using it. Pure drawing:
// JourneyScene.tsx runs it.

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
  /** Where the story is, 0–3: whole numbers are the stages, in between a change under way. */
  story(at: number): void
  /** The pointer at (x, y) in CSS pixels from the canvas's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
  /** A press: a ripple out from it, and the piece under it lifts. */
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
/** The field's three figures (the ways in's glyphs). */
const RING: Picture = (u, v) => stroke(Math.abs(Math.hypot(u - 0.5, v - 0.5) - 0.28))
const CHEVRON: Picture = (u, v) => stroke(Math.min(toSegment(u, v, 0.34, 0.24, 0.66, 0.5), toSegment(u, v, 0.66, 0.5, 0.34, 0.76)))
const BAR: Picture = (u, v) => stroke(toSegment(u, v, 0.24, 0.66, 0.76, 0.66))
/** What's already on the shelf when this one goes up. */
const SHELF: readonly Picture[] = [BAR, CHEVRON]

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
  /** The square's size and middle, and the shelf's. */
  const layout = {
    side: 0,
    cx: 0,
    cy: 0,
    shelfSide: 0,
    shelfY: 0,
    slots: [] as number[],
    /** The people it goes out to, scattered under the shelf, each lit in one of the team's colours. */
    people: [] as { x: number; y: number; hue: number }[],
    /** The farthest any of them is from the shelf, so a wave knows when it has passed them all. */
    reach: 0,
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
    ripples: [] as { x: number; y: number; t: number; reach: number }[],
    snapped: [true, false, false, false],
    snapAt: [-10, -10, -10, -10],
    liftAt: [-10, -10, -10, -10],
    /** When the finished square reached the shelf and the waves began, or -1 before. */
    outAt: -1,
  }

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
    // The square a little below the middle, the caption under it; the shelf along the top: what
    // was made before, and room for this one.
    const side = Math.min(width * 0.72, height * 0.62)
    layout.side = side
    layout.cx = width / 2
    layout.cy = height * 0.56
    layout.shelfSide = side * 0.24
    layout.shelfY = Math.max(size.cellH, height * 0.03) + layout.shelfSide / 2
    const gap = layout.shelfSide * 0.45
    const span = 3 * layout.shelfSide + 2 * gap
    layout.slots = [0, 1, 2].map((k) => width / 2 - span / 2 + layout.shelfSide / 2 + k * (layout.shelfSide + gap))
    // The people: a loose scatter over the room under the shelf, a few places left empty.
    const top = layout.shelfY + layout.shelfSide / 2 + Math.max(size.cellH * 3, height * 0.1)
    const bottom = height * 0.9
    const across = Math.min(11, Math.max(5, Math.round(width / 72)))
    const down = Math.min(7, Math.max(3, Math.round((bottom - top) / 62)))
    const stepX = (width * 0.88) / across
    const stepY = (bottom - top) / down
    layout.people = []
    for (let row = 0; row < down; row++) {
      for (let col = 0; col < across; col++) {
        if (hash(col * 3 + 1, row * 5 + 2) > 0.74) continue
        const x = width * 0.06 + (col + 0.5 + (hash(col, row + 40) - 0.5) * 0.7) * stepX
        const y = top + (row + 0.5 + (hash(col + 40, row) - 0.5) * 0.6) * stepY
        layout.people.push({ x, y, hue: PIECE_HUE[Math.floor(hash(col + 9, row + 17) * 4)]! })
      }
    }
    const fromX = layout.slots[2]!
    const fromY = layout.shelfY + layout.shelfSide / 2
    layout.reach = Math.max(...layout.people.map((p) => Math.hypot(p.x - fromX, p.y - fromY)), height * 0.5)
    if (still) render()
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
    for (let piece = 0; piece < 4; piece++) {
      let ox = 0
      let oy = 0
      let shown = alpha
      if (piece === 0) {
        const arrive = state.begun ? ease((t - state.beganAt) / 1.2) : 0
        shown *= arrive
        oy = (1 - arrive) * side * 0.08 + Math.sin(t * 1.3) * side * 0.012 * (1 - team)
      } else {
        const p = ease((team - (piece - 1) * 0.12) / 0.76)
        if (p <= 0) continue
        if (!still && p >= 0.995 && !state.snapped[piece]) {
          state.snapped[piece] = true
          state.snapAt[piece] = t
          // One ripple, even when a quick scroll clicks them all in at once.
          if (!state.ripples.some((ripple) => t - ripple.t < 0.25)) state.ripples.push({ x: cx, y: cy, t, reach: side * 0.7 })
        } else if (p < 0.98) state.snapped[piece] = false
        ox = FROM[piece]![0] * side * (1 - p)
        oy = FROM[piece]![1] * side * (1 - p)
        shown *= clamp01(p * 2.5)
      }
      const lift = Math.sin(clamp01((t - state.liftAt[piece]!) / 0.55) * Math.PI)
      oy -= lift * side * 0.05
      if (shown <= 0.01) continue
      const flash = clamp01(1 - (t - state.snapAt[piece]!) / 0.6)
      eachCell(cx - side / 2 + ox, cy - side / 2 + oy, side, piece, (cell) => {
        const rough = roughAt(cell.u, cell.v, building)
        // The cuts are gaps until it's one thing, then fill in like the rest.
        const solid = cell.cut ? merge * (1 - rough) : 1
        if (solid <= 0.02) return
        const mixed = hash(cell.col * 7 + 3, cell.row * 13 + 1) < merge * (1 - rough)
        const hue = mixed ? FROST : PIECE_HUE[cell.piece]!
        paint(cell, RING, hue, shown * solid, rough, Math.max(flash * 0.6, mixed ? merge * 0.25 : 0))
      })
    }
  }

  /**
   * A cell of a piece: its grain, faint, in its colour, and over it the picture's line in dense
   * glyphs. A rough patch thins to dots.
   */
  function paint(cell: Cell, picture: Picture, hue: number, alpha: number, rough = 0, white = 0) {
    const ink = picture(cell.u, cell.v) * (1 - rough)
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

  /** A finished square, small, on the shelf. */
  function drawFinished(cx: number, cy: number, side: number, picture: Picture, alpha: number) {
    if (alpha <= 0.01) return
    eachCell(cx - side / 2, cy - side / 2, side, -1, (cell) => paint(cell, picture, FROST, alpha))
  }

  /** How often a wave leaves the shelf, in seconds. */
  const WAVE_EVERY = 3.2

  /**
   * Ship's end: waves running down and out from the finished square on the shelf, and the people
   * under it lighting up as the first one reaches them, each brightening as a later one passes.
   */
  function drawOut(alpha: number) {
    const { slots, shelfY, shelfSide, people, reach } = layout
    const fromX = slots[2]!
    const fromY = shelfY + shelfSide / 2
    const speed = size.height * 0.42
    const since = still ? Infinity : state.outAt < 0 ? -1 : state.t - state.outAt
    // The waves: dotted arcs under the shelf, fading as they go.
    const radii: number[] = []
    if (still) radii.push(reach * 0.55)
    else if (since >= 0) {
      for (let n = Math.floor(since / WAVE_EVERY); n >= 0; n--) {
        const r = (since - n * WAVE_EVERY) * speed
        if (r > reach * 1.1) break
        radii.push(r)
      }
    }
    for (const r of radii) {
      if (r < size.cellH) continue
      const fade = alpha * 0.85 * (1 - r / (reach * 1.1))
      const steps = Math.ceil((Math.PI * 2 * r) / (size.cellW * 1.8))
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2
        const x = fromX + Math.cos(a) * r
        const y = fromY + Math.sin(a) * r
        if (y < fromY + size.cellH || x < 0 || x > size.width) continue
        put(x, y, 0.2, FROST, fade)
      }
    }
    // The people: a dot until a wave reaches them, then lit, brighter as each wave passes.
    for (const person of people) {
      const d = Math.hypot(person.x - fromX, person.y - fromY)
      const after = since - d / speed
      if (!still && after < 0) {
        put(person.x, person.y, 0.07, FROST, alpha * 0.35)
        continue
      }
      const pulse = still ? 0 : Math.exp(-(after % WAVE_EVERY) * 3)
      put(person.x, person.y, 0.83, person.hue, alpha * (0.7 + 0.3 * pulse), pulse * 0.7)
    }
  }

  function render() {
    if (!atlas || !size.width) return
    const { width, height, dpr } = size
    const { side, cx, cy, shelfSide, shelfY, slots } = layout
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, width * dpr, height * dpr)
    const at = state.at
    const team = clamp01(at)
    const merge = clamp01(at - 1)
    const ship = clamp01(at - 2)

    // Show up: the slots the others could fill.
    drawSlots(cx, cy, side, (1 - team) * (state.begun ? ease((state.t - state.beganAt) / 1.2) : 0))

    // Ship: the shelf comes in, the square goes up onto it, and from there out to people.
    const shelf = ease(ship * 1.6)
    SHELF.forEach((picture, k) => drawFinished(slots[k]!, shelfY, shelfSide, picture, shelf * 0.8))
    const up = ease(ship)
    const projectSide = side + (shelfSide - side) * up
    const projectX = cx + (slots[2]! - cx) * up
    const projectY = cy + (shelfY - cy) * up
    drawProject(projectX, projectY, projectSide, team, merge, 1)
    const out = ease((ship - 0.55) / 0.45)
    if (ship < 0.9) state.outAt = -1
    else if (state.outAt < 0) state.outAt = state.t
    if (out > 0) drawOut(out)

    // Ripples: from a click, and from each piece as it clicks in.
    state.ripples = state.ripples.filter((ripple) => state.t - ripple.t < 0.9)
    for (const ripple of state.ripples) {
      const q = (state.t - ripple.t) / 0.9
      const r = ripple.reach * ease(q)
      const steps = Math.max(12, Math.ceil((Math.PI * 2 * r) / (size.cellW * 1.6)))
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2
        put(ripple.x + Math.cos(a) * r, ripple.y + Math.sin(a) * r, 0.1, FROST, (1 - q) * 0.6)
      }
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
      state.ripples.push({ x, y, t: state.t, reach: layout.side * 0.45 })
      const left = layout.cx - layout.side / 2
      const top = layout.cy - layout.side / 2
      const piece = owner((x - left) / layout.side, (y - top) / layout.side)
      if (piece >= 0 && state.at < 1.5) state.liftAt[piece] = state.t
    },
  }
}
