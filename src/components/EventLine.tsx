import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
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
/**
 * The nights' colours, down the line: the field's three in turn, as the three ways over it and the
 * journey's steps under it take them. A night's size still shows in its glyph.
 */
const LINE_HUES = ['sky', 'iris', 'rose'] as const

const LUMA_UPLOADS = 'https://images.lumacdn.com/uploads/'

/** Imported covers stay on Luma's servers; its CDN sends them at the size they're shown. */
function coverUrl(photo: string) {
  if (!photo.startsWith(LUMA_UPLOADS)) return photo
  return `https://images.lumacdn.com/cdn-cgi/image/format=auto,width=900,quality=80/uploads/${photo.slice(LUMA_UPLOADS.length)}`
}

const byDate = (a: ProtoEvent, b: ProtoEvent) => a.date.localeCompare(b.date) || a.id - b.id

/** How many of the nights coming up the line shows; the rest are on the events page. */
const FIRST = 3
/** How far down the screen the page is read from: the line fills to here, and a night lights as it passes. */
const READ_AT = 0.62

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

/**
 * A night's place on the line: its glyph, and the sparks it throws as it lights. `low` is for the
 * bar, which is drawn at the foot of its cell and gets raised to lie across the line.
 */
function Node({ glyph, low = false }: { glyph: string; low?: boolean }) {
  return (
    <span className={styles.node} data-node aria-hidden="true">
      <span className={styles.glyph} data-low={low || undefined}>
        {glyph}
      </span>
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
 * countdown, and its cover at the end if it has one.
 */
function Night({ night, next, place }: { night: ProtoEvent; next: boolean; place: number }) {
  const rsvp = useRsvp(night)
  const [broken, setBroken] = useState(false)
  const days = daysUntil(night.date)
  const hue = LINE_HUES[place % LINE_HUES.length]!
  const size = KIND_HUE[night.kind]
  const { day, monthLong, weekdayLong } = dateParts(night.date)
  const kicker = next ? EVENT_LINE.next : night.inviteOnly ? EVENT_LINE.inviteOnly : EVENT_LINE.when(days)

  return (
    <li className={styles.row} data-hue={hue} data-next={next || undefined} data-light>
      <Node glyph={HUE_GLYPH[size]} low={size === 'rose'} />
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
        {next && <Countdown target={startsAt(night.date, night.time)} label={`${NEXT_EVENT.when(days)}, ${night.time}`} />}
        <div className={styles.actions}>
          <RsvpButton rsvp={rsvp} prominent={next} />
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
 * glyph on the line, the date set large beside it, the next one largest, and each in its own
 * colour, the field's three in turn down the line. The line ends at the way to all of them, on the
 * events page.
 *
 * It's read as the page scrolls, like the rest of the landing: the line fills down as far as the
 * page has come, and each night lights up as it gets there. Its glyph pops and throws sparks, a
 * light runs out of the line along the rule over it, and its date and name write themselves in
 * out of the field's glyphs as the rest rises into place. Nothing moves sideways.
 */
export function EventLine({ events, nextId }: { events: readonly ProtoEvent[]; nextId?: number }) {
  const listRef = useRef<HTMLOListElement>(null)
  const coming = useMemo(() => [...events].filter((night) => daysUntil(night.date) >= 0).sort(byDate), [events])
  const shown = coming.slice(0, FIRST)
  const more = coming.length - shown.length
  const shownKey = shown.map((night) => night.id).join(',')

  // The line fills as the page comes down it, and each night (today, and the way to the rest) lights
  // as it's reached, on screen, for good: scrolling back up leaves it lit, and one scrolled past
  // unseen lights as it comes back into view.
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const rows = [...list.querySelectorAll<HTMLElement>('[data-light]')]
    const still = reducedMotion()
    const stops = new Set<() => void>()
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
    // Read only while the line is within half a screen of being seen: elsewhere a scroll changes
    // nothing on it, and reading where it is would make the page lay itself out mid-frame.
    const near = { on: false, through: '' }
    const read = () => {
      const line = window.innerHeight * READ_AT
      const box = list.getBoundingClientRect()
      const through = Math.min(1, Math.max(0, (line - box.top) / box.height)).toFixed(4)
      if (through !== near.through) {
        near.through = through
        list.style.setProperty('--through', through)
      }
      rows.forEach((row) => {
        if (row.hasAttribute('data-lit')) return
        const node = row.querySelector<HTMLElement>('[data-node]') ?? row
        const at = node.getBoundingClientRect()
        if (at.bottom > 0 && at.top + at.height / 2 < line) light(row)
      })
    }
    const watch = new IntersectionObserver(
      ([entry]) => {
        near.on = entry?.isIntersecting ?? false
        if (near.on) read()
      },
      { rootMargin: '50% 0px' },
    )
    watch.observe(list)
    const frame = { id: 0 }
    const onScroll = () => {
      if (frame.id || !near.on) return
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
      watch.disconnect()
      stops.forEach((stop) => stop())
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [shownKey])

  return (
    <section className={styles.section} aria-labelledby="events-line">
      <header className={`${styles.head} ${lui.sectionHead}`}>
        <h2 id="events-line" className={lui.sectionTitle} data-reveal="words">
          <RevealWords text={EVENT_LINE.title} />
        </h2>
      </header>

      {shown.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>{EVENT_LINE.empty.title}</p>
          <p className={styles.text}>{EVENT_LINE.empty.text}</p>
          <Link className={ui.textLink} to={EVENT_LINE.empty.link.href}>
            {EVENT_LINE.empty.link.label}
          </Link>
        </div>
      ) : (
        <ol ref={listRef} className={styles.list} style={{ '--through': 0 } as CSSProperties}>
          {/* Today, in white: where the line starts. */}
          <li className={styles.today} data-light aria-hidden="true">
            <Node glyph="@" />
            <span className={styles.todayLabel}>{EVENT_LINE.today}</span>
          </li>
          {shown.map((night, place) => (
            <Night key={night.id} night={night} next={night.id === nextId} place={place} />
          ))}
          {/* The line ends at the way to all of them, on the events page: words, not a button,
              with how many more are coming. */}
          <li className={styles.more} data-light>
            <Node glyph="+" />
            <Link className={styles.all} to="/events">
              <span className={styles.allLabel}>{EVENT_LINE.allEvents}</span>
              <span className={styles.arrow} aria-hidden="true">
                →
              </span>
              {more > 0 && <span className={styles.count}>{EVENT_LINE.more(more)}</span>}
            </Link>
          </li>
        </ol>
      )}
    </section>
  )
}
