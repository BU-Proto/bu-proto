import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { Role } from '../../shared/api'
import type { Hue } from '../content/types'
import { rolePath } from '../lib/paths'
import { roleLine } from '../lib/roles'
import { reducedMotion, useInView } from '../lib/useInView'
import ui from './ui.module.css'
import styles from './RoleCall.module.css'

/** How long each role holds the line before the next: long enough to read what's under it. */
const HOLD_MS = 5200
/** The glyphs a title decodes through (the landing's own), and how long each letter takes to land. */
const DECODE_GLYPHS = ".,:;'-~=+<>*xo%#@"
const LETTER_MS = 28
/** The roles' colours in turn, as the tracks take them. */
const HUES: readonly Hue[] = ['sky', 'iris', 'rose']
/** The most of a role's lists shown here: the rest is on its own page. */
const MOST = 3

/** `text`, its letters landing left to right out of the field's glyphs each time it changes. */
function useDecoded(text: string): string {
  const [shown, setShown] = useState(text)
  useEffect(() => {
    if (reducedMotion()) return
    const frame = { id: 0 }
    const start = performance.now()
    const tick = (now: number) => {
      const landed = Math.floor((now - start) / LETTER_MS)
      if (landed >= text.length) {
        setShown(text)
        return
      }
      const churn = Math.floor(now / 55)
      let out = text.slice(0, landed)
      for (let i = landed; i < text.length; i++) out += text[i] === ' ' ? ' ' : DECODE_GLYPHS[(i * 7 + churn) % DECODE_GLYPHS.length]
      setShown(out)
      frame.id = requestAnimationFrame(tick)
    }
    frame.id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.id)
  }, [text])
  // Under reduced motion nothing decodes: the title is just the title.
  return reducedMotion() ? text : shown
}

interface RoleCallProps {
  roles: readonly Role[]
  /** The line each role finishes. */
  lead: string
  apply: string
  /** The way to the whole list, and what it's called. */
  all: { label: string; href: string }
  /** What each part of a role's pitch is called, as its own page calls them. */
  labels: { fit: string; own: string; get: string }
  /** The row of every open role, for screen readers. */
  pickLabel: string
}

/**
 * The open roles, one at a time, finishing a line: "Proto is looking for its next ___". The role
 * showing is pitched in its own words, from the portal: its one line under its name, then who it
 * suits, what you'd be in charge of and what you get, and the way to apply for it. Every open role
 * is named in a row under that, the one showing in its colour; picking one shows it and stops the
 * turn for good, since whoever picked is reading. Left alone the line moves on by itself, a
 * hairline under it running out as each role's turn does. The turn waits while the pointer or the
 * keyboard is on it, so the role never changes under someone about to press, and while it's off
 * screen, and under reduced motion it never starts.
 */
export function RoleCall({ roles, lead, apply, all, labels, pickLabel }: RoleCallProps) {
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)
  const [picked, setPicked] = useState(false)
  const [calm] = useState(() => typeof window !== 'undefined' && reducedMotion())
  const [ref, inView] = useInView<HTMLDivElement>('0px', 0, true)
  const role = roles[index % roles.length]!
  const title = useDecoded(role.title)
  const turning = !held && !picked && !calm && inView && roles.length > 1

  // Counted from the last change, so every role gets a whole turn.
  useEffect(() => {
    if (!turning) return
    const id = window.setTimeout(() => setIndex((at) => (at + 1) % roles.length), HOLD_MS)
    return () => window.clearTimeout(id)
  }, [index, turning, roles.length])

  const own = role.own.slice(0, MOST)
  const gets = role.gets.slice(0, MOST)
  const terms = [role.team, role.commitment].filter(Boolean)

  return (
    <div
      ref={ref}
      className={styles.call}
      data-hue={HUES[index % HUES.length]}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className={styles.pitch}>
        <p className={styles.line}>
          <span className={styles.lead}>{lead}</span>{' '}
          <span className={styles.title}>
            <span aria-hidden="true">{title}</span>
            <span className={styles.srOnly}>{role.title}</span>
          </span>
        </p>
        {/* How long this role has left, as a hairline running out. Keyed, so it starts over with
            each role and each time the turn takes up again. */}
        <span
          key={`${role.id}-${turning}`}
          className={styles.timer}
          data-turning={turning || undefined}
          style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties}
          aria-hidden="true"
        />
        {/* Keyed, so each role's words come up afresh. */}
        <p key={role.id} className={styles.headline}>
          {roleLine(role)}
        </p>
        <div className={styles.actions}>
          <Link className={`${ui.primary} ${styles.apply}`} to={rolePath(role)}>
            {apply}
          </Link>
          <Link className={ui.textLink} to={all.href}>
            {all.label}
          </Link>
        </div>
      </div>

      {/* The role's own pitch, each part under a hairline. Keyed, so they come up afresh, one after another. */}
      <dl key={role.id} className={styles.details}>
        {role.fit && (
          <div className={styles.detail} style={{ '--k': 0 } as CSSProperties}>
            <dt>{labels.fit}</dt>
            <dd className={styles.fit}>{role.fit}</dd>
          </div>
        )}
        {own.length > 0 && (
          <div className={styles.detail} style={{ '--k': 1 } as CSSProperties}>
            <dt>{labels.own}</dt>
            {own.map((item) => (
              <dd key={item}>{item}</dd>
            ))}
          </div>
        )}
        {gets.length > 0 && (
          <div className={styles.detail} style={{ '--k': 2 } as CSSProperties}>
            <dt>{labels.get}</dt>
            {gets.map((item) => (
              <dd key={item}>{item}</dd>
            ))}
          </div>
        )}
        {terms.length > 0 && (
          <div className={`${styles.detail} ${styles.terms}`} style={{ '--k': 3 } as CSSProperties}>
            <dt className={styles.srOnly}>{role.title}</dt>
            <dd>{terms.join(' · ')}</dd>
          </div>
        )}
      </dl>

      {roles.length > 1 && (
        <ul className={styles.picker} aria-label={pickLabel}>
          {roles.map((each, at) => (
            <li key={each.id}>
              <button
                type="button"
                className={styles.pick}
                data-hue={HUES[at % HUES.length]}
                aria-pressed={at === index}
                onClick={() => {
                  setIndex(at)
                  setPicked(true)
                }}
              >
                {each.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
