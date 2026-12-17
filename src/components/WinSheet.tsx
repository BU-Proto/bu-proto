import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router'
import type { Win } from '../../shared/api'
import { WIN_SHEET, WINS_EMPTY } from '../content/wins'
import { reducedMotion } from '../lib/useInView'
import { RevealWords } from './motion/RevealWords'
import ui from './ui.module.css'
import { WinTile } from './WinTile'
import { mountWinStage } from './winStage'
import styles from './WinSheet.module.css'

/** Staggers the parts of a block as it settles in (see motion/useReveal). */
const after = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/**
 * The heading, its words rising into place. On the landing the way to every win sits across from
 * it, top right, as "All events" sits by Next up.
 */
function Head({ id, allWins = false }: { id: string; allWins?: boolean }) {
  return (
    <header className={styles.head}>
      <h2 id={id} className={styles.title} data-reveal="words">
        <RevealWords text={WIN_SHEET.title} />
      </h2>
      {allWins && (
        <div className={styles.all} data-reveal="rise" style={after(220)}>
          <Link className={ui.textLink} to="/compete#wins">
            {WIN_SHEET.allWins}
          </Link>
        </div>
      )}
    </header>
  )
}

/** How many columns the grid is drawing now: three on the landing, two on /wins, one on phones. */
function useColumns(grid: RefObject<HTMLElement | null>) {
  const [columns, setColumns] = useState(2)
  useLayoutEffect(() => {
    const node = grid.current
    if (!node) return
    const count = () => setColumns(Math.max(1, getComputedStyle(node).gridTemplateColumns.split(' ').length))
    count()
    const sizes = new ResizeObserver(count)
    sizes.observe(node)
    return () => sizes.disconnect()
  }, [grid])
  return columns
}

/**
 * The side a tile's media comes in from, by the column it really sits in: the first column from
 * the left, the others from the right, so every row moves the same way. In one column they take
 * turns. (By its place in the list alone, a three-column row's first tile could swing the other
 * way from the tile above it.)
 */
const sideOf = (index: number, columns: number) =>
  columns === 1 ? (index % 2 ? 'right' : 'left') : index % columns === 0 ? 'left' : 'right'

/** The tiles, in as many columns as the sheet sets: three on the landing, two on /wins, one on phones. */
export function WinGrid({ wins, details = false }: { wins: readonly Win[]; details?: boolean }) {
  const grid = useRef<HTMLOListElement>(null)
  const columns = useColumns(grid)
  return (
    <ol ref={grid} className={styles.grid}>
      {wins.map((win, index) => (
        <WinTile
          key={win.id}
          win={win}
          side={sideOf(index, columns)}
          details={details}
          eager={details && index < 2}
          order={index % 3}
        />
      ))}
    </ol>
  )
}

/**
 * The sheet, its covers drawn in WebGL behind the words. Only for a mouse: a touch scroll runs
 * ahead of the page's frames, so a drawn cover would trail its own words. It has no fill of its
 * own: it's the landing's harbor, the navy covers standing on it.
 */
function Sheet({ wins, className, children }: { wins: readonly Win[]; className?: string; children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLCanvasElement>(null)
  const tiles = wins.map((win) => win.id).join()

  useEffect(() => {
    if (!sheet.current || !stage.current || reducedMotion()) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    return mountWinStage(sheet.current, stage.current)
  }, [tiles])

  return (
    <div ref={sheet} className={className ? `${styles.sheet} ${className}` : styles.sheet} data-hue="rose">
      {wins.length > 0 && <canvas key={tiles} ref={stage} className={styles.stage} aria-hidden="true" />}
      {children}
    </div>
  )
}

/** The landing's latest wins: a short row of the newest, in the page column, and the way to the rest. */
export function LatestWins({ wins, id }: { wins: readonly Win[]; id: string }) {
  return (
    <Sheet wins={wins} className={styles.latest}>
      <Head id={id} allWins={wins.length > 0} />
      {wins.length === 0 ? <p className={styles.empty}>{WINS_EMPTY}</p> : <WinGrid wins={wins} />}
    </Sheet>
  )
}

/** Every win on the same sheet, for /wins, where the page's own intro does the heading's job. */
export function WinSheet({ wins }: { wins: readonly Win[] }) {
  return (
    <Sheet wins={wins}>
      <WinGrid wins={wins} details />
    </Sheet>
  )
}
