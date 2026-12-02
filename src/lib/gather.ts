// The landing's last beat: everyone turns up. When the ask comes into view, glyphs stream in from
// both edges of the screen, the way the crowd walks into the journey, and gather into a ring round
// the Join button. When the last of them is in, a mint pulse goes out from the ring and the
// button lights; after that the ring turns slowly, and pulls in tighter and quicker while the
// button is under the pointer. Pure drawing: Home.tsx runs it.

import { FROST, GLYPH_HUES, MINT, drawAtlas, drawSprite, type Atlas } from './glyphAtlas'
import { hash } from './glyphArt'

export interface Gather {
  resize(): void
  frame(now: number): void
  /** They start to arrive. */
  begin(): void
  /** Where the button is, in CSS pixels from the canvas's top left. */
  aim(x: number, y: number, width: number, height: number): void
  /** The button is under the pointer, or isn't. */
  hover(on: boolean): void
}

const SKY = GLYPH_HUES.indexOf('sky')
const IRIS = GLYPH_HUES.indexOf('iris')
const ROSE = GLYPH_HUES.indexOf('rose')
const G = { dot: 1, colon: 3, tick: 5, plus: 9, star: 12, o: 14, at: 17 } as const
/** Seconds a glyph takes to arrive, and the most one waits before it sets off. */
const TRAVEL = 1.7
const SETOFF = 1.1
const TAU = Math.PI * 2

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export function createGather(canvas: HTMLCanvasElement, options: { still: boolean; onGathered?: () => void }): Gather | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { still } = options
  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0 }
  const aim = { x: 0, y: 0, width: 140, height: 48 }
  let atlas: Atlas | null = null
  const state = { time: 0, last: 0, born: still ? -100 : -1, gathered: still, waveAt: -1, over: false, pull: 0, turn: 0 }
  const sprites: number[] = []
  let count = 0

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    size.cellH = Math.max(12, Math.min(20, width / 80))
    size.cellW = size.cellH * 0.6
    count = Math.round(Math.max(90, Math.min(220, width / 7)))
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, size.dpr, Math.max(3, size.cellH * 0.7))
    if (still) draw()
  }

  const push = (hue: number, glyph: number, x: number, y: number, alpha: number, glow: number, white = 0) => {
    if (alpha > 0.02) sprites.push(hue, glyph, x, y, alpha, glow, white)
  }

  /** Glyph i's look: mostly frost and mint people, with the field's three among them. */
  function look(i: number) {
    const pick = hash(i, 3)
    const hue = pick < 0.42 ? FROST : pick < 0.7 ? MINT : pick < 0.8 ? SKY : pick < 0.9 ? IRIS : ROSE
    const kind = hash(i, 5)
    const glyph = kind < 0.45 ? G.o : kind < 0.7 ? G.plus : kind < 0.85 ? G.star : G.colon
    return { hue, glyph }
  }

  /**
   * Where glyph i sits now: two wide, low rings round the button, like a planet's, turning
   * opposite ways. Low enough to stay clear of the line of words just over the button; the far
   * side (above it) dimmer than the near.
   */
  function seat(i: number) {
    const outer = hash(i, 7) > 0.55
    const tight = 1 - 0.16 * state.pull
    // The rings' reach out from the button, narrower on a narrow screen so they stay on it.
    const reach = Math.min(1, size.width / 1100)
    const rx = (aim.width / 2 + ((outer ? 170 : 84) + 20 * hash(i, 9)) * reach) * tight
    const ry = (aim.height / 2 + (outer ? 20 : 10) + 4 * hash(i, 11)) * tight
    const angle = (i / count) * TAU + hash(i, 13) * 0.4 + state.turn * (outer ? -0.6 : 1)
    const near = (Math.sin(angle) + 1) / 2
    return { x: aim.x + Math.cos(angle) * rx, y: aim.y + Math.sin(angle) * ry, outer, near }
  }

  function draw() {
    if (!atlas || !(size.cellW > 0)) return
    const { width: W, height: H, cellH } = size
    const t = state.time
    const since = still ? 100 : state.born < 0 ? -1 : t - state.born
    sprites.length = 0
    let arrived = 0

    if (since >= 0) {
      for (let i = 0; i < count; i++) {
        const { hue, glyph } = look(i)
        const home = seat(i)
        const setoff = hash(i, 17) * SETOFF
        const p = still ? 1 : clamp01((since - setoff) / TRAVEL)
        if (p <= 0) continue
        if (p >= 1) arrived++
        // From off one side, along a curve, into its seat.
        const side = i % 2 ? 1 : -1
        const x0 = side < 0 ? -30 - hash(i, 19) * W * 0.25 : W + 30 + hash(i, 19) * W * 0.25
        const y0 = H * (0.15 + 0.75 * hash(i, 23))
        const cx = aim.x + side * W * (0.15 + 0.2 * hash(i, 29))
        const cy = H * (0.1 + 0.8 * hash(i, 31))
        const e = easeInOut(p)
        const u = 1 - e
        const x = u * u * x0 + 2 * u * e * cx + e * e * home.x
        const y = u * u * y0 + 2 * u * e * cy + e * e * home.y
        const bob = still ? 0 : Math.sin(t * 1.4 + i) * 1.5 * e
        const near = 1 - Math.abs(0.5 - p) * 2
        const lit = state.pull * (hue === MINT ? 0.5 : 0.25)
        const depth = 0.45 + 0.55 * (1 - e + e * home.near)
        push(state.pull > 0.5 && hue === FROST ? MINT : hue, glyph, x, y + bob, (0.55 + 0.4 * e) * (home.outer ? 0.8 : 1) * depth + lit, (0.35 + 0.4 * near) * depth + lit, 0.15 * near)
        // A short trail behind it while it's on its way.
        if (p < 1 && near > 0.15) {
          const ahead = Math.min(1, p + 0.02)
          const e2 = easeInOut(ahead)
          const u2 = 1 - e2
          const nx = u2 * u2 * x0 + 2 * u2 * e2 * cx + e2 * e2 * home.x
          const ny = u2 * u2 * y0 + 2 * u2 * e2 * cy + e2 * e2 * home.y
          const length = Math.hypot(nx - x, ny - y) || 1
          for (let k = 1; k <= 3; k++) {
            push(hue, k === 1 ? G.colon : G.dot, x - ((nx - x) / length) * k * cellH * 0.7, y - ((ny - y) / length) * k * cellH * 0.7, 0.4 * near * (1 - k / 4), 0.2 * near)
          }
        }
      }
    }

    // Everyone's in: once, a mint pulse goes out from the ring.
    if (!state.gathered && count > 0 && arrived === count) {
      state.gathered = true
      state.waveAt = t
      options.onGathered?.()
    }
    if (state.waveAt >= 0) {
      const age = (t - state.waveAt) / 1.6
      if (age < 1) {
        const grow = 1 - (1 - age) ** 3
        const rx = aim.width / 2 + 60 + grow * W * 0.45
        const ry = aim.height / 2 + 34 + grow * H * 0.5
        const steps = Math.ceil((TAU * Math.max(rx, ry)) / (size.cellW * 1.8))
        for (let s = 0; s < steps; s++) {
          const angle = (s / steps) * TAU
          push(MINT, age < 0.35 ? G.plus : G.dot, aim.x + Math.cos(angle) * rx, aim.y + Math.sin(angle) * ry, (1 - age) * 0.8, (1 - age) * 0.8)
        }
      }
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
    frame(now) {
      if (still) return
      if (!size.width) resize()
      const seconds = now / 1000
      const dt = state.last ? Math.min(1 / 20, Math.max(0, seconds - state.last)) : 0
      state.last = seconds
      state.time += dt
      state.pull += ((state.over ? 1 : 0) - state.pull) * (1 - Math.exp(-dt * 5))
      state.turn += dt * (0.12 + 0.5 * state.pull)
      draw()
    },
    begin() {
      if (state.born < 0 && !still) state.born = state.time
    },
    aim(x, y, width, height) {
      aim.x = x
      aim.y = y
      aim.width = width
      aim.height = height
      if (still) draw()
    },
    hover(on) {
      state.over = on
    },
  }
}
