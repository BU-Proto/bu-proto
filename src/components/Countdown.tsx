import { useEffect, useState } from 'react'
import { NEXT_EVENT } from '../content/events'
import { reducedMotion, useInView } from '../lib/useInView'
import styles from './Countdown.module.css'

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * A live countdown to `target` (ms): days, hours, minutes and seconds, ticking while it's on
 * screen. Under reduced motion it drops the seconds and moves once a minute. A screen reader gets
 * one plain line, not a ticking one.
 */
export function Countdown({ target, label }: { target: number; label: string }) {
  const [ref, inView] = useInView<HTMLParagraphElement>('0px', 0, true)
  const [now, setNow] = useState(() => Date.now())
  const [calm] = useState(() => typeof window !== 'undefined' && reducedMotion())

  useEffect(() => {
    if (!inView) return
    const step = calm ? MINUTE : SECOND
    const timer = window.setInterval(() => setNow(Date.now()), step)
    return () => window.clearInterval(timer)
  }, [inView, calm])

  const left = Math.max(0, target - now)
  if (left === 0) {
    return (
      <p ref={ref} className={styles.countdown} data-live>
        <span className={styles.pulse} aria-hidden="true" />
        {NEXT_EVENT.started}
      </p>
    )
  }
  const days = Math.floor(left / DAY)
  const hours = Math.floor((left % DAY) / HOUR)
  const minutes = Math.floor((left % HOUR) / MINUTE)
  const seconds = Math.floor((left % MINUTE) / SECOND)
  const parts: [number, string][] = [
    [days, NEXT_EVENT.units.days],
    [hours, NEXT_EVENT.units.hours],
    [minutes, NEXT_EVENT.units.minutes],
  ]
  if (!calm) parts.push([seconds, NEXT_EVENT.units.seconds])

  return (
    <p ref={ref} className={styles.countdown} aria-label={label}>
      <span className={styles.lead} aria-hidden="true">
        {NEXT_EVENT.starts}
      </span>
      {parts.map(([value, unit]) => (
        <span key={unit} className={styles.part} aria-hidden="true">
          <span className={styles.value}>{pad(value)}</span>
          <span className={styles.unit}>{unit}</span>
        </span>
      ))}
    </p>
  )
}
