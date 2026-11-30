import { Link } from 'react-router'
import { GroupTabs } from '../components/GroupTabs'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { COMPETITIONS, COMPETITIONS_INTRO, COMPETITIONS_PAGE, type Competition } from '../content/competitions'
import { daysUntil } from '../lib/dates'
import styles from './PitchCompetitions.module.css'

/** Upcoming firm deadlines first (soonest first), then the rest in the order they're listed. */
function byDeadline(list: readonly Competition[]): Competition[] {
  const open = (item: Competition) => (item.deadline && daysUntil(item.deadline) >= 0 ? item.deadline : null)
  return [...list].sort((a, b) => {
    const da = open(a)
    const db = open(b)
    if (da && db) return da.localeCompare(db)
    if (da) return -1
    if (db) return 1
    return 0
  })
}

/** One competition as a ruled row: its name, who can enter, what it is, the dates, the way out. */
function Entry({ item }: { item: Competition }) {
  const days = item.deadline ? daysUntil(item.deadline) : -1
  return (
    <li className={styles.entry} data-fog-clear="box">
      <h3 className={styles.name}>{item.name}</h3>
      <p className={styles.who}>
        {item.host}. {item.who}.
      </p>
      <p className={styles.offer}>{item.offer}</p>
      <p className={styles.dates}>
        {item.dates}
        {days >= 0 && ` ${COMPETITIONS_PAGE.left(days)}.`}
      </p>
      <a className={ui.textLink} href={item.href} target="_blank" rel="noopener noreferrer">
        {COMPETITIONS_PAGE.official}
        <span className={ui.srOnly}> for {item.name} (opens in a new tab)</span>
      </a>
    </li>
  )
}

function Section({ id, title, lede, items }: { id: string; title: string; lede: string; items: Competition[] }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={`${ui.sectionTitle} ${styles.heading}`} data-fog-clear>
        {title}
      </h2>
      <p className={styles.lede} data-fog-clear>
        {lede}
      </p>
      <ul className={styles.list}>
        {items.map((item) => (
          <Entry key={item.name} item={item} />
        ))}
      </ul>
    </section>
  )
}

/**
 * The Business group's pitch competitions, its answer to the Engineering group's hackathons: the
 * ones open to anyone first, then each school's own, as ruled rows with the dates and the way out.
 */
export function PitchCompetitions() {
  const open = byDeadline(COMPETITIONS.filter((item) => item.open))
  const schools = byDeadline(COMPETITIONS.filter((item) => !item.open))
  return (
    <div className={ui.page}>
      <GroupTabs slug="business" />
      <PageIntro intro={COMPETITIONS_INTRO} />

      <Section id="open-to-anyone" {...COMPETITIONS_PAGE.open} items={open} />
      <Section id="at-a-school" {...COMPETITIONS_PAGE.schools} items={schools} />

      <p className={styles.note} data-fog-clear>
        {COMPETITIONS_PAGE.note}
      </p>
      <p className={styles.note} data-fog-clear>
        {COMPETITIONS_PAGE.outro.text}{' '}
        <Link className={ui.textLink} to={COMPETITIONS_PAGE.outro.link.href}>
          {COMPETITIONS_PAGE.outro.link.label}
        </Link>
      </p>
    </div>
  )
}
