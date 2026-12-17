import type { ReactNode } from 'react'
import { Link, useLoaderData } from 'react-router'
import type { Hackathon, Win } from '../../shared/api'
import { newestWins } from '../components/accolade'
import { placeOf, standingLine } from '../components/hackathonLine'
import { HackathonName } from '../components/HackathonName'
import { PageIntro } from '../components/PageIntro'
import { WinRow } from '../components/WinPrints'
import ui from '../components/ui.module.css'
import { COMPETE_COPY, COMPETE_INTRO, COMPETE_SECTIONS, HACKATHON_FACTS, type CompeteSection } from '../content/compete'
import { ROUTE, STATUS } from '../content/grants'
import { CARD } from '../content/hackathons'
import { formatRange } from '../lib/dates'
import { nextHackathons } from '../lib/nextHackathons'
import styles from './Compete.module.css'

export interface CompeteData {
  hackathons: Hackathon[]
  wins: Win[]
}

/** One of Compete's pages, previewed: its title with the way in across from it, then a taste of the page itself. */
function Preview({ section, children }: { section: CompeteSection; children: ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={`${section.id}-title`}>
      <header className={styles.head}>
        <h2 id={`${section.id}-title`} className={ui.sectionTitle}>
          {section.title}
        </h2>
        <Link className={ui.textLink} to={section.to}>
          {section.more}
        </Link>
        <p className={styles.text}>{section.text}</p>
      </header>
      {children}
    </section>
  )
}

/** How many hackathons the list shows before the way to the rest. */
const OPEN_LIST = 5

/** The next hackathons that can still be applied to: the dates large, then where, then what's left before it. */
function OpenHackathons({ hackathons }: { hackathons: readonly Hackathon[] }) {
  const open = nextHackathons(hackathons, OPEN_LIST)
  if (open.length === 0) return <p className={styles.quiet}>{COMPETE_COPY.noTrips}</p>

  return (
    <ol className={ui.rows} role="list">
      {open.map((hackathon) => (
        <li key={hackathon.id} className={styles.hackathon} data-hue="iris">
          <p className={`${ui.name} ${styles.dates}`}>{formatRange(hackathon.starts, hackathon.ends)}</p>
          <div>
            <h3 className={ui.name}>
              <HackathonName hackathon={hackathon} className={styles.stretch} />
            </h3>
            <p className={styles.facts}>
              <span>{placeOf(hackathon)}</span>
              {hackathon.travelCovered && <span>{CARD.travelCovered}</span>}
            </p>
          </div>
          <p className={styles.standing}>
            {standingLine(hackathon)}
            {hackathon.buGoing > 0 && <span className={styles.going}>{COMPETE_COPY.going(hackathon.buGoing)}</span>}
          </p>
        </li>
      ))}
    </ol>
  )
}

/** The fund's offer in one figure, what it's for and the list to join meanwhile, then how it'll work as four stops. */
function FundTaste() {
  return (
    <>
      <div className={styles.fund}>
        <p className={styles.amount}>{COMPETE_COPY.amount}</p>
        <div className={styles.offer}>
          <p>{COMPETE_COPY.offerLine}</p>
          <p className={styles.soon}>
            <strong>{STATUS.word}</strong> {STATUS.text}
          </p>
          <Link className={ui.textLink} to="/compete/travel-fund#interest">
            {COMPETE_COPY.joinList}
          </Link>
        </div>
      </div>
      <ol className={styles.stops} role="list">
        {ROUTE.stops.map((stop, index) => (
          <li key={stop.title} className={ui.name}>
            <span className={styles.stopNumber}>{index + 1}</span> {stop.title}
          </li>
        ))}
      </ol>
    </>
  )
}

/**
 * The Compete landing: a few words on what a hackathon is, then a taste of each page in the order
 * you'd live it (go, get there, win), each with the way in to the rest.
 */
export function Compete() {
  const { hackathons, wins } = useLoaderData<CompeteData>()

  return (
    <div className={ui.page}>
      <PageIntro intro={COMPETE_INTRO} />

      <ul className={styles.what} aria-label="What a hackathon is">
        {HACKATHON_FACTS.map((fact) => (
          <li key={fact.unit}>
            <p className={styles.figure} data-fog-clear>
              {fact.figure} {fact.unit}
            </p>
            <p className={styles.factText} data-fog-clear>{fact.text}</p>
          </li>
        ))}
      </ul>

      <Preview section={COMPETE_SECTIONS.hackathons}>
        <OpenHackathons hackathons={hackathons} />
      </Preview>
      <Preview section={COMPETE_SECTIONS.fund}>
        <FundTaste />
      </Preview>
      <Preview section={COMPETE_SECTIONS.wins}>
        {wins.length === 0 ? (
          <p className={styles.quiet}>{COMPETE_COPY.noWins}</p>
        ) : (
          <div data-hue="rose">
            <WinRow wins={newestWins(wins, 3)} />
          </div>
        )}
      </Preview>
    </div>
  )
}
