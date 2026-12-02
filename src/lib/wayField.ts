// A way in's own patch of the field, live, behind its card's name: Start's sparks drifting up and
// catching, Build's lines writing themselves out, Launch's streams rising. The way the landing's
// line is on runs bright and quick; the others idle dim. The pointer lights the glyphs near it.
// Pure drawing: WaysIn.tsx runs it.

import { hash } from './glyphArt'
import { FROST, GLYPH_HUES, drawAtlas, drawSprite, glyphOf, noise, type Atlas } from './glyphAtlas'

export type WayMode = 'spark' | 'make' | 'rise'

export interface WayField {
  resize(): void
  frame(now: number): void
  /** Whether it's the way the landing's line is on. */
  active(on: boolean): void
  /** The pointer at (x, y) in CSS pixels from the canvas's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
}

interface Spark {
  x: number
  y: number
  vy: number
  life: number
  span: number
}

const MAX_SPARKS = 70

export function createWayField(
  canvas: HTMLCanvasElement,
  options: { mode: WayMode; hue: (typeof GLYPH_HUES)[number]; still: boolean },
): WayField | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { mode, still } = options
  const hue = GLYPH_HUES.indexOf(options.hue)
  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0, cols: 0, rows: 0 }
  let atlas: Atlas | null = null
  const state = { time: still ? 6 : 0, last: 0, on: false, level: 0.35, pointerOn: false, px: 0, py: 0 }
  const sparks: Spark[] = []
  const sprites: number[] = []
  const random = (() => {
    let seed = 3 + mode.length
    return () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
  })()

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    size.cellH = Math.max(10, Math.min(17, height / 11))
    size.cellW = size.cellH * 0.6
    size.cols = Math.ceil(width / size.cellW)
    size.rows = Math.ceil(height / size.cellH)
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, size.dpr, Math.max(3, size.cellH * 0.6))
    draw()
  }

  const push = (glyph: number, x: number, y: number, alpha: number, glow: number, white = 0) => {
    if (alpha > 0.02 && glyph > 0) sprites.push(glyph, x, y, alpha, glow, white)
  }

  function draw() {
    if (!atlas) return
    const { cols, rows, cellW, cellH } = size
    const t = state.time
    const level = state.level
    sprites.length = 0

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = (col + 0.5) * cellW
        const y = (row + 0.5) * cellH
        let v = 0
        if (mode === 'spark') {
          // A sparse twinkle, a dot here and there coming and going.
          const twinkle = Math.sin(t * (0.6 + 1.4 * hash(col, row)) + hash(row, col) * 40)
          v = hash(col * 3, row * 7) > 0.86 ? 0.12 + 0.18 * Math.max(0, twinkle) : 0
        } else if (mode === 'make') {
          // Lines writing themselves out, each at its own pace, then starting again.
          const pace = 0.18 + 0.22 * hash(row, 11)
          const written = ((t * pace + hash(row, 5)) % 1.25) * cols
          const indent = Math.floor(hash(row, 3) * 6)
          if (col < indent || col > written || col > cols - 2 - Math.floor(hash(row, 9) * 12)) continue
          const word = Math.floor((col - indent) / (3 + Math.floor(hash(row, col >> 3) * 4)))
          if (hash(row, word) < 0.2) continue
          const head = Math.max(0, 1 - (written - col) / 3)
          v = 0.32 + 0.3 * hash(col, row + word) + 0.45 * head
        } else {
          // Streams rising, each column its own speed, bright at the head and fading behind.
          const speed = 2.5 + 4 * hash(col, 17)
          const span = rows + 8
          const head = rows - ((t * speed + hash(col, 19) * span) % span)
          const behind = row - head
          if (behind < 0 || behind > 7 || hash(col, 23) < 0.35) continue
          v = 0.95 - behind * 0.11 + 0.08 * noise(col * 0.4, row * 0.4 - t)
        }
        if (v <= 0) continue
        const near = state.pointerOn ? Math.exp(-((x - state.px) ** 2 + (y - state.py) ** 2) / (2 * (cellH * 4) ** 2)) : 0
        const value = Math.min(1, v * (0.55 + 0.45 * level) + near * 0.25)
        push(glyphOf(value), x, y, (0.25 + 0.75 * value) * (0.4 + 0.6 * level) + near * 0.3, value * level * 0.8 + near * 0.5, near * 0.3)
      }
    }

    // Start's sparks: drift up, catch bright for a moment, and go out.
    for (const s of sparks) {
      const fade = s.life / s.span
      const bright = Math.sin(Math.PI * fade)
      push(bright > 0.8 ? 12 : bright > 0.45 ? 9 : 3, s.x, s.y, 0.3 + 0.7 * bright, bright, bright * 0.4)
    }

    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalAlpha = 1
    context!.clearRect(0, 0, canvas.width, canvas.height)
    const dpr = size.dpr
    for (let i = 0; i < sprites.length; i += 6) {
      if (sprites[i + 4]! > 0.03) drawSprite(context!, atlas, dpr, hue, true, sprites[i]!, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 4]!)
    }
    for (let i = 0; i < sprites.length; i += 6) drawSprite(context!, atlas, dpr, hue, false, sprites[i]!, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!)
    for (let i = 0; i < sprites.length; i += 6) {
      if (sprites[i + 5]! > 0.03) drawSprite(context!, atlas, dpr, FROST, false, sprites[i]!, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 5]!)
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
      state.level += ((state.on ? 1 : 0.35) - state.level) * (1 - Math.exp(-dt * 4))
      // The way that's on runs quicker as well as brighter.
      state.time += dt * (0.5 + 0.8 * state.level)
      if (mode === 'spark') {
        if (sparks.length < MAX_SPARKS && random() < dt * (3 + 14 * state.level)) {
          const span = 1.2 + random() * 1.6
          sparks.push({ x: random() * size.width, y: size.height * (0.4 + 0.6 * random()), vy: -(10 + random() * 26), life: span, span })
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i]!
          s.life -= dt
          s.y += s.vy * dt
          if (s.life <= 0) sparks.splice(i, 1)
        }
      }
      draw()
    },
    active(on) {
      state.on = on
      if (still) {
        state.level = on ? 1 : 0.35
        draw()
      }
    },
    pointer(x, y) {
      if (x === null || y === undefined) {
        state.pointerOn = false
        return
      }
      state.pointerOn = true
      state.px = x
      state.py = y
    },
  }
}
