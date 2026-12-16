import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useOutletContext } from 'react-router'
import handArt from '../assets/hand/hand.png'
import { GLOBE_COPY, HERO_COPY } from '../content/home'
import type { FieldGeometry } from '../dither-field'
import {
  createLightImage,
  createPrintLayer,
  FIELD_MAX_DPR,
  ORDERED_COVER,
  type FieldDensity,
  type LightImage,
  type PrintGeometry,
  type PrintLayer,
} from '../dither-field/printLayer'
import {
  GLOBE_SAMPLES,
  globeReady,
  paintGlobe,
  paintMarks as paintRoute,
  paintSeam,
  paintSky,
  prepareGlobe,
  seamDepth,
  seamImage,
  skyImage,
  type GlobeBox,
  type GlobeLight,
  type GlobeMarks,
  type Leader,
  type Pin,
  type SkyLight,
  type Spark,
} from '../lib/globeLight'
import {
  handCellsOn,
  handLightLayers,
  litRows,
  paintHandLight,
  prepareHandLight,
  type HandLayers,
  type HandLight,
  type HandLightScene,
} from '../lib/handLight'
import {
  fitMarks,
  lightImage,
  marksRoom,
  MARKS_MS,
  paintMarks as paintLetters,
  paintTile,
  paintTileLayers,
  paintWake,
  TILE,
  tileLayers,
  tilePicture,
  type MarkLattice,
  type MarkPlace,
  type TileState,
} from '../lib/openingLight'
import { scrollPageTo } from '../lib/smoothScroll'
import { reducedMotion } from '../lib/useInView'
import {
  BEATS,
  chipPlaces,
  chipsFor,
  GLOBE_CELL,
  marksOf,
  planStops,
  STORY_SCREENS,
  storyLook,
  storyPose,
  sway,
  viewOf,
  type ChipPlace,
  type ChipsAt,
  type GlobeLayout,
  type GlobePose,
  type Trip,
} from '../lib/pixelGlobe'
import { HAND_SCREENS, handLayout, handPose, type Art, type HandLayout } from '../lib/pixelHand'
import { ARRIVED_MS, buildScene, CELL, clamp01, DRIFT_FPS, driftAt, emptyPose, pose, type Box, type Rect, type Scene } from '../lib/pixelHero'
import type { LayoutOutlet } from './Layout'
import { SampleTag } from './SampleTag'
import styles from './PixelHero.module.css'

/** What the heading says, for those who hear it: the tagline the tile lands after. */
const LABEL = HERO_COPY.tagline.join(' ')

/** Screens of scroll the opening holds for, before the story: the caption going, the drain, the swap, the landing. */
const HOLD_SCREENS = 1
/** The shares of the whole hold that are the opening's, the globe's story's and the hand's. */
const WHOLE = HOLD_SCREENS + STORY_SCREENS + HAND_SCREENS
const OPENING_SHARE = HOLD_SCREENS / WHOLE
const STORY_SHARE = STORY_SCREENS / WHOLE
const HAND_SHARE = HAND_SCREENS / WHOLE
/** How far into the story the hand's picture starts to load, so it's in before the hand comes up. */
const ART_LOAD = 0.3
/** The route's most samples: a sample a cell over as much of the globe as it crosses. */
const ROUTE_SAMPLES = 160_000
/** The traveller: the tile again, this many pins across (its ring of the ground is globeLight's paintMarks'). */
const TRAVELLER_PINS = 2
/** The tagline's letters go a tick apart as it lifts away, each in this many ticks: smaller, smaller, gone. */
const LIFT_TICKS = 3
/** The story's copy comes up a line at a time: its title, its line, its way on. */
const COPY_LINES = 3
/**
 * What drawing the globe's screen (painting and printing) may cost a frame, in ms, before what
 * moves on it with time moves on every second beat, and every third.
 */
const GLOBE_BUDGET = [8, 16] as const
/** What finishing the globe's maps may take of a frame, in ms, when the globe is wanted before the page was idle long enough to make them. */
const PREPARE_MS = 4

/** Today, on the reader's own calendar, as the hackathons' dates are written. */
function today() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** How many letters a line has, its spaces left out. */
const lettersIn = (text: string) => text.replaceAll(' ', '').length

/**
 * The tagline a letter to a part and a line to a span, each letter with the box of its mark beside
 * it, on alternating sides (the print draws the mark there). `--f` is the letter's place along the
 * whole, 0 to 1, which sets its turn in the stagger, and `--k` its count from the first, which sets
 * its tick as the tagline lifts away. `end` closes the last line.
 */
function typed(lines: readonly string[], end: ReactNode) {
  const count = lettersIn(lines.join(''))
  let k = 0
  return lines.map((line, l) => (
    <span key={l} className={styles.line}>
      {line.split(' ').map((word, w) => (
        <Fragment key={w}>
          {w > 0 && ' '}
          {[...word].map((letter, i) => {
            const at = k++
            return (
              <span
                key={i}
                className={styles.word}
                data-side={at % 2 ? 'right' : 'left'}
                style={{ '--f': at / Math.max(1, count - 1), '--k': at } as CSSProperties}
              >
                <span className={styles.mark} />
                <span className={styles.text}>{letter}</span>
              </span>
            )
          })}
        </Fragment>
      ))}
      {l === lines.length - 1 && end}
    </span>
  ))
}

/** A line a letter to a part, each letter's count from the first as `--k`, so it can come and go a whole letter at a time. */
function spelt(text: string) {
  let k = 0
  return text.split(' ').map((word, w) => (
    <Fragment key={w}>
      {w > 0 && ' '}
      {[...word].map((letter, i) => (
        <span key={i} className={styles.letter} style={{ '--k': k++ } as CSSProperties}>
          {letter}
        </span>
      ))}
    </Fragment>
  ))
}

/** A cell's side in CSS px where a print layer lies: the field's grain on this screen. */
const grainOf = (geometry: PrintGeometry | null) => (geometry ? geometry.grainPx / geometry.fieldDpr : 1.5)

/** An empty picture of light with room for `samples` samples, for a painter to place and size each frame. */
const roomFor = (samples: number, scale: number): LightImage => ({ width: 0, height: 0, data: new Float32Array(samples * 4), x: 0, y: 0, scale })

/** An empty view of a picture's rows, for rowsInto. */
const rowsView = (): LightImage => ({ width: 0, height: 0, data: new Float32Array(0), x: 0, y: 0, scale: 1 })

/**
 * The rows `rows` of a picture of light as a picture of its own, over the same samples, written
 * into `view`: what the print reads. Its samples are looked at afresh only when the rows move.
 */
function rowsInto(view: LightImage, image: LightImage, rows: Int32Array): LightImage {
  const from = rows[0]!
  const to = Math.max(from, rows[1]!)
  const width = image.width
  const start = from * width * 4
  const length = (to - from) * width * 4
  if (view.data.buffer !== image.data.buffer || view.data.byteOffset !== image.data.byteOffset + start * 4 || view.data.length !== length)
    view.data = image.data.subarray(start, start + length)
  view.width = width
  view.height = to - from
  view.x = image.x
  view.y = image.y + from * image.scale
  view.scale = image.scale
  return view
}

/**
 * What a canvas was last printed for, as numbers: begin() a frame, add() each number it hangs on,
 * and changed() says whether any differs from the last time and keeps them. Nothing is made new
 * a frame.
 */
class FrameKey {
  private readonly last: Float64Array
  private readonly next: Float64Array
  private count = 0
  constructor(size: number) {
    this.last = new Float64Array(size).fill(Number.NaN)
    this.next = new Float64Array(size)
  }
  begin() {
    this.count = 0
    return this
  }
  add(value: number) {
    this.next[this.count++] = value
    return this
  }
  changed() {
    let differs = false
    for (let k = 0; k < this.count; k++)
      if (this.next[k] !== this.last[k]) {
        differs = true
        break
      }
    if (differs) this.last.set(this.next)
    return differs
  }
  /** Forget the last frame, so the next is printed whatever it hangs on. */
  reset() {
    this.last.fill(Number.NaN)
  }
}

/** Sets a custom property on an element only when its value changes, so a still frame writes nothing. */
function setVar(el: HTMLElement, name: string, value: number, kept: Map<string, number>) {
  if (kept.get(name) === value) return
  kept.set(name, value)
  el.style.setProperty(name, String(value))
}

/** A picture (the hand's reference), read into pixels. */
function readArt(src: string) {
  const image = new Image()
  image.decoding = 'async'
  image.src = src
  return image.decode().then((): Art => {
    const reader = document.createElement('canvas')
    reader.width = image.naturalWidth
    reader.height = image.naturalHeight
    const pixels = reader.getContext('2d', { willReadFrequently: true })
    if (!pixels) throw new Error('no canvas')
    pixels.drawImage(image, 0, 0)
    return { width: reader.width, height: reader.height, data: pixels.getImageData(0, 0, reader.width, reader.height).data }
  })
}

/** Work done a slice at a time when the page is idle, until `step` says it's finished; returns a way to stop. */
function whenIdle(step: (budget: number) => boolean) {
  let stopped = false
  let handle = 0
  const idle = typeof window.requestIdleCallback === 'function'
  const run = (deadline?: IdleDeadline) => {
    if (stopped) return
    if (!step(deadline ? Math.max(1, deadline.timeRemaining() - 1) : 4)) schedule()
  }
  const schedule = () => {
    handle = idle ? window.requestIdleCallback(run, { timeout: 250 }) : window.setTimeout(run, 16)
  }
  schedule()
  return () => {
    stopped = true
    if (idle) window.cancelIdleCallback(handle)
    else window.clearTimeout(handle)
  }
}

/**
 * The landing's opening, and everything after it, drawn in the print: every mark a cell of the
 * site's field's own lattice, turned 14.9 degrees, one flat ink each, toned only by the ordered
 * dither (dither-field). The painters (lib/openingLight, lib/globeLight, lib/handLight) paint light,
 * three amounts and a cover for each point; a print layer for each canvas (dither-field/printLayer)
 * turns it into cells that fall exactly on the field's behind it. The type over it comes and goes
 * a whole letter or line at a time, never in a fade.
 *
 * The field fills the first screen: a night sky over currents of light rolling across its lower
 * half, red and white-hot over blue (dither-field's swell). The line "Anyone can build anything"
 * types in along its foot as the field comes up. Scrolling holds the screen: the line goes a
 * letter at a time, and the field's light drains from the screen's far corners, in hard steps, to
 * the night sky, its dust and its stars, while a tile in the middle condenses out of it, its cells
 * coming in scattered all over it, hot as they land, with the same currents gathered into a
 * square. Then the tagline comes in a letter at a time, each letter's mark beside it stepping up
 * from red to white as the letter lands and going out, and the tile flies on an arc into the
 * square after it, its wake going out behind it, and lands there as the line's full stop with a
 * flash that cools back into its own light.
 *
 * Held on, the tagline lifts away a letter at a time and the tile rounds off into a globe
 * (lib/globeLight) that swells, hung from its top, until it is the poster's planet: its lit edge
 * across the top third of the screen, red haze thinning into yellow and white and then the cool day,
 * its face calm sea and deeper blue land under soft swirls of cloud falling away toward the foot of
 * the screen, home up its face under the edge. The route flies out to the next trips, a white line
 * in whole cells cased in the night, the tile again flying it in its ring of the ground, while the
 * globe draws back to a small one hanging in the night, the light swinging round in front of it,
 * a faint current of weather coming up behind it, and the copy comes up under it a line at a time.
 * Each place's name sits beside its pin, clear of the pins and of each other (on a phone only
 * home's and the leg being flown). The light is let down under the top bar, so its name reads.
 *
 * Held on again, the copy, the pins and the route go, the weather drains away, and the globe comes
 * down into a hand that rises out of the dark to meet it (lib/handLight): the team's reference, a
 * hand in white dots, its own dots printed in the print's cells as an ordered dither, a dark shape
 * at first and its dots coming on as the globe comes down and its light comes up. The fingers
 * close round the globe as it lands, the one the reference shows in front of it over its face,
 * and then the hand
 * lives: its fingers stroke the globe one after another, the light streams out of it in single
 * cells, embers leave its sunlit edge, specks orbit it. Then the page lets go, and under the
 * screen the night thins out cell by cell into the page's own ground.
 *
 * The geometry and timing are all in lib/pixelHero, lib/pixelGlobe and lib/pixelHand; this
 * measures, reads the scroll, paints and prints, and tells the field how much of itself to draw.
 * Its loop makes nothing new a frame that it can keep from the last. Under reduced motion nothing
 * is held: the landed tagline on the night sky, then the finished globe with its copy, a screen
 * each, and the night thinning out below.
 */
export function PixelHero({ trips = [] }: { trips?: readonly Trip[] }) {
  const stickyRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const sealRef = useRef<HTMLSpanElement>(null)
  const slotRef = useRef<HTMLSpanElement>(null)
  const captionRef = useRef<HTMLParagraphElement>(null)
  const ballRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<HTMLCanvasElement>(null)
  const chipsRef = useRef<HTMLUListElement>(null)
  const storyRef = useRef<HTMLDivElement>(null)
  const orbitRef = useRef<HTMLSpanElement>(null)
  const seamRef = useRef<HTMLCanvasElement>(null)
  // Read once, on the first render, so the markup and the drawing agree for the page's life.
  const [still] = useState(() => typeof window !== 'undefined' && reducedMotion())
  const stops = useMemo(() => planStops(trips, today()), [trips])
  const outlet = useOutletContext<LayoutOutlet | undefined>()
  const setFieldReveal = outlet?.setFieldReveal
  const watchFieldGeometry = outlet?.watchFieldGeometry

  useEffect(() => {
    const sticky = stickyRef.current
    const track = sticky?.parentElement
    const canvas = canvasRef.current
    const title = titleRef.current
    const sealBox = sealRef.current
    const slot = slotRef.current
    const caption = captionRef.current
    const ball = ballRef.current
    const globe = globeRef.current
    const chipList = chipsRef.current
    const story = storyRef.current
    const orbit = orbitRef.current
    const seam = seamRef.current
    const context = canvas?.getContext('2d')
    const ink = globe?.getContext('2d')
    const seamInk = seam?.getContext('2d')
    if (!sticky || !track || !canvas || !title || !slot || !context || !sealBox || !caption) return
    if (!ball || !globe || !chipList || !story || !orbit || !seam || !ink || !seamInk) return
    const chips = [...chipList.children] as HTMLElement[]
    const marks = [...title.querySelectorAll<HTMLElement>(`.${styles.mark}`)]
    // The first letter, whose type-in sets the clock the marks keep.
    const firstLetter = marks[0]?.nextElementSibling ?? null
    const captionLetters = lettersIn(HERO_COPY.caption)
    const taglineLetters = lettersIn(HERO_COPY.tagline.join(''))
    // The top bar, which the globe's light is let down under so its name reads on the night.
    const bar = document.querySelector('header')
    // Cleared once the effect is cleaned up: whatever comes back after that does nothing.
    const life = { alive: true, worker: null as Worker | null }

    // One print layer for each canvas, its cells on the field's lattice wherever the canvas is.
    const skyPrint = createPrintLayer()
    const globePrint = createPrintLayer()
    const seamPrint = createPrintLayer()
    const layers = [skyPrint, globePrint, seamPrint]

    const mounted = performance.now()
    // Everything the loop keeps between frames, in one place, made once.
    const run = {
      scene: null as Scene | null,
      /** The opening's pose, written each frame. */
      pose: emptyPose(),
      /** The field behind the screen as last asked for: how much of it, round which point. */
      reveal: new FrameKey(3),
      /** The custom properties last set on the sticky and the caption. */
      vars: new Map<string, number>(),
      captionVars: new Map<string, number>(),
      /** The field's own density, once it has drawn: the canvases are drawn at it, and their cells are its cells. */
      field: null as FieldDensity | null,
      /** Device px per CSS px the canvases are drawn at: the field's, or the screen's up to the field's most until the field has drawn. */
      dpr: 1,
      width: 0,
      height: 0,
      /** A cell's side in CSS px: the field's grain on this screen. */
      grain: 1.5,
      /** The pending frame, if any: one at a time. */
      frame: 0,
      visible: true,
      seamVisible: false,
      /** Something on screen moves with time: the tile's weather, the globe's sway, the hand, the seam. */
      idle: false,
      /** The drift's tick, counted at DRIFT_FPS since the page opened. */
      beat: 0,
      key: new FrameKey(16),
      /** The opening's light: the tile (its night, its newest cells and the rest), its wake, the letters' marks, and (held still) the night. */
      tile: tileLayers(),
      tileState: { box: { x: 0, y: 0, size: 0 }, at: 1, fe: 0, turn: 0, flash: 0, seconds: 0, was: 1, since: -1 } as TileState & { box: Box },
      wake: lightImage(256 * 256),
      letters: lightImage(1),
      lattice: { grain: 1.5, originX: 0, originY: 0 } as MarkLattice,
      night: null as LightImage | null,
      /** The drain's step now, the one before it, and when this one came: its newest cells run hot a moment. */
      drainNow: Number.NaN,
      drainWas: 1,
      drainAt: -Infinity,
      /** Where each letter's mark stands, measured as the tagline comes in, and when it came in. */
      places: [] as MarkPlace[],
      placed: false,
      swapAt: -1,
      /** The letters' type-in has been asked for but not yet started: until then the marks keep the swap's own time. */
      swapWaits: false,
      globe: null as GlobeLayout | null,
      /** Where the weather may lie behind the globe: under the bar and over the copy. */
      clear: { top: 0, bottom: 0 },
      /** The size the globe's screen's pictures were made for, so a measure that changes nothing keeps them. */
      made: { width: 0, height: 0, grain: 0 },
      /** The story's light: the sky's band, the globe, the route and pins (and the traveller's ring), the traveller. */
      sky: null as LightImage | null,
      planet: null as LightImage | null,
      route: null as LightImage | null,
      traveller: lightImage(64 * 64),
      travellerState: { box: { x: 0, y: 0, size: 0 }, at: 0, fe: 1, turn: 0, flash: 0, seconds: 0 } as TileState & { box: Box },
      globeKey: new FrameKey(8),
      /** Where the globe's canvas is on the screen, CSS px, as last read. */
      globeAt: { x: 0, y: 0 },
      /** The top bar on the screen, CSS px, measured with the page; and on the globe's canvas, each frame. */
      barAt: { left: 0, top: 0, right: 0, bottom: 0 } as GlobeBox,
      bar: { left: 0, top: 0, right: 0, bottom: 0 } as GlobeBox,
      /** The globe's canvas holds nothing: cleared before the story, or while off the screen. */
      globeBare: false,
      /** The story as the globe's screen last drew it: the globe's disc, its turn, and what's left of the copy. */
      story: { disc: { cx: 0, cy: 0, r: 0 }, turn: 0, copy: 0, keep: 1, told: null as GlobePose | null },
      /** What drawing the globe's screen costs here, in ms, smoothed, and how many beats what moves on it moves on at a time. */
      globeCost: 0,
      globeStep: 1,
      seamKey: new FrameKey(3),
      seamLight: null as LightImage | null,
      seamDepth: 0,
      /** The chips: their sizes, measured with the page; which may show and how far each is in; where each goes; their leaders; and each one's place as last set. */
      chipSizes: [] as { w: number; h: number }[],
      chipOnly: [] as boolean[],
      chipIn: stops.map(() => 0),
      chipPlaces: [] as ChipPlace[],
      chipsAt: { width: 0, height: 0, disc: { cx: 0, cy: 0, r: 0 }, cell: GLOBE_CELL, grain: 1.5, pins: [], shown: [], sizes: [], traveller: null, only: null } as ChipsAt,
      leaders: [] as Leader[],
      chipShown: chips.map(() => -1),
      chipAt: chips.map(() => ({ x: Number.NaN, y: Number.NaN })),
      /** The painters' settings, kept and filled in each frame. */
      skyLight: { width: 0, height: 0, seconds: 0, grain: 1.5, top: 0, bottom: 0, through: { x: 0, y: 0 }, shown: 0, drain: 0, ground: still, bar: null, disc: null } as SkyLight & { through: { x: number; y: number } },
      globeLight: { disc: { cx: 0, cy: 0, r: 0 }, view: null as unknown as GlobeLight['view'], seconds: 0, width: 0, height: 0, grain: 1.5, sparks: stops.map((stop): Spark => ({ at: stop.at, shown: 0 })), bar: null, route: null, budget: PREPARE_MS } as GlobeLight & { sparks: Spark[] },
      marks: { width: 0, height: 0, grain: 1.5, originX: 0, originY: 0, cell: GLOBE_CELL, pins: stops.map((): Pin => ({ x: 0, y: 0, seen: false, shown: 0 })), route: [], trail: 1, traveller: { x: 0, y: 0, size: 0, shown: 0 }, leaders: null } as GlobeMarks & { pins: Pin[]; traveller: { x: number; y: number; size: number; shown: number } },
      handScene: { layout: null as unknown as HandLayout, grain: 1.5, globe: null } as HandLightScene,
      /** How far the copy has come up, 0 to 1 a line at a time, to know whether focus inside it needs the page moved. */
      copy: 0,
      /** The hand: its light once read, where it goes, its pictures of light and its marks' cells, and its last painting. */
      hand: null as HandLight | null,
      handAsked: false,
      handLayout: null as HandLayout | null,
      handLayers: null as HandLayers | null,
      handCells: new Int32Array(0),
      handKey: new FrameKey(6),
      /** What painting the living hand costs here, in ms, smoothed, and how many beats it moves on at a time. */
      handCost: 0,
      handStep: 1,
      rows: new Int32Array(2),
      seamShape: { width: 0, height: 0, grain: 1.5, shift: 0 },
      seamPrinting: { time: 0 },
      /** The hand's pictures' lit rows, as views the print reads. */
      airRows: rowsView(),
      handRows: rowsView(),
    }

    // The slow work, done while the page is idle before it's needed: the tile's picture of the
    // field, and the globe's maps of the world.
    const stopTile = still
      ? () => undefined
      : whenIdle(() => {
          tilePicture()
          return true
        })
    const stopGlobe = whenIdle((budget) => prepareGlobe(budget))

    /** The globe's screen: where it starts and rests, its pictures of light, the chips' sizes, the seam. */
    const measureGlobe = () => {
      if (!run.scene) return
      const width = ball.clientWidth
      const height = ball.clientHeight
      if (!width || !height) return
      const cell = Number.parseFloat(getComputedStyle(ball).getPropertyValue('--globe-cell')) || GLOBE_CELL
      globe.width = Math.round(width * run.dpr)
      globe.height = Math.round(height * run.dpr)
      const box = ball.getBoundingClientRect()
      const scale = box.width / width || 1
      // Between the top bar and the copy, the globe as big as fits, but no more than a share of
      // the screen.
      const top = (orbit.getBoundingClientRect().top - box.top) / scale
      const bottom = (story.getBoundingClientRect().top - box.top) / scale - 32
      const room = Math.max(0, bottom - top)
      const r = Math.max(48, Math.min(height * 0.27, width * 0.34, room / 2))
      run.globe = {
        width,
        height,
        cell,
        slot: run.scene.layout.slot,
        rest: { cx: width / 2, cy: top + Math.max(room, r * 2) / 2, r },
      }
      run.clear = { top, bottom: bottom + 32 }
      globePrint.resize(width, height, run.dpr, box.left, box.top)
      run.globeAt.x = box.left
      run.globeAt.y = box.top
      const at = bar?.getBoundingClientRect()
      run.barAt.left = at?.left ?? 0
      run.barAt.top = at?.top ?? 0
      run.barAt.right = at?.right ?? 0
      run.barAt.bottom = at?.bottom ?? 0
      const grain = (run.grain = grainOf(globePrint.geometry))
      run.chipSizes = chips.map((chip) => ({ w: chip.offsetWidth, h: chip.offsetHeight }))
      // Under the screen, the night handed on to the page's own ground.
      run.seamDepth = seamDepth(height)
      seam.width = Math.round(width * run.dpr)
      seam.height = Math.round(run.seamDepth * run.dpr)
      seam.style.height = `${run.seamDepth}px`
      const under = seam.getBoundingClientRect()
      seamPrint.resize(width, run.seamDepth, run.dpr, under.left, under.top)
      run.globeKey.reset()
      run.seamKey.reset()
      run.handKey.reset()
      run.globeBare = false
      // The pictures of light, made again only when the screen or its cells have changed size.
      const made = run.made
      if (made.width !== width || made.height !== height || made.grain !== grain) {
        made.width = width
        made.height = height
        made.grain = grain
        run.sky = skyImage(width, height, grain)
        run.seamLight = seamImage(width, height, grain)
        run.handLayers = still ? null : handLightLayers(width, height, grain)
        run.handCells = new Int32Array(run.handLayers?.cells.data.length ?? 0)
      }
      run.planet ??= roomFor(GLOBE_SAMPLES, grain)
      run.route ??= roomFor(ROUTE_SAMPLES, grain)
      if (!still) run.handLayout = handLayout(width, height, top, run.dpr)
    }

    /**
     * The hand's picture read into light once, a while before it's needed, off the page's own
     * thread where it can be. Never under reduced motion.
     */
    const loadArt = () => {
      if (still || run.handAsked || !life.alive) return
      run.handAsked = true
      const ready = (light: HandLight) => {
        if (!life.alive) return
        run.hand = light
        run.handKey.reset()
        run.globeKey.reset()
        kick()
      }
      // Without the hand the globe still comes down into the night, its light round it.
      readArt(handArt)
        .then((art) =>
          new Promise<HandLight>((resolve, reject) => {
            if (!life.alive) return reject(new Error('gone'))
            try {
              life.worker = new Worker(new URL('../lib/handLight.worker.ts', import.meta.url), { type: 'module' })
              life.worker.onmessage = (event: MessageEvent<HandLight>) => resolve(event.data)
              life.worker.onerror = () => reject(new Error('worker'))
              life.worker.postMessage({ art, moves: true })
            } catch (error) {
              reject(error)
            }
          }).catch(() => (life.alive ? prepareHandLight(art, true) : Promise.reject(new Error('gone')))),
        )
        .then(ready)
        .catch(() => undefined)
        .finally(() => {
          life.worker?.terminate()
          life.worker = null
        })
    }

    const measure = () => {
      run.width = canvas.clientWidth
      run.height = canvas.clientHeight
      if (!run.width || !run.height) return
      const cell = Number.parseFloat(getComputedStyle(track).getPropertyValue('--cell')) || CELL
      // As the field draws: at its own density (the screen's, up to two device px a CSS px), and on
      // a denser screen each px stretched whole (the canvases are pixelated), so the cells meet the
      // field's.
      run.dpr = run.field?.dpr ?? Math.min(FIELD_MAX_DPR, window.devicePixelRatio || 1)
      canvas.width = Math.round(run.width * run.dpr)
      canvas.height = Math.round(run.height * run.dpr)
      const box = canvas.getBoundingClientRect()
      const scale = box.width / run.width || 1
      const rectOf = (el: Element): Rect => {
        const r = el.getBoundingClientRect()
        return { x: (r.left - box.left) / scale, y: (r.top - box.top) / scale, w: r.width / scale, h: r.height / scale }
      }
      const at = rectOf(slot)
      // The tile sits behind the seal's box, where the name stood, not the heading's, which the
      // tagline's two lines run well past: the tagline and the slot come in only once the sky has
      // drained.
      const name = rectOf(sealBox)
      run.scene = buildScene({
        width: run.width,
        height: run.height,
        cell,
        title: name,
        slot: { x: at.x, y: at.y, size: at.h },
      })
      skyPrint.resize(run.width, run.height, run.dpr, box.left, box.top)
      run.grain = grainOf(skyPrint.geometry)
      // Held still there is no field behind: the screen prints its own night.
      // (A picture of light reaches a sample past its box on every side: two more across and down.)
      if (still && (run.night?.width !== Math.ceil(run.width / 12) + 2 || run.night?.height !== Math.ceil(run.height / 12) + 2)) {
        run.night = createLightImage({ x: 0, y: 0, width: run.width, height: run.height }, 12)
        for (let k = 3; k < run.night.data.length; k += 4) run.night.data[k] = 1
      }
      run.placed = false
      run.key.reset()
      measureGlobe()
    }

    /** Where each letter's mark stands on the sky's canvas, as the stylesheet sets it out. */
    const placeLetters = () => {
      const box = canvas.getBoundingClientRect()
      const scale = box.width / run.width || 1
      run.places = marks.map((mark) => {
        const r = mark.getBoundingClientRect()
        const word = mark.parentElement
        return {
          x: (r.left - box.left) / scale,
          y: (r.top - box.top) / scale,
          size: r.width / scale,
          side: word?.dataset.side === 'left' ? -1 : 1,
          f: Number(word?.style.getPropertyValue('--f')) || 0,
        }
      })
      // Room for a point every half cell over them all, so each mark's edge is the lattice's.
      const room = marksRoom(run.places, run.grain)
      if (run.letters.data.length < room * 4) run.letters = lightImage(room)
      fitMarks(run.letters, run.places, run.grain)
      run.placed = true
    }

    /** How far down the hold the page is, 0 to 1, opening and story together. */
    const progressNow = () => {
      if (still) return 1
      const outer = track.getBoundingClientRect()
      const inner = sticky.getBoundingClientRect()
      const travel = outer.height - inner.height
      return travel > 0 ? Math.min(1, Math.max(0, (inner.top - outer.top) / travel)) : 1
    }

    /**
     * Keeps a print layer's lattice on the field's as its canvas moves on the screen, and notes
     * where the canvas is in `at` if given. Whether it moved, so what it shows is printed again.
     */
    const follow = (layer: PrintLayer, el: Element, width: number, height: number, at?: { x: number; y: number }) => {
      const box = el.getBoundingClientRect()
      if (at) {
        at.x = box.left
        at.y = box.top
      }
      return layer.resize(width, height, run.dpr, box.left, box.top)
    }

    /** Puts each chip where chipPlaces has it, or hides it; only what has changed is written. */
    const showChips = (places: readonly ChipPlace[] | null) => {
      for (let i = 0; i < chips.length; i++) {
        const chip = chips[i]!
        const place = places?.[i]
        // It comes in whole, as its pin does, never in a fade.
        const on = place?.on ? 1 : 0
        if (run.chipShown[i] !== on) {
          run.chipShown[i] = on
          chip.style.opacity = String(on)
        }
        if (!on || !place) continue
        const x = Math.round(place.x)
        const y = Math.round(place.y)
        const was = run.chipAt[i]!
        if (was.x !== x || was.y !== y) {
          was.x = x
          was.y = y
          chip.style.transform = `translate3d(${x}px, ${y}px, 0)`
        }
      }
    }

    /**
     * The story at `progress`, and the hand `hand` through its own scroll after it, printed if
     * anything in them moved since the last frame.
     */
    const drawGlobe = (progress: number, hand: number) => {
      const layout = run.globe
      const { sky, planet, route } = run
      if (!layout || !sky || !planet || !route) return null
      const told = storyPose(layout, progress, stops.length - 1)
      // Into the hand: the copy, the pins and the route go, and the globe comes down into the palm.
      const h = hand > 0 && run.handLayout ? handPose(layout.height, layout.rest, run.handLayout.palm, hand) : null
      const ready = globeReady()
      const kept = run.story
      kept.told = told
      // Until the globe's maps are made the tile holds where it is, rather than give way to nothing.
      kept.turn = ready ? told.turn : 0
      kept.keep = h ? h.keep : 1
      kept.copy = told.copy * kept.keep
      const disc = h ? h.disc : told.disc
      kept.disc.cx = disc.cx
      kept.disc.cy = disc.cy
      kept.disc.r = disc.r
      // The tagline lifts away a letter a tick, each in its ticks; the copy comes and goes a line at a time.
      setVar(sticky, '--lift', Math.floor(told.fade * (taglineLetters + LIFT_TICKS)), run.vars)
      const lines = Math.round(kept.copy * COPY_LINES)
      setVar(sticky, '--copy', lines, run.vars)
      run.copy = lines / COPY_LINES
      story.toggleAttribute('data-up', lines >= COPY_LINES)
      if (progress <= 0 || !run.visible) {
        if (progress <= 0 && !run.globeBare) {
          ink.clearRect(0, 0, globe.width, globe.height)
          showChips(null)
          run.globeBare = true
          run.globeKey.reset()
        }
        return kept
      }
      // What moves with time moves on a beat at a time where drawing all this is cheap, every
      // second or third where it isn't, so the page keeps up.
      const beat = Math.floor(run.beat / run.globeStep) * run.globeStep
      const key = run.globeKey.begin().add(progress).add(hand).add(beat).add(layout.width).add(layout.height)
      if (!key.add(run.hand ? 1 : 0).add(ready ? 1 : 0).changed()) return kept
      run.globeBare = false
      const geometry = globePrint.geometry
      if (!geometry) return kept
      const began = performance.now()
      const { width, height } = layout
      const grain = run.grain
      const seconds = still ? 0 : beat / DRIFT_FPS
      const [lon, lat] = storyLook(stops, progress, told.route, h?.turn ?? 0, told.lean)
      const [dl, dp] = still ? [0, 0] : sway(seconds)
      const view = viewOf([lon + dl, lat + dp])
      const marked = marksOf(told, stops, view)
      // The top bar on this canvas: the light is let down under it, so its name reads on the night.
      const barBox = run.bar
      barBox.left = run.barAt.left - run.globeAt.x
      barBox.top = run.barAt.top - run.globeAt.y
      barBox.right = run.barAt.right - run.globeAt.x
      barBox.bottom = run.barAt.bottom - run.globeAt.y

      // The night the globe hangs in: its band of weather, over the field's own drained ground,
      // coming up as the globe draws back and draining away as the hand comes. Held still there is
      // no field, and it prints the ground too.
      const shown = still ? 1 : clamp01((progress - BEATS.zoom[0]) / (BEATS.zoom[1] - BEATS.zoom[0]))
      const drain = h?.drain ?? 0
      let skyOn = still || (shown > 0 && drain < 1)
      if (skyOn) {
        const light = run.skyLight
        light.width = width
        light.height = height
        light.seconds = seconds
        light.grain = grain
        light.top = run.clear.top
        light.bottom = run.clear.bottom
        light.through.x = layout.rest.cx
        light.through.y = layout.rest.cy
        light.shown = shown
        light.drain = drain
        light.bar = barBox
        light.disc = kept.disc
        skyOn = paintSky(sky, light)
      }

      // The planet, painted before the hand, whose light round it is read from it. Until its maps
      // are made it paints nothing, and the tile stays up (kept.turn).
      const light = run.globeLight
      light.disc = kept.disc
      light.view = view
      light.seconds = seconds
      light.width = width
      light.height = height
      light.grain = grain
      light.bar = barBox
      light.route = marked.flown
      for (let i = 0; i < light.sparks.length; i++) light.sparks[i]!.shown = (told.shown[i] ?? 0) * kept.keep
      const painted = paintGlobe(planet, light)

      // The hand's air goes under the globe; the hand and its marks over it.
      const layers = run.handLayers
      const handOn = h !== null && layers !== null && run.handLayout !== null
      if (handOn) {
        // Alive, it moves with time as well as with the scroll: every beat where painting it is
        // cheap, every second or third where it isn't. Its marks are kept on the canvas, so a
        // canvas that moves (the page letting go) only prints them again.
        const moving = h.live > 0 ? (Math.floor(beat / run.handStep) * run.handStep) / DRIFT_FPS : 0
        if (run.handKey.begin().add(hand).add(moving).add(width).add(height).add(painted ? 1 : 0).changed()) {
          const started = performance.now()
          const scene = run.handScene
          scene.layout = run.handLayout!
          scene.grain = grain
          scene.globe = painted ? planet : null
          paintHandLight(layers, run.hand, scene, h, moving)
          run.handCost = run.handCost * 0.9 + (performance.now() - started) * 0.1
          run.handStep = run.handCost < 8 ? 1 : run.handCost < 16 ? 2 : 3
        }
      }

      // The route and the pins over it, the traveller's ring, and the chips' leaders; under the
      // hand they go out a cell at a time. The traveller, the tile again, flies the route over its
      // point, inside its ring.
      const at = marked.traveller
      const travelled = (told.shown[0] ?? 0) * kept.keep
      const travelling = at.seen && travelled > 0
      const size = layout.cell * TRAVELLER_PINS
      const state = run.travellerState
      state.box.x = at.x - size / 2
      state.box.y = at.y - size
      state.box.size = size
      state.seconds = seconds
      const marks = run.marks
      marks.width = width
      marks.height = height
      marks.grain = grain
      marks.originX = -geometry.originX
      marks.originY = -geometry.originY
      marks.cell = layout.cell
      for (let i = 0; i < marks.pins.length; i++) {
        const pin = marks.pins[i]!
        const to = marked.pins[i]
        pin.x = to?.x ?? 0
        pin.y = to?.y ?? 0
        pin.seen = to?.seen ?? false
        pin.shown = (told.shown[i] ?? 0) * kept.keep
        // A chip comes in whole once its pin is half in.
        run.chipIn[i] = pin.shown >= 0.5 ? 1 : 0
      }
      marks.route = marked.flown
      marks.trail = kept.keep
      marks.traveller.x = state.box.x
      marks.traveller.y = state.box.y
      marks.traveller.size = size
      marks.traveller.shown = travelling ? travelled : 0
      // Each chip beside its pin, clear of the pins, the traveller and each other; on a narrow
      // screen only home's and the leg the traveller is on.
      const chipsAt = run.chipsAt
      chipsAt.width = width
      chipsAt.height = height
      chipsAt.disc = kept.disc
      chipsAt.cell = layout.cell
      chipsAt.grain = grain
      chipsAt.pins = marked.pins
      chipsAt.shown = run.chipIn
      chipsAt.sizes = run.chipSizes
      chipsAt.traveller = travelling ? state.box : null
      chipsAt.only = chipsFor(width, told.route, stops.length, run.chipOnly)
      const places = chipPlaces(chipsAt, run.chipPlaces)
      const leaders = run.leaders
      leaders.length = 0
      for (let i = 0; i < places.length; i++) if (places[i]!.on && places[i]!.leader) leaders.push(places[i]!)
      marks.leaders = leaders
      paintRoute(route, marks)
      const traveller = run.traveller
      if (travelling) {
        paintTile(traveller, tilePicture(), state, grain)
        for (let k = 3, n = traveller.width * traveller.height * 4; k < n; k += 4) traveller.data[k] = traveller.data[k]! * travelled
      }

      // All of it printed as one frame, bottom up.
      globePrint.begin({ time: seconds })
      if (skyOn) globePrint.print(sky)
      if (handOn) globePrint.print(rowsInto(run.airRows, layers.air, litRows(layers, 'air', run.rows)))
      if (painted) globePrint.print(planet)
      if (route.width > 0) globePrint.print(route)
      if (travelling) globePrint.print(traveller)
      if (handOn) {
        // The hand in its own dots, an ordered dither of its tone, its dark the ground.
        globePrint.print(rowsInto(run.handRows, layers.hand, litRows(layers, 'hand', run.rows)), { seed: ORDERED_COVER })
        const count = handCellsOn(layers, geometry.originX, geometry.originY, grain, run.handCells)
        if (count > 0) globePrint.cells(run.handCells, count)
      }
      globePrint.end(ink)
      showChips(places)
      // The whole of it, painted and printed, sets how often what moves with time moves on.
      run.globeCost = run.globeCost * 0.9 + (performance.now() - began) * 0.1
      run.globeStep = run.globeCost < GLOBE_BUDGET[0] ? 1 : run.globeCost < GLOBE_BUDGET[1] ? 2 : 3
      return kept
    }

    /** The seam under the screen, printed again when it has moved or its edge has drifted. */
    const drawSeam = (moved: boolean) => {
      const layout = run.globe
      const light = run.seamLight
      if (!layout || !light) return
      const shift = still ? 0 : driftAt(layout.width, (run.beat * 1000) / DRIFT_FPS)
      if (!run.seamKey.begin().add(shift).add(layout.width).add(layout.height).changed() && !moved) return
      const shape = run.seamShape
      shape.width = layout.width
      shape.height = layout.height
      shape.grain = run.grain
      shape.shift = shift
      paintSeam(light, shape)
      run.seamPrinting.time = still ? 0 : run.beat / DRIFT_FPS
      seamPrint.draw(seamInk, light, run.seamPrinting)
    }

    /** The opening's canvas: the tile, its wake and the letters' marks, printed again when they've changed. */
    const drawOpening = (at: ReturnType<typeof pose>, later: number, now: number) => {
      const scene = run.scene
      const geometry = skyPrint.geometry
      if (!scene || !geometry) return false
      // Past the landing the tile grows with the globe, square round the disc, turning into it.
      // Held still, the two screens stand apart: the tile stays in the slot, the globe below.
      const turning = !still && later > 0
      const disc = run.story.disc
      const state = run.tileState
      if (turning) {
        state.box.x = disc.cx - disc.r
        state.box.y = disc.cy - disc.r
        state.box.size = disc.r * 2
      } else {
        state.box.x = at.box.x
        state.box.y = at.box.y
        state.box.size = at.box.size
      }
      state.turn = turning ? run.story.turn : 0
      const shows = at.at < 1 && at.fe > 0 && state.turn < 1
      // The drain's newest cells run hot for a few ticks after their step.
      const since = now - run.drainAt
      const heat = still ? -1 : Math.min(TILE.cool, Math.floor(since / TILE.tick))
      // The marks run on the clock from the swap, as the letters do in the stylesheet.
      const lettering = !still && run.swapAt >= 0 && now - run.swapAt < MARKS_MS
      const typing = lettering ? now - run.swapAt : -1
      const seconds = still ? 0 : run.beat / DRIFT_FPS
      const key = run.key
        .begin()
        .add(at.fe)
        .add(at.at)
        .add(state.box.x)
        .add(state.box.y)
        .add(state.box.size)
        .add(state.turn)
        .add(at.flash)
        .add(at.flight)
        .add(shows ? run.beat : 0)
        .add(shows ? heat : 0)
        .add(typing)
        .add(geometry.originX)
        .add(geometry.originY)
      if (key.changed()) {
        // One frame, bottom up: the night (held still), the wake, then the letters' marks, then
        // the tile over them, so a mark never shows inside it.
        skyPrint.begin({ time: seconds })
        if (run.night) skyPrint.print(run.night)
        const picture = shows || lettering ? tilePicture() : null
        if (shows && picture) {
          paintWake(run.wake, picture, scene, at.flight)
          if (run.wake.width > 0) skyPrint.print(run.wake)
        }
        if (lettering) {
          if (!run.placed) placeLetters()
          const lattice = run.lattice
          lattice.grain = run.grain
          lattice.originX = geometry.originX
          lattice.originY = geometry.originY
          if (paintLetters(run.letters, run.places, typing, lattice)) skyPrint.print(run.letters)
        }
        if (shows && picture) {
          state.at = at.at
          state.fe = at.fe
          state.flash = at.flash
          state.seconds = seconds
          state.was = run.drainWas
          state.since = since
          paintTileLayers(run.tile, picture, state, run.grain)
          skyPrint.print(run.tile.ground)
          skyPrint.print(run.tile.fresh)
          skyPrint.print(run.tile.tile)
        }
        skyPrint.end(context)
      }
      return shows || lettering
    }

    const tick = () => {
      run.frame = 0
      if (!life.alive || !run.scene) return
      const now = performance.now()
      const ms = still ? Infinity : now - mounted
      run.beat = still ? 0 : Math.floor((ms * DRIFT_FPS) / 1000)
      // Read the page first: where the hold is, and where each canvas is on the screen.
      const whole = progressNow()
      if (follow(skyPrint, canvas, run.width, run.height)) run.key.reset()
      if (run.globe && follow(globePrint, globe, run.globe.width, run.globe.height, run.globeAt)) run.globeKey.reset()
      const seamMoved = run.seamVisible && run.globe !== null && follow(seamPrint, seam, run.globe.width, run.seamDepth)
      const later = still ? 1 : Math.min(1, Math.max(0, (whole - OPENING_SHARE) / STORY_SHARE))
      const hand = still ? 0 : Math.min(1, Math.max(0, (whole - OPENING_SHARE - STORY_SHARE) / HAND_SHARE))
      if (later >= ART_LOAD) loadArt()
      // The globe wanted before the page was idle long enough to make its maps: a few ms a frame
      // toward them, the tile holding until they're done.
      if (later > 0 && !globeReady()) prepareGlobe(PREPARE_MS)
      const at = pose(run.scene, still ? 1 : Math.min(1, whole / OPENING_SHARE), ms, run.pose)
      // The field behind the screen: all of it at rest, less as it drains into the tile, only its
      // night from then on. Off the screen, the field is the page's again.
      if (!still && setFieldReveal) {
        const level = run.visible ? at.threshold : 1
        const home = run.scene.home
        const box = skyPrint.geometry
        const x = level >= 1 ? 0 : Math.round((box?.originX ?? 0) + home.x + home.size / 2)
        const y = level >= 1 ? 0 : Math.round((box?.originY ?? 0) + home.y + home.size / 2)
        if (run.reveal.begin().add(level).add(x).add(y).changed()) setFieldReveal(level >= 1 ? null : { level, x, y })
      }
      // The drain's steps: when each came, so its newest cells run hot a moment. The first one
      // seen (a page opened part way down) comes in settled.
      if (at.at !== run.drainNow) {
        run.drainWas = Number.isNaN(run.drainNow) ? at.at : run.drainNow
        run.drainNow = at.at
        run.drainAt = Number.isNaN(run.drainWas) || run.drainWas === at.at ? -Infinity : now
      }
      // The tagline comes in at the swap: its marks run on the clock from then, and from the
      // moment the stylesheet starts the letters once it has, so a slow frame never parts them.
      if (at.swapped !== run.swapAt >= 0) {
        run.swapAt = at.swapped ? now : -1
        run.swapWaits = at.swapped && !still
        run.placed = false
      }
      if (run.swapWaits) {
        const started = firstLetter?.getAnimations()[0]?.startTime
        if (typeof started === 'number') {
          run.swapAt = started
          run.swapWaits = false
        } else if (now - run.swapAt > MARKS_MS) run.swapWaits = false
      }
      drawGlobe(later, hand)
      const opening = run.visible && drawOpening(at, later, now)
      // The caption at the foot types in with the field and goes a letter at a time as the opening begins.
      setVar(caption, '--in', Math.round(at.typed * captionLetters), run.captionVars)
      setVar(caption, '--out', Math.round(at.untyped * captionLetters), run.captionVars)
      if (run.seamVisible) drawSeam(seamMoved)
      sticky.toggleAttribute('data-swapped', at.swapped)
      const cooling = !still && now - run.drainAt < TILE.tick * TILE.cool
      run.idle = !still && ((run.visible && (later > 0 || opening || cooling)) || run.seamVisible)
      if (ms < ARRIVED_MS || run.idle) kick()
    }
    const kick = () => {
      if (life.alive && !run.frame) run.frame = requestAnimationFrame(tick)
    }

    // The field's density, once it has drawn and whenever it changes (another screen, a zoom): the
    // canvases are drawn at it and their cells laid on its lattice, so the two are one print.
    const stopField = watchFieldGeometry?.((geometry: FieldGeometry) => {
      if (!life.alive || (run.field && run.field.dpr === geometry.dpr && run.field.grainPx === geometry.grainPx)) return
      run.field = { dpr: geometry.dpr, grainPx: geometry.grainPx }
      for (const layer of layers) layer.setField(run.field)
      if (!run.scene) return
      measure()
      kick()
    })

    measure()
    kick()

    const sizes = new ResizeObserver(() => {
      measure()
      kick()
    })
    sizes.observe(sticky)
    sizes.observe(title)
    sizes.observe(story)
    // The name's face changes its size when it arrives, and the copy's face its height.
    void document.fonts?.ready.then(() => {
      if (!life.alive) return
      measure()
      kick()
    })
    // While the held screen shows, the globe's light is let down under the top bar, so its name
    // needs no shade of its own (TopBar's data-bar-printed).
    const root = document.documentElement
    const sight = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === seam) {
          run.seamVisible = entry.isIntersecting
          run.seamKey.reset()
        } else {
          run.visible = entry.isIntersecting
          root.toggleAttribute('data-bar-printed', run.visible)
        }
      }
      kick()
    })
    sight.observe(sticky)
    sight.observe(seam)
    // In the capture phase, so a scroller anywhere up the page still moves it.
    const onScroll = () => {
      if (run.visible || run.seamVisible) kick()
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    // Tabbing into the copy before it has come up: take the page to where it's whole.
    const onFocus = () => {
      if (still || run.copy >= 1) return
      const outer = track.getBoundingClientRect()
      const travel = outer.height - sticky.offsetHeight
      const share = OPENING_SHARE + STORY_SHARE * (BEATS.copy[1] + 0.02)
      scrollPageTo(window.scrollY + outer.top + travel * share, { instant: true })
    }
    story.addEventListener('focusin', onFocus)

    return () => {
      life.alive = false
      cancelAnimationFrame(run.frame)
      run.frame = 0
      stopTile()
      stopGlobe()
      stopField?.()
      life.worker?.terminate()
      life.worker = null
      sizes.disconnect()
      sight.disconnect()
      root.removeAttribute('data-bar-printed')
      document.removeEventListener('scroll', onScroll, { capture: true })
      story.removeEventListener('focusin', onFocus)
      skyPrint.destroy()
      globePrint.destroy()
      seamPrint.destroy()
      setFieldReveal?.(null)
    }
  }, [still, stops, setFieldReveal, watchFieldGeometry])

  return (
    <section
      className={styles.stage}
      data-still={still || undefined}
      style={{ '--hold': HOLD_SCREENS, '--story': STORY_SCREENS, '--hand': HAND_SCREENS } as CSSProperties}
    >
      <div className={styles.track}>
        <div ref={stickyRef} className={styles.sticky}>
          <div ref={ballRef} className={styles.ball}>
            <canvas ref={globeRef} className={styles.globe} aria-hidden="true" />
            <ul ref={chipsRef} className={styles.chips} aria-hidden="true">
              {stops.map((stop) => (
                <li key={stop.at.join()} className={styles.chip}>
                  <span className={styles.chipLabel}>
                    <span>{stop.name}</span>
                    <span>{stop.alt}</span>
                  </span>
                  <SampleTag show={stop.sample} />
                </li>
              ))}
            </ul>
          </div>
          <canvas ref={canvasRef} className={styles.sky} aria-hidden="true" />
          <div className={styles.copy}>
            <h1 ref={titleRef} className={styles.title} aria-label={LABEL}>
              <span className={styles.before} aria-hidden="true">
                <span ref={sealRef} className={styles.seal} />
              </span>
              <span className={styles.after} aria-hidden="true">
                {typed(HERO_COPY.tagline, <span ref={slotRef} className={styles.slot} />)}
              </span>
            </h1>
          </div>
          {/* The h1's label already says it, so this is for the eye only. */}
          <p ref={captionRef} className={styles.caption} aria-hidden="true">
            {spelt(HERO_COPY.caption)}
          </p>
          <span ref={orbitRef} className={styles.orbit} aria-hidden="true" />
          <div ref={storyRef} className={styles.story}>
            <h2 className={styles.storyTitle}>{GLOBE_COPY.title}</h2>
            <div className={styles.storyAside}>
              <p className={styles.storyBody}>{GLOBE_COPY.body}</p>
              <Link className={styles.storyLink} to={GLOBE_COPY.link.href}>
                {GLOBE_COPY.link.label}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
      <canvas ref={seamRef} className={styles.seam} aria-hidden="true" />
    </section>
  )
}
