import { useRef, type CSSProperties } from 'react'
import { Link, NavLink } from 'react-router'
import { JOIN_CTA } from '../content/home'
import { BRAND, NAV_ITEMS } from '../content/site'
import { MenuSheet } from './MenuSheet'
import { NavMenu } from './NavMenu'
import { LIQUID } from '../lib/liquidPill'
import { useLiquidPill } from './useLiquidPill'
import ui from './ui.module.css'
import styles from './TopBar.module.css'

/**
 * The bar at the top of every page, in the same place on all of them: the seal and name at the
 * left, the nav pill in the middle, Join at the right. A pill item with pages under it (About,
 * Groups, Resources) opens them as a column of cards under the pill (NavMenu). Where the pill
 * doesn't fit, a menu button beside Join opens a sheet
 * with every page. The bar holds its place as the page scrolls.
 *
 * In the pill one liquid blob marks the page you're on and follows the pointer from item to item
 * (useLiquidPill). It is drawn in a layer of its own under a gooey SVG filter, blurred and then cut
 * off hard, so its edge stays a smooth meniscus as it stretches and gathers; the labels sit above
 * the layer, untouched by the filter.
 */
export function TopBar() {
  const navRef = useRef<HTMLElement>(null)
  useLiquidPill(navRef)
  return (
    <header className={styles.top}>
      <Link className={styles.logo} to="/" data-fog-clear>
        <span className={styles.seal} style={{ '--seal': `url(${BRAND.seal})` } as CSSProperties} aria-hidden="true" />
        {BRAND.name}
      </Link>

      <nav ref={navRef} className={styles.nav} aria-label="Primary">
        <span className={styles.goo} data-pill-layer="" aria-hidden="true">
          <svg className={styles.gooFilter} width="0" height="0" focusable="false">
            <filter id="nav-goo" x="-20%" y="-60%" width="140%" height="220%" colorInterpolationFilters="sRGB">
              <feGaussianBlur in="SourceGraphic" stdDeviation={LIQUID.blur} result="blur" />
              <feColorMatrix in="blur" mode="matrix" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${LIQUID.contrast} -7`} />
            </filter>
          </svg>
          <span className={styles.blob} data-pill-blob="" />
        </span>
        {NAV_ITEMS.filter((item) => item.inPill).map((item) =>
          item.children ? (
            <NavMenu key={item.to} item={item} />
          ) : (
            <NavLink key={item.to} to={item.to} data-pill-item="">
              {item.label}
            </NavLink>
          ),
        )}
      </nav>

      <div className={styles.actions}>
        <Link className={`${ui.primary} ${styles.join}`} to={JOIN_CTA.cta.href}>
          {JOIN_CTA.cta.label}
        </Link>
        <div className={styles.menu}>
          <MenuSheet />
        </div>
      </div>
    </header>
  )
}
