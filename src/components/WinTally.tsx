import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Win } from '../../shared/api'
import { WIN_TALLY } from '../content/wins'
import { reducedMotion } from '../lib/useInView'
import { createWinSky, type SkyWin } from '../lib/winSky'
import { isFirst, tallyWins } from '../lib/wins'
import { accoladeOf, hackathonName } from './accolade'
import { NumberTicker } from './motion/NumberTicker'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './WinTally.module.css'

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

/** The wins the tally counts, oldest first: the real ones, or the samples when there are none. */
function counted(wins: readonly Win[]) {
  const real = wins.filter((win) => !win.placeholder)
  const list = real.length ? real : [...wins]
  return [...list].sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : 0) || b.position - a.position)
}

/**
 * The record as a constellation under the sentence (lib/winSky): a star a win, its team going
 * round it, linked down to the hackathon it was won at. It lights star by star as the numbers
 * count up; a star under the pointer names its project.
 */
function Sky({ wins: all }: { wins: readonly Win[] }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [label, setLabel] = useState<{ index: number; x: number; y: number } | null>(null)
  const wins = useMemo(() => counted(all), [all])
  const sky = useMemo(
    () =>
      wins.map<SkyWin>((win) => ({
        event: hackathonName(win.event).toLowerCase(),
        team: Math.max(1, win.team.filter((person) => person.name.trim()).length),
        first: isFirst(win),
      })),
    [wins],
  )

  useEffect(() => {
    const box = boxRef.current
    const canvas = canvasRef.current
    if (!box || !canvas || sky.length === 0) return
    const still = reducedMotion()
    const engine = createWinSky(canvas, sky, {
      still,
      onHover: (index, x, y) => setLabel(index === null ? null : { index, x, y }),
    })
    if (!engine) return
    const loop = { id: 0, onScreen: false }
    const tick = (now: number) => {
      loop.id = requestAnimationFrame(tick)
      engine.frame(now)
    }
    const sync = () => {
      const run = !still && loop.onScreen && !document.hidden
      if (run && !loop.id) loop.id = requestAnimationFrame(tick)
      else if (!run && loop.id) {
        cancelAnimationFrame(loop.id)
        loop.id = 0
      }
    }
    const sizes = new ResizeObserver(() => engine.resize())
    sizes.observe(canvas)
    void document.fonts?.load(`16px ${getComputedStyle(canvas).fontFamily}`).then(
      () => engine.resize(),
      () => undefined,
    )
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      sync()
    })
    screen.observe(box)
    const arrival = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        engine.begin()
        arrival.disconnect()
      },
      { rootMargin: '0px 0px -20% 0px' },
    )
    arrival.observe(box)
    const move = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      engine.pointer(event.clientX - rect.left, event.clientY - rect.top)
    }
    const leave = () => engine.pointer(null)
    box.addEventListener('pointermove', move)
    box.addEventListener('pointerleave', leave)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(loop.id)
      sizes.disconnect()
      screen.disconnect()
      arrival.disconnect()
      box.removeEventListener('pointermove', move)
      box.removeEventListener('pointerleave', leave)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [sky])

  const win = label ? wins[label.index] : undefined
  return (
    <div ref={boxRef} className={styles.sky} aria-hidden="true">
      <canvas ref={canvasRef} className={styles.canvas} />
      {win && label && (
        <p className={styles.label} style={{ left: `${label.x}px`, top: `${label.y}px` }}>
          <span className={styles.labelName}>{win.project}</span>
          <span className={styles.labelPrize}>
            {accoladeOf(win).prize} · {hackathonName(win.event)}
          </span>
        </p>
      )}
    </div>
  )
}

/**
 * The running record, set as one sentence with the numbers large: "12 wins at 9 hackathons, by
 * 31 builders." Counts up the first time it's seen, with the constellation of the wins lighting
 * under it. Renders nothing until there's a win to count. Each count is in the colour of what it
 * counts: wins the peak's rose, hackathons the trips' iris, builders the everyday sky of build
 * night, and the constellation keeps to the same.
 */
export function WinTally({ wins, showLink = false, sky = true }: { wins: readonly Win[]; showLink?: boolean; sky?: boolean }) {
  const tally = tallyWins(wins)
  if (tally.wins === 0) return null

  return (
    <section className={styles.tally} aria-label={WIN_TALLY.label}>
      <p className={styles.line} data-fog-clear>
        <span className={styles.figure}>
          <b data-hue="rose">
            <NumberTicker value={tally.wins} />
          </b>{' '}
          {plural(tally.wins, 'win', 'wins')}
        </span>{' '}
        <span className={styles.figure}>
          at{' '}
          <b data-hue="iris">
            <NumberTicker value={tally.hackathons} />
          </b>{' '}
          {plural(tally.hackathons, 'hackathon', 'hackathons')},
        </span>{' '}
        <span className={styles.figure}>
          by{' '}
          <b data-hue="sky">
            <NumberTicker value={tally.builders} />
          </b>{' '}
          {plural(tally.builders, 'builder', 'builders')}.
        </span>
      </p>
      {sky && <Sky wins={wins} />}
      <p className={styles.note} data-fog-clear>
        {tally.firsts > 0 && `${tally.firsts} of them first place. `}
        {WIN_TALLY.note}
        <SampleTag show={tally.sample} />
        {showLink && (
          <>
            {' '}
            <Link className={ui.textLink} to="/wins">
              {WIN_TALLY.link}
            </Link>
          </>
        )}
      </p>
    </section>
  )
}
