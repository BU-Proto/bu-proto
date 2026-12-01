import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EVENT_RAIL, KIND_HUE } from '../content/events'
import { createCoverDecode, type CoverDecode } from '../lib/coverDecode'
import { dateParts, daysUntil, monthsBetween } from '../lib/dates'
import { createEventRail, type RailNight, type RailView } from '../lib/eventRail'
import { eventPath } from '../lib/paths'
import { onFrame } from '../lib/smoothScroll'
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
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Where everything sits on the rail, worked out from the stage's size (see measure). */
interface Layout {
  width: number
  railY: number
  card: number
  xs: number[]
  now: number
  start: number
  end: number
  /** Where the slide starts (today a third of the way in) and how far the scroll carries it. */
  from: number
  travel: number
  weeks: number[]
  nights: RailNight[]
}

/** A night's cover: its photo, or its kind's glyph when there's none, decoding in as it arrives. */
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
        <img src={coverUrl(night.photo)} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />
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
 * today marked on it in mint, each night's card hung above or below it at its date. The section
 * holds the screen while the page scrolls, and the scroll slides the rail along, past nights dim
 * behind today and what's coming ahead. Each card opens its night's page. Under reduced motion
 * it's a row of cards to scroll sideways.
 */
export function EventRail({ events }: { events: readonly ProtoEvent[] }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const lit = useRef<number | null>(null)
  const [still] = useState(() => typeof window !== 'undefined' && reducedMotion())
  const [shown, setShown] = useState<ReadonlySet<number>>(() => new Set())
  const [layout, setLayout] = useState<{ today: number; months: { x: number; label: string }[] } | null>(null)
  const nights = useMemo(() => [...events].sort(byDate), [events])
  const months = useMemo(
    () => (nights.length ? monthsBetween(nights[0]!.date, nights[nights.length - 1]!.date) : []),
    [nights],
  )

  useEffect(() => {
    const track = trackRef.current
    const stage = stageRef.current
    const head = headRef.current
    const canvas = canvasRef.current
    const list = listRef.current
    if (still || !track || !stage || !head || !canvas || !list || nights.length === 0) return
    const rail = createEventRail(canvas, { still: false })
    if (!rail) return
    const items = [...list.querySelectorAll<HTMLElement>('[data-night]')]
    const at: { layout: Layout | null } = { layout: null }
    const view: RailView = { offset: 0, railY: 0, start: 0, end: 0, now: 0, nights: [], weeks: [], lit: null }
    const revealed = new Set<number>()

    // The only layout reads: on a resize, never per frame.
    const measure = () => {
      const width = stage.clientWidth
      const height = stage.clientHeight
      if (!width || !height) return
      const phone = width < 700
      const headBottom = head.offsetTop + head.offsetHeight
      const stem = phone ? 22 : 30
      // The cards' size: as wide as the screen allows, and small enough that one above the line
      // and one below both fit between the heading and the foot.
      const words = items[0]?.querySelector<HTMLElement>('[data-words]')?.offsetHeight ?? 120
      const half = (height - headBottom - 28) / 2 - stem
      const card = clamp(Math.min(phone ? width * 0.72 : clamp(width * 0.22, 240, 380), (half - words) / 0.5625), 190, 420)
      stage.style.setProperty('--card-w', `${card}px`)
      const railY = headBottom + 14 + (height - headBottom - 14) / 2

      // Each night at its date, a little apart at least (cards alternate above and below the
      // line, so they can overlap halfway) and not too far apart across a long gap.
      const days = nights.map((night) => daysUntil(night.date))
      const perDay = card / 8
      const gap = card * 0.6
      const xs: number[] = []
      days.forEach((day, index) => {
        const previous = xs[index - 1]
        xs.push(previous === undefined ? width * 0.12 + card / 2 : previous + clamp((day - days[index - 1]!) * perDay, gap, gap * 2.6))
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
      const now = place(0)
      const start = Math.min(xs[0]!, now) - card
      const end = Math.max(xs[xs.length - 1]!, now) + card + width * 0.22
      const from = clamp(now - width * 0.32, start, Math.max(start, end - width))
      const travel = Math.max(0, end - width - from)
      const weeks: number[] = []
      for (let day = -7 * Math.ceil((0 - days[0]! + 21) / 7); day <= days[days.length - 1]! + 21; day += 7) weeks.push(place(day))

      track.style.height = `${height + travel}px`
      items.forEach((item, index) => {
        const side = index % 2 ? 1 : -1
        item.style.left = `${xs[index]! - card / 2}px`
        item.style.top = side < 0 ? `${railY - stem - item.offsetHeight}px` : `${railY + stem}px`
      })
      at.layout = {
        width,
        railY,
        card,
        xs,
        now,
        start,
        end,
        from,
        travel,
        weeks,
        nights: nights.map((night, index) => ({
          x: xs[index]!,
          hue: KIND_HUE[night.kind],
          side: index % 2 ? 1 : -1,
          stem: stem - 4,
          past: days[index]! < 0,
        })),
      }
      setLayout({ today: now, months: months.map((month) => ({ x: place(daysUntil(month.iso)), label: month.label })) })
      rail.resize()
      list.style.setProperty('--rail-y', `${railY}px`)
    }

    // Every frame while it's on screen: the scroll slides the rail, and cards the line has drawn
    // itself past come in.
    const frame = (now: number) => {
      const layout = at.layout
      if (!layout) return
      const box = track.getBoundingClientRect()
      const through = layout.travel > 0 ? clamp(-box.top / layout.travel, 0, 1) : 0
      const offset = layout.from + through * layout.travel
      list.style.transform = `translate3d(${(-offset).toFixed(1)}px, 0, 0)`
      view.offset = offset
      view.railY = layout.railY
      view.start = layout.start
      view.end = layout.end
      view.now = layout.now
      view.nights = layout.nights
      view.weeks = layout.weeks
      view.lit = lit.current
      rail.frame(now, view)
      const drawn = rail.drawn()
      if (drawn >= 0 && revealed.size < nights.length) {
        let grew = false
        layout.xs.forEach((x, index) => {
          if (!revealed.has(index) && x - layout.card / 2 - offset <= drawn) {
            revealed.add(index)
            grew = true
          }
        })
        if (grew) setShown(new Set(revealed))
      }
    }

    const sizes = new ResizeObserver(() => {
      measure()
      frame(performance.now())
    })
    sizes.observe(stage)
    void document.fonts?.load(`16px ${getComputedStyle(canvas).fontFamily}`).then(
      () => {
        rail.resize()
        frame(performance.now())
      },
      () => undefined,
    )
    const loop = { stop: null as (() => void) | null, onScreen: false }
    const sync = () => {
      const run = loop.onScreen && !document.hidden
      if (run && !loop.stop) loop.stop = onFrame(frame)
      else if (!run && loop.stop) {
        loop.stop()
        loop.stop = null
      }
    }
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(track)
    // It draws itself in once the stage is well up the screen.
    const arrival = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        rail.begin()
        arrival.disconnect()
      },
      { rootMargin: '0px 0px -30% 0px' },
    )
    arrival.observe(stage)
    document.addEventListener('visibilitychange', sync)
    return () => {
      loop.stop?.()
      sizes.disconnect()
      screen.disconnect()
      arrival.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [still, nights, months])

  const count = nights.length

  return (
    <section className={styles.section} aria-labelledby="event-rail" data-still={still || undefined}>
      <div ref={trackRef} className={styles.track}>
        <div ref={stageRef} className={styles.stage}>
          <header ref={headRef} className={styles.head}>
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

          {count === 0 ? (
            <p className={styles.empty}>{EVENT_RAIL.empty}</p>
          ) : (
            <>
              <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
              <ol ref={listRef} className={styles.list}>
                {layout && (
                  <li className={styles.today} style={{ left: `${layout.today}px` } as CSSProperties} aria-hidden="true">
                    {EVENT_RAIL.today}
                  </li>
                )}
                {layout?.months
                  // A month that starts right at today gives its place to Today.
                  .filter((month) => Math.abs(month.x - layout.today) > 48)
                  .map((month) => (
                  <li key={month.label + month.x} className={styles.month} style={{ left: `${month.x}px` } as CSSProperties} aria-hidden="true">
                    {month.label}
                  </li>
                ))}
                {nights.map((night, index) => {
                  const days = daysUntil(night.date)
                  const { month, day } = dateParts(night.date)
                  const hue = KIND_HUE[night.kind]
                  return (
                    <li
                      key={night.id}
                      data-night
                      className={styles.night}
                      data-hue={hue}
                      data-side={index % 2 ? 'below' : 'above'}
                      data-past={days < 0 || undefined}
                      data-shown={still || shown.has(index) || undefined}
                    >
                      <Link
                        className={styles.card}
                        to={eventPath(night)}
                        onPointerEnter={() => {
                          lit.current = index
                        }}
                        onPointerLeave={() => {
                          if (lit.current === index) lit.current = null
                        }}
                        onFocus={() => {
                          lit.current = index
                        }}
                        onBlur={() => {
                          if (lit.current === index) lit.current = null
                        }}
                      >
                        <Cover night={night} play={still || shown.has(index)} />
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
            </>
          )}
        </div>
      </div>
    </section>
  )
}
