import { useEffect, type RefObject } from 'react'
import { SEMESTER } from '../content/home'
import { printDpr, printGrainPx } from '../lib/coverPrint'
import { holdAt, lightFor, namedAt, paintSemester, stillSemester, travel, viewAt, weekAt, type SemesterLight, type SemesterWeeks, type Traveller } from '../lib/semester'
import { semesterPrinter } from '../lib/semesterGl'
import { scrollPageTo } from '../lib/smoothScroll'
import { reducedMotion } from '../lib/useInView'

const HOLD = {
  /** How much of a screen before it is held the light sets off, so it isn't waiting when it settles. */
  early: 0.12,
  /** How much of a screen the page goes on, letting go of it, before the words have gone out. */
  gone: 0.09,
  /** How fast the weather picks up as the light moves, and how slowly it comes to rest, a second. */
  wake: 3,
  rest: 0.9,
  /** The pointer's light: its reach as a share of the screen's height, how much, and how fast it follows. */
  hand: { reach: 0.17, strength: 0.34, follow: 5 },
} as const

/**
 * Drives the semester (components/Semester): reads how far the page is through the hold, eases the
 * light along to that week, and prints it. It draws while the light or the weather is moving and
 * the section is on screen, and at rest nothing runs. A fast flick only sets where the light is
 * going; it gets there at its own pace (lib/semester's travel).
 *
 * Under reduced motion, and where there is no GPU, the picture is printed once: the whole semester,
 * the light all the way along it.
 */
export function useSemester(sectionRef: RefObject<HTMLElement | null>, semester: SemesterWeeks, weekSaid: (week: number) => string) {
  useEffect(() => {
    const section = sectionRef.current
    const stage = section?.querySelector<HTMLElement>('[data-stage]')
    const canvas = section?.querySelector('canvas')
    const target = canvas?.getContext('2d')
    const slider = section?.querySelector('input')
    const here = section?.querySelector<HTMLElement>('[data-here]')
    const reach = section?.querySelector<HTMLElement>('[data-reach]')
    if (!section || !stage || !canvas || !target || !slider || !here || !reach) return
    const beats = [...section.querySelectorAll<HTMLElement>('[data-beat]')]
    const still = reducedMotion()

    const size = { width: 0, height: 0, dpr: 1 }
    const at: Traveller = { week: 0, speed: 0 }
    const hand = { x: 0, y: 0, toX: 0, toY: 0, strength: 0, to: 0 }
    const weather = { seconds: 0, pace: 0 }
    const now = { frame: 0, time: 0, onScreen: false, placed: false, named: -1, week: 0 }
    const print = { light: null as SemesterLight | null, printer: still ? null : semesterPrinter() }

    const travelled = () => {
      const box = section.getBoundingClientRect()
      const early = HOLD.early * size.height
      return { top: box.top, early, length: Math.max(1, box.height - size.height + early) }
    }
    const holdNow = () => {
      const { top, early, length } = travelled()
      return Math.min(1, Math.max(0, (early - top) / length))
    }
    /** Where the page is when the light is going to a week. */
    const scrollFor = (week: number) => {
      const { top, early, length } = travelled()
      return window.scrollY + top - early + holdAt(week) * length
    }

    const printStill = () => {
      const { width, height, dpr } = size
      const light = lightFor(width, height)
      paintSemester(light, { semester, week: semester.demo, view: viewAt(semester.demo, width, true), shape: width / height, seconds: 0 })
      const cells = stillSemester(light, canvas.width, canvas.height, printGrainPx(dpr))
      target.putImageData(new ImageData(cells, canvas.width, canvas.height), 0, 0)
    }

    /** The words and the mark under the light, for where it is now. */
    const say = (view: { from: number; across: number }) => {
      const named = namedAt(at.week)
      if (named !== now.named) {
        now.named = named
        beats.forEach((beat) => beat.toggleAttribute('data-on', Number(beat.dataset.beat) === named))
      }
      const week = Math.min(semester.weeks, Math.max(1, Math.round(at.week)))
      if (week !== now.week) {
        now.week = week
        here.textContent = SEMESTER.week(week)
        slider.value = String(week)
        slider.setAttribute('aria-valuetext', weekSaid(week))
      }
      here.style.transform = `translate3d(${(((at.week - view.from) / view.across) * size.width).toFixed(1)}px, 0, 0)`
      here.toggleAttribute('data-on', at.week > 0.4)
    }

    const draw = (time: number) => {
      now.frame = 0
      if (!now.onScreen || document.hidden || size.width < 1) {
        now.time = 0
        return
      }
      const dt = now.time ? Math.min(0.1, (time - now.time) / 1000) : 1 / 60
      now.time = time
      const to = weekAt(holdNow())
      // First seen part of the way through (a reload, the way back up the page): there already.
      if (!now.placed) at.week = to
      now.placed = true
      travel(at, to, dt)
      const going = Math.abs(to - at.week) > 0.002 || Math.abs(at.speed) > 0.004
      if (!going) Object.assign(at, { week: to, speed: 0 })

      hand.strength += (hand.to - hand.strength) * (1 - Math.exp(-dt * 3))
      hand.x += (hand.toX - hand.x) * (1 - Math.exp(-dt * HOLD.hand.follow))
      hand.y += (hand.toY - hand.y) * (1 - Math.exp(-dt * HOLD.hand.follow))
      const handGoing = Math.abs(hand.to - hand.strength) > 0.005 || (hand.to > 0 && Math.hypot(hand.toX - hand.x, hand.toY - hand.y) > 0.5)

      const wind = going || handGoing ? 1 : 0
      weather.pace += (wind - weather.pace) * (1 - Math.exp(-dt * (wind ? HOLD.wake : HOLD.rest)))
      if (!wind && weather.pace < 0.02) weather.pace = 0
      weather.seconds += dt * weather.pace

      const view = viewAt(at.week, size.width)
      say(view)
      const left = size.height - section.getBoundingClientRect().bottom
      stage.style.setProperty('--gone', Math.min(1, Math.max(0, left / (size.height * HOLD.gone))).toFixed(3))
      if (print.printer) {
        const light = (print.light ??= lightFor(size.width, size.height))
        paintSemester(light, { semester, week: at.week, view, shape: size.width / size.height, seconds: weather.seconds })
        const drew = print.printer.draw(target, {
          light,
          grainPx: printGrainPx(size.dpr),
          seconds: weather.seconds,
          hand: { x: hand.x * size.dpr, y: hand.y * size.dpr, reach: HOLD.hand.reach * size.height * size.dpr, strength: HOLD.hand.strength * hand.strength },
        })
        if (!drew) {
          print.printer = null
          printStill()
        }
      }
      if (going || handGoing || weather.pace > 0) ask()
      else now.time = 0
    }

    const ask = () => {
      if (!now.frame) now.frame = requestAnimationFrame(draw)
    }

    const measure = () => {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      const dpr = printDpr(window.devicePixelRatio)
      if (width < 1 || height < 1 || (width === size.width && height === size.height && dpr === size.dpr)) return
      Object.assign(size, { width, height, dpr })
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      print.light = null
      if (still || !print.printer) printStill()
      if (still) return
      // Setting its size cleared it: put the picture back before the screen is next painted.
      cancelAnimationFrame(now.frame)
      draw(performance.now())
    }
    const sizes = new ResizeObserver(measure)
    sizes.observe(canvas)
    const screen = new IntersectionObserver(
      ([entry]) => {
        now.onScreen = entry?.isIntersecting ?? false
        if (!now.onScreen || still) return
        measure()
        ask()
      },
      { rootMargin: '10% 0px' },
    )
    screen.observe(section)
    if (still) {
      return () => {
        sizes.disconnect()
        screen.disconnect()
      }
    }

    // Going to a week: the page moves there and the light follows it, so there is one place it can be.
    const go = (week: number, instant: boolean) => scrollPageTo(scrollFor(Math.min(semester.weeks, Math.max(0.6, week))), { instant })
    const keyed = () => {
      const week = Number(slider.value)
      slider.setAttribute('aria-valuetext', weekSaid(week))
      now.week = week
      go(week, false)
    }

    // A press goes to the week under it, and a drag takes the light along. Where the screen only
    // shows a stretch of the semester a finger pulls the picture along instead. Up and down is
    // always the page's (touch-action in the stylesheet).
    const drag = { id: -1, from: 0, week: 0, moved: false }
    const weekUnder = (x: number) => {
      const view = viewAt(at.week, size.width)
      return view.from + (x / size.width) * view.across
    }
    const pulls = () => viewAt(0, size.width).across < semester.weeks
    const press = (event: PointerEvent) => {
      if (event.button !== 0) return
      Object.assign(drag, { id: event.pointerId, from: event.clientX, week: weekAt(holdNow()), moved: false })
    }
    const follow = (event: PointerEvent) => {
      const box = stage.getBoundingClientRect()
      if (event.pointerType === 'mouse') {
        hand.toX = event.clientX - box.left
        hand.toY = event.clientY - box.top
        if (hand.strength < 0.02) Object.assign(hand, { x: hand.toX, y: hand.toY })
        hand.to = 1
        ask()
      }
      if (event.pointerId !== drag.id) return
      if (!drag.moved && Math.abs(event.clientX - drag.from) < 6) return
      if (!drag.moved) reach.setPointerCapture(event.pointerId)
      drag.moved = true
      go(pulls() ? drag.week - ((event.clientX - drag.from) / size.width) * viewAt(0, size.width).across : weekUnder(event.clientX - box.left), true)
    }
    const lift = (event: PointerEvent) => {
      if (event.pointerId !== drag.id) return
      if (!drag.moved && event.type === 'pointerup') go(Math.round(weekUnder(event.clientX - stage.getBoundingClientRect().left)), false)
      drag.id = -1
    }
    const leave = () => {
      hand.to = 0
      ask()
    }
    // The fund's link is in the page even while its beat isn't named: bring that beat up with it.
    const focus = (event: FocusEvent) => {
      const beat = event.target instanceof Element && event.target.matches(':focus-visible') ? event.target.closest<HTMLElement>('[data-beat]') : null
      if (beat && !beat.hasAttribute('data-on')) go(semester.trips[0] ?? 1, false)
    }
    const shown = () => {
      if (!document.hidden) ask()
    }
    window.addEventListener('scroll', ask, { passive: true })
    document.addEventListener('visibilitychange', shown)
    slider.addEventListener('input', keyed)
    section.addEventListener('focusin', focus)
    stage.addEventListener('pointermove', follow)
    stage.addEventListener('pointerleave', leave)
    reach.addEventListener('pointerdown', press)
    reach.addEventListener('pointerup', lift)
    reach.addEventListener('pointercancel', lift)

    return () => {
      cancelAnimationFrame(now.frame)
      sizes.disconnect()
      screen.disconnect()
      print.printer?.release()
      window.removeEventListener('scroll', ask)
      document.removeEventListener('visibilitychange', shown)
      slider.removeEventListener('input', keyed)
      section.removeEventListener('focusin', focus)
      stage.removeEventListener('pointermove', follow)
      stage.removeEventListener('pointerleave', leave)
      reach.removeEventListener('pointerdown', press)
      reach.removeEventListener('pointerup', lift)
      reach.removeEventListener('pointercancel', lift)
    }
  }, [sectionRef, semester, weekSaid])
}
