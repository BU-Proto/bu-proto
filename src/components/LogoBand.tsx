import type { Logo } from '../content/trackRecord'
import styles from './LogoBand.module.css'

/** One name in a row of them: its logo when there's a file for it, its name as a wordmark until then. */
export function Mark({ logo }: { logo: Logo }) {
  const mark = logo.src ? (
    <img
      className={styles.logo}
      src={logo.src}
      alt={logo.name}
      width={logo.size?.[0]}
      height={logo.size?.[1]}
      loading="lazy"
      decoding="async"
    />
  ) : (
    <span className={styles.wordmark} data-fog-clear>
      {logo.name}
    </span>
  )
  return logo.href ? (
    <a className={styles.item} href={logo.href} target="_blank" rel="noreferrer">
      {mark}
    </a>
  ) : (
    <span className={styles.item}>{mark}</span>
  )
}
