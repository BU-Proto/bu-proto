import { useState } from 'react'
import { Link } from 'react-router'
import type { Hackathon } from '../../shared/api'
import { CARD } from '../content/hackathons'
import { HOME_LINES } from '../content/home'
import { formatDay, formatRange } from '../lib/dates'
import { countdownOf, nextHackathons } from '../lib/nextHackathons'
import styles from './NextHackathons.module.css'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'

/** How many are shown; the rest are a link away. */
const SHOWN = 3

/**
 * A hackathon's own picture in a square. Listings come from MLH, which renames its pictures, so one
 * can be gone: then its logo stands there, and with neither, its name on a flat ground.
 */
function Picture({ hackathon }: { hackathon: Hackathon }) {
  const sources = [hackathon.photo, hackathon.logo].filter((src): src is string => Boolean(src))
  const [tried, setTried] = useState(0)
  // A square picture fills the square; a wider one is lettering cut close, and is shown whole.
  const [wide, setWide] = useState(false)
  const src = sources[tried]
  return (
    <div className={styles.picture} data-whole={wide || (src && src !== hackathon.photo) ? '' : undefined} aria-hidden="true">
      {src ? (
        <img
          key={src}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={({ currentTarget }) => setWide(currentTarget.naturalWidth > currentTarget.naturalHeight * 1.1)}
          onError={() => setTried((now) => now + 1)}
        />
      ) : (
        <span>{hackathon.name}</span>
      )}
    </div>
  )
}

/** One hackathon in the list: its name large, when and where, and the days to go. All of it opens its own site. */
function Words({ hackathon }: { hackathon: Hackathon }) {
  const copy = HOME_LINES.wins.hackathons
  const { to, days } = countdownOf(hackathon)
  return (
    <>
      <h3 className={styles.name}>
        {hackathon.href ? (
          <a className={styles.stretch} href={hackathon.href} target="_blank" rel="noopener noreferrer">
            {hackathon.name}
            <span className={ui.srOnly}> {CARD.newTab}</span>
          </a>
        ) : (
          <Link className={styles.stretch} to="/compete/hackathons">
            {hackathon.name}
          </Link>
        )}
        <SampleTag show={hackathon.placeholder} />
      </h3>
      <p className={styles.facts}>
        {formatRange(hackathon.starts, hackathon.ends)} · {hackathon.location}
      </p>
      <p className={styles.days}>{to === 'deadline' ? copy.deadline(formatDay(hackathon.applyBy), days) : copy.starts(days)}</p>
    </>
  )
}

/**
 * The next hackathons to go to, after the wins' wall of pictures: the three soonest by name, and one
 * picture beside them, the soonest's until another is pointed at or focused.
 */
export function NextHackathons({ hackathons }: { hackathons: readonly Hackathon[] }) {
  const shown = nextHackathons(hackathons, SHOWN)
  const [on, setOn] = useState(0)
  const copy = HOME_LINES.wins.hackathons
  if (shown.length === 0) return null
  return (
    <section className={styles.section} aria-labelledby="next-hackathons">
      <div className={styles.show} data-reveal="rise">
        {shown.map((hackathon, index) => (
          <div key={hackathon.id} data-on={index === on || undefined}>
            <Picture hackathon={hackathon} />
          </div>
        ))}
      </div>
      <div className={styles.side}>
        <header className={styles.head} data-reveal="rise">
          <h2 id="next-hackathons" className={styles.title}>
            {copy.title}
          </h2>
          <Link className={ui.textLink} to="/compete/hackathons">
            {copy.all}
          </Link>
        </header>
        <ol className={styles.list} role="list" data-reveal="rise">
          {shown.map((hackathon, index) => (
            <li key={hackathon.id} className={styles.one} data-on={index === on || undefined} onPointerEnter={() => setOn(index)} onFocus={() => setOn(index)}>
              <Words hackathon={hackathon} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
