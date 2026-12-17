import { useState, type CSSProperties } from 'react'
import { Link, useLoaderData } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { DetailGallery, DetailLoadError, DetailNav, DetailPage, DetailRow, DetailRows, PeopleList, ProseBlocks, type Person } from '../components/DetailPage'
import { PhotoCredit } from '../components/PhotoCredit'
import { RsvpButton, RsvpForm } from '../components/Rsvp'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { EVENT_DETAIL, EVENT_NOT_FOUND, KIND_HUE } from '../content/events'
import { INVITE_ONLY } from '../content/founders'
import { BRAND } from '../content/site'
import { eventToIcs, icsFileName } from '../../shared/calendar'
import type { EventPageData } from '../lib/content'
import { dateParts, formatDay, isoToday } from '../lib/dates'
import { filled, neighboursOf } from '../lib/detail'
import { mergeHosts, parseEventProse } from '../lib/eventProse'
import { agendaLine, isPast, placeLines } from '../lib/events'
import { rememberImageRatio } from '../lib/imageRatio'
import { nightPhotos } from '../lib/nightCovers'
import { splitTimeline } from '../lib/timeline'
import { useRsvp } from '../lib/useRsvp'
import styles from './EventDetail.module.css'
import { eventPath } from '../lib/paths'

/** Width over height from which a picture is wide enough to run across the page. */
const WIDE_FROM = 1.25
/** The slot held for a picture whose shape isn't known yet: a Luma flyer's 4:5. */
const UNKNOWN_RATIO = 4 / 5
/** A title longer than this is a sentence, set a size down so it doesn't fill the screen. */
const LONG_TITLE = 32

const mapsUrl = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`

/** A credited photograph for an event with none of its own: the one its poster has on the landing. */
function stockPhoto(event: ProtoEvent, events: readonly ProtoEvent[]) {
  const coming = splitTimeline(events, isoToday()).upcoming.flatMap((month) => month.events)
  const at = coming.findIndex(({ id }) => id === event.id)
  return at < 0 ? nightPhotos([event])[0]! : nightPhotos(coming)[at]!
}

/**
 * An event's own page: the title, when and where and the way in, with its flyer beside them or its
 * photograph across the screen under them; then the write-up, the schedule and the hosts as rows,
 * the photos, and the events either side.
 */
export function EventDetail() {
  const { event, events, photoRatio } = useLoaderData<EventPageData>()
  const { previous, next } = neighboursOf(events, event.id)
  const neighbour = (other: ProtoEvent) => ({ to: eventPath(other), name: other.title, meta: formatDay(other.date) })

  return (
    <DetailPage>
      <title>{`${event.title} · ${BRAND.fullName}`}</title>
      {/* Keyed by id: moving to the next event starts its RSVP, and its picture's shape, afresh. */}
      <Opening key={event.id} event={event} events={events} photoRatio={photoRatio} />
      <Body event={event} />
      <DetailGallery title={EVENT_DETAIL.gallery} images={event.gallery ?? []} label={event.title} />
      <DetailNav
        label={EVENT_DETAIL.navLabel}
        previousLabel={EVENT_DETAIL.previous}
        nextLabel={EVENT_DETAIL.next}
        previous={previous && neighbour(previous)}
        next={next && neighbour(next)}
        // Back to the events page with this one in view on its timeline (components/EventTimeline).
        all={{ to: `/events#event-${event.id}`, label: EVENT_DETAIL.allEvents }}
      />
    </DetailPage>
  )
}

/** The first screen. The shape of the event's own picture decides where it goes; one that can't be had is left out. */
function Opening({ event, events, photoRatio }: { event: ProtoEvent; events: readonly ProtoEvent[]; photoRatio: number | null }) {
  const past = isPast(event.date)
  const rsvp = useRsvp(event)
  const [gone, setGone] = useState(false)
  // Usually measured before the page rendered (see fetchEventPage). When it couldn't be, the
  // picture holds a flyer's slot and reports its real shape once it has loaded.
  const [ownRatio, setOwnRatio] = useState(photoRatio)
  const measure = (image: HTMLImageElement) => {
    if (!event.photo || image.naturalWidth === 0 || image.naturalHeight === 0) return
    const ratio = image.naturalWidth / image.naturalHeight
    rememberImageRatio(event.photo, ratio)
    setOwnRatio(ratio)
  }
  const ratio = ownRatio ?? UNKNOWN_RATIO
  const flyer = Boolean(event.photo) && !gone && ratio < WIDE_FROM
  const stock = event.photo ? null : stockPhoto(event, events)

  const pageUrl = `${window.location.origin}${eventPath(event)}`
  const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(eventToIcs(event, pageUrl))}`
  const { day, monthLong, weekdayLong } = dateParts(event.date)
  const place = event.place ? placeLines(event.place) : null

  return (
    <header className={styles.opening} data-flyer={flyer || undefined}>
      <div className={styles.head} data-ground-after="">
        <h1 className={ui.introTitle} data-long={event.title.length > LONG_TITLE || undefined} data-fog-clear>
          {event.title}
          <SampleTag show={event.placeholder} />
        </h1>
        {/* An invite-only night says who it's for and how to get in. */}
        {event.inviteOnly && (
          <p className={ui.introLede} data-fog-clear>
            {INVITE_ONLY.text}{' '}
            <Link className={ui.textLink} to={INVITE_ONLY.link.href}>
              {INVITE_ONLY.link.label}
            </Link>
          </p>
        )}
        {filled(event.text) && (
          <p className={ui.introLede} data-fog-clear>
            {event.text}
          </p>
        )}
        <div className={styles.entry}>
          <dl className={styles.facts}>
            <div data-hue={KIND_HUE[event.kind]}>
              <dt className={ui.srOnly}>{EVENT_DETAIL.when}</dt>
              <dd data-fog-clear>
                <time className={`${ui.name} ${styles.day}`} dateTime={event.date}>
                  {weekdayLong}, {monthLong} {day}
                  {past && `, ${event.date.slice(0, 4)}`}
                </time>
                <span>{event.time}</span>
              </dd>
            </div>
            {place && (
              <div>
                <dt className={ui.srOnly}>{EVENT_DETAIL.where}</dt>
                <dd data-fog-clear>
                  <span className={ui.name}>{place.name}</span>
                  {place.address && <span>{place.address}</span>}
                  <a className={ui.textLink} href={mapsUrl(event.place)} target="_blank" rel="noopener noreferrer">
                    {EVENT_DETAIL.map} <span aria-hidden="true">↗</span>
                    <span className={ui.srOnly}> (opens in a new tab)</span>
                  </a>
                </dd>
              </div>
            )}
          </dl>
          {past ? (
            <p className={styles.over} data-fog-clear>
              {EVENT_DETAIL.past}
            </p>
          ) : (
            <div className={styles.actions}>
              <RsvpButton rsvp={rsvp} prominent />
              <a className={ui.textLink} href={ics} download={icsFileName(event.title)} data-fog-clear>
                {EVENT_DETAIL.addToCalendar}
              </a>
            </div>
          )}
        </div>
        <RsvpForm rsvp={rsvp} className={`${ui.panelDeep} ${styles.rsvp}`} />
      </div>

      {event.photo && !gone && (
        <img
          className={flyer ? styles.flyer : styles.wide}
          src={event.photo}
          alt={`The picture for ${event.title}`}
          style={{ '--ratio': ratio } as CSSProperties}
          fetchPriority="high"
          onLoad={({ currentTarget }) => measure(currentTarget)}
          onError={() => setGone(true)}
        />
      )}
      {stock && !gone && (
        <figure className={styles.stock}>
          <img
            className={styles.wide}
            src={stock.src}
            srcSet={stock.srcSet}
            sizes="100vw"
            alt={stock.alt}
            style={{ objectPosition: `${stock.focus[0] * 100}% ${stock.focus[1] * 100}%` }}
            fetchPriority="high"
            onError={() => setGone(true)}
          />
          {stock.credit && (
            <figcaption>
              <PhotoCredit credit={stock.credit} />
            </figcaption>
          )}
        </figure>
      )}
    </header>
  )
}

/**
 * Under the opening: the write-up part by part, each under its own heading, then the schedule and
 * the hosts. What comes before the text's first heading takes the page's own ("What to expect"),
 * unless the text already has a part by that name.
 */
function Body({ event }: { event: ProtoEvent }) {
  // The opening has the lede, so a write-up that starts by repeating it is trimmed.
  const { sections, hostedBy } = parseEventProse(event.description, { lede: event.text, date: event.date })
  // A "Hosted by A | B" line at the foot of the write-up names hosts too.
  const hosts: Person[] = mergeHosts<Person>(event.hosts ?? [], hostedBy)
  const agenda = event.agenda ?? []
  if (sections.length === 0 && agenda.length === 0 && hosts.length === 0) return null

  const label = isPast(event.date) ? EVENT_DETAIL.recap : EVENT_DETAIL.about
  const labelTaken = sections.some((section) => section.heading?.toLowerCase() === label.toLowerCase())
  return (
    <DetailRows>
      {sections.map((section, index) => (
        <DetailRow key={index} id={`write-up-${index}`} title={section.heading ?? (labelTaken ? null : label)}>
          <ProseBlocks blocks={section.blocks} />
        </DetailRow>
      ))}
      {agenda.length > 0 && (
        <DetailRow id="schedule" title={EVENT_DETAIL.schedule}>
          <Schedule agenda={agenda} />
        </DetailRow>
      )}
      {hosts.length > 0 && (
        <DetailRow id="hosts" title={EVENT_DETAIL.hosts}>
          <PeopleList people={hosts} />
        </DetailRow>
      )}
    </DetailRows>
  )
}

/** The run of show: each line's time in a column of its own. */
function Schedule({ agenda }: { agenda: readonly string[] }) {
  return (
    <ol className={styles.agenda} role="list">
      {agenda.map((line, index) => {
        const { time, what } = agendaLine(line)
        return (
          <li key={`${line}-${index}`}>
            {time && <span className={styles.agendaTime}>{time}</span>}
            <span className={time ? undefined : styles.agendaWhole}>{what}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function EventLoadError() {
  return <DetailLoadError copy={EVENT_NOT_FOUND} to="/events" />
}
