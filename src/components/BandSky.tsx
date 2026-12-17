import { useEffect, useRef, type RefObject } from 'react'
import { reducedMotion } from '../lib/useInView'
import styles from './BandSky.module.css'

/** How far into the band (in screens) the sky takes to come in, and to go again at its end. */
const EASE_IN = 0.8
const EASE_OUT = 0.8

/**
 * The night carried on under the hero: soft glows in the colour of whatever the band is showing
 * (the open way, the event being read, the step the journey's on), and the city's dither dots
 * lit faintly where the glow falls, with a few stray stars drifting slower than the page. It's
 * one screen tall and held in place while the band scrolls past (sticky), and the band hands it
 * its colour and how far in it is as custom properties, so it never repaints on its own.
 */
export function BandSky({ bandRef }: { bandRef: RefObject<HTMLElement | null> }) {
  const skyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const band = bandRef.current
    const sky = skyRef.current
    if (!band || !sky) return
    const still = reducedMotion()
    const loop = { frame: 0, onScreen: false, hue: '' }

    // The thing the band is showing: an open row, else the coloured piece nearest the middle.
    const pick = (mid: number) => {
      const open = band.querySelector<HTMLElement>('[data-open][data-hue]')
      if (open) {
        const box = open.getBoundingClientRect()
        if (box.bottom > 0 && box.top < mid * 2) return open
      }
      let best: HTMLElement | null = null
      let bestGap = Infinity
      for (const el of band.querySelectorAll<HTMLElement>('[data-hue]')) {
        const box = el.getBoundingClientRect()
        if (!box.height) continue
        const gap = box.top > mid ? box.top - mid : box.bottom < mid ? mid - box.bottom : 0
        if (gap < bestGap) {
          bestGap = gap
          best = el
        }
      }
      return best
    }

    const update = () => {
      loop.frame = 0
      const vh = window.innerHeight
      const box = band.getBoundingClientRect()
      const into = Math.min(1, Math.max(0, (vh * 0.6 - box.top) / (vh * EASE_IN)))
      const left = Math.min(1, Math.max(0, (box.bottom - vh * 0.4) / (vh * EASE_OUT)))
      sky.style.setProperty('--sky-in', String(Math.min(into, left)))
      if (!still) {
        const run = -box.top
        sky.style.setProperty('--drift', `${(run * -0.12).toFixed(1)}px`)
        sky.style.setProperty('--sway', `${(Math.sin(run / 1400) * 10).toFixed(2)}%`)
      }
      const el = pick(vh / 2)
      const next = el?.dataset.hue === 'frost' ? 'lagoon' : (el?.dataset.hue ?? 'iris')
      if (next !== loop.hue) {
        loop.hue = next
        sky.dataset.glow = next
      }
    }

    const queue = () => {
      if (loop.onScreen && !loop.frame) loop.frame = requestAnimationFrame(update)
    }
    const screen = new IntersectionObserver(([entry]) => {
      loop.onScreen = entry?.isIntersecting ?? false
      queue()
    })
    screen.observe(band)
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    // An open row changes without a scroll: the line moves on by itself.
    const rows = new MutationObserver(queue)
    rows.observe(band, { subtree: true, attributes: true, attributeFilter: ['data-open', 'data-hue'] })
    return () => {
      cancelAnimationFrame(loop.frame)
      screen.disconnect()
      rows.disconnect()
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
    }
  }, [bandRef])

  return (
    <div ref={skyRef} className={styles.sky} data-glow="iris" aria-hidden="true">
      <div className={styles.glow} />
      <div className={styles.grid} />
      <div className={styles.stars} />
    </div>
  )
}
