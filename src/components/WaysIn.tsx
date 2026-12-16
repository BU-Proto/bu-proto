import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { TRACKS, TRACKS_INTRO } from '../content/home'
import { boardCols, createLifeTile, type LifeStage, type LifeTile } from '../lib/lifeTile'
import { reducedMotion, useInView } from '../lib/useInView'
import ui from './ui.module.css'
import styles from './WaysIn.module.css'

/** Each way's game of life: its word, spelled in cells, held, then let go by the rules. */
const STAGES: readonly LifeStage[] = ['start', 'build', 'launch']
/** The widest word's board, which every row's offers start past, so they don't move between rows. */
const WIDEST = Math.max(...STAGES.map(boardCols))

/** The line's endings in turn, a way at a time: Start, Build, Launch, then each one's next. */
const SEQUENCE = Array.from({ length: Math.max(...TRACKS.map((track) => track.feelings.length)) }, (_, round) =>
  TRACKS.flatMap((track, way) => (track.feelings[round] ? [{ way, text: track.feelings[round] }] : [])),
).flat()

/** How long each ending holds before the next. */
const HOLD_MS = 3400
/** How long a click keeps the line on the way it chose. */
const TAP_HOLD_MS = 7000
/** The glyphs an ending decodes through, and how fast its letters land. */
const DECODE_GLYPHS = ".,:;'-~=+<>*xo%#@"
const LETTER_MS = 26
/** How fast an open row's words build, a letter at a time, and when each starts after it opens. */
const BUILD_MS = 8
const BUILD_AFTER = { who: 160, offer: 300, step: 110 }

/**
 * How small the pin may be set to hold all of it on a short screen: the line, the words under it
 * and the rows. Past this it holds just the rows.
 */
const FIT_MIN = 0.6
/** Room left above and below the pin, together, when it's been made smaller to fit. */
const FIT_AIR = 28
/** The room the pin holds for, in screens: 55svh a way, three ways (WaysIn.module.css, .room). */
const ROOM_SCREENS = 0.55 * 3

/** Gives every row's body the room the tallest one needs at this width, so every open row is one height. */
function level(list: HTMLElement) {
  list.style.setProperty('--content-h', '0px')
  const bodies = [...list.querySelectorAll<HTMLElement>(`.${styles.content}`)]
  list.style.setProperty('--content-h', `${Math.max(0, ...bodies.map((body) => body.offsetHeight))}px`)
}

/** The line's next ending from `at` on that's one of a way's, or `at` if it's that way's already. */
function nextFor(at: number, way: number): number {
  if (SEQUENCE[at]?.way === way) return at
  for (let k = 1; k <= SEQUENCE.length; k++) {
    const next = (at + k) % SEQUENCE.length
    if (SEQUENCE[next]?.way === way) return next
  }
  return at
}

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

/**
 * Words that build themselves once they're to be seen (their row open, the section on screen):
 * each letter lands left to right, a few loose glyphs running ahead of it, after `delay`. A hidden twin holds the finished line's shape so
 * nothing around it moves while it builds; screen readers get the words as they are.
 */
function Built({ text, play, delay }: { text: string; play: boolean; delay: number }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (reducedMotion()) {
      node.textContent = text
      return
    }
    if (!play) {
      node.textContent = ''
      return
    }
    const start = performance.now() + delay
    const frame = { id: 0 }
    const tick = (now: number) => {
      const landed = Math.floor((now - start) / BUILD_MS)
      if (landed >= text.length) {
        node.textContent = text
        return
      }
      let shown = ''
      for (let i = 0; i < text.length && i < landed + 5; i++) {
        const char = text[i]!
        shown += i < landed || char === ' ' ? char : landed < 0 ? '' : DECODE_GLYPHS[Math.floor(Math.random() * DECODE_GLYPHS.length)]
      }
      node.textContent = shown
      frame.id = requestAnimationFrame(tick)
    }
    frame.id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.id)
  }, [text, play, delay])

  return (
    <span className={styles.built}>
      <span className={styles.twin} aria-hidden="true">
        {text}
      </span>
      <span ref={ref} className={styles.live} aria-hidden="true" />
      <span className={ui.srOnly}>{text}</span>
    </span>
  )
}

/**
 * A way's game of life (lib/lifeTile), in glyphs straight on the page where its name was, run only
 * while the row is open and on screen, and started over from the word each time it opens. The
 * pointer leaves a light on it that fades of its own accord.
 */
function Life({ stage, open }: { stage: LifeStage; open: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tile = useRef<{ engine: LifeTile | null; open: boolean; sync: () => void }>({ engine: null, open, sync: () => undefined })

  useEffect(() => {
    const canvas = canvasRef.current
    const shared = tile.current
    if (!canvas) return
    const still = reducedMotion()
    const engine = createLifeTile(canvas, { stage, still })
    if (!engine) return
    const loop = { id: 0, onScreen: false }
    const tick = (now: number) => {
      loop.id = requestAnimationFrame(tick)
      engine.frame(now)
    }
    const sync = () => {
      const run = !still && loop.onScreen && shared.open && !document.hidden
      if (run && !loop.id) loop.id = requestAnimationFrame(tick)
      else if (!run && loop.id) {
        cancelAnimationFrame(loop.id)
        loop.id = 0
      }
    }
    shared.engine = engine
    shared.sync = sync
    const sizes = new ResizeObserver(() => {
      engine.resize()
      engine.frame(performance.now())
    })
    sizes.observe(canvas)
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(canvas)
    // A mouse lights the word as it passes; a finger, where it taps (a drag still scrolls).
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') engine.paint(event.offsetX, event.offsetY)
    }
    const down = (event: PointerEvent) => {
      if (event.pointerType === 'touch') engine.paint(event.offsetX, event.offsetY)
    }
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerdown', down)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(loop.id)
      sizes.disconnect()
      screen.disconnect()
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerdown', down)
      document.removeEventListener('visibilitychange', sync)
      shared.engine = null
      shared.sync = () => undefined
    }
  }, [stage])

  useEffect(() => {
    const current = tile.current
    current.open = open
    if (open && current.engine) {
      current.engine.restart()
      current.engine.frame(performance.now())
    }
    current.sync()
  }, [open])

  return (
    <div className={styles.field} aria-hidden="true">
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  )
}

/**
 * The three ways in, led by how it feels to be each one: "For anyone who…" and an ending that
 * decodes into place, in turn from each way. Under it the ways are three rows of large type, and
 * the one the line is on unfolds: its name gives way to its game of life, in the field's glyphs on
 * the page itself, where the cells spell the name (lib/lifeTile), so it's said once; beside the word
 * what the way gets, numbered, and under it who it's for build themselves a letter at a time, and a
 * line along the row's foot runs down the time till the next. Every open row is the same height and
 * they fold and unfold together, so the page under them stays put.
 *
 * Scrolling down, the section holds the screen for a stretch, and the rows open in turn as it goes
 * (Start, then Build, then Launch) before the page carries on; left there, the line keeps turning
 * on its own. Clicking a row or tabbing to it opens it and holds the line there for a while.
 * Screen readers get the line's still ending and each row as a button that opens it.
 */
export function WaysIn() {
  const [ref, inView] = useInView<HTMLElement>('0px 0px -15% 0px', 0, true)
  const [step, setStep] = useState(0)
  const [held, setHeld] = useState<number | null>(null)
  const [moving] = useState(() => typeof window !== 'undefined' && !reducedMotion())
  // The rows follow the line as it turns; without motion, the open one is the one last chosen
  // (by the scroll, or a click).
  const [chosen, setChosen] = useState(0)
  // Bumped when the scroll brings the rows round to a way, so the line holds there a full turn.
  const [beat, setBeat] = useState(0)
  const current = SEQUENCE[step] ?? SEQUENCE[0]!
  const way = current.way
  const open = moving ? way : chosen
  const tapTimer = useRef(0)
  const listRef = useRef<HTMLOListElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const roomRef = useRef<HTMLDivElement>(null)

  // Every open row is to be one height, so the page under them stays put as they take turns: each
  // row's body takes the room the tallest one needs at this width.
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const fit = () => level(list)
    const sizes = new ResizeObserver(fit)
    sizes.observe(list, { box: 'content-box' })
    void document.fonts?.ready.then(fit, () => undefined)
    return () => sizes.disconnect()
  }, [])

  // The endings take turns while the section is on screen and nothing is holding the line.
  useEffect(() => {
    if (!moving || !inView || held !== null) return
    const timer = window.setInterval(() => setStep((at) => (at + 1) % SEQUENCE.length), HOLD_MS)
    return () => window.clearInterval(timer)
  }, [moving, inView, held, beat])

  // The scroll: the header and rows (the pin) hold the screen while the page scrolls through the
  // room after them, a third of it to each way. The pin is held centred under the bar, the line and
  // its changing ending in view with the rows; on a short screen all of it is set smaller (--fit)
  // until it fits, and only past FIT_MIN is it held with just its rows under the bar.
  useEffect(() => {
    const section = ref.current
    const pin = pinRef.current
    const room = roomRef.current
    const list = listRef.current
    if (!section || !pin || !room || !list) return
    const at = { top: 0, pad: 0, key: -2, rowsOnly: false }
    const read = () => {
      const traveled = at.top - (section.getBoundingClientRect().top + at.pad)
      const span = room.offsetHeight
      // Held with only its rows on screen, the line above them fades, so none of it sits under the bar.
      section.toggleAttribute('data-rows-only', at.rowsOnly && traveled >= 0 && traveled < span + 1)
      const key = traveled < 0 || traveled >= span ? -1 : Math.min(2, Math.floor((traveled / span) * 3))
      if (key === at.key) return
      at.key = key
      if (key < 0) return
      setChosen(key)
      if (!moving) return
      setHeld(null)
      setStep((now) => nextFor(now, key))
      setBeat((n) => n + 1)
    }
    // The screen the pin is sized for: its smallest height (a phone's with its address bar showing,
    // read off the room, which is ROOM_SCREENS of it), so it isn't resized as that bar comes and goes.
    const sizedFor = { key: '' }
    const screenRoom = () =>
      Math.min(window.innerHeight, room.offsetHeight / ROOM_SCREENS || window.innerHeight) - (parseFloat(getComputedStyle(pin).scrollMarginTop) || 0) - 10
    // Sets the pin's size for this screen: full size, then smaller by what it's over, a few times
    // over (lines rewrap as they shrink), every open row levelled again each time.
    const fit = () => {
      const screen = screenRoom()
      sizedFor.key = `${window.innerWidth}:${Math.round(screen)}`
      const space = screen - FIT_AIR
      let scale = 1
      section.style.setProperty('--fit', '1')
      level(list)
      for (let pass = 0; pass < 6 && pin.offsetHeight > space && scale > FIT_MIN; pass++) {
        scale = Math.max(FIT_MIN, (scale * space) / pin.offsetHeight - 0.01)
        section.style.setProperty('--fit', scale.toFixed(3))
        level(list)
      }
    }
    const place = () => {
      const bar = parseFloat(getComputedStyle(pin).scrollMarginTop) || 0
      const height = pin.offsetHeight
      const head = list.getBoundingClientRect().top - pin.getBoundingClientRect().top
      const space = window.innerHeight - bar - 10
      const top = height <= space ? bar + (space - height) / 2 : height - head <= space ? bar - head : window.innerHeight - 10 - height
      at.top = Math.round(top)
      at.rowsOnly = height > space && height - head <= space
      at.pad = parseFloat(getComputedStyle(section).paddingTop) || 0
      section.style.setProperty('--pin-top', `${at.top}px`)
      read()
    }
    // Read only while the section is within half a screen of being seen: elsewhere a scroll
    // changes nothing in it, and reading where it is would make the page lay itself out mid-frame.
    const near = { on: false }
    const watch = new IntersectionObserver(
      ([entry]) => {
        near.on = entry?.isIntersecting ?? false
        read()
      },
      { rootMargin: '50% 0px' },
    )
    watch.observe(section)
    const frame = { id: 0 }
    const onScroll = () => {
      if (frame.id || !near.on) return
      frame.id = requestAnimationFrame(() => {
        frame.id = 0
        read()
      })
    }
    // Sized again when the screen changes and once the type is in; placed again whenever the pin
    // changes size.
    const refit = () => {
      fit()
      place()
    }
    const resized = () => {
      if (`${window.innerWidth}:${Math.round(screenRoom())}` !== sizedFor.key) fit()
      place()
    }
    const sizes = new ResizeObserver(place)
    sizes.observe(pin)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', resized)
    refit()
    void document.fonts?.ready.then(refit, () => undefined)
    return () => {
      cancelAnimationFrame(frame.id)
      watch.disconnect()
      sizes.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', resized)
    }
  }, [moving, ref])

  useEffect(() => () => window.clearTimeout(tapTimer.current), [])

  /** Brings the line round to a way: that way's next ending, held there a while. */
  const hold = (index: number) => {
    setChosen(index)
    if (!moving) return
    setHeld(index)
    setStep((at) => nextFor(at, index))
  }

  return (
    <section ref={ref} className={styles.ways} data-in={inView || undefined} aria-labelledby="tracks">
      <div ref={pinRef} className={styles.pin}>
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
            <Built text={TRACKS_INTRO.lede} play={inView} delay={500} />
          </p>
        </header>

        <ol ref={listRef} className={styles.list}>
          {TRACKS.map((track, index) => {
            const isOpen = index === open
            const id = `way-${index + 1}`
            return (
              <li
                key={track.name}
                className={styles.way}
                data-hue={track.hue}
                data-stage={STAGES[index]}
                data-open={isOpen || undefined}
                data-reveal="rise"
                style={{ '--d': `${index * 110}ms` } as CSSProperties}
              >
                <h3 className={styles.rowHead}>
                  <button
                    type="button"
                    id={`${id}-name`}
                    className={styles.toggle}
                    aria-expanded={isOpen}
                    aria-controls={`${id}-body`}
                    onClick={() => {
                      hold(index)
                      window.clearTimeout(tapTimer.current)
                      if (moving) tapTimer.current = window.setTimeout(() => setHeld(null), TAP_HOLD_MS)
                    }}
                  >
                    <span className={styles.number} aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className={styles.name}>{track.name}</span>
                    <span className={styles.end} aria-hidden="true">
                      <span className={styles.tag}>{track.tag}</span>
                      <span className={styles.sign} />
                    </span>
                  </button>
                </h3>
                <div className={styles.body} id={`${id}-body`} role="region" aria-labelledby={`${id}-name`} inert={!isOpen}>
                  <div className={styles.inner}>
                    <div className={styles.content} style={{ '--board-cols': boardCols(STAGES[index] ?? 'start'), '--board-cols-max': WIDEST } as CSSProperties}>
                      <Life stage={STAGES[index] ?? 'start'} open={isOpen} />
                      {/* Under the word who it's for; beside it what it gets, numbered; each built in turn. */}
                      <p className={styles.who}>
                        <Built text={track.who} play={isOpen && inView} delay={BUILD_AFTER.who} />
                      </p>
                      <ul className={styles.offers}>
                        {track.offers.map((offer, at) => (
                          <li key={offer} className={styles.offer}>
                            <span className={styles.offerNumber}>
                              <Built text={String(at + 1).padStart(2, '0')} play={isOpen && inView} delay={BUILD_AFTER.offer + at * BUILD_AFTER.step} />
                            </span>
                            <span className={styles.offerText}>
                              <Built text={offer} play={isOpen && inView} delay={BUILD_AFTER.offer + at * BUILD_AFTER.step + 60} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
                {/* The time till the line moves on, run down along the open row's foot. */}
                {moving && isOpen && inView && held === null && (
                  <span key={`${step}-${beat}`} className={styles.timer} style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties} aria-hidden="true" />
                )}
              </li>
            )
          })}
        </ol>
      </div>
      {/* The scroll the pin holds the screen through, a third to each way. */}
      <div ref={roomRef} className={styles.room} aria-hidden="true" />
    </section>
  )
}
