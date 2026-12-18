import { useLoaderData } from 'react-router'
import type { Hackathon } from '../../shared/api'
import { CompeteTabs } from '../components/CompeteTabs'
import { HackathonName } from '../components/HackathonName'
import { PageIntro } from '../components/PageIntro'
import { Picture } from '../components/Picture'
import { Status } from '../components/Status'
import ui from '../components/ui.module.css'
import { CARD, HACKATHONS_EMPTY, HACKATHONS_INTRO, MODE_LABEL, TRAVEL_NOTE } from '../content/hackathons'
import { formatDay, formatMonth, formatRange } from '../lib/dates'
import { statusOf, upcomingHackathons } from '../lib/hackathons'
import { standingOf } from '../lib/nextHackathons'
import styles from './Hackathons.module.css'

/** "hackrpi.com" from its URL, so the card says where it goes. */
function hostOf(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** Where it is and how it's run. "Online" once, not as both the city and the format. */
function placeLine(hackathon: Hackathon): string[] {
  if (hackathon.mode === 'online') return [MODE_LABEL.online]
  return [hackathon.location, MODE_LABEL[hackathon.mode]]
}

/**
 * The card's first fact: the day to apply by and where applications stand, when that day is a real
 * one. A listing from MLH has none, so its card says how soon it starts instead.
 */
function Standing({ hackathon }: { hackathon: Hackathon }) {
  const standing = standingOf(hackathon)
  if (standing.to === 'now' || standing.to === 'start') {
    return (
      <div>
        <dt>{standing.to === 'now' ? CARD.started : CARD.starts}</dt>
        <dd>{standing.to === 'now' ? CARD.now : CARD.startsIn(standing.days)}</dd>
      </div>
    )
  }
  return (
    <div>
      <dt>{CARD.applyBy}</dt>
      <dd>
        {formatDay(hackathon.applyBy)}
        <Status status={statusOf(hackathon)} />
      </dd>
    </div>
  )
}

function HackathonCard({ hackathon }: { hackathon: Hackathon }) {
  const host = hackathon.href ? hostOf(hackathon.href) : ''
  const [place, mode] = placeLine(hackathon)

  return (
    <li className={styles.card} data-linked={host !== ''} data-fog-clear="box">
      {/* The name is under it, so the art is only for the eye. MLH renames its images now and then:
          a photo that has gone leaves the name on a flat ink (Picture), and its logo with it. */}
      <div className={styles.art} aria-hidden="true">
        <Picture className={styles.photo} src={hackathon.photo} alt="" name={hackathon.name} shape={16 / 9} />
        {hackathon.logo && <img className={styles.logo} src={hackathon.logo} alt="" loading="lazy" decoding="async" onError={({ currentTarget }) => (currentTarget.hidden = true)} />}
      </div>

      <div className={styles.body}>
        <h3 className={ui.name}>
          <HackathonName hackathon={hackathon} className={styles.cardLink} />
        </h3>
        <p className={styles.when}>{formatRange(hackathon.starts, hackathon.ends)}</p>
        <p className={styles.where}>
          <span>{place}</span>
          {mode && <span>{mode}</span>}
        </p>

        <dl className={styles.facts}>
          <Standing hackathon={hackathon} />
          <div>
            <dt>{CARD.travel}</dt>
            <dd data-covered={hackathon.travelCovered}>{hackathon.travelCovered ? CARD.covered : CARD.notConfirmed}</dd>
          </div>
        </dl>
        {hackathon.buGoing > 0 && <p className={styles.going}>{CARD.going(hackathon.buGoing)}</p>}

        {host && <p className={styles.host}>{host}</p>}
      </div>
    </li>
  )
}

/** Upcoming hackathons as cards, grouped by the month they start in. Part of Compete. */
export function Hackathons() {
  const months = new Map<string, Hackathon[]>()
  for (const hackathon of upcomingHackathons(useLoaderData<Hackathon[]>())) {
    const month = formatMonth(hackathon.starts)
    months.set(month, [...(months.get(month) ?? []), hackathon])
  }

  return (
    // The trips are the month's beat, so the page is in iris (see the palette in index.css).
    <div className={ui.page} data-hue="iris">
      <CompeteTabs />
      <PageIntro intro={HACKATHONS_INTRO} />

      {months.size === 0 && (
        <p className={ui.panel} data-fog-clear>
          {HACKATHONS_EMPTY}
        </p>
      )}

      {[...months].map(([month, items]) => (
        <section key={month} className={styles.month} aria-label={month}>
          <h2 className={styles.monthName} data-fog-clear>
            {month}
          </h2>
          <ul className={styles.grid} role="list">
            {items.map((hackathon) => (
              <HackathonCard key={hackathon.id} hackathon={hackathon} />
            ))}
          </ul>
        </section>
      ))}

      <p className={styles.footnote} data-fog-clear>
        {TRAVEL_NOTE}
      </p>
    </div>
  )
}
