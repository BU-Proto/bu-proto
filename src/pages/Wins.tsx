import { useLoaderData, useSearchParams } from 'react-router'
import type { Win } from '../../shared/api'
import { showcaseOrder } from '../components/accolade'
import { AccoladeFeatures, AccoladePlates } from '../components/Accolades'
import { GroupTabs } from '../components/GroupTabs'
import { PageIntro } from '../components/PageIntro'
import { WinTally } from '../components/WinTally'
import { WonAtBand } from '../components/WonAtBand'
import ui from '../components/ui.module.css'
import { WIN_FILTERS, WIN_SHOWCASE, WINS_EMPTY, WINS_EMPTY_KIND, WINS_FILTER_LABEL, WINS_INTRO } from '../content/wins'
import { filterWins } from '../lib/winFilter'
import { Link } from 'react-router'
import styles from './Wins.module.css'

/** The record, the schools it was won at, then the most recent win across the window's width, then every other prize. */
export function Wins() {
  const all = useLoaderData<Win[]>()
  // A group's tabs link here filtered by kind, so a filtered page shows the group it came from.
  // An unknown kind, like an old ?group= link, shows every win.
  const param = useSearchParams()[0].get('kind')
  const filter = WIN_FILTERS.find((entry) => entry.param !== null && entry.param === param) ?? WIN_FILTERS[0]
  const wins = filterWins(all, filter.param)
  const { featured, rest } = showcaseOrder(wins)
  const group = filter.group

  return (
    <div className={ui.page}>
      {group && <GroupTabs slug={group} />}
      <PageIntro intro={WINS_INTRO} />
      <WinTally wins={all} />
      <WonAtBand wins={all} />
      <nav className={styles.filters} aria-label={WINS_FILTER_LABEL} data-fog-clear="box">
        <ul className={styles.filterList}>
          {WIN_FILTERS.map((entry) => (
            <li key={entry.label}>
              <Link
                to={entry.param ? `/wins?kind=${entry.param}` : '/wins'}
                className={styles.filter}
                aria-current={entry === filter ? 'page' : undefined}
              >
                {entry.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {wins.length === 0 ? (
        <p className={ui.panel} data-fog-clear>
          {filter.param ? WINS_EMPTY_KIND[filter.param] : WINS_EMPTY}
        </p>
      ) : (
        <div className={styles.showcase}>
          <AccoladeFeatures wins={featured} eagerFirst />
          {rest.length > 0 && (
            <section className={styles.more} aria-labelledby="more-prizes">
              <h2 id="more-prizes" className={styles.moreTitle} data-fog-clear>
                {WIN_SHOWCASE.moreTitle}
              </h2>
              <AccoladePlates wins={rest} />
            </section>
          )}
        </div>
      )}
    </div>
  )
}
