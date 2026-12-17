import { Link } from 'react-router'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { NOT_FOUND_INTRO } from '../content/notFound'
import { NAV_ITEMS } from '../content/site'
import styles from './NotFound.module.css'

export function NotFound() {
  return (
    <div className={`${ui.page} ${styles.page}`}>
      <PageIntro intro={NOT_FOUND_INTRO} />
      {/* Every page: the main ones large, and the pages under each beside it. */}
      <nav aria-label="All pages">
        <ul className={ui.rows}>
          {NAV_ITEMS.map((item) => (
            <li key={item.to} className={styles.row}>
              <Link className={`${ui.sectionTitle} ${styles.link}`} to={item.to}>
                {item.label}
              </Link>
              {item.children && (
                <ul className={styles.under}>
                  {item.children.map((child) => (
                    <li key={child.to}>
                      <Link className={styles.link} to={child.to}>
                        {child.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
