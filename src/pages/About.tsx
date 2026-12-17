import { useRef, type CSSProperties } from 'react'
import { Link, useLoaderData } from 'react-router'
import lui from '../components/landing.module.css'
import { RevealWords } from '../components/motion/RevealWords'
import { ScrubWords } from '../components/motion/ScrubWords'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { NightsScene } from '../components/NightsScene'
import { ProtoDefinition } from '../components/ProtoDefinition'
import { RoleCall } from '../components/RoleCall'
import ui from '../components/ui.module.css'
import { Countdown } from '../components/Countdown'
import { SampleTag } from '../components/SampleTag'
import { ABOUT_INTRO, ASK, DEFINITION, IDEAS, INVOLVED, MANIFESTO, NIGHTS } from '../content/about'
import { NEXT_EVENT } from '../content/events'
import { JOIN_CTA } from '../content/home'
import { SEAT_SECTIONS } from '../content/roles'
import { BRAND } from '../content/site'
import type { AboutData } from '../lib/content'
import { daysUntil, dateParts, startsAt } from '../lib/dates'
import { eventPath } from '../lib/paths'
import { leaders, roleIsOpen } from '../lib/roles'
import styles from './About.module.css'

/** The manifesto's words, each with its place in the whole (its turn to light) and its colour. */
const MANIFESTO_LINES = (() => {
  let turn = 0
  return MANIFESTO.lines.map((line) =>
    line.flatMap(([text, hue]) =>
      text
        .trim()
        .split(/\s+/)
        .map((word) => ({ word, hue, turn: turn++ })),
    ),
  )
})()
const MANIFESTO_WORDS = MANIFESTO_LINES.reduce((count, line) => count + line.length, 0)
const MANIFESTO_TEXT = MANIFESTO.lines.map((line) => line.map(([text]) => text).join('')).join(' ')

/** The things' colours in turn, as the tracks take them. */
const THING_HUES = ['sky', 'iris', 'rose'] as const

/**
 * Proto as a short pitch, told as the page scrolls, in the landing's own print. A first screen on
 * the field (the planet's edge, the headline rising into the night sky over it). A harbor band:
 * what the name means, the word gathering out of a sky of cells (ProtoDefinition); the idea, four
 * lines held on screen and lit a word at a time by the scroll; and that it isn't only for people
 * who code, one line whose ending the scroll keeps changing. Then the field again, for what you get
 * here: a sum that adds up on one held screen, the picture changing with each thing added
 * (NightsScene, which also turns the field to its dawn for the end). A second harbor band, for
 * whoever the pitch has landed with: the way to do more than show up, the open roles finishing a
 * line in turn, each pitched in its own words (RoleCall). It ends back on the field, on its dawn,
 * for the ask.
 */
export function About() {
  // Without the board, the roles and the events (they couldn't load) there's no telling who runs
  // it, which roles are open or what's on next, so none of that is said; the way to the roles stays.
  const data = useLoaderData<AboutData | null>()
  const open = data ? data.roles.filter(roleIsOpen) : []
  const lead = data ? leaders(data.seats) : null
  const firstRef = useReveal<HTMLElement>('0px')
  const revealRef = useReveal<HTMLDivElement>()
  const closingRef = useRef<HTMLDivElement>(null)
  const askRef = useRef<HTMLElement>(null)
  // The next event anyone can come to: invite-only nights stay on the calendar, not under the ask.
  const next = data?.events.filter((event) => daysUntil(event.date) >= 0 && !event.inviteOnly).sort((a, b) => a.date.localeCompare(b.date))[0]
  const nextDay = next ? dateParts(next.date) : null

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
        <p className={styles.cue} data-reveal="rise" style={{ '--d': '1100ms' } as CSSProperties} aria-hidden="true">
          {ABOUT_INTRO.cue}
          <span className={styles.cueRule} />
        </p>
      </header>

      {/* Everything on harbor settles in as it comes up the screen (see motion/useReveal). */}
      <div ref={revealRef} className={`${motion.reveal} ${styles.about}`}>
        {/* A harbor band, opaque and as wide as the screen: while it fills the screen the field
            behind rests (dither-field's data-field-cover). */}
        <div className={`${styles.bleed} ${styles.ink}`} data-field-cover>
          {/* The planet's night side going out into the harbor: it hangs off the band's top,
              outside its box, so the field never counts it as covering. */}
          <div className={styles.bandHead} aria-hidden="true" />

          {/* What the name means: the word gathers out of a sky of cells, then its senses. */}
          <ProtoDefinition
            title={DEFINITION.title}
            word={DEFINITION.word}
            say={DEFINITION.say}
            kind={DEFINITION.kind}
            senses={DEFINITION.senses}
          />

          {/* The idea. Where the browser can tie an animation to the scroll, the lines are held on
              screen while the page scrolls through the room after them, and each word lights in
              its turn; elsewhere, and under reduced motion, they're simply set, lit. */}
          <section className={styles.manifesto} style={{ '--n': MANIFESTO_WORDS } as CSSProperties} aria-label={MANIFESTO.label}>
            <div className={styles.manifestoPin}>
              <p className={motion.srOnly}>{MANIFESTO_TEXT}</p>
              <div className={styles.lines} aria-hidden="true">
                {MANIFESTO_LINES.map((line, index) => (
                  <p key={index} className={styles.line}>
                    {line.map(({ word, hue, turn }, at) => (
                      <span key={turn}>
                        {at > 0 && ' '}
                        <span className={styles.lit} data-hue={hue} style={{ '--i': turn } as CSSProperties}>
                          {word}
                        </span>
                      </span>
                    ))}
                  </p>
                ))}
              </div>
              <ul className={styles.facts}>
                {MANIFESTO.facts.map((fact, index) => (
                  <li key={fact} className={styles.fact} style={{ '--k': index } as CSSProperties}>
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* That it isn't only for people who code. One line, "Bring ___": the word holds the
              middle of the screen while the things an idea can be go past it, each lit in its
              colour as it finishes the line, the last of them the reader's own. */}
          <section className={styles.section} aria-labelledby="ideas">
            <header className={lui.sectionHead}>
              <h2 id="ideas" className={lui.sectionTitle} data-reveal="words">
                <RevealWords text={IDEAS.title} />
              </h2>
              <div className={lui.sectionAside} data-reveal="rise">
                <p className={lui.sectionLede}>{IDEAS.lede}</p>
              </div>
            </header>
            <div className={styles.bring}>
              <p className={styles.bringLead} aria-hidden="true">
                {IDEAS.lead}
              </p>
              {/* Read out as a list of whole lines: "Bring an app", "Bring a brand". */}
              <ul className={styles.things}>
                {IDEAS.items.map((item, index) => (
                  <li key={item} className={styles.thing} data-hue={THING_HUES[index % THING_HUES.length]}>
                    <span className={motion.srOnly}>{IDEAS.lead} </span>
                    {item}
                  </li>
                ))}
                <li className={`${styles.thing} ${styles.yours}`}>
                  <span className={motion.srOnly}>{IDEAS.lead} </span>
                  {IDEAS.yours}
                </li>
              </ul>
            </div>
            <p className={styles.bringJoin} data-reveal="rise">
              <Link className={ui.textLink} to={IDEAS.join.href}>
                {IDEAS.join.label}
              </Link>
            </p>
          </section>

          {/* The harbor gives way to the field for what you get here. */}
          <div className={styles.bandFoot} aria-hidden="true" />
        </div>

        <NightsScene title={NIGHTS.title} start={NIGHTS.start} total={NIGHTS.total} nights={NIGHTS.nights} closingRef={closingRef} askRef={askRef} />

        {/* Harbor again, under the last night. Halfway down it the field, out of sight, turns to
            its dawn (NightsScene), so it's kept taller than the screen. */}
        <div ref={closingRef} className={`${styles.bleed} ${styles.ink} ${styles.closing}`} data-field-cover>
          <div className={styles.bandHead} aria-hidden="true" />

          {/* For whoever likes where this is going: the way to do more than show up. A lead in two
              voices, the open roles finishing a line in turn, and who runs it now. */}
          <section id={INVOLVED.id} className={`${styles.section} ${styles.involved}`} aria-label={INVOLVED.label}>
            <p className={`${lui.lead} ${styles.lead}`} data-reveal="rise">
              {INVOLVED.open} <em>{INVOLVED.rest}</em>
            </p>

            <div data-reveal="rise">
              {open.length > 0 ? (
                <RoleCall
                  roles={open}
                  lead={INVOLVED.lead}
                  apply={INVOLVED.apply}
                  all={{ label: INVOLVED.all(open.length), href: INVOLVED.roles.href }}
                  labels={SEAT_SECTIONS}
                  pickLabel={INVOLVED.pick}
                />
              ) : (
                <p className={styles.noRoles}>
                  {data && <>{INVOLVED.none} </>}
                  <Link className={ui.textLink} to={INVOLVED.roles.href}>
                    {INVOLVED.roles.label}
                  </Link>
                </p>
              )}
            </div>

            <p className={styles.who} data-reveal="rise">
              <span>{INVOLVED.who(lead)}</span>
              <Link className={ui.textLink} to={INVOLVED.board.href}>
                {INVOLVED.board.label}
              </Link>
            </p>
          </section>

          {/* The dark gives way to the field for the last word: the harbor fades out under the band
              onto the field's dawn below. It hangs off the band's foot, outside its box. */}
          <div className={styles.bandFoot} aria-hidden="true" />
        </div>
      </div>

      {/* The ask, back on the field, whose dawn comes up from the foot of the screen as it arrives
          (NightsScene). The landing's three lines, one under another, each lit in its turn as it
          rises; its title, lit word by word; and the way in. Over it all, the next night anyone
          can come to, counted down to the second, so there's a real night to say yes to. As on
          the landing, none of it is marked for the field to step back
          from: the dawn leaves the words in calm blue. */}
      <section ref={askRef} className={styles.join} aria-labelledby="join">
        {/* Over the ask, in the calm of the sky (the dawn's light is at the foot): the next night
            anyone can come to, on one line, counted down. */}
        {next && nextDay && (
          <div className={styles.next}>
            <p className={styles.nextLabel}>{ASK.next}</p>
            <p className={styles.nextName}>
              <Link className={styles.nextLink} to={eventPath(next)}>
                {next.title}
              </Link>
              <SampleTag show={next.placeholder} />
            </p>
            <p className={styles.nextWhen}>
              {nextDay.weekdayLong}, {nextDay.monthLong} {nextDay.day}
              {next.time && <> · {next.time}</>}
            </p>
            <Countdown target={startsAt(next.date, next.time)} label={`${NEXT_EVENT.when(daysUntil(next.date))}, ${next.time}`} />
          </div>
        )}
        <p className={styles.joinAside}>
          {JOIN_CTA.aside.map((line) => (
            <span key={line} className={styles.joinAsideLine}>
              <ScrubWords text={line} />
            </span>
          ))}
        </p>
        <h2 id="join" className={styles.joinTitle}>
          <ScrubWords text={JOIN_CTA.title} />
        </h2>
        <p className={styles.joinLede}>{JOIN_CTA.lede}</p>
        <Link className={`${ui.primary} ${styles.bigButton}`} to={JOIN_CTA.cta.href}>
          {JOIN_CTA.cta.label}
        </Link>

      </section>
    </>
  )
}
