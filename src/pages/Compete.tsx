import type { ReactNode } from 'react'
import { Link, useLoaderData } from 'react-router'
import type { Hackathon, Win } from '../../shared/api'
import { newestWins } from '../components/accolade'
import { AccoladePlates } from '../components/Accolades'
import { PageIntro } from '../components/PageIntro'
import { SampleTag } from '../components/SampleTag'
import { Status } from '../components/Status'
import ui from '../components/ui.module.css'
import { WinTally } from '../components/WinTally'
import { COMPETE_COPY, COMPETE_INTRO, COMPETE_SECTIONS, HACKATHON_FACTS, type CompeteSection } from '../content/compete'
import { ROUTE, STATUS } from '../content/grants'
import { MODE_LABEL } from '../content/hackathons'
import { daysUntil, formatDay, formatRange } from '../lib/dates'
import { statusOf, upcomingHackathons } from '../lib/hackathons'
import styles from './Compete.module.css'

export interface CompeteData {
  hackathons: Hackathon[]
  wins: Win[]
}

/** Where it is and how it's run. "Online" once, not as both the city and the format. */
const placeOf = (hackathon: Hackathon) =>
  hackathon.mode === 'online' ? MODE_LABEL.online : `${hackathon.location} · ${MODE_LABEL[hackathon.mode]}`

/** A hackathon's name, out to its own site when it has one. */
function HackathonName({ hackathon, className }: { hackathon: Hackathon; className?: string }) {
  return (
    <span className={className}>
      {hackathon.href ? (
        <a className={styles.stretch} href={hackathon.href} target="_blank" rel="noopener noreferrer">
          {hackathon.name}
        </a>
      ) : (
        hackathon.name
      )}
      <SampleTag show={hackathon.placeholder} />
    </span>
  )
}

/**
 * One of Compete's pages, previewed: its number and step in its colour, a title in the landing's
 * print, a line on what's there and the way in across from it, then a taste of the page itself.
 */
function Preview({ section, index, children }: { section: CompeteSection; index: number; children: ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={`${section.id}-title`} data-hue={section.hue}>
      <header className={styles.head}>
        <div className={styles.headText}>
          <p className={styles.step} data-fog-clear>
            <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span> {section.step}
          </p>
          <h2 id={`${section.id}-title`} className={styles.title} data-fog-clear>
            {section.title}
          </h2>
          <p className={styles.text} data-fog-clear>
            {section.text}
          </p>
        </div>
        <Link className={styles.more} to={section.to}>
          {section.more} <span aria-hidden="true">→</span>
        </Link>
      </header>
      {children}
    </section>
  )
}

/** The next trip large, with when it starts and what we know about going; the few after it in rows. */
function NextTrips({ hackathons }: { hackathons: readonly Hackathon[] }) {
  const [next, ...after] = upcomingHackathons(hackathons)
  if (!next) return <p className={styles.quiet}>{COMPETE_COPY.noTrips}</p>
  const days = Math.max(0, daysUntil(next.starts))

  return (
    <div className={styles.trips}>
      <article className={styles.next}>
        <p className={styles.kicker}>
          {COMPETE_COPY.nextUp} · {COMPETE_COPY.startsIn(days)}
        </p>
        <h3 className={styles.nextName}>
          <HackathonName hackathon={next} />
        </h3>
        <p className={styles.nextWhen}>
          {formatRange(next.starts, next.ends)} · {placeOf(next)}
        </p>
        <ul className={styles.nextFacts}>
          <li>
            {COMPETE_COPY.applyBy} {formatDay(next.applyBy)} <Status status={statusOf(next)} />
          </li>
          {next.travelCovered && <li>{COMPETE_COPY.travelCovered}</li>}
          {next.buGoing > 0 && <li>{COMPETE_COPY.going(next.buGoing)}</li>}
        </ul>
      </article>

      {after.length > 0 && (
        <ol className={styles.later}>
          {after.slice(0, 3).map((hackathon) => (
            <li key={hackathon.id} className={styles.laterRow}>
              <span className={styles.laterWhen}>{formatRange(hackathon.starts, hackathon.ends)}</span>
              <HackathonName hackathon={hackathon} className={styles.laterName} />
              <span className={styles.laterWhere}>{placeOf(hackathon)}</span>
              <Status status={statusOf(hackathon)} className={styles.laterStatus} />
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/** The fund's offer in one figure, the way it'll work as four stops, and the list to join meanwhile. */
function FundTaste() {
  return (
    <div className={styles.fund}>
      <div className={styles.offer}>
        <p className={styles.amount}>{COMPETE_COPY.amount}</p>
        <p className={styles.offerLine}>{COMPETE_COPY.offerLine}</p>
        <p className={styles.soon}>
          <strong>{STATUS.word}</strong> {STATUS.text}{' '}
          <Link className={ui.textLink} to="/compete/travel-fund#interest">
            {COMPETE_COPY.joinList}
          </Link>
        </p>
      </div>
      <ol className={styles.stops}>
        {ROUTE.stops.map((stop, index) => (
          <li key={stop.title} className={styles.stop}>
            <span className={styles.stopNumber}>{index + 1}</span>
            <span className={styles.stopTitle}>{stop.title}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** The running record in one sentence, then the newest few prizes. */
function WinsTaste({ wins }: { wins: readonly Win[] }) {
  if (wins.length === 0) return <p className={styles.quiet}>{COMPETE_COPY.noWins}</p>
  return (
    <div className={styles.wins}>
      <WinTally wins={wins} />
      <AccoladePlates wins={newestWins(wins, 3)} />
    </div>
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

      <ul className={styles.facts} aria-label="What a hackathon is">
        {HACKATHON_FACTS.map((fact) => (
          <li key={fact.unit} className={styles.fact}>
            <span className={styles.figure}>
              {fact.figure} <small>{fact.unit}</small>
            </span>
            <span className={styles.factText}>{fact.text}</span>
          </li>
        ))}
      </ul>

      <Preview section={COMPETE_SECTIONS.hackathons} index={0}>
        <NextTrips hackathons={hackathons} />
      </Preview>
      <Preview section={COMPETE_SECTIONS.fund} index={1}>
        <FundTaste />
      </Preview>
      <Preview section={COMPETE_SECTIONS.wins} index={2}>
        <WinsTaste wins={wins} />
      </Preview>
    </div>
  )
}
