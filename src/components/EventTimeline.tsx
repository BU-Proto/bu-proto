import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EVENT_LINE, EVENT_TIMELINE, EVENTS_EMPTY, KIND_HUE } from '../content/events'
import { dateParts, formatMonth, isoToday } from '../lib/dates'
import { coverUrl, kindAddsInfo } from '../lib/events'
import { nightPhotos, type NightPhoto } from '../lib/nightCovers'
import { eventPath } from '../lib/paths'
import { daysBetween, isRepeat, litCount, readLine, splitTimeline, timelineTag, type TimelineMonth } from '../lib/timeline'
import { reducedMotion } from '../lib/useInView'
import { useRsvp } from '../lib/useRsvp'
import { PhotoCredit } from './PhotoCredit'
import { Picture } from './Picture'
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
/** How wide an event's own photo is fetched, for sharp screens: under the next night on a phone, and beside each event. */
const OWN_PHOTO_WIDTH = 1200
const ROW_PHOTO_WIDTH = 480

/**
 * The events page's timeline: a rail of square cells, and on it every event, coming up by month and
 * then the ones already over, quieter, newest first. Each hangs off its own node: its day large to
 * the left, and to the right its picture (its own cover, from Luma or uploaded in the portal, or a
 * credited one of campus when it has none), then its name, when it is and the way in, with a line
 * about it the first time. A run of the same weekly night shows after that only as day, name and
 * time, without a picture. On a phone only the next night has its picture, under its words.
 *
 * As the page is read, a line of lit cells draws down the rail from where the events start to just
 * past the middle of the screen, and each node lights as it gets there; scrolling back up undraws it
 * exactly. Only the line moves: two transforms and a few attributes a frame, worked out from offsets
 * measured when the page changes size, never from the page's layout mid-scroll. With reduced motion
 * it's all lit.
 */
export function EventTimeline({ events }: { events: readonly ProtoEvent[] }) {
  const columnRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const travelRef = useRef<HTMLSpanElement>(null)
  const litRef = useRef<HTMLSpanElement>(null)
  const [allPast, setAllPast] = useState(false)

  const today = isoToday()
  const { upcoming, past, next } = splitTimeline(events, today)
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

  // In the line's own order, so the first few nights have the photographs their posters have on the landing.
  const line = [...upcoming, ...past].flatMap((month) => month.events)
  const photos = nightPhotos(line)
  const photoOf = new Map(line.map(({ id }, index) => [id, photos[index]!]))
  // Who took the campus photos on the page now, once each, for the line at its foot.
  const onPage = [...upcoming, ...shownPast].flatMap((month) => month.events).filter(({ id }) => !repeats.has(id))
  const credits = [...new Map(onPage.flatMap(({ id }) => photoOf.get(id)?.credit ?? []).map((credit) => [credit.source, credit])).values()]

  const common = { repeats, sameDays, today, photoOf }
  return (
    <div className={styles.layout}>
      <div ref={columnRef} className={styles.timeline}>
        <div ref={trackRef} className={styles.track} aria-hidden="true">
          <span ref={travelRef} className={styles.travel}>
            <span ref={litRef} className={styles.lit} />
            <span className={styles.head} />
          </span>
        </div>
        {upcoming.length > 0 ? (
          <section aria-labelledby="timeline-upcoming">
            <h2 id="timeline-upcoming" className={ui.srOnly}>
              {EVENT_TIMELINE.upcoming}
            </h2>
            {upcoming.map((month) => (
              <Month key={month.month} month={month} nextId={next?.id ?? null} {...common} />
            ))}
          </section>
        ) : (
          <Empty />
        )}

        {pastCount > 0 && (
          <section className={styles.past} aria-labelledby="timeline-past">
            <h2 id="timeline-past" className={`${ui.sectionTitle} ${styles.partTitle}`}>
              <span className={styles.monthMark} data-mark aria-hidden="true" />
              {EVENT_TIMELINE.past}
            </h2>
            {shownPast.map((month) => (
              <Month key={month.month} month={month} nextId={null} past {...common} />
            ))}
            {hiddenPast > 0 && (
              <button type="button" className={`${ui.secondary} ${styles.more}`} onClick={() => setAllPast(true)}>
                {EVENT_TIMELINE.earlier(hiddenPast)}
              </button>
            )}
          </section>
        )}
        {credits.length > 0 && (
          <p className={styles.credits}>
            {credits.map((credit) => (
              <PhotoCredit key={credit.source} credit={credit} />
            ))}
          </p>
        )}
      </div>
    </div>
  )
}

const focusOf = ({ focus }: NightPhoto): CSSProperties => ({ objectPosition: `${focus[0] * 100}% ${focus[1] * 100}%` })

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

/** One month on the rail: its name by a small square on the line, then its events. */
function Month({ month, past = false, ...entry }: { month: TimelineMonth<ProtoEvent> } & Omit<EntryProps, 'event'>) {
  const id = `month-${month.month.slice(0, 7)}${past ? '-past' : ''}`
  return (
    <section className={styles.month} aria-labelledby={id}>
      <h3 id={id} className={`${ui.sectionTitle} ${styles.monthTitle}`}>
        <span className={styles.monthMark} data-mark aria-hidden="true" />
        {formatMonth(month.month)}
      </h3>
      <ol className={styles.events} role="list">
        {month.events.map((event) => (
          <Entry key={event.id} event={event} past={past} {...entry} />
        ))}
      </ol>
    </section>
  )
}

interface EntryProps {
  event: ProtoEvent
  /** The events shown small, as a repeat of the one before, and those whose day is already given. */
  repeats: ReadonlySet<number>
  sameDays: ReadonlySet<number>
  today: string
  nextId: number | null
  /** Each event's picture: its own, or the campus photo it has on the landing. */
  photoOf: ReadonlyMap<number, NightPhoto>
  past?: boolean
}

/**
 * One event on the rail, all of it the way to its page but for its RSVP. In full: its picture, its
 * name and state, when, a line about it and where. As a repeat of the night before it: its name and when.
 */
function Entry({ event, repeats, sameDays, today, nextId, photoOf, past = false }: EntryProps) {
  const rsvp = useRsvp(event)
  const tag = timelineTag(event, today, nextId)
  const isNext = event.id === nextId
  const repeat = repeats.has(event.id)
  const photo = photoOf.get(event.id)
  const days = daysBetween(today, event.date)
  const { day, weekdayLong, monthLong } = dateParts(event.date)

  return (
    <li
      id={`event-${event.id}`}
      className={styles.entry}
      data-repeat={repeat || undefined}
      data-hue={KIND_HUE[event.kind]}
    >
      <span className={styles.node} data-mark data-event={event.id} aria-hidden="true" />
      {/* The day again, set large for the eye (once, by its first event); the line under the name
          reads the date out. */}
      {!sameDays.has(event.id) && (
        <span className={`${ui.name} ${styles.day}`} aria-hidden="true">
          {day}
        </span>
      )}

      {/* Before the name, so the name's link, which covers the row, covers it too. */}
      {!repeat && photo && <Picture className={styles.shot} src={rowSrc(photo)} alt="" name={event.title} shape={1} rounded />}

      <h4 className={`${ui.name} ${styles.name}`}>
        <Link className={styles.stretch} to={eventPath(event)}>
          {event.title}
        </Link>
        {tag && <span className={styles.tag}>{EVENT_TIMELINE.tags[tag]}</span>}
        <SampleTag show={event.placeholder} />
      </h4>
      <p className={styles.when}>
        <time dateTime={event.date}>
          {weekdayLong}, {monthLong} {day}
        </time>
        <span>{event.time}</span>
        {kindAddsInfo(event.kind, event.title) && <span className={styles.kind}>{event.kind}</span>}
        {/* How soon, for the next one; tonight's says so in its tag already. */}
        {isNext && days > 0 && <span>{EVENT_LINE.when(days)}</span>}
      </p>
      {!repeat && (
        <>
          {event.text && <p className={styles.text}>{event.text}</p>}
          {event.place && <p className={styles.place}>{event.place}</p>}
        </>
      )}
      {!past && <RsvpButton rsvp={rsvp} prominent={isNext} className={`${styles.rsvp} ${isNext ? '' : styles.quiet}`} />}
      <RsvpForm rsvp={rsvp} className={styles.form} />
      {isNext && photo && <NextPhoto photo={photo} />}
    </li>
  )
}

/** A photo's copy for the square beside an event: a small one, from whichever server has it. */
const rowSrc = (photo: NightPhoto) => (photo.credit ? photo.readable : coverUrl(photo.src, ROW_PHOTO_WIDTH))

/** On a phone, where there's no room for a picture beside each event: the next night's, under it. */
function NextPhoto({ photo }: { photo: NightPhoto }) {
  const [gone, setGone] = useState(false)
  if (gone) return null
  return (
    <figure className={styles.nextPhoto}>
      <img src={coverUrl(photo.src, OWN_PHOTO_WIDTH)} srcSet={photo.srcSet} sizes="(max-width: 640px) 90vw, 1px" alt={photo.alt} loading="lazy" decoding="async" style={focusOf(photo)} onError={() => setGone(true)} />
      {photo.credit && (
        <figcaption>
          <PhotoCredit credit={photo.credit} />
        </figcaption>
      )}
    </figure>
  )
}

/** Nothing coming up: one node on the rail that says so, and the ways to hear first. */
function Empty() {
  return (
    <section className={styles.entry} data-empty="" aria-labelledby="timeline-empty">
      <span className={styles.node} data-mark aria-hidden="true" />
      <h2 id="timeline-empty" className={`${ui.name} ${styles.name}`}>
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
    </section>
  )
}
