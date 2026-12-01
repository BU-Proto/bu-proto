import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { FUND_NOTE, RHYTHM, SEMESTER } from '../content/home'
import { createRhythmScore, type RhythmScore as Score, type ScoreWeek } from '../lib/rhythmScore'
import { reducedMotion } from '../lib/useInView'
import lui from './landing.module.css'
import ui from './ui.module.css'
import styles from './RhythmScore.module.css'

/**
 * How each beat stands in the score, by its row in RHYTHM: the bigger the night, the taller and
 * denser its column. A week shows its biggest beat. Year two has no column: it isn't on yet.
 */
const SIZES = [
  { height: 4, weight: 0.4 },
  { height: 8, weight: 0.66 },
  { height: 13, weight: 0.94 },
] as const
const TRIP_ROW = 1

/** The semester as the score draws it, week by week. */
const WEEKS: readonly ScoreWeek[] = Array.from({ length: SEMESTER.weeks }, (_, index) => {
  const beats = RHYTHM.flatMap((beat, row) => (!beat.later && beat.weeks.includes(index + 1) ? [row] : []))
  const top = Math.max(-1, ...beats.filter((row) => row < SIZES.length))
  const size = SIZES[top]
  return { height: size?.height ?? 0, weight: size?.weight ?? 0, hue: RHYTHM[top]?.hue ?? 'sky', glow: top > 0, beats }
})

/** Step numbers as main shows them: 01, 02. */
const stepNumber = (index: number) => String(index + 1).padStart(2, '0')

/** Staggers the steps as they settle in. */
const after = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/** How long a tapped week stays named where there's no hover to hold it. */
const TAP_LINGER = 2600

/** Scroll speed, in px a second, that doubles the playhead's pace (up to the score's limit). */
const SCROLL_FOR_DOUBLE = 900

/**
 * The rhythm: a semester drawn as a live score in the field's glyphs (see lib/rhythmScore), then
 * its beats as four steps. The two answer each other: a week under the pointer names its beats
 * and lights their steps, a step under the pointer lifts its weeks. Screen readers get the steps;
 * the score repeats them.
 */
export function RhythmScore() {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const axisRef = useRef<HTMLDivElement>(null)
  const scoreRef = useRef<Score | null>(null)
  // The week the pointer (or a tap) is on, and the last one named, so the readout can fade out.
  const [week, setWeek] = useState<number | null>(null)
  const [named, setNamed] = useState(0)
  const [beat, setBeat] = useState<number | null>(null)
  const [moving] = useState(() => typeof window !== 'undefined' && !reducedMotion())
  const [touch] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(hover: hover)').matches)

  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    const axis = axisRef.current
    if (!canvas || !stage || !axis) return
    const still = reducedMotion()
    const marks = Array.from(axis.children)
    const hover = window.matchMedia('(hover: hover)').matches
    const linger = { id: 0, week: null as number | null }
    const show = (next: number | null) => {
      window.clearTimeout(linger.id)
      linger.week = next
      setWeek(next)
      if (next !== null) setNamed(next)
    }
    const score = createRhythmScore(canvas, {
      weeks: WEEKS,
      still,
      onPlay: (playing) => marks.forEach((mark, index) => mark.toggleAttribute('data-on', index === playing)),
      onHover: show,
    })
    if (!score) return
    scoreRef.current = score

    const loop = { id: 0, onScreen: false }
    // How fast the page is scrolling, eased: it picks up at once and lets go gently, and the
    // playhead runs that much faster, so a reader scrolling past isn't left behind by it.
    const pace = { y: window.scrollY, at: 0, speed: 0 }
    const tick = (now: number) => {
      loop.id = requestAnimationFrame(tick)
      const y = window.scrollY
      if (pace.at) {
        const dt = Math.max(1, now - pace.at) / 1000
        const speed = Math.abs(y - pace.y) / dt
        pace.speed += (speed - pace.speed) * (1 - Math.exp(-dt * (speed > pace.speed ? 12 : 2.5)))
      }
      pace.y = y
      pace.at = now
      score.speed(1 + pace.speed / SCROLL_FOR_DOUBLE)
      score.frame(now)
    }
    const sync = () => {
      const run = !still && loop.onScreen && !document.hidden
      if (run && !loop.id) loop.id = requestAnimationFrame(tick)
      else if (!run && loop.id) {
        cancelAnimationFrame(loop.id)
        loop.id = 0
      }
    }
    const sizes = new ResizeObserver(() => score.resize())
    sizes.observe(canvas)
    // Drawn again once the mono face is in (a canvas doesn't ask for it), so the glyphs are never
    // the fallback's.
    void document.fonts?.load(`16px ${getComputedStyle(canvas).fontFamily}`).then(
      () => score.resize(),
      () => undefined,
    )
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(canvas)
    // The first run waits until the score is well up the screen, so it's seen building.
    const arrival = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        score.begin()
        arrival.disconnect()
      },
      { rootMargin: '0px 0px -25% 0px' },
    )
    arrival.observe(stage)

    const at = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect()
      return [event.clientX - box.left, event.clientY - box.top] as const
    }
    const move = (event: PointerEvent) => {
      const [x, y] = at(event)
      score.pointer(x, y)
    }
    const leave = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        score.pointer(null)
        return
      }
      // A finger lifting: the light goes, but the week it was on stays named for a moment.
      const held = linger.week
      score.pointer(null)
      if (held !== null) show(held)
      linger.id = window.setTimeout(() => setWeek(null), TAP_LINGER)
    }
    // A click, not a press, so a finger scrolling the page over the score doesn't play it.
    const press = (event: MouseEvent) => {
      const played = score.tap(at(event)[0])
      if (played === null || hover) return
      show(played)
      linger.id = window.setTimeout(() => setWeek(null), TAP_LINGER)
    }
    stage.addEventListener('pointermove', move)
    stage.addEventListener('pointerleave', leave)
    stage.addEventListener('click', press)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(loop.id)
      window.clearTimeout(linger.id)
      sizes.disconnect()
      screen.disconnect()
      arrival.disconnect()
      stage.removeEventListener('pointermove', move)
      stage.removeEventListener('pointerleave', leave)
      stage.removeEventListener('click', press)
      document.removeEventListener('visibilitychange', sync)
      scoreRef.current = null
    }
  }, [])

  useEffect(() => {
    scoreRef.current?.focus(beat)
  }, [beat])

  const shown = WEEKS[named]

  return (
    <>
      <figure className={styles.score}>
        <div ref={stageRef} className={styles.stage} data-moving={moving || undefined}>
          <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
        </div>
        <div ref={axisRef} className={styles.axis} aria-hidden="true">
          {WEEKS.map((spec, index) => (
            <span key={index} data-hue={spec.hue} data-hover={index === week || undefined}>
              {index + 1}
            </span>
          ))}
        </div>
        <div className={styles.foot}>
          <figcaption className={styles.caption}>{SEMESTER.caption}</figcaption>
          {/* The week under the pointer, by name; between weeks, how to play it. */}
          <p className={styles.readout} aria-hidden="true" data-shown={week !== null || undefined}>
            <span className={styles.readoutWeek}>
              {SEMESTER.weekLabel} {named + 1}
            </span>
            {shown?.beats.map((row) => (
              <span key={row} className={styles.readoutBeat} data-hue={RHYTHM[row]?.hue}>
                {RHYTHM[row]?.what}
              </span>
            ))}
          </p>
          {moving && (
            <p className={styles.hint} aria-hidden="true" data-hidden={week !== null || undefined}>
              {touch ? SEMESTER.hint.touch : SEMESTER.hint.pointer}
            </p>
          )}
        </div>
      </figure>

      {/* Four-up steps, as on main: the number and the beat, when it is, then what happens. */}
      <ol className={`${lui.steps} ${styles.steps}`} data-week={week !== null || undefined}>
        {RHYTHM.map((step, row) => (
          <li
            key={step.what}
            className={`${lui.step} ${styles.beat}`}
            data-hue={step.hue}
            data-later={step.later || undefined}
            data-lit={(week !== null && WEEKS[week]?.beats.includes(row)) || undefined}
            data-reveal="rise"
            style={after(row * 90)}
            onPointerEnter={step.later ? undefined : () => setBeat(row)}
            onPointerLeave={step.later ? undefined : () => setBeat(null)}
          >
            <div className={lui.stepHead}>
              <span className={lui.badge} aria-hidden="true">
                {stepNumber(row)}
              </span>
              <h3 className={lui.stepTitle}>{step.what}</h3>
            </div>
            <p className={styles.when}>{step.later ? SEMESTER.later : step.when}</p>
            <p className={lui.stepText}>
              {step.detail}
              {row === TRIP_ROW && (
                <>
                  {' '}
                  {FUND_NOTE.text}{' '}
                  <Link className={ui.textLink} to={FUND_NOTE.link.href}>
                    {FUND_NOTE.link.label}
                  </Link>
                </>
              )}
            </p>
          </li>
        ))}
      </ol>
    </>
  )
}
