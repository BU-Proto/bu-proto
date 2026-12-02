import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { TRACKS, TRACKS_INTRO } from '../content/home'
import type { Hue } from '../content/types'
import { createWayField, type WayField, type WayMode } from '../lib/wayField'
import { reducedMotion, useInView } from '../lib/useInView'
import ui from './ui.module.css'
import styles from './WaysIn.module.css'

/** Each way's patch of the field: Start sparks, Build writes, Launch rises. */
const MODES: readonly WayMode[] = ['spark', 'make', 'rise']

/** The line's endings in turn, a way at a time: Start, Build, Launch, then each one's next. */
const SEQUENCE = Array.from({ length: Math.max(...TRACKS.map((track) => track.feelings.length)) }, (_, round) =>
  TRACKS.flatMap((track, way) => (track.feelings[round] ? [{ way, text: track.feelings[round] }] : [])),
).flat()

/** How long each ending holds before the next. */
const HOLD_MS = 3400
/** How long a tap keeps the line on the way it chose, where there's no hover to hold it. */
const TAP_HOLD_MS = 7000
/** How long the pointer rests on a folded strip before it opens, so passing over one doesn't. */
const HOVER_MS = 140

/**
 * A phone, where the strips stack. There they open only when tapped: opening one by one as the line
 * turned would push everything under them up and down while it's being read.
 */
const STACKED = '(max-width: 860px)'
const watchStacked = (change: () => void) => {
  const query = window.matchMedia(STACKED)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}
const isStacked = () => window.matchMedia(STACKED).matches
/** The glyphs an ending decodes through, and how fast its letters land. */
const DECODE_GLYPHS = ".,:;'-~=+<>*xo%#@"
const LETTER_MS = 26

/**
 * The line's ending, decoding into place: each letter lands left to right out of loose glyphs.
 * One text node is rewritten in place, so React never re-renders for it.
 */
function Ending({ text, hue }: { text: string; hue: string }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (reducedMotion()) {
      node.textContent = text
      return
    }
    const start = performance.now()
    const frame = { id: 0 }
    const tick = (now: number) => {
      const landed = Math.floor((now - start) / LETTER_MS)
      let shown = ''
      for (let i = 0; i < text.length; i++) {
        const char = text[i]!
        if (i < landed || char === ' ') shown += char
        else if (i < landed + 6) shown += DECODE_GLYPHS[Math.floor(Math.random() * DECODE_GLYPHS.length)]
      }
      node.textContent = shown
      if (landed < text.length) frame.id = requestAnimationFrame(tick)
    }
    frame.id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.id)
  }, [text])

  return <span ref={ref} className={styles.ending} data-hue={hue} aria-hidden="true" />
}

/** A way's live patch of the field, run only while it's on screen. */
function WayArt({ mode, hue, on }: { mode: WayMode; hue: Hue; on: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const field = useRef<WayField | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const still = reducedMotion()
    const engine = createWayField(canvas, { mode, hue, still })
    if (!engine) return
    field.current = engine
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
    void document.fonts?.load(`16px ${getComputedStyle(canvas).fontFamily}`).then(
      () => engine.resize(),
      () => undefined,
    )
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(canvas)
    const card = canvas.closest('li')
    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      engine.pointer(event.clientX - box.left, event.clientY - box.top)
    }
    const leave = () => engine.pointer(null)
    card?.addEventListener('pointermove', move)
    card?.addEventListener('pointerleave', leave)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(loop.id)
      sizes.disconnect()
      screen.disconnect()
      card?.removeEventListener('pointermove', move)
      card?.removeEventListener('pointerleave', leave)
      document.removeEventListener('visibilitychange', sync)
      field.current = null
    }
  }, [mode, hue])

  useEffect(() => {
    field.current?.active(on)
  }, [on])

  return <canvas ref={canvasRef} className={styles.art} aria-hidden="true" />
}

/**
 * The three ways in, led by how it feels to be each one: "For anyone who…" and an ending that
 * decodes into place, in turn from each way. Under it the ways are three strips side by side, and
 * the one the line is on opens wide: its own live patch of the field, its name, who it's for and
 * what it gets, with a line along its foot running down the time till the next. The other two
 * fold to their number and their name, set up the strip. Resting the pointer on a strip, tapping
 * it or tabbing to it opens it and holds the line there. On a phone they stack, and one opens
 * downwards when it's tapped. Screen readers get the line's still ending and every way in full.
 */
export function WaysIn() {
  const [ref, inView] = useInView<HTMLElement>('0px 0px -15% 0px', 0, true)
  const [step, setStep] = useState(0)
  const [held, setHeld] = useState<number | null>(null)
  const [moving] = useState(() => typeof window !== 'undefined' && !reducedMotion())
  const stacked = useSyncExternalStore(watchStacked, isStacked, () => false)
  // The strips follow the line as it turns, side by side; stacked, or without motion, the way
  // that's open is the one last chosen.
  const [chosen, setChosen] = useState(0)
  const current = SEQUENCE[step] ?? SEQUENCE[0]!
  const way = current.way
  const follows = moving && !stacked
  const open = follows ? way : chosen
  const tapTimer = useRef(0)
  const hoverTimer = useRef(0)

  // The endings take turns while the section is on screen and nothing is holding the line.
  useEffect(() => {
    if (!moving || !inView || held !== null) return
    const timer = window.setInterval(() => setStep((at) => (at + 1) % SEQUENCE.length), HOLD_MS)
    return () => window.clearInterval(timer)
  }, [moving, inView, held])

  useEffect(
    () => () => {
      window.clearTimeout(tapTimer.current)
      window.clearTimeout(hoverTimer.current)
    },
    [],
  )

  /** Brings the line round to a way: that way's next ending, held while the pointer stays. */
  const hold = (index: number) => {
    setChosen(index)
    if (!moving) return
    setHeld(index)
    setStep((at) => {
      if (SEQUENCE[at]?.way === index) return at
      for (let k = 1; k <= SEQUENCE.length; k++) {
        const next = (at + k) % SEQUENCE.length
        if (SEQUENCE[next]?.way === index) return next
      }
      return at
    })
  }

  return (
    <section ref={ref} className={styles.ways} data-in={inView || undefined} aria-labelledby="tracks">
      <header className={styles.head}>
        <h2 id="tracks" className={styles.line} data-reveal="rise">
          <span className={styles.lead}>{TRACKS_INTRO.lead} </span>
          {moving ? (
            <>
              <Ending text={current.text} hue={TRACKS[way]?.hue ?? 'sky'} />
              <span className={ui.srOnly}>{TRACKS_INTRO.still}</span>
            </>
          ) : (
            <span className={styles.ending} data-hue="sky">
              {TRACKS_INTRO.still}
            </span>
          )}
        </h2>
        <p className={styles.lede} data-reveal="rise" style={{ '--d': '160ms' } as CSSProperties}>
          {TRACKS_INTRO.lede}
        </p>
      </header>

      <ol className={styles.list}>
        {TRACKS.map((track, index) => {
          const isOpen = index === open
          return (
            <li
              key={track.name}
              className={styles.way}
              data-hue={track.hue}
              data-open={isOpen || undefined}
              data-reveal="rise"
              style={{ '--d': `${index * 110}ms` } as CSSProperties}
              onPointerEnter={(event) => {
                if (event.pointerType !== 'mouse') return
                window.clearTimeout(hoverTimer.current)
                hoverTimer.current = window.setTimeout(() => hold(index), isOpen ? 0 : HOVER_MS)
              }}
              onPointerLeave={(event) => {
                if (event.pointerType !== 'mouse') return
                window.clearTimeout(hoverTimer.current)
                setHeld(null)
              }}
              onClick={() => {
                hold(index)
                window.clearTimeout(tapTimer.current)
                if (moving) tapTimer.current = window.setTimeout(() => setHeld(null), TAP_HOLD_MS)
              }}
            >
              {/* A key's way in: the strip opens as its button takes focus. */}
              <button
                type="button"
                className={styles.pick}
                aria-pressed={isOpen}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible')) hold(index)
                }}
                onBlur={() => setHeld(null)}
              >
                {TRACKS_INTRO.show(track.name)}
              </button>
              {/* Folded: its number and its name, up the strip. */}
              <div className={styles.tab} aria-hidden="true">
                <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span>
                <span className={styles.spine}>{track.name}</span>
              </div>
              <div className={styles.body}>
                <div className={styles.inner}>
                  <div className={styles.artBox}>
                    <WayArt mode={MODES[index] ?? 'spark'} hue={track.hue} on={isOpen} />
                  </div>
                  <div className={styles.words}>
                    <div className={styles.about}>
                      <h3 className={styles.name}>{track.name}</h3>
                      <p className={styles.who}>{track.who}</p>
                    </div>
                    <ul className={styles.offers}>
                      {track.offers.map((offer) => (
                        <li key={offer}>{offer}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
              {/* The time till the line moves on, run down along the open strip's foot. */}
              {follows && isOpen && inView && held === null && (
                <span key={step} className={styles.timer} style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties} aria-hidden="true" />
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
