import { Link } from 'react-router'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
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

/**
 * One competition as a ruled row: its name with whose it is and who can enter, what it is, and the
 * dates against the right margin. The whole row opens its official page.
 */
function Entry({ item }: { item: Competition }) {
  const days = item.deadline ? daysUntil(item.deadline) : -1
  return (
    <li className={styles.entry} data-reveal="rise">
      <div className={styles.who}>
        <h3 className={ui.name}>
          <a className={styles.out} href={item.href} target="_blank" rel="noopener noreferrer">
            {item.name}
            <span className={ui.srOnly}> (opens in a new tab)</span>
          </a>
        </h3>
        <p className={ui.small}>
          {item.host}. {item.who}.
        </p>
      </div>
      <p className={styles.offer}>{item.offer}</p>
      <div className={styles.dates}>
        {days >= 0 && <p className={ui.name}>{COMPETITIONS_PAGE.left(days)}</p>}
        <p className={ui.small}>{item.dates}</p>
        <p className={styles.official} aria-hidden="true">
          {COMPETITIONS_PAGE.official} ↗
        </p>
      </div>
    </li>
  )
}

function Section({ id, title, lede, items }: { id: string; title: string; lede: string; items: Competition[] }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <header className={ui.sectionHead} data-reveal="rise">
        <h2 id={id} className={ui.sectionTitle}>
          {title}
        </h2>
        <p className={ui.sectionLede}>{lede}</p>
      </header>
      <ul className={ui.rows}>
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
  const revealRef = useReveal<HTMLDivElement>()
  return (
    <div ref={revealRef} className={`${motion.reveal} ${ui.page} ${styles.page}`}>
      <PageIntro intro={COMPETITIONS_INTRO} />

      <Section id="open-to-anyone" {...COMPETITIONS_PAGE.open} items={open} />
      <Section id="at-a-school" {...COMPETITIONS_PAGE.schools} items={schools} />

      <div className={styles.notes}>
        <p>{COMPETITIONS_PAGE.note}</p>
        <p>
          {COMPETITIONS_PAGE.outro.text}{' '}
          <Link className={ui.textLink} to={COMPETITIONS_PAGE.outro.link.href}>
            {COMPETITIONS_PAGE.outro.link.label}
          </Link>
        </p>
      </div>
    </div>
  )
}
