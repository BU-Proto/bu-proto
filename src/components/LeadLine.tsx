// The landing's opening lead: one centred statement with small prints set between its words like
// words themselves (lib/leadTiles draws them). Each tile is a canvas of its own, worked out once for
// its size; as the lead comes on screen the ones that move take a step every so often for a few
// seconds, and none of them draw off screen, while the tab is hidden, or (past their first print)
// under reduced motion.
// The tiles are hidden from screen readers, so the statement reads as the sentences it is.

import { useEffect, useRef } from 'react'
import { BRAND } from '../content/site'
import type { HOME_LEAD } from '../content/home'
import { TILT } from '../dither-field/dither'
import { isStill, joinsOn, LEAD_TILE, phaseAt, printTile, splitLastWord, tileGrain, type LeadTileName, type MarkSampler, type PrintedTile } from '../lib/leadTiles'
import { reducedMotion } from '../lib/useInView'
import styles from './LeadLine.module.css'

type Parts = typeof HOME_LEAD

/** How the lead watches the screen: when it counts as in view (as the page's reveals do). */
const WATCH = {
  rootMargin: '0px 0px -8% 0px',
  /** The device px per CSS px the tiles draw at, at most: past this nobody sees more cells. */
  maxDpr: 3,
  /** The seal's drawing is read at this many px a side, plenty for a tile of a few dozen cells. */
  markPx: 96,
} as const

const COS = Math.cos(TILT)
const SIN = Math.sin(TILT)

export function LeadLine({ parts, className }: { parts: Parts; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useTilePrints(ref)

  return (
    <p ref={ref} className={`${styles.lead} ${className ?? ''}`} data-reveal="rise">
      {parts.map((part, index) => {
        if (typeof part !== 'string') return null
        const space = index > 0 && !joinsOn(part) ? ' ' : ''
        const next = parts[index + 1]
        if (next === undefined || typeof next === 'string') return space + part
        // The word a tile follows stays on its line, so a tile never starts a line on its own.
        const [before, word] = splitLastWord(part)
        return (
          <span key={index}>
            {space + before}
            <span className={styles.keep}>
              {word}
              {' '}
              <span className={styles.tile} data-tile={next.tile} aria-hidden="true">
                <canvas />
              </span>
            </span>
          </span>
        )
      })}
    </p>
  )
}

interface Tile {
  name: LeadTileName
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  /** The tile's side in CSS px, the device px per CSS px it draws at, and its cell's side. */
  size: number
  dpr: number
  grain: number
  /** When its print starts, ms after the lead first comes into view. */
  startsAt: number
  /** Its cells as last worked out, kept to be filled again in place. */
  printed: PrintedTile | undefined
}

/** Draws the lead's tiles, prints them in the first time the lead comes into view, and keeps them gently alive while it's there. */
function useTilePrints(ref: React.RefObject<HTMLParagraphElement | null>) {
  useEffect(() => {
    const lead = ref.current
    if (!lead) return
    const reduced = reducedMotion()
    const scratch = document.createElement('canvas')
    const scratchContext = scratch.getContext('2d')
    if (!scratchContext) return

    let startsAt = 0
    const tiles: Tile[] = []
    for (const span of lead.querySelectorAll<HTMLElement>('[data-tile]')) {
      const canvas = span.querySelector('canvas')
      const context = canvas?.getContext('2d')
      if (!canvas || !context) continue
      startsAt += LEAD_TILE.printGaps[tiles.length] ?? LEAD_TILE.printGaps.at(-1)!
      tiles.push({ name: span.dataset.tile as LeadTileName, canvas, context, size: 0, dpr: 1, grain: 1, startsAt: LEAD_TILE.printDelay + startsAt, printed: undefined })
    }
    if (tiles.length === 0) return

    // What the loop goes by, in one place the callbacks below all read and write: the seal's drawing
    // once loaded, whether the lead is in view, when its print began (performance.now(), or null
    // until it first comes into view), until when the tiles that move keep moving (set each time it
    // comes into view), and the loop's pending frame and step, so either can be cancelled.
    const live = {
      mark: null as MarkSampler | null,
      inView: false,
      printedFrom: (reduced ? -Infinity : null) as number | null,
      aliveUntil: 0,
      frame: 0,
      timer: 0,
    }

    const coverOf = (tile: Tile, now: number) => {
      if (live.printedFrom === null) return 0
      const t = (now - live.printedFrom - tile.startsAt) / LEAD_TILE.printMs
      if (t >= 1) return 1
      if (t <= 0) return 0
      // Ease out: most of the cells come in early and the last few settle in.
      return 1 - (1 - t) ** 3
    }
    const printingDone = (now: number) => live.printedFrom !== null && tiles.every((tile) => coverOf(tile, now) >= 1)

    const draw = (tile: Tile, now: number) => {
      const { context, canvas, size, grain, dpr } = tile
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      const cover = coverOf(tile, now)
      if (cover <= 0 || size <= 0) return
      const phase = reduced ? 0 : phaseAt(tile.name, now / 1000)
      const printed = printTile(tile.name, size, grain, phase, cover, live.mark, tile.printed)
      tile.printed = printed
      const { across, down, col0, row0, words } = printed
      if (scratch.width !== across || scratch.height !== down) {
        scratch.width = across
        scratch.height = down
      }
      scratchContext.putImageData(new ImageData(new Uint8ClampedArray(words.buffer, words.byteOffset, across * down * 4), across, down), 0, 0)
      // The picture is one pixel a cell; laid on turned onto the lattice and enlarged with hard edges.
      const scale = grain * dpr
      context.imageSmoothingEnabled = false
      context.setTransform(scale * COS, scale * SIN, -scale * SIN, scale * COS, 0, 0)
      context.drawImage(scratch, 0, 0, across, down, col0, row0, across, down)
    }

    const measure = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, WATCH.maxDpr)
      for (const tile of tiles) {
        const size = tile.canvas.getBoundingClientRect().width
        const pixels = Math.round(size * dpr)
        if (size === tile.size && dpr === tile.dpr) continue
        tile.size = size
        tile.dpr = dpr
        tile.grain = tileGrain(size, dpr)
        tile.printed = undefined
        tile.canvas.width = pixels
        tile.canvas.height = pixels
      }
      const now = performance.now()
      for (const tile of tiles) draw(tile, now)
    }

    const stop = () => {
      cancelAnimationFrame(live.frame)
      window.clearTimeout(live.timer)
      live.frame = 0
      live.timer = 0
    }
    // While the print comes in, every frame; after that, a step now and then for the tiles that move,
    // for a few seconds, and then they rest.
    const run = () => {
      stop()
      if (reduced || !live.inView || document.hidden || live.printedFrom === null) return
      const now = performance.now()
      if (!printingDone(now)) {
        for (const tile of tiles) draw(tile, now)
        live.frame = requestAnimationFrame(run)
        return
      }
      if (now > live.aliveUntil) return
      for (const tile of tiles) if (!isStill(tile.name)) draw(tile, now)
      live.timer = window.setTimeout(() => (live.frame = requestAnimationFrame(run)), LEAD_TILE.stepMs)
    }

    const watcher = new IntersectionObserver(
      ([entry]) => {
        live.inView = entry?.isIntersecting ?? false
        if (live.inView && live.printedFrom === null) {
          live.printedFrom = performance.now()
          lead.setAttribute('data-printing', '')
        }
        if (live.inView && live.printedFrom !== null) {
          const printEnd = live.printedFrom + Math.max(...tiles.map((tile) => tile.startsAt)) + LEAD_TILE.printMs
          live.aliveUntil = Math.max(printEnd, performance.now()) + LEAD_TILE.aliveMs
        }
        run()
      },
      { rootMargin: WATCH.rootMargin },
    )
    const sizes = new ResizeObserver(measure)
    const onVisibility = () => run()

    // The seal's own drawing, read once, so the mark tile prints the real mark.
    const seal = new Image()
    seal.onload = () => {
      const sheet = document.createElement('canvas')
      sheet.width = sheet.height = WATCH.markPx
      const sheetContext = sheet.getContext('2d', { willReadFrequently: true })
      if (!sheetContext) return
      sheetContext.drawImage(seal, 0, 0, WATCH.markPx, WATCH.markPx)
      const alpha = sheetContext.getImageData(0, 0, WATCH.markPx, WATCH.markPx).data
      live.mark = (x, y) => {
        const px = Math.floor(x * WATCH.markPx)
        const py = Math.floor(y * WATCH.markPx)
        return px < 0 || py < 0 || px >= WATCH.markPx || py >= WATCH.markPx ? 0 : alpha[(px + py * WATCH.markPx) * 4 + 3]! / 255
      }
      const now = performance.now()
      for (const tile of tiles) if (tile.name === 'mark') draw(tile, now)
    }
    seal.src = BRAND.seal

    if (reduced) lead.setAttribute('data-printing', '')
    measure()
    sizes.observe(lead)
    watcher.observe(lead)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      watcher.disconnect()
      sizes.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      seal.onload = null
      lead.removeAttribute('data-printing')
    }
  }, [ref])
}
