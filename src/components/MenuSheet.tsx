import { useEffect, useRef, type CSSProperties } from 'react'
import { Link, useLocation } from 'react-router'
import { BRAND, NAV_ITEMS } from '../content/site'
import { IconButton } from './IconButton'
import { CloseIcon, MenuIcon } from './icons'
import ui from './ui.module.css'
import styles from './MenuSheet.module.css'

/**
 * The menu button and the sheet it opens over the whole screen, listing every page: the main ones
 * large, the pages under each smaller with it. The name and the button that closes it stand exactly
 * where the bar's do. A modal <dialog>, so focus, Escape and the inert page behind come from the
 * browser.
 */
export function MenuSheet() {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { pathname, hash } = useLocation()
  const close = () => dialogRef.current?.close()

  // Picking a page or a section of one (or using back/forward) closes the sheet.
  useEffect(() => {
    dialogRef.current?.close()
  }, [pathname, hash])

  return (
    <>
      <IconButton label="Menu" aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()}>
        <MenuIcon />
      </IconButton>

      <dialog ref={dialogRef} className={styles.sheet} aria-label="All pages" data-fog-ignore data-lenis-prevent>
        <div className={styles.head}>
          <Link className={styles.logo} to="/" onClick={close}>
            <span className={styles.seal} style={{ '--seal': `url(${BRAND.seal})` } as CSSProperties} aria-hidden="true" />
            {BRAND.name}
          </Link>
          <IconButton label="Close menu" onClick={close}>
            <CloseIcon />
          </IconButton>
        </div>

        <nav aria-label="All pages">
          <ul className={styles.list}>
            {NAV_ITEMS.map((item) => (
              <li key={item.to} className={styles.row}>
                <Link to={item.to} className={`${ui.name} ${styles.link}`} aria-current={pathname === item.to ? 'page' : undefined} onClick={close}>
                  {item.label}
                </Link>
                {item.children && (
                  <ul className={styles.under} aria-label={item.label}>
                    {item.children.map((child) => (
                      <li key={child.to}>
                        {/* A section (#offer) isn't the page itself, so only a plain path is current. */}
                        <Link to={child.to} className={styles.link} aria-current={child.to === pathname ? 'page' : undefined} onClick={close}>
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
      </dialog>
    </>
  )
}
