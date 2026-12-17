import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link, useOutletContext } from 'react-router'
import type { Night } from '../content/home'
import { pageScrollTop, scrollPageTo } from '../lib/smoothScroll'
import type { LayoutOutlet } from './Layout'
import styles from './NightsScene.module.css'

/** Screens of scroll each line of the sum holds the screen for. */
const HOLD = 0.55
/** Where the scene is laid out whole and not held: when motion is to be reduced, and on a screen too short to hold it. */
const STILL = '(prefers-reduced-motion: reduce), (max-height: 500px)'
/** Where the field's picture comes up from and drains back to, as shares of the screen: the upper
    right, where the inner pages' pictures have their light. */
const SOURCE = { x: 0.86, y: 0.12 } as const
/** The share of a line's hold its picture takes to come up, and the share from which it drains. */
const RISE = 0.28
const FALL = 0.8
/** How much of its picture is up before a line is added. */
const SHOW = 0.45
/** The dawn at the page's end: where it comes up from, and how much of the ask is up the screen by the time it's whole. */
const DAWN_SOURCE = { x: 0.5, y: 1 } as const
const DAWN_RISE = 0.8
/** The first screen's picture drains as the band after it comes up: from when the band's top is
    this far down the screen (a share of its height), to gone when it is this far down. */
const DRAIN_FROM = 0.85
const DRAINED = 0.25

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (from: number, to: number, v: number) => {
  const t = clamp01((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** A line's number of the count: 01 / 05. */
const numbered = (index: number) => String(index + 1).padStart(2, '0')

/** The field's picture for a stretch of the scene: a thing's own, the page's own (null), or the dawn after it. */
type Picture = Night['shape'] | 'dawn' | null

interface NightsSceneProps {
  title: string
  /** The sum's first line, what the reader brings, and its last, what it adds up to. */
  start: string
  total: string
  nights: readonly Night[]
  /** The harbor band before the scene: as it comes up the screen the page's own picture drains away, and once it's gone the field takes the first thing's picture. Left out where the page drains its own picture (the landing's hero does): the scene then leaves the field alone until it's a screen away. */
  openingRef?: RefObject<HTMLElement | null>
  /** The harbor band after the scene: halfway down it, out of sight, the field turns to its dawn for the ask. */
  closingRef: RefObject<HTMLElement | null>
  /** The ask at the page's end: as it comes up the screen, the dawn comes up from the screen's foot. */
  askRef: RefObject<HTMLElement | null>
}

/**
 * What you get here, as a sum that adds up on one held screen on the live field. It opens on what
 * the reader brings; the page then scrolls through a hold for each thing Proto adds, and one for
 * the total. As each is added its line joins the sum, what it is and when is said under the sum,
 * and the field behind the whole page turns into that thing's picture: it comes up from the upper
 * right as the line arrives, drains back to empty sky as it goes, and the next comes up in its
 * place. For the total the field is the page's own picture again, the planet's edge along the
 * foot, under the finished sum. All of it is the scroll's doing, so it runs backward too. Before
 * the scene, the page's own picture drains toward the foot of the screen as the harbor band between
 * them comes up, so the change of picture is never seen however short that band is. After
 * the scene the field is left there until the harbor below covers the screen, where it turns to
 * its dawn (as the landing's does), and the dawn then comes up from the foot of the screen as the
 * ask at the page's end arrives. Under reduced motion nothing is held and the field is left
 * alone: the sum is simply set, whole, on harbor, each thing with what it is under it.
 */
export function NightsScene({ title, start, total, nights, openingRef, closingRef, askRef }: NightsSceneProps) {
  const { setFieldShape, setFieldReveal } = useOutletContext<LayoutOutlet>()
  const ref = useRef<HTMLElement>(null)
  const [still, setStill] = useState(() => typeof window === 'undefined' || window.matchMedia(STILL).matches)
  useEffect(() => {
    const query = window.matchMedia(STILL)
    const sync = () => setStill(query.matches)
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  /** The line the screen is on (the things in turn, then the total), and whether it has been added. */
  const [at, setAt] = useState({ line: 0, added: false })
  /** One hold for each thing, and one for the total. */
  const lines = nights.length + 1

  useEffect(() => {
    // Where the scene and the closing band's middle are down the page and how big the screen is,
    // read only when they may have changed, so a scroll is a sum and not a read of the layout.
    const page = { top: 0, hold: 0, opening: -Infinity, closing: Infinity, ask: Infinity, vw: 0, vh: 0, stale: true, frame: 0, scrolled: false, assert: 0 }
    const last: { picture: Picture | undefined; reveal: string; line: number; added: boolean } = { picture: undefined, reveal: '', line: 0, added: false }

    const run = () => {
      page.frame = 0
      const scene = ref.current
      if (!scene) return
      if (page.stale) {
        page.top = scene.getBoundingClientRect().top + window.scrollY
        // A line's hold, from the track the stylesheet gives the scene (its height less the held
        // screen's), so the two always agree and a phone's toolbar coming and going can't change it.
        const stage = scene.firstElementChild as HTMLElement | null
        page.hold = stage ? (scene.offsetHeight - stage.offsetHeight) / lines : 0
        page.vw = window.innerWidth
        page.vh = window.innerHeight
        const opening = openingRef?.current?.getBoundingClientRect()
        page.opening = opening ? opening.top + window.scrollY : -Infinity
        const closing = closingRef.current?.getBoundingClientRect()
        page.closing = closing ? closing.top + window.scrollY + closing.height / 2 : Infinity
        const ask = askRef.current?.getBoundingClientRect()
        page.ask = ask ? ask.top + window.scrollY : Infinity
        page.stale = false
      }
      const scroll = pageScrollTop()
      const y = scroll - page.top
      const dawn = page.closing - scroll < page.vh / 2

      // Nothing held: the field keeps the page's own picture over the sum, then its dawn.
      if (still) {
        const picture = dawn ? 'dawn' : null
        if (picture !== last.picture) setFieldShape((last.picture = picture))
        return
      }

      // With no opening band, nothing is the scene's until it's within a screen of coming up: the
      // page above has the field, so hand its picture back once on the way up and touch nothing
      // more. The page above is still on the screen then, holding the field down to its night
      // itself (the landing's hero), so what's shown of the field is left as it is.
      if (!openingRef && y < -page.vh && !dawn) {
        if (last.picture !== undefined || last.reveal) {
          setFieldShape(null)
          last.picture = undefined
          last.reveal = ''
        }
        return
      }

      const hold = page.hold || HOLD * page.vh
      let picture: Picture = null
      let level = 1
      let line = last.line
      let added = false
      // Where the picture comes up from: the upper right, or for the dawn the foot of the screen.
      let source: { x: number; y: number } = SOURCE
      if (dawn) {
        picture = 'dawn'
        line = lines - 1
        added = true
        // The dawn rises with the ask: nothing of it while the ask is still under the screen,
        // all of it by the time the ask has most of the screen.
        level = smooth(0, DAWN_RISE, (scroll + page.vh - page.ask) / page.vh)
        source = DAWN_SOURCE
      } else if ((page.opening - scroll) / page.vh > DRAINED) {
        // The page's own picture, the planet's edge, going out toward the foot of the screen as
        // the first harbor band comes up it: whole with the band still under the screen, gone
        // well before the band reaches the top.
        level = smooth(DRAINED, DRAIN_FROM, (page.opening - scroll) / page.vh)
        source = DAWN_SOURCE
      } else {
        // The first picture is gone: from here on the field is the scene's.
        line = Math.min(lines - 1, Math.max(0, Math.floor(y / hold)))
        const t = clamp01((y - line * hold) / hold)
        // The first comes up as the scene comes up the screen, or, straight under a page that is
        // still leaving the screen, once the scene has it to itself; the last stays up as it leaves.
        const rise = line === 0 && openingRef ? smooth(0.15, 1, (y + page.vh) / page.vh) : smooth(0, RISE, t)
        const fall = line === lines - 1 ? 1 : 1 - smooth(FALL, 1, t)
        level = rise * fall
        // The total stands on the page's own picture.
        picture = line < nights.length ? nights[line]!.shape : null
        // By the rise alone: a line stays in once its picture has come up, also while it drains.
        added = rise > SHOW && y > -0.4 * page.vh
      }

      if (picture !== last.picture) setFieldShape((last.picture = picture))
      // Only when it changes, so the field isn't asked to redraw for a scroll that changed nothing.
      const reveal = level >= 0.999 ? null : { level, x: page.vw * source.x, y: page.vh * source.y }
      const key = reveal ? `${reveal.level.toFixed(4)},${Math.round(reveal.x)},${Math.round(reveal.y)}` : ''
      // The page above lets go of the field a frame or two after it leaves the screen, which is as
      // the scene comes up into its place and before its first picture is up: through there, say
      // what's shown of the field again for a few frames after each scroll, so the last word on it
      // is the scene's.
      if (page.scrolled && !openingRef && !dawn && line === 0 && y < hold * RISE) page.assert = 24
      page.scrolled = false
      if (key !== last.reveal || page.assert > 0) {
        last.reveal = key
        setFieldReveal(reveal)
      }
      if (page.assert > 0) {
        page.assert--
        schedule()
      }
      if (line !== last.line || added !== last.added) {
        last.line = line
        last.added = added
        setAt({ line, added })
      }
    }

    const schedule = () => {
      if (!page.frame) page.frame = requestAnimationFrame(run)
    }
    const remeasure = () => {
      page.stale = true
      schedule()
    }
    const sizes = new ResizeObserver(remeasure)
    if (ref.current) sizes.observe(ref.current)
    if (openingRef?.current) sizes.observe(openingRef.current)
    if (closingRef.current) sizes.observe(closingRef.current)
    if (askRef.current) sizes.observe(askRef.current)
    // The page above can grow (fonts, data) without either of them changing size.
    sizes.observe(document.body)
    run()
    const onScroll = () => {
      page.scrolled = true
      schedule()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', remeasure)
    return () => {
      cancelAnimationFrame(page.frame)
      sizes.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', remeasure)
      setFieldShape(null)
      setFieldReveal(null)
    }
  }, [still, nights, lines, openingRef, closingRef, askRef, setFieldShape, setFieldReveal])

  /** How many of the sum's lines are in (the reader's own always is), and whether it's whole. */
  const inSum = still ? lines : at.line + (at.added ? 1 : 0)
  const whole = inSum >= lines
  /** The thing being added now, whose note shows: none once the sum is whole. */
  const now = !still && at.added && at.line < nights.length ? at.line : null
  /** Takes the page to the middle of a thing's hold: what focusing its note does, so a keyboard reaches every one. */
  const toHold = (index: number) => {
    const scene = ref.current
    const stage = scene?.firstElementChild as HTMLElement | null | undefined
    if (!scene || !stage || still || now === index) return
    const hold = (scene.offsetHeight - stage.offsetHeight) / lines
    scrollPageTo(scene.getBoundingClientRect().top + window.scrollY + (index + 0.5) * hold, { instant: true })
  }

  return (
    <section
      ref={ref}
      className={styles.scene}
      data-still={still || undefined}
      data-field-cover={still ? '' : undefined}
      style={{ '--lines': lines, '--hold': HOLD } as CSSProperties}
      aria-labelledby="nights"
    >
      <div className={styles.stage}>
        <header className={styles.head}>
          <h2 id="nights" className={styles.title}>
            {title}
          </h2>
          {!still && (
            <p className={styles.count} aria-hidden="true">
              <span data-hue={nights[Math.min(at.line, nights.length - 1)]!.hue}>{numbered(at.line)}</span> / {numbered(lines - 1)}
            </p>
          )}
        </header>

        {/* The sum, read out as one line of words and signs. Each thing's own words are in its
            note below. */}
        <ol className={styles.sum} data-whole={whole || undefined}>
          <li className={styles.term} data-in="">
            <span className={styles.sign} aria-hidden="true" />
            <span data-fog-clear>{start}</span>
          </li>
          {nights.map((night, index) => (
            <li key={night.what} className={styles.term} data-hue={night.hue} data-in={index < inSum || undefined} data-now={now === index || undefined}>
              <span className={styles.sign}>+</span>
              <span data-fog-clear>{night.what}</span>
            </li>
          ))}
          <li className={`${styles.term} ${styles.total}`} data-in={whole || undefined}>
            <span className={styles.sign}>=</span>
            <span data-fog-clear>{total}</span>
          </li>
        </ol>

        {/* What the thing being added is: when, a line, and the way to it. One place, one showing. */}
        <ul className={styles.notes}>
          {nights.map((night, index) => {
            const on = still || now === index
            return (
              <li key={night.what} className={styles.note} data-hue={night.hue} data-on={on || undefined} onFocus={(event) => event.relatedTarget && toHold(index)}>
                <h3 className={styles.noteName}>{night.what}</h3>
                <p className={styles.when}>{night.when}</p>
                <p className={styles.line} data-fog-clear={on ? '' : undefined}>
                  {night.line}
                </p>
                <Link className={styles.where} to={night.where.href}>
                  {night.where.label}
                  <span className={styles.arrow} aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>

        {/* Which line the screen is on: a cell each, the one it's on in its colour. */}
        {!still && (
          <p className={styles.cells} aria-hidden="true">
            {nights.map((night, index) => (
              <span key={night.what} className={styles.cell} data-hue={night.hue} data-on={at.line === index || undefined} />
            ))}
            <span className={styles.cell} data-on={at.line === lines - 1 || undefined} />
          </p>
        )}
      </div>
    </section>
  )
}
