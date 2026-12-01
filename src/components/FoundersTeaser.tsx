import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { FOUNDERS_TEASER } from '../content/founders'
import { createCircleMark } from '../lib/circleMark'
import { reducedMotion } from '../lib/useInView'
import styles from './FoundersTeaser.module.css'

/**
 * The home page's pointer to the Founders Circle: one mint panel, the Circle's mark turning in it
 * (a ring of mint glyphs with founders standing inside, see lib/circleMark), the label, the name,
 * a sentence and the way to apply. The mark gathers itself when the panel comes on screen, and the
 * pointer over the panel tips and quickens it.
 */
export function FoundersTeaser() {
  const panelRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const panel = panelRef.current
    const canvas = canvasRef.current
    if (!panel || !canvas) return
    const still = reducedMotion()
    const mark = createCircleMark(canvas, { still })
    if (!mark) return

    const loop = { id: 0, onScreen: false }
    const tick = (now: number) => {
      loop.id = requestAnimationFrame(tick)
      mark.frame(now)
    }
    const sync = () => {
      const run = !still && loop.onScreen && !document.hidden
      if (run && !loop.id) loop.id = requestAnimationFrame(tick)
      else if (!run && loop.id) {
        cancelAnimationFrame(loop.id)
        loop.id = 0
      }
    }
    const sizes = new ResizeObserver(() => mark.resize())
    sizes.observe(canvas)
    void document.fonts?.load(`16px ${getComputedStyle(canvas).fontFamily}`).then(
      () => mark.resize(),
      () => undefined,
    )
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(panel)
    // It gathers once the panel is well up the screen, so it's seen doing it.
    const arrival = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        mark.begin()
        arrival.disconnect()
      },
      { rootMargin: '0px 0px -20% 0px' },
    )
    arrival.observe(panel)

    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      const x = ((event.clientX - box.left) / box.width) * 2 - 1
      const y = ((event.clientY - box.top) / box.height) * 2 - 1
      mark.pointer(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)))
    }
    const leave = () => mark.pointer(null)
    panel.addEventListener('pointermove', move)
    panel.addEventListener('pointerleave', leave)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(loop.id)
      sizes.disconnect()
      screen.disconnect()
      arrival.disconnect()
      panel.removeEventListener('pointermove', move)
      panel.removeEventListener('pointerleave', leave)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return (
    // The space round the panel is padding on this wrapper, never margin: a margin on the band's
    // last child would leak out of the band and open a gap onto the field behind it.
    <div className={styles.wrap}>
      <section ref={panelRef} className={styles.teaser} aria-labelledby="founders-circle" data-reveal="rise">
        <div className={styles.art} aria-hidden="true">
          <canvas ref={canvasRef} className={styles.canvas} />
        </div>
        <div className={styles.words}>
          <p className={styles.badge}>
            <span className={styles.pulse} aria-hidden="true" />
            {FOUNDERS_TEASER.badge}
          </p>
          <h2 id="founders-circle" className={styles.title}>
            {FOUNDERS_TEASER.title}
          </h2>
          <p className={styles.text}>{FOUNDERS_TEASER.text}</p>
        </div>
        <Link className={styles.link} to={FOUNDERS_TEASER.link.href}>
          <span className={styles.linkLabel}>{FOUNDERS_TEASER.link.label}</span>
          <span className={styles.arrow} aria-hidden="true">
            →
          </span>
        </Link>
      </section>
    </div>
  )
}
