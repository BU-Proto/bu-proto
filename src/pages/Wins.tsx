import { useLoaderData } from 'react-router'
import type { Win } from '../../shared/api'
import { newestWins } from '../components/accolade'
import { Mark } from '../components/LogoBand'
import { PageIntro } from '../components/PageIntro'
import { WinRow } from '../components/WinPrints'
import { WinTally } from '../components/WinTally'
import ui from '../components/ui.module.css'
import { COMPETE_CRUMB } from '../content/compete'
import { WINS_EMPTY, WINS_INTRO, WON_AT } from '../content/wins'
import { wallRows } from '../lib/wins'
import styles from './Wins.module.css'

/**
 * The schools whose hackathons we've won at. Counted from the wins themselves: a school appears
 * only if a real, published win was at one of its hackathons.
 */
function WonAt({ wins }: { wins: readonly Win[] }) {
  const real = wins.filter((win) => win.published && !win.placeholder)
  const schools = WON_AT.schools.filter((school) => real.some((win) => school.events.test(win.event)))
  if (schools.length === 0) return null
  return (
    <section className={styles.schools} aria-labelledby="won-at">
      <h2 id="won-at" className={ui.sectionTitle}>
        {WON_AT.title}
      </h2>
      <ul className={styles.marks} role="list">
        {schools.map((school) => (
          <li key={school.name}>
            <Mark logo={school} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The record in a sentence, then every win on one wall, newest first, then the schools. Part of Compete. */
export function Wins() {
  const wins = useLoaderData<Win[]>()

  return (
    <div className={`${ui.page} ${ui.column} ${styles.page}`} data-hue="rose">
      <PageIntro intro={WINS_INTRO} crumb={COMPETE_CRUMB}>
        <WinTally wins={wins} />
      </PageIntro>
      {wins.length === 0 ? (
        <p className={styles.empty}>{WINS_EMPTY}</p>
      ) : (
        <div className={styles.wall}>
          {wallRows(newestWins(wins, wins.length)).map((row) => (
            <WinRow key={row[0]!.id} wins={row} team />
          ))}
        </div>
      )}
      <WonAt wins={wins} />
    </div>
  )
}
