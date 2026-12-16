import { useEffect, useState } from 'react'
import { reviewToolsShown } from '../lib/reviewTools'
import styles from './ScrollCounter.module.css'

const KEY = 'proto:join-scale'
const DEFAULT = 77

/**
 * A review tool for the landing's "Come build with us": how big the title is, as a share of the
 * size it had (11vw, 56–168px), set on the page as --join-scale. Kept in localStorage so a reload
 * keeps it. Shows with the scroll counter (dev server or `?scroll`), never otherwise.
 */
export function JoinSizeSlider() {
  const [shown] = useState(reviewToolsShown)
  const [scale, setScale] = useState(() => {
    try {
      const kept = Number(window.localStorage.getItem(KEY))
      return kept >= 20 && kept <= 100 ? kept : DEFAULT
    } catch {
      return DEFAULT
    }
  })

  useEffect(() => {
    if (!shown) return
    const root = document.documentElement
    root.style.setProperty('--join-scale', String(scale / 100))
    try {
      window.localStorage.setItem(KEY, String(scale))
    } catch {
      // Private windows may refuse: it still holds for this visit.
    }
    return () => {
      root.style.removeProperty('--join-scale')
    }
  }, [shown, scale])

  if (!shown) return null
  const px = Math.round(Math.min(168, Math.max(56, window.innerWidth * 0.11)) * (scale / 100))
  return (
    <label className={styles.slider}>
      <span>Title size</span>
      <input type="range" min={20} max={100} step={1} value={scale} onChange={(event) => setScale(Number(event.target.value))} />
      <span className={styles.share}>
        {scale}% ({px} px)
      </span>
    </label>
  )
}
