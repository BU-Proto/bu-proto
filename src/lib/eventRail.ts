// The events' rail, live: one line of the field's glyphs through the semester, dim where it's
// past and bright ahead, light flowing along it into the future, today marked in white with a
// pulse going out from it, a tick each week, and a stem up or down from the line to each night's
// card. The next night has no card on the line: its panel sits over the stage instead, and a
// thread in the night's colour runs down from the panel's date to the night's place on the line, bending to follow it as
// the row slides. The first time it's seen the thread drops from the panel, lands with a ring, and
// the line draws itself out both ways from there (from the left, when there's no thread). A night
// under the pointer gets a light running to it from today. Pure drawing: EventRail.tsx runs it.

import { FROST, GLYPH_HUES, drawAtlas, drawSprite, type Atlas } from './glyphAtlas'

export interface RailNight {
  /** Where it hangs on the rail, in rail pixels. */
  x: number
  hue: (typeof GLYPH_HUES)[number]
  /** Up (-1) or down (1) from the line, and how far its card sits from it. */
  side: number
  stem: number
  past: boolean
}

/** The thread from the next night's panel down to it: which night, and where it leaves the panel. */
export interface RailThread {
  index: number
  /** Across the stage, in stage pixels, where it leaves the panel's foot. */
  from: number
  /** The pointer is on the panel: the thread runs brighter. */
  lit: boolean
}

/** Where everything is this frame, in rail pixels; `offset` is the rail's slide past the stage. */
export interface RailView {
  offset: number
  railY: number
  start: number
  end: number
  now: number
  nights: readonly RailNight[]
  weeks: readonly number[]
  /** The night under the pointer, if any. */
  lit: number | null
  thread: RailThread | null
}

export interface EventRail {
  resize(): void
  frame(now: number, view: RailView): void
  /** It draws itself in. */
  begin(): void
  /** The stretch of the rail drawn in so far, in rail pixels, or null before it starts. */
  reached(): { from: number; to: number } | null
}

const G = { dot: 1, colon: 3, tick: 5, dash: 6, tilde: 7, equal: 8, plus: 9, star: 12, o: 14, at: 17 } as const
/** Seconds it takes to draw itself across the stage. */
const DRAW_IN = 1.3
/** Seconds the thread takes to drop from the panel to the line. */
const DROP = 0.75
/** How fast light flows along the rail ahead of today, in pixels a second. */
const FLOW = 120
/** Points along the thread's curve, for spacing its glyphs evenly. */
const SAMPLES = 48
const TAU = Math.PI * 2

const frac = (v: number) => v - Math.floor(v)
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export function createEventRail(canvas: HTMLCanvasElement, options: { still: boolean }): EventRail | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { still } = options
  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0 }
  let atlas: Atlas | null = null
  const state = { time: 0, last: 0, born: still ? -100 : -1, center: Number.NaN, from: Number.NaN, to: Number.NaN }
  const sprites: number[] = []
  const curve = { x: new Float32Array(SAMPLES + 1), y: new Float32Array(SAMPLES + 1), at: new Float32Array(SAMPLES + 1) }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    size.cellH = Math.max(12, Math.min(20, width / 70))
    size.cellW = size.cellH * 0.6
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, size.dpr, Math.max(3, size.cellH * 0.6))
  }

  const push = (hue: number, glyph: number, x: number, y: number, alpha: number, glow: number, white = 0) => {
    if (alpha > 0.02 && x > -20 && x < size.width + 20) sprites.push(hue, glyph, x, y, alpha, glow, white)
  }

  /** A ring of dots going out from a point, `age` of the way through (0 to 1). */
  const ring = (hue: number, x: number, y: number, age: number, strength: number) => {
    const r = size.cellH * (1 + age * 5)
    const steps = Math.ceil((TAU * r) / (size.cellW * 1.6))
    for (let s = 0; s < steps; s++) {
      const turn = (s / steps) * TAU
      push(hue, G.dot, x + Math.cos(turn) * r * 1.4, y + Math.sin(turn) * r * 0.6, (1 - age) * strength, (1 - age) * strength * 0.8)
    }
  }

  /**
   * The thread, from the panel's foot at `ax` down to just over the night's node at `nx`: straight
   * down when the night is under the panel's date, an S bending across to it when it isn't, thinning
   * out the further off it slides, in the night's `hue`. `grow` is how much of it has dropped so far.
   */
  function thread(hue: number, ax: number, nx: number, bottom: number, grow: number, lit: boolean) {
    const { cellH, width: W } = size
    const fade = clamp01(1 - (Math.abs(nx - ax) - W * 0.45) / (W * 0.35))
    if (fade < 0.02 || bottom <= 0) return
    // x eases across while y runs straight down, so it leaves the panel and meets the line upright.
    let length = 0
    for (let i = 0; i <= SAMPLES; i++) {
      const u = i / SAMPLES
      const x = ax + (nx - ax) * u * u * (3 - 2 * u)
      const y = bottom * u
      if (i > 0) length += Math.hypot(x - curve.x[i - 1]!, y - curve.y[i - 1]!)
      curve.x[i] = x
      curve.y[i] = y
      curve.at[i] = length
    }
    const gap = cellH * 0.8
    const reach = length * grow
    const t = state.time
    const along = still ? -1 : frac(t / (lit ? 1.1 : 1.9))
    let j = 0
    let headX = ax
    let headY = 0
    for (let s = gap * 0.5; s <= reach; s += gap) {
      while (j < SAMPLES - 1 && curve.at[j + 1]! < s) j++
      const span = curve.at[j + 1]! - curve.at[j]! || 1
      const k = (s - curve.at[j]!) / span
      const dx = curve.x[j + 1]! - curve.x[j]!
      const dy = curve.y[j + 1]! - curve.y[j]!
      const x = curve.x[j]! + dx * k
      const y = curve.y[j]! + dy * k
      const u = s / (length || 1)
      // Light running down it, now and then: from the panel to the night.
      const light = along < 0 ? 0 : Math.max(0, 1 - Math.abs(u - along) * 9)
      const glyph = Math.abs(dx) > Math.abs(dy) * 1.3 ? G.tilde : light > 0.6 ? G.plus : G.colon
      push(hue, glyph, x, y, (0.42 + (lit ? 0.25 : 0) + light * 0.5) * fade, (0.25 + (lit ? 0.3 : 0) + light * 0.7) * fade, light > 0.6 ? 0.35 * light * fade : 0)
      headX = x
      headY = y
    }
    // Where it leaves the panel, and its head while it's still dropping.
    push(hue, G.o, ax, cellH * 0.45, 0.85 * fade, 0.7 * fade)
    if (!still && grow < 1) push(hue, G.star, headX, headY, fade, fade, 0.5)
  }

  function draw(view: RailView) {
    if (!atlas || !(size.cellW > 0) || !Number.isFinite(view.offset)) return
    const { cellW, cellH, width: W } = size
    const t = state.time
    const { offset, railY, now } = view
    sprites.length = 0
    const age = still ? Number.POSITIVE_INFINITY : state.born < 0 ? -1 : t - state.born
    if (age < 0) return
    const tie = view.thread
    const tied = tie ? view.nights[tie.index] : undefined
    // The line draws itself out both ways from where the thread lands, once it has; with no
    // thread, from the left edge of where the row sat when it began.
    const wait = tied ? DROP : 0
    if (!tied && Number.isNaN(state.center)) state.center = offset
    const center = tied ? tied.x : state.center
    // Once it's all the way out it's the whole rail, however far the row is slid.
    const out = (age - wait) / DRAW_IN
    const r = still || out >= 1 ? Number.POSITIVE_INFINITY : out < 0 ? -1 : out * (W + 40)
    state.from = center - r
    state.to = center + r
    const shown = (sx: number) => sx + offset >= state.from && sx + offset <= state.to

    // The line: dim behind today, brighter ahead, with light flowing along it into the future.
    const from = Math.max(view.start, offset - cellW)
    const to = Math.min(view.end, offset + W + cellW, from + cellW * 2000)
    for (let x = from - (from % cellW); x <= to; x += cellW) {
      const sx = x - offset
      if (!shown(sx)) continue
      const ahead = x >= now
      let glow = 0
      let glyph: number = G.dash
      let alpha = ahead ? 0.42 : 0.16
      if (ahead && !still) {
        // Pulses a little apart, travelling right.
        const along = frac((x - now - t * FLOW) / 260)
        const light = Math.max(0, 1 - Math.abs(along - 0.5) * 12)
        if (light > 0) {
          glyph = light > 0.6 ? G.plus : G.equal
          alpha += light * 0.5
          glow = light * 0.8
        }
      }
      push(FROST, glyph, sx, railY, alpha, glow)
    }

    // A tick each week.
    for (const x of view.weeks) {
      const sx = x - offset
      if (!shown(sx) || x < view.start || x > view.end) continue
      const ahead = x >= now
      push(FROST, G.tick, sx, railY - cellH * 0.9, ahead ? 0.32 : 0.14, 0)
    }

    // Each night's stem, from the line to its card, and its node on the line. The next night has
    // no card here, so no stem: its node breathes, brighter, where the thread comes down.
    view.nights.forEach((night, index) => {
      const sx = night.x - offset
      if (!shown(sx)) return
      const pulse = still ? 0 : 0.5 + 0.5 * Math.sin(t * 2.2 + index)
      const hue = GLYPH_HUES.indexOf(night.hue)
      if (night === tied) {
        push(hue, G.at, sx, railY, 0.85 + 0.15 * pulse, 0.8 + 0.4 * pulse, 0.3 + 0.2 * pulse)
        return
      }
      const lit = view.lit === index ? 1 : 0
      const strength = night.past ? 0.3 : 0.7
      const steps = Math.max(1, Math.floor(night.stem / (cellH * 0.8)))
      for (let k = 1; k <= steps; k++) {
        const y = railY + night.side * k * (night.stem / steps)
        const travel = still ? 0 : Math.max(0, 1 - Math.abs(frac(t * 0.8 + index * 0.37) * (steps + 4) - k) / 1.5)
        push(hue, G.colon, sx, y, strength * 0.7 + lit * 0.4 + travel * 0.3, lit * 0.6 + travel * 0.4)
      }
      push(hue, night.past ? G.o : G.at, sx, railY, strength + 0.25 * pulse + lit * 0.3, (night.past ? 0.2 : 0.6) + lit * 0.6 + pulse * 0.3, lit * 0.4)
    })

    // The thread down from the next night's panel, and a ring where it lands.
    if (tie && tied) {
      const nx = tied.x - offset
      const hue = GLYPH_HUES.indexOf(tied.hue)
      thread(hue, tie.from, nx, railY - cellH * 0.75, still ? 1 : 1 - (1 - clamp01(age / DROP)) ** 3, tie.lit)
      if (!still && age >= DROP && age < DROP + 1.2) ring(hue, nx, railY, (age - DROP) / 1.2, 0.9)
    }

    // Today: a white mark across the line, and a ring going out from it now and then.
    const nx = now - offset
    if (shown(nx)) {
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue
        push(FROST, G.colon, nx, railY + k * cellH * 0.75, 0.9 - Math.abs(k) * 0.12, 0.8)
      }
      push(FROST, G.at, nx, railY, 1, 1, 0.4)
      if (!still) ring(FROST, nx, railY, frac(t / 2.4), 0.6)
    }

    // The night under the pointer: light runs to it along the line from today, again and again.
    if (view.lit !== null && !still) {
      const night = view.nights[view.lit]
      if (night) {
        const hue = GLYPH_HUES.indexOf(night.hue)
        const along = frac(t / 1.1)
        for (let k = 0; k < 6; k++) {
          const at = along - k * 0.025
          if (at < 0) continue
          const x = now + (night.x - now) * at
          push(hue, k === 0 ? G.star : G.plus, x - offset, railY, 1 - k * 0.15, 1 - k * 0.15, k === 0 ? 0.5 : 0)
        }
      }
    }

    // Bright heads where it's still drawing itself out.
    if (!still && r >= 0 && r < W + 40) {
      push(FROST, G.at, state.from - offset, railY, 1, 1, 0.6)
      push(FROST, G.at, state.to - offset, railY, 1, 1, 0.6)
    }

    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalAlpha = 1
    context!.clearRect(0, 0, canvas.width, canvas.height)
    const dpr = size.dpr
    for (let i = 0; i < sprites.length; i += 7) {
      if (sprites[i + 5]! > 0.02) drawSprite(context!, atlas, dpr, sprites[i]!, true, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 5]!)
    }
    for (let i = 0; i < sprites.length; i += 7) drawSprite(context!, atlas, dpr, sprites[i]!, false, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 4]!)
    for (let i = 0; i < sprites.length; i += 7) {
      if (sprites[i + 6]! > 0.03) drawSprite(context!, atlas, dpr, FROST, false, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 6]!)
    }
  }

  return {
    resize,
    frame(now, view) {
      if (!size.width) resize()
      const seconds = now / 1000
      const dt = state.last ? Math.min(1 / 20, Math.max(0, seconds - state.last)) : 0
      state.last = seconds
      if (!still) state.time += dt
      draw(view)
    },
    begin() {
      if (state.born < 0 && !still) state.born = state.time
    },
    reached() {
      if (still) return { from: Number.NEGATIVE_INFINITY, to: Number.POSITIVE_INFINITY }
      // Nothing yet while the thread is still dropping (from is past to then).
      if (state.born < 0 || !(state.from <= state.to)) return null
      return { from: state.from, to: state.to }
    },
  }
}
