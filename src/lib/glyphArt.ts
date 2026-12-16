// Static art in the field's own vocabulary: pictures set in the fine ramp's characters, which the
// art font and the canvas sheet draw as blocks of dither squares (lib/ditherGlyph), and a quiet
// dither texture for solid grounds.

import { FINE_RAMP } from './ditherGlyph'

export { FINE_RAMP }

/** A stable 0–1 value per integer pair, so the art never reshuffles between renders. */
export function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export type FigureShape = 'ring' | 'chevron' | 'bar'

/** Distance from (x, y) to the segment a–b. */
function segment(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const px = x - ax
  const py = y - ay
  const dx = bx - ax
  const dy = by - ay
  const t = clamp01((px * dx + py * dy) / (dx * dx + dy * dy))
  return Math.hypot(px - dx * t, py - dy * t)
}

/** Signed distance to the trail's three glyphs, drawn in a -1..1 square. */
function shapeDistance(shape: FigureShape, x: number, y: number): number {
  if (shape === 'ring') return Math.abs(Math.hypot(x, y) - 0.64) - 0.2
  if (shape === 'chevron') {
    return Math.min(segment(x, y, -0.42, -0.72, 0.42, 0), segment(x, y, 0.42, 0, -0.42, 0.72)) - 0.18
  }
  // The underscore: a thin rule down on the baseline, not a block, so it reads as `_`.
  const qx = Math.abs(x) - 0.82
  const qy = Math.abs(y - 0.68) - 0.065
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0)
}

/**
 * One of the trail's glyphs (○ > _) rendered large in the fine ramp, as rows of text: dense in
 * the stroke, a sparse glow around it, and the field's fluted-glass ribs running down through it.
 * Mono cells are about 0.6 as wide as they are tall, so the grid has more columns than rows.
 */
export function asciiFigure(shape: FigureShape, rows = 22, aspect = 0.6): string[] {
  const cols = Math.round(rows / aspect)
  const top = FINE_RAMP.length - 1
  const lines: string[] = []
  for (let j = 0; j < rows; j++) {
    let line = ''
    for (let i = 0; i < cols; i++) {
      const x = ((i + 0.5) / cols) * 2 - 1
      const y = ((j + 0.5) / rows) * 2 - 1
      const d = shapeDistance(shape, x, y)
      // Inside: denser toward the stroke's middle. Outside: a glow that thins out fast.
      const body = d < 0 ? 0.8 + clamp01(-d / 0.1) * 0.2 : Math.max(0, 0.55 - d * 2.2)
      const rib = 0.86 + 0.14 * Math.cos(i * 1.15)
      const grain = (hash(i, j) - 0.5) * 0.22
      const v = clamp01(body * rib + (body > 0.02 ? grain : 0))
      line += FINE_RAMP[Math.round(v * top)]
    }
    lines.push(line)
  }
  return lines
}

/** Split a long name across two lines, at the space nearest its middle. */
function wordLines(word: string): string[] {
  const middle = word.length / 2
  const spaces = [...word.matchAll(/ /g)].map((match) => match.index)
  if (word.length < 9 || spaces.length === 0) return [word]
  const split = spaces.reduce((best, at) => (Math.abs(at - middle) < Math.abs(best - middle) ? at : best))
  return [word.slice(0, split), word.slice(split + 1)]
}

const wordCache = new Map<string, string[]>()

/**
 * A word rasterized into the fine ramp, as rows of text: dense in the letters, with a few loose
 * glyphs around them and the field's fluted-glass ribs running down through it. The default grid
 * fills a 20:13 box, given mono cells 0.6 as wide as they are tall.
 */
export function asciiWord(word: string, cols = 156, rows = 61, aspect = 0.6): string[] {
  const key = `${word}|${cols}|${rows}`
  const cached = wordCache.get(key)
  if (cached) return cached
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas')
  const ctx = canvas?.getContext('2d', { willReadFrequently: true })
  if (!canvas || !ctx) return []
  canvas.width = cols
  canvas.height = rows
  const lines = wordLines(word)
  const font = (size: number) => `600 ${size}px Inter, system-ui, sans-serif`
  ctx.font = font(100)
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width), 1)
  // Canvas pixels are square and the cells aren't, so the letters are drawn squashed to come out true.
  const size = Math.min((100 * cols * 0.88) / widest, (rows * 0.62) / (lines.length * aspect * 1.1))
  ctx.scale(1, aspect)
  ctx.font = font(size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  // A stroke on top, since Inter's 600 goes thin once it's only a few cells wide.
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = size * 0.035
  lines.forEach((line, index) => {
    const y = rows / aspect / 2 + (index - (lines.length - 1) / 2) * size * 1.1
    ctx.fillText(line, cols / 2, y)
    ctx.strokeText(line, cols / 2, y)
  })
  const { data } = ctx.getImageData(0, 0, cols, rows)
  const top = FINE_RAMP.length - 1
  const out: string[] = []
  for (let j = 0; j < rows; j++) {
    let line = ''
    for (let i = 0; i < cols; i++) {
      const ink = data[(j * cols + i) * 4 + 3] / 255
      const rib = 0.86 + 0.14 * Math.cos(i * 1.15)
      const grain = (hash(i, j) - 0.5) * 0.2
      const v = ink > 0.25 ? clamp01((0.68 + 0.32 * ink) * rib + grain) : hash(j, i) < 0.05 ? 0.1 : 0
      line += FINE_RAMP[Math.round(v * top)]
    }
    out.push(line)
  }
  wordCache.set(key, out)
  return out
}

const drawingCache = new Map<string, string[]>()

/**
 * A line drawing rasterized into the fine ramp, the way asciiWord does its letters: dense in the
 * strokes, a few loose glyphs around them, the field's ribs running down through it. `draw` works
 * in a -1..1 square with a round white pen already set; `name` keeps the result between renders.
 */
export function asciiDrawing(name: string, draw: (ctx: CanvasRenderingContext2D) => void, rows = 16, aspect = 0.6): string[] {
  const key = `${name}|${rows}`
  const cached = drawingCache.get(key)
  if (cached) return cached
  const cols = Math.round(rows / aspect)
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas')
  const ctx = canvas?.getContext('2d', { willReadFrequently: true })
  if (!canvas || !ctx) return []
  canvas.width = cols
  canvas.height = rows
  // Cells aren't square, so the square is stretched over the grid to come out true on screen.
  ctx.translate(cols / 2, rows / 2)
  ctx.scale(cols / 2, rows / 2)
  ctx.lineWidth = 0.25
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff'
  ctx.fillStyle = '#fff'
  draw(ctx)
  const { data } = ctx.getImageData(0, 0, cols, rows)
  const top = FINE_RAMP.length - 1
  const out: string[] = []
  for (let j = 0; j < rows; j++) {
    let line = ''
    for (let i = 0; i < cols; i++) {
      const ink = data[(j * cols + i) * 4 + 3] / 255
      const rib = 0.86 + 0.14 * Math.cos(i * 1.15)
      const grain = (hash(i, j) - 0.5) * 0.2
      const v = ink > 0.25 ? clamp01((0.68 + 0.32 * ink) * rib + grain) : hash(j, i) < 0.05 ? 0.1 : 0
      line += FINE_RAMP[Math.round(v * top)]
    }
    out.push(line)
  }
  drawingCache.set(key, out)
  return out
}

const textureCache = new Map<string, string>()

/** The standard 8 × 8 ordered-dither matrix, as the field's own (dither-field/dither). */
const BAYER8 = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9,
  41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
] as const

/** The texture tile: square cells of `cell` px, a whole number of dither matrices each way. */
export const TEXTURE = { cols: 288, rows: 200, cell: 2 } as const

/**
 * A quiet tile of dither for a solid ground: small squares whose density follows slow waves, like
 * the field frozen and turned almost all the way down, never as far as a checkerboard. Tiles
 * seamlessly (576 × 400 px); `color` should be faint.
 */
export function glyphTexture(color: string): string {
  const cached = textureCache.get(color)
  if (cached) return cached
  if (typeof document === 'undefined') return ''
  const { cols, rows, cell } = TEXTURE
  const scale = 2
  const size = cell * scale
  const canvas = document.createElement('canvas')
  canvas.width = cols * size
  canvas.height = rows * size
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = color
  const tau = Math.PI * 2
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      // Whole periods across the tile, so its edges meet.
      const wave =
        0.5 +
        0.28 * Math.sin((i / cols) * tau * 2 + (j / rows) * tau) +
        0.22 * Math.sin((j / rows) * tau * 2 - (i / cols) * tau)
      // A little grain, in patches a few cells across, so the bands don't run ruler-straight.
      const v = clamp01(wave * 0.8 - 0.14 + (hash(i >> 2, j >> 2) - 0.5) * 0.2) * 0.42
      if (v > (BAYER8[(j & 7) * 8 + (i & 7)]! + 0.5) / 64) ctx.fillRect(i * size, j * size, size, size)
    }
  }
  const url = canvas.toDataURL('image/png')
  textureCache.set(color, url)
  return url
}

/**
 * A measure drawn in the fine ramp, as rows of text: a wedge that rises and thickens from left to
 * right, so the low end of a range reads sparse and the high end dense. A thin glow runs above
 * the wedge's slope, like the field's characters thinning out.
 */
export function rampWedge(cols = 96, rows = 8): string[] {
  const top = FINE_RAMP.length - 1
  const lines: string[] = []
  for (let j = 0; j < rows; j++) {
    // 0 at the bottom row, 1 at the top.
    const lift = (rows - 1 - j + 0.5) / rows
    let line = ''
    for (let i = 0; i < cols; i++) {
      const t = i / (cols - 1)
      const height = 0.14 + 0.86 * t
      const grain = (hash(i, j) - 0.5) * 0.3
      const v =
        lift < height
          ? clamp01(0.22 + 0.78 * t + grain)
          : lift - height < 0.16 && hash(j, i) < 0.5
            ? clamp01(0.12 + grain * 0.5)
            : 0
      line += FINE_RAMP[Math.round(v * top)]
    }
    lines.push(line)
  }
  return lines
}
