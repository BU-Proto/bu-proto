// The events' rail, live: one line of the field's glyphs through the semester, dim where it's
// past and bright ahead, light flowing along it into the future, today marked in mint with a
// pulse going out from it, a tick each week, and a stem up or down from the line to each night's
// card. It draws itself in from the left the first time it's seen, and a night under the pointer
// gets a light running to it from today. Pure drawing: EventRail.tsx runs it.

import { FROST, GLYPH_HUES, MINT, drawAtlas, drawSprite, type Atlas } from './glyphAtlas'

export interface RailNight {
  /** Where it hangs on the rail, in rail pixels. */
  x: number
  hue: (typeof GLYPH_HUES)[number]
  /** Up (-1) or down (1) from the line, and how far its card sits from it. */
  side: number
  stem: number
  past: boolean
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
}

export interface EventRail {
  resize(): void
  frame(now: number, view: RailView): void
  /** It draws itself in. */
  begin(): void
  /** How far across the stage it has drawn itself so far, in stage pixels. */
  drawn(): number
}

const G = { dot: 1, colon: 3, tick: 5, dash: 6, tilde: 7, equal: 8, plus: 9, star: 12, o: 14, at: 17 } as const
/** Seconds it takes to draw itself across the stage. */
const DRAW_IN = 1.3
/** How fast light flows along the rail ahead of today, in pixels a second. */
const FLOW = 120
const TAU = Math.PI * 2

const frac = (v: number) => v - Math.floor(v)
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export function createEventRail(canvas: HTMLCanvasElement, options: { still: boolean }): EventRail | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { still } = options
  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0 }
  let atlas: Atlas | null = null
  const state = { time: 0, last: 0, born: still ? -100 : -1 }
  const sprites: number[] = []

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

  function draw(view: RailView) {
    if (!atlas || !(size.cellW > 0) || !Number.isFinite(view.offset)) return
    const { cellW, cellH, width: W } = size
    const t = state.time
    const { offset, railY, now } = view
    sprites.length = 0
    // How far across the stage it has drawn itself.
    const reach = still ? W + 40 : state.born < 0 ? -1 : clamp01((t - state.born) / DRAW_IN) * (W + 40)
    if (reach < 0) return
    const shown = (sx: number) => sx <= reach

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

    // Each night's stem, from the line to its card, and its node on the line.
    view.nights.forEach((night, index) => {
      const sx = night.x - offset
      if (!shown(sx)) return
      const hue = GLYPH_HUES.indexOf(night.hue)
      const lit = view.lit === index ? 1 : 0
      const strength = night.past ? 0.3 : 0.7
      const steps = Math.max(1, Math.floor(night.stem / (cellH * 0.8)))
      for (let k = 1; k <= steps; k++) {
        const y = railY + night.side * k * (night.stem / steps)
        const travel = still ? 0 : Math.max(0, 1 - Math.abs(frac(t * 0.8 + index * 0.37) * (steps + 4) - k) / 1.5)
        push(hue, G.colon, sx, y, strength * 0.7 + lit * 0.4 + travel * 0.3, lit * 0.6 + travel * 0.4)
      }
      const pulse = still ? 0 : 0.5 + 0.5 * Math.sin(t * 2.2 + index)
      push(hue, night.past ? G.o : G.at, sx, railY, strength + 0.25 * pulse + lit * 0.3, (night.past ? 0.2 : 0.6) + lit * 0.6 + pulse * 0.3, lit * 0.4)
    })

    // Today: a mint mark across the line, and a ring going out from it now and then.
    const nx = now - offset
    if (shown(nx)) {
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue
        push(MINT, G.colon, nx, railY + k * cellH * 0.75, 0.9 - Math.abs(k) * 0.12, 0.8)
      }
      push(MINT, G.at, nx, railY, 1, 1, 0.4)
      if (!still) {
        const age = frac(t / 2.4)
        const r = cellH * (1 + age * 5)
        const steps = Math.ceil((TAU * r) / (cellW * 1.6))
        for (let s = 0; s < steps; s++) {
          const turn = (s / steps) * TAU
          push(MINT, G.dot, nx + Math.cos(turn) * r * 1.4, railY + Math.sin(turn) * r * 0.6, (1 - age) * 0.6, (1 - age) * 0.5)
        }
      }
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

    // A bright head where it's still drawing itself in.
    if (!still && reach < W) {
      push(FROST, G.at, reach, railY, 1, 1, 0.6)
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
    drawn() {
      if (still) return size.width + 40
      if (state.born < 0) return -1
      return clamp01((state.time - state.born) / DRAW_IN) * (size.width + 40)
    },
  }
}
