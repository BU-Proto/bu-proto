import type { Win } from '../../shared/api'
import { showcaseOrder } from '../components/accolade'
import { AccoladeFeatures, AccoladePlates } from '../components/Accolades'
import { WinTally } from '../components/WinTally'
import { WonAtBand } from '../components/WonAtBand'
import ui from '../components/ui.module.css'
import { WIN_SHOWCASE, WINS_EMPTY } from '../content/wins'
import styles from './Wins.module.css'

/**
 * The record, the Compete page's third chapter: the tally, the schools it was won at, then the
 * most recent win across the window's width, then every other prize.
 */
export function WinsRecord({ wins }: { wins: readonly Win[] }) {
  const { featured, rest } = showcaseOrder(wins)

  return (
    <>
      <WinTally wins={wins} />
      <WonAtBand wins={wins} />
      {wins.length === 0 ? (
        <p className={ui.panel} data-fog-clear>
          {WINS_EMPTY}
        </p>
      ) : (
        <div className={styles.showcase}>
          <AccoladeFeatures wins={featured} level={3} eagerFirst />
          {rest.length > 0 && (
            <section className={styles.more} aria-labelledby="more-prizes">
              <h3 id="more-prizes" className={styles.moreTitle} data-fog-clear>
                {WIN_SHOWCASE.moreTitle}
              </h3>
              <AccoladePlates wins={rest} level={4} />
            </section>
          )}
        </div>
      )}
    </>
  )
}
