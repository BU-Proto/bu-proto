import { Link, useLoaderData } from 'react-router'
import type { Win } from '../../shared/api'
import { Mark } from '../components/LogoBand'
import { PageIntro } from '../components/PageIntro'
import { WinTally } from '../components/WinTally'
import ui from '../components/ui.module.css'
import { LOGO_WALLS, TRACK_RECORD_INTRO, TRACK_WINS } from '../content/trackRecord'
import styles from './TrackRecord.module.css'

/**
 * Who we work with and where people have worked, one ruled row a kind, then the wins in a sentence.
 * Only real, verified logos (see content/trackRecord.ts): a kind with none yet isn't shown.
 */
export function TrackRecord() {
  // Real wins only, so the record is never counted from samples.
  const wins = useLoaderData<Win[]>().filter((win) => !win.placeholder)

  return (
    <div className={ui.page}>
      <PageIntro intro={TRACK_RECORD_INTRO} />

      <div>
        {LOGO_WALLS.filter((wall) => wall.logos.length > 0).map((wall) => (
          <section key={wall.id} className={styles.row} aria-labelledby={`wall-${wall.id}`}>
            <div className={styles.head}>
              <h2 id={`wall-${wall.id}`} className={ui.sectionTitle}>
                {wall.title}
              </h2>
              <p>{wall.text}</p>
            </div>
            <ul className={styles.logos}>
              {wall.logos.map((logo) => (
                <li key={logo.name}>
                  <Mark logo={logo} />
                </li>
              ))}
            </ul>
          </section>
        ))}

        {wins.length > 0 && (
          <div className={styles.row}>
            <WinTally wins={wins} />
            <p className={styles.all}>
              <Link className={ui.textLink} to={TRACK_WINS.href}>
                {TRACK_WINS.label}
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
