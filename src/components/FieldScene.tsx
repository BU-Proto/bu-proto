import { useEffect, useRef, useState } from 'react'
import { FOUNDERS_FEATURE } from '../content/founders'
import { reducedMotion } from '../lib/useInView'
import { Field } from './Field'
import styles from './FieldScene.module.css'

/** What the field says it's doing, in the instrument's status line. */
const LABELS = {
  building: FOUNDERS_FEATURE.hud.building,
  resting: FOUNDERS_FEATURE.hud.resting,
  shapes: FOUNDERS_FEATURE.hud.shapes,
  charge: FOUNDERS_FEATURE.hud.charge,
}

/** Whether this browser can draw WebGL at all. */
function canDraw3d(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

interface FieldSceneProps {
  /** What a screen reader hears for the picture. */
  label: string
  /** Someone clicked the Circle. */
  onApply: () => void
  /** Fill its parent's height (the top of a page) instead of keeping its own. */
  fill?: boolean
}

/**
 * The field in 3D (see field3d.ts), loaded only when this mounts, framed like an instrument:
 * corner brackets, the field's name and a live light, how many points it has, what it's building,
 * and where the pointer is on it. Until the 3D field has drawn, and for anyone who asked for less
 * motion or whose browser can't draw WebGL, the flat drawing stands in, without the instrument;
 * once the 3D one is up it fades in over the flat one, which then goes.
 */
export function FieldScene({ label, onApply, fill = false }: FieldSceneProps) {
  const host = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const status = useRef<HTMLParagraphElement>(null)
  const apply = useRef(onApply)
  const [points, setPoints] = useState(0)
  const [flatGone, setFlatGone] = useState(false)
  const { hud, hint } = FOUNDERS_FEATURE

  useEffect(() => {
    apply.current = onApply
  }, [onApply])

  useEffect(() => {
    const node = host.current
    if (!node || reducedMotion() || !canDraw3d()) return
    const run = { stop: () => {}, gone: false, timer: 0 }
    import('./field3d')
      .then(({ mountField }) => {
        if (run.gone) return
        run.stop = mountField(node, {
          onReady: (count) => {
            setPoints(count)
            run.timer = window.setTimeout(() => setFlatGone(true), 1200)
          },
          onApply: () => apply.current(),
          readout: readout.current,
          status: status.current,
          labels: LABELS,
        })
      })
      .catch(() => {
        // The chunk didn't load (offline, an old cached page): the flat drawing stays.
      })
    return () => {
      run.gone = true
      window.clearTimeout(run.timer)
      run.stop()
    }
  }, [])

  return (
    <div className={styles.scene} data-live={points > 0 || undefined} data-fill={fill || undefined} role="img" aria-label={label}>
      {!flatGone && (
        <div className={styles.flat}>
          <Field />
        </div>
      )}
      <div ref={host} className={styles.canvas} aria-hidden="true" />

      <div className={styles.hud} aria-hidden="true">
        <span className={`${styles.corner} ${styles.topLeft}`} />
        <span className={`${styles.corner} ${styles.topRight}`} />
        <span className={`${styles.corner} ${styles.bottomLeft}`} />
        <span className={`${styles.corner} ${styles.bottomRight}`} />
        <p className={`${styles.line} ${styles.name}`}>
          {hud.name} <span className={styles.liveDot} /> {hud.live}
        </p>
        <p className={`${styles.line} ${styles.count}`}>{hud.points(points)}</p>
        <p ref={status} className={`${styles.line} ${styles.status}`} />
        <p className={`${styles.line} ${styles.where}`}>
          <span ref={readout} />
        </p>
        <p className={`${styles.line} ${styles.hint}`}>
          <span className={styles.hintPointer}>{hint.pointer}</span>
          <span className={styles.hintTouch}>{hint.touch}</span>
        </p>
      </div>

      <span className={styles.tip} aria-hidden="true">
        {FOUNDERS_FEATURE.tip}
      </span>
    </div>
  )
}
