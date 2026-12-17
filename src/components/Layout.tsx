import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Outlet, ScrollRestoration, useLocation, useNavigation } from 'react-router'
import { DitherField, SHAPES, type DitherFieldHandle, type FieldGeometry, type FieldPicture, type Reveal, type ShapeName } from '../dither-field'
import { GROUNDS, groundFor, HOME_TALL, type GroundName } from '../lib/pageGround'
import { pageScrollTop, useSmoothScroll } from '../lib/smoothScroll'
import { reducedMotion } from '../lib/useInView'
import { Footer } from './Footer'
import { ScrollCounter } from './ScrollCounter'
import { TopBar } from './TopBar'
import styles from './Layout.module.css'

const CONTROLS = 'a, button, input, select, textarea, label, summary, [role="button"], [role="tab"]'

/** How long the field dims before it takes the next page's settings (see the CSS for the rise). */
const DIM_MS = 200

/** The drain from the field into harbor: its glyph rows and cell size, and the air between the
    page's intro and where it begins. */
const DRAIN_ROWS = 24
const DRAIN_CELL = 10
const DRAIN_GAP = 12

/**
 * Every page: the dithered field mounted once behind everything, tuned to the page's ground, then
 * the top bar, the page and the footer.
 */
/** Whether a change to the page added or took away elements, not only text. */
const movesElements = (record: MutationRecord) =>
  [...record.addedNodes, ...record.removedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE)

/** Whether a change to the page was inside text the field steps back from (dither-field's data-fog-clear). */
const inClearText = (record: MutationRecord) => record.target instanceof Element && record.target.closest('[data-fog-clear]') !== null

/** Under this width a page's copy is as wide as the screen. */
const NARROW = '(max-width: 640px)'
/** The share of its light a ground keeps there. */
const NARROW_LIGHT = 0.6
/** The landing's picture on a screen taller than it is wide (see pageGround's HOME_TALL). */
const { query: TALL, span: TALL_SPAN } = HOME_TALL
/** On a tall screen the dawn round the ask (shapes.ts) is shown from the middle of its width, not
    the swell's off-centre part, so its opening stays round the words, its sides just in view. */
const DAWN_TALL_SPAN = [0.12, 0.88] as const

function useMedia(media: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(media).matches)
  useEffect(() => {
    const query = window.matchMedia(media)
    const sync = () => setMatches(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [media])
  return matches
}

export function Layout() {
  const fieldRef = useRef<DitherFieldHandle>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const target = groundFor(pathname).name
  // The ground the field is showing. It trails the route by a beat: the field dims, swaps its
  // settings while it can't be seen (a new grain rebuilds its grid), then comes back up.
  const [trailing, setTrailing] = useState<GroundName>(target)
  // Under reduced motion there's no dim: the field takes the new page's settings at once.
  const shown = reducedMotion() ? target : trailing
  const dimmed = shown !== target
  const ground = GROUNDS[shown]
  // A page can ask for another shape for a stretch of it (the landing does, for its last word).
  const [pageShape, setPageShape] = useState<ShapeName | null>(null)
  const shape = useShapePreview() ?? pageShape
  // On a narrow screen the copy runs the whole width, so no side of the field is clear of it:
  // every ground but the landing's turns its light down.
  const narrow = useMedia(NARROW)
  const tall = useMedia(TALL)
  const field = useMemo(() => {
    const base = shape ? { ...ground.field, shape } : ground.field
    if (shown === 'home') return tall ? { ...base, span: base.shape === 'dawn' ? DAWN_TALL_SPAN : TALL_SPAN } : base
    // The about page's copy stands in the empty sky over its picture, so it keeps its light too,
    // and its ask ends on the same dawn.
    if (shown === 'about') return tall && base.shape === 'dawn' ? { ...base, span: DAWN_TALL_SPAN } : base
    return narrow ? { ...base, light: base.light * NARROW_LIGHT } : base
  }, [ground.field, shape, narrow, tall, shown])
  const outlet = useMemo<LayoutOutlet>(
    () => ({
      setFieldShape: setPageShape,
      setFieldReveal: (reveal) => fieldRef.current?.setReveal(reveal),
      setFieldPicture: (picture) => fieldRef.current?.setPicture(picture) ?? false,
      watchFieldGeometry: (listener) => fieldRef.current?.watchGeometry(listener) ?? (() => {}),
      readFieldPixels: (done) => fieldRef.current?.readPixels(done) ?? false,
    }),
    [],
  )
  useSmoothScroll()
  // Moving to a page that loads data keeps the old page up until the data lands; a line along
  // the top says the click registered.
  const navigating = useNavigation().state === 'loading'

  useEffect(() => {
    if (trailing === target) return
    const timer = window.setTimeout(() => setTrailing(target), reducedMotion() ? 0 : DIM_MS)
    return () => window.clearTimeout(timer)
  }, [trailing, target])

  // A click splashes the field and a move draws its trail, which is right on open ground but noisy
  // on a button. The field skips pointer-downs inside [data-fog-ignore], so mark whichever control
  // was pressed before the field's own (bubbling) listener reads the event.
  useEffect(() => {
    const markControl = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return
      event.target.closest(CONTROLS)?.setAttribute('data-fog-ignore', '')
    }
    // The trail too: moves over a control never reach the field's window listener. Entering one
    // tells the field the pointer left, so moving off it again starts a fresh trail instead of
    // drawing a streak from where the pointer went in.
    let overControl = false
    const holdTrail = (event: PointerEvent) => {
      const over = event.target instanceof Element && event.target.closest(CONTROLS) !== null
      if (over && !overControl) window.dispatchEvent(new PointerEvent('pointerout', { relatedTarget: null }))
      overControl = over
      if (over) event.stopPropagation()
    }
    window.addEventListener('pointerdown', markControl, { capture: true, passive: true })
    window.addEventListener('pointermove', holdTrail, { capture: true, passive: true })
    return () => {
      window.removeEventListener('pointerdown', markControl, { capture: true })
      window.removeEventListener('pointermove', holdTrail, { capture: true })
    }
  }, [])

  // The harbor starts under the page's intro, so the drain into it never runs over the title or
  // lede. Measured, not a fixed height: intros wrap to different lengths on every page and width.
  const groundRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const shell = shellRef.current
    const groundEl = groundRef.current
    if (!shell || !groundEl) return
    const watch: { intro: Element | null; frame: number } = { intro: null, frame: 0 }
    const place = () => {
      watch.frame = 0
      const found = shell.querySelector('[data-ground-after]')
      if (found !== watch.intro) {
        if (watch.intro) sizes.unobserve(watch.intro)
        if (found) sizes.observe(found)
        watch.intro = found
      }
      if (!found) {
        groundEl.style.removeProperty('--ground-top')
        return
      }
      const end = found.getBoundingClientRect().bottom - shell.getBoundingClientRect().top
      groundEl.style.setProperty('--ground-top', `${Math.round(end + DRAIN_GAP + DRAIN_ROWS * DRAIN_CELL)}px`)
    }
    const schedule = () => {
      if (!watch.frame) watch.frame = requestAnimationFrame(place)
    }
    const sizes = new ResizeObserver(schedule)
    const mounts = new MutationObserver((records) => {
      if (records.some(movesElements)) schedule()
    })
    mounts.observe(shell, { childList: true, subtree: true })
    sizes.observe(shell)
    place()
    return () => {
      cancelAnimationFrame(watch.frame)
      sizes.disconnect()
      mounts.disconnect()
    }
  }, [])

  // The field re-measures marked text on scroll and resize, but not when a new page or a
  // form's thank-you state mounts new text. Tell it whenever the content changes.
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    const pending = { frame: 0 }
    const observer = new MutationObserver((records) => {
      // Letters rewritten in place (a line decoding every frame) move no marked text, unless it
      // is marked text.
      if (pending.frame || !records.some((record) => movesElements(record) || inClearText(record))) return
      pending.frame = requestAnimationFrame(() => {
        pending.frame = 0
        fieldRef.current?.refreshClearMask()
      })
    })
    observer.observe(shell, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(pending.frame)
    }
  }, [])

  return (
    <>
      <div className={styles.fieldLight} data-dimmed={dimmed || undefined}>
        <DitherField ref={fieldRef} settings={field} scrollTop={pageScrollTop} className={styles.field} />
      </div>
      <div
        ref={shellRef}
        className={styles.shell}
        data-ground={shown}
        style={{ '--drain-h': `${DRAIN_GAP + DRAIN_ROWS * DRAIN_CELL}px` } as CSSProperties}
      >
        {/* Below the intro the field goes out into solid harbor (see pageGround): this layer's top
            edge is the field's floor, and the field dims down to it by itself. */}
        <div
          ref={groundRef}
          className={styles.ground}
          data-reach={GROUNDS[target].reach}
          data-field-floor={GROUNDS[target].reach === 'top' || undefined}
          aria-hidden="true"
        />
        <span className={styles.progress} data-active={navigating || undefined} aria-hidden="true" />
        <TopBar />
        <main className={styles.main}>
          <Outlet context={outlet} />
        </main>
        {/* A page that ends on the field's own dawn (the landing, About) has the ask as its last
            screen, so its footer is only the links at that screen's foot, with no horizon. */}
        <Footer watchFieldGeometry={outlet.watchFieldGeometry} simple={GROUNDS[groundFor(pathname).name].reach === 'full'} />
      </div>
      <ScrollRestoration />
      <ScrollCounter />
    </>
  )
}

/** What Layout hands its pages (read with useOutletContext). */
export interface LayoutOutlet {
  /** Show the field in another shape, or null for the page's own. Reset it when leaving. */
  setFieldShape: (shape: ShapeName | null) => void
  /** Draw only part of the field, out from a point on screen, or null for all of it. Reset it when leaving. */
  setFieldReveal: (reveal: Reveal | null) => void
  /**
   * Hand the field's cells over to a picture of light, bending the field's own to meet it, or null
   * for none (dither-field's FieldPicture). Whether the field can; where it can't, print it
   * yourself. Reset it when leaving.
   */
  setFieldPicture: (picture: FieldPicture | null) => boolean
  /**
   * Call `listener` with the field's size and density now, if it has drawn, and whenever they
   * change: what a page prints on the field with (PrintLayer.setField), so its cells are the
   * field's on any screen. Returns a function to stop.
   */
  watchFieldGeometry: (listener: (geometry: FieldGeometry) => void) => () => void
  /** The field's pixels as last drawn, where it draws on the CPU (DitherFieldHandle's readPixels); whether it can. */
  readFieldPixels: (done: (pixels: Uint8Array, geometry: FieldGeometry) => void) => boolean
}

/** In development, `?shape=ripple` (any name in SHAPES) shows that shape on every page. */
function useShapePreview(): ShapeName | null {
  const { search } = useLocation()
  if (!import.meta.env.DEV) return null
  const name = new URLSearchParams(search).get('shape')
  return SHAPES.find((shape) => shape === name) ?? null
}
