import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EVENT_LINE, KIND_HUE, NEXT_EVENT } from '../content/events'
import { dateParts, daysUntil, isoInDays, monthsBetween, startsAt } from '../lib/dates'
import { kindAddsInfo } from '../lib/events'
import { eventPath } from '../lib/paths'
import { reducedMotion, useInView } from '../lib/useInView'
import { useRsvp } from '../lib/useRsvp'
import { Countdown } from './Countdown'
import { FitPicture } from './FitPicture'
import { RevealWords } from './motion/RevealWords'
import { RsvpButton, RsvpForm } from './Rsvp'
import { SampleTag } from './SampleTag'
import lui from './landing.module.css'
import ui from './ui.module.css'
import styles from './EventLine.module.css'

/** Each size of night, by its glyph from the trail: small ○, medium >, big _. */
const HUE_GLYPH = { sky: '○', iris: '>', rose: '_' } as const

const LUMA_UPLOADS = 'https://images.lumacdn.com/uploads/'

/** Imported covers stay on Luma's servers; its CDN sends them at the size they're shown. */
function coverUrl(photo: string) {
  if (!photo.startsWith(LUMA_UPLOADS)) return photo
  return `https://images.lumacdn.com/cdn-cgi/image/format=auto,width=900,quality=80/uploads/${photo.slice(LUMA_UPLOADS.length)}`
}

const byDate = (a: ProtoEvent, b: ProtoEvent) => a.date.localeCompare(b.date) || a.id - b.id
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** How long the line rests on a night that's coming up before it moves on to the next (ms). */
const HOLD_MS = 6500
/** Days of line before the first night (or today) and after the last, so it runs off both edges. */
const LEAD_DAYS = 90
const TAIL_DAYS = 180
/** A swipe this far across, and well more across than down, moves the line a night. */
const SWIPE_PX = 44
/** A trackpad's sideways push this far does the same, once per push. */
const WHEEL_PX = 60
const WHEEL_REST_MS = 650

/** A part of a night that rises in after the one before it. */
const rise = (order: number) => ({ '--i': order }) as CSSProperties

/**
 * One night, as it stands over the line: how soon over it all, then the date large, and beside
 * it what it is, when and where, a line about it, the countdown if it's the next one and the RSVP;
 * its cover at the end if it has one. Every night is on the stage at once, stacked in one place, so the stage keeps the tallest
 * one's height; only the one the line is on shows.
 */
function Night({ night, on, next }: { night: ProtoEvent; on: boolean; next: boolean }) {
  const rsvp = useRsvp(night)
  const [broken, setBroken] = useState(false)
  const days = daysUntil(night.date)
  const { day, monthLong, weekdayLong } = dateParts(night.date)
  const kicker = next ? EVENT_LINE.next : night.inviteOnly && days >= 0 ? EVENT_LINE.inviteOnly : EVENT_LINE.when(days)

  return (
    <article className={styles.night} data-hue={KIND_HUE[night.kind]} data-on={on || undefined} inert={!on}>
      <p className={`${styles.kicker} ${styles.rise}`} style={rise(0)}>
        {kicker}
      </p>
      <div className={styles.lay}>
        <p className={`${styles.date} ${styles.rise}`} style={rise(1)}>
          <span className={styles.day}>{day}</span>
          <span className={styles.dateRest}>
            {monthLong}
            <br />
            {weekdayLong}
          </span>
        </p>
        <div className={styles.words}>
          <h3 className={`${styles.title} ${styles.rise}`} style={rise(2)}>
            <Link to={eventPath(night)}>{night.title}</Link>
            <SampleTag show={night.placeholder} />
          </h3>
          {/* Kind, time and place, set apart by space and tone rather than separators. */}
          <p className={`${styles.meta} ${styles.rise}`} style={rise(3)}>
            {kindAddsInfo(night.kind, night.title) && <span className={styles.kind}>{night.kind}</span>}
            <span>{night.time}</span>
            <span className={styles.place}>{night.place}</span>
          </p>
          {night.text && (
            <p className={`${styles.text} ${styles.rise}`} style={rise(4)}>
              {night.text}
            </p>
          )}
          {next && days >= 0 && (
            <div className={styles.rise} style={rise(5)}>
              <Countdown target={startsAt(night.date, night.time)} label={`${NEXT_EVENT.when(days)}, ${night.time}`} />
            </div>
          )}
          <div className={`${styles.actions} ${styles.rise}`} style={rise(6)}>
            {days >= 0 && <RsvpButton rsvp={rsvp} prominent />}
            <Link className={ui.textLink} to={eventPath(night)}>
              {NEXT_EVENT.details}
              <span className={ui.srOnly}> about {night.title}</span>
            </Link>
          </div>
          <RsvpForm rsvp={rsvp} className={styles.rsvpForm} />
        </div>
        {night.photo && !broken && (
          <div className={`${styles.photo} ${styles.rise}`} style={rise(3)}>
            <FitPicture src={coverUrl(night.photo)} alt="" onError={() => setBroken(true)} />
          </div>
        )}
      </div>
    </article>
  )
}

/**
 * Proto's nights on one line through the semester. The line runs edge to edge, weeks ticked off
 * along it, the months under it, today marked in white and each night a glyph in its colour. The
 * line slides to one night at a time and that night rises off it: a stem grows up out of its
 * place on the line, and the night stands at the top of it in type, with no card. It opens on the
 * next night and, left alone on screen, moves on through the ones coming up, the stem filling
 * with the time till it does. A night's glyph, the arrows, a swipe or a sideways push takes it
 * to another, and from then on it stays where it's put.
 */
export function EventLine({ events, nextId }: { events: readonly ProtoEvent[]; nextId?: number }) {
  const [sectionRef, arrived] = useInView<HTMLElement>('0px 0px -20% 0px')
  const [stageRef, onScreen] = useInView<HTMLDivElement>('0px', 0, true)
  const storyRef = useRef<HTMLDivElement>(null)
  const lineRef = useRef<HTMLDivElement>(null)
  const nights = useMemo(() => [...events].sort(byDate), [events])
  const days = useMemo(() => nights.map((night) => daysUntil(night.date)), [nights])
  const next = nextId === undefined ? -1 : nights.findIndex((night) => night.id === nextId)
  // The night it opens on: the next one, else the first still to come, else the last.
  const opening = useMemo(() => {
    if (next >= 0) return next
    const coming = days.findIndex((day) => day >= 0)
    return coming < 0 ? Math.max(0, nights.length - 1) : coming
  }, [next, days, nights.length])
  const coming = useMemo(() => days.flatMap((day, index) => (day >= 0 ? [index] : [])), [days])
  const [on, setOn] = useState(opening)
  // Someone took it to a night themselves: it doesn't move on by itself after that.
  const [manual, setManual] = useState(false)
  const [hover, setHover] = useState(false)
  const [focused, setFocused] = useState(false)
  const [moving] = useState(() => typeof window !== 'undefined' && !reducedMotion())
  const [geo, setGeo] = useState<{ anchor: number; perDay: number } | null>(null)
  const swipe = useRef({ id: -1, x: 0, y: 0, done: false })
  const wheel = useRef({ sum: 0, until: 0 })

  const at = clamp(on, 0, Math.max(0, nights.length - 1))
  const auto = moving && !manual && coming.length > 1 && coming.includes(at)
  const paused = hover || focused || !onScreen || !arrived

  // The stem stands on the column's left edge, from the top of the night down to the line; how
  // many pixels a day takes on the line follows the screen's width.
  useEffect(() => {
    const stage = stageRef.current
    const story = storyRef.current
    const line = lineRef.current
    if (!stage || !story || !line) return
    const measure = () => {
      const anchor = story.offsetLeft + (parseFloat(getComputedStyle(story).paddingLeft) || 0)
      const lineAt = parseFloat(getComputedStyle(line).getPropertyValue('--line-at')) || 24
      const top = story.offsetTop + 8
      stage.style.setProperty('--anchor', `${anchor}px`)
      stage.style.setProperty('--stem-top', `${top}px`)
      stage.style.setProperty('--stem-h', `${Math.max(0, line.offsetTop + lineAt - 14 - top)}px`)
      const perDay = Math.round(clamp(stage.clientWidth / 120, 5, 12) * 10) / 10
      setGeo((was) => (was && was.anchor === anchor && was.perDay === perDay ? was : { anchor, perDay }))
    }
    const sizes = new ResizeObserver(measure)
    sizes.observe(stage)
    sizes.observe(story)
    measure()
    return () => sizes.disconnect()
  }, [stageRef, nights.length])

  const pick = (index: number) => {
    setManual(true)
    setOn(clamp(index, 0, nights.length - 1))
  }

  /** On to the next night coming up, round to the first after the last. */
  const advance = () => {
    const now = coming.indexOf(at)
    setOn(coming[(now + 1) % coming.length] ?? opening)
  }

  // The line, from a little before the first night (or today) to well after the last.
  const first = Math.min(days[0] ?? 0, 0) - LEAD_DAYS
  const last = Math.max(days[days.length - 1] ?? 0, 0) + TAIL_DAYS
  const perDay = geo?.perDay ?? 8
  const x = (day: number) => (day - first) * perDay
  const months = useMemo(
    () => monthsBetween(isoInDays(first), isoInDays(last)).map((month) => ({ label: month.label, day: daysUntil(month.iso) })),
    [first, last],
  )
  const shift = geo ? geo.anchor - x(days[at] ?? 0) : 0
  const focusNight = nights[at]

  if (nights.length === 0) {
    return (
      <section ref={sectionRef} className={styles.section} aria-labelledby="events-line">
        <Head />
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>{EVENT_LINE.empty.title}</p>
          <p className={styles.text}>{EVENT_LINE.empty.text}</p>
          <Link className={ui.textLink} to={EVENT_LINE.empty.link.href}>
            {EVENT_LINE.empty.link.label}
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section ref={sectionRef} className={styles.section} data-in={arrived || undefined} aria-labelledby="events-line">
      <Head />
      <div
        ref={stageRef}
        className={styles.stage}
        data-paused={paused || undefined}
        style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') setHover(true)
        }}
        onPointerLeave={() => setHover(false)}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
        }}
        onPointerDown={(event) => {
          // A finger swipes anywhere on it; a mouse drags the line itself, so words stay selectable.
          if (event.pointerType === 'mouse' && !lineRef.current?.contains(event.target as Node)) return
          swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, done: false }
        }}
        onPointerUp={(event) => {
          const drag = swipe.current
          if (event.pointerId !== drag.id) return
          drag.id = -1
          const dx = event.clientX - drag.x
          const dy = event.clientY - drag.y
          if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
            drag.done = true
            pick(at + (dx < 0 ? 1 : -1))
          }
        }}
        onPointerCancel={() => {
          swipe.current.id = -1
        }}
        onClickCapture={(event) => {
          // A swipe that ended on a link or a glyph isn't a click on it.
          if (!swipe.current.done) return
          swipe.current.done = false
          event.preventDefault()
          event.stopPropagation()
        }}
        onWheel={(event) => {
          if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
          const push = wheel.current
          const now = performance.now()
          if (now < push.until) return
          push.sum += event.deltaX
          if (Math.abs(push.sum) < WHEEL_PX) return
          pick(at + (push.sum > 0 ? 1 : -1))
          push.sum = 0
          push.until = now + WHEEL_REST_MS
        }}
      >
        <div ref={storyRef} className={styles.story}>
          <div className={styles.nights}>
            {nights.map((night, index) => (
              <Night key={night.id} night={night} on={index === at} next={index === next} />
            ))}
          </div>
        </div>

        {/* The stem the night stands on, up out of its place on the line; with the line moving
            on by itself, it fills with the time till it does. */}
        {arrived && focusNight && (
          <span key={at} className={styles.stem} data-hue={KIND_HUE[focusNight.kind]} aria-hidden="true">
            {auto && (
              <span
                className={styles.fill}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) advance()
                }}
              />
            )}
          </span>
        )}

        <div ref={lineRef} className={styles.line}>
          <div
            className={styles.track}
            style={
              {
                '--shift': `${shift}px`,
                '--week': `${perDay * 7}px`,
                '--week-at': `${x(0)}px`,
                width: `${x(last)}px`,
              } as CSSProperties
            }
          >
            <span className={styles.ticks} aria-hidden="true" />
            {months
              // A month that starts right by today gives its place to Today.
              .filter((month) => Math.abs(month.day) * perDay > 56)
              .map((month) => (
                <span key={month.day} className={styles.month} style={{ left: `${x(month.day)}px` }} aria-hidden="true">
                  {month.label}
                </span>
              ))}
            <span className={styles.today} style={{ left: `${x(0)}px` }} aria-hidden="true">
              <span className={styles.todayMark}>@</span>
              <span className={styles.todayLabel}>{EVENT_LINE.today}</span>
            </span>
            <ol className={styles.marks} aria-label={EVENT_LINE.nightsLabel}>
              {nights.map((night, index) => {
                const { month, day } = dateParts(night.date)
                const hue = KIND_HUE[night.kind]
                return (
                  <li key={night.id} className={styles.markAt} style={{ left: `${x(days[index] ?? 0)}px` }}>
                    <button
                      type="button"
                      className={styles.mark}
                      data-hue={hue}
                      data-on={index === at || undefined}
                      data-past={(days[index] ?? 0) < 0 || undefined}
                      aria-pressed={index === at}
                      aria-label={`${month} ${day}: ${night.title}`}
                      onClick={() => pick(index)}
                    >
                      <span className={styles.glyph} aria-hidden="true">
                        {HUE_GLYPH[hue]}
                      </span>
                      <span className={styles.tip} aria-hidden="true">
                        {month} {day}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>
          <div className={styles.arrows}>
            <button type="button" className={styles.arrow} aria-label={EVENT_LINE.earlier} disabled={at === 0} onClick={() => pick(at - 1)}>
              ←
            </button>
            <button
              type="button"
              className={styles.arrow}
              aria-label={EVENT_LINE.later}
              disabled={at === nights.length - 1}
              onClick={() => pick(at + 1)}
            >
              →
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

/** The section's heading, the landing's way: the title, and beside it the lede and the one link. */
function Head() {
  return (
    <header className={`${styles.head} ${lui.sectionHead}`}>
      <h2 id="events-line" className={lui.sectionTitle} data-reveal="words">
        <RevealWords text={EVENT_LINE.title} />
      </h2>
      <div className={lui.sectionAside} data-reveal="rise">
        <p className={lui.sectionLede}>{EVENT_LINE.lede}</p>
        <Link className={ui.textLink} to="/events">
          {EVENT_LINE.allEvents}
        </Link>
      </div>
    </header>
  )
}
