import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BRAND } from '../content/site'
import type { Link as LinkContent, PageIntro as PageIntroContent } from '../content/types'
import ui from './ui.module.css'

/**
 * The top of every inner page: tab title, big title and lede. `children` go below. The ground
 * drains into harbor under it, unless the page sets the intro beside something else and marks
 * that whole row instead (`groundAfter={false}`, then `data-ground-after` on the row). A page that
 * sits under another (Hackathons under Compete) names it in a `crumb` above the title.
 */
export function PageIntro({
  intro,
  children,
  crumb,
  groundAfter = true,
}: {
  intro: PageIntroContent
  children?: ReactNode
  crumb?: LinkContent
  groundAfter?: boolean
}) {
  return (
    <header className={ui.intro} data-ground-after={groundAfter ? '' : undefined}>
      <title>{`${intro.title} · ${BRAND.fullName}`}</title>
      {crumb && (
        <Link className={ui.introCrumb} to={crumb.href} data-fog-clear>
          <span aria-hidden="true">← </span>
          {crumb.label}
        </Link>
      )}
      <h1 className={ui.introTitle} data-fog-clear>
        {intro.title}
      </h1>
      <p className={ui.introLede} data-fog-clear>
        {intro.lede}
      </p>
      {children}
    </header>
  )
}
