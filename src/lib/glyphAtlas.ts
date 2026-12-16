// The canvas pieces the landing's live glyph art shares (the rhythm's score, the journey's scene):
// smooth noise to make the grain flow, the page's palette read off its variables, and a sheet of
// every glyph in every colour, drawn once, so a frame is only copies of it.

import { litCells, SUB } from './ditherGlyph'
import { FINE_RAMP, hash } from './glyphArt'

export const RAMP_TOP = FINE_RAMP.length - 1

/**
 * The colours a sheet carries, in this order: each is its CSS variable's name less `-rgb`. Sun is
 * the site's accent (what's open, what's yours); harbor is the page's dark ground.
 */
export const GLYPH_HUES = ['sky', 'iris', 'rose', 'frost', 'sun', 'harbor'] as const
export type GlyphHue = (typeof GLYPH_HUES)[number]
export const FROST = GLYPH_HUES.indexOf('frost')
export const SUN = GLYPH_HUES.indexOf('sun')
/** The page's own dark ground, for glyphs that break a dark band up over what's behind it. */
export const HARBOR = GLYPH_HUES.indexOf('harbor')

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** The ramp glyph for a value 0–1 (0 is a space, drawn as nothing). */
export const glyphOf = (v: number) => Math.round(clamp01(v) * RAMP_TOP)

/** Smooth 0–1 noise over the plane, from the art's own hash, so the grain can flow. */
export function noise(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const u = (x - xi) * (x - xi) * (3 - 2 * (x - xi))
  const v = (y - yi) * (y - yi) * (3 - 2 * (y - yi))
  const a = hash(xi, yi)
  const b = hash(xi + 1, yi)
  const c = hash(xi, yi + 1)
  const d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** A palette colour from the page's own variables, as an rgba() the canvas can take. */
export function cssColor(name: string, alpha: number): string {
  const rgb = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map(Number)
  const [r = 255, g = 255, b = 255] = rgb.length === 3 && rgb.every((n) => Number.isFinite(n)) ? rgb : []
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export interface Atlas {
  image: HTMLCanvasElement
  /** One sprite's size in device pixels. */
  width: number
  height: number
}

/**
 * Every glyph of the ramp in every colour, drawn once: a crisp core, and apart from it the glow
 * the bigger nights carry (the score's old text-shadow), so a frame is only copies of these.
 */
export function drawAtlas(font: string, cellW: number, cellH: number, dpr: number, blur: number): Atlas | null {
  const pad = Math.ceil(blur * 1.6)
  const width = Math.ceil((cellW + pad * 2) * dpr)
  const height = Math.ceil((cellH + pad * 2) * dpr)
  const image = document.createElement('canvas')
  image.width = width * RAMP_TOP
  image.height = height * GLYPH_HUES.length * 2
  const context = image.getContext('2d')
  if (!context) return null
  // Each glyph is its block of dither squares (lib/ditherGlyph), as the art font draws it, with
  // every square's edges on whole device pixels. `font` gives the cell; no text is set.
  void font
  const edge = (k: number, of: number, size: number) => Math.round((k / of) * size * dpr) / dpr
  const stamp = (g: number, left: number, top: number) => {
    for (const [col, row] of litCells(g, RAMP_TOP)) {
      const x0 = edge(col, SUB.cols, cellW)
      const y0 = edge(row, SUB.rows, cellH)
      context.fillRect(left + x0, top + y0, edge(col + 1, SUB.cols, cellW) - x0, edge(row + 1, SUB.rows, cellH) - y0)
    }
  }
  const away = 100000
  GLYPH_HUES.forEach((hue, h) => {
    const core = cssColor(`--${hue}-rgb`, 1)
    // Frost and sun glow in their own colour; the field's three in their deeper shade.
    const deep =
      hue === 'frost' || hue === 'harbor'
        ? cssColor(`--${hue}-rgb`, 0.5)
        : hue === 'sun'
          ? cssColor('--sun-rgb', 0.6)
          : cssColor(`--${hue}-deep-rgb`, 0.85)
    for (let g = 1; g <= RAMP_TOP; g++) {
      const x = (g - 1) * width
      // The core.
      context.setTransform(dpr, 0, 0, dpr, x, h * 2 * height)
      context.shadowColor = 'transparent'
      context.fillStyle = core
      stamp(g, pad, pad)
      // The glow alone: the glyph drawn far off the sheet, its shadow thrown back onto it.
      context.setTransform(dpr, 0, 0, dpr, x, (h * 2 + 1) * height)
      context.shadowColor = deep
      context.shadowBlur = blur * dpr
      context.shadowOffsetX = away * dpr
      stamp(g, pad - away, pad)
      context.shadowOffsetX = 0
      context.shadowBlur = 0
    }
  })
  return { image, width, height }
}

/** Copies one glyph off the sheet, centred on (x, y) in CSS pixels. */
export function drawSprite(
  context: CanvasRenderingContext2D,
  atlas: Atlas,
  dpr: number,
  hue: number,
  glow: boolean,
  glyph: number,
  x: number,
  y: number,
  alpha: number,
) {
  if (glyph <= 0 || alpha <= 0.01) return
  context.globalAlpha = alpha > 1 ? 1 : alpha
  const { width, height } = atlas
  context.drawImage(
    atlas.image,
    (glyph - 1) * width,
    (hue * 2 + (glow ? 1 : 0)) * height,
    width,
    height,
    Math.round(x * dpr - width / 2),
    Math.round(y * dpr - height / 2),
    width,
    height,
  )
}
