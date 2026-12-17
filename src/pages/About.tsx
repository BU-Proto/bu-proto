import { useEffect, useRef, type CSSProperties, type RefObject } from 'react'
import { Link, useLoaderData } from 'react-router'
import lui from '../components/landing.module.css'
import { RevealWords } from '../components/motion/RevealWords'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { NightsScene } from '../components/NightsScene'
import { AboutTeam } from '../components/AboutTeam'
import { ProgramMark } from '../components/ProgramMark'
import ui from '../components/ui.module.css'
import { ABOUT_INTRO, DIFFERENT, INVOLVED, MANIFESTO, NIGHTS, PROGRAMS, TEAM } from '../content/about'
import { JOIN_CTA } from '../content/home'
import { CONTACT_EMAIL } from '../content/legal'
import { BRAND } from '../content/site'
import type { AboutData } from '../lib/content'
import { nextFor, nextLine } from '../lib/aboutNext'
import { rolePath } from '../lib/paths'
import { deadlineOf, roleIsOpen, roleLine } from '../lib/roles'
import styles from './About.module.css'

/** A row's number, as the landing's ways in are numbered: 01, 02. */
const numbered = (index: number) => String(index + 1).padStart(2, '0')

/**
 * The room the footer takes under the ask at the very end of the page, handed to the stylesheet as
 * --footer-room, so the ask and the footer together are one screen when the page is scrolled to
 * its end (as on the landing, whose simple footer this page shares: see Layout). Where the footer
 * would take more than FOOTER_ROOM_MAX of the screen (a phone, where it stacks tall), it's 0: the
 * ask is a whole screen of its own and the footer scrolls in after it.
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
 * What Proto is, said straight, for someone new, in the landing's own print, and laid out so the
 * eye crosses the page and doesn't run down one side of it. A first screen on the field (the
 * planet's edge, the headline rising into the night sky over it). A harbor band: the idea in four
 * large lines, centred, and what makes it different as four figures across. Then the page's one
 * held screen, on the field again: what you get here, a sum that adds up, the picture changing
 * with each thing added (NightsScene, which also hands the field over before it and turns it to
 * its dawn after). A second harbor band, which is the information: everything we run (three
 * nights, the sides swapping row by row, then what's in between, four across), who runs it, as one
 * centred sentence, and how to get more involved, three steps ending on the open roles. It ends
 * back on the field, on its dawn, for the ask. Apart from the one scene nothing is held or moved
 * by the scroll: the rest settles in once as it arrives and then stays put.
 */
/** How many open roles are named on the page, one row across; the rest are a link away. */
const ROLES_SHOWN = 3

export function About() {
  // Without the board, the roles and the events (they couldn't load) there's no telling who runs
  // it, which roles are open or what's on next, so none of that is said; the way to the roles stays.
  const data = useLoaderData<AboutData | null>()
  const open = data ? data.roles.filter(roleIsOpen) : []
  const firstRef = useReveal<HTMLElement>('0px')
  const revealRef = useReveal<HTMLDivElement>()
  const openingRef = useRef<HTMLDivElement>(null)
  const closingRef = useRef<HTMLDivElement>(null)
  const askRef = useRef<HTMLElement>(null)
  useFooterRoom(askRef)

  return (
    <>
      <title>{`${ABOUT_INTRO.tab} · ${BRAND.fullName}`}</title>

      {/* The first screen: the field's picture, and the headline in the sky over it, in the print's
          headline face as the landing's line is, its words rising in as the page opens. */}
      <header ref={firstRef} className={`${motion.reveal} ${styles.first}`}>
        <h1 className={styles.headline} data-fog-clear data-reveal="words">
          <RevealWords text={ABOUT_INTRO.title} />
        </h1>
        <p className={styles.firstLede} data-fog-clear data-reveal="rise" style={{ '--d': '700ms' } as CSSProperties}>
          {ABOUT_INTRO.lede}
        </p>
      </header>

      {/* Everything on harbor settles in as it comes up the screen (see motion/useReveal). */}
      <div ref={revealRef} className={`${motion.reveal} ${styles.about}`}>
        {/* A harbor band, opaque and as wide as the screen (dither-field's data-field-cover). As it
            comes up the screen the first screen's picture drains away under it, and the field
            takes the first picture of the scene after it while there's nothing of it to see
            (NightsScene), so the band can be as short as what it holds. */}
        <div ref={openingRef} className={`${styles.bleed} ${styles.ink} ${styles.opening}`} data-field-cover>
          {/* The planet's night side going out into the harbor: it hangs off the band's top,
              outside its box, so the field never counts it as covering. */}
          <div className={styles.bandHead} aria-hidden="true" />

          {/* The idea, in four large lines, the words they turn on in the tracks' colours. */}
          <section className={`${styles.section} ${styles.idea}`} aria-label={MANIFESTO.label}>
            <div className={styles.lines} data-reveal="rise">
              {MANIFESTO.lines.map((line, index) => (
                <p key={index} className={styles.line}>
                  {line.map(([text, hue], at) => (
                    <span key={at} data-hue={hue} className={hue ? styles.turn : undefined}>
                      {text}
                    </span>
                  ))}
                </p>
              ))}
            </div>
          </section>

          {/* What makes it different, to take in at a glance: four figures set very large, each
              in its colour over a hairline, a few words under each. */}
          <section className={styles.section} aria-labelledby="different">
            <h2 id="different" className={`${styles.quietTitle} ${styles.centred}`} data-reveal="rise">
              {DIFFERENT.title}
            </h2>
            <ul className={styles.figures}>
              {DIFFERENT.figures.map((item, index) => (
                <li
                  key={item.figure}
                  className={styles.figure}
                  data-hue={item.hue}
                  data-reveal="rise"
                  style={{ '--d': `${index * 90}ms` } as CSSProperties}
                >
                  <span className={styles.figureMark}>{item.figure}</span>
                  <span className={styles.figureLabel}>{item.label}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* The harbor gives way to the field for what you get here. */}
          <div className={styles.bandFoot} aria-hidden="true" />
        </div>

        <NightsScene
          title={NIGHTS.title}
          start={NIGHTS.start}
          total={NIGHTS.total}
          nights={NIGHTS.nights}
          openingRef={openingRef}
          closingRef={closingRef}
          askRef={askRef}
        />

        {/* Harbor again, under the sum. Halfway down it the field, out of sight, turns to its dawn
            (NightsScene). This is the page's information: every part of Proto, then the roles. */}
        <div ref={closingRef} className={`${styles.bleed} ${styles.ink} ${styles.closing}`} data-field-cover>
          <div className={styles.bandHead} aria-hidden="true" />

          {/* Everything we run, in two tiers so it reads as a few things and not a list. The three
              kinds of night, a row each: how often set very large at one edge, in the night's
              colour, what it is in the middle, and its picture (ProgramMark) at the other edge,
              the sides swapping row by row. Then what's there in between, four across, each
              under its picture. */}
          <section className={styles.section} aria-labelledby="programs">
            <header className={`${lui.sectionHead} ${styles.centredHead}`}>
              <h2 id="programs" className={lui.sectionTitle} data-reveal="words">
                <RevealWords text={PROGRAMS.title} />
              </h2>
              <p className={lui.sectionLede} data-reveal="rise">
                {PROGRAMS.lede}
              </p>
            </header>

            <ol className={styles.nights}>
              {PROGRAMS.nights.map((night) => {
                // When the next one is, from the calendar.
                const event = data ? nextFor(night.name, data.events) : undefined
                return (
                  <li key={night.name} className={styles.night} data-hue={night.hue} data-reveal="rise">
                    <p className={styles.cadence} aria-hidden="true">
                      {night.when}
                    </p>
                    <div className={styles.nightBody}>
                      <h3 className={styles.nightName}>{night.name}</h3>
                      {/* Said for screen readers here, since the large one is a picture of it. */}
                      <p className={motion.srOnly}>{night.when}</p>
                      {event && <p className={styles.nightNext}>{nextLine(event)}</p>}
                      <p className={styles.nightText}>{night.text}</p>
                      {night.points.length > 0 && (
                        <ul className={styles.points}>
                          {night.points.map((point) => (
                            <li key={point}>{point}</li>
                          ))}
                        </ul>
                      )}
                      <Link className={styles.stepLink} to={night.where.href}>
                        {night.where.label}
                        <span className={styles.arrow} aria-hidden="true">
                          →
                        </span>
                      </Link>
                    </div>
                    <ProgramMark program={night.name} hue={night.hue} className={styles.nightMark} />
                  </li>
                )
              })}
            </ol>

            <h3 className={styles.quietTitle} data-reveal="rise">
              {PROGRAMS.betweenTitle}
            </h3>
            <ul className={styles.between}>
              {PROGRAMS.between.map((part, index) => (
                <li
                  key={part.name}
                  className={styles.part}
                  data-hue={part.hue}
                  data-reveal="rise"
                  style={{ '--d': `${index * 90}ms` } as CSSProperties}
                >
                  <ProgramMark program={part.name} hue={part.hue} className={styles.partMark} />
                  <h4 className={styles.partName}>
                    <Link className={styles.stretch} to={part.where.href}>
                      {part.name}
                    </Link>
                  </h4>
                  <p className={styles.partWhen}>{part.when}</p>
                  <p className={styles.partText}>{part.text}</p>
                  {part.soon && <p className={styles.partSoon}>{part.soon}</p>}
                  <span className={styles.partArrow} aria-hidden="true">
                    →
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Who runs it: the people, in one large sentence from the board (AboutTeam), how it
              stands with BU, and the way to reach us for whoever wants to work with us. */}
          <section className={`${styles.section} ${styles.team}`} aria-labelledby="team">
            <h2 id="team" className={styles.quietTitle} data-reveal="rise">
              {TEAM.title}
            </h2>
            {/* The people, when the board has loaded and someone holds a seat. */}
            {data?.seats.some((seat) => seat.people.length > 0) && (
              <div data-reveal="rise">
                <AboutTeam seats={data.seats} />
              </div>
            )}
            <p className={styles.standing} data-reveal="rise">
              {TEAM.standing}
            </p>
            <p className={styles.teamLinks} data-reveal="rise">
              <Link className={ui.textLink} to={TEAM.board.href}>
                {TEAM.board.label}
              </Link>
              <span>
                {TEAM.contact}{' '}
                <a className={ui.textLink} href={`mailto:${CONTACT_EMAIL}`}>
                  {CONTACT_EMAIL}
                </a>
              </span>
            </p>
          </section>

          {/* For whoever likes where this is going: how to get more involved, as three steps across,
              each a little more than the last, and under them the roles open now. */}
          <section id={INVOLVED.id} className={`${styles.section} ${styles.involved}`} aria-labelledby="involved-title">
            <header className={`${lui.sectionHead} ${styles.centredHead}`}>
              <h2 id="involved-title" className={lui.sectionTitle} data-reveal="words">
                <RevealWords text={INVOLVED.title} />
              </h2>
              <div className={lui.sectionAside} data-reveal="rise">
                <p className={lui.sectionLede}>{INVOLVED.lede}</p>
              </div>
            </header>

            <ol className={styles.steps}>
              {INVOLVED.steps.map((step, index) => {
                const last = index === INVOLVED.steps.length - 1
                return (
                  <li
                    key={step.name}
                    className={styles.step}
                    data-hue={step.hue}
                    data-reveal="rise"
                    style={{ '--d': `${index * 120}ms` } as CSSProperties}
                  >
                    <span className={styles.number} aria-hidden="true">
                      {numbered(index)}
                    </span>
                    <h3 className={styles.stepName}>{step.name}</h3>
                    <p className={styles.stepText}>{step.text}</p>
                    {step.where && (
                      <Link className={styles.stepLink} to={step.where.href}>
                        {step.where.label}
                        <span className={styles.arrow} aria-hidden="true">
                          →
                        </span>
                      </Link>
                    )}

                    {/* The last step leads to the roles; the ones open now are named under the steps. */}
                    {last && open.length === 0 && data && <p className={styles.stepText}>{INVOLVED.none}</p>}
                    {last && (
                      <Link className={styles.stepLink} to={INVOLVED.roles.href}>
                        {open.length > 0 ? INVOLVED.all(open.length) : INVOLVED.roles.label}
                        <span className={styles.arrow} aria-hidden="true">
                          →
                        </span>
                      </Link>
                    )}
                  </li>
                )
              })}
            </ol>

            {/* The roles open now, by name, across the page under the steps: each a link to its
                own page, where the application is, with what it is and what it takes. */}
            {open.length > 0 && (
              <div className={styles.openRoles} data-reveal="rise">
                <p className={styles.openLabel}>{INVOLVED.rolesLabel}</p>
                <ul className={styles.roleList}>
                  {open.slice(0, ROLES_SHOWN).map((role) => {
                    // What it takes and how long it's open, as the roles page says them.
                    const deadline = deadlineOf(role, INVOLVED.untilFilled)
                    return (
                      <li key={role.id} className={styles.roleRow}>
                        <Link className={styles.role} to={rolePath(role)}>
                          {role.title}
                          <span className={styles.arrow} aria-hidden="true">
                            →
                          </span>
                        </Link>
                        {roleLine(role) && <p className={styles.roleLine}>{roleLine(role)}</p>}
                        <p className={styles.roleTerms}>
                          {role.commitment && <span>{role.commitment} · </span>}
                          <span data-soon={deadline.soon || undefined}>{deadline.text}</span>
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </section>

          {/* The dark gives way to the field for the last word: the harbor fades out under the band
              onto the field's dawn below. It hangs off the band's foot, outside its box. */}
          <div className={styles.bandFoot} aria-hidden="true" />
        </div>
      </div>

      {/* The ask, back on the field, whose dawn comes up from the foot of the screen as it arrives
          (NightsScene). Set as the landing's is: its title in the print's headline face and the
          way in, with the landing's three lines over it, one under another. None of it is marked
          for the field to step back from: the dawn leaves the words in calm blue. The site's
          simple footer stands at the foot of this screen (Layout). */}
      <section ref={askRef} className={styles.join} aria-labelledby="join">
        <p className={styles.joinAside}>
          {JOIN_CTA.aside.map((line) => (
            <span key={line} className={styles.joinAsideLine}>
              {line}
            </span>
          ))}
        </p>
        <h2 id="join" className={styles.joinTitle}>
          {JOIN_CTA.title}
        </h2>
        <Link className={`${ui.primary} ${styles.bigButton}`} to={JOIN_CTA.cta.href}>
          {JOIN_CTA.cta.label}
        </Link>

      </section>
    </>
  )
}
