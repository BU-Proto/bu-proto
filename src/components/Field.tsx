import { useEffect, useRef } from 'react'
import { reducedMotion, useInView } from '../lib/useInView'
import styles from './Field.module.css'

/*
 * The Founders Circle's picture, flat: a floor of dots running to the horizon, everyone at Proto,
 * and a ring of mint dots lifted at its center, the Circle. FieldScene draws it in 3D where it can;
 * this stands in until then and for anyone who asked for less motion. Drawn in a 1200 × 600 box,
 * cropped to fit, so the ring stays centered at any width.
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

/** The Circle: an ellipse of dots on the floor (a ring seen from the side), lifted off it. */
const RING_DOTS = Array.from({ length: 44 }, (_, i) => {
  const angle = (i / 44) * Math.PI * 2
  return { x: 600 + Math.cos(angle) * 176, y: 392 + Math.sin(angle) * 44, r: 2.6 + (Math.sin(angle) + 1) * 0.9 }
})

/** A row's depth when the floor has come `phase` (0 to 1) of a row closer. Rows that pass the
    bottom edge go back to the horizon. */
const depthOf = (index: number, phase: number) => Z_NEAR + ((((index + 1 - phase) % ROWS) + ROWS) % ROWS) * DZ

/** A row at depth z: where it sits and how big, as an SVG transform. */
const placeAt = (z: number) => `translate(${WIDTH / 2} ${(HORIZON + FOCAL / z).toFixed(2)}) scale(${(1 / z).toFixed(4)})`

/** Fainter the further back, and fading out just before it reaches the horizon. */
const opacityAt = (z: number) => Math.min(1, 0.9 / Math.sqrt(z)) * Math.max(0, Math.min(1, (Z_FAR - z) / (2 * DZ)))

const DOTS = Array.from({ length: 2 * SPAN + 1 }, (_, i) => <circle key={i} cx={(i - SPAN) * STEP} cy={0} r={DOT} />)

/**
 * The first time it comes into view the floor fades in and the ring rises out of it. Then the
 * floor drifts slowly toward the viewer, only while it's on screen, and not at all for anyone who
 * asked for less motion. `label`, when given, is what a screen reader hears for it.
 */
export function Field({ label }: { label?: string }) {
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
    // Changes can arrive batched (off screen, then on): the last one is the one that holds.
    const observer = new IntersectionObserver((entries) => {
      cancelAnimationFrame(loop.frame)
      if (entries.at(-1)?.isIntersecting) loop.frame = requestAnimationFrame(tick)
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
      className={styles.field}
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
        <g className={styles.ring}>
          {RING_DOTS.map((dot, i) => (
            <circle key={i} cx={dot.x.toFixed(1)} cy={dot.y.toFixed(1)} r={dot.r.toFixed(2)} />
          ))}
        </g>
      </svg>
    </div>
  )
}

/** The small, still field: a few rows of floor and the mint ring, for the home page's row. */
const MARK_DOTS = [0.7, 1.1, 1.7, 2.6, 4].flatMap((z, row) =>
  Array.from({ length: 9 }, (_, i) => {
    const x = 60 + ((i - 4) * 16) / z
    return x < 2 || x > 118 ? null : <circle key={`${row}-${i}`} cx={x.toFixed(1)} cy={(56 + 34 / z).toFixed(1)} r={(1.5 / Math.sqrt(z)).toFixed(2)} />
  }),
)

const MARK_RING = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2
  return <circle key={i} cx={(60 + Math.cos(angle) * 30).toFixed(1)} cy={(74 + Math.sin(angle) * 9).toFixed(1)} r={(2 + (Math.sin(angle) + 1) * 0.6).toFixed(2)} />
})

/**
 * The mark sits in the lower half of its square. `crop` trims the empty sky above it, for a frame
 * twice as wide as it is tall (the About page's tile).
 */
export function FieldMark({ className, crop = false }: { className?: string; crop?: boolean }) {
  return (
    <svg
      className={`${styles.mark}${className ? ` ${className}` : ''}`}
      viewBox={crop ? '0 52 120 60' : '0 0 120 120'}
      aria-hidden="true"
      focusable="false"
    >
      <g className={styles.markFloor}>{MARK_DOTS}</g>
      <g className={styles.markRing}>{MARK_RING}</g>
    </svg>
  )
}
