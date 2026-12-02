import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EVENT_RAIL, KIND_HUE } from '../content/events'
import { FitPicture } from './FitPicture'
import { createCoverDecode, type CoverDecode } from '../lib/coverDecode'
import { dateParts, daysUntil, monthsBetween } from '../lib/dates'
import { createEventRail, type RailNight, type RailThread, type RailView } from '../lib/eventRail'
import { eventPath } from '../lib/paths'
import { reducedMotion } from '../lib/useInView'
import { RevealWords } from './motion/RevealWords'
import ui from './ui.module.css'
import styles from './EventRail.module.css'

/** Each size of night, by its glyph from the trail: small ○, medium >, big _. */
const HUE_GLYPH = { sky: '○', iris: '>', rose: '_' } as const

const LUMA_UPLOADS = 'https://images.lumacdn.com/uploads/'

/** Imported covers stay on Luma's servers; its CDN sends them at the size they're shown. */
function coverUrl(photo: string) {
  if (!photo.startsWith(LUMA_UPLOADS)) return photo
  return `https://images.lumacdn.com/cdn-cgi/image/format=auto,width=800,quality=80/uploads/${photo.slice(LUMA_UPLOADS.length)}`
}

const byDate = (a: ProtoEvent, b: ProtoEvent) => a.date.localeCompare(b.date) || a.id - b.id

/**
 * Up (-1) or down (1): cards take turns above and below the line, the next night's empty place
 * above it, so its thread comes down through open space.
 */
const sideOf = (index: number, featured: number) => (Math.abs((index - Math.max(0, featured)) % 2) === 1 ? 1 : -1)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** A mouse drag this far is a drag, not a click. */
const DRAG_PX = 5

/** Where everything sits on the rail, worked out from the stage's size (see measure). */
interface Layout {
  width: number
  railY: number
  card: number
  xs: number[]
  now: number
  end: number
  weeks: number[]
  nights: RailNight[]
  /** The next night's thread: which night, and where it leaves the panel, across the stage. */
  thread: { index: number; from: number } | null
}

/**
 * Where the row sits with a night a little left of the middle (as far as the row allows); the
 * next night right under its panel's date, so its thread hangs straight.
 */
const stopFor = (layout: Layout, index: number) =>
  clamp(layout.xs[index]! - (layout.thread?.index === index ? layout.thread.from : layout.width * 0.42), 0, Math.max(0, layout.end - layout.width))

/**
 * A night's cover: its photo (whole, if it's a flyer of another shape: see FitPicture), or its
 * kind's glyph when there's none, decoding in as it arrives.
 */
function Cover({ night, play }: { night: ProtoEvent; play: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const decode = useRef<CoverDecode | null>(null)
  const [broken, setBroken] = useState(false)
  const hue = KIND_HUE[night.kind]

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || reducedMotion()) return
    decode.current = createCoverDecode(canvas, 'left')
    decode.current?.cover()
    return () => {
      decode.current?.stop()
      decode.current = null
    }
  }, [])

  useEffect(() => {
    if (play) decode.current?.play(0)
  }, [play])

  return (
    <div className={styles.cover}>
      {night.photo && !broken ? (
        <FitPicture src={coverUrl(night.photo)} alt="" onError={() => setBroken(true)} />
      ) : (
        <span className={styles.coverGlyph} aria-hidden="true">
          {HUE_GLYPH[hue]}
        </span>
      )}
      <canvas ref={canvasRef} className={styles.decode} aria-hidden="true" />
    </div>
  )
}

/**
 * Proto's nights on one line through the semester: a rail in the field's glyphs (lib/eventRail),
 * today marked on it in white, each night's card hung above or below it at its date. The next night
 * is `next`, a panel of its own over the rail, and has no card on it: a thread runs down from the
 * panel's date (whatever in it is marked data-thread-from) to its place on the line instead. The
 * rail scrolls sideways under your own hand: a swipe or a trackpad, a drag with the mouse, the
 * arrows, or a night's date in the strip under it, which takes you straight to it. It opens on the
 * next night, and the page's own scroll goes on past it as usual.
 */
export function EventRail({ events, next, nextId }: { events: readonly ProtoEvent[]; next?: ReactNode; nextId?: number }) {
  const slotRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const lit = useRef<number | null>(null)
  const tie = useRef({ lit: false })
  // Someone has moved the rail themselves: from then on a resize leaves it where they put it.
  const moved = useRef(false)
  // The night a date or an arrow took the rail to: it stays the lit one until the rail is moved by hand.
  const picked = useRef<number | null>(null)
  const at = useRef<{ layout: Layout | null }>({ layout: null })
  const [shown, setShown] = useState<ReadonlySet<number>>(() => new Set())
  const [focus, setFocus] = useState(0)
  const [edges, setEdges] = useState({ start: true, end: false })
  const [layout, setLayout] = useState<{ today: number; end: number; months: { x: number; label: string }[] } | null>(null)
  const nights = useMemo(() => [...events].sort(byDate), [events])
  const months = useMemo(
    () => (nights.length ? monthsBetween(nights[0]!.date, nights[nights.length - 1]!.date) : []),
    [nights],
  )
  // The next night, in its panel over the rail; -1 when there's no panel for one.
  const featured = useMemo(() => (next && nextId !== undefined ? nights.findIndex((night) => night.id === nextId) : -1), [next, nextId, nights])
  // The night the rail opens on: that one, else the next on the calendar, or the last if they're all past.
  const opening = useMemo(() => {
    if (featured >= 0) return featured
    const upcoming = nights.findIndex((night) => daysUntil(night.date) >= 0)
    return upcoming < 0 ? Math.max(0, nights.length - 1) : upcoming
  }, [featured, nights])

  useEffect(() => {
    const stage = stageRef.current
    const scroller = scrollerRef.current
    const canvas = canvasRef.current
    const list = listRef.current
    if (!stage || !scroller || !canvas || !list || nights.length === 0) return
    const still = reducedMotion()
    const rail = createEventRail(canvas, { still })
    if (!rail) return
    const items = [...list.querySelectorAll<HTMLElement>('[data-night]')]
    const view: RailView = { offset: 0, railY: 0, start: 0, end: 0, now: 0, nights: [], weeks: [], lit: null, thread: null }
    const threadView: RailThread = { index: 0, from: 0, lit: false }
    const side = (index: number) => sideOf(index, featured)
    const revealed = new Set<number>()
    const state = { focus: -1, start: true, end: false }

    // The only layout reads: on a resize, never per frame.
    const measure = () => {
      const width = stage.clientWidth
      const height = stage.clientHeight
      if (!width || !height) return
      const phone = width < 700
      const stem = phone ? 22 : 30
      // Room at the top for the thread to leave the panel before the cards start.
      const lead = parseFloat(getComputedStyle(stage).paddingTop) || 0
      const inner = height - lead
      // The cards' size: as wide as the screen allows, and small enough that one above the line
      // and one below both fit the stage.
      const words = list.querySelector<HTMLElement>('[data-words]')?.offsetHeight ?? 120
      const half = (inner - 24) / 2 - stem
      const byWidth = phone ? width * 0.72 : clamp(width * 0.2, 240, 460)
      const card = clamp(Math.min(byWidth, (half - words) / 0.5625), 190, 460)
      stage.style.setProperty('--card-w', `${card}px`)
      const railY = lead + inner / 2
      // Where the thread leaves the panel: under its date, across the stage.
      const anchor = featured >= 0 ? slotRef.current?.querySelector<HTMLElement>('[data-thread-from]') : null
      const from = anchor ? anchor.getBoundingClientRect().left + anchor.offsetWidth / 2 - stage.getBoundingClientRect().left : null

      // Each night at its date, a little apart at least (cards alternate above and below the
      // line, so they can overlap halfway) and not too far apart across a long gap: on a phone
      // hardly more than the least, so the night after the next one shows beside its thread.
      const days = nights.map((night) => daysUntil(night.date))
      const perDay = card / 8
      const gap = card * 0.6
      const most = gap * (phone ? 1.3 : 2.6)
      const xs: number[] = []
      days.forEach((day, index) => {
        const previous = xs[index - 1]
        xs.push(previous === undefined ? Math.max(width * 0.1, 24) + card / 2 : previous + clamp((day - days[index - 1]!) * perDay, gap, most))
      })
      // Any day's place on the rail: between the nights in step with them, beyond them by the day.
      const place = (day: number) => {
        if (day <= days[0]!) return xs[0]! + (day - days[0]!) * perDay
        for (let index = 1; index < days.length; index++) {
          if (day <= days[index]!) {
            const span = days[index]! - days[index - 1]!
            return xs[index - 1]! + ((day - days[index - 1]!) / (span || 1)) * (xs[index]! - xs[index - 1]!)
          }
        }
        return xs[xs.length - 1]! + (day - days[days.length - 1]!) * perDay
      }
      const now = clamp(place(0), 0, xs[xs.length - 1]! + card)
      const end = Math.max(xs[xs.length - 1]! + card / 2 + Math.max(width * 0.1, 24), width)
      const weeks: number[] = []
      for (let day = -7 * Math.ceil((0 - days[0]! + 21) / 7); day <= days[days.length - 1]! + 21; day += 7) weeks.push(place(day))

      list.style.width = `${end}px`
      list.style.setProperty('--rail-y', `${railY}px`)
      items.forEach((item, index) => {
        item.style.left = `${xs[index]! - card / 2}px`
        item.style.top = side(index) < 0 ? `${railY - stem - item.offsetHeight}px` : `${railY + stem}px`
      })
      at.current.layout = {
        width,
        railY,
        card,
        xs,
        now,
        end,
        weeks,
        nights: nights.map((night, index) => ({
          x: xs[index]!,
          hue: KIND_HUE[night.kind],
          side: side(index),
          stem: stem - 4,
          past: days[index]! < 0,
        })),
        thread: featured >= 0 && from !== null ? { index: featured, from } : null,
      }
      setLayout({ today: now, end, months: months.map((month) => ({ x: place(daysUntil(month.iso)), label: month.label })) })
      rail.resize()
      // It opens with the next night right under its panel's date, so the thread hangs straight
      // down; with no panel, a third of the way in, today just behind it. It keeps there through a
      // resize until it's moved.
      if (!moved.current) {
        const thread = at.current.layout.thread
        scroller.scrollLeft = clamp(thread ? xs[thread.index]! - thread.from : xs[opening]! - width * 0.36, 0, end - width)
      }
    }

    const frame = (now: number) => {
      const layout = at.current.layout
      if (!layout) return
      const offset = scroller.scrollLeft
      view.offset = offset
      view.railY = layout.railY
      view.start = 0
      view.end = layout.end
      view.now = layout.now
      view.nights = layout.nights
      view.weeks = layout.weeks
      view.lit = lit.current
      if (layout.thread) {
        threadView.index = layout.thread.index
        threadView.from = layout.thread.from
        threadView.lit = tie.current.lit
        view.thread = threadView
      } else view.thread = null
      rail.frame(now, view)
      // Cards come in as the line draws itself out to them.
      const reach = rail.reached()
      if (reach && revealed.size < nights.length) {
        let grew = false
        layout.xs.forEach((x, index) => {
          if (!revealed.has(index) && x + layout.card / 2 >= reach.from && x - layout.card / 2 <= reach.to) {
            revealed.add(index)
            grew = true
          }
        })
        if (grew) setShown(new Set(revealed))
      }
      // The night nearest the focus is the one the strip lights and the arrows count from. The
      // focus sits a little left of the middle, and moves right as the row runs out, so the last
      // night can still be the one that's lit.
      const room = Math.max(1, layout.end - layout.width)
      const tail = clamp((offset - (room - layout.width * 0.5)) / (layout.width * 0.5), 0, 1)
      const middle = offset + layout.width * (0.42 + 0.43 * tail)
      let nearest = 0
      if (picked.current !== null) nearest = picked.current
      // Sitting where it opens, under the next night's panel: that's the night.
      else if (layout.thread && Math.abs(offset - stopFor(layout, layout.thread.index)) < 4) nearest = layout.thread.index
      else
        layout.xs.forEach((x, index) => {
          if (Math.abs(x - middle) < Math.abs(layout.xs[nearest]! - middle)) nearest = index
        })
      if (nearest !== state.focus) {
        state.focus = nearest
        setFocus(nearest)
      }
      const atStart = offset <= 2
      const atEnd = offset >= layout.end - layout.width - 2
      if (atStart !== state.start || atEnd !== state.end) {
        state.start = atStart
        state.end = atEnd
        setEdges({ start: atStart, end: atEnd })
      }
    }

    const loop = { id: 0, onScreen: false }
    const tick = (now: number) => {
      loop.id = requestAnimationFrame(tick)
      frame(now)
    }
    const sync = () => {
      const run = !still && loop.onScreen && !document.hidden
      if (run && !loop.id) loop.id = requestAnimationFrame(tick)
      else if (!run && loop.id) {
        cancelAnimationFrame(loop.id)
        loop.id = 0
      }
    }
    const sizes = new ResizeObserver(() => {
      measure()
      frame(performance.now())
    })
    sizes.observe(stage)
    if (slotRef.current) sizes.observe(slotRef.current)
    void document.fonts?.load(`16px ${getComputedStyle(canvas).fontFamily}`).then(
      () => {
        rail.resize()
        frame(performance.now())
      },
      () => undefined,
    )
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(stage)
    // It draws itself in once the stage is well up the screen.
    const arrival = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        rail.begin()
        arrival.disconnect()
        if (still) frame(performance.now())
      },
      { rootMargin: '0px 0px -25% 0px' },
    )
    arrival.observe(stage)
    // Without motion nothing runs every frame: the rail is drawn again as it's scrolled.
    const scrolled = () => {
      if (still) frame(performance.now())
    }
    scroller.addEventListener('scroll', scrolled, { passive: true })

    // A mouse drags the rail along; a drag that moved isn't a click on the card under it.
    const drag = { id: -1, x: 0, left: 0, moved: false }
    const handled = () => {
      moved.current = true
      picked.current = null
    }
    const down = (event: PointerEvent) => {
      handled()
      if (event.pointerType !== 'mouse' || event.button !== 0) return
      drag.id = event.pointerId
      drag.x = event.clientX
      drag.left = scroller.scrollLeft
      drag.moved = false
    }
    const move = (event: PointerEvent) => {
      if (event.pointerId !== drag.id) return
      const dx = event.clientX - drag.x
      if (!drag.moved && Math.abs(dx) > DRAG_PX) {
        drag.moved = true
        scroller.setPointerCapture(event.pointerId)
        scroller.dataset.dragging = ''
      }
      if (drag.moved) scroller.scrollLeft = drag.left - dx
    }
    const up = (event: PointerEvent) => {
      if (event.pointerId !== drag.id) return
      drag.id = -1
      delete scroller.dataset.dragging
      if (scroller.hasPointerCapture(event.pointerId)) scroller.releasePointerCapture(event.pointerId)
    }
    const click = (event: MouseEvent) => {
      if (!drag.moved) return
      drag.moved = false
      event.preventDefault()
      event.stopPropagation()
    }
    scroller.addEventListener('pointerdown', down)
    scroller.addEventListener('wheel', handled, { passive: true })
    scroller.addEventListener('pointermove', move)
    scroller.addEventListener('pointerup', up)
    scroller.addEventListener('pointercancel', up)
    scroller.addEventListener('click', click, true)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(loop.id)
      sizes.disconnect()
      screen.disconnect()
      arrival.disconnect()
      scroller.removeEventListener('scroll', scrolled)
      scroller.removeEventListener('pointerdown', down)
      scroller.removeEventListener('wheel', handled)
      scroller.removeEventListener('pointermove', move)
      scroller.removeEventListener('pointerup', up)
      scroller.removeEventListener('pointercancel', up)
      scroller.removeEventListener('click', click, true)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [nights, months, opening, featured])


  const go = (index: number) => {
    const scroller = scrollerRef.current
    const layout = at.current.layout
    if (!scroller || !layout || layout.xs[clamp(index, 0, nights.length - 1)] === undefined) return
    moved.current = true
    picked.current = clamp(index, 0, nights.length - 1)
    scroller.scrollTo({ left: stopFor(layout, clamp(index, 0, nights.length - 1)), behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  /**
   * An arrow: to the nearest night, back or on, whose stop is really somewhere else from where
   * the row is now, so a press always moves it (and nights that share a stop at either end of
   * the row are stepped over).
   */
  const step = (direction: -1 | 1) => {
    const scroller = scrollerRef.current
    const layout = at.current.layout
    if (!scroller || !layout) return
    moved.current = true
    const here = scroller.scrollLeft
    let best: number | null = null
    layout.xs.forEach((_, index) => {
      const stop = stopFor(layout, index)
      if (direction < 0 ? stop < here - 8 : stop > here + 8) {
        if (best === null || (direction < 0 ? stop > stopFor(layout, best) : stop < stopFor(layout, best))) best = index
      }
    })
    if (best !== null) go(best)
    else scroller.scrollTo({ left: direction < 0 ? 0 : layout.end - layout.width, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  const count = nights.length

  return (
    <section className={styles.section} aria-labelledby="event-rail">
      <header className={styles.head}>
        <div>
          <h2 id="event-rail" className={styles.title} data-reveal="words">
            <RevealWords text={EVENT_RAIL.title} />
          </h2>
          <p className={styles.lede} data-reveal="rise">
            {EVENT_RAIL.lede}
          </p>
        </div>
        <p className={styles.meta} data-reveal="rise">
          <span className={styles.count}>{String(count).padStart(2, '0')}</span>
          <Link className={ui.textLink} to="/events">
            {EVENT_RAIL.allEvents}
          </Link>
        </p>
      </header>

      {next && (
        // The next night, over the rail; the pointer on it lights the thread down to the line.
        <div
          ref={slotRef}
          className={styles.next}
          onPointerEnter={() => {
            tie.current.lit = true
          }}
          onPointerLeave={() => {
            tie.current.lit = false
          }}
        >
          {next}
        </div>
      )}

      {count === 0 ? (
        // With nothing on the calendar the panel says so, when there is one.
        !next && <p className={styles.empty}>{EVENT_RAIL.empty}</p>
      ) : (
        <>
          <div
            ref={stageRef}
            className={styles.stage}
            data-thread={featured >= 0 || undefined}
            data-start={edges.start || undefined}
            data-end={edges.end || undefined}
          >
            <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
            <div ref={scrollerRef} className={styles.scroller}>
              <ol ref={listRef} className={styles.list} style={layout ? ({ width: `${layout.end}px` } as CSSProperties) : undefined}>
                {layout && (
                  <li className={styles.today} style={{ left: `${layout.today}px` }} aria-hidden="true">
                    {EVENT_RAIL.today}
                  </li>
                )}
                {layout?.months
                  // A month that starts right at today gives its place to Today.
                  .filter((month) => Math.abs(month.x - layout.today) > 48 && month.x > 0 && month.x < layout.end)
                  .map((month) => (
                    <li key={month.label + month.x} className={styles.month} style={{ left: `${month.x}px` }} aria-hidden="true">
                      {month.label}
                    </li>
                  ))}
                {nights.map((night, index) => {
                  // The next night is in its panel already: here it's only its place on the line.
                  if (index === featured) return <li key={night.id} data-night className={styles.night} aria-hidden="true" />
                  const days = daysUntil(night.date)
                  const { month, day } = dateParts(night.date)
                  return (
                    <li
                      key={night.id}
                      data-night
                      className={styles.night}
                      data-hue={KIND_HUE[night.kind]}
                      data-side={sideOf(index, featured) > 0 ? 'below' : 'above'}
                      data-past={days < 0 || undefined}
                      data-shown={shown.has(index) || undefined}
                    >
                      <Link
                        className={styles.card}
                        to={eventPath(night)}
                        draggable={false}
                        onPointerEnter={() => {
                          lit.current = index
                        }}
                        onPointerLeave={() => {
                          if (lit.current === index) lit.current = null
                        }}
                        onFocus={(event) => {
                          lit.current = index
                          // Tabbing to a card brings it into view; a mouse press is left alone.
                          if (event.currentTarget.matches(':focus-visible')) go(index)
                        }}
                        onBlur={() => {
                          if (lit.current === index) lit.current = null
                        }}
                      >
                        <Cover night={night} play={shown.has(index)} />
                        <div className={styles.words} data-words>
                          <p className={styles.when}>
                            <span className={styles.date}>
                              {month} {day}
                            </span>
                            <span className={styles.kind}>{night.kind}</span>
                            <span className={styles.status} data-soon={(days >= 0 && days < 14) || undefined}>
                              {night.inviteOnly ? EVENT_RAIL.inviteOnly : EVENT_RAIL.when(days)}
                            </span>
                          </p>
                          <h3 className={styles.name}>{night.title}</h3>
                          <p className={styles.where}>{[night.time, night.place].filter(Boolean).join(' · ')}</p>
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ol>
            </div>
          </div>

          {/* Every night's date, in order, under the rail: each one takes the rail to it. */}
          <nav className={styles.dates} aria-label={EVENT_RAIL.datesLabel} data-reveal="rise">
            <ol className={styles.chips}>
              {nights.map((night, index) => {
                const { month, day } = dateParts(night.date)
                return (
                  <li key={night.id}>
                    <button
                      type="button"
                      className={styles.chip}
                      data-hue={KIND_HUE[night.kind]}
                      data-on={index === focus || undefined}
                      data-next={index === featured || undefined}
                      data-past={daysUntil(night.date) < 0 || undefined}
                      aria-label={`${month} ${day}: ${night.title}`}
                      onClick={() => go(index)}
                    >
                      <span className={styles.chipDot} aria-hidden="true" />
                      {month} {day}
                    </button>
                  </li>
                )
              })}
            </ol>
            <div className={styles.arrows}>
              <button type="button" className={styles.arrow} aria-label={EVENT_RAIL.earlier} disabled={edges.start} onClick={() => step(-1)}>
                ←
              </button>
              <button type="button" className={styles.arrow} aria-label={EVENT_RAIL.later} disabled={edges.end} onClick={() => step(1)}>
                →
              </button>
            </div>
          </nav>
        </>
      )}
    </section>
  )
}
