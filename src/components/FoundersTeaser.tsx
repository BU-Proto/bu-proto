import { Link } from 'react-router'
import { FOUNDERS_FEATURE, FOUNDERS_TEASER } from '../content/founders'
import { useInView } from '../lib/useInView'
import { FieldScene } from './FieldScene'
import styles from './FoundersTeaser.module.css'

/**
 * The home page's pointer to the Founders Circle: one quiet panel, the words on the left and, on
 * the right, the Circle's own field from /founders (the same 3D dots, building their shapes and
 * the Proto mark), so the panel is a window onto the page it leads to. The field only loads as
 * the panel nears the screen, pauses off it, and stays a flat drawing under reduced motion. The
 * words open the Circle; the field is left to play with.
 */
export function FoundersTeaser() {
  // The 3D field is a heavy chunk: it waits until the panel is a screen away.
  const [ref, near] = useInView<HTMLElement>('100% 0px 100% 0px')

  return (
    // The space round the panel is padding on this wrapper, never margin: a margin on the band's
    // last child would leak out of the band and open a gap onto the field behind it.
    <div className={styles.wrap}>
      <section ref={ref} className={styles.teaser} aria-labelledby="founders-circle" data-reveal="rise">
        <div className={styles.words}>
          <p className={styles.badge}>
            <span className={styles.dot} aria-hidden="true" />
            {FOUNDERS_TEASER.badge}
          </p>
          <h2 id="founders-circle" className={styles.title}>
            {FOUNDERS_TEASER.title}
          </h2>
          <p className={styles.text}>{FOUNDERS_TEASER.text}</p>
          <Link className={styles.link} to={FOUNDERS_TEASER.link.href}>
            <span className={styles.linkLabel}>{FOUNDERS_TEASER.link.label}</span>
            <span className={styles.arrow} aria-hidden="true">
              →
            </span>
          </Link>
        </div>
        <div className={styles.field}>{near && <FieldScene label={FOUNDERS_FEATURE.description} fill bare fov={54} dotScale={0.55} />}</div>
      </section>
    </div>
  )
}
