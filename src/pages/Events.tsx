import { Link, useLoaderData } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EventCalendar } from '../components/EventCalendar'
import { Firesides } from '../components/Firesides'
import { FitPicture } from '../components/FitPicture'
import { GroupLine } from '../components/GroupLine'
import { PageIntro } from '../components/PageIntro'
import { RsvpButton, RsvpForm } from '../components/Rsvp'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { EVENT_COVERS, type CoverPhoto } from '../content/covers'
import { BUILD_NIGHT, EVENTS_CALENDAR, EVENTS_EMPTY, EVENTS_INTRO, KIND_HUE, NEXT_EVENT } from '../content/events'
import { INVITE_ONLY } from '../content/founders'
import { dateParts, daysUntil } from '../lib/dates'
import { kindAddsInfo } from '../lib/events'
import { useRsvp } from '../lib/useRsvp'
import styles from './Events.module.css'
import { eventPath } from '../lib/paths'

const BUILD_NIGHT_COVER = EVENT_COVERS['Build night']

/** The BU building an event without a photo of its own opens with, matched to its kind. */
const stockCover = (event: ProtoEvent) => EVENT_COVERS[event.kind] ?? BUILD_NIGHT_COVER

/**
 * What's coming up: the next event set large with its photo, then the calendar (components/
 * EventCalendar), a month at a time with each day's events beside it and the whole list under it,
 * then the firesides. Past events are left off, but for this month's in the calendar; each
 * event's own page links to its neighbours.
 */
export function Events() {
  const events = useLoaderData<ProtoEvent[]>()
  const upcoming = events
    .filter((event) => daysUntil(event.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  const [next] = upcoming
  const nextBuildNight = upcoming.find((event) => event.kind === 'Build night')

  return (
    <div className={`${ui.page} ${styles.page}`}>
      {/* The intro and build night's note side by side: the ground drains in under both. */}
      <div className={styles.head} data-ground-after="">
        <PageIntro intro={EVENTS_INTRO} groundAfter={false} />
        <BuildNight next={nextBuildNight} />
      </div>

      {next ? <NextEvent key={next.id} event={next} /> : <Empty />}

      {/* Every event by its day, after the next one: the page's way to see what's on and when. */}
      {next && (
        <section className={styles.calendar} aria-labelledby="calendar-title">
          <h2 id="calendar-title" className={ui.sectionTitle} data-fog-clear>
            {EVENTS_CALENDAR.title}
          </h2>
          <EventCalendar events={events} />
        </section>
      )}

      <Firesides events={events} />
    </div>
  )
}

/** The weekly beat, beside the intro. It names the next build night only when one is on the list. */
function BuildNight({ next }: { next: ProtoEvent | undefined }) {
  const date = next && dateParts(next.date)
  return (
    <aside className={styles.rhythm} data-hue={KIND_HUE['Build night']} aria-label={BUILD_NIGHT.title}>
      <p className={styles.rhythmTitle} data-fog-clear>
        {BUILD_NIGHT.title}
      </p>
      <p className={styles.rhythmText} data-fog-clear>
        {BUILD_NIGHT.text}
      </p>
      {next && date && (
        <p className={styles.rhythmText} data-fog-clear>
          {BUILD_NIGHT.next}{' '}
          <Link className={ui.textLink} to={eventPath(next)}>
            {date.weekdayLong}, {date.monthLong} {date.day}
          </Link>
        </p>
      )}
    </aside>
  )
}

/**
 * A photo for the lead, printed in the field's inks and grain (see FitPicture), credited when it's
 * one of the stock campus covers.
 */
function Cover({ src, alt, credit }: { src: string; alt: string; credit?: CoverPhoto }) {
  return (
    <figure className={styles.cover}>
      <div className={styles.coverPicture}>
        <FitPicture src={src} alt={alt} loading="eager" />
      </div>
      {credit && (
        <figcaption className={styles.credit}>
          Photo by {credit.author},{' '}
          <a href={credit.source} target="_blank" rel="noopener noreferrer">
            {credit.license} via Wikimedia Commons
          </a>
        </figcaption>
      )}
    </figure>
  )
}

/** The next event: its photo beside the date set large, the details, and the RSVP. */
function NextEvent({ event }: { event: ProtoEvent }) {
  const rsvp = useRsvp(event)
  const { day, monthLong, weekdayLong } = dateParts(event.date)
  // No photo of its own yet: the BU building matched to its kind, as on the event's own page.
  const stock = stockCover(event)

  return (
    <article className={styles.lead} data-hue={KIND_HUE[event.kind]} aria-labelledby="next-event">
      {event.photo ? <Cover src={event.photo} alt="" /> : <Cover src={stock.src} alt={stock.alt} credit={stock} />}

      <div className={styles.leadBody}>
        <p className={styles.date}>
          <span className={styles.day}>{day}</span>
          <span className={styles.dateRest}>
            {monthLong}
            <br />
            {weekdayLong}
            <br />
            <span className={styles.countdown}>{NEXT_EVENT.when(daysUntil(event.date))}</span>
          </span>
        </p>

        <h2 id="next-event" className={styles.leadTitle}>
          <Link to={eventPath(event)}>{event.title}</Link>
          <SampleTag show={event.placeholder} />
        </h2>
        {/* Kind, time and place, set apart by space and tone rather than separators. */}
        <p className={styles.meta}>
          {kindAddsInfo(event.kind, event.title) && <span className={styles.kind}>{event.kind}</span>}
          <span>{event.time}</span>
          <span className={styles.place}>{event.place}</span>
        </p>
        <GroupLine event={event} className={styles.group} />
        <InviteLine event={event} />
        {event.text && <p className={styles.leadText}>{event.text}</p>}

        <div className={styles.actions}>
          <RsvpButton rsvp={rsvp} prominent />
          <Link className={ui.textLink} to={eventPath(event)}>
            {NEXT_EVENT.details}
            <span className={ui.srOnly}> about {event.title}</span>
          </Link>
        </div>
        <RsvpForm rsvp={rsvp} className={styles.leadRsvp} />
      </div>
    </article>
  )
}

/** Nothing scheduled: the same frame as the lead, with build night's room and a way to hear first. */
function Empty() {
  return (
    <section className={styles.lead} aria-labelledby="no-events">
      <Cover src={BUILD_NIGHT_COVER.src} alt={BUILD_NIGHT_COVER.alt} credit={BUILD_NIGHT_COVER} />
      <div className={`${styles.leadBody} ${styles.emptyBody}`}>
        <h2 id="no-events" className={styles.emptyTitle}>
          {EVENTS_EMPTY.title}
        </h2>
        <p className={styles.leadText}>{EVENTS_EMPTY.text}</p>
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

/** An invite-only night says who it's for. Nothing for the rest. */
function InviteLine({ event }: { event: ProtoEvent }) {
  if (!event.inviteOnly) return null
  return (
    <p className={styles.inviteLine} data-fog-clear>
      {INVITE_ONLY.text}
    </p>
  )
}
