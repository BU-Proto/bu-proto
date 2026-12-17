import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { navItemHolds, type NavItem } from '../content/site'
import styles from './NavMenu.module.css'

/** How long the panel waits after the pointer leaves before it closes, so a slightly crooked path
 * from the trigger down to a link doesn't drop it. */
const CLOSE_DELAY = 180

/**
 * The pill's menus open one at a time. A menu that opens while another is still open (the pointer
 * crossing from one to the next before the first has closed) tells the others, and the one that
 * was open goes at once: the new one takes its place without either playing its motion.
 */
const menus = new EventTarget()
let shown: string | null = null

/** The small chevron at the end of a card, pointing on to the page it opens. */
function Onward() {
  return (
    <svg className={styles.onward} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M4.75 2.75 8 6 4.75 9.25" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * A pill item with pages under it. Its name is a link to its own page, like the pill's other
 * links; beside it a chevron button opens its menu, a column of cards hanging from the pill: a
 * large card with a few words, a link and a picture (the item's `feature`), then a card for each
 * page under it. With a mouse the menu opens on hover over either and closes shortly after the
 * pointer leaves. Clicking the chevron or ArrowDown/ArrowUp on either opens it; the arrow keys,
 * Home and End move through the cards' links, Tab moves on as usual, and Escape, a click outside
 * or focus leaving it closes it. Not a role="menu": these are links.
 *
 * The column takes the pill's material and lines up with one of its ends, as wide as most of it:
 * under the right end, as in the design it follows, unless the item stands left of where that
 * column would start (About, the first), when it hangs from the left end instead, so a menu is
 * always under its own item.
 */
export function NavMenu({ item }: { item: NavItem }) {
  const { pathname, key } = useLocation()
  // Open only at the location it was opened at, so picking a page (or going back) closes it.
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === key
  // Whether the last opening came from the keyboard, which opens it at once, without its motion.
  const byKey = useRef(false)
  const setOpen = (next: boolean, fromKey = false) => {
    byKey.current = fromKey
    setOpenAt(next ? key : null)
  }
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const id = useId()
  const current = navItemHolds(item, pathname)
  const feature = item.feature
  // A picture that doesn't load leaves the card its words, as if it had none. It keeps the address
  // that failed, so a different picture gets its own try.
  const [broken, setBroken] = useState<string | null>(null)
  const links = () => [...(listRef.current?.querySelectorAll<HTMLAnchorElement>('a') ?? [])]
  // Whether a mouse is over it, so a click on the trigger while hovering doesn't shut what the
  // hover just opened. Touch and pens fire no hover, so they open and close with a tap as before.
  const hovering = useRef(false)
  const closeTimer = useRef<number | undefined>(undefined)
  const cancelClose = () => window.clearTimeout(closeTimer.current)

  useEffect(() => cancelClose, [])

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenAt(null)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  // Before the open panel is first painted: which end of the pill it hangs from, and whether it
  // comes in with its motion or at once (from the keyboard, or in place of another menu).
  useLayoutEffect(() => {
    const panel = panelRef.current
    const root = rootRef.current
    const pill = root?.parentElement
    if (!open || !panel || !root || !pill) return
    // In place of another menu it skips its entrance only: once it's shown, it leaves as usual.
    // Opened from the keyboard, it closes at once too. Set before the measure below, which gives
    // the panel its first style and so decides whether its entrance runs.
    const swap = shown !== null && shown !== id
    panel.toggleAttribute('data-instant', byKey.current || swap)
    const shownFrame = swap && !byKey.current ? requestAnimationFrame(() => panel.removeAttribute('data-instant')) : 0
    const column = panel.offsetWidth
    const end = root.getBoundingClientRect().left >= pill.getBoundingClientRect().right - column - 1
    panel.dataset.side = end ? 'end' : 'start'
    shown = id
    menus.dispatchEvent(new CustomEvent('open', { detail: id }))
    return () => {
      cancelAnimationFrame(shownFrame)
      if (shown === id) shown = null
    }
  }, [open, id])

  // Another menu opening shuts this one at once, without its exit.
  useEffect(() => {
    const onOpen = (event: Event) => {
      if ((event as CustomEvent<string>).detail === id) return
      cancelClose()
      panelRef.current?.setAttribute('data-instant', '')
      setOpenAt(null)
    }
    menus.addEventListener('open', onOpen)
    return () => menus.removeEventListener('open', onOpen)
  }, [id])

  const focusLink = (which: 'first' | 'last') => {
    // The panel is hidden until the open state renders, so wait a frame before focusing in it.
    requestAnimationFrame(() => {
      const all = links()
      all[which === 'first' ? 0 : all.length - 1]?.focus()
    })
  }

  const onButtonKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    setOpen(true, true)
    focusLink(event.key === 'ArrowDown' ? 'first' : 'last')
  }

  const onListKey = (event: KeyboardEvent) => {
    const all = links()
    const at = all.indexOf(document.activeElement as HTMLAnchorElement)
    const go = (index: number) => {
      event.preventDefault()
      all[(index + all.length) % all.length]?.focus()
    }
    if (event.key === 'ArrowDown') go(at + 1)
    else if (event.key === 'ArrowUp') go(at - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(all.length - 1)
  }

  // A section of a page is never the page itself, so only a plain path is current.
  const here = (to: string) => {
    const [path, anchor] = to.split('#')
    return !anchor && path === pathname ? 'page' : undefined
  }

  return (
    <div
      ref={rootRef}
      className={styles.root}
      // An item of the bar's pill, for its liquid selection (useLiquidPill).
      data-pill-item=""
      onPointerEnter={(event) => {
        if (event.pointerType !== 'mouse') return
        hovering.current = true
        cancelClose()
        if (!open) setOpen(true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'mouse') return
        hovering.current = false
        cancelClose()
        closeTimer.current = window.setTimeout(() => {
          // Keyboard focus inside keeps it open; only the pointer leaving closes it.
          if (!rootRef.current?.contains(document.activeElement) || document.activeElement === buttonRef.current) setOpenAt(null)
        }, CLOSE_DELAY)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        event.stopPropagation()
        setOpen(false)
        buttonRef.current?.focus()
      }}
      onBlur={(event) => {
        // Tabbing past the last link (or back before the button) closes it.
        if (open && !rootRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      <div className={styles.trigger} data-open={open || undefined} data-current={current || undefined}>
        <Link
          className={styles.label}
          to={item.to}
          aria-current={pathname === item.to ? 'page' : undefined}
          onClick={() => setOpen(false)}
          onKeyDown={onButtonKey}
        >
          {item.label}
          {current && <span className={styles.srOnly}>, current section</span>}
        </Link>
        <button
          ref={buttonRef}
          type="button"
          className={styles.toggle}
          aria-label={`More in ${item.label}`}
          aria-expanded={open}
          aria-controls={id}
          // A mouse click while hovering keeps it open; a keyboard click (detail 0) or a tap toggles.
          onClick={(event) => setOpen(event.detail > 0 && hovering.current ? true : !open, event.detail === 0)}
          onKeyDown={onButtonKey}
        >
          <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
            <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <div ref={panelRef} id={id} className={styles.panel} hidden={!open} data-fog-ignore>
        {/* On a screen too short for it the column scrolls, under the wheel itself, not the page's
            smooth scroll. */}
        <ul ref={listRef} className={styles.list} onKeyDown={onListKey} data-lenis-prevent>
          {feature && (
            <li>
              <Link
                className={`${styles.card} ${styles.feature}`}
                to={feature.to}
                aria-current={here(feature.to)}
                aria-describedby={`${id}-eyebrow`}
                // Following a link always makes a new location, but close at once anyway, so the
                // panel doesn't linger while a page with a loader fetches.
                onClick={() => setOpen(false)}
              >
                <span className={styles.words}>
                  {/* Read out after the link's name, as its description. */}
                  <span id={`${id}-eyebrow`} className={styles.eyebrow} aria-hidden="true">
                    {feature.eyebrow}
                  </span>
                  <span className={styles.foot}>
                    <span className={styles.name}>{feature.label}</span>
                    <Onward />
                  </span>
                </span>
                {feature.image && feature.image !== broken && (
                  <img
                    className={styles.art}
                    src={feature.image}
                    alt=""
                    width={224}
                    height={216}
                    decoding="async"
                    fetchPriority="low"
                    onError={() => setBroken(feature.image ?? null)}
                  />
                )}
              </Link>
            </li>
          )}
          {item.children?.map((child, index) => (
            <li key={child.to}>
              <Link
                className={`${styles.card} ${styles.row}`}
                to={child.to}
                aria-current={here(child.to)}
                aria-describedby={child.line ? `${id}-line-${index}` : undefined}
                onClick={() => setOpen(false)}
              >
                <span className={styles.words}>
                  <span className={styles.name}>{child.label}</span>
                  {/* Read out after the link's name, as its description. */}
                  {child.line && (
                    <span id={`${id}-line-${index}`} className={styles.line} aria-hidden="true">
                      {child.line}
                    </span>
                  )}
                </span>
                <Onward />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
