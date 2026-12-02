import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { FOUNDERS_TEASER } from '../content/founders'
import { RevealWords } from './motion/RevealWords'
import lui from './landing.module.css'
import styles from './FoundersTeaser.module.css'

/**
 * The home page's pointer to the Founders Circle: words standing on their own, laid out as the
 * landing's other headings are. A mint label over the name set large, and beside it the one line
 * and the way to apply. No box and no picture.
 */
export function FoundersTeaser() {
  return (
    // The space round it is padding on this wrapper, never margin: a margin on the band's last
    // child would leak out of the band and open a gap onto the field behind it.
    <div className={styles.wrap}>
      <section className={`${lui.split} ${styles.teaser}`} aria-labelledby="founders-circle">
        <div>
          <p className={styles.badge} data-reveal="rise">
            {FOUNDERS_TEASER.badge}
          </p>
          <h2 id="founders-circle" className={styles.title} data-reveal="words">
            <RevealWords text={FOUNDERS_TEASER.title} />
          </h2>
        </div>
        <div className={styles.aside} data-reveal="rise" style={{ '--d': '180ms' } as CSSProperties}>
          <p className={lui.body}>{FOUNDERS_TEASER.text}</p>
          <Link className={styles.link} to={FOUNDERS_TEASER.link.href}>
            <span className={styles.linkLabel}>{FOUNDERS_TEASER.link.label}</span>
            <span className={styles.arrow} aria-hidden="true">
              →
            </span>
          </Link>
        </div>
      </section>
    </div>
  )
}
