// Scroll-in reveals for a whole page section: put the hook's ref on a wrapper, `motion.reveal` on
// its class, and `data-reveal` on anything inside that should settle in as it comes up the screen.
// Nothing is hidden until this has run and is watching: without scripts, without
// IntersectionObserver or under reduced motion the wrapper is never armed, so everything just shows.

import { useLayoutEffect, useRef } from 'react'
import { reducedMotion } from '../../lib/useInView'

/** A part waiting to settle in. */
const PENDING = '[data-reveal]:not([data-shown])'

export function useReveal<T extends HTMLElement>(rootMargin = '0px 0px -8% 0px') {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    const root = ref.current
    if (!root || typeof IntersectionObserver === 'undefined' || reducedMotion()) return

    const show = (node: Element) => node.setAttribute('data-shown', '')
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          show(entry.target)
          observer.unobserve(entry.target)
        }
      },
      { rootMargin },
    )
    // Each part is looked at once: whether it's already been scrolled past is a read of the page's
    // layout, too dear to make again every time anything under the root changes.
    const watched = new WeakSet<Element>()
    const watch = (from: Element) => {
      const nodes = from.matches(PENDING) ? [from] : from.querySelectorAll(PENDING)
      nodes.forEach((node) => {
        if (watched.has(node)) return
        watched.add(node)
        // Already scrolled past (a restored scroll position): no reason to make it wait.
        if (node.getBoundingClientRect().bottom < 0) show(node)
        else observer.observe(node)
      })
    }

    watch(root)
    root.setAttribute('data-armed', '')
    // Parts that mount later (an RSVP form opening, new data) are watched too. Only what's been
    // added is looked through: words that rewrite their own letters every frame add no parts.
    const mutations = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node instanceof Element) watch(node)
    })
    mutations.observe(root, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      mutations.disconnect()
      root.removeAttribute('data-armed')
    }
  }, [rootMargin])

  return ref
}
