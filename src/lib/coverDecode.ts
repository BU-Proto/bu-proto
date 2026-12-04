// A win's cover decoding as it arrives: it starts as a patch of the field, glyphs drifting in sky,
// iris and rose over the harbor, and a bright scan line sweeps across it from the side the tile
// comes in from, leaving the picture behind it. Pure drawing on a canvas laid over the cover;
// WinTile plays it each time the tile comes on screen.

import { FROST, drawAtlas, drawSprite, glyphOf, noise, cssColor, type Atlas } from './glyphAtlas'

const SKY = 0
const IRIS = 1
const ROSE = 2
/** How long the sweep takes, and how wide its bright edge is (a share of the cover's diagonal). */
const SWEEP_MS = 1300
const BAND = 0.16
/** How wide the scan line itself is, either side of the front. */
const EDGE = 0.06
/** How far along the cover the sweep runs (left to right, and a little top to bottom). */
const ACROSS = 0.72

const sheets = new Map<string, Atlas | null>()

/** One sheet of glyphs per size, shared by every cover. */
function sheetFor(cellH: number, dpr: number, family: string): Atlas | null {
  const key = `${cellH.toFixed(1)}|${dpr}|${family}`
  if (!sheets.has(key)) {
    const cellW = cellH * 0.6
    sheets.set(key, drawAtlas(`${cellH}px ${family}`, cellW, cellH, dpr, Math.max(3, cellH * 0.6)))
  }
  return sheets.get(key) ?? null
}

export interface CoverDecode {
  /** Covers the picture again, ready to play. */
  cover(): void
  /** Plays the sweep after `delay` ms. */
  play(delay: number): void
  stop(): void
}

export function createCoverDecode(canvas: HTMLCanvasElement, from: 'left' | 'right'): CoverDecode | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const run = { id: 0, start: 0 }
  // Each cover gets its own patch of the field.
  const seed = Math.random() * 97
  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0, cols: 0, rows: 0 }
  let atlas: Atlas | null = null
  let rgb = '0, 0, 0'
  const harbor = (alpha: number) => `rgba(${rgb}, ${alpha.toFixed(3)})`

  function fit() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return false
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    if (width !== size.width || height !== size.height || dpr !== size.dpr) {
      size.width = width
      size.height = height
      size.dpr = dpr
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      size.cellH = Math.max(9, Math.min(18, width / 28))
      size.cellW = size.cellH * 0.6
      size.cols = Math.ceil(width / size.cellW)
      size.rows = Math.ceil(height / size.cellH)
      atlas = sheetFor(size.cellH, dpr, getComputedStyle(canvas).fontFamily || 'monospace')
      rgb = cssColor('--harbor-rgb', 1).replace(/^rgba\(|, 1\)$/g, '')
    }
    return true
  }

  /** Where a point is along the sweep, 0 where it starts to 1 where it ends. */
  const along = (x: number, y: number) => {
    const u = x / size.width
    return ACROSS * (from === 'left' ? u : 1 - u) + (1 - ACROSS) * (y / size.height)
  }

  /** Draws the cover with the sweep's front at `front` (below 0: all covered; past 1 + BAND: clear). */
  function draw(front: number, time: number) {
    if (!fit() || !atlas) return
    const { width, height, cellW, cellH, cols, rows, dpr } = size
    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.clearRect(0, 0, canvas.width, canvas.height)
    context!.setTransform(dpr, 0, 0, dpr, 0, 0)

    // The harbor over what hasn't been reached yet, thinning out through the bright edge. One
    // gradient laid along the sweep's own direction does it: its offset is exactly `along`.
    const lo = front - BAND
    if (lo < 1) {
      const gx = (from === 'left' ? ACROSS : -ACROSS) / width
      const gy = (1 - ACROSS) / height
      const reach = gx * gx + gy * gy
      const x0 = from === 'left' ? 0 : width
      const gradient = context!.createLinearGradient(x0, 0, x0 + gx / reach, gy / reach)
      const cover = (d: number) => harbor(Math.max(0, Math.min(1, (d - lo) / BAND)))
      for (const at of [0, lo, front, 1]) {
        const offset = Math.max(0, Math.min(1, at))
        gradient.addColorStop(offset, cover(offset))
      }
      context!.globalAlpha = 1
      context!.fillStyle = gradient
      context!.fillRect(0, 0, width, height)
    }

    // The field's glyphs, drifting, and bright where the sweep is passing. Sprites take CSS pixels
    // and place themselves in device pixels, so the canvas goes back to its own scale for them.
    context!.setTransform(1, 0, 0, 1, 0, 0)
    const t = time / 1000
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = (col + 0.5) * cellW
        const y = (row + 0.5) * cellH
        const d = along(x, y)
        if (d < front - BAND) continue
        const covered = Math.min(1, (d - (front - BAND)) / BAND)
        const edge = Math.max(0, 1 - Math.abs(d - front) / EDGE)
        const v = noise(col * 0.22 + seed + t * 0.9, row * 0.3 + seed * 0.7 - t * 0.6)
        if (edge > 0.05) {
          // The scan: the heaviest glyphs, near white, glowing.
          const glyph = glyphOf(0.65 + 0.35 * edge * v + 0.1)
          drawSprite(context!, atlas, dpr, v > 0.5 ? ROSE : SKY, true, glyph, x, y, edge)
          drawSprite(context!, atlas, dpr, FROST, false, glyph, x, y, 0.35 + 0.65 * edge)
          continue
        }
        if (v < 0.28 || covered < 0.03) continue
        const glyph = glyphOf((v - 0.22) * 1.15)
        drawSprite(context!, atlas, dpr, v > 0.66 ? ROSE : v > 0.48 ? IRIS : SKY, false, glyph, x, y, (0.32 + 0.6 * (v - 0.28)) * covered)
      }
    }
  }

  function stop() {
    cancelAnimationFrame(run.id)
    run.id = 0
  }

  return {
    cover() {
      stop()
      draw(-BAND, performance.now())
    },
    play(delay) {
      stop()
      run.start = performance.now() + delay
      const tick = (now: number) => {
        const p = Math.max(0, (now - run.start) / SWEEP_MS)
        const eased = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)
        const front = -BAND + eased * (1 + BAND * 2)
        if (p >= 1) {
          context!.setTransform(1, 0, 0, 1, 0, 0)
          context!.clearRect(0, 0, canvas.width, canvas.height)
          run.id = 0
          return
        }
        draw(front, now)
        run.id = requestAnimationFrame(tick)
      }
      run.id = requestAnimationFrame(tick)
    },
    stop,
  }
}
