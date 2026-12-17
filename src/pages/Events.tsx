import { Link, useLoaderData } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EventTimeline } from '../components/EventTimeline'
import ui from '../components/ui.module.css'
import { BUILD_NIGHT, EVENT_TIMELINE, FIRESIDES, KIND_HUE } from '../content/events'
import { dateParts, isoToday } from '../lib/dates'
import { eventPath } from '../lib/paths'
import { isFireside, splitTimeline } from '../lib/timeline'
import styles from './Events.module.css'

/**
 * Every event on one timeline (components/EventTimeline): what's coming by month, then what's
 * already happened. Beside it, held in view as the timeline scrolls past, the two nights that come
 * round again and again, each with when the next one is.
 */
export function Events() {
  const events = useLoaderData<ProtoEvent[]>()
  const upcoming = splitTimeline(events, isoToday()).upcoming.flatMap((month) => month.events)

  return (
    <div className={`${ui.page} ${styles.page}`}>
      <EventTimeline events={events} />
      <aside className={styles.beats} aria-label={EVENT_TIMELINE.beats}>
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
      </aside>
    </div>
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
      <p className={styles.beatTitle} data-fog-clear>{title}</p>
      <p className={styles.beatText} data-fog-clear>{text}</p>
      {next && date ? (
        <p className={styles.beatText} data-fog-clear>
          {lead}{' '}
          <Link className={ui.textLink} to={eventPath(next)}>
            {date.weekdayLong}, {date.monthLong} {date.day}
          </Link>
        </p>
      ) : (
        none && <p className={styles.beatText} data-fog-clear>{none}</p>
      )}
    </section>
  )
}
