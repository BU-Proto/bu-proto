import { useState, type ReactNode } from 'react'
import { Link, useLoaderData } from 'react-router'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { Picture } from '../components/Picture'
import ui from '../components/ui.module.css'
import { ABOUT_INTRO, OFFER, WHAT, WHO, WHY, type Night } from '../content/about'
import { EVENT_DETAIL } from '../content/events'
import { JOIN_CTA, TRACKS } from '../content/home'
import { BRAND } from '../content/site'
import type { BoardSeatsData } from '../lib/content'
import { rolePath } from '../lib/paths'
import { leaders, openSeats } from '../lib/roles'
import styles from './About.module.css'

/**
 * What Proto is, as one page: the statement on the field, what it is and who it's for, why, then
 * what it offers (the nights beside one picture that changes, the rest as plain rows), who runs it
 * and the ask.
 */
export function About() {
  // Without the board (it couldn't load) there's no telling who runs it or which seats are open,
  // so neither is said.
  const board = useLoaderData<BoardSeatsData | null>()
  const open = board ? openSeats(board.seats.map((seat) => seat.role)) : []
  const lead = board ? leaders(board.seats) : null
  const revealRef = useReveal<HTMLDivElement>()

  return (
    <div className={`${ui.page} ${styles.page}`}>
      <title>{`${ABOUT_INTRO.tab} · ${BRAND.fullName}`}</title>

      <header className={ui.intro} data-spread data-ground-after="">
        <div className={ui.introHead}>
          <h1 className={ui.introTitle} data-fog-clear>
            {ABOUT_INTRO.title}
          </h1>
        </div>
        <div className={ui.introSide}>
          <p className={ui.introLede} data-fog-clear>
            {ABOUT_INTRO.lede}
          </p>
        </div>
      </header>

      <div ref={revealRef} className={motion.reveal}>
        <Row id="what" title={WHAT.title}>
          <p className={styles.statement}>{WHAT.text}</p>
        </Row>

        <div className={styles.ways} data-reveal="rise">
          <p className={styles.waysLead}>{WHAT.tracksLead}</p>
          {/* A sequence, first-timer to founder, so an ordered list, each with its trail glyph. */}
          <ol className={styles.tracks}>
            {TRACKS.map((track) => (
              <li key={track.name} className={styles.track} data-hue={track.hue}>
                <h3 className={ui.name}>
                  <span className={styles.glyph} aria-hidden="true">
                    {track.glyph}
                  </span>
                  {track.name}
                </h3>
                <p>{track.who}</p>
              </li>
            ))}
          </ol>
        </div>

        <Row id="why" title={WHY.title}>
          <p className={styles.statement}>{WHY.text}</p>
        </Row>

        <section id={OFFER.id} className={styles.offer} aria-labelledby="offer-title">
          <header className={styles.offerHead} data-reveal="rise">
            <h2 id="offer-title" className={ui.sectionTitle}>
              {OFFER.title}
            </h2>
            <p className={styles.ask}>{OFFER.lede}</p>
          </header>
          <Nights nights={OFFER.nights} />
          <ul className={`${ui.rows} ${styles.rest}`}>
            {OFFER.rest.map((item) => (
              <li key={item.name} className={styles.entry}>
                <h3 className={ui.name}>
                  <Link className={styles.stretch} to={item.where.href}>
                    {item.name}
                  </Link>
                </h3>
                <p className={styles.entryText}>
                  {'soon' in item && <span className={styles.soon}>{item.soon} </span>}
                  {item.text}
                </p>
                <span className={styles.where}>{item.where.label}</span>
              </li>
            ))}
          </ul>
        </section>

        <Row id="who" title={WHO.title}>
          <p className={styles.statement}>{WHO.text(lead)}</p>
          {open.length > 0 && (
            <div className={styles.seats}>
              <h3 className={ui.small}>{WHO.openLead}</h3>
              <ul className={styles.links}>
                {open.map((seat) => (
                  <li key={seat.id}>
                    <Link className={ui.textLink} to={rolePath(seat)}>
                      {seat.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className={styles.links}>
            <Link className={ui.textLink} to={WHO.board.href}>
              {WHO.board.label}
            </Link>
            {open.length > 0 && (
              <Link className={ui.textLink} to={WHO.apply.href}>
                {WHO.apply.label}
              </Link>
            )}
          </p>
        </Row>

        <Row id="join" title={JOIN_CTA.title}>
          <p className={styles.ask}>{JOIN_CTA.lede}</p>
          <Link className={ui.primary} to={JOIN_CTA.cta.href}>
            {JOIN_CTA.cta.label}
          </Link>
        </Row>
      </div>
    </div>
  )
}

/** A section as one line of the page: its title at the left, what it says at the right. */
function Row({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={styles.row} aria-labelledby={id} data-reveal="rise">
      <h2 id={id} className={ui.sectionTitle}>
        {title}
      </h2>
      <div className={styles.rowBody}>{children}</div>
    </section>
  )
}

/**
 * The four nights by name, and one picture beside them: the first's until another is pointed at or
 * focused, as the landing's next hackathons are. The pictures are credited ones of campus.
 */
function Nights({ nights }: { nights: readonly Night[] }) {
  const [on, setOn] = useState(0)
  // The pictures that couldn't be had, so nothing credits a photograph that isn't there.
  const [gone, setGone] = useState<readonly number[]>([])
  const { photo } = nights[on]!

  return (
    <div className={styles.nights} data-reveal="rise">
      <ul className={ui.rows}>
        {nights.map((night, index) => (
          <li
            key={night.name}
            className={styles.night}
            data-hue={night.hue}
            data-on={index === on || undefined}
            onPointerEnter={() => setOn(index)}
            onFocus={() => setOn(index)}
          >
            <h3 className={styles.nightName}>
              <Link className={styles.stretch} to={night.where.href}>
                {night.name}
              </Link>
            </h3>
            <span className={styles.where}>{night.where.label}</span>
            <p className={styles.entryText}>{night.text}</p>
          </li>
        ))}
      </ul>

      <figure className={styles.show}>
        <div className={styles.frame}>
          {nights.map((night, index) => (
            <div
              key={night.name}
              data-on={index === on || undefined}
              aria-hidden={index !== on}
              onErrorCapture={() => setGone((before) => [...before, index])}
            >
              {/* Commons' copy at 1280px: the largest this is ever shown at, near enough. */}
              <Picture src={night.photo.src.replace('/1920px-', '/1280px-')} alt={night.photo.alt} name={night.name} shape={1.25} rounded />
            </div>
          ))}
        </div>
        <figcaption className={ui.small}>
          {!gone.includes(on) && (
            <>
              {photo.alt}. {EVENT_DETAIL.photoBy} {photo.author},{' '}
              <a href={photo.source} target="_blank" rel="noopener noreferrer">
                {photo.license} {EVENT_DETAIL.viaCommons}
              </a>
            </>
          )}
        </figcaption>
      </figure>
    </div>
  )
}
