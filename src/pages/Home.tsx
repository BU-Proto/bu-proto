import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Link, useLoaderData } from 'react-router'
import { NightPosters } from '../components/NightPosters'
import { ScrubWords } from '../components/motion/ScrubWords'
import { NightsScene } from '../components/NightsScene'
import { PhotoRing } from '../components/PhotoRing'
import { PixelHero } from '../components/PixelHero'
import { Semester } from '../components/Semester'
import { WinPrints } from '../components/WinPrints'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import ui from '../components/ui.module.css'
import { HERO_COPY, IDEA, JOIN_CTA, NIGHTS } from '../content/home'
import { BRAND } from '../content/site'
import type { HomeData } from '../lib/content'
import { isoToday } from '../lib/dates'
import { ideaAsThing, ideaState } from '../lib/idea'
import { RING, ringPhotos } from '../lib/photoRing'
import styles from './Home.module.css'

/** The latest wins' heading: it names the record, and the band's glows are whole by the time it starts. */
const LATEST_WINS_ID = 'latest-wins'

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

/**
 * Where the band's glows come in. What's on stands on plain harbor; the glows ease in under it
 * and are whole by the wins' heading, or with no wins yet by the end of the record. Both marks are
 * measured down the band and handed to the stylesheet, which draws nothing until they land and
 * never lets the glows start above the record (see .inkTextured::before). Kept in step as the page
 * above grows: pictures, fonts, a resize.
 */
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
 * The landing, five parts with one job each: where this is (the hero), what you want to build and
 * what you get here (the question and the sum its answer heads, on the live field), what's on next
 * and what it has come to (both on harbor, set as the sum is), and the ask, back on the field at its dawn. An idea typed under the question is the page's
 * thread: kept here, it heads the sum, is what the ask says to come and build, and goes along to
 * the join form.
 */
export function Home() {
  const { events, hackathons, wins } = useLoaderData<HomeData>()
  const revealRef = useReveal<HTMLDivElement>()
  const bandRef = useRef<HTMLDivElement>(null)
  const recordRef = useRef<HTMLDivElement>(null)
  const joinRef = useRef<HTMLElement>(null)
  useFooterRoom(joinRef)
  useTextureStart(bandRef, recordRef)
  // The nights people have already had, in a ring round the ask, once there are enough of them.
  const photos = useMemo(() => ringPhotos(events, isoToday()), [events])
  const [ringGone, setRingGone] = useState(false)
  const dropRing = useCallback(() => setRingGone(true), [])
  const [idea, setIdea] = useState('')
  const thing = ideaAsThing(idea)
  const ring = photos.length >= RING.min && !ringGone

  return (
    <>
      <title>{`${BRAND.fullName} · ${HERO_COPY.tab}`}</title>
      <PixelHero />

      {/* Everything below the hero settles in as it comes up the screen (see motion/useReveal). */}
      <div ref={revealRef} className={`${motion.reveal} ${styles.landing}`}>
      {/* What do you want to build, then what you get here: a sum held on the live field, one building
          going up in it as each thing is added. Straight under the hero, whose own picture has
          drained to night by then; it also turns the field to its dawn for the ask, halfway down the band after it
          (see NightsScene). */}
      <NightsScene {...NIGHTS} ask={IDEA} idea={idea} onIdea={setIdea} closingRef={bandRef} askRef={joinRef} />

      {/* Harbor, opaque and as wide as the screen, so the field behind rests while it fills the
          screen (dither-field's data-field-cover). On it, set as the sum is (LandingLines): what's
          on next, then the wins, where soft glows of the field's blues come up in the ground
          (see useTextureStart). */}
      <div ref={bandRef} className={`${styles.bleed} ${styles.ink} ${styles.inkTextured}`} data-field-cover>
        {/* The harbor comes in over the foot of the sum's last screen, so its picture isn't cut on a line. */}
        <div className={styles.bandHead} aria-hidden="true" />
        <NightPosters events={events} />
        <Semester />
        <div ref={recordRef}>
          <WinPrints wins={wins} hackathons={hackathons} />
        </div>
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
            {thing ? (
              <>
                <ScrubWords text={JOIN_CTA.withIdea} />{' '}
                <span className={styles.joinIdea} data-length={thing.length > 34 ? 'long' : thing.length > 15 ? 'middling' : undefined}>
                  <ScrubWords text={thing} />
                </span>
              </>
            ) : (
              <ScrubWords text={JOIN_CTA.title} />
            )}
          </h2>
          <Link className={`${ui.primary} ${styles.joinButton}`} to={JOIN_CTA.cta.href} state={ideaState(idea)}>
            {JOIN_CTA.cta.label}
          </Link>
          {ring && <PhotoRing photos={photos} onEmpty={dropRing} />}
        </section>
      </div>
    </>
  )
}
