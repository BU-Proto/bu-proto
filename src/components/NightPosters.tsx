import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { ProtoEvent } from '../../shared/api'
import { EVENT_DETAIL, EVENT_LINE, EVENTS_EMPTY, KIND_HUE } from '../content/events'
import { HOME_LINES } from '../content/home'
import { dateParts, daysUntil, formatDay, isoToday } from '../lib/dates'
import { coverUrl, kindAddsInfo } from '../lib/events'
import { nightPhotos, type NightPhoto } from '../lib/nightCovers'
import type { PosterHue } from '../lib/nightPoster'
import { runPosterWall } from '../lib/nightPosterWall'
import { eventPath } from '../lib/paths'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './NightPosters.module.css'

/** How many nights have a poster; the rest are a link away. */
const SHOWN = 3
/** How many times a folded poster's width the open one takes: less with only two, so the folded one isn't a sliver beside it. */
const SHARE = { few: 2.8, many: 4.1 } as const
/** How wide a night's own picture is fetched. */
const OWN_PHOTO_WIDTH = 1600

/** What a poster is printed from: its ink, and its photograph. */
interface Art {
  hue: PosterHue
  photo: NightPhoto | null
}

const EMPTY_ART: readonly Art[] = [{ hue: 'sky', photo: null }]

const STILL = '(prefers-reduced-motion: reduce)'
/** Where the posters stand one under another, as the stylesheet has it. */
const STACKED = '(max-width: 760px)'

/**
 * The wall the posters hang on: one canvas over all their photographs, printed by lib/nightPosterWall,
 * which reads where each poster stands off the page. `children` are the posters, one [data-poster]
 * for each of `art`, in order.
 */
function Wall({ art, share, children }: { art: readonly Art[]; share: number; children: ReactNode }) {
  const wallRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const wall = wallRef.current
    const canvas = canvasRef.current
    if (!wall || !canvas) return
    const query = window.matchMedia(STILL)
    const run = { stop: () => undefined as void }
    const start = () => {
      run.stop()
      const nodes = [...wall.querySelectorAll<HTMLElement>('[data-poster]')]
      const specs = art.flatMap((each, index) => (nodes[index] ? [{ ...each, node: nodes[index] }] : []))
      run.stop = runPosterWall(canvas, specs, { share, still: query.matches })
    }
    start()
    query.addEventListener('change', start)
    return () => {
      query.removeEventListener('change', start)
      run.stop()
    }
  }, [art, share])

  return (
    <div ref={wallRef} className={styles.wall} style={{ '--share': share, '--folded': art.length - 1 } as CSSProperties}>
      {children}
      <canvas ref={canvasRef} className={styles.print} aria-hidden="true" />
    </div>
  )
}

/**
 * What's on: the next few nights as a wall of posters, each a photograph with its date, name and
 * hours along the foot. A folded poster's photograph is printed in its kind's ink, and comes clear
 * as the poster opens (lib/nightPosterWall). The soonest stands open; reaching for another, with
 * the pointer, a finger or the keyboard, opens it and folds the rest. A poster is one link to the
 * night's own page, with its photo's credit beside it. On a phone they stand one under another, all
 * open. A photograph that can't be had leaves its poster a quiet bank of the ink.
 */
export function NightPosters({ events }: { events: readonly ProtoEvent[] }) {
  const { shown, total } = useMemo(() => {
    const today = isoToday()
    const coming = events.filter((event) => event.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    return { shown: coming.slice(0, SHOWN), total: coming.length }
  }, [events])
  const art = useMemo(() => {
    if (shown.length === 0) return EMPTY_ART
    const photos = nightPhotos(shown)
    return shown.map((event, index): Art => ({ hue: KIND_HUE[event.kind], photo: photos[index]! }))
  }, [shown])
  const [reached, setOpen] = useState(0)
  const open = reached < shown.length ? reached : 0
  /** Whether the press under way landed on a poster that was still folded: a finger's first tap only opens it. */
  const openedByPress = useRef(false)
  const credited = art.some(({ photo }) => photo?.credit)
  const copy = HOME_LINES.nights

  return (
    <section className={styles.section} aria-labelledby="whats-on">
      <header className={styles.head} data-reveal="rise">
        <h2 id="whats-on" className={styles.title}>
          {copy.title}
        </h2>
        {total > shown.length && <p className={styles.count}>{copy.count(shown.length, total)}</p>}
        {shown.length > 0 && (
          <Link className={`${ui.textLink} ${styles.all}`} to="/events">
            {copy.all}
          </Link>
        )}
      </header>

      {shown.length === 0 ? (
        <Wall art={art} share={1}>
          <div className={styles.posters}>
            <div className={styles.poster} data-poster="" data-hue="sky" data-open="">
              <div className={styles.words}>
                <p className={styles.name}>{EVENTS_EMPTY.title}</p>
                <p className={styles.text}>{EVENTS_EMPTY.text}</p>
                <Link className={`${ui.primary} ${styles.join}`} to={EVENTS_EMPTY.join.href}>
                  {EVENTS_EMPTY.join.label}
                </Link>
              </div>
            </div>
          </div>
        </Wall>
      ) : (
        <Wall art={art} share={shown.length > 2 ? SHARE.many : SHARE.few}>
          <ol className={styles.posters}>
            {shown.map((event, index) => {
              const photo = art[index]?.photo
              return (
                <li
                  key={event.id}
                  className={styles.poster}
                  data-poster=""
                  data-hue={KIND_HUE[event.kind]}
                  data-open={index === open ? '' : undefined}
                  onPointerEnter={(reach) => reach.pointerType === 'mouse' && setOpen(index)}
                  onPointerDown={(press) => {
                    openedByPress.current = press.pointerType !== 'mouse' && press.currentTarget.dataset.open === undefined
                  }}
                  onFocus={() => setOpen(index)}
                >
                  {photo && (
                    <img
                      className={styles.photo}
                      data-photo=""
                      src={coverUrl(photo.src, OWN_PHOTO_WIDTH)}
                      srcSet={photo.srcSet}
                      sizes="(max-width: 760px) 100vw, 67vw"
                      alt={photo.alt}
                      loading="lazy"
                      decoding="async"
                      style={{ '--fx': photo.focus[0], '--fy': photo.focus[1] } as CSSProperties}
                    />
                  )}
                  <div className={styles.words}>
                    <p className={styles.date}>
                      <time dateTime={event.date}>{formatDay(event.date)}</time>
                      <span className={`${styles.soon} ${styles.more}`}>{EVENT_LINE.when(daysUntil(event.date))}</span>
                    </p>
                    <h3 className={styles.name} style={{ '--letters': event.title.length } as CSSProperties}>
                      <Link
                        className={styles.stretch}
                        to={eventPath(event)}
                        onClick={(click) => {
                          // Stacked, every poster is open already, and the first tap follows it.
                          if (openedByPress.current && !window.matchMedia(STACKED).matches) click.preventDefault()
                          openedByPress.current = false
                        }}
                      >
                        <span className={styles.line}>
                          <span className={styles.fit}>{event.title}</span>
                        </span>
                      </Link>
                      <SampleTag show={event.placeholder} />
                    </h3>
                    <p className={styles.meta}>
                      <span className={styles.hours}>
                        {dateParts(event.date).weekdayLong}
                        <span className={styles.more}>, {event.time}</span>
                      </span>
                      {kindAddsInfo(event.kind, event.title) && <span className={`${styles.kind} ${styles.more}`}>{event.kind}</span>}
                      {event.place && <span className={styles.more}>{event.place}</span>}
                      <span className={`${styles.go} ${styles.more}`} aria-hidden="true">
                        {copy.go} <span className={styles.arrow}>→</span>
                      </span>
                    </p>
                    {/* Its line is kept when there's none to give, so the dates stand level along the wall. */}
                    {!photo?.credit && credited && <p className={styles.credit} aria-hidden="true" />}
                    {photo?.credit && (
                      <p className={`${styles.credit} ${styles.more}`}>
                        {EVENT_DETAIL.photoBy} {photo.credit.author},{' '}
                        <a href={photo.credit.source} target="_blank" rel="noopener noreferrer">
                          {photo.credit.license} {EVENT_DETAIL.viaCommons}
                        </a>
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </Wall>
      )}
    </section>
  )
}
