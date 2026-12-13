import { useEffect, useRef, useState } from 'react'
import { HERO_COPY } from '../content/home'
import { reducedMotion } from '../lib/useInView'
import { buildScene, compose, HARBOR, layoutFor, SETTLED, type Paint, type Scene } from '../lib/pixelHero'
import styles from './PixelHero.module.css'

/** How long the field takes to come up on load, and in how many steps: it ticks on, not fades. */
const INTRO_MS = 640
const INTRO_STEPS = 8
/** The field drifts in steps this many times a second. */
const TICKS = 10

/**
 * The landing's opening. The field's light fills the screen in big square cells. Scrolling holds
 * the screen in place while the light goes dark by dither and the cells it keeps break loose and
 * fly in to build "Proto_", the cursor last. Then the page lets go. The line of copy stays low on
 * the screen, where the light has drained, the whole way through.
 *
 * The drawing is all in lib/pixelHero; this measures the screen, reads the scroll and paints.
 * Under reduced motion there's no hold: the built name shows at once, and nothing moves.
 */
export function PixelHero() {
  const stageRef = useRef<HTMLElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Read once, on the first render, so the markup and the drawing agree for the page's life.
  const [still] = useState(() => typeof window !== 'undefined' && reducedMotion())

  useEffect(() => {
    const stage = stageRef.current
    const sticky = stickyRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!stage || !sticky || !canvas || !context) return
    const motionless = still

    const state = {
      scene: null as Scene | null,
      dpr: 1,
      frame: 0,
      visible: true,
      key: '',
      mounted: performance.now(),
      last: performance.now(),
      fieldTime: 0,
    }

    const fill = (paint: Paint) => {
      const { dpr } = state
      for (const [colour, list] of paint) {
        context.fillStyle = colour
        context.beginPath()
        for (let i = 0; i < list.length; i += 4) {
          const x = Math.round(list[i]! * dpr)
          const y = Math.round(list[i + 1]! * dpr)
          context.rect(x, y, Math.round((list[i]! + list[i + 2]!) * dpr) - x, Math.round((list[i + 1]! + list[i + 3]!) * dpr) - y)
        }
        context.fill()
      }
    }

    const measure = () => {
      const width = sticky.clientWidth
      const height = sticky.clientHeight
      if (!width || !height) return
      state.dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * state.dpr)
      canvas.height = Math.round(height * state.dpr)
      state.scene = buildScene(layoutFor(width, height), state.fieldTime)
      state.key = ''
    }

    const progressNow = () => {
      if (motionless) return 1
      const box = stage.getBoundingClientRect()
      const travel = box.height - sticky.clientHeight
      return travel > 0 ? Math.min(1, Math.max(0, -box.top / travel)) : 0
    }

    const paint = (now: number) => {
      const scene = state.scene
      if (!scene) return
      const progress = progressNow()
      const dt = Math.min(0.1, (now - state.last) / 1000)
      state.last = now
      // The field drifts only at rest. Leaving the top works the build out from the field as it
      // stands, and the field then holds still until the scroll comes back up.
      if (!motionless && progress === 0) state.fieldTime += dt
      const fieldTime = Math.floor(state.fieldTime * TICKS) / TICKS
      if (progress > 0 && scene.time !== fieldTime) {
        state.scene = buildScene(scene.layout, fieldTime)
        state.key = ''
      }
      const clock = (now - state.mounted) / 1000
      const intro = motionless ? 1 : Math.ceil(Math.min(1, (now - state.mounted) / INTRO_MS) * INTRO_STEPS) / INTRO_STEPS
      const blink = progress >= SETTLED ? Math.floor(clock / 0.53) % 2 : 0
      const key = `${Math.round(progress * 4000)}|${fieldTime}|${intro}|${blink}`
      if (key === state.key) return
      state.key = key
      const frame = compose(state.scene!, { progress, fieldTime, clock, intro, still: motionless })
      context.fillStyle = HARBOR
      context.fillRect(0, 0, canvas.width, canvas.height)
      fill(frame.field)
      fill(frame.cells)
    }

    const loop = (now: number) => {
      state.frame = 0
      paint(now)
      if (state.visible && !motionless) state.frame = requestAnimationFrame(loop)
    }
    const start = () => {
      if (!state.frame) state.frame = requestAnimationFrame(loop)
    }

    measure()
    start()

    const sizes = new ResizeObserver(() => {
      measure()
      start()
    })
    sizes.observe(sticky)

    // Nothing runs while the opening is off screen.
    const sight = new IntersectionObserver(([entry]) => {
      state.visible = entry?.isIntersecting ?? true
      if (state.visible) {
        state.last = performance.now()
        start()
      }
    })
    sight.observe(stage)

    return () => {
      cancelAnimationFrame(state.frame)
      sizes.disconnect()
      sight.disconnect()
    }
  }, [still])

  return (
    <section ref={stageRef} className={styles.stage} data-still={still || undefined}>
      <div ref={stickyRef} className={styles.sticky}>
        <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
        <div className={styles.copy}>
          <h1 className={styles.headline}>{HERO_COPY.headline}</h1>
        </div>
      </div>
    </section>
  )
}
