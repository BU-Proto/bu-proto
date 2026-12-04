import { useEffect, useRef } from 'react'
import { createDawn } from '../lib/dawn'
import { reducedMotion } from '../lib/useInView'
import styles from './DawnEdge.module.css'

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/**
 * The seam at the foot of the landing's dark band, where the field comes back for the ask: put it
 * inside the positioned band and it hangs off the band's bottom. The light rises up through the
 * dark as the page comes down (lib/dawn): none while the seam is just coming up the screen, all of
 * it by the time it's gone over the top. Under reduced motion it's drawn as the scroll moves, and
 * nothing else moves.
 */
export function DawnEdge() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const still = reducedMotion()
    const dawn = createDawn(canvas, { still })
    if (!dawn) return
    /** How far up the light is, from where the seam is on the screen. */
    const rise = () => {
      const box = canvas.getBoundingClientRect()
      const screen = window.innerHeight
      return clamp01((screen * 0.92 - box.top) / (box.height + screen * 0.35))
    }
    const loop = { id: 0, onScreen: false }
    const tick = (now: number) => {
      loop.id = requestAnimationFrame(tick)
      dawn.frame(now, rise())
    }
    const sync = () => {
      const run = !still && loop.onScreen && !document.hidden
      if (run && !loop.id) loop.id = requestAnimationFrame(tick)
      else if (!run && loop.id) {
        cancelAnimationFrame(loop.id)
        loop.id = 0
      }
    }
    const redraw = () => dawn.frame(performance.now(), rise())
    const sizes = new ResizeObserver(() => {
      dawn.resize()
      redraw()
    })
    sizes.observe(canvas)
    void document.fonts?.load(`16px ${getComputedStyle(canvas).fontFamily}`).then(
      () => {
        dawn.resize()
        redraw()
      },
      () => undefined,
    )
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(canvas)
    // Without motion nothing runs every frame: it's drawn again as the page scrolls.
    const scrolled = () => {
      if (still) redraw()
    }
    window.addEventListener('scroll', scrolled, { passive: true })
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(loop.id)
      sizes.disconnect()
      screen.disconnect()
      window.removeEventListener('scroll', scrolled)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return <canvas ref={canvasRef} className={styles.dawn} aria-hidden="true" />
}
