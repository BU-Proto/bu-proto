import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { JOIN_RING } from '../content/home'
import { formatDay } from '../lib/dates'
import { eventPath } from '../lib/paths'
import { RING, aimAt, cardAspect, drag, frontOf, place, press, release, startSpin, step, type Hold, type RingPhoto } from '../lib/photoRing'
import { onFrame } from '../lib/smoothScroll'
import ui from './ui.module.css'
import styles from './PhotoRing.module.css'

/** A photo that has loaded, with the shape it came in. */
interface Shown extends RingPhoto {
  aspect: number
}

/** The far half stacks from here up, under the ask's words (20); the near half from FRONT up, over them. */
const BACK_Z = 1
const FRONT_Z = 21

/** What the photos' own handlers reach into the ring with, once it's turning. */
interface Controls {
  focus: (i: number, card: HTMLElement) => void
  leave: (to: EventTarget | null) => void
  key: (i: number, event: KeyboardEvent) => void
}

/**
 * The photos from past nights, turning slowly round the ask (see lib/photoRing). It sits behind the
 * ask's words as a stage of its own, with no stacking of its own, so the far photos pass under the
 * heading and the near ones over it; the ask's button stays over all of them.
 *
 * Drag it, or throw it; on a phone a sideways swipe turns it and an upward one scrolls the page. Tab
 * reaches the photo at the front, and the arrow keys bring its neighbours round. Each photo opens
 * the night it's from. With reduced motion it doesn't drift: it moves only when it's moved.
 *
 * The photos load once the ring is a screen and a half away. If fewer than RING.min of them load,
 * `onEmpty` hands the ask back its plain layout (keep it the same function from one render to the next).
 */
export function PhotoRing({ photos, onEmpty }: { photos: readonly RingPhoto[]; onEmpty: () => void }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLAnchorElement | null)[]>([])
  const controls = useRef<Controls | null>(null)
  const hint = useId()
  const [near, setNear] = useState(false)
  const [shown, setShown] = useState<Shown[] | null>(null)

  // Near enough to load: a screen and a half before it comes up.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || near) return
    const watch = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setNear(true), {
      rootMargin: '150% 0px',
    })
    watch.observe(stage)
    return () => watch.disconnect()
  }, [near])

  // Each photo once, through the browser's cache: its shape read here, the same file drawn below.
  useEffect(() => {
    if (!near) return
    const job = { live: true }
    const load = (photo: RingPhoto) =>
      new Promise<Shown | null>((resolve) => {
        const img = new Image()
        img.decoding = 'async'
        img.onload = () => resolve({ ...photo, aspect: cardAspect(img.naturalWidth, img.naturalHeight) })
        img.onerror = () => resolve(null)
        img.src = photo.src
      })
    void Promise.all(photos.map(load)).then((all) => {
      if (!job.live) return
      const ok = all.filter((photo): photo is Shown => photo !== null)
      if (ok.length < RING.min) onEmpty()
      else setShown(ok)
    })
    return () => {
      job.live = false
    }
  }, [near, photos, onEmpty])

  // The ring itself: placed before the first paint, so it never shows unplaced.
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage || !shown) return
    const n = shown.length
    const all = cards.current.slice(0, n).filter((card): card is HTMLAnchorElement => card !== null)
    if (all.length !== n) return
    const spin = startSpin()
    const size = { w: stage.clientWidth, h: stage.clientHeight }
    const drawn = all.map(() => ({ blur: -1, z: -1 }))
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const run = {
      visible: false,
      keyboard: false,
      keyed: false,
      hold: null as Hold | null,
      pointer: -1,
      stop: null as (() => void) | null,
      last: 0,
      front: -1,
      /** A drag just ended: the click it ends in is the drag's, not the photo's. */
      dragged: false,
    }

    const draw = () => {
      const placed = all.map((_, i) => place(i, n, spin.theta, size.w, size.h))
      const order = placed.map((_, i) => i).sort((a, b) => placed[a].depth - placed[b].depth)
      order.forEach((i, rank) => {
        const at = placed[i]
        const card = all[i]
        const was = drawn[i]
        card.style.transform = `translate(${at.x.toFixed(2)}px, ${at.y.toFixed(2)}px) translate(-50%, -50%) scale(${at.scale.toFixed(4)})`
        card.style.opacity = at.opacity.toFixed(3)
        // Blur in half pixels, so a photo isn't redrawn soft every frame for a change nobody sees.
        const blur = Math.round(at.blur * 2) / 2
        if (blur !== was.blur) card.style.filter = blur > 0 ? `blur(${blur}px)` : ''
        const z = (at.front ? FRONT_Z : BACK_Z) + rank
        if (z !== was.z) card.style.zIndex = String(z)
        was.blur = blur
        was.z = z
      })
      // Tab comes in at whichever photo is at the front, until the keyboard is in the ring.
      const front = frontOf(n, spin.theta)
      if (!run.keyboard && front !== run.front) {
        all.forEach((card, i) => (card.tabIndex = i === front ? 0 : -1))
        run.front = front
      }
    }

    const still = () => reduce.matches || run.keyboard
    const frame = (time: number) => {
      const dt = run.last ? (time - run.last) / 1000 : 0
      run.last = time
      const rest = run.hold ? false : step(spin, dt, still())
      draw()
      if (rest) sleep()
    }
    const wake = () => {
      if (run.stop || !run.visible || document.hidden) return
      run.last = 0
      run.stop = onFrame(frame)
    }
    const sleep = () => {
      run.stop?.()
      run.stop = null
    }

    // It turns only while it's on screen and the tab is showing, and picks up where it left off.
    const seen = new IntersectionObserver((entries) => {
      run.visible = entries.some((entry) => entry.isIntersecting)
      if (run.visible) wake()
      else sleep()
    })
    seen.observe(stage)
    const shownTab = () => (document.hidden ? sleep() : wake())
    document.addEventListener('visibilitychange', shownTab)
    reduce.addEventListener('change', wake)
    const sizes = new ResizeObserver(() => {
      size.w = stage.clientWidth
      size.h = stage.clientHeight
      draw()
    })
    sizes.observe(stage)

    // The rest of a press is heard on the window: Layout holds pointer moves back from anything
    // inside a link (see its holdTrail), and every photo is one.
    const listen = (on: boolean) => {
      for (const [type, handler] of [
        ['pointermove', move],
        ['pointerup', up],
        ['pointercancel', up],
      ] as const) {
        if (on) window.addEventListener(type, handler, true)
        else window.removeEventListener(type, handler, true)
      }
    }
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return
      run.dragged = false
      run.hold = press(spin, event.clientX, event.timeStamp)
      run.pointer = event.pointerId
      listen(true)
      wake()
    }
    const move = (event: PointerEvent) => {
      const hold = run.hold
      if (!hold || event.pointerId !== run.pointer) return
      const was = hold.dragging
      if (!drag(spin, hold, event.clientX, event.timeStamp, size.w * RING.wide)) return
      if (!was) {
        // Held from here on even past the stage's edge; a pointer already gone can't be, and needn't.
        try {
          stage.setPointerCapture(event.pointerId)
        } catch {
          // Nothing to hold.
        }
        stage.dataset.dragging = ''
        run.dragged = true
      }
    }
    const up = (event: PointerEvent) => {
      if (!run.hold || event.pointerId !== run.pointer) return
      release(spin, run.hold, event.timeStamp)
      run.hold = null
      listen(false)
      delete stage.dataset.dragging
      wake()
    }
    const click = (event: MouseEvent) => {
      if (!run.dragged) return
      run.dragged = false
      event.preventDefault()
      event.stopPropagation()
    }
    stage.addEventListener('pointerdown', down)
    stage.addEventListener('click', click, true)

    controls.current = {
      // A photo reached from the keyboard comes round to the front, and the ring holds still for
      // it. A press with the mouse focuses a photo too, but that's a click, not a turn.
      focus: (i, card) => {
        if (!run.keyed && !card.matches(':focus-visible')) return
        run.keyed = false
        run.keyboard = true
        all.forEach((other, j) => (other.tabIndex = j === i ? 0 : -1))
        spin.aim = aimAt(i, n, spin.theta)
        wake()
      },
      leave: (to) => {
        if (to instanceof Node && stage.contains(to)) return
        run.keyboard = false
        run.front = -1
        wake()
      },
      key: (i, event) => {
        const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
        if (!by) return
        event.preventDefault()
        // The next photo to the right comes round as the ring turns left, and it drifts on that way.
        spin.dir = by > 0 ? -1 : 1
        run.keyed = true
        all[(i + by + n) % n].focus({ preventScroll: true })
      },
    }

    draw()
    return () => {
      sleep()
      controls.current = null
      seen.disconnect()
      sizes.disconnect()
      document.removeEventListener('visibilitychange', shownTab)
      reduce.removeEventListener('change', wake)
      listen(false)
      stage.removeEventListener('pointerdown', down)
      stage.removeEventListener('click', click, true)
    }
  }, [shown])

  return (
    <div ref={stageRef} className={styles.stage} role="group" aria-label={JOIN_RING.label} aria-describedby={hint}>
      <p id={hint} className={ui.srOnly}>
        {JOIN_RING.keys}
      </p>
      {shown?.map((photo, i) => (
        <Link
          key={photo.src}
          ref={(card) => {
            cards.current[i] = card
          }}
          to={eventPath(photo.event)}
          className={styles.card}
          style={{ '--aspect': photo.aspect } as CSSProperties}
          draggable={false}
          onFocus={(event) => controls.current?.focus(i, event.currentTarget)}
          onBlur={(event) => controls.current?.leave(event.relatedTarget)}
          onKeyDown={(event) => controls.current?.key(i, event)}
        >
          <img src={photo.src} alt={`${photo.event.title}, ${formatDay(photo.event.date)}`} draggable={false} decoding="async" />
        </Link>
      ))}
    </div>
  )
}
