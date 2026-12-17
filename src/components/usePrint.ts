import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { keptPrint, plateOf, requestPrint, type PrintSource } from '../lib/coverPrintClient'

/** Settings for a frame's print. */
const PRINT_WAIT = {
  /** How long a print may take, once its picture is in, before the plain picture is shown instead, in ms. */
  giveUpMs: 6000,
  /** How long a frame's size has to hold still before it is printed again at the new size, in ms. */
  resizeMs: 220,
} as const

function draw(canvas: HTMLCanvasElement, print: ImageBitmap) {
  // A print let go from the cache (coverPrintClient) is closed, and reads as 0 × 0: nothing to draw.
  if (!print.width) return
  if (canvas.width !== print.width) canvas.width = print.width
  if (canvas.height !== print.height) canvas.height = print.height
  canvas.getContext('2d')?.drawImage(print, 0, 0)
}

/**
 * Where a frame's print is, on the frame as data-print, for its styles to show the right thing:
 * being made (no data-print, or "pending": the frame shows its ground), "printed" on the canvas,
 * or "plain", given up, so the plain picture shows instead. data-instant marks a print drawn from
 * one made before, before the frame was ever painted, so it needn't fade in. Set on the element
 * rather than kept as state, so a print arriving never re-renders the component around it.
 */
function mark(frame: HTMLElement, state: 'pending' | 'printed' | 'plain', instant = false) {
  frame.dataset.print = state
  if (instant) frame.dataset.instant = ''
  else delete frame.dataset.instant
}

/**
 * A picture printed in the site's inks (lib/coverPrint.ts) on `canvas`, at the size of `frame`.
 * The print is asked for once `ready` (the picture has loaded, so the print reads it from the
 * browser's cache rather than downloading it again), made off the page's thread, and printed again
 * only when the frame's size or the screen's density changes. `name` is what the picture is (the
 * same at any size); null shows the plain picture.
 */
export function usePrint(
  frame: RefObject<HTMLElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  name: string | null,
  source: PrintSource | null,
  ready: boolean,
) {
  // A print made before, for this picture at this size, is drawn before the frame is first painted.
  useLayoutEffect(() => {
    const box = frame.current
    const target = canvas.current
    if (!box || !target) return
    if (!name) {
      mark(box, 'plain')
      return
    }
    const made = keptPrint(plateOf({ name, width: box.clientWidth, height: box.clientHeight }).key)
    if (made) draw(target, made)
    mark(box, made ? 'printed' : made === null ? 'plain' : 'pending', !!made)
  }, [frame, canvas, name])

  useEffect(() => {
    const box = frame.current
    const target = canvas.current
    if (!name || !source || !ready || !box || !target) return
    const run = { live: true, printed: box.dataset.print === 'printed', timer: 0, wait: 0 }

    const printNow = () => {
      const width = box.clientWidth
      const height = box.clientHeight
      if (width < 1 || height < 1) return
      void requestPrint({ name, source, width, height }).then((made) => {
        if (!run.live) return
        if (made) {
          // A frame that has grown or shrunk since is printed again; this one stands in till then.
          draw(target, made)
          window.clearTimeout(run.wait)
          if (!run.printed && box.dataset.print !== 'plain') mark(box, 'printed')
          run.printed = true
        } else if (!run.printed) mark(box, 'plain')
      })
    }

    printNow()
    // If the print never comes, the picture is shown as it is rather than leaving an empty frame.
    run.wait = window.setTimeout(() => {
      if (run.live && !run.printed) mark(box, 'plain')
    }, PRINT_WAIT.giveUpMs)

    const later = () => {
      window.clearTimeout(run.timer)
      run.timer = window.setTimeout(printNow, PRINT_WAIT.resizeMs)
    }
    const sizes = new ResizeObserver(later)
    sizes.observe(box)
    // The screen's density changes when the window moves to another screen or the page is zoomed.
    const density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    density.addEventListener('change', later)

    return () => {
      run.live = false
      window.clearTimeout(run.timer)
      window.clearTimeout(run.wait)
      sizes.disconnect()
      density.removeEventListener('change', later)
    }
  }, [frame, canvas, name, source, ready])
}
