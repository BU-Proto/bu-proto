import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link, useLoaderData, useOutletContext } from 'react-router'
import { newestWins } from '../components/accolade'
import { JourneyScene } from '../components/JourneyScene'
import { EventLine } from '../components/EventLine'
import { LeadLine } from '../components/LeadLine'
import { ScrubWords } from '../components/motion/ScrubWords'
import { LogoBand } from '../components/LogoBand'
import { PhotoRing } from '../components/PhotoRing'
import { PixelHero } from '../components/PixelHero'
import { RevealWords } from '../components/motion/RevealWords'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { RhythmScore } from '../components/RhythmScore'
import { SampleTag } from '../components/SampleTag'
import lui from '../components/landing.module.css'
import ui from '../components/ui.module.css'
import { LatestWins } from '../components/WinSheet'
import { WaysIn } from '../components/WaysIn'
import { BandSky } from '../components/BandSky'
import type { LayoutOutlet } from '../components/Layout'
import {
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
import { daysUntil, formatDay, isoToday } from '../lib/dates'
import { RING, ringPhotos } from '../lib/photoRing'
import { pageScrollTop } from '../lib/smoothScroll'
import styles from './Home.module.css'

/** How many of the newest wins the gallery shows: two rows of three on a laptop. */
const GALLERY_SIZE = 6

/** Staggers the parts of a block as it settles in. */
const after = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/** Each deadline's colour, in turn across the row, as the events take them down their line. */
const DEADLINE_HUES = ['sky', 'iris', 'rose'] as const

/** The latest wins' heading: it names the record, and the band's glows are whole by the time it starts. */
const LATEST_WINS_ID = 'latest-wins'

/**
 * Where the last band's glows come in. The rhythm stands on plain harbor; the glows ease in over
 * the end of the orbit and are whole by the latest wins' heading, or with no wins yet by the end
 * of the record. Both marks are measured down the band and handed to the stylesheet, which draws
 * nothing until they land and never lets the glows start above the record (see
 * .inkTextured::before). Kept in step as the page above grows: pictures, fonts, a resize.
 */
/**
 * The room the footer takes under the ask at the very end of the page, handed to the stylesheet as
 * --footer-room, so the ask and the footer together are one screen when the page is scrolled to its
 * end and the words are centred in what the footer leaves (see .join). Where the footer would take
 * more than FOOTER_ROOM_MAX of the screen (a phone, where it stacks tall), it's 0: the ask is a whole
 * screen of its own and the footer scrolls in after it. Kept in step as the footer or screen resizes.
 */
const FOOTER_ROOM_MAX = 0.4

function useFooterRoom(sectionRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const section = sectionRef.current
    const footer = document.querySelector('footer')
    if (!section || !footer) return
    const measure = () => {
      const below = document.documentElement.scrollHeight - (footer.getBoundingClientRect().top + window.scrollY)
      const room = below > 0 && below <= window.innerHeight * FOOTER_ROOM_MAX ? below : 0
      section.style.setProperty('--footer-room', `${Math.round(room)}px`)
    }
    measure()
    const sizes = new ResizeObserver(measure)
    sizes.observe(footer)
    window.addEventListener('resize', measure)
    return () => {
      sizes.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [sectionRef])
}

function useTextureStart(bandRef: RefObject<HTMLElement | null>, recordRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const band = bandRef.current
    const record = recordRef.current
    if (!band || !record) return
    const place = () => {
      const heading = record.querySelector<HTMLElement>(`#${LATEST_WINS_ID}`)
      // Layout offsets, not boxes on screen, so a heading still rising into place measures the same.
      let full = heading ? 0 : record.offsetTop + record.offsetHeight
      for (let el = heading; el && el !== band; el = el.offsetParent as HTMLElement | null) full += el.offsetTop
      band.style.setProperty('--texture-floor', `${record.offsetTop}px`)
      band.style.setProperty('--texture-full', `${full}px`)
    }
    place()
    const sizes = new ResizeObserver(place)
    sizes.observe(band)
    sizes.observe(record)
    return () => sizes.disconnect()
  }, [bandRef, recordRef])
}

/**
 * The landing. The hero keeps the field; below it the field drains into one long harbor ground,
 * which takes on soft glows of the field's blues at the latest wins and fills back up with the live
 * field for the ask. Each section has one job: the ways in, the rhythm and its next beat, the record.
 */
/**
 * The field rises back up for the ask in a shape of its own: dawn, light coming up from the foot
 * of the page. It changes over halfway down the harbor stretch between the hero and the ask, where
 * the field is out of sight, so neither the hero nor the ask ever sees it switch.
 */
function useClosingShape(harborRef: RefObject<HTMLElement | null>) {
  const { setFieldShape } = useOutletContext<LayoutOutlet>()
  useEffect(() => {
    // Where the harbor's middle is down the page and how tall the screen is, read only when either
    // may have changed, so a scroll is a sum and not a read of the page's layout mid-frame.
    const state: { frame: number; closing: boolean | null; mid: number; half: number; stale: boolean } = { frame: 0, closing: null, mid: 0, half: 0, stale: true }
    const check = () => {
      state.frame = 0
      const harbor = harborRef.current
      if (!harbor) return
      if (state.stale) {
        const box = harbor.getBoundingClientRect()
        state.mid = box.top + window.scrollY + box.height / 2
        state.half = window.innerHeight / 2
        state.stale = false
      }
      const next = state.mid - pageScrollTop() < state.half
      if (next === state.closing) return
      state.closing = next
      setFieldShape(next ? 'dawn' : null)
    }
    const schedule = () => {
      if (!state.frame) state.frame = requestAnimationFrame(check)
    }
    const remeasure = () => {
      state.stale = true
      schedule()
    }
    const sizes = new ResizeObserver(remeasure)
    if (harborRef.current) sizes.observe(harborRef.current)
    check()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', remeasure)
    return () => {
      cancelAnimationFrame(state.frame)
      sizes.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', remeasure)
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
  const revealRef = useReveal<HTMLDivElement>()
  useClosingShape(revealRef)
  const heroBandRef = useRef<HTMLDivElement>(null)
  const bandRef = useRef<HTMLDivElement>(null)
  const recordRef = useRef<HTMLElement>(null)
  const joinRef = useRef<HTMLElement>(null)
  useFooterRoom(joinRef)
  useTextureStart(bandRef, recordRef)
  // The nights people have already had, in a ring round the ask, once there are enough of them.
  const photos = useMemo(() => ringPhotos(events, isoToday()), [events])
  const [ringGone, setRingGone] = useState(false)
  const dropRing = useCallback(() => setRingGone(true), [])
  const ring = photos.length >= RING.min && !ringGone

  return (
    <>
      <title>{`${BRAND.fullName} · ${HERO_COPY.tab}`}</title>
      <PixelHero />

      {/* Everything below the hero settles in as it comes up the screen (see motion/useReveal). */}
      <div ref={revealRef} className={`${motion.reveal} ${styles.landing}`}>
      {/* Harbor, straight on from the opening's own, and the three ways in stand on it. Both harbor
          bands are opaque and as wide as the screen: while they fill it, the field behind rests
          (dither-field's data-field-cover). */}
      <div ref={heroBandRef} className={`${styles.bleed} ${styles.ink} ${styles.afterHero}`} data-field-cover>
        {/* The night carried on under it: glows in the colour of what's showing, the city's dots. */}
        <BandSky bandRef={heroBandRef} />
        {/* The opening lead: who Proto is for, one centred statement with small prints set
            between its words (components/LeadLine). */}
        <div className={lui.tight}>
          <div className={lui.wrap}>
            <LeadLine lines={HOME_LEAD} />
          </div>
        </div>
        {/* The three ways in, what's on, and how it goes from showing up to shipping. */}
        <WaysIn />
        {/* What's on: the nights coming up, on one line down the page, lit as it's read. */}
        <EventLine events={events} nextId={nextEvent?.id} />
        <JourneyScene />
      </div>

      {/* Harbor still: the rhythm on plain harbor, then the record, where soft glows of the field's
          blues come up in the ground just ahead of the latest wins (see useTextureStart), and the
          deadlines to apply by. */}
      <div ref={bandRef} className={`${styles.bleed} ${styles.ink} ${styles.inkTextured}`} data-field-cover>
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
        <section ref={recordRef} className={styles.wins} data-hue="rose" aria-labelledby={LATEST_WINS_ID}>
          {latest.length === 0 ? (
            <div className={styles.tally}>
              <p className={`${lui.wrap} ${lui.body}`}>{WINS_EMPTY}</p>
            </div>
          ) : (
            <LatestWins wins={latest} id={LATEST_WINS_ID} />
          )}
        </section>

        {/* Under the wins, the next ones to go for: the hackathons' deadlines, a section of its own
            with the page's heading so nobody scrolls past it, each deadline in its own colour. */}
        <section className={`${styles.applyBy} ${styles.applyRow}`} aria-labelledby="apply-by">
          {/* The way to every hackathon top right, across from the title, as "All wins" sits above. */}
          <header className={`${lui.sectionHead} ${styles.applyHead}`}>
            <h2 id="apply-by" className={lui.sectionTitle} data-reveal="words">
              <RevealWords text={NEXT_UP.applyBy} />
            </h2>
            <div className={styles.applyAll} data-reveal="rise" style={after(220)}>
              <Link className={ui.textLink} to="/compete/hackathons">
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
                        <Link className={styles.stretch} to="/compete/hackathons">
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
        {/* The dark gives way to the field for the last word: the harbor fades out under the band
            onto the field's dawn below. It hangs off the band's foot, outside the band's own box,
            so the field never counts it as covering (data-field-cover) where it shows through. */}
        <div className={styles.bandFoot} aria-hidden="true" />
      </div>
      </div>

      <div className={styles.column}>
        {/* The ask, back on the field, lit word by word as it rises up the screen, in the middle of
            a ring of photos from past nights when there are enough of them (see PhotoRing). The
            ring comes after the button, so Tab reaches the button first. None of it is marked for
            the field to step back from (data-fog-clear): the field's dawn (shapes.ts) comes up from
            the foot and the lower sides and leaves the words in calm blue, so there's nothing to dim
            behind them, and dimming there only cut dark boxes into the light. */}
        <section ref={joinRef} className={styles.join} data-ring={ring || undefined} aria-labelledby="join-cta">
          <h2 id="join-cta" className={styles.joinTitle}>
            <ScrubWords text={JOIN_CTA.title} />
          </h2>
          <Link className={`${ui.primary} ${styles.joinButton}`} to={JOIN_CTA.cta.href}>
            {JOIN_CTA.cta.label}
          </Link>
          {ring && <PhotoRing photos={photos} onEmpty={dropRing} />}
        </section>
      </div>
    </>
  )
}
