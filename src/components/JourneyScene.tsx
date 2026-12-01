import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { JOURNEY } from '../content/home'
import { STAGES, createJourneyScene } from '../lib/journeyScene'
import { reducedMotion } from '../lib/useInView'
import styles from './JourneyScene.module.css'

/** Each step's colour, in the title and on its rail: the field's three, then the site's accent. */
const HUES = ['sky', 'iris', 'rose', 'mint'] as const

/** Step numbers as the rest of the landing shows them: 01, 02. */
const stepNumber = (index: number) => String(index + 1).padStart(2, '0')

/**
 * The scroll through the section, in steps (0–4), as the scene's story (0–3): each step holds for
 * the first half of its stretch, then the scene changes over to the next one.
 */
function storyAt(q: number): number {
  const step = Math.min(STAGES - 1, Math.floor(q))
  if (step >= STAGES - 1) return STAGES - 1
  const into = Math.min(1, Math.max(0, (q - step - 0.5) / 0.5))
  return step + into * into * (3 - 2 * into)
}

/**
 * Show up, team up, build, ship: one scene that holds the screen while the page scrolls past it,
 * the same dots going from a loose crowd to teams to builds to launches (see lib/journeyScene),
 * with the step it's on lit in the title and told beside it. Screen readers get the steps.
 */
export function JourneyScene() {
  const trackRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const railRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const [tapped, setTapped] = useState(false)
  const [moving] = useState(() => typeof window !== 'undefined' && !reducedMotion())
  const [touch] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(hover: hover)').matches)

  useEffect(() => {
    const canvas = canvasRef.current
    const scene = sceneRef.current
    const track = trackRef.current
    const stage = stageRef.current
    const rail = railRef.current
    if (!canvas || !scene || !track || !stage || !rail) return
    const still = reducedMotion()
    const engine = createJourneyScene(canvas, { still })
    if (!engine) return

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

    // Where the page is in the section sets where the story is, and fills the rail.
    const shown = { step: -1 }
    const read = () => {
      const box = track.getBoundingClientRect()
      const room = box.height - stage.offsetHeight
      const through = room > 0 ? Math.min(1, Math.max(0, -box.top / room)) : 0
      const q = through * STAGES
      const at = storyAt(q)
      engine.story(at)
      rail.style.setProperty('--q', q.toFixed(3))
      const step = Math.round(at)
      if (step !== shown.step) {
        shown.step = step
        setActive(step)
      }
    }
    const scroll = { id: 0 }
    const onScroll = () => {
      if (scroll.id) return
      scroll.id = requestAnimationFrame(() => {
        scroll.id = 0
        read()
      })
    }

    const sizes = new ResizeObserver(() => {
      engine.resize()
      read()
    })
    sizes.observe(canvas)
    // Drawn again once the mono face is in (a canvas doesn't ask for it), so the glyphs are never
    // the fallback's.
    void document.fonts?.load(`16px ${getComputedStyle(canvas).fontFamily}`).then(
      () => engine.resize(),
      () => undefined,
    )
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(canvas)
    // The crowd walks in once the scene is well up the screen, so it's seen arriving.
    const arrival = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        engine.begin()
        arrival.disconnect()
      },
      { rootMargin: '0px 0px -25% 0px' },
    )
    arrival.observe(scene)

    const at = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect()
      return [event.clientX - box.left, event.clientY - box.top] as const
    }
    const move = (event: PointerEvent) => {
      const [x, y] = at(event)
      engine.pointer(x, y)
    }
    const leave = () => engine.pointer(null)
    // A click, not a press, so a finger scrolling the page over the scene doesn't set it off.
    const press = (event: MouseEvent) => {
      const [x, y] = at(event)
      engine.tap(x, y)
      setTapped(true)
    }
    scene.addEventListener('pointermove', move)
    scene.addEventListener('pointerleave', leave)
    scene.addEventListener('click', press)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    document.addEventListener('visibilitychange', sync)
    read()
    return () => {
      cancelAnimationFrame(loop.id)
      cancelAnimationFrame(scroll.id)
      sizes.disconnect()
      screen.disconnect()
      arrival.disconnect()
      scene.removeEventListener('pointermove', move)
      scene.removeEventListener('pointerleave', leave)
      scene.removeEventListener('click', press)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  /** Scrolls to where a step is told, a little way into its stretch. */
  const jump = (step: number) => {
    const track = trackRef.current
    const stage = stageRef.current
    if (!track || !stage) return
    const box = track.getBoundingClientRect()
    const room = box.height - stage.offsetHeight
    const top = window.scrollY + box.top + ((step + 0.3) / STAGES) * room
    window.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  return (
    <section className={styles.section} aria-labelledby="journey">
      <div ref={trackRef} className={styles.track}>
        <div ref={stageRef} className={styles.stage}>
          <h2 id="journey" className={styles.title}>
            {JOURNEY.steps.map((step, index) => (
              <span key={step.name}>
                <span
                  className={styles.verb}
                  data-hue={HUES[index]}
                  data-on={index === active || undefined}
                  data-past={index < active || undefined}
                >
                  {step.name}.
                </span>
                {' '}
                {index === 1 && <br />}
              </span>
            ))}
          </h2>
          <p className={styles.lede}>{JOURNEY.lede}</p>

          <div ref={sceneRef} className={styles.scene} data-moving={moving || undefined}>
            <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
          </div>

          <ol className={styles.steps}>
            {JOURNEY.steps.map((step, index) => (
              <li key={step.name} className={styles.step} data-hue={HUES[index]} data-on={index === active || undefined}>
                <h3 className={styles.stepName}>
                  <span className={styles.stepNumber} aria-hidden="true">
                    {stepNumber(index)}
                  </span>
                  {step.name}
                </h3>
                <p className={styles.stepText}>{step.text}</p>
              </li>
            ))}
          </ol>

          <div className={styles.foot}>
            {/* Where the scroll is, a bar a step; each one takes you to its step. */}
            <div ref={railRef} className={styles.rail}>
              {JOURNEY.steps.map((step, index) => (
                <button
                  key={step.name}
                  type="button"
                  className={styles.tick}
                  data-hue={HUES[index]}
                  style={{ '--k': index } as CSSProperties}
                  aria-label={`${stepNumber(index)} ${step.name}`}
                  aria-current={index === active ? 'step' : undefined}
                  onClick={() => jump(index)}
                >
                  <span className={styles.fill} />
                </button>
              ))}
            </div>
            {moving && (
              <p className={styles.hint} aria-hidden="true" data-hidden={tapped || undefined}>
                {touch ? JOURNEY.hint.touch : JOURNEY.hint.pointer}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
