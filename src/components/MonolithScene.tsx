import { useEffect, useRef, useState } from 'react'
import { FOUNDERS_FEATURE } from '../content/founders'
import { reducedMotion } from '../lib/useInView'
import { Monolith } from './Monolith'
import styles from './MonolithScene.module.css'

/** Whether this browser can draw WebGL at all. */
function canDraw3d(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

interface MonolithSceneProps {
  /** What a screen reader hears for the picture. */
  label: string
  /** Someone clicked the slab. */
  onApply: () => void
}

/**
 * The monolith in 3D (see monolith3d.ts), loaded only when this mounts. Until it has drawn its
 * first frame, and for anyone who asked for less motion or whose browser can't draw WebGL, the
 * flat drawing stands in its place; once the 3D one is up it fades in over the flat one, which then
 * goes. In 3D it answers the pointer, and the slab is a way into the application: an "Apply" label
 * follows the pointer while it's on the slab, and one quiet line under the picture says what you
 * can do, until you've done something.
 */
export function MonolithScene({ label, onApply }: MonolithSceneProps) {
  const host = useRef<HTMLDivElement>(null)
  const apply = useRef(onApply)
  const [live, setLive] = useState(false)
  const [flatGone, setFlatGone] = useState(false)

  useEffect(() => {
    apply.current = onApply
  }, [onApply])

  useEffect(() => {
    const node = host.current
    if (!node || reducedMotion() || !canDraw3d()) return
    const run = { stop: () => {}, gone: false, timer: 0 }
    import('./monolith3d')
      .then(({ mountScene }) => {
        if (run.gone) return
        run.stop = mountScene(node, {
          onReady: () => {
            setLive(true)
            run.timer = window.setTimeout(() => setFlatGone(true), 1200)
          },
          onApply: () => apply.current(),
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
    <div className={styles.scene} data-live={live || undefined} role="img" aria-label={label}>
      {!flatGone && (
        <div className={styles.flat}>
          <Monolith />
        </div>
      )}
      <div ref={host} className={styles.canvas} aria-hidden="true" />
      <span className={styles.tip} aria-hidden="true">
        {FOUNDERS_FEATURE.tip}
      </span>
      <p className={styles.hint} aria-hidden="true">
        <span className={styles.hintPointer}>{FOUNDERS_FEATURE.hint.pointer}</span>
        <span className={styles.hintTouch}>{FOUNDERS_FEATURE.hint.touch}</span>
      </p>
    </div>
  )
}
