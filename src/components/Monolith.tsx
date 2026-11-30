import { useEffect, useRef } from 'react'
import { reducedMotion, useInView } from '../lib/useInView'
import styles from './Monolith.module.css'

/*
 * The Founders Circle's picture: one dark slab standing on a floor of dots that runs to the
 * horizon, one edge lit in mint. The floor is everyone at Proto; the slab is the one part that
 * stands apart. Drawn in a 1200 × 600 box, cropped to fit, so the slab stays centered at any width.
 */

const WIDTH = 1200
const HEIGHT = 600
const HORIZON = 250
/** How strongly depth pulls the floor toward the horizon. */
const FOCAL = 260
/** Space between two dots on a row one unit deep. */
const STEP = 150
/** The nearest row sits just under the bottom edge; the farthest, almost on the horizon. */
const Z_NEAR = FOCAL / (HEIGHT - HORIZON + 8)
const Z_FAR = 14
const ROWS = 18
const DZ = (Z_FAR - Z_NEAR) / ROWS
/** Dots each side of the center line, on every row. */
const SPAN = 32
const DOT = 3.2
/** How long the floor takes to come one row closer. */
const ROW_MS = 5200

/** A row's depth when the floor has come `phase` (0 to 1) of a row closer. Rows that pass the
    bottom edge go back to the horizon. */
const depthOf = (index: number, phase: number) => Z_NEAR + ((((index + 1 - phase) % ROWS) + ROWS) % ROWS) * DZ

/** A row at depth z: where it sits and how big, as an SVG transform. */
const placeAt = (z: number) => `translate(${WIDTH / 2} ${(HORIZON + FOCAL / z).toFixed(2)}) scale(${(1 / z).toFixed(4)})`

/** Fainter the further back, and fading out just before it reaches the horizon. */
const opacityAt = (z: number) => Math.min(1, 0.9 / Math.sqrt(z)) * Math.max(0, Math.min(1, (Z_FAR - z) / (2 * DZ)))

const DOTS = Array.from({ length: 2 * SPAN + 1 }, (_, i) => <circle key={i} cx={(i - SPAN) * STEP} cy={0} r={DOT} />)

/**
 * The page's big picture, flat (MonolithScene draws it in 3D where it can). The first time it comes into view the floor fades in, the slab rises
 * out of the ground and its lit edge draws up. Then the floor drifts slowly toward the viewer,
 * only while it's on screen, and not at all for anyone who asked for less motion.
 */
export function Monolith({ label }: { label?: string }) {
  const [ref, shown] = useInView<HTMLDivElement>('0px 0px -15% 0px')
  const rows = useRef<(SVGGElement | null)[]>([])

  useEffect(() => {
    const node = ref.current
    if (!node || reducedMotion() || typeof IntersectionObserver === 'undefined') return
    const loop = { frame: 0, start: performance.now() }
    const tick = (now: number) => {
      const phase = ((now - loop.start) / ROW_MS) % 1
      rows.current.forEach((row, index) => {
        if (!row) return
        const z = depthOf(index, phase)
        row.setAttribute('transform', placeAt(z))
        row.style.opacity = opacityAt(z).toFixed(3)
      })
      loop.frame = requestAnimationFrame(tick)
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(loop.frame)
      if (entry?.isIntersecting) loop.frame = requestAnimationFrame(tick)
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(loop.frame)
    }
  }, [ref])

  return (
    <div
      ref={ref}
      className={styles.monolith}
      data-shown={shown || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg className={styles.art} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <line className={styles.horizon} x1={0} y1={HORIZON} x2={WIDTH} y2={HORIZON} />
        <g className={styles.floor}>
          {Array.from({ length: ROWS }, (_, index) => {
            const z = depthOf(index, 0)
            return (
              <g
                key={index}
                ref={(row) => {
                  rows.current[index] = row
                }}
                transform={placeAt(z)}
                style={{ opacity: opacityAt(z) }}
              >
                {DOTS}
              </g>
            )
          })}
        </g>
        <polygon className={styles.shadow} points="568,350 646,344 514,296 476,298" />
        <g className={styles.slab}>
          <polygon className={styles.side} points="632,80 646,86 646,344 632,350" />
          <rect className={styles.face} x={568} y={80} width={64} height={270} />
          <line className={styles.top} x1={568} y1={80} x2={632} y2={80} />
        </g>
        <line className={styles.edge} x1={568} y1={350} x2={568} y2={80} />
      </svg>
    </div>
  )
}

/** The small, still monolith: a few rows of floor and the slab, for the home page's row. */
const MARK_DOTS = [0.7, 1.1, 1.7, 2.6, 4].flatMap((z, row) =>
  Array.from({ length: 9 }, (_, i) => {
    const x = 60 + ((i - 4) * 16) / z
    return x < 2 || x > 118 ? null : <circle key={`${row}-${i}`} cx={x.toFixed(1)} cy={(64 + 30 / z).toFixed(1)} r={(1.6 / Math.sqrt(z)).toFixed(2)} />
  }),
)

export function MonolithMark({ className }: { className?: string }) {
  return (
    <svg className={`${styles.mark}${className ? ` ${className}` : ''}`} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <g className={styles.markFloor}>{MARK_DOTS}</g>
      <polygon className={styles.side} points="66,22 70,24 70,84 66,86" />
      <rect className={styles.face} x={52} y={22} width={14} height={64} />
      <line className={styles.edge} x1={52} y1={86} x2={52} y2={22} />
    </svg>
  )
}
