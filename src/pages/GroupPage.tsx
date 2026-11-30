import { Link, useLoaderData } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { GroupTabs } from '../components/GroupTabs'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { KIND_GROUP } from '../content/events'
import { GROUP_PAGE, GROUPS, type GroupSlug } from '../content/groups'
import { CONTACT_EMAIL } from '../content/legal'
import { dateParts, daysUntil } from '../lib/dates'
import { eventPath } from '../lib/paths'
import styles from './GroupPage.module.css'

/** How many of the group's next nights the page lists. */
const NEXT_COUNT = 4

/**
 * A group's own page: what it's for, what it runs as a ruled list on the ground, its next nights
 * from the calendar, and how to help run it.
 */
export function GroupPage({ slug }: { slug: GroupSlug }) {
  const group = GROUPS[slug]
  const events = useLoaderData<ProtoEvent[]>()
  const next = events
    .filter((event) => KIND_GROUP[event.kind] === group.name && daysUntil(event.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, NEXT_COUNT)

  return (
    <div className={ui.page}>
      <GroupTabs slug={slug} />
      <PageIntro intro={{ path: `~/proto/${slug}`, title: group.title, lede: group.lede }}>
        {group.note && (
          <p className={styles.note} data-fog-clear>
            {group.note}
          </p>
        )}
      </PageIntro>

      <section aria-labelledby="runs">
        <h2 id="runs" className={`${ui.sectionTitle} ${styles.heading}`} data-fog-clear>
          {GROUP_PAGE.runs}
        </h2>
        <ul className={styles.list}>
          {group.activities.map((activity) => (
            <li key={activity.name} className={styles.activity} data-fog-clear="box">
              <h3 className={styles.activityName}>{activity.name}</h3>
              <p className={styles.activityText}>{activity.text}</p>
              {activity.link && (
                <Link className={ui.textLink} to={activity.link.href}>
                  {activity.link.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
        <p className={styles.welcome} data-fog-clear>
          {GROUP_PAGE.welcome}
        </p>
      </section>

      <section aria-labelledby="next">
        <div className={ui.sectionHead}>
          <h2 id="next" className={ui.sectionTitle} data-fog-clear>
            {GROUP_PAGE.next}
          </h2>
          <Link className={ui.textLink} to="/events">
            {GROUP_PAGE.allEvents}
          </Link>
        </div>
        {next.length === 0 ? (
          <p className={styles.empty} data-fog-clear>
            {group.empty}{' '}
            <Link className={ui.textLink} to="/join">
              Join Proto
            </Link>
          </p>
        ) : (
          <ol className={styles.list}>
            {next.map((event) => {
              const { day, month, weekday } = dateParts(event.date)
              return (
                <li key={event.id} className={styles.event} data-fog-clear="box">
                  <span className={styles.date}>
                    <span className={styles.day}>{day}</span>
                    <span className={styles.month}>
                      {month}
                      <br />
                      {weekday}
                    </span>
                  </span>
                  <span className={styles.eventWords}>
                    <Link className={styles.eventTitle} to={eventPath(event)}>
                      {event.title}
                    </Link>
                    <span className={styles.eventMeta}>{event.kind}</span>
                    <span className={styles.eventMeta}>
                      {event.time}, {event.place}
                    </span>
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      <p className={styles.help} data-fog-clear>
        {group.help}{' '}
        <a className={ui.textLink} href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
      </p>
    </div>
  )
}

export const EngineeringGroup = () => <GroupPage slug="engineering" />
export const BusinessGroup = () => <GroupPage slug="business" />
