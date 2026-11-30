import { Link, useLocation } from 'react-router'
import { GROUP_TABS, GROUP_TABS_LABEL } from '../content/groupTabs'
import type { GroupSlug } from '../content/groups'
import styles from './GroupTabs.module.css'

/**
 * A group's tabs, as a row of links at the top of each of its pages, the current one underlined.
 * A tab matches on path and, for Wins, on its filter too.
 */
export function GroupTabs({ slug }: { slug: GroupSlug }) {
  const { pathname, search } = useLocation()
  const { name, tabs } = GROUP_TABS[slug]
  const here = `${pathname}${search}`
  return (
    <nav className={styles.bar} aria-label={GROUP_TABS_LABEL(name)} data-fog-clear="box">
      <ul className={styles.tabs}>
        {tabs.map((tab) => {
          const current = tab.href.includes('?') ? here === tab.href : pathname === tab.href
          return (
            <li key={tab.href}>
              <Link to={tab.href} className={styles.tab} aria-current={current ? 'page' : undefined}>
                {tab.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
