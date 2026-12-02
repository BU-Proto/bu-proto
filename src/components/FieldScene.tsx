import { useEffect, useRef, useState } from 'react'
import { FOUNDERS_FEATURE } from '../content/founders'
import { reducedMotion } from '../lib/useInView'
import { Field } from './Field'
import type { FindKey, FindTier } from './field3d'
import styles from './FieldScene.module.css'

/** The readout's words: just the charge, while one builds. */
const LABELS = { charge: FOUNDERS_FEATURE.hud.charge, overcharge: FOUNDERS_FEATURE.hud.overcharge }
/** How long a find's name stays up, in milliseconds. */
const FIND_SHOWN = 5500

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
  /** Someone clicked the Circle. Leave it out and the ring isn't a link. */
  onApply?: () => void
  /** Fill its parent's height (the top of a page) instead of keeping its own. */
  fill?: boolean
  /** Just the field: no readout and no hint (the application page's band). */
  bare?: boolean
  /** The camera's field of view in degrees (see field3d); wider draws everything smaller. */
  fov?: number
  /** The dots' size against full screen (see field3d), for a field in a small box. */
  dotScale?: number
}

/**
 * The field in 3D (see field3d.ts), loaded only when this mounts. Quiet on top of it: where the
 * pointer is on the field, small at the bottom left, and one line on what you can do, until you've
 * done something. Until the 3D field has drawn, and for anyone who asked for less motion or whose
 * browser can't draw WebGL, the flat drawing stands in; once the 3D one is up it fades in over the
 * flat one, which then goes.
 */
export function FieldScene({ label, onApply, fill = false, bare = false, fov, dotScale }: FieldSceneProps) {
  const host = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const apply = useRef(onApply)
  const [live, setLive] = useState(false)
  const [flatGone, setFlatGone] = useState(false)
  const [found, setFound] = useState<{ key: FindKey; tier: FindTier; at: number } | null>(null)
  const { hint } = FOUNDERS_FEATURE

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
          onReady: () => {
            setLive(true)
            run.timer = window.setTimeout(() => setFlatGone(true), 1200)
          },
          onApply: apply.current ? () => apply.current?.() : undefined,
          readout: readout.current,
          labels: LABELS,
          fov,
          dotScale,
          onFind: (find) => setFound({ ...find, at: Date.now() }),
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
    // fov and dotScale are fixed for a page; if either changed, the field would be drawn again.
  }, [fov, dotScale])

  // A find's name stays up for a few seconds.
  useEffect(() => {
    if (!found) return
    const timer = window.setTimeout(() => setFound(null), FIND_SHOWN)
    return () => window.clearTimeout(timer)
  }, [found])

  return (
    <div className={styles.scene} data-live={live || undefined} data-fill={fill || undefined} role="img" aria-label={label}>
      {!flatGone && (
        <div className={styles.flat}>
          <Field />
        </div>
      )}
      <div ref={host} className={styles.canvas} aria-hidden="true" />

      {!bare && (
        <div className={styles.hud} aria-hidden="true">
          <p className={`${styles.line} ${styles.where}`}>
            <span ref={readout} />
          </p>
          <p className={`${styles.line} ${styles.hint}`}>
            <span className={styles.hintPointer}>{hint.pointer}</span>
            <span className={styles.hintTouch}>{hint.touch}</span>
          </p>
          {found && (
            <p key={found.at} className={`${styles.line} ${styles.find}`}>
              <span className={styles.findTier} data-tier={found.tier}>
                {FOUNDERS_FEATURE.finds.tiers[found.tier]}
              </span>
              {FOUNDERS_FEATURE.finds.names[found.key]}
            </p>
          )}
        </div>
      )}

    </div>
  )
}
