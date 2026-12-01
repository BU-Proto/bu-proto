// The record as a constellation, drawn from the real wins: each win a rose star, in order across
// the sky, joined by a faint line; each hackathon an iris node below, linked to the stars won
// there; each win's team its sky dots, orbiting it. It lights star by star as the tally counts
// up, twinkles after, and a star under the pointer brightens with its team and its hackathon.
// Pure drawing: WinTally.tsx runs it.

import { FROST, GLYPH_HUES, drawAtlas, drawSprite, type Atlas } from './glyphAtlas'

export interface SkyWin {
  /** Which hackathon it was won at, as a key: wins at the same one share a node. */
  event: string
  /** How many builders were on the team. */
  team: number
  /** A first place gets the brightest glyph. */
  first: boolean
}

export interface WinSky {
  resize(): void
  frame(now: number): void
  /** It lights up, star by star. */
  begin(): void
  /** The pointer at (x, y) from the canvas's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
}

const SKY = GLYPH_HUES.indexOf('sky')
const IRIS = GLYPH_HUES.indexOf('iris')
const ROSE = GLYPH_HUES.indexOf('rose')
const G = { dot: 1, colon: 3, plus: 9, star: 12, o: 14, pct: 15, at: 17 } as const
/** Seconds between one star lighting and the next. */
const STAGGER = 0.12
const TAU = Math.PI * 2

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export function createWinSky(
  canvas: HTMLCanvasElement,
  wins: readonly SkyWin[],
  options: { still: boolean; onHover?: (index: number | null, x: number, y: number) => void },
): WinSky | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { still } = options
  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0 }
  let atlas: Atlas | null = null
  const state = { time: 0, last: 0, born: still ? -100 : -1, pointerOn: false, px: 0, py: 0, lit: null as number | null }
  const stars: { x: number; y: number }[] = []
  const nodes = new Map<string, { x: number; y: number; wins: number[] }>()
  const sprites: number[] = []

  function layout() {
    const { width: W, height: H } = size
    const margin = Math.max(28, W * 0.05)
    stars.length = 0
    wins.forEach((_, index) => {
      const x = wins.length === 1 ? W / 2 : margin + (index * (W - margin * 2)) / (wins.length - 1)
      stars.push({ x, y: H * 0.34 + Math.sin(index * 1.25 + 0.6) * H * 0.15 })
    })
    nodes.clear()
    wins.forEach((win, index) => {
      const node = nodes.get(win.event) ?? { x: 0, y: H * 0.84, wins: [] }
      node.wins.push(index)
      nodes.set(win.event, node)
    })
    nodes.forEach((node) => {
      node.x = node.wins.reduce((sum, index) => sum + stars[index]!.x, 0) / node.wins.length
    })
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    size.cellH = Math.max(11, Math.min(20, width / 80))
    size.cellW = size.cellH * 0.6
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, size.dpr, Math.max(3, size.cellH * 0.7))
    layout()
    draw()
  }

  const push = (hue: number, glyph: number, x: number, y: number, alpha: number, glow: number, white = 0) => {
    if (alpha > 0.02) sprites.push(hue, glyph, x, y, alpha, glow, white)
  }

  /** A dotted line from a to b, drawn as far as `reach` (0–1) along it. */
  const line = (hue: number, glyph: number, ax: number, ay: number, bx: number, by: number, alpha: number, reach: number) => {
    const length = Math.hypot(bx - ax, by - ay)
    const steps = Math.max(1, Math.floor(length / (size.cellW * 1.7)))
    for (let s = 1; s < steps; s++) {
      const at = s / steps
      if (at > reach) break
      push(hue, glyph, ax + (bx - ax) * at, ay + (by - ay) * at, alpha, alpha * 0.4)
    }
  }

  function draw() {
    if (!atlas || !(size.cellW > 0)) return
    const t = state.time
    const since = still ? 100 : state.born < 0 ? -1 : t - state.born
    sprites.length = 0
    if (since < 0) {
      clear()
      return
    }
    /** How far along a star is in lighting up, 0–1. */
    const lit = (index: number) => (still ? 1 : clamp01((since - index * STAGGER) / 0.5))
    const hover = state.lit

    // The line through the stars, in order, drawn as each star lights.
    for (let index = 1; index < stars.length; index++) {
      const a = stars[index - 1]!
      const b = stars[index]!
      line(ROSE, G.dot, a.x, a.y, b.x, b.y, 0.45, lit(index))
    }

    // Each hackathon, below, and its links up to the stars won there.
    nodes.forEach((node) => {
      const shown = Math.max(...node.wins.map(lit))
      if (shown <= 0) return
      const on = hover !== null && node.wins.includes(hover)
      node.wins.forEach((index) => {
        const star = stars[index]!
        line(IRIS, G.colon, node.x, node.y, star.x, star.y, on ? 0.7 : 0.28, lit(index))
      })
      const pulse = still ? 0 : 0.15 * Math.sin(t * 1.6 + node.x)
      push(IRIS, node.wins.length > 1 ? G.pct : G.o, node.x, node.y, (0.75 + pulse) * shown + (on ? 0.25 : 0), (0.5 + (on ? 0.5 : 0)) * shown, on ? 0.3 : 0)
    })

    // The stars, each with its team going round it.
    stars.forEach((star, index) => {
      const shown = lit(index)
      if (shown <= 0) return
      const win = wins[index]!
      const on = hover === index
      const twinkle = still ? 0 : 0.2 * Math.sin(t * (1.1 + (index % 5) * 0.3) + index * 2)
      const team = Math.max(1, win.team)
      const reach = size.cellH * (1.3 + Math.min(1.2, team * 0.18)) * (0.6 + 0.4 * shown)
      for (let k = 0; k < team; k++) {
        const turn = (k / team) * TAU + (still ? 0 : t * 0.5 * (index % 2 ? 1 : -1))
        push(SKY, G.o, star.x + Math.cos(turn) * reach * 1.35, star.y + Math.sin(turn) * reach * 0.8, (0.7 + (on ? 0.3 : 0)) * shown, (0.35 + (on ? 0.5 : 0)) * shown)
      }
      push(ROSE, win.first ? G.at : G.star, star.x, star.y, (0.85 + twinkle) * shown + (on ? 0.2 : 0), (win.first ? 1 : 0.7) * shown + (on ? 0.5 : 0), (on ? 0.6 : 0.15) * shown)
      // A first place sparkles: four small points round it, turning slowly.
      if (win.first) {
        for (let k = 0; k < 4; k++) {
          const turn = (k / 4) * TAU + (still ? 0 : t * 0.4)
          push(ROSE, G.plus, star.x + Math.cos(turn) * size.cellW * 1.6, star.y + Math.sin(turn) * size.cellH * 0.9, (0.45 + twinkle) * shown, 0.6 * shown)
        }
      }
    })

    clear()
    const dpr = size.dpr
    for (let i = 0; i < sprites.length; i += 7) {
      if (sprites[i + 5]! > 0.02) drawSprite(context!, atlas, dpr, sprites[i]!, true, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 5]!)
    }
    for (let i = 0; i < sprites.length; i += 7) drawSprite(context!, atlas, dpr, sprites[i]!, false, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 4]!)
    for (let i = 0; i < sprites.length; i += 7) {
      if (sprites[i + 6]! > 0.03) drawSprite(context!, atlas, dpr, FROST, false, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 6]!)
    }
  }

  function clear() {
    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalAlpha = 1
    context!.clearRect(0, 0, canvas.width, canvas.height)
  }

  /** The star under the pointer, if it's close enough to one. */
  function pick() {
    if (!state.pointerOn) return null
    let best: number | null = null
    let distance = size.cellH * 3.2
    stars.forEach((star, index) => {
      const d = Math.hypot(star.x - state.px, star.y - state.py)
      if (d < distance) {
        distance = d
        best = index
      }
    })
    return best
  }

  return {
    resize,
    frame(now) {
      if (!size.width) resize()
      const seconds = now / 1000
      const dt = state.last ? Math.min(1 / 20, Math.max(0, seconds - state.last)) : 0
      state.last = seconds
      if (!still) state.time += dt
      draw()
    },
    begin() {
      if (state.born < 0 && !still) state.born = state.time
    },
    pointer(x, y) {
      state.pointerOn = x !== null && y !== undefined
      if (x !== null && y !== undefined) {
        state.px = x
        state.py = y
      }
      const next = pick()
      if (next !== state.lit) {
        state.lit = next
        const star = next === null ? null : stars[next]
        options.onHover?.(next, star?.x ?? 0, star?.y ?? 0)
        if (still) draw()
      }
    },
  }
}
