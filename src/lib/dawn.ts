// The way out of the dark band at the foot of the landing, into the field: dawn, tied to the
// scroll. The band's dark hangs over the field and, as the page comes down, a wavering front of
// light rises up through it. Above the front the dark breaks up into its own glyphs; at the front
// they burn in the field's colours, throwing embers up into the dark; below it the field shows
// through. Scrolling back up lets the dark fall again. Pure drawing: DawnEdge.tsx runs it.

import { FROST, GLYPH_HUES, HARBOR, MINT, drawAtlas, drawSprite, glyphOf, noise, type Atlas } from './glyphAtlas'
import { hash } from './glyphArt'

export interface Dawn {
  resize(): void
  /** Draws the frame at `now` (ms), with the light `rise` of the way up (0 dark, 1 clear). */
  frame(now: number, rise: number): void
}

const SKY = GLYPH_HUES.indexOf('sky')
const IRIS = GLYPH_HUES.indexOf('iris')
const ROSE = GLYPH_HUES.indexOf('rose')
/** Rows over the front where the dark breaks up, and under it where the light burns. */
const FRAY = 4
const BURN = 5
const MAX_EMBERS = 140

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (v: number) => {
  const x = clamp01(v)
  return x * x * (3 - 2 * x)
}

interface Ember {
  x: number
  y: number
  vy: number
  life: number
  span: number
  hue: number
}

export function createDawn(canvas: HTMLCanvasElement, options: { still: boolean }): Dawn | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { still } = options
  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0, cols: 0, rows: 0 }
  let atlas: Atlas | null = null
  let ground = '#000'
  const state = { time: 0, last: 0 }
  const embers: Ember[] = []
  const sprites: number[] = []
  const random = (() => {
    let seed = 17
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
    size.dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4e6 / (width * height)))
    size.dpr = Math.max(1, size.dpr)
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    size.cellH = Math.max(10, Math.min(16, width / 110))
    size.cellW = size.cellH * 0.6
    size.cols = Math.ceil(width / size.cellW)
    size.rows = Math.ceil(height / size.cellH)
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, size.dpr, Math.max(3, size.cellH * 0.7))
    ground = getComputedStyle(document.documentElement).getPropertyValue('--harbor').trim() || '#000'
  }

  /** The field's colours across the page: sky on the left, iris, rose on the right. */
  const hueAt = (col: number) => {
    const u = col / Math.max(1, size.cols) + (hash(col, 3) - 0.5) * 0.12
    return u < 0.36 ? SKY : u < 0.66 ? IRIS : ROSE
  }

  const push = (hue: number, glyph: number, x: number, y: number, alpha: number, glow: number, white = 0) => {
    if (alpha > 0.02 && glyph > 0) sprites.push(hue, glyph, x, y, alpha, glow, white)
  }

  function draw(rise: number, dt: number) {
    if (!atlas || !(size.cellW > 0)) return
    const { cols, rows, cellW, cellH } = size
    const t = state.time
    // Where the front is, in rows from the top, column by column: low in the strip with no light
    // yet (the dark already fraying at its foot), and a few rows under its top once the light is
    // all the way up, so the band above always ends in its glyphs breaking up, never a straight
    // edge.
    const base = rows * 0.86 + (FRAY + 4 - rows * 0.86) * smooth(rise)
    const front = (col: number) =>
      base + 4.5 * (noise(col * 0.03, t * 0.12) - 0.5) * 2 + 1.6 * Math.sin(col * 0.07 + t * 0.5) + 1.2 * (hash(col, 7) - 0.5)

    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalAlpha = 1
    context!.clearRect(0, 0, canvas.width, canvas.height)
    sprites.length = 0

    // The dark itself, solid down to where it starts to fray, a column at a time.
    context!.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
    context!.fillStyle = ground
    for (let col = 0; col < cols; col++) {
      const solid = Math.floor(front(col) - FRAY)
      if (solid <= 0) continue
      context!.fillRect(col * cellW - 0.5, 0, cellW + 1, Math.min(rows, solid) * cellH)
    }
    context!.setTransform(1, 0, 0, 1, 0, 0)

    for (let col = 0; col < cols; col++) {
      const edge = front(col)
      const x = (col + 0.5) * cellW
      const hue = hueAt(col)
      // The band's frozen texture carried on into the dark, faint and fading out going down, so
      // the band and the dark under it read as one ground.
      const texture = Math.min(Math.floor(edge - FRAY), Math.ceil(rows * 0.55))
      for (let row = 0; row < texture; row++) {
        if (hash(col * 3 + 1, row * 7 + 2) < 0.62) continue
        const fade = 1 - row / (rows * 0.55)
        push(hue, glyphOf(0.25 + 0.45 * hash(col, row)), x, (row + 0.5) * cellH, 0.16 * fade, 0)
      }
      const from = Math.max(0, Math.floor(edge - FRAY))
      const to = Math.min(rows, Math.ceil(edge + BURN))
      for (let row = from; row < to; row++) {
        const y = (row + 0.5) * cellH
        const d = row - edge
        const grain = noise(col * 0.4 + t * 0.6, row * 0.5 - t * 0.9)
        if (d < 0) {
          // The dark breaking up: heavy glyphs just over the front, thinning to nothing further up.
          const dark = clamp01(-d / FRAY)
          push(HARBOR, glyphOf(0.35 + 0.6 * dark + 0.1 * grain), x, y, 1, 0)
        } else {
          // The light, burning at the front and cooling below it into the field.
          const heat = 1 - d / BURN
          if (grain < 0.25 + (1 - heat) * 0.5) continue
          const lit = hash(col, row + Math.floor(t * 8)) > 0.97 ? MINT : hue
          push(lit, glyphOf(0.45 + 0.55 * heat * grain), x, y, 0.35 + 0.65 * heat, heat, heat > 0.7 ? 0.35 * heat : 0)
        }
      }
      // Embers off the front, up into the dark, while the light is on its way.
      if (!still && dt > 0 && rise > 0.02 && rise < 0.98 && embers.length < MAX_EMBERS && random() < dt * 0.9) {
        const span = 0.9 + random() * 1.4
        embers.push({ x, y: edge * cellH, vy: -(30 + random() * 60), life: span, span, hue })
      }
    }

    for (let i = embers.length - 1; i >= 0; i--) {
      const ember = embers[i]!
      ember.life -= dt
      ember.y += ember.vy * dt
      if (ember.life <= 0 || ember.y < -cellH) {
        embers.splice(i, 1)
        continue
      }
      const fade = ember.life / ember.span
      push(ember.hue, fade > 0.7 ? 12 : fade > 0.4 ? 9 : 1, ember.x, ember.y, 0.3 + 0.7 * fade, fade, fade * 0.3)
    }

    const dpr = size.dpr
    const sheet = atlas
    for (let i = 0; i < sprites.length; i += 7) {
      if (sprites[i + 5]! > 0.02) drawSprite(context!, sheet, dpr, sprites[i]!, true, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 5]!)
    }
    for (let i = 0; i < sprites.length; i += 7) drawSprite(context!, sheet, dpr, sprites[i]!, false, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 4]!)
    for (let i = 0; i < sprites.length; i += 7) {
      if (sprites[i + 6]! > 0.03) drawSprite(context!, sheet, dpr, FROST, false, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 6]!)
    }
  }

  return {
    resize,
    frame(now, rise) {
      if (!size.width) resize()
      const seconds = now / 1000
      const dt = still ? 0 : state.last ? Math.min(1 / 20, Math.max(0, seconds - state.last)) : 0
      state.last = seconds
      state.time += dt
      draw(rise, dt)
    },
  }
}
