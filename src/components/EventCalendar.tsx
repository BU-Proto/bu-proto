import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { coverSrcSet, EVENT_COVERS } from '../content/covers'
import { EVENT_DETAIL, EVENTS_CALENDAR, KIND_HUE } from '../content/events'
import { INVITE_ONLY } from '../content/founders'
import type { Hue } from '../content/types'
import {
  addMonths,
  bySoonest,
  calendarBounds,
  dayForKey,
  eventsByDay,
  monthOf,
  monthWeeks,
  nextAfter,
  openingDay,
  restingDay,
} from '../lib/calendar'
import { dateParts, formatMonth, isoToday } from '../lib/dates'
import { kindAddsInfo } from '../lib/events'
import { eventPath } from '../lib/paths'
import { scrollPageTo } from '../lib/smoothScroll'
import { useRsvp } from '../lib/useRsvp'
import { GroupLine } from './GroupLine'
import { RsvpButton, RsvpForm } from './Rsvp'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './EventCalendar.module.css'

/** The week's days, Monday first: the initial the grid shows and the name read out with it. */
const WEEKDAYS = [
  ['M', 'Monday'],
  ['T', 'Tuesday'],
  ['W', 'Wednesday'],
  ['T', 'Thursday'],
  ['F', 'Friday'],
  ['S', 'Saturday'],
  ['S', 'Sunday'],
] as const

/** A day with several nights takes the colour of the biggest. */
const HUE_RANK: Record<Hue, number> = { sky: 0, iris: 1, rose: 2 }
const HUES = Object.keys(HUE_RANK) as Hue[]

/** How many of the events coming up the list shows before it's asked for the rest. */
const LIST_FIRST = 6

const fullDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const at = (day: string) => new Date(`${day}T00:00:00Z`)

/** "Tuesday, January 26", the way the page writes a date. */
function longDate(day: string) {
  const { weekdayLong, monthLong, day: n } = dateParts(day)
  return `${weekdayLong}, ${monthLong} ${n}`
}

/** The BU building an event without a photo of its own opens with, matched to its kind. */
const stockCover = (event: ProtoEvent) => EVENT_COVERS[event.kind] ?? EVENT_COVERS['Build night']

type Slide = 'on' | 'back' | null

interface View {
  /** The month on show, as its first day. */
  month: string
  /** The day whose events are beside the grid. */
  selected: string
  /** The one day in the grid that Tab lands on; the arrow keys move it. */
  focused: string
  /** Which way the month just turned, when a click turned it, so the new one slides in from there. */
  slide: Slide
}

/**
 * The events as a month calendar: a card with the month's days, Monday first, where a day with
 * an event is filled with its night's colour (and carries a count when it has more than one),
 * the selected day is white with navy figures, as the nav's selection is, and today has the
 * accent's dot. Beside it, the selected day's events as cards, each with its photo, its RSVP and
 * the way to its page; a day with nothing on points to the next event. Under the month, every
 * event coming up as one list, each a way to its day, so nothing has to be found by paging
 * through months.
 *
 * The grid is a date grid in the ARIA sense: Tab lands on one day; the arrows move a day or a
 * week, Home and End to the week's ends, Page Up and Page Down a month; Enter, Space or a click
 * selects. It opens on the next event's day and runs from this month to a month past the last one
 * with something on.
 */
export function EventCalendar({ events }: { events: readonly ProtoEvent[] }) {
  const [today] = useState(isoToday)
  const byDay = useMemo(() => eventsByDay(events), [events])
  const bounds = useMemo(() => calendarBounds(today, events), [today, events])
  const upcoming = useMemo(() => events.filter((event) => event.date >= today).sort(bySoonest), [events, today])
  // The colours the squares can show, so the legend never names one that isn't there.
  const hues = useMemo(() => {
    const shown = new Set(events.filter((event) => event.date >= bounds.first).map((event) => KIND_HUE[event.kind]))
    return HUES.filter((hue) => shown.has(hue))
  }, [events, bounds.first])

  const [view, setView] = useState<View>(() => {
    const day = openingDay(today, events)
    return { month: monthOf(day), selected: day, focused: day, slide: null }
  })
  const [status, setStatus] = useState('')
  const [listAll, setListAll] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)
  const detailRef = useRef<HTMLElement>(null)
  // Set when a key moved the focus, so the day it moved to takes it once it's drawn.
  const keyMoved = useRef(false)

  useLayoutEffect(() => {
    if (!keyMoved.current) return
    keyMoved.current = false
    gridRef.current?.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')?.focus()
  }, [view.focused])

  if (upcoming.length === 0) return null

  const { month, selected, focused, slide } = view
  const canGoBack = month > bounds.first
  const canGoOn = month < bounds.last
  const dayEvents = byDay.get(selected) ?? []

  /** Selects a day and says what's on it, for a screen reader. */
  const select = (day: string, turn: Slide = null) => {
    setView({ month: monthOf(day), selected: day, focused: day, slide: monthOf(day) === month ? null : turn })
    const on = byDay.get(day) ?? []
    setStatus(`${longDate(day)}: ${on.length ? on.map((event) => event.title).join(', ') : EVENTS_CALENDAR.count(0)}`)
  }

  /** From outside the grid (the list, or an empty day's "Go to"): select it and bring its events into view. */
  const jump = (day: string) => {
    select(day, day < selected ? 'back' : 'on')
    const detail = detailRef.current
    if (!detail) return
    const { top } = detail.getBoundingClientRect()
    if (top < 0 || top > window.innerHeight * 0.75) scrollPageTo(detail)
  }

  const turn = (by: -1 | 1) => {
    if (by < 0 ? !canGoBack : !canGoOn) return
    const next = addMonths(month, by)
    setView({ month: next, selected, focused: restingDay(next, selected, today, byDay.keys()), slide: by < 0 ? 'back' : 'on' })
  }

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      select(focused)
      return
    }
    const to = dayForKey(focused, event.key, bounds)
    if (!to) return
    event.preventDefault()
    keyMoved.current = true
    setView((current) => ({ ...current, month: monthOf(to), focused: to, slide: null }))
  }

  return (
    <div className={styles.calendar}>
      <div className={styles.month}>
        <div className={styles.monthHead}>
          <button
            type="button"
            className={styles.step}
            aria-label={EVENTS_CALENDAR.previous}
            aria-disabled={!canGoBack || undefined}
            onClick={() => turn(-1)}
          >
            <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
              <path d="M7.25 2.75 4 6l3.25 3.25" />
            </svg>
          </button>
          {/* Read out as it changes, so turning the month says which one it is now. */}
          <h3 id="calendar-month" className={styles.monthName} aria-live="polite">
            {formatMonth(month)}
          </h3>
          <button
            type="button"
            className={styles.step}
            aria-label={EVENTS_CALENDAR.next}
            aria-disabled={!canGoOn || undefined}
            onClick={() => turn(1)}
          >
            <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
              <path d="M4.75 2.75 8 6 4.75 9.25" />
            </svg>
          </button>
        </div>

        <div ref={gridRef} role="grid" aria-labelledby="calendar-month" className={styles.grid} onKeyDown={onGridKey}>
          <div role="row" className={`${styles.week} ${styles.weekdays}`}>
            {WEEKDAYS.map(([initial, name]) => (
              <div key={name} role="columnheader" className={styles.weekday}>
                <span aria-hidden="true">{initial}</span>
                <span className={ui.srOnly}>{name}</span>
              </div>
            ))}
          </div>
          {/* A new element for each month, so a month turned by a click slides in from its side. */}
          <div key={month} role="rowgroup" className={styles.weeks} data-slide={slide ?? undefined}>
            {monthWeeks(month).map((week) => (
              <div key={week.find(Boolean)} role="row" className={styles.week}>
                {week.map((day, k) => {
                  if (!day) return <div key={k} role="gridcell" className={styles.blank} />
                  const on = byDay.get(day) ?? []
                  const hue = on.length ? on.map((event) => KIND_HUE[event.kind]).sort((a, b) => HUE_RANK[b] - HUE_RANK[a])[0] : undefined
                  return (
                    <div
                      key={day}
                      role="gridcell"
                      tabIndex={day === focused ? 0 : -1}
                      aria-selected={day === selected || undefined}
                      aria-current={day === today ? 'date' : undefined}
                      aria-label={`${fullDate.format(at(day))}, ${EVENTS_CALENDAR.count(on.length)}`}
                      className={styles.day}
                      data-hue={hue}
                      data-past={day < today ? '' : undefined}
                      onClick={() => select(day)}
                    >
                      <span aria-hidden="true">{Number(day.slice(8))}</span>
                      {on.length > 1 && (
                        <span className={styles.count} aria-hidden="true">
                          {on.length}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>

        <ul className={styles.legend} aria-label={EVENTS_CALENDAR.legend.label}>
          <li>
            <span className={styles.swatch} data-swatch="selected" aria-hidden="true" />
            {EVENTS_CALENDAR.legend.selected}
          </li>
          {hues.map((hue) => (
            <li key={hue} data-hue={hue}>
              <span className={styles.swatch} aria-hidden="true" />
              {EVENTS_CALENDAR.legend.hues[hue]}
            </li>
          ))}
          <li>
            <span className={styles.swatch} data-swatch="today" aria-hidden="true" />
            {EVENTS_CALENDAR.legend.today}
          </li>
        </ul>
      </div>

      <section ref={detailRef} className={styles.detail} aria-labelledby="calendar-day" tabIndex={-1}>
        <h3 id="calendar-day" className={ui.srOnly}>
          {longDate(selected)}
        </h3>
        {dayEvents.length > 0 ? (
          dayEvents.map((event) => <DayCard key={event.id} event={event} past={event.date < today} />)
        ) : (
          <EmptyDay
            day={selected}
            next={nextAfter(events, selected, today)}
            onGo={(day) => {
              jump(day)
              // The button goes with the empty card; the focus goes to the day's events instead.
              requestAnimationFrame(() => detailRef.current?.focus({ preventScroll: true }))
            }}
          />
        )}
      </section>

      <section className={styles.all} aria-labelledby="calendar-all">
        <h3 id="calendar-all" className={styles.allTitle}>
          {EVENTS_CALENDAR.all}
        </h3>
        <ul className={styles.allList}>
          {(listAll ? upcoming : upcoming.slice(0, LIST_FIRST)).map((event) => {
            const { weekday, month: monthShort, day } = dateParts(event.date)
            return (
              <li key={event.id}>
                <button
                  type="button"
                  className={styles.row}
                  data-hue={KIND_HUE[event.kind]}
                  aria-current={event.date === selected || undefined}
                  onClick={() => jump(event.date)}
                >
                  <span className={styles.swatch} aria-hidden="true" />
                  <time className={styles.rowDate} dateTime={event.date}>
                    {weekday}, {monthShort} {day}
                  </time>
                  <span className={styles.rowTitle}>{event.title}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {upcoming.length > LIST_FIRST && (
          <button type="button" className={`${ui.textLink} ${styles.more}`} aria-expanded={listAll} onClick={() => setListAll(!listAll)}>
            {listAll ? EVENTS_CALENDAR.fewer : EVENTS_CALENDAR.allOf(upcoming.length)}
          </button>
        )}
      </section>

      <p className={ui.srOnly} role="status">
        {status}
      </p>
    </div>
  )
}

/** One of the selected day's events: what and when, its photo, a line on it, and what to do. */
function DayCard({ event, past }: { event: ProtoEvent; past: boolean }) {
  const rsvp = useRsvp(event)
  // No photo of its own yet, or one that won't load: the BU building matched to its kind,
  // credited as its licence asks.
  const [photoFailed, setPhotoFailed] = useState(false)
  const stock = event.photo && !photoFailed ? null : stockCover(event)
  const titleId = `calendar-event-${event.id}`

  return (
    <article className={styles.card} data-hue={KIND_HUE[event.kind]} aria-labelledby={titleId}>
      <div className={styles.cardHead}>
        <h4 id={titleId} className={styles.cardTitle}>
          <Link to={eventPath(event)}>{event.title}</Link>
          <SampleTag show={event.placeholder} />
        </h4>
        {/* The day and the time, set apart by space rather than a separator, as everywhere on the page. */}
        <p className={styles.when}>
          <time dateTime={event.date}>{longDate(event.date)}</time>
          <span>{event.time}</span>
        </p>
      </div>

      <figure className={styles.media}>
        {stock ? (
          <img
            src={stock.src.replace('/1920px-', '/960px-')}
            srcSet={coverSrcSet(stock.src)}
            sizes="(max-width: 820px) calc(100vw - 54px), 640px"
            alt={stock.alt}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <img src={event.photo ?? undefined} alt="" loading="lazy" decoding="async" onError={() => setPhotoFailed(true)} />
        )}
        {stock && (
          <figcaption className={styles.credit}>
            {EVENT_DETAIL.photoBy} {stock.author},{' '}
            <a href={stock.source} target="_blank" rel="noopener noreferrer">
              {stock.license} {EVENT_DETAIL.viaCommons}
            </a>
          </figcaption>
        )}
      </figure>

      <div className={styles.cardBody}>
        <p className={styles.meta}>
          {kindAddsInfo(event.kind, event.title) && <span className={styles.kind}>{event.kind}</span>}
          <span>{event.place}</span>
        </p>
        <GroupLine event={event} className={styles.group} />
        {event.inviteOnly && <p className={styles.invite}>{INVITE_ONLY.text}</p>}
        {event.text && <p className={styles.text}>{event.text}</p>}
        {past && <p className={styles.group}>{EVENT_DETAIL.past}</p>}
        <div className={styles.actions}>
          {!past && <RsvpButton rsvp={rsvp} />}
          <Link className={ui.textLink} to={eventPath(event)}>
            {EVENTS_CALENDAR.details}
            <span className={ui.srOnly}> about {event.title}</span>
          </Link>
        </div>
        {!past && <RsvpForm rsvp={rsvp} className={styles.rsvp} />}
      </div>
    </article>
  )
}

/** A day with nothing on: the next event after it and a way there, or a way to hear about the next one. */
function EmptyDay({ day, next, onGo }: { day: string; next: ProtoEvent | undefined; onGo: (day: string) => void }) {
  const { empty } = EVENTS_CALENDAR
  return (
    <div className={`${styles.card} ${styles.empty}`}>
      <h4 className={styles.cardTitle}>{empty.title(longDate(day))}</h4>
      {next ? (
        <>
          <p className={styles.text}>{empty.next(next.title, longDate(next.date))}</p>
          <div className={styles.actions}>
            <button type="button" className={ui.secondary} onClick={() => onGo(next.date)}>
              {empty.go(`${dateParts(next.date).monthLong} ${dateParts(next.date).day}`)}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.text}>{empty.none}</p>
          <div className={styles.actions}>
            <Link className={ui.primary} to={empty.join.href}>
              {empty.join.label}
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
