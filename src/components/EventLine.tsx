import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EVENT_LINE, KIND_HUE, NEXT_EVENT } from '../content/events'
import { dateParts, daysUntil, startsAt } from '../lib/dates'
import { kindAddsInfo } from '../lib/events'
import { eventPath } from '../lib/paths'
import { reducedMotion } from '../lib/useInView'
import { useRsvp } from '../lib/useRsvp'
import { Countdown } from './Countdown'
import { FitPicture } from './FitPicture'
import { RevealWords } from './motion/RevealWords'
import { RsvpButton, RsvpForm } from './Rsvp'
import { SampleTag } from './SampleTag'
import lui from './landing.module.css'
import ui from './ui.module.css'
import styles from './EventLine.module.css'

/** Each size of night, by its glyph from the trail: small ○, medium >, big _. */
const HUE_GLYPH = { sky: '○', iris: '>', rose: '_' } as const

const LUMA_UPLOADS = 'https://images.lumacdn.com/uploads/'

/** Imported covers stay on Luma's servers; its CDN sends them at the size they're shown. */
function coverUrl(photo: string) {
  if (!photo.startsWith(LUMA_UPLOADS)) return photo
  return `https://images.lumacdn.com/cdn-cgi/image/format=auto,width=900,quality=80/uploads/${photo.slice(LUMA_UPLOADS.length)}`
}

const byDate = (a: ProtoEvent, b: ProtoEvent) => a.date.localeCompare(b.date) || a.id - b.id

/** How many of the nights coming up the line shows until the whole calendar is opened. */
const FIRST = 3
/** How far down the screen the page is read from: the line fills to here, and a night lights as it passes. */
const READ_AT = 0.62
/** The whole calendar's nights light one after another, this far apart (ms). */
const CASCADE_MS = 150

/** The glyphs words resolve through, the field's own, and how fast letters land (ms each). */
const GLYPHS = '○>_.:;~=+*xo%#@'
const LETTER_MS = 16
/** The sparks a glyph throws off as its night lights: their angles, and the glyphs they are. */
const SPARKS = [0, 45, 90, 135, 180, 225, 270, 315] as const
const SPARK_GLYPHS = ['·', '+', ':'] as const

/**
 * Writes `text` into `node` a letter at a time, left to right, a few of the field's glyphs running
 * ahead of the letters, after `delay`. Returns a stop, which leaves the words whole.
 */
function decode(node: HTMLElement, text: string, delay: number, letterMs: number, ahead: number): () => void {
  const start = performance.now() + delay
  const frame = { id: 0 }
  const tick = (now: number) => {
    const landed = Math.floor((now - start) / letterMs)
    if (landed >= text.length) {
      node.textContent = text
      return
    }
    let shown = ''
    for (let i = 0; i < text.length; i++) {
      const char = text[i]!
      if (char === ' ' || i < landed) shown += char
      else if (landed >= 0 && i < landed + ahead) shown += GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
      else shown += ' '
    }
    node.textContent = shown
    frame.id = requestAnimationFrame(tick)
  }
  frame.id = requestAnimationFrame(tick)
  return () => {
    cancelAnimationFrame(frame.id)
    node.textContent = text
  }
}

/**
 * Words that write themselves in when their night lights (see decode): a hidden twin holds the
 * finished shape so nothing moves while they do, and screen readers get the words as they are.
 */
function Built({ text, ahead = 5, slow = false }: { text: string; ahead?: number; slow?: boolean }) {
  return (
    <span className={styles.built}>
      <span className={styles.twin} aria-hidden="true">
        {text}
      </span>
      <span className={styles.live} data-decode={text} data-ahead={ahead} data-slow={slow || undefined} aria-hidden="true">
        {text}
      </span>
      <span className={ui.srOnly}>{text}</span>
    </span>
  )
}

/** A night's place on the line: its glyph, and the sparks it throws as it lights. */
function Node({ glyph }: { glyph: string }) {
  return (
    <span className={styles.node} data-node aria-hidden="true">
      <span className={styles.glyph}>{glyph}</span>
      {SPARKS.map((angle, index) => (
        <span key={angle} className={styles.spark} style={{ '--a': `${angle}deg`, '--k': index } as CSSProperties}>
          {SPARK_GLYPHS[index % SPARK_GLYPHS.length]}
        </span>
      ))}
    </span>
  )
}

/**
 * One night on the line: its glyph on the line, the date large, and beside it how soon, what it
 * is, when and where, and the RSVP. The next one is set larger, with its line about it, the
 * countdown, and its cover at the end if it has one. Past ones (in the whole calendar) are quieter.
 */
function Night({ night, next }: { night: ProtoEvent; next: boolean }) {
  const rsvp = useRsvp(night)
  const [broken, setBroken] = useState(false)
  const days = daysUntil(night.date)
  const hue = KIND_HUE[night.kind]
  const { day, monthLong, weekdayLong } = dateParts(night.date)
  const kicker = next ? EVENT_LINE.next : night.inviteOnly && days >= 0 ? EVENT_LINE.inviteOnly : EVENT_LINE.when(days)

  return (
    <li className={styles.row} data-hue={hue} data-next={next || undefined} data-past={days < 0 || undefined} data-light>
      <Node glyph={HUE_GLYPH[hue]} />
      {/* The light runs out of the line to the night, and on along the rule over it. */}
      <span className={styles.branch} aria-hidden="true" />
      <span className={styles.sweep} aria-hidden="true" />
      <p className={styles.date}>
        <span className={styles.day}>
          <Built text={String(day)} ahead={2} slow />
        </span>
        <span className={styles.dateRest}>
          {monthLong}
          <br />
          {weekdayLong}
        </span>
      </p>
      <div className={styles.words}>
        <p className={styles.kicker}>{kicker}</p>
        <h3 className={styles.title}>
          <Link to={eventPath(night)}>
            <Built text={night.title} />
          </Link>
          <SampleTag show={night.placeholder} />
        </h3>
        {/* Kind, time and place, set apart by space and tone rather than separators. */}
        <p className={styles.meta}>
          {kindAddsInfo(night.kind, night.title) && <span className={styles.kind}>{night.kind}</span>}
          <span>{night.time}</span>
          <span className={styles.place}>{night.place}</span>
        </p>
        {next && night.text && <p className={styles.text}>{night.text}</p>}
        {next && days >= 0 && <Countdown target={startsAt(night.date, night.time)} label={`${NEXT_EVENT.when(days)}, ${night.time}`} />}
        <div className={styles.actions}>
          {days >= 0 && <RsvpButton rsvp={rsvp} prominent={next} />}
          <Link className={ui.textLink} to={eventPath(night)}>
            {NEXT_EVENT.details}
            <span className={ui.srOnly}> about {night.title}</span>
          </Link>
        </div>
        <RsvpForm rsvp={rsvp} className={styles.rsvpForm} />
      </div>
      {next && night.photo && !broken && (
        <div className={styles.photo}>
          <FitPicture src={coverUrl(night.photo)} alt="" onError={() => setBroken(true)} />
        </div>
      )}
    </li>
  )
}

/**
 * Proto's nights on one line down the page. It shows the next three, from today on: each night a
 * glyph on the line in its colour, the date set large beside it, the next one largest. At its foot
 * a button opens the whole calendar in place, the nights already gone above today and the rest of
 * the semester below, lighting one after another as they come.
 *
 * It's read as the page scrolls, like the rest of the landing: the line fills down as far as the
 * page has come, and each night lights up as it gets there. Its glyph pops and throws sparks, a
 * light runs out of the line along the rule over it, and its date and name write themselves in
 * out of the field's glyphs as the rest rises into place. Nothing moves sideways.
 */
export function EventLine({ events, nextId }: { events: readonly ProtoEvent[]; nextId?: number }) {
  const listRef = useRef<HTMLOListElement>(null)
  const moreRef = useRef<HTMLLIElement>(null)
  const [whole, setWhole] = useState(false)
  // What the reader was looking at as the calendar opened or closed, and where it was, to keep it there.
  const anchor = useRef<{ node: Element; top: number } | null>(null)
  // Set as the whole calendar opens, so the nights it adds light one after another.
  const cascade = useRef(false)
  const nights = useMemo(() => [...events].sort(byDate), [events])
  const past = useMemo(() => nights.filter((night) => daysUntil(night.date) < 0), [nights])
  const coming = useMemo(() => nights.filter((night) => daysUntil(night.date) >= 0), [nights])
  const shownPast = whole ? past : []
  const shownComing = whole ? coming : coming.slice(0, FIRST)
  const hidden = nights.length - shownPast.length - shownComing.length
  const shownKey = [...shownPast, ...shownComing].map((night) => night.id).join(',')

  // Opening or closing keeps the reader where they were: opened, on the night above the button,
  // with the rest of the semester coming in under it (and what's gone, out of sight above); closed,
  // on the button.
  useLayoutEffect(() => {
    const held = anchor.current
    anchor.current = null
    if (!held?.node.isConnected) return
    const moved = held.node.getBoundingClientRect().top - held.top
    if (Math.abs(moved) > 0.5) window.scrollBy({ top: moved, behavior: 'instant' })
  }, [whole])

  // The line fills as the page comes down it, and each night (and today) lights as it's reached,
  // on screen, for good: scrolling back up leaves it lit, and a night scrolled past unseen lights as
  // it comes back into view.
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const rows = [...list.querySelectorAll<HTMLElement>('[data-light]')]
    const still = reducedMotion()
    const stops = new Set<() => void>()
    const timers: number[] = []
    const light = (row: HTMLElement) => {
      if (row.hasAttribute('data-lit')) return
      row.setAttribute('data-lit', '')
      if (still) return
      row.querySelectorAll<HTMLElement>('[data-decode]').forEach((node) => {
        const slow = node.hasAttribute('data-slow')
        stops.add(decode(node, node.dataset.decode ?? '', slow ? 120 : 260, slow ? 150 : LETTER_MS, Number(node.dataset.ahead) || 5))
      })
    }
    if (still) {
      list.style.setProperty('--through', '1')
      rows.forEach(light)
      return
    }
    // Just opened: the nights it added that are on screen light one after another, from the top.
    const queued = new Set<HTMLElement>()
    if (cascade.current) {
      cascade.current = false
      rows
        .filter((row) => {
          const box = row.getBoundingClientRect()
          return !row.hasAttribute('data-lit') && box.bottom > 0 && box.top < window.innerHeight
        })
        .forEach((row, index) => {
          queued.add(row)
          timers.push(window.setTimeout(() => light(row), 60 + index * CASCADE_MS))
        })
    }
    const read = () => {
      const line = window.innerHeight * READ_AT
      const box = list.getBoundingClientRect()
      list.style.setProperty('--through', Math.min(1, Math.max(0, (line - box.top) / box.height)).toFixed(4))
      rows.forEach((row) => {
        if (queued.has(row)) return
        const node = row.querySelector<HTMLElement>('[data-node]') ?? row
        const at = node.getBoundingClientRect()
        if (at.bottom > 0 && at.top + at.height / 2 < line) light(row)
      })
    }
    const frame = { id: 0 }
    const onScroll = () => {
      if (frame.id) return
      frame.id = requestAnimationFrame(() => {
        frame.id = 0
        read()
      })
    }
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame.id)
      timers.forEach((timer) => window.clearTimeout(timer))
      stops.forEach((stop) => stop())
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [shownKey])

  const toggle = () => {
    const more = moreRef.current
    const held = whole ? more : more?.previousElementSibling
    if (held) anchor.current = { node: held, top: held.getBoundingClientRect().top }
    cascade.current = !whole
    setWhole((open) => !open)
  }

  return (
    <section className={styles.section} aria-labelledby="events-line">
      <header className={`${styles.head} ${lui.sectionHead}`}>
        <h2 id="events-line" className={lui.sectionTitle} data-reveal="words">
          <RevealWords text={EVENT_LINE.title} />
        </h2>
        <div className={lui.sectionAside} data-reveal="rise">
          <p className={lui.sectionLede}>{EVENT_LINE.lede}</p>
          <Link className={ui.textLink} to="/events">
            {EVENT_LINE.allEvents}
          </Link>
        </div>
      </header>

      {nights.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>{EVENT_LINE.empty.title}</p>
          <p className={styles.text}>{EVENT_LINE.empty.text}</p>
          <Link className={ui.textLink} to={EVENT_LINE.empty.link.href}>
            {EVENT_LINE.empty.link.label}
          </Link>
        </div>
      ) : (
        <ol ref={listRef} id="events-calendar" className={styles.list} style={{ '--through': 0 } as CSSProperties}>
          {shownPast.map((night) => (
            <Night key={night.id} night={night} next={false} />
          ))}
          {/* Today, in white: where the line starts until the whole calendar's open. */}
          <li className={styles.today} data-light aria-hidden="true">
            <Node glyph="@" />
            <span className={styles.todayLabel}>{EVENT_LINE.today}</span>
          </li>
          {shownComing.map((night) => (
            <Night key={night.id} night={night} next={night.id === nextId} />
          ))}
          {coming.length === 0 && (
            <li className={styles.none}>
              <p className={styles.text}>{EVENT_LINE.empty.text}</p>
            </li>
          )}
          {(hidden > 0 || whole) && (
            // The line ends at the button that opens the whole calendar, or closes it again.
            <li ref={moreRef} className={styles.more}>
              <span className={styles.node} aria-hidden="true">
                {/* Keyed, so it pops again as it turns. */}
                <span key={whole ? 'open' : 'shut'} className={styles.glyph}>
                  {whole ? '-' : '+'}
                </span>
              </span>
              <button type="button" className={ui.secondary} aria-expanded={whole} aria-controls="events-calendar" onClick={toggle}>
                {whole ? EVENT_LINE.fewer : EVENT_LINE.whole}
                {!whole && <span className={styles.count}>{EVENT_LINE.more(hidden)}</span>}
              </button>
            </li>
          )}
        </ol>
      )}
    </section>
  )
}
