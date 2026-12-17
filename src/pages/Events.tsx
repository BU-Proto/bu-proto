import { Link, useLoaderData } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EventTimeline } from '../components/EventTimeline'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { BUILD_NIGHT, EVENT_TIMELINE, EVENTS_INTRO, FIRESIDES, KIND_HUE } from '../content/events'
import { dateParts, isoToday } from '../lib/dates'
import { eventPath } from '../lib/paths'
import { isFireside, splitTimeline } from '../lib/timeline'
import styles from './Events.module.css'

/**
 * Every event on one timeline (components/EventTimeline): what's coming by month, then what's
 * already happened. Over it, the two nights that come round again and again, each with when the next
 * one is.
 */
export function Events() {
  const events = useLoaderData<ProtoEvent[]>()
  const upcoming = splitTimeline(events, isoToday()).upcoming.flatMap((month) => month.events)

  return (
    <div className={`${ui.page} ${ui.column}`}>
      <PageIntro intro={EVENTS_INTRO}>
        <Subscribe />
      </PageIntro>
      <section className={styles.beats} aria-label={EVENT_TIMELINE.beats}>
        <Beat
          hue={KIND_HUE['Build night']}
          title={BUILD_NIGHT.title}
          text={BUILD_NIGHT.text}
          lead={BUILD_NIGHT.next}
          next={upcoming.find((event) => event.kind === 'Build night')}
        />
        <Beat
          id={FIRESIDES.id}
          hue={KIND_HUE.Fireside}
          title={FIRESIDES.title}
          text={FIRESIDES.lede}
          lead={FIRESIDES.next}
          next={upcoming.find(isFireside)}
          none={FIRESIDES.empty}
        />
      </section>
      <EventTimeline events={events} />
    </div>
  )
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
      <a className={ui.textLink} href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${feed}`)}`} target="_blank" rel="noopener noreferrer">
        {EVENT_TIMELINE.subscribe.google}
        <span className={ui.srOnly}> (opens in a new tab)</span>
      </a>
    </p>
  )
}

/** One night that comes round again: what it is, and the next one when it's on the list. */
function Beat({
  id,
  hue,
  title,
  text,
  lead,
  next,
  none,
}: {
  id?: string
  hue: string
  title: string
  text: string
  lead: string
  next: ProtoEvent | undefined
  none?: string
}) {
  const date = next && dateParts(next.date)
  return (
    <section id={id} className={styles.beat} data-hue={hue} aria-label={title}>
      <h2 className={ui.name} data-fog-clear>
        {title}
      </h2>
      <p data-fog-clear>{text}</p>
      {next && date ? (
        <p data-fog-clear>
          {lead}{' '}
          <Link className={ui.textLink} to={eventPath(next)}>
            {date.weekdayLong}, {date.monthLong} {date.day}
          </Link>
        </p>
      ) : (
        none && <p data-fog-clear>{none}</p>
      )}
    </section>
  )
}
