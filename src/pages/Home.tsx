import { useEffect, useMemo, type CSSProperties, type RefObject } from 'react'
import { Link, useLoaderData, useOutletContext } from 'react-router'
import { newestWins } from '../components/accolade'
import { DawnEdge } from '../components/DawnEdge'
import { GlyphEdge } from '../components/GlyphEdge'
import { JourneyScene } from '../components/JourneyScene'
import { EventLine } from '../components/EventLine'
import { Hero } from '../components/Hero'
import { ScrubWords } from '../components/motion/ScrubWords'
import { LogoBand } from '../components/LogoBand'
import { RevealWords } from '../components/motion/RevealWords'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { RhythmScore } from '../components/RhythmScore'
import { SampleTag } from '../components/SampleTag'
import lui from '../components/landing.module.css'
import ui from '../components/ui.module.css'
import { LatestWins } from '../components/WinSheet'
import { WaysIn } from '../components/WaysIn'
import type { LayoutOutlet } from '../components/Layout'
import {
  GROUP_WAYS,
  HERO_COPY,
  HOME_EMPTY,
  HOME_LEAD,
  JOIN_CTA,
  NEXT_UP,
  RHYTHM_INTRO,
} from '../content/home'
import { BRAND } from '../content/site'
import { WINS_EMPTY } from '../content/wins'
import type { HomeData } from '../lib/content'
import { daysUntil, formatDay } from '../lib/dates'
import { useWheelEasing } from '../lib/smoothScroll'
import { glyphTexture } from '../lib/glyphArt'
import { GROUND } from '../lib/pageGround'
import styles from './Home.module.css'

/** How many of the newest wins the gallery shows: two rows of three on a laptop. */
const GALLERY_SIZE = 6

/** Staggers the parts of a block as it settles in. */
const after = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/** Each deadline's colour, in turn across the row, as the events take them down their line. */
const DEADLINE_HUES = ['sky', 'iris', 'rose'] as const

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
      <title>{`${BRAND.name} · ${HERO_COPY.tab}`}</title>
      <Hero />

      {/* Everything below the hero settles in as it comes up the screen (see motion/useReveal). */}
      <div ref={revealRef} className={`${motion.reveal} ${styles.landing}`}>
      {/* Harbor: the field drains into it, and the three ways in stand on it. */}
      <div className={`${styles.bleed} ${styles.ink} ${styles.afterHero}`}>
        <GlyphEdge color={GROUND.harbor} mode="drain" rows={44} cell={10} />
        {/* The opening lead: who Proto is for, in two voices, the first sentence in full ink. */}
        <div className={lui.tight}>
          <div className={lui.wrap}>
            <p className={lui.lead} data-reveal="rise">
              {HOME_LEAD.open} <em>{HOME_LEAD.rest}</em>
            </p>
          </div>
        </div>
        {/* The three ways in, what's on, how it goes from showing up to shipping, then the two
            groups to join. */}
        <WaysIn />
        {/* What's on: the nights coming up, on one line down the page, lit as it's read. */}
        <EventLine events={events} nextId={nextEvent?.id} />
        <JourneyScene />
        {/* The two groups, side by side under the landing's heading: a name, one line and a way to
            its page. */}
        <section className={lui.proc} aria-labelledby="groups">
          <div className={lui.wrap}>
            <header className={lui.sectionHead}>
              <h2 id="groups" className={lui.sectionTitle} data-reveal="words">
                <RevealWords text={GROUP_WAYS.title} />
              </h2>
            </header>
            <ul className={lui.pair}>
              {GROUP_WAYS.ways.map((way, index) => (
                <li key={way.name} data-reveal="rise" style={after(index * 90)}>
                  <h3 className={lui.stepTitle}>{way.name}</h3>
                  <p className={lui.stepText}>{way.line}</p>
                  <Link className={ui.textLink} to={way.link.href}>
                    {way.link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Harbor still, now with the field frozen into it: the rhythm, then the record and the
          deadlines to apply by. The field comes back by degrees: plain harbor, its texture, then the
          field. */}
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

        {/* Under the wins, the next ones to go for: the hackathons' deadlines, a section of its own
            with the page's heading so nobody scrolls past it, each deadline in its own colour. */}
        <section className={`${styles.applyBy} ${styles.applyRow}`} aria-labelledby="apply-by">
          <header className={lui.sectionHead}>
            <h2 id="apply-by" className={lui.sectionTitle} data-reveal="words">
              <RevealWords text={NEXT_UP.applyBy} />
            </h2>
            <div className={lui.sectionAside} data-reveal="rise" style={after(220)}>
              <p className={lui.sectionLede}>{NEXT_UP.applyLede}</p>
              <Link className={ui.textLink} to="/hackathons">
                {NEXT_UP.allHackathons}
              </Link>
            </div>
          </header>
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
                    data-hue={DEADLINE_HUES[index % DEADLINE_HUES.length]}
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
                  </li>
                )
              })}
            </ol>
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
