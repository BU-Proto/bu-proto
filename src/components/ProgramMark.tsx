import { useEffect, useRef } from 'react'
import type { Hue } from '../content/types'
import { bayerRank } from '../dither-field/dither'
import { CELLS, PICTURES } from '../lib/programPictures'
import { reducedMotion, useInView } from '../lib/useInView'
import styles from './ProgramMark.module.css'

/** How often the print is read again, a second. Low on purpose: cells tick on and off, they don't glide. */
const STEPS_A_SECOND = 8
/** How long a mark takes to print in, the first time it's seen. */
const ARRIVE_MS = 800
/** The moment shown as the one still picture under reduced motion, in seconds. */
const STILL = 0

/** The three hues as values, should the page's own not be readable. Kept in step with index.css. */
const HUE_HEX: Record<Hue, string> = { sky: '#2cdaf5', iris: '#8fa5ff', rose: '#ff6b5e' }

/** Each cell's threshold, row by row: its rank in the 8 × 8 matrix, as the field reads it. */
const THRESHOLDS = Float32Array.from({ length: CELLS * CELLS }, (_, cell) => (bayerRank(cell % CELLS & 7, Math.floor(cell / CELLS) & 7) + 0.5) / 64)

/**
 * A small picture of one thing Proto runs, printed the way the site's field is: the picture is
 * light, 0 to 1 a cell (lib/programPictures), every cell reads that light against its own rank in
 * the 8 × 8 Bayer matrix, and a cell that's on is one flat square of the program's hue. Tone is
 * only ever the share of cells that are on. No frame and no ground: the cells lie on the page.
 *
 * The first time it's seen it prints in, cell by cell in the matrix's order. After that it
 * breathes: the light drifts a little (a lamp brightens, a flame leans, a shine crosses a cup), so
 * a few cells come on and go off at a time. Nothing is tied to the scroll. It rests while it's
 * off screen, and under reduced motion it is one finished still.
 *
 * The canvas is sized from its box in whole device pixels a cell, so every cell is the same crisp
 * square. `program` is the program's name as it is in PROGRAMS; a name with no picture renders
 * nothing. The box's side is `--mark-size`, best a multiple of the 32 cells.
 */
export function ProgramMark({ program, hue, className }: { program: string; hue: Hue; className?: string }) {
  const [boxRef, inView] = useInView<HTMLSpanElement>('0px', 0, true)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  /** Whether it has printed in once: coming back into view doesn't replay it. */
  const arrived = useRef(false)
  const picture = PICTURES[program]

  useEffect(() => {
    const frame = boxRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!frame || !canvas || !context || !picture) return

    const still = reducedMotion()
    // What's printed now, a cell each, so a step repaints only the cells that changed.
    const shown = new Uint8Array(CELLS * CELLS)
    // A cell's side in device pixels (0 until the box has a size); how far the print has come in
    // (cells whose rank is under the gate may be on) and when that started; and the loop's handles.
    const grid = { side: 0 }
    const gate = { at: still || arrived.current ? 1 : 0, from: 0 }
    const clock = { request: 0, timer: 0 }

    const print = (time: number) => {
      const { side } = grid
      if (!side) return
      for (let row = 0; row < CELLS; row++) {
        for (let col = 0; col < CELLS; col++) {
          const cell = row * CELLS + col
          const threshold = THRESHOLDS[cell]!
          const on = threshold <= gate.at && picture(col + 0.5, row + 0.5, time) > threshold ? 1 : 0
          if (on === shown[cell]) continue
          shown[cell] = on
          if (on) context.fillRect(col * side, row * side, side, side)
          else context.clearRect(col * side, row * side, side, side)
        }
      }
    }

    // One clock for every mark, so a picture that rested picks up where the light is now.
    const moment = () => (still ? STILL : performance.now() / 1000)

    const measure = () => {
      const ratio = window.devicePixelRatio || 1
      const side = Math.floor((Math.min(frame.clientWidth, frame.clientHeight) * ratio) / CELLS)
      if (side === grid.side) return
      grid.side = side
      if (!side) return
      // Setting the size clears the canvas (and its fill), so the print starts over.
      canvas.width = canvas.height = CELLS * side
      canvas.style.width = canvas.style.height = `${(CELLS * side) / ratio}px`
      context.fillStyle = getComputedStyle(frame).getPropertyValue('--hue').trim() || HUE_HEX[hue]
      shown.fill(0)
      print(moment())
    }

    measure()
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resized?.observe(frame)
    // Zoom, or a move to another screen, changes the device pixels without changing the box.
    window.addEventListener('resize', measure)

    const step = (now: number) => {
      // Printing in: every frame until it's whole, then the slow steps.
      if (gate.at < 1) {
        gate.from ||= now
        gate.at = Math.min(1, (now - gate.from) / ARRIVE_MS)
        if (gate.at >= 1) arrived.current = true
        print(moment())
        clock.request = requestAnimationFrame(step)
        return
      }
      print(moment())
      clock.timer = window.setTimeout(() => {
        clock.request = requestAnimationFrame(step)
      }, 1000 / STEPS_A_SECOND)
    }
    if (inView && !still) clock.request = requestAnimationFrame(step)

    return () => {
      cancelAnimationFrame(clock.request)
      window.clearTimeout(clock.timer)
      resized?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [boxRef, picture, hue, inView])

  if (!picture) return null

  return (
    <span ref={boxRef} className={className ? `${styles.mark} ${className}` : styles.mark} data-hue={hue} aria-hidden="true">
      <canvas ref={canvasRef} className={styles.canvas} />
    </span>
  )
}
