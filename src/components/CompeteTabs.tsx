import { Link, useLocation } from 'react-router'
import { COMPETE_TABS, COMPETE_TABS_LABEL } from '../content/compete'
import styles from './CompeteTabs.module.css'

/** Compete's pages as a row of links at the top of one of them, the current one underlined. */
export function CompeteTabs() {
  const { pathname } = useLocation()
  return (
    <nav className={styles.bar} aria-label={COMPETE_TABS_LABEL} data-fog-clear="box">
      <ul className={styles.tabs}>
        {COMPETE_TABS.map((tab) => (
          <li key={tab.href}>
            <Link to={tab.href} className={styles.tab} aria-current={pathname === tab.href ? 'page' : undefined}>
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
