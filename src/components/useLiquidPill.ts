import { useEffect, useRef, type RefObject } from 'react'
import { useLocation } from 'react-router'
import { LIQUID, LiquidPill, type Box } from '../lib/liquidPill'

/** What marks the nav's items, the layer the blob is drawn in, and the blob (TopBar, NavMenu). */
const PILL_ITEM = 'data-pill-item'
const PILL_LAYER = 'data-pill-layer'
const PILL_BLOB = 'data-pill-blob'
/**
 * Where the blob shows, set on the nav every frame (CSS px in its layer, left and right): the
 * labels are filled navy between the two and their own colour outside, so a label inverts exactly
 * where the white blob is under it, a letter at a time. Each label knows its own left (--x).
 */
const PILL_LEFT = '--pill-l'
const PILL_RIGHT = '--pill-r'
const LABEL_X = '--x'
/** A chevron is too small to split: it turns navy (1) when the blob is under its middle. */
const COVER = '--cover'
/** A blob shorter than this, px, is still a drop the filter hides: the labels stay as they are. */
const SHOWS = 20

/**
 * Draws the nav's liquid selection (lib/liquidPill.ts) in `navRef`'s layer: it rests on the current
 * page's item, follows a mouse or pen from item to item, and goes back (or, with no current item,
 * shrinks away) when the pointer leaves. Every frame the nav is told where the blob shows, and the
 * labels are filled navy just there, so every label under the white blob reads dark on it, the ones
 * it passes on its way included, and light again as it leaves. With reduced motion the blob is put
 * in place and fades instead, and the labels turn as it passes half. Keyboard focus moves it at once, as does a resize. Touch, which
 * has no hover, only ever sees it on the current page. With reduced motion it never travels: it is
 * placed and only fades.
 */
export function useLiquidPill(navRef: RefObject<HTMLElement | null>): void {
  const { pathname } = useLocation()
  // Sends it again to where it should be, once it is set up: a new page has a new current item.
  const reaim = useRef<(() => void) | null>(null)

  useEffect(() => reaim.current?.(), [pathname])

  useEffect(() => {
    const nav = navRef.current
    const layer = nav?.querySelector<HTMLElement>(`[${PILL_LAYER}]`)
    const blob = nav?.querySelector<HTMLElement>(`[${PILL_BLOB}]`)
    if (!nav || !layer || !blob) return
    const pill = new LiquidPill()
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const items = () => [...nav.querySelectorAll<HTMLElement>(`[${PILL_ITEM}]`)]
    const current = () => items().find((el) => el.matches('[aria-current="page"]') || el.querySelector('[aria-current="page"], [data-current]'))
    // The item under the pointer and the item with keyboard focus, the running frame and its time, and
    // the chevrons' middles across the layer with whether each was last navy.
    const now = {
      hovered: null as HTMLElement | null,
      focused: null as HTMLElement | null,
      frame: 0,
      last: 0,
      chevrons: [] as { el: HTMLElement; mid: number; on: number }[],
    }

    const boxOf = (el: HTMLElement): Box => {
      const at = layer.getBoundingClientRect()
      const r = el.getBoundingClientRect()
      return { left: r.left - at.left, top: r.top - at.top, right: r.right - at.left, bottom: r.bottom - at.top }
    }

    const draw = () => {
      const { left, top, right, bottom } = pill.box
      blob.style.clipPath = `inset(${top}px ${layer.clientWidth - right}px ${layer.clientHeight - bottom}px ${left}px round 999px)`
      // It comes and goes as a drop the filter shows or hides; only with reduced motion does it fade.
      layer.style.opacity = still.matches ? String(pill.opacity) : '1'
      const shows = still.matches ? pill.opacity >= 0.5 : bottom - top > SHOWS
      // Where its round ends show, at the height of the labels' letters.
      const from = shows ? left + LIQUID.end : -1e4
      const to = shows ? right - LIQUID.end : -1e4
      nav.style.setProperty(PILL_LEFT, `${from.toFixed(2)}px`)
      nav.style.setProperty(PILL_RIGHT, `${to.toFixed(2)}px`)
      for (const chevron of now.chevrons) {
        const on = chevron.mid > from + 1 && chevron.mid < to - 1 ? 1 : 0
        if (on === chevron.on) continue
        chevron.on = on
        chevron.el.style.setProperty(COVER, String(on))
      }
    }

    const run = (time: number) => {
      const dt = now.last ? (time - now.last) / 1000 : 1 / 60
      now.last = time
      const moving = pill.tick(dt)
      draw()
      now.frame = moving ? requestAnimationFrame(run) : 0
      if (!moving) now.last = 0
    }

    // Where it should be: the item under the pointer, else the focused one, else the current page's.
    const aim = (jump = false) => {
      const target = now.hovered ?? now.focused ?? current() ?? null
      const all = items()
      // Every box is read before anything is written, so the page is laid out once.
      const boxes = all.map(boxOf)
      // Each item's label (the item itself, or its first link) and chevron (its button's).
      const labels = all.map((el) => (el.matches('a') ? el : el.querySelector<HTMLElement>('a'))).filter((el) => el !== null)
      const labelX = labels.map((el) => boxOf(el).left)
      const toggles = all.map((el) => el.querySelector<HTMLElement>('button')).filter((el) => el !== null)
      const mids = toggles.map((el) => {
        const icon = el.querySelector<HTMLElement>('svg') ?? el
        const box = boxOf(icon)
        return (box.left + box.right) / 2
      })
      now.chevrons = toggles.map((el, k) => ({ el, mid: mids[k]!, on: now.chevrons.find((c) => c.el === el)?.on ?? -1 }))
      labels.forEach((el, k) => el.style.setProperty(LABEL_X, `${labelX[k]!.toFixed(2)}px`))
      if (all.length) pill.bounds = { left: boxes[0]!.left + LIQUID.grow, right: boxes[all.length - 1]!.right - LIQUID.grow }
      const at = target ? all.indexOf(target) : -1
      pill.aim(at >= 0 ? boxes[at]! : target ? boxOf(target) : null, jump || still.matches)
      if (!now.frame) {
        now.last = 0
        now.frame = requestAnimationFrame(run)
      }
    }

    const itemAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(`[${PILL_ITEM}]`) : null)
    const onOver = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const item = itemAt(event.target)
      if (!item || item === now.hovered) return
      now.hovered = item
      aim()
    }
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !now.hovered) return
      now.hovered = null
      aim()
    }
    const onFocusIn = (event: FocusEvent) => {
      const el = event.target as Element
      if (!el.matches(':focus-visible')) return
      now.focused = itemAt(el)
      if (!now.hovered) aim(true)
    }
    const onFocusOut = (event: FocusEvent) => {
      if (nav.contains(event.relatedTarget as Node | null)) return
      now.focused = null
      if (!now.hovered) aim(true)
    }

    nav.setAttribute('data-liquid', '')
    nav.addEventListener('pointerover', onOver)
    nav.addEventListener('pointerleave', onLeave)
    nav.addEventListener('focusin', onFocusIn)
    nav.addEventListener('focusout', onFocusOut)
    // A new size (a font arriving, the window) moves the items: it follows at once.
    const sizes = new ResizeObserver(() => aim(true))
    sizes.observe(nav)
    aim(true)
    reaim.current = () => aim()

    return () => {
      reaim.current = null
      cancelAnimationFrame(now.frame)
      sizes.disconnect()
      nav.removeEventListener('pointerover', onOver)
      nav.removeEventListener('pointerleave', onLeave)
      nav.removeEventListener('focusin', onFocusIn)
      nav.removeEventListener('focusout', onFocusOut)
      nav.removeAttribute('data-liquid')
      nav.style.removeProperty(PILL_LEFT)
      nav.style.removeProperty(PILL_RIGHT)
      for (const el of nav.querySelectorAll<HTMLElement>('a, button')) {
        el.style.removeProperty(LABEL_X)
        el.style.removeProperty(COVER)
      }
    }
  }, [navRef])
}
