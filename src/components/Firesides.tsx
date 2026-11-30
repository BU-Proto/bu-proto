import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { FIRESIDES } from '../content/events'
import { dateParts, daysUntil, formatMonth } from '../lib/dates'
import { eventPath } from '../lib/paths'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './Firesides.module.css'

/** A fireside: filed as one, or a panel from before the kind existed, named so in its title. */
const isFireside = (event: ProtoEvent) => event.kind === 'Fireside' || (event.kind === 'Panel' && /fireside/i.test(event.title))

/**
 * The firesides as a ruled list on the page: the ones coming up first, soonest first, then the
 * past ones, newest first and quieter. Only what the calendar says: the date, title and place.
 */
export function Firesides({ events }: { events: readonly ProtoEvent[] }) {
  const firesides = events.filter(isFireside)
  const upcoming = firesides.filter((event) => daysUntil(event.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))
  const past = firesides.filter((event) => daysUntil(event.date) < 0).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <section id={FIRESIDES.id} className={styles.firesides} aria-labelledby="firesides-title">
      <header className={styles.head}>
        <h2 id="firesides-title" className={ui.sectionTitle} data-fog-clear>
          {FIRESIDES.title}
        </h2>
        <p className={styles.lede} data-fog-clear>
          {FIRESIDES.lede}
        </p>
      </header>

      {firesides.length === 0 ? (
        <p className={styles.empty} data-fog-clear>
          {FIRESIDES.empty}{' '}
          <Link className={ui.textLink} to={FIRESIDES.join.href}>
            {FIRESIDES.join.label}
          </Link>
        </p>
      ) : (
        <>
          <FiresideList label={FIRESIDES.upcoming} events={upcoming} />
          <FiresideList label={FIRESIDES.past} events={past} past />
        </>
      )}
    </section>
  )
}

function FiresideList({ label, events, past = false }: { label: string; events: readonly ProtoEvent[]; past?: boolean }) {
  if (events.length === 0) return null
  return (
    <div className={styles.group}>
      <h3 className={styles.groupName} data-fog-clear>
        {label}
      </h3>
      <ol className={styles.list}>
        {events.map((event) => {
          const { day, monthLong } = dateParts(event.date)
          return (
            <li key={event.id} className={styles.row} data-past={past ? '' : undefined}>
              <time className={styles.date} dateTime={event.date} data-fog-clear>
                <span className={styles.day}>{day}</span>
                <span className={styles.month}>
                  {monthLong} {formatMonth(event.date).split(' ').at(-1)}
                </span>
              </time>
              <div className={styles.body}>
                <h4 className={styles.title} data-fog-clear>
                  {/* Stretched over the row, so a click anywhere opens the event's page. */}
                  <Link className={styles.link} to={eventPath(event)}>
                    {event.title}
                  </Link>
                  <SampleTag show={event.placeholder} />
                </h4>
                <p className={styles.place} data-fog-clear>
                  {event.place}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
