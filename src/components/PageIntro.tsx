import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BRAND } from '../content/site'
import type { Link as LinkContent, PageIntro as PageIntroContent } from '../content/types'
import ui from './ui.module.css'

/**
 * The top of every inner page: tab title, big title and lede. `children` go below. The ground
 * drains into harbor under it, unless the page sets the intro beside something else and marks
 * that whole row instead (`groundAfter={false}`, then `data-ground-after` on the row). A page that
 * sits under another (Hackathons under Compete) names it in a `crumb` above the title. With `spread`
 * the lede and `children` stand against the right margin, level with the foot of the title, as the
 * landing's copy does under its globe; on a narrow screen they go back under it.
 */
export function PageIntro({
  intro,
  children,
  crumb,
  groundAfter = true,
  spread = false,
}: {
  intro: PageIntroContent
  children?: ReactNode
  crumb?: LinkContent
  groundAfter?: boolean
  spread?: boolean
}) {
  return (
    <header className={ui.intro} data-spread={spread || undefined} data-ground-after={groundAfter ? '' : undefined}>
      <title>{`${intro.title} · ${BRAND.fullName}`}</title>
      <div className={ui.introHead}>
        {crumb && (
          <Link className={ui.introCrumb} to={crumb.href} data-fog-clear>
            <span aria-hidden="true">← </span>
            {crumb.label}
          </Link>
        )}
        <h1 className={ui.introTitle} data-fog-clear>
          {intro.title}
        </h1>
      </div>
      <div className={ui.introSide}>
        <p className={ui.introLede} data-fog-clear>
          {intro.lede}
        </p>
        {children}
      </div>
    </header>
  )
}
