import { useEffect, useRef, useState } from 'react'
import { pageScrollTop } from '../lib/smoothScroll'
import styles from './ScrollCounter.module.css'

/** Whether the counter shows: on the dev server, or where the address asks for it (`?scroll`). */
const counterShown = () =>
  typeof window !== 'undefined' && (Boolean(import.meta.env.DEV) || new URLSearchParams(window.location.search).has('scroll'))

/**
 * A review tool: the page's scroll position at the screen's lower right, in CSS px and as a share
 * of the page, so a spot on the page can be named by its number. Pressing it copies the number.
 * It shows on the dev server and where the address has `?scroll`, never otherwise.
 */
export function ScrollCounter() {
  const [shown] = useState(counterShown)
  const [copied, setCopied] = useState(false)
  const pxRef = useRef<HTMLSpanElement>(null)
  const shareRef = useRef<HTMLSpanElement>(null)
  const top = useRef(0)

  useEffect(() => {
    if (!shown) return
    const loop = { frame: 0 }
    // Read every frame: the page glides (Lenis) and pinned scenes move without a scroll event.
    const tick = () => {
      const y = Math.max(0, Math.round(pageScrollTop()))
      const room = document.documentElement.scrollHeight - window.innerHeight
      top.current = y
      if (pxRef.current) pxRef.current.textContent = `${y.toLocaleString('en-US')} px`
      if (shareRef.current) shareRef.current.textContent = `${room > 0 ? Math.round((y / room) * 100) : 0}%`
      loop.frame = requestAnimationFrame(tick)
    }
    loop.frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(loop.frame)
  }, [shown])

  if (!shown) return null

  const copy = () => {
    void navigator.clipboard?.writeText(String(top.current)).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 900)
    })
  }

  return (
    <button type="button" className={styles.counter} onClick={copy} title="Scroll position: press to copy" aria-label="Scroll position, press to copy">
      <span ref={pxRef} className={styles.px}>0 px</span>
      <span ref={shareRef} className={styles.share}>0%</span>
      {copied && <span className={styles.copied}>Copied</span>}
    </button>
  )
}
