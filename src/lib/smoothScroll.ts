// Smooth scrolling for the public site, with Lenis (lenis.dev). It eases the wheel, and glides the
// page to in-page links and to wherever a page asks to go (scrollPageTo). Touch, keys, the
// scrollbar and find-in-page stay native. Lenis moves the window with window.scrollTo, so
// everything that listens for ordinary scroll events and reads boxes (the hero, the journey, the
// field) works as it would without it, and sticky elements stay sticky. Under reduced motion
// there's no Lenis at all.

import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect, useLayoutEffect } from 'react'
import { useLocation } from 'react-router'
import { reducedMotion } from './useInView'

/** One frame at 60Hz, in ms. */
const FRAME_MS = 1000 / 60
/** A gap between frames longer than this means the loop was idle, not that one frame ran long. */
const IDLE_MS = 100
/** How much of the way to where the wheel has been turned the page moves each 60th of a second. */
const WHEEL_LERP = 0.2
/** How far, in px, a glide's target may move before it's re-aimed, or a glide land off it. */
const SLACK_PX = 2
/** Glides at a target that keeps moving after landing (pictures loading above it) before giving up. */
const TRIES = 3

/** A page opened at a #hash: how long to wait for the place it names, how long to hold it there, and
    what says the person is steering now. */
const OPEN_MS = 10_000
const SETTLE_MS = 1200
const STEERING = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/** Where to scroll: an element (to its top, less its scroll-margin), a spot, or a spot worked out
    again every frame for one that moves. */
export type ScrollTarget = Element | number | (() => number)

interface Glide {
  to: ScrollTarget
  /** Where the page is headed now. */
  aim: number
  tries: number
  /** The in-page link it's for, whose route change belongs to the glide (see useSmoothScroll). */
  anchor?: { pathname: string; hash: string }
}

const page: { lenis: Lenis | null; glide: Glide | null } = { lenis: null, glide: null }

/*
 * One frame loop for everything drawn from the page's position. Lenis moves the page first in each
 * frame, then the `onFrame` callbacks run, so they always see where the page is now rather than
 * where it was a frame ago. It runs only while Lenis is gliding or something is drawing.
 */
const frames = new Set<(time: number) => void>()
const loop = { id: 0, last: -Infinity }

function tick(time: number) {
  loop.id = 0
  const lenis = page.lenis
  if (lenis) {
    // Lenis steps by the time since its last frame. After an idle spell that's the whole spell,
    // and the first step would leap most of the way there, so count it as one frame.
    if (time - loop.last > IDLE_MS) lenis.time = time - FRAME_MS
    lenis.raf(time)
    reaim(lenis)
  }
  loop.last = time
  frames.forEach((frame) => frame(time))
  if (!loop.id && (frames.size > 0 || lenis?.isScrolling === 'smooth')) loop.id = requestAnimationFrame(tick)
}

const startLoop = () => {
  if (!loop.id) loop.id = requestAnimationFrame(tick)
}

/**
 * Runs `frame` every frame, right after the page has scrolled for that frame, so anything drawn
 * from the page's position stays locked to it. Returns the way to stop.
 */
export function onFrame(frame: (time: number) => void) {
  frames.add(frame)
  startLoop()
  return () => {
    frames.delete(frame)
  }
}

/**
 * How far the page is scrolled, CSS px: where Lenis has put it this frame, which needs no read of
 * the page's layout, or the window's own scrollY without Lenis.
 */
export function pageScrollTop(): number {
  return page.lenis ? page.lenis.animatedScroll : window.scrollY
}

/** The scroll that puts `to` at the top of the screen, as scrollIntoView would. */
function aimOf(to: ScrollTarget): number {
  if (typeof to === 'number') return to
  if (typeof to === 'function') return to()
  const margin = Number.parseFloat(getComputedStyle(to).scrollMarginTop) || 0
  const padding = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
  return window.scrollY + to.getBoundingClientRect().top - margin - padding
}

/**
 * Glides the page to `to`. The target is measured now, not when the link was made, and Lenis
 * re-measures the page first, so a page that grew since (pictures, fonts) isn't cut short at its
 * old end.
 */
function glide(lenis: Lenis, to: ScrollTarget, tries: number, anchor?: Glide['anchor']) {
  lenis.dimensions.resize()
  const current: Glide = { to, aim: aimOf(to), tries, anchor }
  page.glide = current
  lenis.scrollTo(current.aim, {
    onComplete: () => {
      if (page.glide !== current) return
      page.glide = null
      // Something above it can still move the target after the last frame; go again if it did.
      const end = document.documentElement.scrollHeight - window.innerHeight
      const off = Math.max(0, Math.min(aimOf(to), end)) - window.scrollY
      if (tries > 1 && Math.abs(off) > SLACK_PX) glide(lenis, to, tries - 1, anchor)
    },
  })
  startLoop()
}

/**
 * Keeps a glide on its target while it moves: a section under a sticky stage, or below pictures
 * still loading, lands where it is when the page gets there, not where it was when the glide set
 * off. Lenis eases toward a new aim from where the page is, so re-aiming doesn't jolt.
 */
function reaim(lenis: Lenis) {
  const current = page.glide
  if (!current) return
  // Stopped, reset, or taken over by a native scroll: it's not ours any more.
  if (lenis.isScrolling !== 'smooth') {
    page.glide = null
    return
  }
  const aim = aimOf(current.to)
  if (Math.abs(aim - current.aim) > SLACK_PX) glide(lenis, current.to, current.tries, current.anchor)
}

/**
 * Moves the page to `to`: a glide with Lenis, or without it (reduced motion) the browser's own
 * scroll, which jumps under reduced motion. `instant` jumps either way, and stops any glide under
 * way so it can't carry the page back off the spot.
 */
export function scrollPageTo(to: ScrollTarget, { instant = false } = {}) {
  if (page.lenis && instant) {
    page.glide = null
    page.lenis.scrollTo(aimOf(to), { immediate: true, force: true })
    return
  }
  if (page.lenis) return glide(page.lenis, to, TRIES)
  const behavior = instant ? 'instant' : reducedMotion() ? 'auto' : 'smooth'
  if (to instanceof Element) to.scrollIntoView({ behavior, block: 'start' })
  else window.scrollTo({ top: aimOf(to), behavior })
}

/** The element a link's #hash names, if there is one (a hash that isn't valid escaping names none). */
function elementFor(hash: string) {
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)))
  } catch {
    return null
  }
}

function mount() {
  if (page.lenis) return
  // Lenis's defaults otherwise: the window scrolls, touch is native.
  const lenis = new Lenis({
    // Wheels ease toward where they've been turned to, closing a fifth of the way each 60th of a
    // second (Lenis's default is a tenth): the page keeps to the wheel within about 80 ms instead of
    // trailing it by 170, while a mouse's notches still glide rather than jump.
    lerp: WHEEL_LERP,
    // The frame loop above drives it, so the page moves before anything drawn from it each frame.
    autoRaf: false,
    // In-page links glide through glide() instead, which follows a target that moves under it.
    anchors: false,
    // Scrollers inside the page (a dropdown's list, a sideways strip) scroll natively until their
    // end, and past it if their overscroll-behavior lets the scroll carry on to the page.
    allowNestedScroll: true,
    // So does everything in a dialog: a wheel over a modal or its backdrop never moves the page.
    prevent: (node) => node.matches('dialog, [role="dialog"]'),
    // A wheel something on the page has already used (the gallery turns it sideways) isn't the page's.
    virtualScroll: ({ event }) => !event.defaultPrevented,
  })
  // A wheel or a touch: the person is steering now. Run the loop for the wheel's glide, and stop
  // re-aiming any glide of ours.
  lenis.on('virtual-scroll', () => {
    page.glide = null
    startLoop()
  })
  page.lenis = lenis
}

function unmount() {
  page.lenis?.destroy()
  page.lenis = null
  page.glide = null
}

/**
 * Lenis on the window for as long as the public layout is up, never under reduced motion (it comes
 * and goes as the setting does). In-page links glide to their target, and a new page starts where
 * the router puts it (its top, or where you were on back and forward) rather than Lenis carrying
 * on toward a spot on the page before.
 */
export function useSmoothScroll() {
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const follow = () => (query.matches ? unmount() : mount())
    follow()
    query.addEventListener('change', follow)

    const onClick = (event: MouseEvent) => {
      const lenis = page.lenis
      if (!lenis || event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element ? event.target.closest('a[href*="#"]') : null
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self')) return
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || !url.hash) return
      const target = elementFor(url.hash)
      if (!target) return
      // The link still goes through: the router (or the browser) updates the address and jumps
      // there, and the glide, already under way, overrides the jump on its next frame.
      glide(lenis, target, TRIES, { pathname: url.pathname, hash: url.hash })
    }
    // Capture, so the glide sets off from where the page is, before the router jumps.
    document.addEventListener('click', onClick, { capture: true })

    return () => {
      query.removeEventListener('change', follow)
      document.removeEventListener('click', onClick, { capture: true })
      unmount()
    }
  }, [])

  // A page opened straight at a #hash (a shared link to /board#roles) loads its data before the place
  // the hash names exists, after the router has looked for it: go there once it does, and stay on it
  // while what's above settles, unless the person has started to scroll or the page came back to
  // where they were on a reload.
  useEffect(() => {
    const { hash } = window.location
    if (!hash) return
    const open = { frame: 0, began: performance.now(), landed: 0 }
    const stop = () => {
      cancelAnimationFrame(open.frame)
      for (const type of STEERING) window.removeEventListener(type, stop)
    }
    const look = (now: number) => {
      const target = elementFor(hash)
      if (target) {
        if (!open.landed && window.scrollY > SLACK_PX) return stop()
        open.landed ||= now
        if (Math.abs(aimOf(target) - window.scrollY) > SLACK_PX) scrollPageTo(target, { instant: true })
      }
      if (open.landed ? now - open.landed > SETTLE_MS : now - open.began > OPEN_MS) return stop()
      open.frame = requestAnimationFrame(look)
    }
    for (const type of STEERING) window.addEventListener(type, stop, { passive: true })
    open.frame = requestAnimationFrame(look)
    return stop
  }, [])

  // The router has just scrolled the new page into place (ScrollRestoration's layout effect runs
  // before this one, its parent's). Stop any glide on the old page there and re-measure, so the
  // next wheel starts from here on this page.
  const location = useLocation()
  useLayoutEffect(() => {
    const lenis = page.lenis
    if (!lenis) return
    const anchor = page.glide?.anchor
    if (anchor && anchor.pathname === location.pathname && anchor.hash === location.hash) return
    page.glide = null
    lenis.reset()
    lenis.dimensions.resize()
  }, [location])
}
