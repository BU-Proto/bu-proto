import { useEffect, useMemo, type CSSProperties, type RefObject } from 'react'
import { Link, useLoaderData, useOutletContext } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { newestWins } from '../components/accolade'
import { DawnEdge } from '../components/DawnEdge'
import { GlyphEdge } from '../components/GlyphEdge'
import { JourneyScene } from '../components/JourneyScene'
import { EventRail } from '../components/EventRail'
import { Hero } from '../components/Hero'
import { Countdown } from '../components/Countdown'
import { Decrypt } from '../components/motion/Decrypt'
import { ScrubWords } from '../components/motion/ScrubWords'
import { LogoBand } from '../components/LogoBand'
import { RevealWords } from '../components/motion/RevealWords'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { RhythmScore } from '../components/RhythmScore'
import { RsvpButton, RsvpForm } from '../components/Rsvp'
import { SampleTag } from '../components/SampleTag'
import lui from '../components/landing.module.css'
import ui from '../components/ui.module.css'
import { LatestWins } from '../components/WinSheet'
import { WaysIn } from '../components/WaysIn'
import type { LayoutOutlet } from '../components/Layout'
import {
  HOME_EMPTY,
  JOIN_CTA,
  NEXT_UP,
  RHYTHM_INTRO,
} from '../content/home'
import { KIND_HUE, NEXT_EVENT } from '../content/events'
import { BRAND } from '../content/site'
import { WINS_EMPTY } from '../content/wins'
import { WHY } from '../content/about'
import type { HomeData } from '../lib/content'
import { dateParts, daysUntil, formatDay, startsAt } from '../lib/dates'
import { kindAddsInfo } from '../lib/events'
import { useWheelEasing } from '../lib/smoothScroll'
import { useRsvp } from '../lib/useRsvp'
import { glyphTexture } from '../lib/glyphArt'
import { GROUND } from '../lib/pageGround'
import styles from './Home.module.css'
import { eventPath } from '../lib/paths'

/** The opening lead: the first sentence in full ink, the rest in the softer second voice. */
const LEAD_BREAK = WHY.text.indexOf('. ') + 1
const LEAD = { open: WHY.text.slice(0, LEAD_BREAK), rest: WHY.text.slice(LEAD_BREAK + 1) }

/** How many of the newest wins the gallery shows: two rows of three on a laptop. */
const GALLERY_SIZE = 6

/** Staggers the parts of a block as it settles in. */
const after = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/**
 * The next event, in its panel over the events' rail: on the left the date set large, decoding out
 * of the field's glyphs, with a live countdown to its start (which says how soon, so nothing else
 * does); on the right what, when and where, one line, and the RSVP. The rail's thread comes down
 * from the date to its place on the line, so the night has no card of its own there.
 */
function NextEvent({ event }: { event: ProtoEvent }) {
  const rsvp = useRsvp(event)
  const { day, monthLong, weekdayLong } = dateParts(event.date)
  return (
    <article className={`${styles.event} ${styles.eventSplit}`} data-hue={KIND_HUE[event.kind]}>
      <div className={styles.eventWhen}>
        <p className={styles.date} data-reveal="rise">
          <span className={styles.dateDay} data-thread-from>
            <Decrypt text={String(day)} duration={900} />
          </span>
          <span className={styles.dateRest}>
            {monthLong}
            <br />
            {weekdayLong}
          </span>
        </p>
        <div data-reveal="rise" style={after(60)}>
          <Countdown target={startsAt(event.date, event.time)} label={`${NEXT_EVENT.when(daysUntil(event.date))}, ${event.time}`} />
        </div>
      </div>
      <div className={styles.eventWhat}>
        <h4 className={styles.eventTitle} data-reveal="rise" style={after(80)}>
          <Link to={eventPath(event)}>{event.title}</Link>
          <SampleTag show={event.placeholder} />
        </h4>
        {/* Kind, time and place, set apart by space and tone rather than separators. */}
        <p className={styles.eventMeta} data-reveal="rise" style={after(140)}>
          {kindAddsInfo(event.kind, event.title) && <span className={styles.kind}>{event.kind}</span>}
          <span>{event.time}</span>
          <span className={styles.place}>{event.place}</span>
        </p>
        {event.text && (
          <p className={styles.eventText} data-reveal="rise" style={after(200)}>
            {event.text}
          </p>
        )}
        <div className={styles.actions} data-reveal="rise" style={after(260)}>
          <RsvpButton rsvp={rsvp} prominent />
          <Link className={ui.textLink} to={eventPath(event)}>
            {NEXT_EVENT.details}
            <span className={ui.srOnly}> about {event.title}</span>
          </Link>
        </div>
        <RsvpForm rsvp={rsvp} className={styles.rsvpForm} />
      </div>
    </article>
  )
}

/** Cells in a deadline's bar, and the days out at which it starts to fill. */
const URGENCY_CELLS = 24
const URGENCY_DAYS = 42

/**
 * How close a deadline is, as a bar of the field's glyphs: fuller the closer it gets, drawn in as
 * the row arrives. It repeats the days beside it, so screen readers skip it.
 */
function Urgency({ days }: { days: number }) {
  const lit = Math.max(1, Math.min(URGENCY_CELLS, Math.round((1 - days / URGENCY_DAYS) * URGENCY_CELLS)))
  return (
    <span className={styles.urgency} aria-hidden="true">
      <span className={styles.urgencyLit}>{'#'.repeat(lit)}</span>
      <span className={styles.urgencyRest}>{':'.repeat(URGENCY_CELLS - lit)}</span>
    </span>
  )
}

/** Nothing booked yet, which is most of the time between semesters: say so, and how to hear first. */
function NoEvent() {
  return (
    <div className={styles.event}>
      <p className={styles.emptyTitle} data-reveal="rise">
        {HOME_EMPTY.next.title}
      </p>
      <p className={styles.eventText} data-reveal="rise" style={after(80)}>
        {HOME_EMPTY.next.text}
      </p>
      <p className={styles.actions} data-reveal="rise" style={after(160)}>
        <Link className={ui.textLink} to={HOME_EMPTY.next.link.href}>
          {HOME_EMPTY.next.link.label}
        </Link>
      </p>
    </div>
  )
}

/**
 * The landing. The hero keeps the field; below it the field drains into one long harbor ground,
 * which takes on a frozen texture of the field partway down and fills back up with the live field
 * for the ask. Each section has one job: the ways in, the rhythm and its next beat, the record.
 */
/**
 * The field rises back up for the ask in a shape of its own: dawn, light coming up from the foot
 * of the page. It changes over halfway down the harbor stretch between the hero and the ask, where
 * the field is out of sight, so neither the hero nor the ask ever sees it switch.
 */
function useClosingShape(harborRef: RefObject<HTMLElement | null>) {
  const { setFieldShape } = useOutletContext<LayoutOutlet>()
  useEffect(() => {
    const state: { frame: number; closing: boolean | null } = { frame: 0, closing: null }
    const check = () => {
      state.frame = 0
      const harbor = harborRef.current
      if (!harbor) return
      const box = harbor.getBoundingClientRect()
      const next = box.top + box.height / 2 < window.innerHeight / 2
      if (next === state.closing) return
      state.closing = next
      setFieldShape(next ? 'dawn' : null)
    }
    const schedule = () => {
      if (!state.frame) state.frame = requestAnimationFrame(check)
    }
    check()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(state.frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      setFieldShape(null)
    }
  }, [harborRef, setFieldShape])
}

export function Home() {
  const { events, hackathons, wins } = useLoaderData<HomeData>()
  // The next event anyone can come to: invite-only nights stay on the calendar, not up top.
  const nextEvent = events
    .filter((event) => daysUntil(event.date) >= 0 && !event.inviteOnly)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  const deadlines = hackathons
    .filter((hackathon) => daysUntil(hackathon.applyBy) >= 0)
    .sort((a, b) => a.applyBy.localeCompare(b.applyBy))
    .slice(0, 3)
  const latest = newestWins(wins, GALLERY_SIZE)
  const texture = useMemo(() => glyphTexture(GROUND.texture), [])
  const textureMask = useMemo(() => glyphTexture(GROUND.textureMask), [])
  const revealRef = useReveal<HTMLDivElement>()
  useWheelEasing()
  useClosingShape(revealRef)

  return (
    <>
      <title>{`${BRAND.name} · The home base for building things at BU`}</title>
      <Hero />

      {/* Everything below the hero settles in as it comes up the screen (see motion/useReveal). */}
      <div ref={revealRef} className={`${motion.reveal} ${styles.landing}`}>
      {/* Harbor: the field drains into it, and the three ways in stand on it. */}
      <div className={`${styles.bleed} ${styles.ink} ${styles.afterHero}`}>
        <GlyphEdge color={GROUND.harbor} mode="drain" rows={44} cell={10} />
        {/* The opening lead, as on main: what Proto is for, in two voices. */}
        <div className={lui.tight}>
          <div className={lui.wrap}>
            <p className={lui.lead} data-reveal="rise">
              {LEAD.open} <em>{LEAD.rest}</em>
            </p>
          </div>
        </div>
        {/* The three ways in, what's on, then how it goes from showing up to shipping. */}
        <WaysIn />
        {/* What's on: the next night in a panel of its own, tied down to its place on the rail. */}
        <EventRail
          events={events}
          nextId={nextEvent?.id}
          next={
            <section className={styles.nextEvent} aria-labelledby="next-event">
              <h3 id="next-event" className={styles.panelLabel} data-reveal="rise">
                {NEXT_UP.title}
              </h3>
              {nextEvent ? <NextEvent event={nextEvent} /> : <NoEvent />}
            </section>
          }
        />
        <JourneyScene />
      </div>

      {/* Harbor still, now with the field frozen into it: the rhythm and what's next on it, then
          the record. The field comes back by degrees: plain harbor, its texture, then the field. */}
      <div
        className={`${styles.bleed} ${styles.ink} ${styles.inkTextured}`}
        style={
          {
            '--texture': texture ? `url(${texture})` : 'none',
            '--texture-mask': textureMask ? `url(${textureMask})` : 'none',
          } as CSSProperties
        }
      >
        <section className={`${styles.column} ${styles.rhythm}`} aria-labelledby="rhythm">
          <header className={lui.sectionHead}>
            <h2 id="rhythm" className={lui.sectionTitle} data-reveal="words">
              <RevealWords text={RHYTHM_INTRO.title} />
            </h2>
            <div className={lui.sectionAside} data-reveal="rise" style={after(220)}>
              <p className={lui.sectionLede}>{RHYTHM_INTRO.lede}</p>
            </div>
          </header>

          <RhythmScore />

          {/* The rhythm's next real beats beyond Proto's own nights: the hackathons' deadlines. */}
          <section className={styles.applyBy} data-hue="iris" aria-labelledby="apply-by">
            <div className={styles.nextHead} data-reveal="rise">
              <h3 id="apply-by" className={styles.panelLabel}>
                {NEXT_UP.applyBy}
              </h3>
              <Link className={ui.textLink} to="/hackathons">
                {NEXT_UP.allHackathons}
              </Link>
            </div>
            {deadlines.length === 0 ? (
              <p className={styles.quiet} data-reveal="rise">
                {HOME_EMPTY.deadlines}
              </p>
            ) : (
              <ol className={styles.deadlineList}>
                {deadlines.map((hackathon, index) => {
                  const days = daysUntil(hackathon.applyBy)
                  return (
                    <li
                      key={hackathon.id}
                      className={styles.deadline}
                      data-reveal="rise"
                      style={{ '--d': `${index * 90}ms` } as CSSProperties}
                    >
                      <span className={styles.countdown} data-today={days === 0 || undefined}>
                        {days === 0 ? (
                          NEXT_UP.lastDay
                        ) : (
                          <>
                            {days}
                            <small>{days === 1 ? 'day' : 'days'}</small>
                          </>
                        )}
                      </span>
                      <span className={styles.deadlineName}>
                        {/* Hackathons have no page of their own: straight to its site, else the list. */}
                        {hackathon.href ? (
                          <a className={styles.stretch} href={hackathon.href} target="_blank" rel="noopener noreferrer">
                            {hackathon.name}
                          </a>
                        ) : (
                          <Link className={styles.stretch} to="/hackathons">
                            {hackathon.name}
                          </Link>
                        )}
                        <SampleTag show={hackathon.placeholder} />
                      </span>
                      <span className={styles.deadlineDate}>
                        {NEXT_UP.closes} {formatDay(hackathon.applyBy)}
                      </span>
                      <Urgency days={days} />
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
        </section>

        {/* The record: the newest wins as a gallery of tiles (the running tally is on /wins). */}
        <section className={styles.wins} data-hue="rose" aria-labelledby="latest-wins">
          {latest.length === 0 ? (
            <div className={styles.tally}>
              <p className={`${lui.wrap} ${lui.body}`}>{WINS_EMPTY}</p>
            </div>
          ) : (
            <LatestWins wins={latest} id="latest-wins" />
          )}
        </section>

        <LogoBand />
        {/* The dark gives way to the field for the last word: dawn, rising as the page comes down. */}
        <DawnEdge />
      </div>
      </div>

      <div className={styles.column}>
        {/* The ask, back on the field, lit word by word as it rises up the screen. */}
        <section className={styles.join} aria-labelledby="join-cta">
          <h2 id="join-cta" className={styles.joinTitle} data-fog-clear>
            <ScrubWords text={JOIN_CTA.title} />
          </h2>
          <p className={styles.joinLede} data-fog-clear>
            {JOIN_CTA.lede}
          </p>
          <Link className={`${ui.primary} ${styles.joinButton}`} to={JOIN_CTA.cta.href} data-fog-clear="box">
            {JOIN_CTA.cta.label}
          </Link>
        </section>
      </div>
    </>
  )
}
