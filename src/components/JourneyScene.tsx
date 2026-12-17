import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useOutletContext } from 'react-router'
import { JOURNEY } from '../content/home'
import { STAGES, createJourneyScene } from '../lib/journeyScene'
import { scrollPageTo } from '../lib/smoothScroll'
import { reducedMotion } from '../lib/useInView'
import type { LayoutOutlet } from './Layout'
import styles from './JourneyScene.module.css'

/** Each step's colour, on its number and its stretch of the line: the field's three, then white. */
const HUES = ['sky', 'iris', 'rose', 'frost'] as const

/**
 * Left alone on the section, how long the story rests on each step before moving on by itself (ms):
 * Team up long enough for the others' drawings to be cut; Build for the record to turn and the
 * pulsar map to be cut week by week and the light to cross it; Ship longer, for the light to run in,
 * the mark to be struck, the sun to come up and the light to cross the record once.
 */
const AUTO_MS = [4200, 4500, 4700, 7000] as const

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
 * Show up, team up, build, ship: one scene that holds the screen while the page scrolls past it.
 * On the left, on the page's own column and line, the four steps as an index, the one it's on lit
 * and told; on the right, the picture of it printed in the field's cells (see lib/journeyScene): a
 * blank record over the Earth's edge, like the one the Voyagers carry, the others' drawings cut
 * into it as a gold ring sweeps round it, the pulsar map cut week by week as it turns to face us,
 * and the Proto mark struck in its middle. Under the picture, a line saying what it shows. Clicking
 * the picture goes on to the next step. Screen readers get the steps.
 */
export function JourneyScene() {
  const outlet = useOutletContext<LayoutOutlet | undefined>()
  const watchFieldGeometry = outlet?.watchFieldGeometry
  const trackRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const railRef = useRef<HTMLOListElement>(null)
  const activeRef = useRef(0)
  const [active, setActive] = useState(0)
  const [moving] = useState(() => typeof window !== 'undefined' && !reducedMotion())

  /**
   * Scrolls to where a step is told, a little way into its stretch. Measured afresh every frame of
   * the glide, so the page moving above the scene (pictures loading) can't leave it short.
   */
  const jumpRef = useRef((step: number) => {
    const track = trackRef.current
    const stage = stageRef.current
    if (!track || !stage) return
    scrollPageTo(() => {
      const box = track.getBoundingClientRect()
      const room = box.height - stage.offsetHeight
      return window.scrollY + box.top + ((step + 0.3) / STAGES) * room
    })
  })

  useEffect(() => {
    const canvas = canvasRef.current
    const scene = sceneRef.current
    const track = trackRef.current
    const stage = stageRef.current
    const rail = railRef.current
    if (!canvas || !scene || !track || !stage || !rail) return
    const still = reducedMotion()
    const engine = createJourneyScene(canvas, { still, watchField: watchFieldGeometry })
    if (!engine) return

    const loop = { id: 0, onScreen: false }
    // The story on its own: while the stage holds the screen and the page is left where it is, it
    // moves on a step at a time, round to Show up after Ship, and the line fills with its time. Any
    // scroll hands it back to the scroll.
    const auto = { step: -1, since: performance.now(), q: -1, pinned: false }
    const shown = { step: -1 }
    const show = (step: number) => {
      if (step === shown.step) return
      shown.step = step
      activeRef.current = step
      setActive(step)
    }
    const tick = (now: number) => {
      loop.id = requestAnimationFrame(tick)
      // The scene first: it reads where the canvas is, before anything this frame writes a style.
      engine.frame(now)
      const on = auto.step >= 0 ? auto.step : Math.max(0, shown.step)
      if (auto.pinned && now - auto.since > AUTO_MS[on]!) {
        const next = (on + 1) % STAGES
        if (next === 0) engine.restart()
        engine.story(next)
        auto.step = next
        auto.since = now
        show(next)
      }
      if (auto.step >= 0) rail.style.setProperty('--q', (auto.step + Math.min(1, (now - auto.since) / AUTO_MS[auto.step]!)).toFixed(3))
    }
    const sync = () => {
      const run = !still && loop.onScreen && !document.hidden
      if (run && !loop.id) loop.id = requestAnimationFrame(tick)
      else if (!run && loop.id) {
        cancelAnimationFrame(loop.id)
        loop.id = 0
      }
    }

    // Where the page is in the section sets where the story is, and fills the line.
    const read = () => {
      const box = track.getBoundingClientRect()
      const room = box.height - stage.offsetHeight
      const through = room > 0 ? Math.min(1, Math.max(0, -box.top / room)) : 0
      const q = through * STAGES
      auto.pinned = box.top <= 1 && box.bottom >= stage.offsetHeight - 1
      if (Math.abs(q - auto.q) > 0.0005) {
        auto.q = q
        auto.step = -1
        auto.since = performance.now()
      }
      if (auto.step >= 0) return
      const at = storyAt(q)
      engine.story(at)
      rail.style.setProperty('--q', q.toFixed(3))
      show(Math.round(at))
    }
    // Read only while the section is within half a screen of being seen: elsewhere a scroll changes
    // nothing in it, and reading where it is would make the page lay itself out mid-frame.
    const scroll = { id: 0, near: false }
    const watch = new IntersectionObserver(
      ([entry]) => {
        scroll.near = entry?.isIntersecting ?? false
        if (scroll.near) read()
      },
      { rootMargin: '50% 0px' },
    )
    watch.observe(track)
    const onScroll = () => {
      if (scroll.id || !scroll.near) return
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
    // The newest word on it: a batch can hold an older entry too (the page jumping as it's laid
    // out again), and going by that one would stop the scene while it's on screen.
    const screen = new IntersectionObserver((entries) => {
      loop.onScreen = entries[entries.length - 1]?.isIntersecting ?? false
      sync()
    })
    screen.observe(canvas)
    // Your piece comes in once the scene is well up the screen, so it's seen arriving.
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
    // A click, not a press, so a finger scrolling the page over the scene doesn't set it off. It
    // sparks where it lands and goes on to the next step; on the last, the picture only answers.
    const press = (event: MouseEvent) => {
      const [x, y] = at(event)
      engine.tap(x, y)
      const step = activeRef.current
      if (step < STAGES - 1) jumpRef.current(step + 1)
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
      watch.disconnect()
      sizes.disconnect()
      screen.disconnect()
      arrival.disconnect()
      scene.removeEventListener('pointermove', move)
      scene.removeEventListener('pointerleave', leave)
      scene.removeEventListener('click', press)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('visibilitychange', sync)
      engine.destroy()
    }
  }, [watchFieldGeometry])

  return (
    <section className={styles.section} aria-labelledby="journey">
      <div ref={trackRef} className={styles.track}>
        <div ref={stageRef} className={styles.stage}>
          <div className={styles.words}>
            <h2 id="journey" className={styles.srOnly}>
              {JOURNEY.title}
            </h2>
            {/* The four steps are the heading on screen, an index down the page's line: the one
                the scene is on lights and says what happens, the line beside each fills as the
                scroll goes through it, and each one takes you to its step. */}
            <ol ref={railRef} className={styles.steps}>
              {JOURNEY.steps.map((step, index) => (
                <li
                  key={step.name}
                  className={styles.step}
                  data-hue={HUES[index]}
                  data-on={index === active || undefined}
                  data-past={index < active || undefined}
                  style={{ '--k': index } as CSSProperties}
                >
                  <span className={styles.line} aria-hidden="true">
                    <span className={styles.fill} />
                  </span>
                  <h3 className={styles.name}>
                    <button
                      type="button"
                      className={styles.jump}
                      aria-current={index === active ? 'step' : undefined}
                      onClick={() => jumpRef.current(index)}
                    >
                      <span className={styles.number} aria-hidden="true">
                        {stepNumber(index)}
                      </span>
                      <span>{step.name}.</span>
                    </button>
                  </h3>
                  <div className={styles.more}>
                    <div className={styles.clip}>
                      <p className={styles.text}>{step.text}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* The picture and its line are the steps told again in light, so screen readers, which
              have the steps, skip the whole of it. */}
          <div ref={sceneRef} className={styles.scene} data-moving={moving || undefined} aria-hidden="true">
            <figure className={styles.frame}>
              <div className={styles.art}>
                <canvas ref={canvasRef} className={styles.canvas} />
              </div>
              <figcaption className={styles.caption}>
                {JOURNEY.steps.map((step, index) => (
                  <span key={step.name} data-on={index === active || undefined}>
                    {step.scene}
                  </span>
                ))}
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  )
}
