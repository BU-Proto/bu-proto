import { Link, useLocation, useRouteError } from 'react-router'
import { BRAND, ROUTE_STATES, sectionName } from '../content/site'
import ui from './ui.module.css'
import styles from './RouteStates.module.css'

/**
 * A page's HydrateFallback: Layout and the field are already up, so the page holds a screen's
 * height (Layout hides the footer meanwhile, so it doesn't jump up and back down). If it's slow, the
 * name of where you're going stands where the page's title will; the landing opens on its own picture,
 * so it has none.
 */
export function PageLoading() {
  const { pathname } = useLocation()
  const section = sectionName(pathname)
  return (
    <div className={`${ui.page} ${styles.pending}`} data-route-loading>
      <title>{section ? `${section} · ${BRAND.fullName}` : BRAND.fullName}</title>
      <p className={ui.srOnly} role="status">
        {ROUTE_STATES.loading}
      </p>
      {section && pathname !== '/' && (
        <p className={`${ui.introTitle} ${styles.coming}`} aria-hidden="true">
          {section}
        </p>
      )}
    </div>
  )
}

/** A page's ErrorBoundary. It renders inside Layout, so the field and top bar stay put. */
export function LoadError() {
  const error = useRouteError()
  const location = useLocation()
  if (import.meta.env.DEV) console.error(error)

  return (
    <div className={ui.page}>
      <title>{`${ROUTE_STATES.error.title} · ${BRAND.fullName}`}</title>
      <section className={ui.intro} role="alert">
        <h1 className={ui.introTitle} data-fog-clear>
          {ROUTE_STATES.error.title}
        </h1>
        <p className={ui.introLede} data-fog-clear>
          {ROUTE_STATES.error.text}
        </p>
        {/* Navigating to the same URL re-runs its loaders. */}
        <Link className={`${ui.primary} ${styles.retry}`} to={`${location.pathname}${location.search}`} replace data-fog-clear="box">
          {ROUTE_STATES.error.retry}
        </Link>
      </section>
    </div>
  )
}
