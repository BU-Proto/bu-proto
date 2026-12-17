import { Link, useLoaderData } from 'react-router'
import type { Hackathon, Win } from '../../shared/api'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { COMPETE_ABOUT, COMPETE_INTRO, COMPETE_NOW, COMPETE_PARTS, type CompetePart } from '../content/compete'
import { formatDay } from '../lib/dates'
import { upcomingHackathons } from '../lib/hackathons'
import { tallyWins } from '../lib/wins'
import styles from './Compete.module.css'

export interface CompeteData {
  hackathons: Hackathon[]
  wins: Win[]
}

/**
 * The landing for hackathons, the travel fund and the wins: a short intro, then a card into each
 * page, in the order you'd live them (go, get there, win), each saying where it stands right now.
 */
export function Compete() {
  const { hackathons, wins } = useLoaderData<CompeteData>()
  const next = upcomingHackathons(hackathons)[0]
  const now: Record<CompetePart['to'], string> = {
    '/compete/hackathons': next ? COMPETE_NOW.next(next.name, formatDay(next.starts)) : COMPETE_NOW.noTrips,
    '/compete/travel-fund': COMPETE_NOW.fund,
    '/compete/wins': COMPETE_NOW.wins(tallyWins(wins).wins),
  }

  return (
    <div className={ui.page}>
      <PageIntro intro={COMPETE_INTRO} />

      <div className={styles.about}>
        {COMPETE_ABOUT.map((line) => (
          <p key={line} data-fog-clear>
            {line}
          </p>
        ))}
      </div>

      <nav aria-label={COMPETE_NOW.label}>
        <ol className={styles.parts}>
          {COMPETE_PARTS.map((part, index) => (
            <li key={part.to} data-hue={part.hue}>
              <Link className={styles.part} to={part.to}>
                <span className={styles.step}>
                  <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span> {part.step}
                </span>
                <span className={styles.name}>{part.name}</span>
                <span className={styles.text}>{part.text}</span>
                <span className={styles.now}>{now[part.to]}</span>
                <span className={styles.arrow} aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  )
}
