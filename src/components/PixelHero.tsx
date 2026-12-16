import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useOutletContext } from 'react-router'
import handArt from '../assets/hand/hand.png'
import { GLOBE_COPY, HERO_COPY } from '../content/home'
import { BEND_KNOTS, type FieldGeometry, type FieldPicture } from '../dither-field'
import { swellLines } from '../dither-field/shapes'
import {
  createPrintLayer,
  FIELD_MAX_DPR,
  type FieldDensity,
  type LightImage,
  type PrintGeometry,
  type PrintLayer,
} from '../dither-field/printLayer'
import {
  airAt,
  GLOBE_SAMPLES,
  globeReady,
  limbLines,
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
import type { HeroPainted, StoryJob } from '../lib/heroPaint'
import { HeroPaintClient } from '../lib/heroPaintClient'
import { HOME_TALL } from '../lib/pageGround'
import { scrollPageTo } from '../lib/smoothScroll'
import { lightImage, paintTile, tilePicture, type TileState } from '../lib/travellerLight'
import { reducedMotion } from '../lib/useInView'
import {
  BEATS,
  bendInto,
  chipPlaces,
  chipsFor,
  discThrough,
  GLOBE_CELL,
  LIMB,
  limbOf,
  marksOf,
  MORPH,
  MORPH_SCREENS,
  morphPose,
  STORY_SCREENS,
  storyLook,
  storyPose,
  sway,
  viewOf,
  worldStops,
  type ChipPlace,
  type ChipsAt,
  type Disc,
  type GlobeLayout,
  type GlobePose,
  type Lines,
  type MorphPose,
} from '../lib/pixelGlobe'
import { HAND_SCREENS, handLayout, handPose, type Art, type HandLayout } from '../lib/pixelHand'
import { ARRIVED_MS, clamp01, DRIFT_FPS, driftAt, emptyOpening, opening } from '../lib/pixelHero'
import type { LayoutOutlet } from './Layout'
import styles from './PixelHero.module.css'

/** What the heading says, for those who hear it: the tagline along the first screen's foot. */
const LABEL = HERO_COPY.caption

/** The shares of the whole hold that are the morph's (the first screen into the cover), the globe's story's and the hand's. */
const WHOLE = MORPH_SCREENS + STORY_SCREENS + HAND_SCREENS
const MORPH_SHARE = MORPH_SCREENS / WHOLE
const STORY_SHARE = STORY_SCREENS / WHOLE
const HAND_SHARE = HAND_SCREENS / WHOLE
/** How far into the story the hand's picture starts to load, so it's in before the hand comes up. */
const ART_LOAD = 0.3
/** The route's most samples: a sample a cell over as much of the globe as it crosses. */
const ROUTE_SAMPLES = 160_000
/** The traveller: a square of the first screen's light, this many pins across (its ring of the ground is globeLight's paintMarks'). */
const TRAVELLER_PINS = 2
/** The story's copy comes up a line at a time: its title, its line, its way on. */
const COPY_LINES = 3
/**
 * What drawing the globe's screen (painting and printing) may cost a frame, in ms, before what
 * moves on it with time moves on every second beat, and every third.
 */
const GLOBE_BUDGET = [8, 16] as const
/** What finishing the globe's maps may take of a frame, in ms, when the globe is wanted before the page was idle long enough to make them. */
const PREPARE_MS = 4

/** How many letters a line has, its spaces left out. */
const lettersIn = (text: string) => text.replaceAll(' ', '').length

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
 * The landing's first screen, and everything after it, drawn in the print: every mark a cell of
 * the site's field's own lattice, turned 14.9 degrees, one flat ink each, toned only by the ordered
 * dither (dither-field). The painters (lib/globeLight, lib/handLight, lib/travellerLight) paint
 * light, three amounts and a cover for each point; a print layer for each canvas
 * (dither-field/printLayer) turns it into cells that fall exactly on the field's behind it. The
 * type over it comes and goes a whole letter or line at a time, never in a fade.
 *
 * The field fills the first screen: a night sky over currents of light rolling across its lower
 * half, red and white-hot over blue (dither-field's swell), the poster's planet seen edge on. The
 * line "Anyone can build anything", the page's heading, types in along its foot as the field comes
 * up.
 *
 * Scrolling turns the swell into the planet in place, in one gesture a screen long (lib/pixelGlobe's
 * morph), with nothing taken away and nothing flying in. The line goes a letter at a time from its
 * first. The swell's red edge and its white crest are pulled onto the planet's air: its crest arches
 * up into the planet's lit edge, its bands become the air, red haze thinning into yellow and white
 * and then the cool day, and the blue under it the face, calm sea and deeper blue land, the cloud
 * coming up out of it in soft swirls. The planet's disc settles under it from the one the swell's
 * edge already traces to the cover's, its edge across the top third of the screen and home up its
 * face under it. All of it happens in the field's own cells: the page paints the planet's light and
 * hands it to the field, which bends its swell to meet it and hands its cells over to the planet one
 * at a time, each once, in an even order sweeping down from the planet's edge, so every cell shows
 * either the swell's ink or the planet's, never an ink of neither. At the cover every cell is the
 * planet's, and this screen's canvas takes it over with the same cells while the field goes to its
 * night. (Where the field can't take a picture, without WebGL2, the planet is printed here over the
 * swell a share of its cells at a time instead.)
 *
 * From the cover the globe settles on home, Boston, then draws back to a small one hanging in the
 * night and turns east, the light swinging round in front of it, a faint current of weather coming
 * up behind it, and the copy comes up under it a line at a time. As it turns, arcs run out from
 * Boston one after another to the cities our builders come from (content/places' WORLD_PLACES),
 * each as the turn brings it into view: white lines in whole cells cased in the night, lifted off
 * the ground like flights, each flown by a square of the first screen's light in its ring of the
 * ground, which lands as the city's pin comes in and comes together at home again for the next.
 * Each place's name sits beside its pin, clear of the pins, of each other and of the copy: home's
 * and the last few cities' (on a phone, the last one's). The light is let down under the top bar,
 * so its name reads.
 *
 * Held on again, the copy, the pins and the arcs go, the weather drains away, and the globe comes
 * down into a hand that rises out of the dark to meet it (lib/handLight): the team's reference, a
 * hand in white dots, its tone read off its dots two dots across and printed as the globe's face
 * is, along the cool ramp, white with cyan where it is lit, royal and cyan through its middle and
 * dusk and night in its shadows. It is a dark shape at first, and climbs the ramp as the globe
 * comes down and its light comes up. The fingers close round the globe as it lands, the one the
 * reference shows in front of it over its face, and then the hand lives: its fingers stroke the
 * globe one after another, the light streams out of it in single cells, embers leave its sunlit
 * edge, specks orbit it. Then the page lets go, and under the screen the night thins out cell by
 * cell into the page's own ground.
 *
 * The geometry and timing are all in lib/pixelHero, lib/pixelGlobe and lib/pixelHand; this
 * measures, reads the scroll, paints and prints, and tells the field how much of itself to draw and
 * what to hand its cells over to. Its loop makes nothing new a frame that it can keep from the last. Under
 * reduced motion nothing is held: the first screen as it stands, the swell and its line, then the
 * finished globe with its copy, a screen each, and the night thinning out below.
 */
export function PixelHero() {
  const stickyRef = useRef<HTMLDivElement>(null)
  const captionRef = useRef<HTMLHeadingElement>(null)
  const ballRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<HTMLCanvasElement>(null)
  const chipsRef = useRef<HTMLUListElement>(null)
  const storyRef = useRef<HTMLDivElement>(null)
  const orbitRef = useRef<HTMLSpanElement>(null)
  const seamRef = useRef<HTMLCanvasElement>(null)
  // Read once, on the first render, so the markup and the drawing agree for the page's life.
  const [still] = useState(() => typeof window !== 'undefined' && reducedMotion())
  const stops = useMemo(() => worldStops(), [])
  const outlet = useOutletContext<LayoutOutlet | undefined>()
  const setFieldReveal = outlet?.setFieldReveal
  const setFieldPicture = outlet?.setFieldPicture
  const watchFieldGeometry = outlet?.watchFieldGeometry

  useEffect(() => {
    const sticky = stickyRef.current
    const track = sticky?.parentElement
    const caption = captionRef.current
    const ball = ballRef.current
    const globe = globeRef.current
    const chipList = chipsRef.current
    const story = storyRef.current
    const orbit = orbitRef.current
    const seam = seamRef.current
    const ink = globe?.getContext('2d')
    const seamInk = seam?.getContext('2d')
    if (!sticky || !track || !caption || !ball || !globe || !chipList || !story || !orbit || !seam || !ink || !seamInk) return
    const chips = [...chipList.children] as HTMLElement[]
    const captionLetters = lettersIn(HERO_COPY.caption)
    // The top bar, which the globe's light is let down under so its name reads on the night.
    const bar = document.querySelector('header')
    // The landing's picture on a tall screen is a part of its width, as the field shows it.
    const tall = window.matchMedia(HOME_TALL.query)
    // Cleared once the effect is cleaned up: whatever comes back after that does nothing.
    const life = { alive: true, worker: null as Worker | null }

    // One print layer for each canvas, its cells on the field's lattice wherever the canvas is.
    const globePrint = createPrintLayer()
    const seamPrint = createPrintLayer()
    const layers = [globePrint, seamPrint]

    const mounted = performance.now()
    // Everything the loop keeps between frames, in one place, made once.
    const run = {
      /** The first screen as it comes up and its line goes, written each frame. */
      opening: emptyOpening(),
      /** The field behind the screen as last asked for: how much of it, round which point. */
      reveal: new FrameKey(3),
      /** The custom properties last set on the sticky and the caption. */
      vars: new Map<string, number>(),
      captionVars: new Map<string, number>(),
      /** The field's own density, once it has drawn: the canvases are drawn at it, and their cells are its cells. */
      field: null as FieldDensity | null,
      /** The field's screen, CSS px: the viewport, which its picture is stretched over. */
      fieldWidth: 0,
      fieldHeight: 0,
      /** Device px per CSS px the canvases are drawn at: the field's, or the screen's up to the field's most until the field has drawn. */
      dpr: 1,
      /** A cell's side in CSS px: the field's grain on this screen. */
      grain: 1.5,
      /** The pending frame, if any: one at a time. */
      frame: 0,
      visible: true,
      seamVisible: false,
      /** Something on screen moves with time: the morph's planet, the globe's sway, the hand, the seam. */
      idle: false,
      /** The drift's tick, counted at DRIFT_FPS since the page opened. */
      beat: 0,
      globe: null as GlobeLayout | null,
      /** Where the weather may lie behind the globe: under the bar and over the copy. */
      clear: { top: 0, bottom: 0 },
      /** The size the globe's screen's pictures were made for, so a measure that changes nothing keeps them. */
      made: { width: 0, height: 0, grain: 0 },
      /** The story's light: the sky's band, the globe, the arcs and pins (and the traveller's ring), the traveller. */
      sky: null as LightImage | null,
      planet: null as LightImage | null,
      route: null as LightImage | null,
      traveller: lightImage(64 * 64),
      travellerState: { box: { x: 0, y: 0, size: 0 }, seconds: 0 } as TileState,
      globeKey: new FrameKey(8),
      /** Where the globe's canvas is on the screen, CSS px, as last read. */
      globeAt: { x: 0, y: 0 },
      /** The top bar on the screen, CSS px, measured with the page; and on the globe's canvas, each frame. */
      barAt: { left: 0, top: 0, right: 0, bottom: 0 } as GlobeBox,
      bar: { left: 0, top: 0, right: 0, bottom: 0 } as GlobeBox,
      /** The globe's canvas holds nothing: cleared during the morph, or while off the screen. */
      globeBare: false,
      /** The story as the globe's screen last drew it: the globe's disc, and what's left of the copy. */
      story: { disc: { cx: 0, cy: 0, r: 0 }, copy: 0, keep: 1, told: null as GlobePose | null },
      /** What drawing the globe's screen costs here, in ms, smoothed, and how many beats what moves on it moves on at a time. */
      globeCost: 0,
      globeStep: 1,
      /**
       * The morph: its pose, written each frame; the disc the swell's red edge traces, which it
       * settles from; the cover it settles to, and the cover's air, kept all the way; the swell's
       * lines and the planet's at each column of the bend, CSS px down the viewport; the picture
       * handed to the field, its light a view of the planet's laid on the viewport; whether the
       * field took it; and what it was last painted for.
       */
      morph: { disc: { cx: 0, cy: 0, r: 0 }, bend: 0, mix: 0, caption: 0 } as MorphPose,
      start: { cx: 0, cy: 0, r: 1 } as Disc,
      cover: { cx: 0, cy: 0, r: 1 } as Disc,
      coverAir: 0,
      swellAt: Array.from({ length: BEND_KNOTS }, (): Lines => ({ red: 0, crest: 0 })),
      planetAt: Array.from({ length: BEND_KNOTS }, (): Lines => ({ red: 0, crest: 0 })),
      picture: { image: { width: 0, height: 0, data: new Float32Array(0), x: 0, y: 0, scale: 1 }, version: 0, mix: 0, bend: new Float32Array(BEND_KNOTS * 4) } as FieldPicture,
      /** The picture as the field was last asked to show it: none, or this one. */
      pictureOn: false,
      fieldTakes: true,
      /** How far the idle warm-up has got: the planet painted once, then printed once. */
      warmed: 0,
      morphKey: new FrameKey(8),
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
      /**
       * Painting off the page's thread (lib/heroPaintClient): a job owed because the last one was
       * still out when the frame changed; which of the jobs out may still be printed (a print made
       * since, or the screen put away, leaves the older ones behind); what the screen shows as last
       * printed, which the field's reveal follows; the planet the field is reading, kept until the
       * next replaces it; the story's job, filled in each time; and the morph's bend, kept for the
       * planet it goes with.
       */
      owed: false,
      gen: 0,
      showing: 'bare' as 'bare' | 'morph' | 'story',
      morphShown: null as HeroPainted | null,
      storyJob: { kind: 'story', sky: null, globe: null, marks: null, traveller: null } as unknown as StoryJob,
      nextBend: new Float32Array(BEND_KNOTS * 4),
    }

    // The painter, on its own thread where it can be: each job it paints back draws the next frame.
    const painter = new HeroPaintClient(() => {
      if (life.alive) kick()
    })

    // The slow work, done while the page is idle before it's needed: the traveller's picture of the
    // field, and the globe's maps of the world.
    const stopTile = still
      ? () => undefined
      : whenIdle(() => {
          tilePicture()
          return true
        })
    // With the painter on its own thread, the maps are made there and handed over.
    const stopGlobe = painter.offThread ? () => undefined : whenIdle((budget) => prepareGlobe(budget))

    /**
     * The morph's geometry for this screen: the swell's two lines at each column of the bend, as the
     * field draws them over the viewport; the disc its red edge traces, on the globe's canvas; and
     * the cover with its air.
     */
    const measureMorph = () => {
      const layout = run.globe
      if (!layout) return
      const width = run.fieldWidth || window.innerWidth
      const height = run.fieldHeight || window.innerHeight
      const span = tall.matches ? HOME_TALL.span : undefined
      for (let k = 0; k < BEND_KNOTS; k++) {
        const lines = swellLines(k / (BEND_KNOTS - 1), span)
        run.swellAt[k]!.red = lines.red * height
        run.swellAt[k]!.crest = lines.crest * height
      }
      const at = run.globeAt
      run.start = discThrough(layout.width, layout.height, (x) => swellLines((x + at.x) / width, span).red * height - at.y)
      run.cover = limbOf(layout.width, layout.height)
      run.coverAir = airAt(run.cover.r, layout.width, layout.height)
      run.morphKey.reset()
    }

    /** The globe's screen: where it rests, its pictures of light, the chips' sizes, the seam. */
    const measureGlobe = () => {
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
      run.globe = { width, height, cell, rest: { cx: width / 2, cy: top + Math.max(room, r * 2) / 2, r } }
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
        painter.setSize({ width, height, grain })
      }
      run.planet ??= roomFor(GLOBE_SAMPLES, grain)
      run.route ??= roomFor(ROUTE_SAMPLES, grain)
      if (!still) run.handLayout = handLayout(width, height, top, run.dpr)
      measureMorph()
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
      // As the field draws: at its own density (the screen's, up to two device px a CSS px), and on
      // a denser screen each px stretched whole (the canvases are pixelated), so the cells meet the
      // field's.
      run.dpr = run.field?.dpr ?? Math.min(FIELD_MAX_DPR, window.devicePixelRatio || 1)
      measureGlobe()
    }

    /** How far down the hold the page is, 0 to 1, the morph, the story and the hand together. */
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

    /** The globe's canvas emptied, and the chips and the copy put away: the field shows through. */
    const bare = () => {
      setVar(sticky, '--copy', 0, run.vars)
      run.copy = 0
      story.toggleAttribute('data-up', false)
      if (run.globeBare) return
      ink.clearRect(0, 0, globe.width, globe.height)
      showChips(null)
      run.globeBare = true
      run.globeKey.reset()
    }

    /** Leaves any job out behind: what it paints is not printed. */
    const drop = () => {
      run.gen++
      run.owed = false
      painter.forget()
    }

    /**
     * The field behind the screen, as the screen shows it: coming up out from the middle on load,
     * then all of it through the morph, only its night once the story is printed. Off the screen,
     * the field is the page's again. Set again whenever what the screen shows changes, in step with
     * the print.
     */
    const applyReveal = () => {
      if (still || !setFieldReveal || !run.globe) return
      const level = !run.visible ? 1 : run.showing === 'story' ? 0 : run.opening.field
      const x = level > 0 && level < 1 ? Math.round(run.globeAt.x + run.globe.width / 2) : 0
      const y = level > 0 && level < 1 ? Math.round(run.globeAt.y + run.globe.height / 2) : 0
      if (run.reveal.begin().add(level).add(x).add(y).changed()) setFieldReveal(level >= 1 ? null : { level, x, y })
    }

    /** The top bar on the globe's canvas: the light is let down under it, so its name reads on the night. */
    const barOnGlobe = () => {
      const barBox = run.bar
      barBox.left = run.barAt.left - run.globeAt.x
      barBox.top = run.barAt.top - run.globeAt.y
      barBox.right = run.barAt.right - run.globeAt.x
      barBox.bottom = run.barAt.bottom - run.globeAt.y
      return barBox
    }

    /** Hands the field its picture, or takes it back; asks only when that changes. */
    const showPicture = (on: boolean) => {
      if (on) run.fieldTakes = setFieldPicture?.(run.picture) ?? false
      else if (run.pictureOn) setFieldPicture?.(null)
      run.pictureOn = on
    }

    /**
     * The morph `t` of the way from the first screen to the cover (0 to 1, both ends left out): the
     * planet painted where it has settled to, with the cover's air, and handed to the field with the
     * bend that pulls the swell's lines onto it and how much of the light is its. Where the field
     * can't take it, printed here over the swell instead, a share of its cells at a time.
     */
    const drawMorph = (t: number) => {
      const layout = run.globe
      const planet = run.planet
      if (!layout || !planet || !run.visible) return
      const away = painter.offThread
      const ready = away ? painter.ready : globeReady()
      const beat = Math.floor(run.beat / run.globeStep) * run.globeStep
      const key = run.morphKey.begin().add(t).add(beat).add(layout.width).add(layout.height).add(run.fieldWidth).add(run.fieldHeight).add(ready ? 1 : 0)
      if (!key.changed() && !run.owed && (run.pictureOn || !run.fieldTakes)) return
      // One job out at a time: a frame that changes while it is out is painted when it comes back.
      if (away && !painter.idle) {
        run.owed = true
        return
      }
      run.owed = false
      const began = performance.now()
      const { width, height } = layout
      const pose = morphPose(layout, t, run.start, run.morph)
      const seconds = beat / DRIFT_FPS
      // The cover's view the whole way, its idle sway kept to the size it is on the cover's disc, so
      // the face drifts no faster on screen on the bigger one it settles from.
      const [lon, lat] = storyLook(stops, 0, 0, LIMB.lean)
      const [dl, dp] = sway(seconds)
      const keep = run.cover.r / Math.max(run.cover.r, pose.disc.r)
      const light = run.globeLight
      light.disc = pose.disc
      light.view = viewOf([lon + dl * keep, lat + dp * keep])
      light.seconds = seconds
      light.width = width
      light.height = height
      light.grain = run.grain
      light.bar = barOnGlobe()
      light.route = null
      light.air = run.coverAir
      for (const spark of light.sparks) spark.shown = 0

      // The bend: at each column across the viewport, the swell's lines and the planet's, which the
      // swell's are pulled onto. Kept with the planet it goes with until that is shown.
      const at = run.globeAt
      const atX = at.x
      const atY = at.y
      const fieldWidth = run.fieldWidth || window.innerWidth
      const fieldHeight = run.fieldHeight || window.innerHeight
      for (let k = 0; k < BEND_KNOTS; k++) {
        const lines = limbLines(pose.disc, (k / (BEND_KNOTS - 1)) * fieldWidth - atX, width, height, run.coverAir)
        run.planetAt[k]!.red = lines.red + atY
        run.planetAt[k]!.crest = lines.crest + atY
      }
      bendInto(run.nextBend, run.swellAt, run.planetAt, pose.bend, fieldHeight)
      const mix = pose.mix
      const gen = run.gen

      /** The planet as painted (null before the maps are made) handed to the field with its bend, or printed here. */
      const finish = (painted: LightImage | null, ms: number) => {
        const picture = run.picture
        picture.bend!.set(run.nextBend)
        picture.mix = painted ? mix : 0
        // The planet's light, laid on the viewport where the globe's canvas is.
        const image = picture.image
        if (painted) image.data = painted.data
        image.width = painted ? painted.width : 0
        image.height = painted ? painted.height : 0
        image.x = (painted?.x ?? 0) + atX
        image.y = (painted?.y ?? 0) + atY
        image.scale = painted?.scale ?? 1
        picture.version++
        showPicture(true)
        run.showing = 'morph'
        if (run.fieldTakes) bare()
        else if (painted) {
          // No field to take it: the planet printed over the swell, a share of its cells.
          for (let k = 3, n = painted.width * painted.height * 4; k < n; k += 4) painted.data[k] = painted.data[k]! * mix
          run.globeBare = false
          run.globeKey.reset()
          globePrint.begin({ time: seconds })
          globePrint.print(painted)
          globePrint.end(ink)
        }
        applyReveal()
        run.globeCost = run.globeCost * 0.9 + ms * 0.1
        run.globeStep = run.globeCost < GLOBE_BUDGET[0] ? 1 : run.globeCost < GLOBE_BUDGET[1] ? 2 : 3
      }

      if (away) {
        painter.paint({ kind: 'morph', globe: light }, (painted) => {
          if (gen !== run.gen || !life.alive) {
            painter.recycle(painted)
            return
          }
          const shown = performance.now()
          finish(painted.planet, painted.ms)
          // The planet the field read before this one is no longer read: it can be painted into again.
          painter.recycle(run.morphShown)
          run.morphShown = painted
          run.globeCost += (performance.now() - shown) * 0.1
        })
        light.air = undefined
        return
      }
      const painted = paintGlobe(planet, light)
      light.air = undefined
      finish(painted ? planet : null, 0)
      run.globeCost += (performance.now() - began) * 0.1
      run.globeStep = run.globeCost < GLOBE_BUDGET[0] ? 1 : run.globeCost < GLOBE_BUDGET[1] ? 2 : 3
    }

    /** The story printed: the field lets its picture go and goes to its night, in the same frame. */
    const showStory = () => {
      run.showing = 'story'
      showPicture(false)
      applyReveal()
    }

    /** A frame of the story painted off the page's thread, printed as drawGlobe prints its own, bottom up. */
    const printStory = (painted: HeroPainted, seconds: number, places: readonly ChipPlace[]) => {
      run.globeBare = false
      globePrint.begin({ time: seconds })
      if (painted.sky) globePrint.print(painted.sky)
      if (painted.planet) globePrint.print(painted.planet)
      if (painted.route) globePrint.print(painted.route)
      if (painted.traveller) globePrint.print(painted.traveller)
      globePrint.end(ink)
      showChips(places)
      showStory()
    }

    /**
     * The story at `progress`, and the hand `hand` through its own scroll after it, printed if
     * anything in them moved since the last frame.
     */
    const drawGlobe = (progress: number, hand: number) => {
      const layout = run.globe
      const { sky, planet, route } = run
      if (!layout || !sky || !planet || !route) return null
      const told = storyPose(layout, progress, stops)
      // Into the hand: the copy, the pins and the arcs go, and the globe comes down into the palm.
      const h = hand > 0 && run.handLayout ? handPose(layout.height, layout.rest, run.handLayout.palm, hand) : null
      // Before the hand comes up, painted off the page's thread where it can be; the hand's stretch
      // is painted here.
      const away = h === null && !still && painter.offThread
      const ready = away ? painter.ready : globeReady()
      const kept = run.story
      kept.told = told
      kept.keep = h ? h.keep : 1
      kept.copy = told.copy * kept.keep
      const disc = h ? h.disc : told.disc
      kept.disc.cx = disc.cx
      kept.disc.cy = disc.cy
      kept.disc.r = disc.r
      // The copy comes and goes a line at a time.
      const lines = Math.round(kept.copy * COPY_LINES)
      setVar(sticky, '--copy', lines, run.vars)
      run.copy = lines / COPY_LINES
      story.toggleAttribute('data-up', lines >= COPY_LINES)
      if (!run.visible) return kept
      // What moves with time moves on a beat at a time where drawing all this is cheap, every
      // second or third where it isn't, so the page keeps up.
      const beat = Math.floor(run.beat / run.globeStep) * run.globeStep
      const key = run.globeKey.begin().add(progress).add(hand).add(beat).add(layout.width).add(layout.height)
      if (!key.add(run.hand ? 1 : 0).add(ready ? 1 : 0).changed() && !run.owed) return kept
      // One job out at a time: a frame that changes while it is out is painted when it comes back.
      if (away && !painter.idle) {
        run.owed = true
        return kept
      }
      run.owed = false
      run.globeBare = false
      const geometry = globePrint.geometry
      if (!geometry) return kept
      const began = performance.now()
      const { width, height } = layout
      const grain = run.grain
      const seconds = still ? 0 : beat / DRIFT_FPS
      const [lon, lat] = storyLook(stops, progress, h?.turn ?? 0, told.lean)
      const [dl, dp] = still ? [0, 0] : sway(seconds)
      const view = viewOf([lon + dl, lat + dp])
      const marked = marksOf(told, stops, view)
      const barBox = barOnGlobe()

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
        skyOn = away || paintSky(sky, light)
      }

      // The planet, painted before the hand, whose light round it is read from it. Until its maps
      // are made it paints nothing.
      const light = run.globeLight
      light.disc = kept.disc
      light.view = view
      light.seconds = seconds
      light.width = width
      light.height = height
      light.grain = grain
      light.bar = barBox
      light.route = marked.flown
      light.trail = kept.keep
      for (let i = 0; i < light.sparks.length; i++) light.sparks[i]!.shown = (told.shown[i] ?? 0) * kept.keep
      const painted = !away && paintGlobe(planet, light)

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

      // The arcs and the pins over them, the traveller's ring, and the chips' leaders; under the
      // hand they go out a cell at a time. The traveller, a square of the first screen's light,
      // flies each arc in turn over its point, inside its ring.
      const at = marked.traveller
      const travelled = told.traveller.shown * kept.keep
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
      // Each chip beside its pin, clear of the pins, the traveller, each other and the copy: home's
      // and the cities' last landed.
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
      chipsAt.only = chipsFor(width, run.chipIn, run.chipOnly)
      chipsAt.top = run.clear.top
      chipsAt.bottom = run.clear.bottom
      const places = chipPlaces(chipsAt, run.chipPlaces)
      const leaders = run.leaders
      leaders.length = 0
      for (let i = 0; i < places.length; i++) if (places[i]!.on && places[i]!.leader) leaders.push(places[i]!)
      marks.leaders = leaders
      if (away) {
        // Painted on the painter's thread, and printed when it comes back.
        const job = run.storyJob
        job.sky = skyOn ? run.skyLight : null
        job.globe = light
        job.marks = marks
        job.traveller = travelling ? { state, grain, shown: travelled } : null
        const gen = run.gen
        painter.paint(job, (back) => {
          if (gen !== run.gen || !life.alive || !globePrint.geometry) {
            painter.recycle(back)
            return
          }
          const shown = performance.now()
          printStory(back, seconds, places)
          painter.recycle(back)
          run.globeCost = run.globeCost * 0.9 + (back.ms + performance.now() - shown) * 0.1
          run.globeStep = run.globeCost < GLOBE_BUDGET[0] ? 1 : run.globeCost < GLOBE_BUDGET[1] ? 2 : 3
        })
        return kept
      }
      // Printed here, after any job still out, which is left behind.
      drop()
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
        // The hand, its tone along the cool ramp as the globe's face is, every cell of it inked.
        globePrint.print(rowsInto(run.handRows, layers.hand, litRows(layers, 'hand', run.rows)))
        const count = handCellsOn(layers, geometry.originX, geometry.originY, grain, run.handCells)
        if (count > 0) globePrint.cells(run.handCells, count)
      }
      globePrint.end(ink)
      showChips(places)
      showStory()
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

    /**
     * Done once, while the page is idle after the first screen has come up and before the reader
     * scrolls: the planet painted at the cover, then printed here and wiped, each in its own idle
     * moment. The first painting and the first print each cost a few frames' worth (the painter's
     * code not yet fast, the print's textures not yet made), and this keeps that cost out of the
     * morph's first frame and the hand-off.
     */
    const warm = () => {
      if (!life.alive || run.warmed >= 2) return true
      const layout = run.globe
      const planet = run.planet
      const away = painter.offThread
      if (performance.now() - mounted < ARRIVED_MS || !(away ? painter.ready : globeReady()) || !layout || !planet || !globePrint.geometry) return false
      // Already scrolling: the morph has done it.
      if (progressNow() > 0 || !run.globeBare) return true
      // Painted off the page's thread, the planet's first painting costs the page nothing: only its
      // first print is done ahead, when the painting comes back.
      if (away) {
        if (run.warmed === 1 || !painter.idle) return false
        run.warmed = 1
      }
      if (run.warmed === 0 || away) {
        const light = run.globeLight
        light.disc = run.cover
        light.view = viewOf(storyLook(stops, 0, 0, LIMB.lean))
        light.seconds = 0
        light.width = layout.width
        light.height = layout.height
        light.grain = run.grain
        light.bar = barOnGlobe()
        light.route = null
        light.air = run.coverAir
        for (const spark of light.sparks) spark.shown = 0
        if (away) {
          painter.paint({ kind: 'morph', globe: light }, (painted) => {
            run.warmed = 2
            if (life.alive && painted.planet && run.globeBare && globePrint.geometry && progressNow() <= 0) {
              globePrint.begin({ time: 0 })
              globePrint.print(painted.planet)
              globePrint.end(ink)
              ink.clearRect(0, 0, globe.width, globe.height)
              run.globeKey.reset()
            }
            painter.recycle(painted)
          })
          light.air = undefined
          return false
        }
        paintGlobe(planet, light)
        light.air = undefined
      } else {
        globePrint.begin({ time: 0 })
        globePrint.print(planet)
        globePrint.end(ink)
        ink.clearRect(0, 0, globe.width, globe.height)
        run.globeKey.reset()
      }
      run.warmed++
      return run.warmed >= 2
    }
    const stopWarm = still ? () => undefined : whenIdle(warm)

    const tick = () => {
      run.frame = 0
      if (!life.alive || !run.globe) return
      const now = performance.now()
      const ms = still ? Infinity : now - mounted
      run.beat = still ? 0 : Math.floor((ms * DRIFT_FPS) / 1000)
      // Read the page first: where the hold is, and where each canvas is on the screen.
      const whole = progressNow()
      if (follow(globePrint, globe, run.globe.width, run.globe.height, run.globeAt)) {
        run.globeKey.reset()
        run.morphKey.reset()
      }
      const seamMoved = run.seamVisible && follow(seamPrint, seam, run.globe.width, run.seamDepth)
      // The morph, the story after it, and the hand after that, each 0 to 1 through its own scroll.
      const t = still ? 1 : clamp01(whole / MORPH_SHARE)
      const later = still ? 1 : clamp01((whole - MORPH_SHARE) / STORY_SHARE)
      const hand = still ? 0 : clamp01((whole - MORPH_SHARE - STORY_SHARE) / HAND_SHARE)
      if (later >= ART_LOAD) loadArt()
      // The globe wanted before the page was idle long enough to make its maps: a few ms a frame
      // toward them.
      if (t > 0 && !globeReady() && !painter.offThread) prepareGlobe(PREPARE_MS)
      // Held still, the line stands on the first screen as it is.
      const open = opening(ms, still ? 0 : clamp01((t - MORPH.caption[0]) / (MORPH.caption[1] - MORPH.caption[0])), run.opening)
      // Between the first screen and the cover the field shows the morph; from the cover on, this
      // screen's canvas prints the globe and the field is only its night.
      const morphing = !still && run.visible && t > 0 && t < 1
      // The field lets the morph's picture go once the story is printed over it (drawGlobe), so the
      // two hand over in one frame however long the printing takes to come back.
      if (morphing) drawMorph(t)
      else {
        if (!run.visible || still || t <= 0) showPicture(false)
        if (t <= 0 && !still) {
          if (run.showing !== 'bare') drop()
          run.showing = 'bare'
          bare()
        } else drawGlobe(later, hand)
      }
      applyReveal()
      // The line at the foot types in with the field and goes a letter at a time as the morph begins.
      setVar(caption, '--in', Math.round(open.typed * captionLetters), run.captionVars)
      setVar(caption, '--out', Math.round(open.untyped * captionLetters), run.captionVars)
      if (run.seamVisible) drawSeam(seamMoved)
      run.idle = !still && ((run.visible && t > 0) || run.seamVisible)
      if (ms < ARRIVED_MS || run.idle) kick()
    }
    const kick = () => {
      if (life.alive && !run.frame) run.frame = requestAnimationFrame(tick)
    }

    // The field's density, once it has drawn and whenever it changes (another screen, a zoom): the
    // canvases are drawn at it and their cells laid on its lattice, so the two are one print. Its
    // screen too, which its swell is stretched over.
    const stopField = watchFieldGeometry?.((geometry: FieldGeometry) => {
      if (!life.alive) return
      const sized = run.fieldWidth !== geometry.width || run.fieldHeight !== geometry.height
      run.fieldWidth = geometry.width
      run.fieldHeight = geometry.height
      if (run.field && run.field.dpr === geometry.dpr && run.field.grainPx === geometry.grainPx) {
        if (sized) measureMorph()
        return
      }
      run.field = { dpr: geometry.dpr, grainPx: geometry.grainPx }
      for (const layer of layers) layer.setField(run.field)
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
    sizes.observe(story)
    // The copy's face changes its height when it arrives.
    void document.fonts?.ready.then(() => {
      if (!life.alive) return
      measure()
      kick()
    })
    const onTall = () => {
      measureMorph()
      kick()
    }
    tall.addEventListener('change', onTall)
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
      const share = MORPH_SHARE + STORY_SHARE * (BEATS.copy[1] + 0.02)
      scrollPageTo(window.scrollY + outer.top + travel * share, { instant: true })
    }
    story.addEventListener('focusin', onFocus)

    return () => {
      life.alive = false
      cancelAnimationFrame(run.frame)
      run.frame = 0
      stopTile()
      stopGlobe()
      stopWarm()
      stopField?.()
      life.worker?.terminate()
      life.worker = null
      sizes.disconnect()
      sight.disconnect()
      tall.removeEventListener('change', onTall)
      root.removeAttribute('data-bar-printed')
      document.removeEventListener('scroll', onScroll, { capture: true })
      story.removeEventListener('focusin', onFocus)
      painter.destroy()
      globePrint.destroy()
      seamPrint.destroy()
      setFieldPicture?.(null)
      setFieldReveal?.(null)
    }
  }, [still, stops, setFieldReveal, setFieldPicture, watchFieldGeometry])

  return (
    <section
      className={styles.stage}
      data-still={still || undefined}
      style={{ '--hold': MORPH_SCREENS, '--story': STORY_SCREENS, '--hand': HAND_SCREENS } as CSSProperties}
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
                    {stop.alt && <span>{stop.alt}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {/* The page's heading: its label says it whole, as its letters come and go one at a time. */}
          <h1 ref={captionRef} className={styles.caption} aria-label={LABEL}>
            <span aria-hidden="true">{spelt(HERO_COPY.caption)}</span>
          </h1>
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
