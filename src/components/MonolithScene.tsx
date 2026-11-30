import { useEffect, useRef, useState } from 'react'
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

/**
 * The monolith in 3D (see monolith3d.ts), loaded only when this mounts. Until it has drawn its
 * first frame, and for anyone who asked for less motion or whose browser can't draw WebGL, the
 * flat drawing stands in its place; once the 3D one is up it fades in over the flat one, which then
 * goes.
 */
export function MonolithScene({ label }: { label: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState(false)
  const [flatGone, setFlatGone] = useState(false)

  useEffect(() => {
    const node = host.current
    if (!node || reducedMotion() || !canDraw3d()) return
    const run = { stop: () => {}, gone: false, timer: 0 }
    import('./monolith3d')
      .then(({ mountScene }) => {
        if (run.gone) return
        run.stop = mountScene(node, () => {
          setLive(true)
          run.timer = window.setTimeout(() => setFlatGone(true), 1200)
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
    </div>
  )
}
