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
 * under it and the status, whose "By application." is underlined: it, and the ring in the field, go
 * to the application's own page (FoundersApply).
 */
export function Founders() {
  const navigate = useNavigate()
  const openApplication = useCallback(() => navigate(FOUNDERS_STATUS.href), [navigate])

  // Links from before the application had its own page went to /founders#apply: send them on.
  useEffect(() => {
    if (window.location.hash === '#apply') navigate(FOUNDERS_STATUS.href, { replace: true })
  }, [navigate])

  return (
    <header className={styles.hero}>
      <title>{`${FOUNDERS_INTRO.title} · ${BRAND.fullName}`}</title>
      {/* The site's own background ends here, at the field's top edge, so its drain into harbor runs
          behind the field and never shows below it. */}
      <span className={styles.groundEnd} data-ground-after="" aria-hidden="true" />
      <FieldScene label={FOUNDERS_FEATURE.description} onApply={openApplication} fill />
      <div className={styles.heroText}>
        <h1 className={`${ui.introTitle} ${styles.heroTitle}`}>
          <Decrypt text={FOUNDERS_INTRO.title} duration={1600} />
        </h1>
        <p className={`${ui.introLede} ${styles.heroLede}`}>{FOUNDERS_INTRO.lede}</p>
        {/* The way in, large enough to see and to hit, then what it means for everything else. */}
        <p className={styles.status}>
          <Link className={styles.wayIn} to={FOUNDERS_STATUS.href}>
            <span className={styles.wayInWord}>{FOUNDERS_STATUS.word}</span>
          </Link>{' '}
          <span className={styles.rest}>{FOUNDERS_STATUS.text}</span>
        </p>
      </div>
    </header>
  )
}
