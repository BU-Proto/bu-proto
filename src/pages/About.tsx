import type { CSSProperties, ReactNode } from 'react'
import { Link, useLoaderData } from 'react-router'
import { AboutTeam } from '../components/AboutTeam'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { ProgramMark } from '../components/ProgramMark'
import { RoleList } from '../components/RoleList'
import ui from '../components/ui.module.css'
import { ABOUT_INTRO, DIFFERENT, INVOLVED, MANIFESTO, PROGRAMS, TEAM, type Program } from '../content/about'
import { JOIN_CTA } from '../content/home'
import { CONTACT_EMAIL } from '../content/legal'
import { BRAND } from '../content/site'
import type { AboutData } from '../lib/content'
import { nextFor, nextLine } from '../lib/aboutNext'
import { roleIsOpen } from '../lib/roles'
import styles from './About.module.css'

/** How many open roles are named on the page; the rest are a link away, on the board page. */
const ROLES_SHOWN = 3

/** A step's number. The order is the point here: each step is a little more than the last. */
const numbered = (index: number) => String(index + 1).padStart(2, '0')

/**
 * What Proto is, said straight, for someone new. The headline and lede stand on the field, a
 * planet's edge under a night sky. Then, on harbor: the idea in four large lines, what makes it
 * different as four figures across, everything it runs (the three nights as rows, each with when
 * the next one is and its picture printed in the field's cells, then what's in between, four
 * across), who runs it as one sentence from the board, how to get more involved (three steps, and
 * the roles open now), and the ask.
 */
export function About() {
  // Without the board, the roles and the events (they couldn't load) there's no telling who runs
  // it, which roles are open or what's on next, so none of that is said; the way to the roles stays.
  const data = useLoaderData<AboutData | null>()
  const open = data ? data.roles.filter(roleIsOpen) : []
  const revealRef = useReveal<HTMLDivElement>()

  return (
    <div className={`${ui.page} ${styles.page}`}>
      <title>{`${ABOUT_INTRO.tab} · ${BRAND.fullName}`}</title>

      {/* The first screen: the title and lede in the night sky, over the planet's edge, which the
          field draws in the foot of the screen (pageGround's about). The harbor starts under it. */}
      <header className={`${ui.intro} ${styles.first}`} data-spread data-ground-after="">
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
        {/* The idea, in four large lines, the words they turn on in the tracks' colours. */}
        <section className={styles.idea} aria-label={MANIFESTO.label} data-reveal="rise">
          {MANIFESTO.lines.map((line, index) => (
            <p key={index} className={styles.line}>
              {line.map(([text, hue], at) => (
                <span key={at} data-hue={hue} className={hue ? styles.turn : undefined}>
                  {text}
                </span>
              ))}
            </p>
          ))}
        </section>

        {/* What makes it different, to take in at a glance: four figures across, each in its colour
            over a hairline, a few words under it. */}
        <section className={styles.section} aria-labelledby="different">
          <h2 id="different" className={`${ui.sectionTitle} ${styles.head}`} data-reveal="rise">
            {DIFFERENT.title}
          </h2>
          <ul className={styles.figures}>
            {DIFFERENT.figures.map((item, index) => (
              <li key={item.figure} className={styles.figure} data-hue={item.hue} data-reveal="rise" style={{ '--d': `${index * 90}ms` } as CSSProperties}>
                <span className={styles.figureMark}>{item.figure}</span>
                <span className={styles.figureLabel}>{item.label}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Everything we run, in two tiers so it reads as a few things and not a list: the three
            kinds of night as rows, then what's there in between, four across. */}
        <section className={styles.section} aria-labelledby="programs">
          <header className={`${ui.sectionHead} ${styles.head}`} data-reveal="rise">
            <h2 id="programs" className={ui.sectionTitle}>
              {PROGRAMS.title}
            </h2>
            <p className={ui.sectionLede}>{PROGRAMS.lede}</p>
          </header>

          <ul className={styles.nights}>
            {PROGRAMS.nights.map((night) => (
              <NightRow key={night.name} night={night} next={data ? nextFor(night.name, data.events) : undefined} />
            ))}
          </ul>

          <h3 className={`${ui.name} ${styles.betweenTitle}`} data-reveal="rise">
            {PROGRAMS.betweenTitle}
          </h3>
          <ul className={styles.between}>
            {PROGRAMS.between.map((part, index) => (
              <li key={part.name} className={styles.part} data-hue={part.hue} data-reveal="rise" style={{ '--d': `${index * 90}ms` } as CSSProperties}>
                <ProgramMark program={part.name} hue={part.hue} className={styles.partMark} />
                <h4 className={ui.name}>
                  <Link className={styles.stretch} to={part.where.href}>
                    {part.name}
                  </Link>
                </h4>
                <p className={ui.small}>{part.when}</p>
                <p className={styles.text}>{part.text}</p>
                {part.soon && <p className={styles.soon}>{part.soon}</p>}
              </li>
            ))}
          </ul>
        </section>

        {/* Who runs it: the people, in one sentence from the board (AboutTeam), how it stands with
            BU, and the way to reach us. */}
        <Row id="team" title={TEAM.title}>
          {data?.seats.some((seat) => seat.people.length > 0) && <AboutTeam seats={data.seats} />}
          <p className={styles.text}>{TEAM.standing}</p>
          <p className={styles.links}>
            <Link className={ui.textLink} to={TEAM.board.href}>
              {TEAM.board.label}
            </Link>
            <span className={styles.contact}>
              {TEAM.contact}{' '}
              <a className={ui.textLink} href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
            </span>
          </p>
        </Row>

        {/* How to get more involved: three steps across, each a little more than the last, and
            under them the roles open now, set as the board page sets them. */}
        <section id={INVOLVED.id} className={styles.section} aria-labelledby="involved-title">
          <header className={`${ui.sectionHead} ${styles.head}`} data-reveal="rise">
            <h2 id="involved-title" className={ui.sectionTitle}>
              {INVOLVED.title}
            </h2>
            <p className={ui.sectionLede}>{INVOLVED.lede}</p>
          </header>

          <ol className={styles.steps}>
            {INVOLVED.steps.map((step, index) => (
              <li key={step.name} className={styles.step} data-hue={step.hue} data-reveal="rise" style={{ '--d': `${index * 120}ms` } as CSSProperties}>
                <span className={styles.number} aria-hidden="true">
                  {numbered(index)}
                </span>
                <h3 className={ui.name}>{step.name}</h3>
                <p className={styles.text}>{step.text}</p>
                {step.where && (
                  <Link className={ui.textLink} to={step.where.href}>
                    {step.where.label}
                  </Link>
                )}
                {/* The last step is the roles: named under the steps when any are open. */}
                {index === INVOLVED.steps.length - 1 && data && open.length === 0 && <p className={styles.text}>{INVOLVED.none}</p>}
                {index === INVOLVED.steps.length - 1 && (
                  <Link className={ui.textLink} to={INVOLVED.roles.href}>
                    {open.length > 0 ? INVOLVED.all(open.length) : INVOLVED.roles.label}
                  </Link>
                )}
              </li>
            ))}
          </ol>

          {open.length > 0 && (
            <div className={styles.roles} data-reveal="rise">
              <h3 className={ui.small}>{INVOLVED.rolesLabel}</h3>
              <RoleList roles={open.slice(0, ROLES_SHOWN)} />
            </div>
          )}
        </section>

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
 * One kind of night: its picture and how often, set large in its colour, in the left half; what it
 * is, when the next one is (from the calendar) and the way to it in the right half.
 * The whole row is the link.
 */
function NightRow({ night, next }: { night: Program; next: ReturnType<typeof nextFor> }) {
  return (
    <li className={styles.night} data-hue={night.hue} data-reveal="rise">
      <div className={styles.nightSide}>
        <ProgramMark program={night.name} hue={night.hue} />
        <p className={styles.cadence}>{night.when}</p>
      </div>
      <div className={styles.nightBody}>
        <h3 className={ui.name}>
          <Link className={styles.stretch} to={night.where.href}>
            {night.name}
          </Link>
        </h3>
        {next && <p className={styles.next}>{nextLine(next)}</p>}
        <p className={styles.text}>{night.text}</p>
        {night.points.length > 0 && (
          <ul className={styles.points}>
            {night.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}
        <span className={styles.where}>{night.where.label}</span>
      </div>
    </li>
  )
}
