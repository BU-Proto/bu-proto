import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link, useOutletContext } from 'react-router'
import type { IdeaCopy, Night } from '../content/home'
import type { FieldPicture } from '../dither-field'
import { createPrintLayer, type LightImage } from '../dither-field/printLayer'
import { buildAt, buildPicture, BUILT, builtNothing, paintBuild } from '../lib/buildLight'
import { fitIdea, ideaState } from '../lib/idea'
import { pageScrollTop, scrollPageTo } from '../lib/smoothScroll'
import { IdeaField } from './IdeaField'
import type { LayoutOutlet } from './Layout'
import styles from './NightsScene.module.css'

/** Screens of scroll: the question alone, its going and its line settling into the sum, each thing as it's added, and the total. */
const ASK = 0.4
const TRAVEL = 1
const HOLD = 1
const TOTAL = 0.85
/** What comes between the question and the sum, one thing after another, as shares of that scroll:
    the question goes, what it opens onto is named, and only then does its line come up under the name. */
const PARTS = { question: [0, 0.32], title: [0.35, 0.56], idea: [0.6, 1] } as const
/** The words of a thing, as shares of its own scroll: its line comes as its part of the building
    begins, what it is under that, and that gives way just before the next one's line comes there. */
const WORDS = { line: [0.02, 0.2], note: [0.12, 0.28], away: [0.9, 0.98], rule: [0.04, 0.5] } as const
/** How far into a thing's own scroll the page goes to show it: its words all in and its part of the building nearly whole. */
const SHOWN = 0.88
/** How long the way back to a line of the sum takes, ms: one line, and each further. Slow enough to see it go. */
const GLIDE = { one: 900, more: 180 } as const
/** Where the scene is laid out whole and not held: when motion is to be reduced, and on a screen too short to hold it. */
const STILL = '(prefers-reduced-motion: reduce), (max-height: 500px)'

/** The dawn at the page's end: where it comes up from, and how much of the ask is up the screen by the time it's whole. */
const DAWN_SOURCE = { x: 0.5, y: 1 } as const
const DAWN_RISE = 0.8
/** How far the building's first small shape has come on beside the question, and how much of the rest an idea this many letters long brings. The scroll to the sum brings what's left. */
const BEGUN = { asking: 0.35, typed: 0.6, letters: 26 } as const
/** The share of a screen the question has to come down by for the building to be out: while the
    page above is still on the screen, the field under it is night. */
const CLEAR_OF_HERO = 0.16

/** While the question comes up the screen it rides this near the scene's own top (CSS px), so it
    follows close on the page above, and eases down into the middle over the last of this share of a screen. */
const CLOSE_ON = { top: 28, over: 0.7 } as const

/** How long, in ms, the scene takes to close most of the way on the scroll, the small shape on what's typed, and the light on what it should be: only enough that a wheel's steps don't show. */
const FOLLOW = { scroll: 95, typed: 420, light: 160 } as const
/** The most of the scene that goes by in a second, in screens, however fast the page is flicked: past it the building glides to where the page is. */
const FASTEST = 3.2
/** How near, in screens, counts as there. */
const NEAR = 0.0004

/** The versions given to the building's pictures, well clear of the hero's, so the field never takes one for the other. */
const versions = { last: 1_000_000 }

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (from: number, to: number, v: number) => {
  const t = clamp01((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}
/** How much of the way to go in `dt` ms, for something that closes most of it in `ms`. */
const follow = (dt: number, ms: number) => 1 - Math.exp(-dt / ms)

const lettersIn = (text: string) => text.replaceAll(' ', '').length

/** A line a letter to a part, each letter's count from the first as `--k`, so it can go a whole letter at a time, as the hero's does. */
function spelt(text: string) {
  let k = 0
  return text.split(' ').map((word, w) => (
    <Fragment key={w}>
      {w > 0 && ' '}
      <span className={styles.word}>
        {[...word].map((letter, i) => (
          <span key={i} className={styles.letter} style={{ '--k': k++ } as CSSProperties}>
            {letter}
          </span>
        ))}
      </span>
    </Fragment>
  ))
}

/** Widths of text in ems, set as the sum is, from a canvas of its own: no layout is read for it. */
function createMeasure() {
  const kept: { ink: CanvasRenderingContext2D | null | undefined } = { ink: undefined }
  return (text: string) => {
    if (kept.ink === undefined) {
      kept.ink = document.createElement('canvas').getContext('2d')
      if (kept.ink) kept.ink.font = `400 100px ${getComputedStyle(document.documentElement).getPropertyValue('--font-print') || 'sans-serif'}`
    }
    return (kept.ink ? kept.ink.measureText(text).width / 100 : text.length * 0.5) - text.length * 0.015
  }
}
const measureText = createMeasure()

/** Prints the building on a canvas of the scene's own, in the field's cells. */
function createPrinter(canvas: HTMLCanvasElement) {
  const kept: { layer: ReturnType<typeof createPrintLayer> | null } = { layer: null }
  const ink = canvas.getContext('2d')
  return {
    print(image: LightImage, width: number, height: number) {
      if (!ink || width < 1 || height < 1) return
      const layer = (kept.layer ??= createPrintLayer())
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      layer.resize(width, height, dpr)
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
      }
      layer.draw(ink, image)
    },
    clear() {
      ink?.clearRect(0, 0, canvas.width, canvas.height)
    },
    destroy() {
      this.clear()
      kept.layer?.destroy()
      kept.layer = null
    },
  }
}

/** The finished building, once, in the box the stylesheet gives it where nothing is held: the part of a screen it would stand in. */
function printFinished(printer: ReturnType<typeof createPrinter>, canvas: HTMLCanvasElement) {
  const { clientWidth: width, clientHeight: height } = canvas
  if (!width || !height) return
  const tall = window.innerWidth <= 640
  const screen = tall ? { width, height: width * 2.16 } : { width: (height * 16) / 9, height }
  const image = buildPicture(screen.width, screen.height)
  paintBuild(image, BUILT, screen.width, screen.height, 1)
  image.x += width - screen.width
  image.y += height - screen.height
  printer.print(image, width, height)
}

interface NightsSceneProps {
  title: string
  /** The sum's first line with nothing typed, and its last, what it adds up to. */
  start: string
  total: string
  nights: readonly Night[]
  /** The question the scene opens on, and the idea typed in answer, which the page keeps. */
  ask: IdeaCopy
  idea: string
  onIdea: (idea: string) => void
  /** The harbor band after the scene: halfway down it, out of sight, the field turns to its dawn for the ask. */
  closingRef: RefObject<HTMLElement | null>
  /** The ask at the page's end: as it comes up the screen, the dawn comes up from the screen's foot. */
  askRef: RefObject<HTMLElement | null>
}

/**
 * What do you want to build, and what you get here, on one held screen on the live field. It opens
 * on the question, set huge, with a line to type an idea straight into, and beside it one small lit
 * shape, a few slabs shifted off each other: every letter typed brings it on a little. As the page
 * scrolls on the question goes a letter at a time; once it has gone the part it opens onto is named,
 * where every section of the page has its title; and then the line itself, whatever is in it, comes
 * up under the title as the first of a sum. The page then scrolls through a hold for each thing
 * Proto adds, and one for the total. As each is added its line joins the sum, what it is and when is
 * said straight under it, and that same shape grows (lib/buildLight): its foot into a podium, its
 * levels up out of each other, its lights on from the ground up, and for the total the whole of it
 * in the dawn. What it has become is the real building build nights are held in.
 *
 * A line of the sum that's in is also the way back to it: pressed, the page glides to where that
 * line is being added, and the building goes back down on the way, since it only follows the scroll.
 * The idea's own line can be typed in where it's the one showing, and is a way back after that.
 *
 * The title stays where it is from then on, and the sum under it, half its size: a line joins below
 * those there and moves none of them. As the page lets go of it all, it goes out under the top bar
 * and never runs through the name there.
 *
 * All of it, the building and the words, is worked out from one number: how far through the scene
 * the page is, followed closely enough that a wheel's steps don't show and no more. So a little
 * scroll is a little more building, stopping stops it, and going back takes it down the same way;
 * and a line of the sum can't come late for its part. Only a flick is held to a pace (FASTEST), so
 * the building glides through what it passed.
 *
 * The page above has the field until the scene has come up the screen, and the building is held out
 * until then. Where the field can't take a picture (it draws on the CPU) the scene prints it on a
 * canvas of its own. After the scene the field is left as it is until the harbor below covers the
 * screen, where it turns to its dawn, and the dawn comes up from the foot of the screen as the ask
 * at the page's end arrives. Under reduced motion nothing is held and the field is left alone: the
 * question and its line, then the sum, whole, on harbor, each thing with what it is under it, and
 * the finished building beside it.
 */
export function NightsScene({ title, start, total, nights, ask, idea, onIdea, closingRef, askRef }: NightsSceneProps) {
  const { setFieldShape, setFieldReveal, setFieldPicture } = useOutletContext<LayoutOutlet>()
  const ref = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const askingRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const blockRef = useRef<HTMLDivElement>(null)
  const printRef = useRef<HTMLCanvasElement>(null)
  const [still, setStill] = useState(() => typeof window === 'undefined' || window.matchMedia(STILL).matches)
  useEffect(() => {
    const query = window.matchMedia(STILL)
    const sync = () => setStill(query.matches)
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  /** The line the sum is on: -1 before any, the things in turn, then the total. */
  const [at, setAt] = useState(-1)
  /** Whether the idea's line has settled into the sum. */
  const [settled, setSettled] = useState(false)
  /** One hold for each thing, and one for the total. */
  const lines = nights.length + 1
  const screens = ASK + TRAVEL + nights.length * HOLD + TOTAL

  /** The room the idea has in the sum: its width in ems of a line, and the rows it may stand. */
  const [room, setRoom] = useState({ width: 12, rows: 1.45 })
  const fit = useCallback((text: string) => fitIdea(text, measureText, room.width, room.rows), [room])

  /** The idea as the scroll's loop reads it, and how to have the loop look at the page again. */
  const live = useRef({ letters: 0, look: () => {} })
  useLayoutEffect(() => {
    live.current.letters = idea.trim().length
    live.current.look()
  }, [idea, room, still])

  useEffect(() => {
    const scene = ref.current
    const stage = stageRef.current
    const asking = askingRef.current
    const slot = slotRef.current
    const field = fieldRef.current
    const block = blockRef.current
    const canvas = printRef.current
    if (!scene || !stage || !asking || !slot || !field || !block || !canvas) return
    const terms = [...block.querySelectorAll<HTMLElement>('[data-term]')]
    const notes = [...block.querySelectorAll<HTMLElement>('[data-note]')]
    const start = terms[0]!.querySelector<HTMLElement>('[data-idea]')!
    const questionLetters = lettersIn(ask.question)

    // Where everything is, read only when it may have changed, so a scroll is a sum and not a
    // read of the layout: the scene and what follows it down the page, and the question's line and
    // the sum's first on the stage.
    const page = {
      top: 0,
      unit: 0,
      closing: Infinity,
      ask: Infinity,
      /** How far down the stage the question's words start. */
      question: 0,
      vw: 0,
      vh: 0,
      from: { x: 0, y: 0, scale: 1 },
      to: { x: 0, y: 0 },
      stale: true,
    }
    // The building: how far along it is, and the picture of it the field prints.
    const light = {
      form: builtNothing(),
      field: null as FieldPicture | null,
      /** Whether the field has taken the picture, and whether it's on the scene's own canvas instead. */
      takes: false,
      own: false,
      /** The screen the picture was made for. */
      vw: 0,
      vh: 0,
      /** The shape the field has been given, under the picture: undefined is the page's own, untouched. */
      shape: undefined as 'eclipse' | 'dawn' | null | undefined,
    }
    const printer = createPrinter(canvas)
    const shapeField = (shape: 'eclipse' | 'dawn' | null) => {
      if (light.shape === shape) return
      light.shape = shape
      setFieldShape(shape)
    }
    /** Takes the picture off the field, or off the scene's own canvas. */
    const takeDown = () => {
      if (light.field) setFieldPicture(null)
      if (light.own) printer.clear()
      light.field = null
      light.takes = false
      light.own = false
    }
    /** Lets go of the field: no picture over it, and its own shape again. */
    const letGo = () => {
      takeDown()
      if (light.shape !== undefined) setFieldShape(null)
      light.shape = undefined
    }
    // What's on the screen, each part on its way to where the scroll has it.
    const now = {
      frame: 0,
      time: 0,
      scroll: Number.NaN,
      /** How far through the scene, in screens of it: the one number everything below comes from. */
      through: Number.NaN,
      typed: Number.NaN,
      /** What the building was last painted for. */
      painted: '',
      line: -1,
      light: 0,
      settled: false,
      /** Frames left to say again what's shown of the field (see below). */
      assert: 0,
      reveal: undefined as string | undefined,
      out: -1,
      titled: -1,
      gone: -1,
      put: '',
      /** The words as they were last set, a line at a time. */
      words: [] as string[],
    }

    const measure = () => {
      page.stale = false
      page.vw = window.innerWidth
      page.vh = window.innerHeight
      page.top = scene.getBoundingClientRect().top + window.scrollY
      // A screen of the track the stylesheet gives the scene (its height less the held screen's),
      // so the two always agree and a phone's toolbar coming and going can't change it.
      page.unit = (scene.offsetHeight - stage.offsetHeight) / screens
      const closing = closingRef.current?.getBoundingClientRect()
      page.closing = closing ? closing.top + window.scrollY + closing.height / 2 : Infinity
      const end = askRef.current?.getBoundingClientRect()
      page.ask = end ? end.top + window.scrollY : Infinity
      if (still) return printFinished(printer, canvas)

      const term = Number.parseFloat(getComputedStyle(terms[0]!).fontSize)
      // Layout offsets, not boxes on the screen, so nothing under way is measured. A note stands
      // straight under its own line.
      notes.forEach((note, k) => {
        const own = terms[k + 1]!
        note.style.setProperty('--y', `${own.offsetTop + own.offsetHeight + term * 0.36}px`)
      })
      page.to = { x: block.offsetLeft + start.offsetLeft, y: block.offsetTop + start.offsetTop }
      const scale = slot.offsetWidth / start.offsetWidth
      page.from = { x: asking.offsetLeft + slot.offsetLeft, y: asking.offsetTop + slot.offsetTop + slot.offsetHeight - field.offsetHeight * scale, scale }
      page.question = asking.offsetTop + (asking.firstElementChild as HTMLElement).offsetTop
      const rows = page.vw <= 640 ? 2.2 : 1.45
      const width = Math.floor((start.offsetWidth / term - 0.3) * 20) / 20
      setRoom((was) => (was.width === width && was.rows === rows ? was : { width, rows }))
    }

    const run = (time: number) => {
      now.frame = 0
      if (page.stale) measure()
      const scroll = pageScrollTop()
      const first = Number.isNaN(now.scroll)
      const dt = first ? 16 : Math.min(64, Math.max(1, time - now.time))
      now.time = time
      const moved = first ? 0 : Math.abs(scroll - now.scroll)
      now.scroll = scroll
      const y = scroll - page.top
      const dawn = page.closing - scroll < page.vh / 2

      // Nothing held: the field keeps the page's own picture over the sum, then its dawn.
      if (still) return shapeField(dawn ? 'dawn' : null)

      // Nothing is the scene's until it's within a screen of coming up: the page above has the
      // field, so hand its picture back once on the way up and touch nothing more. The page above
      // is still on the screen then, holding the field down to its night itself (the landing's
      // hero), so what's shown of the field is left as it is.
      const above = y < -page.vh && !dawn
      let busy = false

      const snap = first || above
      const close = (value: number, to: number, ms: number, near: number) => {
        if (snap || Number.isNaN(value) || Math.abs(to - value) < near) return to
        busy = true
        return value + (to - value) * follow(dt, ms)
      }
      const was = now.through
      now.through = close(was, Math.max(0, Math.min(screens, y / page.unit)), FOLLOW.scroll, NEAR)
      if (!snap) {
        const most = (FASTEST * dt) / 1000
        now.through = Math.max(was - most, Math.min(was + most, now.through))
      }
      // From the question to the sum, and then how many lines of the sum there are, the last one's part of the way.
      const travel = clamp01((now.through - ASK) / TRAVEL)
      const past = now.through - ASK - TRAVEL
      const along = Math.max(0, past <= nights.length * HOLD ? past / HOLD : nights.length + Math.min(1, (past - nights.length * HOLD) / TOTAL))

      // The words keep to it: each line of the sum, and what it is under it.
      for (let k = 0; k < lines; k++) {
        const own = along - k
        const here = smooth(...WORDS.line, own)
        const last = k === lines - 1
        const lit = last ? 1 : 1 - smooth(1, 1.2, own)
        const note = last ? 0 : smooth(...WORDS.note, own) * (1 - smooth(...WORDS.away, own))
        const say = `${here.toFixed(3)},${lit.toFixed(3)},${note.toFixed(3)}${last ? `,${smooth(...WORDS.rule, own).toFixed(3)}` : ''}`
        if (say === now.words[k]) continue
        now.words[k] = say
        const term = terms[k + 1]!
        term.style.setProperty('--in', here.toFixed(3))
        term.style.setProperty('--lit', lit.toFixed(3))
        if (last) term.style.setProperty('--ruled', smooth(...WORDS.rule, own).toFixed(3))
        else notes[k]!.style.setProperty('--on', note.toFixed(3))
      }
      const line = along < WORDS.line[0] ? -1 : Math.min(lines - 1, Math.floor(along))
      if (line !== now.line) setAt((now.line = line))

      const t = smooth(...PARTS.idea, travel)
      const lift = y < 0 ? Math.max(0, page.question - CLOSE_ON.top) * smooth(0, CLOSE_ON.over, -y / page.vh) : 0
      const x = page.from.x + (page.to.x - page.from.x) * t
      const down = page.from.y + (page.to.y - page.from.y) * t - lift
      const scale = page.from.scale + (1 - page.from.scale) * t
      const put = `${x.toFixed(2)},${down.toFixed(2)},${scale.toFixed(4)},${lift.toFixed(1)},${travel.toFixed(3)}`
      if (put !== now.put) {
        now.put = put
        field.style.transform = `translate(${x.toFixed(2)}px, ${down.toFixed(2)}px) scale(${scale.toFixed(4)})`
        field.style.setProperty('--settled', t.toFixed(3))
        asking.style.transform = lift > 0 ? `translateY(${(-lift).toFixed(1)}px)` : ''
        asking.style.setProperty('--hint', String(clamp01(1 - travel * 5)))
      }
      const out = Math.round(smooth(...PARTS.question, travel) * questionLetters)
      if (out !== now.out) {
        now.out = out
        asking.style.setProperty('--out', String(out))
      }
      const titled = Math.round(smooth(...PARTS.title, travel) * 1000) / 1000
      if (titled !== now.titled) {
        now.titled = titled
        block.style.setProperty('--titled', String(titled))
      }
      const settles = travel > PARTS.idea[0]
      if (settles !== now.settled) setSettled((now.settled = settles))

      // As the page lets go, the sum goes out under the top bar, a little before it reaches it.
      const gone = Math.round(Math.min(stage.offsetHeight, Math.max(0, y - screens * page.unit)))
      if (gone !== now.gone) {
        now.gone = gone
        stage.toggleAttribute('data-leaving', gone > 0)
        stage.style.setProperty('--gone', `${gone}px`)
      }

      if (above) {
        letGo()
        now.reveal = undefined
        now.light = 0
        return busy ? schedule() : undefined
      }

      // How much of the field is up, and out from where: all of it, with the building's picture over it.
      let level = 1
      let source: { x: number; y: number } = DAWN_SOURCE
      if (dawn) {
        // The dawn takes over, and gives way, under the harbor, unseen. It rises with the ask:
        // nothing of it while the ask is still under the screen, all of it by the time the ask has
        // most of the screen.
        takeDown()
        shapeField('dawn')
        level = smooth(0, DAWN_RISE, (scroll + page.vh - page.ask) / page.vh)
      } else {
        // What's typed brings the small shape on some of the way, and the scroll to the sum the rest.
        now.typed = close(now.typed, clamp01(live.current.letters / BEGUN.letters), FOLLOW.typed, 0.002)
        const asked = BEGUN.asking + (1 - BEGUN.asking) * BEGUN.typed * now.typed
        buildAt(along, asked + (1 - asked) * clamp01(now.through / (ASK + TRAVEL)), light.form)
        // Held out by the scroll itself while the page above still has any of the screen.
        const before = now.light
        const out = clamp01(1 + y / (CLEAR_OF_HERO * page.vh))
        now.light = Math.min(out, close(now.light, out, FOLLOW.light, 0.002))
        const fresh = !light.field || light.vw !== page.vw || light.vh !== page.vh
        if (fresh) {
          light.field = { image: buildPicture(page.vw, page.vh), version: ++versions.last, mix: 1, bend: null }
          light.vw = page.vw
          light.vh = page.vh
        }
        // Painted only as it changes: at rest it's a picture that stands.
        const picture = light.field!
        const look = Object.values(light.form).map((v) => v.toFixed(4)).join()
        const changed = fresh || look !== now.painted || before !== now.light
        if (changed) {
          now.painted = look
          paintBuild(picture.image, light.form, page.vw, page.vh, now.light)
          picture.version = ++versions.last
        }
        if (changed || !light.takes) {
          light.takes = setFieldPicture(picture)
          if (!light.takes && document.documentElement.hasAttribute('data-field-cpu')) {
            // The field here can't take it: it's printed over the field, which keeps to its night.
            if (changed || !light.own) printer.print(picture.image, page.vw, page.vh)
            light.own = true
          } else if (!light.takes) busy = true
        }
        // Under the picture the field has a shape that keeps still, so nothing is painted for nobody.
        shapeField('eclipse')
        if (!light.takes) level = 0
      }

      // Only when it changes, so the field isn't asked to redraw for a scroll that changed nothing.
      const reveal = level >= 0.999 ? null : { level, x: page.vw * source.x, y: page.vh * source.y }
      const key = reveal ? `${reveal.level.toFixed(4)},${Math.round(reveal.x)},${Math.round(reveal.y)}` : ''
      // The page above lets go of the field a frame or two after it leaves the screen, which is as
      // the scene comes up into its place: through there, say what's shown of the field again for
      // a few frames after each scroll, so the last word on it is the scene's.
      if (moved > 0 && !dawn && y < page.vh / 2) now.assert = 24
      if ((dawn || !light.takes || y >= 0) && (key !== now.reveal || now.assert > 0)) {
        now.reveal = key
        setFieldReveal(reveal)
      }
      if (now.assert > 0) now.assert--
      if (busy || now.assert > 0 || moved > 0) schedule()
    }

    const schedule = () => {
      if (!now.frame) now.frame = requestAnimationFrame(run)
    }
    const remeasure = () => {
      page.stale = true
      schedule()
    }
    live.current.look = remeasure
    const sizes = new ResizeObserver(remeasure)
    // The page above can grow (fonts, data) without any of the others changing size.
    for (const el of [scene, block, slot, field, canvas, closingRef.current, askRef.current, document.body]) if (el) sizes.observe(el)
    run(performance.now())
    // Coming to rest is a change too: the loop runs on until the page is still.
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', remeasure)
    const held = live.current
    return () => {
      held.look = () => {}
      cancelAnimationFrame(now.frame)
      sizes.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', remeasure)
      field.removeAttribute('style')
      block.removeAttribute('style')
      for (const el of [...terms, ...notes]) for (const name of ['--in', '--lit', '--ruled', '--on', '--y']) el.style.removeProperty(name)
      asking.removeAttribute('style')
      letGo()
      printer.destroy()
      setFieldReveal(null)
    }
  }, [still, nights, lines, screens, ask, closingRef, askRef, setFieldShape, setFieldReveal, setFieldPicture])

  /** The thing being added now, whose note can be used: none before the first, or once the sum is whole. */
  const on = still || at >= nights.length ? null : at

  /** Where on the page a line of the sum is all in: the idea's (-1) as it settles, a thing's well into its hold, the total's at the end. */
  const spotOf = (line: number) => {
    const scene = ref.current!
    const unit = (scene.offsetHeight - stageRef.current!.offsetHeight) / screens
    const into = line < 0 ? 0 : line < nights.length ? (line + SHOWN) * HOLD : nights.length * HOLD + TOTAL
    return scene.getBoundingClientRect().top + window.scrollY + (ASK + TRAVEL + into) * unit
  }

  /** Takes the page to a line of the sum: a glide, at its own pace and the visitor's the moment they scroll, or at once. */
  const goTo = (line: number, instant = false) => {
    if (!ref.current || !stageRef.current) return
    if (still) {
      // Laid out whole, the sum is all there: a thing's own words are what there is to go to.
      const note = ref.current.querySelectorAll<HTMLElement>('[data-note]')[line]
      const to = note ?? blockRef.current
      if (to) scrollPageTo(window.scrollY + to.getBoundingClientRect().top - window.innerHeight * 0.2, { instant: true })
      return
    }
    const end = spotOf(line)
    if (instant || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return scrollPageTo(end, { instant: true })
    const from = window.scrollY
    const began = performance.now()
    const takes = GLIDE.one + GLIDE.more * Math.max(0, Math.abs(line - at) - 1)
    // A spot that moves, which the page's own scrolling follows: so a wheel or a touch takes over as from any glide of its.
    scrollPageTo(() => {
      // From a little way in, so there's somewhere to set off to.
      const t = clamp01((performance.now() - began + 90) / takes)
      return from + (end - from) * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))
    })
  }

  const field = (
    <div className={styles.field}>
      <IdeaField
        ref={fieldRef}
        value={idea}
        onChange={onIdea}
        examples={ask.examples}
        rest={start}
        settled={settled && !still}
        lit={at < 0}
        passed={at >= 0 && !still}
        still={still}
        fit={fit}
        onDone={() => goTo(0)}
        labelledBy="idea-question"
        describedBy="idea-hint"
      />
    </div>
  )

  return (
    <section
      ref={ref}
      className={styles.scene}
      data-still={still || undefined}
      data-field-cover={still ? '' : undefined}
      style={{ '--screens': screens } as CSSProperties}
      aria-labelledby="nights"
    >
      <div ref={stageRef} className={styles.stage}>
        {/* The question, huge, and where its line lies under it. The line itself is over both the
            question and the sum, since it goes from the one to the other. */}
        <div ref={askingRef} className={styles.ask}>
          <h2 id="idea-question" className={styles.question} aria-label={ask.question}>
            <span aria-hidden="true">{spelt(ask.question)}</span>
          </h2>
          <div ref={slotRef} className={styles.slot}>
            {still && field}
          </div>
          <p id="idea-hint" className={styles.hint}>
            {idea.trim() ? ask.typed : ask.hint}
          </p>
        </div>
        {!still && field}
        {/* The building, where the field can't print it: while nothing is held, and where it draws on the CPU. */}
        <canvas ref={printRef} className={styles.print} aria-hidden="true" />

        <div ref={blockRef} className={styles.block}>
          <h2 id="nights" className={styles.title}>
            {title}
          </h2>

          {/* The sum, read out as one line of words and signs. Each line that's in is the way back
              to it, and the notes' links go on from there. Each thing's own words are in its
              note below. Its first line is drawn by the field over it, and is here to be read out
              and to keep its place. */}
          <ol className={styles.sum}>
            <li className={`${styles.term} ${styles.idea}`} data-term="" data-typed={idea.trim() ? '' : undefined}>
              <span className={styles.sign} aria-hidden="true" />
              <button
                type="button"
                className={styles.step}
                data-idea=""
                style={{ '--fit': fit(idea.trim() ? idea : start) } as CSSProperties}
                aria-label={idea.trim() ? `${start}: ${idea.trim()}` : start}
                aria-current={!still && at < 0 && settled ? 'step' : undefined}
                disabled={!still && at < 0}
                onClick={() => goTo(-1)}
              >
                {idea.trim() ? `${idea}​` : start}
              </button>
            </li>
            {nights.map((night, index) => (
              <li key={night.what} className={styles.term} data-term="" data-hue={night.hue}>
                <span className={styles.sign}>+</span>
                <button type="button" className={styles.step} aria-current={on === index ? 'step' : undefined} disabled={!still && at < index} onClick={() => goTo(index)}>
                  {night.what}
                </button>
              </li>
            ))}
            <li className={`${styles.term} ${styles.total}`} data-term="">
              <span className={styles.sign}>=</span>
              <button type="button" className={styles.step} aria-current={!still && at >= nights.length ? 'step' : undefined} disabled={!still && at < nights.length} onClick={() => goTo(nights.length)}>
                {total}
              </button>
            </li>
          </ol>

          {/* What the thing being added is: when, a line, and the way to it, straight under its line of the sum. */}
          <ul className={styles.notes}>
            {nights.map((night, index) => (
              <li
                key={night.what}
                className={styles.note}
                data-note=""
                data-hue={night.hue}
                data-on={still || on === index || undefined}
                onFocus={(event) => event.relatedTarget && on !== index && goTo(index, true)}
              >
                <h3 className={styles.noteName}>{night.what}</h3>
                <p className={styles.when}>{night.when}</p>
                <p className={styles.line}>{night.line}</p>
                <Link className={styles.where} to={night.where.href} tabIndex={!still && index < at ? -1 : undefined} state={night.where.href === '/join' ? ideaState(idea) : undefined}>
                  {night.where.label}
                  <span className={styles.arrow} aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
