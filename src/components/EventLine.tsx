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
import { Decrypt } from './motion/Decrypt'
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

/** How many of the nights coming up the line shows; the rest are on /events. */
const MOST = 5
/** How far down the screen the page is read from: the line fills to here, and a night lights as it passes. */
const READ_AT = 0.62

/**
 * One night on the line: its glyph on the line, the date large, and beside it how soon, what it
 * is, when and where, and the RSVP. The next one is set larger, with its line about it, the
 * countdown, and its cover at the end if it has one.
 */
function Night({ night, next }: { night: ProtoEvent; next: boolean }) {
  const rsvp = useRsvp(night)
  const [broken, setBroken] = useState(false)
  const days = daysUntil(night.date)
  const hue = KIND_HUE[night.kind]
  const { day, monthLong, weekdayLong } = dateParts(night.date)
  const kicker = next ? EVENT_LINE.next : night.inviteOnly ? EVENT_LINE.inviteOnly : EVENT_LINE.when(days)

  return (
    <li className={styles.row} data-hue={hue} data-next={next || undefined} data-light>
      <span className={styles.node} data-node aria-hidden="true">
        {HUE_GLYPH[hue]}
      </span>
      <p className={styles.date}>
        <span className={styles.day}>
          <Decrypt text={String(day)} duration={900} />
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
          <Link to={eventPath(night)}>{night.title}</Link>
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
 * Proto's nights coming up, on one line down the page: it starts at today and runs on into the
 * semester, each night a glyph on it in its colour, the date set large beside it, the next one
 * largest. It's read as the page scrolls, like the rest of the landing: the line fills down as far
 * as the page has come, and each night lights up off it as it gets there, its glyph popping and
 * its date resolving out of the field's glyphs. Nothing moves sideways.
 */
export function EventLine({ events, nextId }: { events: readonly ProtoEvent[]; nextId?: number }) {
  const listRef = useRef<HTMLOListElement>(null)
  const coming = useMemo(
    () => events.filter((event) => daysUntil(event.date) >= 0).sort(byDate).slice(0, MOST),
    [events],
  )

  // The line fills as the page comes down it, and each night (and today) lights as it's reached.
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const rows = [...list.querySelectorAll<HTMLElement>('[data-light]')]
    if (reducedMotion()) {
      list.style.setProperty('--through', '1')
      rows.forEach((row) => row.setAttribute('data-lit', ''))
      return
    }
    const read = () => {
      const line = window.innerHeight * READ_AT
      const box = list.getBoundingClientRect()
      list.style.setProperty('--through', Math.min(1, Math.max(0, (line - box.top) / box.height)).toFixed(4))
      rows.forEach((row) => {
        const node = row.querySelector<HTMLElement>('[data-node]') ?? row
        const at = node.getBoundingClientRect()
        row.toggleAttribute('data-lit', at.top + at.height / 2 < line)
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
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [coming])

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

      {coming.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>{EVENT_LINE.empty.title}</p>
          <p className={styles.text}>{EVENT_LINE.empty.text}</p>
          <Link className={ui.textLink} to={EVENT_LINE.empty.link.href}>
            {EVENT_LINE.empty.link.label}
          </Link>
        </div>
      ) : (
        <ol ref={listRef} className={styles.list} style={{ '--through': 0 } as CSSProperties}>
          {/* Where the line starts: today, in white. */}
          <li className={styles.today} data-light aria-hidden="true">
            <span className={styles.node} data-node>
              @
            </span>
            <span className={styles.todayLabel}>{EVENT_LINE.today}</span>
          </li>
          {coming.map((night) => (
            <Night key={night.id} night={night} next={night.id === nextId} />
          ))}
        </ol>
      )}
    </section>
  )
}
