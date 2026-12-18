import { useRef } from 'react'
import { Link } from 'react-router'
import { FUND_NOTE, RHYTHM, RHYTHM_INTRO, SEMESTER, type Beat } from '../content/home'
import type { SemesterWeeks } from '../lib/semester'
import ui from './ui.module.css'
import styles from './Semester.module.css'
import { useSemester } from './useSemester'

/** The beats in the first year, in the order the light gets to them; and the one that isn't on yet. */
const BEATS = RHYTHM.filter((beat) => !beat.later)
const LATER = RHYTHM.find((beat) => beat.later)

/** Which beat the trips are: the fund is said beside them, and their light comes in crests. */
const TRIP = 'Hackathon trip'
const weeksOf = (what: string) => RHYTHM.find((beat) => beat.what === what)?.weeks ?? []

/** The semester as the picture draws it, from the same beats. */
const WEEKS: SemesterWeeks = {
  weeks: SEMESTER.weeks,
  trips: weeksOf(TRIP),
  firesides: weeksOf('Fireside'),
  demo: weeksOf('Demo night')[0] ?? SEMESTER.weeks,
}

/** What's on in a week, read out as the control moves: "About week 4: Build night, Fireside, Hackathon trip". */
const weekSaid = (week: number) => `${SEMESTER.week(week)}: ${BEATS.filter((beat) => beat.weeks.includes(week)).map((beat) => beat.what).join(', ')}`

function Words({ beat, index }: { beat: Beat; index: number }) {
  return (
    <div className={styles.beat} data-beat={index} data-hue={beat.hue}>
      <h3 className={styles.name}>{beat.what}</h3>
      <p className={styles.when}>{beat.when}</p>
      <p className={styles.detail}>{beat.detail}</p>
      {beat.what === TRIP && (
        <p className={styles.detail}>
          {FUND_NOTE.text}{' '}
          <Link className={ui.textLink} to={FUND_NOTE.link.href}>
            {FUND_NOTE.link.label}
          </Link>
        </p>
      )}
      {index === BEATS.length && LATER && (
        <div className={styles.later}>
          <h3>{LATER.what}</h3>
          <p>
            {SEMESTER.later}. {LATER.detail}
          </p>
        </div>
      )}
    </div>
  )
}

/**
 * The rhythm: a semester as one horizon of light (lib/semester), held on the screen while the page
 * scrolls the light along it. Each beat is named, large, as the light first gets to it. The weeks
 * can be gone to as well: press or drag along the horizon, or use the arrow keys on the control
 * over it. All of them only move the page, which moves the light. Under reduced motion it is one
 * finished picture with every beat written over it.
 */
export function Semester() {
  const sectionRef = useRef<HTMLElement>(null)
  useSemester(sectionRef, WEEKS, weekSaid)

  return (
    <section ref={sectionRef} className={styles.section} aria-labelledby="rhythm">
      <div className={styles.stage} data-stage>
        <canvas className={styles.print} aria-hidden="true" />
        <div className={styles.reach} data-reach aria-hidden="true" />
        <div className={styles.words}>
          <div className={styles.beat} data-beat={0} data-on>
            <h2 id="rhythm" className={styles.name}>
              {RHYTHM_INTRO.title}
            </h2>
            <p className={styles.detail}>{RHYTHM_INTRO.lede}</p>
          </div>
          {BEATS.map((beat, index) => (
            <Words key={beat.what} beat={beat} index={index + 1} />
          ))}
        </div>
        <input className={styles.go} type="range" min={1} max={SEMESTER.weeks} step={1} defaultValue={1} aria-label={SEMESTER.go} aria-valuetext={weekSaid(1)} />
        <p className={styles.here} data-here aria-hidden="true">
          {SEMESTER.week(1)}
        </p>
      </div>
    </section>
  )
}
