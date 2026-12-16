// Which way the landing's first screen turns into the cover (lib/pixelGlobe's TRANSITIONS), for
// comparing them. A reader sees the default; the picker that lets one choose shows on the dev
// server and wherever the address names one (`?transition=a`), and only there. The choice is kept
// in the address and in localStorage, and the landing reads it every frame, so a change shows at
// once, without a reload.

import { DEFAULT_TRANSITION, transitionOf, type Transition } from './pixelGlobe.ts'

const KEY = 'proto:transition'

let chosen: Transition | null = null
const listeners = new Set<(transition: Transition) => void>()

const queried = () => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('transition'))

const stored = () => {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}

/** Whether the picker shows: on the dev server, or where the address asks for a transition. */
export const pickerShown = () => Boolean(import.meta.env?.DEV) || queried() !== null

/**
 * The transition the landing shows: the one the address names, or (where the picker shows) the
 * last one chosen, or the default.
 */
export function transitionNow(): Transition {
  if (chosen) return chosen
  if (typeof window === 'undefined') return DEFAULT_TRANSITION
  chosen = transitionOf(queried()) ?? (pickerShown() ? transitionOf(stored()) : null) ?? DEFAULT_TRANSITION
  return chosen
}

/** Choose a transition: kept, written into the address if it names one, and shown at once. */
export function chooseTransition(transition: Transition) {
  chosen = transition
  try {
    window.localStorage.setItem(KEY, transition)
  } catch {
    // Private windows may refuse: the choice still holds for this visit.
  }
  if (queried() !== null) {
    const url = new URL(window.location.href)
    url.searchParams.set('transition', transition)
    window.history.replaceState(window.history.state, '', url)
  }
  for (const listener of listeners) listener(transition)
}

/** Be told when the transition is changed; returns a way to stop. */
export function onTransition(listener: (transition: Transition) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
