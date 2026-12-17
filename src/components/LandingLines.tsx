import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import type { Hackathon, ProtoEvent, Win } from '../../shared/api'
import { EVENT_LINE, EVENTS_EMPTY, KIND_HUE } from '../content/events'
import { HOME_LINES } from '../content/home'
import { WIN_SHEET, WINS_EMPTY } from '../content/wins'
import { dateParts, daysUntil, formatDay, formatMonth, isoToday } from '../lib/dates'
import { eventPath, winPath } from '../lib/paths'
import { accoladeOf, newestWins } from './accolade'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './LandingLines.module.css'

/** How many lines each section shows; the rest are a link away. */
const SHOWN = 3

/** Staggers the lines as the section settles in (see motion/useReveal). */
const after = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/**
 * A section of the landing set the way the sum above it is (NightsScene): its name and a count
 * small over it, then its lines large in the print's face, a sign before each, and the way to the
 * rest at its foot. The sign column is the sum's own width, so the lines stand under the sum's.
 */
function Lines({
  id,
  title,
  count,
  children,
  foot,
}: {
  id: string
  title: string
  count?: string
  children: ReactNode
  foot?: ReactNode
}) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <header className={styles.head} data-reveal="rise">
        <h2 id={id} className={styles.title}>
          {title}
        </h2>
        {count && <p className={styles.count}>{count}</p>}
      </header>
      {children}
      {foot && (
        <p className={styles.foot} data-reveal="rise" style={after(SHOWN * 90)}>
          {foot}
        </p>
      )}
    </section>
  )
}

/**
 * What's on: the next few nights, soonest first, each a line with the sum's plus in its kind's
 * colour, its kind, when and where under it, and its day at the right. A line opens the night's own page.
 */
export function NextNights({ events }: { events: readonly ProtoEvent[] }) {
  const today = isoToday()
  const coming = events.filter((event) => event.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  const shown = coming.slice(0, SHOWN)
  const copy = HOME_LINES.nights

  return (
    <Lines
      id="whats-on"
      title={copy.title}
      count={coming.length > shown.length ? copy.count(shown.length, coming.length) : undefined}
      foot={
        shown.length > 0 && (
          <Link className={ui.textLink} to="/events">
            {copy.all}
          </Link>
        )
      }
    >
      {shown.length === 0 ? (
        <div className={styles.empty} data-reveal="rise">
          <p className={styles.emptyTitle}>{EVENTS_EMPTY.title}</p>
          <p className={styles.emptyText}>{EVENTS_EMPTY.text}</p>
          <Link className={ui.textLink} to={EVENTS_EMPTY.join.href}>
            {EVENTS_EMPTY.join.label}
          </Link>
        </div>
      ) : (
        <ol className={styles.lines}>
          {shown.map((event, index) => {
            const day = dateParts(event.date)
            return (
              <li key={event.id} className={styles.line} data-hue={KIND_HUE[event.kind]} data-reveal="rise" style={after(index * 90)}>
                <span className={styles.sign} aria-hidden="true">
                  +
                </span>
                <span className={styles.name}>
                  <Link className={styles.stretch} to={eventPath(event)}>
                    {event.title}
                  </Link>
                  <SampleTag show={event.placeholder} />
                </span>
                <span className={styles.aside}>
                  {day.month} {day.day}
                </span>
                <span className={styles.meta}>
                  <span className={styles.kind}>{event.kind}</span>
                  {[`${day.weekdayLong}, ${event.time}`, event.place].filter(Boolean).map((part) => ` · ${part}`)}
                </span>
                <span className={styles.asideMeta}>{EVENT_LINE.when(daysUntil(event.date))}</span>
              </li>
            )
          })}
        </ol>
      )}
    </Lines>
  )
}

/**
 * Wins: the newest few, each a line with the sum's equals, where it was won at the right, and
 * what it won and by how many under it. A line opens the win's own page. At the foot, the way to every win
 * and the next hackathon to apply to.
 */
export function LatestRecord({ wins, hackathons }: { wins: readonly Win[]; hackathons: readonly Hackathon[] }) {
  const shown = newestWins(wins, SHOWN)
  const copy = HOME_LINES.wins
  const next = hackathons.filter((hackathon) => daysUntil(hackathon.applyBy) >= 0).sort((a, b) => a.applyBy.localeCompare(b.applyBy))[0]

  return (
    <Lines
      id="latest-wins"
      title={copy.title}
      count={wins.length > shown.length ? copy.count(shown.length, wins.length) : undefined}
      foot={
        <>
          {shown.length > 0 && (
            <Link className={ui.textLink} to="/compete/wins">
              {copy.all}
            </Link>
          )}
          {next && (
            <Link className={ui.textLink} to="/compete">
              {copy.next(next.name, formatDay(next.applyBy))}
            </Link>
          )}
        </>
      }
    >
      {shown.length === 0 ? (
        <div className={styles.empty} data-reveal="rise">
          <p className={styles.emptyText}>{WINS_EMPTY}</p>
        </div>
      ) : (
        <ol className={styles.lines} data-hue="rose">
          {shown.map((win, index) => {
            const accolade = accoladeOf(win)
            return (
              <li key={win.id} className={styles.line} data-reveal="rise" style={after(index * 90)}>
                <span className={styles.sign} aria-hidden="true">
                  =
                </span>
                <span className={styles.name}>
                  <Link className={styles.stretch} to={winPath(win)}>
                    {win.project}
                  </Link>
                  <SampleTag show={win.placeholder} />
                </span>
                <span className={styles.aside}>{accolade.hackathon}</span>
                <span className={styles.meta}>
                  <span className={styles.kind}>{[accolade.rank, accolade.prize].filter(Boolean).join(', ')}</span>
                  {[accolade.note, win.team.length > 0 ? WIN_SHEET.teamOf(win.team.length) : ''].filter(Boolean).map((part) => ` · ${part}`)}
                </span>
                <span className={styles.asideMeta}>{win.date ? formatMonth(win.date) : ''}</span>
              </li>
            )
          })}
        </ol>
      )}
    </Lines>
  )
}
