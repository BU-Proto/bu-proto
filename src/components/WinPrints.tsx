import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { Hackathon, Win } from '../../shared/api'
import { HOME_LINES } from '../content/home'
import { WINS_EMPTY } from '../content/wins'
import { nameLines } from '../lib/namePlate'
import { winPath } from '../lib/paths'
import { accoladeOf, newestWins, prizeOf, teamParts } from './accolade'
import { NextHackathons } from './NextHackathons'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './WinPrints.module.css'

/** How many wins stand in the first row and in the one under it; the rest are a link away. */
const LARGE = 2
const SMALL = 4

/** The shape a picture is shown at: its own, unless it's very long or very tall. */
const shown = (shape: number) => Math.min(2.1, Math.max(0.75, shape))

/** A win's picture, whole, in a frame of its own shape; with none, its name on a flat plate. */
function Plate({ win, onShape }: { win: Win; onShape?: (shape: number) => void }) {
  const [gone, setGone] = useState(false)
  const [shape, setShape] = useState(1.5)
  const style = { '--shape': shown(shape) } as CSSProperties
  if (!win.photo || gone) {
    const lines = nameLines(win.project, win.project.length <= 8 ? 1 : 2)
    return (
      <div className={styles.plate} data-named="" style={{ ...style, '--letters': Math.max(4, ...lines.map((line) => line.length)) } as CSSProperties} aria-hidden="true">
        <p className={styles.named}>
          {lines.map((line, index) => (
            <span key={index}>{line}</span>
          ))}
        </p>
      </div>
    )
  }
  return (
    <div className={styles.plate} style={style}>
      <img
        className={styles.picture}
        src={win.photo}
        alt={`${win.project} at ${accoladeOf(win).hackathon}`}
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={({ currentTarget }) => {
          const made = currentTarget.naturalWidth / currentTarget.naturalHeight
          setShape(made)
          onShape?.(shown(made))
        }}
        onError={() => setGone(true)}
      />
    </div>
  )
}

/** A win's words. On the wins' own page it also says who built it (`team`), and stands a heading higher. */
function Words({ win, team }: { win: Win; team: boolean }) {
  const Name = team ? 'h2' : 'h3'
  return (
    <div className={styles.words}>
      <Name className={styles.name}>
        <Link className={styles.stretch} to={winPath(win)}>
          {win.project}
        </Link>
        <SampleTag show={win.placeholder} />
      </Name>
      <p className={styles.prize}>{prizeOf(win)}</p>
      <p className={styles.where}>{accoladeOf(win).hackathon}</p>
      {team && win.team.length > 0 && (
        <p className={`${ui.small} ${styles.team}`}>
          {teamParts(win.team, 6)
            .map(({ text }) => text)
            .join('')}
        </p>
      )}
    </div>
  )
}

/** One win on the wall, as wide in its row as its picture's shape asks. */
function Brick({ win, team }: { win: Win; team: boolean }) {
  const [grow, setGrow] = useState(1.5)
  return (
    <li className={styles.item} style={{ '--grow': grow } as CSSProperties}>
      <Plate win={win} onShape={setGrow} />
      <Words win={win} team={team} />
    </li>
  )
}

/** One row of the wall: every picture the same height. */
export function WinRow({ wins, team = false }: { wins: readonly Win[]; team?: boolean }) {
  return (
    <ol className={styles.row} role="list" data-reveal="rise">
      {wins.map((win) => (
        <Brick key={win.id} win={win} team={team} />
      ))}
    </ol>
  )
}

/**
 * Wins, newest first: two full rows, the newest two large and four smaller under them, every picture
 * in a row the same height and each as wide as its own shape. After them come the next hackathons
 * to go to (NextHackathons).
 */
export function WinPrints({ wins, hackathons }: { wins: readonly Win[]; hackathons: readonly Hackathon[] }) {
  const latest = newestWins(wins, LARGE + SMALL)
  const rows = [latest.slice(0, LARGE), latest.slice(LARGE)].filter((row) => row.length > 0)
  const copy = HOME_LINES.wins
  return (
    <>
      <section className={styles.section} aria-labelledby="latest-wins" data-hue="rose">
        <header className={styles.head} data-reveal="rise">
          <h2 id="latest-wins" className={styles.heading}>
            {copy.title}
          </h2>
          {latest.length > 0 && (
            <Link className={`${ui.textLink} ${styles.all}`} to="/compete/wins">
              {copy.all}
            </Link>
          )}
        </header>
        {rows.length === 0 ? (
          <p className={styles.empty}>{WINS_EMPTY}</p>
        ) : (
          <div className={styles.wall}>
            {rows.map((row, index) => (
              <WinRow key={index} wins={row} />
            ))}
          </div>
        )}
      </section>
      <NextHackathons hackathons={hackathons} />
    </>
  )
}
