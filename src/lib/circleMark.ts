// The Founders Circle's mark, live: a ring of mint glyphs turning on the field's floor, a few
// founders standing inside it, and light running round the ring. It gathers itself the first time
// it comes on screen, and the pointer tips it toward you and quickens it. Pure drawing:
// FoundersTeaser.tsx runs it.

import { hash } from './glyphArt'
import { FROST, MINT, drawAtlas, drawSprite, type Atlas } from './glyphAtlas'

export interface CircleMark {
  /** Fits the canvas to its box. */
  resize(): void
  /** Draws the frame at `now` (ms). */
  frame(now: number): void
  /** The ring gathers itself. */
  begin(): void
  /** The pointer over the panel, -1 to 1 each way from the mark's middle, or null when it leaves. */
  pointer(x: number | null, y?: number): void
}

/** Ramp glyphs by name (glyphArt's FINE_RAMP). */
const G = { dot: 1, colon: 3, tick: 5, plus: 9, star: 12, o: 14, at: 17 } as const
const RING = 34
const FOUNDERS = 7
/** Turns a second, at rest and with the pointer on it. */
const SPIN = 0.32
const SPIN_HOVER = 0.9
const TAU = Math.PI * 2

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeOut = (t: number) => 1 - (1 - t) ** 3
/** An angle's distance from zero, wrapped into -π to π. */
const wrap = (a: number) => a - TAU * Math.round(a / TAU)

export function createCircleMark(canvas: HTMLCanvasElement, options: { still: boolean }): CircleMark | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { still } = options
  const size = { width: 0, height: 0, dpr: 1, cellH: 0, cellW: 0 }
  let atlas: Atlas | null = null
  const state = { time: 0, last: 0, born: still ? -100 : -1, turn: 0, speed: SPIN, tilt: 0, shift: 0, px: 0, py: 0, over: false }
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
    size.cellH = Math.max(10, Math.min(20, height / 9.5))
    size.cellW = size.cellH * 0.6
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, size.dpr, Math.max(3, size.cellH * 0.7))
    if (still) draw()
  }

  const push = (hue: number, glyph: number, x: number, y: number, alpha: number, glow: number, white: number) => {
    if (alpha > 0.02) sprites.push(hue, glyph, x, y, alpha, glow, white)
  }

  function draw() {
    if (!atlas || !(size.cellW > 0)) return
    const { width: W, height: H } = size
    const t = state.time
    const since = state.born < 0 ? -1 : t - state.born
    sprites.length = 0

    const cx = W / 2 + state.shift * W * 0.04
    const cy = H * 0.5
    const rx = W * 0.4
    // Tipped toward you as the pointer comes over it.
    const ry = H * (0.23 + 0.07 * state.tilt)

    // The field's floor under it, a few rows going back, fading up as the ring gathers.
    const floor = still ? 1 : clamp01(since / 0.8)
    const rows = [1.1, 1.6, 2.3, 3.3, 4.8]
    rows.forEach((z, row) => {
      const y = cy + (H * 0.3) / z + ry * 0.35
      const step = (size.cellW * 3.2) / Math.sqrt(z)
      const span = (W * 0.62) / Math.sqrt(z)
      for (let x = cx - span; x <= cx + span; x += step) {
        const edge = 1 - Math.abs(x - cx) / span
        push(FROST, row < 2 ? G.colon : G.dot, x, y, floor * (0.14 + 0.24 * edge) * (1 - row * 0.12), 0, 0)
      }
    })

    // The ring, in two halves so the founders stand between them: the far side, then the near.
    const light = t * 1.5
    const ring = (front: boolean) => {
      for (let i = 0; i < RING; i++) {
        const angle = (i / RING) * TAU + state.turn
        const depth = Math.sin(angle)
        if (depth > 0 !== front) continue
        let x = cx + Math.cos(angle) * rx
        let y = cy + depth * ry
        let alpha = 0.32 + 0.68 * ((depth + 1) / 2)
        // Gathering: each glyph comes in from somewhere loose, one after another round the ring.
        if (!still) {
          const come = easeOut(clamp01((since - i * 0.025) / 1.0))
          if (come <= 0) continue
          x = x + (1 - come) * (hash(i, 7) - 0.5) * W * 1.1
          y = y + (1 - come) * (hash(i, 9) - 0.5) * H * 1.3
          alpha *= come
        }
        const lit = Math.exp(-(wrap(angle - light) ** 2) / 0.09)
        const glyph = lit > 0.5 ? G.at : depth > 0.35 ? G.o : depth > -0.35 ? G.plus : G.colon
        push(MINT, glyph, x, y, alpha + lit * 0.4, (front ? 0.5 : 0.15) + lit, lit * 0.6)
      }
    }
    ring(false)

    // The founders inside it, standing about, each bobbing a little; they arrive once it's round.
    for (let k = 0; k < FOUNDERS; k++) {
      const a = (k / FOUNDERS) * TAU + hash(k, 3) * 0.8
      const r = 0.25 + 0.4 * hash(k, 5)
      const x = cx + Math.cos(a) * rx * r
      const ground = cy + Math.sin(a) * ry * r
      let y = ground - size.cellH * (0.5 + 0.25 * Math.sin(t * 1.4 + k * 1.7))
      let alpha = 0.85
      if (!still) {
        const come = easeOut(clamp01((since - 0.7 - k * 0.09) / 0.7))
        if (come <= 0) continue
        y -= (1 - come) * H * 0.4
        alpha *= come
      }
      push(FROST, G.dot, x, ground, alpha * 0.35, 0, 0)
      push(k % 3 === 0 ? MINT : FROST, G.o, x, y, alpha, 0.45, 0.1)
    }

    ring(true)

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
    frame(now) {
      if (still) return
      if (!size.width) resize()
      const seconds = now / 1000
      const dt = state.last ? Math.min(1 / 20, Math.max(0, seconds - state.last)) : 0
      state.last = seconds
      state.time += dt
      const ease = 1 - Math.exp(-dt * 4)
      state.speed += ((state.over ? SPIN_HOVER : SPIN) - state.speed) * ease
      state.turn += dt * state.speed
      state.tilt += ((state.over ? 0.5 + 0.5 * state.py : 0) - state.tilt) * ease
      state.shift += ((state.over ? state.px : 0) - state.shift) * ease
      if (state.born >= 0 || still) draw()
    },
    begin() {
      if (state.born < 0) state.born = state.time
    },
    pointer(x, y) {
      if (x === null || y === undefined) {
        state.over = false
        return
      }
      state.over = true
      state.px = x
      state.py = y
    },
  }
}
