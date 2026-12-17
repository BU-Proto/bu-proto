import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EVENT_COVERS, coverThumb } from '../content/covers'
import { EVENT_DETAIL, EVENT_LINE, EVENT_TIMELINE, EVENTS_EMPTY, EVENTS_INTRO, KIND_HUE } from '../content/events'
import { BRAND } from '../content/site'
import { dateParts, formatMonth, isoToday } from '../lib/dates'
import { coverUrl, kindAddsInfo, placeLines } from '../lib/events'
import { eventPath } from '../lib/paths'
import { daysBetween, isRepeat, litCount, readLine, splitTimeline, timelineTag, type TimelineMonth } from '../lib/timeline'
import { reducedMotion } from '../lib/useInView'
import { useRsvp } from '../lib/useRsvp'
import { RsvpButton, RsvpForm } from './Rsvp'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './EventTimeline.module.css'

/** How the line is read as the page scrolls (see lib/timeline's readLine). */
const READ = {
  /** How far down the screen the line is lit to, mid-page: a little past the middle, where the eye is. */
  at: 0.56,
  /** Over the page's last this-many screens, the read line slides down to the screen's foot. */
  stretch: 0.7,
}

/** Past events shown before the rest are folded away behind a button. */
const PAST_SHOWN = 4
/** How many of the coming nights the landing's timeline shows; the rest are on the events page. */
const LANDING_SHOWN = 3

/** A card in an event's stack, in CSS pixels (EventTimeline.module.css sets the same). */
const CARD = { width: 64, height: 76 }
/** How wide an event's own photo is fetched for its small card: a little over twice the card, for sharp screens. */
const CARD_PHOTO_WIDTH = 160

/**
 * The printed mark the line starts from: a small calendar page set in the field's square cells,
 * today's square lit. Each row is one line of cells: # ink, + faint ink, o lit, anything else empty.
 */
const MARK_ROWS = ['.#.....#.', '#########', '#.......#', '#.+.+.+.#', '#.......#', '#.+.o.+.#', '#.......#', '#########']
/** The mark's cell, in pixels: small enough that it reads as one printed glyph. */
const MARK_CELL = 2

/** The cells of the mark, worked out once: where each is, and which ink it takes. */
const MARK_CELLS = MARK_ROWS.flatMap((row, y) =>
  [...row].flatMap((cell, x) => (cell === '#' || cell === '+' || cell === 'o' ? [{ x, y, ink: cell }] : [])),
)

function Mark() {
  const width = MARK_ROWS[0]!.length * MARK_CELL
  const height = MARK_ROWS.length * MARK_CELL
  return (
    <svg className={styles.mark} viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      {MARK_CELLS.map(({ x, y, ink }) => (
        <rect key={`${x}-${y}`} x={x * MARK_CELL} y={y * MARK_CELL} width={MARK_CELL} height={MARK_CELL} data-ink={ink} />
      ))}
    </svg>
  )
}

/**
 * The events page's timeline: a printed mark at the top with a dotted path curving down from it
 * into a rail of square cells, and on the rail every event, coming up by month and then the ones
 * already over, quieter, newest first. Each hangs off its own node: its date in the gutter to the
 * left, and to the right its name and the one word of state that matters, when it is, a line about
 * it, and its photos as a small fanned stack beside where it is and the way in. A run of the same
 * weekly night shows after its first only as date, name and time.
 *
 * As the page is read, a line of lit cyan cells draws down the rail from where the events start to
 * just past the middle of the screen, and each node lights as it gets there; scrolling back up undraws it exactly. Only the line
 * moves: two transforms and a few attributes a frame, worked out from offsets measured when the
 * page changes size, never from the page's layout mid-scroll. With reduced motion it's all lit.
 */
/**
 * The timeline: on the events page (`page`), every event, with the page's heading, coming up by
 * month and then what's already happened; on the landing (`landing`), the same rail with only the
 * next few nights (LANDING_SHOWN), under the section's own heading, and the way to the rest at its foot.
 */
export function EventTimeline({ events, variant = 'page' }: { events: readonly ProtoEvent[]; variant?: 'page' | 'landing' }) {
  const landing = variant === 'landing'
  const columnRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const travelRef = useRef<HTMLSpanElement>(null)
  const litRef = useRef<HTMLSpanElement>(null)
  const [allPast, setAllPast] = useState(false)

  const today = isoToday()
  const split = splitTimeline(events, today)
  const { next } = split
  const upcoming = landing ? firstOf(split.upcoming, LANDING_SHOWN) : split.upcoming
  const past = landing ? [] : split.past
  const comingCount = split.upcoming.reduce((sum, month) => sum + month.events.length, 0)
  const notShown = comingCount - upcoming.reduce((sum, month) => sum + month.events.length, 0)
  const repeats = repeatsIn([...upcoming, ...past])
  const sameDays = sameDaysIn([...upcoming, ...past])
  const pastCount = past.reduce((sum, month) => sum + month.events.length, 0)
  const shownPast = allPast ? past : firstOf(past, PAST_SHOWN)
  const hiddenPast = pastCount - (allPast ? pastCount : Math.min(pastCount, PAST_SHOWN))
  // The first event the button brings out, where focus goes once it has, as the button goes.
  const firstFolded = past.flatMap((month) => month.events)[PAST_SHOWN]?.id

  useEffect(() => {
    if (allPast && firstFolded !== undefined) document.querySelector<HTMLElement>(`#event-${firstFolded} a`)?.focus()
  }, [allPast, firstFolded])

  useEffect(() => {
    const column = columnRef.current
    const track = trackRef.current
    const travel = travelRef.current
    const lit = litRef.current
    if (!column || !track || !travel || !lit) return
    const marks = [...column.querySelectorAll<HTMLElement>('[data-mark]')]
    if (reducedMotion()) {
      travel.style.transform = 'none'
      lit.style.transform = 'none'
      marks.forEach((mark) => mark.setAttribute('data-lit', ''))
      return
    }

    // Where the track and its marks are, measured whenever the page changes size, so a scroll only
    // reads scrollY and never asks the page to lay itself out.
    const geometry = { top: 0, height: 1, offsets: [] as number[], end: 0, screen: 1 }
    const drawn = { progress: -1, count: 0, frame: 0 }

    const draw = () => {
      drawn.frame = 0
      const y = window.scrollY
      const at = readLine(READ.at, geometry.end - y, geometry.screen, READ.stretch)
      const line = y + geometry.screen * at - geometry.top
      const progress = Math.min(1, Math.max(0, line / geometry.height))
      if (progress !== drawn.progress) {
        drawn.progress = progress
        // The window slides down over the rail and the lit cells slide back up inside it by the
        // same amount, so they stay put on the rail and only as much as has been read shows.
        const hidden = (1 - progress) * 100
        travel.style.transform = `translate3d(0, ${-hidden}%, 0)`
        lit.style.transform = `translate3d(0, ${hidden}%, 0)`
        travel.toggleAttribute('data-started', progress > 0)
      }
      const count = litCount(geometry.offsets, line, drawn.count)
      for (let index = Math.min(count, drawn.count); index < Math.max(count, drawn.count); index++) {
        marks[index]?.toggleAttribute('data-lit', index < count)
      }
      drawn.count = count
    }

    const measure = () => {
      const box = track.getBoundingClientRect()
      geometry.top = box.top + window.scrollY
      geometry.height = Math.max(1, box.height)
      geometry.offsets = marks.map((mark) => {
        const at = mark.getBoundingClientRect()
        return at.top + at.height / 2 - box.top
      })
      geometry.end = document.documentElement.scrollHeight - window.innerHeight
      geometry.screen = window.innerHeight
      draw()
    }

    const onScroll = () => {
      if (!drawn.frame) drawn.frame = requestAnimationFrame(draw)
    }
    const resized = new ResizeObserver(measure)
    resized.observe(document.documentElement)
    measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(drawn.frame)
      resized.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', measure)
    }
  }, [allPast, events])

  const column = (
      <div ref={columnRef} className={styles.column}>
        <div className={styles.rail} aria-hidden="true" />

        <header className={styles.header} data-ground-after="">
          {!landing && <title>{`${EVENTS_INTRO.title} · ${BRAND.fullName}`}</title>}
          <p className={styles.markRow} data-fog-clear>
            <Mark />
            <span className={styles.markLabel} translate="no">
              {EVENT_TIMELINE.mark}
            </span>
          </p>
          {/* The dotted path from the mark down into the rail. */}
          <svg className={styles.curve} viewBox="0 0 24 72" preserveAspectRatio="none" aria-hidden="true">
            <path d="M23 0 C23 40 1 32 1 72" />
          </svg>
          {landing ? (
            <h2 id="events-timeline" className={styles.title} data-fog-clear>
              {EVENT_LINE.title}
            </h2>
          ) : (
            <h1 className={styles.title} data-fog-clear>
              {EVENTS_INTRO.title}
            </h1>
          )}
          <p className={styles.lede} data-fog-clear>
            {EVENTS_INTRO.lede}
          </p>
          {!landing && <Subscribe />}
        </header>

        {/* The events, and over the rail beside them the line that draws down it as they're read. It
            starts where they do: the rail past the header is the mark's path in, not yet read. */}
        <div className={styles.timeline}>
          <div ref={trackRef} className={styles.track} aria-hidden="true">
            <span ref={travelRef} className={styles.travel}>
              <span ref={litRef} className={styles.lit} />
              <span className={styles.head} />
            </span>
          </div>
          {upcoming.length > 0 ? (
            <section className={styles.part} aria-labelledby="timeline-upcoming">
              <h2 id="timeline-upcoming" className={ui.srOnly}>
                {EVENT_TIMELINE.upcoming}
              </h2>
              {upcoming.map((month) => (
                <Month key={month.month} month={month} repeats={repeats} sameDays={sameDays} today={today} nextId={next?.id ?? null} />
              ))}
            </section>
          ) : (
            <Empty />
          )}

          {landing && upcoming.length > 0 && (
            <p className={styles.allEvents}>
              <Link className={ui.textLink} to="/events">
                {EVENT_LINE.allEvents}
              </Link>
              {notShown > 0 && <span className={styles.allCount}>{EVENT_LINE.more(notShown)}</span>}
            </p>
          )}

          {pastCount > 0 && (
            <section className={styles.part} data-past="" aria-labelledby="timeline-past">
              <h2 id="timeline-past" className={styles.partTitle}>
                <span className={styles.partMark} data-mark aria-hidden="true" />
                {EVENT_TIMELINE.past}
              </h2>
              {shownPast.map((month) => (
                <Month key={month.month} month={month} repeats={repeats} sameDays={sameDays} today={today} nextId={null} past />
              ))}
              {hiddenPast > 0 && (
                <button type="button" className={styles.more} onClick={() => setAllPast(true)}>
                  {EVENT_TIMELINE.earlier(hiddenPast)}
                </button>
              )}
            </section>
          )}
        </div>
      </div>
  )
  if (!landing) return column
  return (
    <section className={styles.landing} aria-labelledby="events-timeline">
      {column}
    </section>
  )
}

/**
 * The events that repeat the one before them down the line (lib/timeline's isRepeat), across
 * months, so a weekly run stays one run from the first of it to the last.
 */
function repeatsIn(months: readonly TimelineMonth<ProtoEvent>[]): Set<number> {
  const line = months.flatMap((month) => month.events)
  return new Set(line.filter((event, index) => isRepeat(event, line[index - 1])).map((event) => event.id))
}

/** The events on the same day as the one before them: their date is in the gutter once, by the first. */
function sameDaysIn(months: readonly TimelineMonth<ProtoEvent>[]): Set<number> {
  const line = months.flatMap((month) => month.events)
  return new Set(line.filter((event, index) => event.date === line[index - 1]?.date).map((event) => event.id))
}

/** The first `count` events of a run of months, still in their months. */
function firstOf<T>(months: readonly TimelineMonth<T>[], count: number): TimelineMonth<T>[] {
  const shown: TimelineMonth<T>[] = []
  let left = count
  for (const month of months) {
    if (left <= 0) break
    shown.push({ month: month.month, events: month.events.slice(0, left) })
    left -= month.events.length
  }
  return shown
}

/**
 * The way to every event in your own calendar, kept up to date: the feed, opened by the calendar
 * app on this device, or added to Google Calendar, which needs its own link.
 */
function Subscribe() {
  const feed = `${window.location.host}${EVENT_TIMELINE.subscribe.feed}`
  return (
    <p className={styles.subscribe} data-fog-clear>
      <a className={ui.textLink} href={`webcal://${feed}`}>
        {EVENT_TIMELINE.subscribe.label}
      </a>
      <a className={styles.subscribeAlt} href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${feed}`)}`} target="_blank" rel="noopener noreferrer">
        {EVENT_TIMELINE.subscribe.google}
        <span className={ui.srOnly}> (opens in a new tab)</span>
      </a>
    </p>
  )
}

/** One month on the rail: its name by a small square on the line, then its events. */
function Month({
  month,
  repeats,
  sameDays,
  today,
  nextId,
  past = false,
}: {
  month: TimelineMonth<ProtoEvent>
  repeats: ReadonlySet<number>
  sameDays: ReadonlySet<number>
  today: string
  nextId: number | null
  past?: boolean
}) {
  const [name, year] = formatMonth(month.month).split(' ')
  const id = `month-${month.month.slice(0, 7)}${past ? '-past' : ''}`
  return (
    <section className={styles.month} aria-labelledby={id}>
      <h3 id={id} className={styles.monthTitle}>
        <span className={styles.monthMark} data-mark aria-hidden="true" />
        {name} <span className={styles.year}>{year}</span>
      </h3>
      <ol className={styles.events}>
        {month.events.map((event) => (
          <Entry
            key={event.id}
            event={event}
            repeat={repeats.has(event.id)}
            sameDay={sameDays.has(event.id)}
            today={today}
            nextId={nextId}
            past={past}
          />
        ))}
      </ol>
    </section>
  )
}

/**
 * One event on the rail. In full: its name and state, when, a line about it, and its photos beside
 * where it is and the way in. As a repeat of the night before it: its name and when, and the RSVP.
 */
function Entry({
  event,
  repeat,
  sameDay,
  today,
  nextId,
  past,
}: {
  event: ProtoEvent
  repeat: boolean
  sameDay: boolean
  today: string
  nextId: number | null
  past: boolean
}) {
  const rsvp = useRsvp(event)
  const tag = timelineTag(event, today, nextId)
  const isNext = event.id === nextId
  const days = daysBetween(today, event.date)
  const { day, weekday, weekdayLong, monthLong } = dateParts(event.date)

  return (
    <li id={`event-${event.id}`} className={styles.entry} data-repeat={repeat || undefined} data-hue={KIND_HUE[event.kind]}>
      <span className={styles.node} data-mark aria-hidden="true" />
      {/* The date again, set in the gutter for the eye (once a day, by its first event); the line
          under the name reads it out. */}
      {!sameDay && (
        <span className={styles.stamp} aria-hidden="true">
          <span className={styles.weekday}>{weekday}</span>
          <span className={styles.day}>{day}</span>
        </span>
      )}

      <h4 className={styles.name}>
        <Link className={styles.nameLink} to={eventPath(event)}>
          {event.title}
        </Link>
        {tag && (
          <span className={styles.tag} data-tag={tag}>
            {EVENT_TIMELINE.tags[tag]}
          </span>
        )}
        <SampleTag show={event.placeholder} />
      </h4>
      <div className={styles.whenRow}>
        <p className={styles.when}>
          <time dateTime={event.date}>
            {weekdayLong}, {monthLong} {day}
          </time>
          <span>{event.time}</span>
          {kindAddsInfo(event.kind, event.title) && <span className={styles.kind}>{event.kind}</span>}
          {/* How soon, for the next one; tonight's says so in its tag already. */}
          {isNext && days > 0 && <span className={styles.soon}>{EVENT_LINE.when(days)}</span>}
        </p>
        {/* A repeat's RSVP sits at the end of its one line, small, so a run of them stays quiet. */}
        {repeat && !past && <RsvpButton rsvp={rsvp} className={styles.small} />}
      </div>

      {!repeat && (
        <>
          {event.text && <p className={styles.text}>{event.text}</p>}
          <Where event={event} past={past} prominent={isNext} rsvp={rsvp} />
        </>
      )}
      <RsvpForm rsvp={rsvp} className={styles.form} />
    </li>
  )
}

/**
 * Under an event in full, hung off a small square on the rail: its photos as a fanned stack, where
 * it is, and the way in. An event with no photo of its own shows the campus building matched to its
 * kind, credited, as on its own page; the cards behind are printed in its colour when it has fewer
 * than three photos.
 */
function Where({ event, past, prominent, rsvp }: { event: ProtoEvent; past: boolean; prominent: boolean; rsvp: ReturnType<typeof useRsvp> }) {
  const own = [event.photo, ...(event.gallery ?? [])].filter((photo): photo is string => Boolean(photo)).slice(0, 3)
  const stock = own.length === 0 ? (EVENT_COVERS[event.kind] ?? EVENT_COVERS['Build night']) : null
  const front = stock ? coverThumb(stock.src) : coverUrl(own[0]!, CARD_PHOTO_WIDTH)
  const place = placeLines(event.place)

  return (
    <div className={styles.where}>
      <span className={styles.whereMark} data-mark aria-hidden="true" />
      {/* The same way in as the name, for a pointer; the name's link is the one to tab to. */}
      <Link className={styles.stack} to={eventPath(event)} tabIndex={-1} aria-hidden="true">
        <Card photo={own[2] ? coverUrl(own[2], CARD_PHOTO_WIDTH) : null} at="back" />
        <Card photo={own[1] ? coverUrl(own[1], CARD_PHOTO_WIDTH) : null} at="middle" />
        <Card photo={front} at="front" />
      </Link>
      <div className={styles.whereBody}>
        <p className={styles.place}>
          <strong>{place.name}</strong>
          {place.address && <span>{place.address}</span>}
        </p>
        <div className={styles.actions}>
          {!past && <RsvpButton rsvp={rsvp} prominent={prominent} />}
          <Link className={ui.textLink} to={eventPath(event)}>
            {EVENT_TIMELINE.details}
            <span className={ui.srOnly}> about {event.title}</span>
          </Link>
        </div>
        {stock && (
          <p className={styles.credit}>
            {EVENT_DETAIL.photoBy} {stock.author},{' '}
            <a href={stock.source} target="_blank" rel="noopener noreferrer">
              {stock.license} {EVENT_DETAIL.viaCommons}
            </a>
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * One card in the stack: a photo, cropped to fill it (at this size a crop reads better than a whole
 * picture on a blur), or with none, or one that won't load, a tile printed in the event's colour.
 */
function Card({ photo, at }: { photo: string | null; at: 'front' | 'middle' | 'back' }) {
  const [broken, setBroken] = useState(false)
  const shown = photo && !broken
  return (
    <span className={styles.card} data-at={at} data-printed={shown ? undefined : ''}>
      {shown && (
        <img src={photo} alt="" width={CARD.width} height={CARD.height} loading="lazy" decoding="async" draggable={false} onError={() => setBroken(true)} />
      )}
    </span>
  )
}

/** Nothing coming up: one node on the rail that says so, and the ways to hear first. */
function Empty() {
  return (
    <section className={styles.part} aria-labelledby="timeline-empty">
      <div className={styles.entry} data-empty="">
        <span className={styles.node} data-mark aria-hidden="true" />
        <h2 id="timeline-empty" className={styles.name}>
          {EVENTS_EMPTY.title}
        </h2>
        <p className={styles.text}>{EVENTS_EMPTY.text}</p>
        <div className={styles.actions}>
          <Link className={ui.primary} to={EVENTS_EMPTY.join.href}>
            {EVENTS_EMPTY.join.label}
          </Link>
          <Link className={ui.textLink} to={EVENTS_EMPTY.hackathons.href}>
            {EVENTS_EMPTY.hackathons.label}
          </Link>
        </div>
      </div>
    </section>
  )
}
