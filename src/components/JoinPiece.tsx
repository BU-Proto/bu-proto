import { useEffect, useRef } from 'react'
import { useOutletContext } from 'react-router'
import { JOURNEY } from '../content/home'
import { JOIN_PAGE } from '../content/join'
import { STAGES, createJourneyScene, type JourneyScene } from '../lib/journeyScene'
import { reducedMotion } from '../lib/useInView'
import type { LayoutOutlet } from './Layout'
import styles from './JoinPiece.module.css'

/**
 * The landing's journey picture, told by a form instead of the scroll (see lib/journeyScene and its
 * fill()): your piece, the blank record, is there from the start; each of `pieces` (0–3) is another
 * drawing cut into it; `built` (0–1) lets Build run, the record turning and the pulsar map cut;
 * `ready`, with every answer in, sets the finished record off (a light runs round its rim and it
 * sparks) and leaves it waiting; and once `sent`, the Proto mark is struck in its middle. Under it,
 * the landing's own line for where it's got to, and one of this page's for when it's ready. A
 * picture of what's being answered beside it, so screen readers skip it.
 */
export function JoinPiece({ pieces, built, ready, sent }: { pieces: number; built: number; ready: boolean; sent: boolean }) {
  const watchFieldGeometry = useOutletContext<LayoutOutlet | undefined>()?.watchFieldGeometry
  const sceneRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<JourneyScene | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const scene = sceneRef.current
    if (!canvas || !scene) return
    const still = reducedMotion()
    const engine = createJourneyScene(canvas, { still, watchField: watchFieldGeometry })
    if (!engine) return
    // What's been answered reaches it from the effect under this one, which runs straight after.
    engineRef.current = engine
    engine.fill(0, 0)
    engine.begin()

    const loop = { id: 0, onScreen: false }
    const tick = (now: number) => {
      loop.id = requestAnimationFrame(tick)
      engine.frame(now)
    }
    const sync = () => {
      const run = !still && loop.onScreen && !document.hidden
      if (run && !loop.id) loop.id = requestAnimationFrame(tick)
      else if (!run && loop.id) {
        cancelAnimationFrame(loop.id)
        loop.id = 0
      }
    }
    const sizes = new ResizeObserver(() => engine.resize())
    sizes.observe(canvas)
    // The newest word on it: a batch can hold an older entry too (the page jumping as it's laid
    // out again), and going by that one would stop the scene while it's on screen.
    const screen = new IntersectionObserver((entries) => {
      loop.onScreen = entries[entries.length - 1]?.isIntersecting ?? false
      sync()
    })
    screen.observe(canvas)

    const at = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect()
      return [event.clientX - box.left, event.clientY - box.top] as const
    }
    const move = (event: PointerEvent) => engine.pointer(...at(event))
    const leave = () => engine.pointer(null)
    // A click, not a press, so a finger scrolling the page over the scene doesn't set it off.
    const press = (event: MouseEvent) => engine.tap(...at(event))
    scene.addEventListener('pointermove', move)
    scene.addEventListener('pointerleave', leave)
    scene.addEventListener('click', press)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(loop.id)
      sizes.disconnect()
      screen.disconnect()
      scene.removeEventListener('pointermove', move)
      scene.removeEventListener('pointerleave', leave)
      scene.removeEventListener('click', press)
      document.removeEventListener('visibilitychange', sync)
      engine.destroy()
      engineRef.current = null
    }
  }, [watchFieldGeometry])

  // What's been answered, and whether it's been sent, go to the scene as they change. Under
  // reduced motion nothing runs between frames, so each change is drawn at once.
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    engine.fill(sent ? 3 : pieces, sent ? 1 : built, ready && !sent)
    engine.story(sent ? STAGES - 1 : 0)
    if (reducedMotion()) engine.frame(performance.now())
  }, [pieces, built, ready, sent])

  // The line under it: the landing's four, and this page's own between Build and Ship.
  const lines = [...JOURNEY.steps.map((step) => step.scene), JOIN_PAGE.ready]
  const line = sent ? 3 : ready ? 4 : pieces >= 3 && built > 0 ? 2 : pieces > 0 ? 1 : 0

  return (
    <div ref={sceneRef} className={styles.scene} aria-hidden="true">
      <canvas ref={canvasRef} className={styles.canvas} />
      <p className={styles.caption}>
        {lines.map((text, index) => (
          <span key={text} data-on={index === line || undefined}>
            {text}
          </span>
        ))}
      </p>
    </div>
  )
}
