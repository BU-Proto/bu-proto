import { useCallback, useEffect } from 'react'
import { Link, useNavigate } from 'react-router'
import { FieldScene } from '../components/FieldScene'
import { Decrypt } from '../components/motion/Decrypt'
import ui from '../components/ui.module.css'
import { FOUNDERS_FEATURE, FOUNDERS_INTRO, FOUNDERS_STATUS } from '../content/founders'
import { BRAND } from '../content/site'
import styles from './Founders.module.css'

/**
 * The Founders Circle: the one part of Proto people apply to. The whole page is the field, full
 * screen and in 3D where the browser can, with the name resolving out of glyphs over it, the line
 * under it, the status, and Apply under that as a quiet underlined link. The link, and the ring in
 * the field, go to the application's own page (FoundersApply).
 */
export function Founders() {
  const navigate = useNavigate()
  const openApplication = useCallback(() => navigate(FOUNDERS_STATUS.link.href), [navigate])

  // Links from before the application had its own page went to /founders#apply: send them on.
  useEffect(() => {
    if (window.location.hash === '#apply') navigate(FOUNDERS_STATUS.link.href, { replace: true })
  }, [navigate])

  return (
    <header className={styles.hero}>
      <title>{`${FOUNDERS_INTRO.title} · ${BRAND.name}`}</title>
      {/* The site's own background ends here, at the field's top edge, so its drain into harbor runs
          behind the field and never shows below it. */}
      <span className={styles.groundEnd} data-ground-after="" aria-hidden="true" />
      <FieldScene label={FOUNDERS_FEATURE.description} onApply={openApplication} fill />
      <div className={styles.heroText}>
        <h1 className={`${ui.introTitle} ${styles.heroTitle}`}>
          <Decrypt text={FOUNDERS_INTRO.title} duration={1600} />
        </h1>
        <p className={`${ui.introLede} ${styles.heroLede}`}>{FOUNDERS_INTRO.lede}</p>
        <p className={styles.status}>
          <strong className={styles.statusWord}>{FOUNDERS_STATUS.word}</strong> {FOUNDERS_STATUS.text}
        </p>
        <Link className={`${ui.textLink} ${styles.apply}`} to={FOUNDERS_STATUS.link.href}>
          {FOUNDERS_STATUS.link.label}
        </Link>
      </div>
    </header>
  )
}
