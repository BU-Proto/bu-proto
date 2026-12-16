import { useEffect, useRef, useState } from 'react'
import { reviewToolsShown } from '../lib/reviewTools'
import { pageScrollTop } from '../lib/smoothScroll'
import styles from './ScrollCounter.module.css'


/**
 * A review tool: the page's scroll position at the screen's lower right, in CSS px and as a share
 * of the page, so a spot on the page can be named by its number. Pressing it copies the number.
 * It shows on the dev server and where the address has `?scroll`, never otherwise.
 */
export function ScrollCounter() {
  const [shown] = useState(reviewToolsShown)
  const [copied, setCopied] = useState(false)
  const pxRef = useRef<HTMLSpanElement>(null)
  const shareRef = useRef<HTMLSpanElement>(null)
  const top = useRef(0)

  useEffect(() => {
    if (!shown) return
    const loop = { frame: 0, y: -1, share: -1, room: 0 }
    // The page's height read only when it changes size, not every frame: read just after the
    // counter's own text has changed, it had the browser lay the page out again every frame.
    const sized = new ResizeObserver(() => {
      loop.room = document.documentElement.scrollHeight - window.innerHeight
    })
    sized.observe(document.documentElement)
    loop.room = document.documentElement.scrollHeight - window.innerHeight
    // Read every frame: the page glides (Lenis) and pinned scenes move without a scroll event. Only
    // written when it has changed, so a still page isn't laid out again every frame for it.
    const tick = () => {
      const y = Math.max(0, Math.round(pageScrollTop()))
      if (y !== loop.y) {
        loop.y = y
        top.current = y
        const room = loop.room
        const share = room > 0 ? Math.round((y / room) * 100) : 0
        if (pxRef.current) pxRef.current.textContent = `${y.toLocaleString('en-US')} px`
        if (share !== loop.share && shareRef.current) shareRef.current.textContent = `${share}%`
        loop.share = share
      }
      loop.frame = requestAnimationFrame(tick)
    }
    loop.frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(loop.frame)
      sized.disconnect()
    }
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
