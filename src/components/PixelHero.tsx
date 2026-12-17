import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useOutletContext } from 'react-router'
import { GLOBE_COPY, HERO_COPY } from '../content/home'
import { CITY_PLACES, HOME_PLACE } from '../content/places'
import { BEND_KNOTS, TAKE, type FieldGeometry, type FieldPicture } from '../dither-field'
import { swellLines } from '../dither-field/shapes'
import {
  createPrintLayer,
  FIELD_MAX_DPR,
  ORDERED_CLEAR,
  type FieldDensity,
  type LightImage,
  type PrintGeometry,
  type PrintedCells,
  type PrintLayer,
} from '../dither-field/printLayer'
import {
  airAt,
  GLOBE_SAMPLES,
  globeReady,
  orbitOf,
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
import { cityModel } from '../lib/bostonMap'
import { cityCellsOn, cityCovers, cityImage, cityMarks, HEIGHT, paintCity, windowsFor, type CityLight, type CityMarks } from '../lib/cityLight'
import type { HeroPainted, StoryJob } from '../lib/heroPaint'
import { HeroPaintClient } from '../lib/heroPaintClient'
import { HOME_TALL } from '../lib/pageGround'
import { scrollPageTo } from '../lib/smoothScroll'
import { lightImage, paintTile, tilePicture, type TileState } from '../lib/travellerLight'
import { LET_GO, letGoOf, nightImage, paintNight, placeLeft } from '../lib/letGo'
import { assemblyCells, assemblyFront, type Assembly } from '../lib/reassemble'
import { Assembler } from '../lib/reassembleClient'
import { reducedMotion } from '../lib/useInView'
import {
  BEATS,
  bendInto,
  chipPlaces,
  curtainInto,
  EDGE_FRINGE,
  gatherInto,
  chipsFor,
  discThrough,
  frontCover,
  GLOBE_CELL,
  LIMB,
  limbOf,
  marksOf,
  MORPH,
  MORPH_SCREENS,
  DEFAULT_TRANSITION,
  morphPose,
  project,
  STORY_SCREENS,
  storyLook,
  storyPose,
  sway,
  toVec,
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
import { CITY_SCREENS, cityFrame, cityPose, landmarksSeen, placesSeen, seeGround, toPlane, type CityFrame, type CityPose, type Seen } from '../lib/pixelCity'
import { ARRIVED_MS, clamp01, DRIFT_FPS, driftAt, emptyOpening, opening } from '../lib/pixelHero'
import type { LayoutOutlet } from './Layout'
import styles from './PixelHero.module.css'

/** What the heading says, for those who hear it: the tagline along the first screen's foot. */
const LABEL = HERO_COPY.caption

/** The shares of the whole hold that are the morph's (the first screen into the cover), the globe's story's and the city's. */
const WHOLE = MORPH_SCREENS + STORY_SCREENS + CITY_SCREENS
const MORPH_SHARE = MORPH_SCREENS / WHOLE
const STORY_SHARE = STORY_SCREENS / WHOLE
const CITY_SHARE = CITY_SCREENS / WHOLE
/** Home on the city's plane, km: where Boston's pin is as the camera comes down on it. */
const HOME_ON_PLANE = toPlane(HOME_PLACE.at)
/** How many times a second the city's lights move on once it has settled: slowly, so it is calm and its frames cheap. */
const CITY_FPS = 8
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
 * dither (dither-field). The painters (lib/globeLight, lib/travellerLight, lib/cityLight) paint
 * light, three amounts and a cover for each point; a print layer for each canvas
 * (dither-field/printLayer) turns it into cells that fall exactly on the field's behind it. The
 * type over it comes and goes a whole letter or line at a time, never in a fade.
 *
 * The field fills the first screen: a night sky over currents of light rolling across its lower
 * half, red and white-hot over blue (dither-field's swell), the poster's planet seen edge on. The
 * line "Anyone can build anything", the page's heading, types in along its foot as the field comes
 * up.
 *
 * Scrolling turns the swell into the planet, in one gesture a screen long (lib/pixelGlobe's
 * morph), and the line goes a letter at a time from its first. The swell's own cells are
 * reassembled into the planet (transition f, lib/reassemble): the field's cells are read as
 * they are on the screen when the scroll starts, and each lit one travels, a whole cell at a time
 * in its own ink, down a lane out from the planet's middle into a cell of the cover, its red air
 * into the planet's air, its crest into its crest and its sea into its face; the field brings the
 * planet's own cell on as each lands, from the air down, so the end is the cover exactly. The page
 * paints the planet's light and hands it to the field with how it takes the cells. At the cover
 * every cell is the planet's, and this screen's canvas takes it over with the same cells while the
 * field goes to its night. (Where the field can't take a picture, without WebGL2, the planet is
 * printed here over the swell instead, coming in from its edge down behind a dithered front.)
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
 * Held on again, the copy, the pins and the arcs go, the weather drains away, and the globe turns
 * back west to Boston and comes down on it (lib/pixelCity), evenly in scale, as the light swings
 * round behind it and its night side comes up. Out of that night the country's lights come up round
 * Boston in place, mixed into the globe's sample by sample (lib/cityLight), and sharpen as it comes:
 * the continent's coast and cities, New England's towns and highways, the metro, then a web of
 * streets, then the river, the bridges and the campuses' footprints, until the campuses' buildings rise out of them
 * and the ground bends into a little planet of its own, the horizon curving round under the copy,
 * the near buildings large and leaning out, the far skyline small along the horizon. Its windows come on, and the
 * four campuses' pins and chips come in one after another, nearest first: Northeastern, Boston
 * University, MIT across the river and Harvard up it. The copy comes up in the sky over it a line
 * at a time. Then the city lives, slowly, a few windows going off and on, the towers' lights
 * blinking, the river glinting, and the page lets go: the campuses' names and pins go the way they
 * came in, backwards, and the night climbs the city from its foot, its dimmest light going first
 * (lib/letGo), while under the screen the night thins out cell by cell into the page's own ground.
 *
 * The geometry and timing are all in lib/pixelHero, lib/pixelGlobe and lib/pixelCity; this
 * measures, reads the scroll, paints and prints, and tells the field how much of itself to draw and
 * what to hand its cells over to. Its loop makes nothing new a frame that it can keep from the last. Under
 * reduced motion nothing is held: the first screen as it stands, the swell and its line, then the
 * finished globe with its copy, then the finished city with its campuses and copy, a screen each,
 * and the night thinning out below.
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
  const cityRef = useRef<HTMLDivElement>(null)
  const cityCanvasRef = useRef<HTMLCanvasElement>(null)
  const cityChipsRef = useRef<HTMLUListElement>(null)
  // Read once, on the first render, so the markup and the drawing agree for the page's life.
  const [still] = useState(() => typeof window !== 'undefined' && reducedMotion())
  const stops = useMemo(() => worldStops(), [])
  const outlet = useOutletContext<LayoutOutlet | undefined>()
  const setFieldReveal = outlet?.setFieldReveal
  const setFieldPicture = outlet?.setFieldPicture
  const readFieldPixels = outlet?.readFieldPixels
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
    const cityBox = cityRef.current
    const cityCanvas = cityCanvasRef.current
    const cityChipList = cityChipsRef.current
    const cityInk = cityCanvas?.getContext('2d')
    if (!sticky || !track || !caption || !ball || !globe || !chipList || !story || !orbit || !seam || !ink || !seamInk) return
    if (!cityBox || !cityCanvas || !cityChipList || !cityInk) return
    const chips = [...chipList.children] as HTMLElement[]
    const cityChips = [...cityChipList.children] as HTMLElement[]
    const captionLetters = lettersIn(HERO_COPY.caption)
    // The top bar, which the globe's light is let down under so its name reads on the night.
    const bar = document.querySelector('header')
    // The landing's picture on a tall screen is a part of its width, as the field shows it.
    const tall = window.matchMedia(HOME_TALL.query)
    // Cleared once the effect is cleaned up: whatever comes back after that does nothing.
    const life = { alive: true }

    // One print layer for each canvas, its cells on the field's lattice wherever the canvas is.
    const globePrint = createPrintLayer()
    const seamPrint = createPrintLayer()
    const cityPrint = createPrintLayer()
    const layers = [globePrint, seamPrint, cityPrint]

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
      /** Something on screen moves with time: the morph's planet, the globe's sway, the city's lights, the seam. */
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
      /** Where the globe's canvas was when the start was worked out (placeStart). */
      startAt: { x: Number.NaN, y: Number.NaN },
      cover: { cx: 0, cy: 0, r: 1 } as Disc,
      coverAir: 0,
      swellAt: Array.from({ length: BEND_KNOTS }, (): Lines => ({ red: 0, crest: 0 })),
      planetAt: Array.from({ length: BEND_KNOTS }, (): Lines => ({ red: 0, crest: 0 })),
      picture: {
        image: { width: 0, height: 0, data: new Float32Array(0), x: 0, y: 0, scale: 1 },
        version: 0,
        mix: 0,
        bend: new Float32Array(BEND_KNOTS * 4),
        take: new Float32Array(5),
        gather: null,
      } as FieldPicture,
      /** The swell gathered (transition a), kept here and handed to the field while it is. */
      gathered: new Float32Array(8),
      /**
       * The swell's cells on their way into the planet (transition f, lib/reassemble), made from the
       * field's cells as they were when the scroll began; and whether the field has been asked for them.
       */
      assembly: null as Assembly | null,
      asked: false,
      /** Whether the swell's cells are being reassembled here, on the CPU, where the field can't take the planet. */
      cpuAssembling: false,
      /** Whether the field's pixels have been asked for to reassemble its cells on the CPU (readFieldPixels). */
      cpuRead: false,
      /** The picture as the field was last asked to show it: none, or this one. */
      pictureOn: false,
      fieldTakes: true,
      /** Where the field can't take the planet: the part its front is passing, printed by the matrix (frontCover). */
      front: { width: 0, height: 0, data: new Float32Array(0), x: 0, y: 0, scale: 1 } as LightImage,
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
      /** How far the copy has come up, 0 to 1 a line at a time, to know whether focus inside it needs the page moved. */
      copy: 0,
      seamShape: { width: 0, height: 0, grain: 1.5, shift: 0 },
      seamPrinting: { time: 0 },
      /**
       * The city: its screen (the globe's while held, a screen of its own held still) and where it
       * settles there; where its canvas is; its light and cells as last painted, kept to print again
       * while only its life moves; its cells on the lattice; the campuses' pins and chips; and what
       * its canvas was last printed for.
       */
      city: { width: 0, height: 0, frame: null as CityFrame | null, at: { x: 0, y: 0 }, bare: true },
      /**
       * How far the page has let go of the held screen, 0 to 1 (lib/letGo), and the night printed
       * over the city as it goes.
       */
      letGo: 0,
      night: null as LightImage | null,
      cityLight: { camera: null as unknown as CityLight['camera'], width: 0, height: 0, grain: 1.5, mix: 0, globe: null, windows: [0.02, 0.02], fade: 0 } as CityLight,
      cityImage: null as LightImage | null,
      cityMarks: cityMarks(),
      /** The city as last painted: its light and cells, from the painter's thread or this one. */
      /** The city's print layer's geometry the painter was last asked to print it for (StoryJob's cityPrint). */
      cityPrintedFor: null as PrintGeometry | null,
      cityShown: null as { light: LightImage; marks: CityMarks; lights: number; painted: HeroPainted | null; printedFor: PrintGeometry | null } | null,
      cityCells: new Int32Array(0),
      cityPose: null as CityPose | null,
      cityKey: new FrameKey(6),
      cityLife: new FrameKey(4),
      citySeen: [] as Seen[],
      homeSeen: { x: 0, y: 0, depth: 0, seen: false } as Seen,
      cityPins: null as LightImage | null,
      cityMarksLight: { width: 0, height: 0, grain: 1.5, originX: 0, originY: 0, cell: GLOBE_CELL, pins: [...CITY_PLACES, HOME_PLACE].map((): Pin => ({ x: 0, y: 0, seen: false, shown: 0 })), route: [], trail: 0, traveller: null, leaders: null } as GlobeMarks & { pins: Pin[] },
      cityChipSizes: [] as { w: number; h: number }[],
      cityChipIn: CITY_PLACES.map(() => 0),
      cityChipPlaces: [] as ChipPlace[],
      /** The landmarks' boxes the campuses' names keep clear of (landmarksSeen). */
      cityClear: [] as number[],
      cityChipsAt: { width: 0, height: 0, disc: { cx: 0, cy: 0, r: 0 }, cell: GLOBE_CELL, grain: 1.5, pins: [], shown: [], sizes: [], traveller: null, only: null } as ChipsAt,
      cityLeaders: [] as Leader[],
      cityChipShown: cityChips.map(() => -1),
      cityChipAt: cityChips.map(() => ({ x: Number.NaN, y: Number.NaN })),
      cityVars: new Map<string, number>(),
      /** Whether the city's ground filled the screen last frame, so the globe wasn't painted under it. */
      cityCovered: false,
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
      /** How the planet takes the field's cells, and where the swell is gathered, for the planet painted next (FieldPicture's take and gather). */
      nextTake: new Float32Array(5),
      nextGather: new Float32Array(8),
    }

    // The reassembly's particles, worked out off the page's thread where they can be.
    const assembler = still ? null : new Assembler()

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
     * field draws them over the viewport; and the cover with its air. The disc the swell's red edge
     * traces is placeStart's.
     */
    const measureMorph = () => {
      const layout = run.globe
      if (!layout) return
      const height = run.fieldHeight || window.innerHeight
      const span = tall.matches ? HOME_TALL.span : undefined
      for (let k = 0; k < BEND_KNOTS; k++) {
        const lines = swellLines(k / (BEND_KNOTS - 1), span)
        run.swellAt[k]!.red = lines.red * height
        run.swellAt[k]!.crest = lines.crest * height
      }
      run.cover = limbOf(layout.width, layout.height)
      run.coverAir = airAt(run.cover.r, layout.width, layout.height)
      run.startAt.x = Number.NaN
      run.morphKey.reset()
      // The particles were worked out for a screen: dropped only if it is another one now, so a
      // measure that changes nothing (the copy's height, the fonts) leaves them on their way.
      const assembly = run.assembly
      const field = run.field
      if (
        assembly &&
        (!field ||
          assembly.dpr !== field.dpr ||
          assembly.grainPx !== field.grainPx ||
          assembly.width !== (run.fieldWidth || window.innerWidth) ||
          assembly.height !== height)
      ) {
        run.assembly = null
        run.asked = false
        run.cpuRead = false
      }
    }

    /**
     * The planet's cells for the reassembly (transition f), worked out ahead from a painting of the
     * cover, `painted`, on the globe's canvas at (`atX`, `atY`) on the viewport. Nothing is done if
     * they have been for this screen and cover.
     */
    const prepareAssembly = (painted: LightImage, atX: number, atY: number) => {
      const field = run.field
      if (!assembler || !field || !(painted.width > 0)) return
      const screen = { width: run.fieldWidth || window.innerWidth, height: run.fieldHeight || window.innerHeight, dpr: field.dpr, grainPx: field.grainPx }
      const cover = { cx: run.cover.cx + atX, cy: run.cover.cy + atY, r: run.cover.r, reach: run.coverAir * 4 }
      if (assembler.has(screen, cover)) return
      assembler.prepare(screen, { ...cover, picture: { ...painted, x: painted.x + atX, y: painted.y + atY } })
    }

    /**
     * The disc the swell's red edge traces, on the globe's canvas where it is now. Worked out again
     * whenever the canvas has moved since: the page can be measured while the held screen is
     * scrolled away (a resize, the fonts, the copy's height), and a disc kept from there would start
     * the morph from a planet far off the screen, its edge and its picture's bounds cutting across it.
     */
    const placeStart = () => {
      const layout = run.globe
      const at = run.globeAt
      if (!layout || (run.startAt.x === at.x && run.startAt.y === at.y)) return
      run.startAt.x = at.x
      run.startAt.y = at.y
      const width = run.fieldWidth || window.innerWidth
      const height = run.fieldHeight || window.innerHeight
      const span = tall.matches ? HOME_TALL.span : undefined
      run.start = discThrough(layout.width, layout.height, (x) => swellLines((x + at.x) / width, span).red * height - at.y)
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
      globeBare(false)
      // The pictures of light, made again only when the screen or its cells have changed size.
      const made = run.made
      if (made.width !== width || made.height !== height || made.grain !== grain) {
        made.width = width
        made.height = height
        made.grain = grain
        run.sky = skyImage(width, height, grain)
        run.seamLight = seamImage(width, height, grain)
        run.cityImage = null
        painter.setSize({ width, height, grain })
      }
      run.planet ??= roomFor(GLOBE_SAMPLES, grain)
      run.route ??= roomFor(ROUTE_SAMPLES, grain)
      measureMorph()
      measureCity()
    }

    /**
     * The city's screen: the globe's while the screen is held, and a screen of its own after the
     * globe's held still. Where it settles (pixelCity's cityFrame) is worked out here, between the
     * copy over it and the foot of the screen, with room under the nearest campus for its chip.
     */
    const measureCity = () => {
      const width = cityBox.clientWidth
      const height = cityBox.clientHeight
      if (!width || !height) return
      const box = cityBox.getBoundingClientRect()
      const scale = box.width / width || 1
      cityCanvas.width = Math.round(width * run.dpr)
      cityCanvas.height = Math.round(height * run.dpr)
      cityPrint.resize(width, height, run.dpr, box.left, box.top)
      run.city.at.x = box.left
      run.city.at.y = box.top
      run.city.width = width
      run.city.height = height
      // Under the top bar, with room for the horizon's glow; over the foot, with room for a label.
      // The bar is where it is on the screen, and the city's top is where it is when the city is
      // seen, at the screen's top, wherever the page is now: measured with the held screen scrolled
      // away (the fonts or a resize coming in late), the city was framed under where the bar would be.
      const barFoot = (bar?.getBoundingClientRect().bottom ?? 0) / scale
      const foot = Math.max(56, height * 0.1)
      run.city.frame = cityFrame(width, Math.min(height * 0.45, Math.max(0, barFoot) + 40), height - foot)
      const frame = run.city.frame
      const light = run.cityLight
      light.width = width
      light.height = height
      light.grain = run.grain
      light.windows = windowsFor(frame.k / (1 - frame.near * Math.cos(frame.lean)), frame.lean, run.grain)
      light.fade = Math.max(24, height * 0.07)
      run.night = nightImage(width, height, run.grain)
      run.cityChipSizes = cityChips.map((chip) => ({ w: chip.offsetWidth, h: chip.offsetHeight }))
      run.cityKey.reset()
      run.cityLife.reset()
    }

    const measure = () => {
      // As the field draws: at its own density (the screen's, up to two device px a CSS px), and on
      // a denser screen each px stretched whole (the canvases are pixelated), so the cells meet the
      // field's.
      run.dpr = run.field?.dpr ?? Math.min(FIELD_MAX_DPR, window.devicePixelRatio || 1)
      measureGlobe()
    }

    /** How far down the hold the page is, 0 to 1, the morph, the story and the city together. */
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
      // Printed on the CPU, a canvas that has only moved (the page letting go) keeps what it shows
      // and goes with the page: printing a whole screen of cells again every frame of the move held
      // the scroll up, and over the field's dark the lattice slipping by a fraction of a cell
      // doesn't show.
      const was = layer.geometry
      if (layer.kind === 'canvas2d' && was && was.width === width && was.height === height && was.dpr === run.dpr) return false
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
      globeBare(true)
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
      // While the swell's cells are reassembled on the CPU, the field is only the night: they are
      // printed here, every one of them, and the planet as they land.
      const level = !run.visible ? 1 : run.showing === 'story' || run.cpuAssembling ? 0 : run.opening.field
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

    /**
     * Whether the globe's canvas, and the city's, hold nothing: an empty canvas is hidden as well,
     * so the browser doesn't lay a whole screen of nothing over the page every frame (where it
     * composites on the CPU, that held up the scroll).
     */
    const globeBare = (bare: boolean) => {
      if (run.globeBare === bare && globe.style.visibility === (bare ? 'hidden' : '')) return
      run.globeBare = bare
      globe.style.visibility = bare ? 'hidden' : ''
    }
    const cityBareAs = (bare: boolean) => {
      if (run.city.bare === bare && cityCanvas.style.visibility === (bare ? 'hidden' : '')) return
      run.city.bare = bare
      cityCanvas.style.visibility = bare ? 'hidden' : ''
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
      // Which way it goes: the reassembly (transition f).
      const kind = DEFAULT_TRANSITION
      const key = run.morphKey.begin().add(t).add(beat).add(layout.width).add(layout.height).add(run.fieldWidth).add(run.fieldHeight).add(ready ? 1 : 0)
      if (!key.add(kind.charCodeAt(0)).changed() && !run.owed && (run.pictureOn || !run.fieldTakes)) return
      // One job out at a time: a frame that changes while it is out is painted when it comes back.
      if (away && !painter.idle) {
        run.owed = true
        return
      }
      run.owed = false
      const began = performance.now()
      const { width, height } = layout
      placeStart()
      const pose = morphPose(layout, t, run.start, run.morph, kind)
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
      // The gather's planet is the square's size first, with its own air and light, which swell
      // into the cover's as the story's draw back the other way. The others keep the cover's air
      // the whole way.
      light.air = kind === 'a' ? undefined : run.coverAir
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
      const mix = pose.mix
      // How the planet takes the cells: by the mix (the blend), or at a hard edge of one of the
      // field's TAKE ways, laid on the viewport.
      const take = run.nextTake
      take.fill(0)
      if (kind === 'd') {
        // The blind's foot, from under the screen up along the planet's crest and over its top.
        curtainInto(run.nextBend, run.swellAt, run.planetAt, pose.bend, mix, fieldHeight, EDGE_FRINGE)
        take[0] = TAKE.curtain
        take[1] = EDGE_FRINGE
      } else bendInto(run.nextBend, run.swellAt, run.planetAt, pose.bend, fieldHeight)
      if (kind === 'b') {
        // The line starts over the planet's haze, so its air comes in whole with its edge.
        take[0] = TAKE.front
        take[1] = run.coverAir * 2
        take[2] = EDGE_FRINGE
      } else if (kind === 'c') {
        // Out of Boston where the cover has it, to past the screen's farthest corner.
        const p = project(toVec(stops[0]!.at), viewOf([lon + dl * keep, lat + dp * keep]))
        const x = pose.disc.cx + p.x * pose.disc.r + atX
        const y = pose.disc.cy - p.y * pose.disc.r + atY
        const far = Math.max(Math.hypot(x, y), Math.hypot(fieldWidth - x, y), Math.hypot(x, fieldHeight - y), Math.hypot(fieldWidth - x, fieldHeight - y))
        take[0] = TAKE.iris
        take[1] = x
        take[2] = y
        take[3] = mix * (far + EDGE_FRINGE)
        take[4] = EDGE_FRINGE
      } else if (kind === 'a' && pose.tile) {
        const tile = pose.tile
        // The square gives way round the planet's middle as it starts to swell, so the two stay one.
        take[0] = TAKE.tile
        take[1] = pose.disc.cx + atX
        take[2] = pose.disc.cy + atY
        take[3] = Math.max(tile.half, pose.disc.r)
        take[4] = EDGE_FRINGE
        gatherInto(run.nextGather, pose.gather ?? 0, { cx: tile.cx + atX, cy: tile.cy + atY, half: tile.half }, fieldWidth, fieldHeight)
      } else if (kind === 'f' && run.assembly) {
        // The planet's own cells come on as what travels into each lands; the rest is the ground.
        take[0] = TAKE.assemble
        take[1] = run.assembly.cx
        take[2] = run.assembly.cy
        take[3] = mix
        take[4] = run.assembly.outer
      }
      // Reassembling, the field's cells are read as they are on the screen at the first frame, and
      // the swell stands as it is until they have been.
      const reading = kind === 'f' && !run.assembly
      if (reading && !run.asked && assembler) {
        run.asked = true
        run.picture.read = (pixels, geometry) => {
          if (!life.alive || !run.asked) return
          assembler.match(pixels, geometry.pixelWidth, geometry.pixelHeight, (assembly) => {
            if (!life.alive || !run.asked) return
            // None (the planet's cells weren't ready): asked again with the next frame.
            if (assembly) run.assembly = assembly
            else run.asked = false
            run.morphKey.reset()
            kick()
          })
        }
      }
      const disc = pose.disc
      const gen = run.gen

      /** The planet as painted (null before the maps are made) handed to the field with its bend, or printed here. */
      const finish = (painted: LightImage | null, ms: number, printed: PrintedCells | null = null, printedFor: PrintGeometry | null = null) => {
        const picture = run.picture
        // The planet's cells worked out for the particles, if they haven't been for this screen.
        if (kind === 'f' && painted) prepareAssembly(painted, atX, atY)
        picture.bend!.set(run.nextBend)
        picture.take!.set(run.nextTake)
        if (kind === 'a') run.gathered.set(run.nextGather)
        picture.gather = kind === 'a' ? run.gathered : null
        picture.mix = painted && !reading ? mix : 0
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
        if (run.fieldTakes && kind === 'f' && run.assembly && painted) {
          // The swell's cells on their way, each a whole cell in its own ink.
          const count = assemblyCells(run.assembly, t)
          globeBare(false)
          run.globeKey.reset()
          globePrint.begin({ time: seconds })
          if (count > 0) globePrint.cells(run.assembly.list, count)
          globePrint.end(ink)
        } else if (!run.fieldTakes && kind === 'f') {
          // No field to take it, reassembling: the field read as it is (readFieldPixels) and its
          // cells, every one, printed here on their way, over the planet's cells as each arrives
          // (assemblyFront), while the field is only the night under them. Until the cells have
          // been read, the swell stands as it is.
          const assembly = run.assembly
          if (!assembly && !run.cpuRead && assembler && readFieldPixels) {
            run.cpuRead = readFieldPixels((pixels, geometry) => {
              if (!life.alive || !run.cpuRead) return
              assembler.match(pixels, geometry.pixelWidth, geometry.pixelHeight, (made) => {
                if (!life.alive || !run.cpuRead) return
                if (made) run.assembly = made
                else run.cpuRead = false
                run.morphKey.reset()
                kick()
              })
            })
          }
          run.cpuAssembling = assembly !== null && painted !== null
          if (!assembly || !painted) bare()
          else {
            const count = assemblyCells(assembly, t)
            globeBare(false)
            run.globeKey.reset()
            globePrint.begin({ time: seconds })
            if (!(printed && printedFor && globePrint.stamp(printed, printedFor))) {
              if (run.front.data.length < painted.data.length) run.front.data = new Float32Array(painted.data.length)
              assemblyFront(painted, t, assembly.cx - atX, assembly.cy - atY, assembly.outer, fieldHeight - atY, run.front)
              globePrint.print(painted)
              if (t < 1) globePrint.print(run.front, { seed: ORDERED_CLEAR })
            }
            if (count > 0) globePrint.cells(assembly.list, count)
            globePrint.end(ink)
          }
        } else if (!run.fieldTakes && painted) {
          // No field to take it: the planet printed over the swell as far down as its front has
          // come, and the front itself an even dither of its cells.
          if (run.front.data.length < painted.data.length) run.front.data = new Float32Array(painted.data.length)
          frontCover(painted, mix, disc, height, run.front)
          globeBare(false)
          run.globeKey.reset()
          globePrint.begin({ time: seconds })
          // Laid on as the painter printed it, where it did for this canvas as it is; else printed here.
          if (!(printed && printedFor && globePrint.stamp(printed, printedFor))) {
            globePrint.print(painted)
            if (mix < 1) globePrint.print(run.front, { seed: ORDERED_CLEAR })
          }
          globePrint.end(ink)
        }
        applyReveal()
        run.globeCost = run.globeCost * 0.9 + ms * 0.1
        run.globeStep = run.globeCost < GLOBE_BUDGET[0] ? 1 : run.globeCost < GLOBE_BUDGET[1] ? 2 : 3
      }

      if (away) {
        // Printed over the swell on the CPU (no field to take it), the planet is printed into cells
        // on the painter's thread too, and only laid on here.
        const printFor = !run.fieldTakes && globePrint.kind === 'canvas2d' ? globePrint.geometry : null
        const assembling = kind === 'f' && run.assembly ? { cx: run.assembly.cx - atX, cy: run.assembly.cy - atY, outer: run.assembly.outer, t } : null
        const printing = printFor && (kind !== 'f' || assembling) ? { geometry: printFor, mix, disc, height: assembling ? fieldHeight - atY : height, time: seconds % 3600, assemble: assembling } : null
        painter.paint({ kind: 'morph', globe: light, print: printing }, (painted) => {
          if (gen !== run.gen || !life.alive) {
            painter.recycle(painted)
            return
          }
          const shown = performance.now()
          finish(painted.planet, painted.ms, painted.planetCells ?? null, printing ? printFor : null)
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
    const printStory = (painted: HeroPainted, seconds: number, places: readonly ChipPlace[], printedFor: PrintGeometry | null = null) => {
      globeBare(false)
      globePrint.begin({ time: seconds })
      // Laid on as the painter printed it, where it did for this canvas as it is; else printed here.
      const printed = painted.storyCells
      if (!(printed && printedFor && globePrint.stamp(printed, printedFor))) {
        if (painted.sky) globePrint.print(painted.sky)
        if (painted.planet) globePrint.print(painted.planet)
        if (painted.route) globePrint.print(painted.route)
        if (painted.traveller) globePrint.print(painted.traveller)
      }
      globePrint.end(ink)
      showChips(places)
      showStory()
    }

    /** Puts each campus's chip where chipPlaces has it, or hides it; only what has changed is written. */
    const showCityChips = (places: readonly ChipPlace[] | null) => {
      for (let i = 0; i < cityChips.length; i++) {
        const chip = cityChips[i]!
        const place = places?.[i]
        const on = place?.on ? 1 : 0
        if (run.cityChipShown[i] !== on) {
          run.cityChipShown[i] = on
          chip.style.opacity = String(on)
        }
        if (!on || !place) continue
        const x = Math.round(place.x)
        const y = Math.round(place.y)
        const was = run.cityChipAt[i]!
        if (was.x !== x || was.y !== y) {
          was.x = x
          was.y = y
          chip.style.transform = `translate3d(${x}px, ${y}px, 0)`
        }
      }
    }

    /** The city's canvas emptied and its chips put away. */
    const cityBare = () => {
      if (run.city.bare) return
      cityBareAs(true)
      cityInk.clearRect(0, 0, cityCanvas.width, cityCanvas.height)
      showCityChips(null)
      if (run.cityShown?.painted) painter.recycle(run.cityShown.painted)
      run.cityShown = null
      run.cityKey.reset()
      run.cityLife.reset()
    }

    /**
     * Boston's pin on the way down to the city (CityPose's home), `shown` in, where the city's
     * camera sees it: so it is on the same cells whether the globe's marks print it or the city's.
     * It turns blue as night falls on it.
     */
    const seeHome = (pose: CityPose, pin: Pin, shown: number) => {
      const seen = seeGround(pose.camera, HOME_ON_PLANE[0], HOME_ON_PLANE[1], 0, run.homeSeen)
      pin.x = seen.x
      pin.y = seen.y
      pin.seen = seen.seen
      pin.shown = shown
      pin.blue = pose.dusk
    }

    /**
     * The city printed on its canvas: its light as painted for `pose`, its cells as they are this
     * beat, and the campuses' pins over them with their chips beside them. Done again each time
     * its lights move on, from what was painted, without painting it again. As the page lets go
     * the pins go, the last in first, and the night climbs the city from its foot (lib/letGo),
     * printed over all of it.
     */
    const printCity = (pose: CityPose, force = false) => {
      const shown = run.cityShown
      const geometry = cityPrint.geometry
      if (!shown || !geometry || !run.city.frame) return
      const beat = still ? 0 : Math.floor((run.beat * CITY_FPS) / DRIFT_FPS)
      // Past the end of the night's climb the city is all night, however much further the page goes.
      const letGo = Math.min(run.letGo, LET_GO.night[1])
      if (!run.cityLife.begin().add(beat).add(shown.lights).add(geometry.originX).add(geometry.originY).add(letGo).changed() && !force) return
      const { width, height } = run.city
      const grain = run.grain
      const seconds = beat / CITY_FPS
      // The cells: the windows, the lamps, the towers' lights.
      if (run.cityCells.length < shown.marks.count * 3) run.cityCells = new Int32Array(Math.ceil((shown.marks.count * 3) / 3072) * 3072)
      const cells = cityCellsOn(shown.marks, { lights: shown.lights, seconds }, geometry.originX, geometry.originY, grain, run.cityCells)
      // The campuses' pins, each on its landmark, and each one's chip beside it once its pin is half in.
      const seen = placesSeen(pose.camera, CITY_PLACES, run.citySeen, HEIGHT)
      const marks = run.cityMarksLight
      marks.width = width
      marks.height = height
      marks.grain = grain
      marks.originX = -geometry.originX
      marks.originY = -geometry.originY
      marks.cell = run.globe?.cell ?? GLOBE_CELL
      for (let i = 0; i < seen.length; i++) {
        const pin = marks.pins[i]!
        pin.x = seen[i]!.x
        pin.y = seen[i]!.y
        pin.seen = seen[i]!.seen
        pin.shown = (pose.shown[i] ?? 0) * placeLeft(letGo, i, seen.length)
        run.cityChipIn[i] = pin.shown >= 0.5 ? 1 : 0
      }
      // After them, Boston's, carried on from the globe's (drawGlobe) until the streets are up.
      seeHome(pose, marks.pins[seen.length]!, pose.home)
      const chipsAt = run.cityChipsAt
      chipsAt.width = width
      chipsAt.height = height
      chipsAt.disc = pose.camera
      chipsAt.cell = marks.cell
      chipsAt.grain = grain
      chipsAt.pins = seen
      chipsAt.shown = run.cityChipIn
      chipsAt.sizes = run.cityChipSizes
      chipsAt.traveller = null
      chipsAt.only = null
      // Clear of the landmarks a name would hide.
      chipsAt.clear = landmarksSeen(pose.camera, run.cityClear, HEIGHT)
      // Under the top bar, as the page lets go and the city goes up under it too.
      chipsAt.top = run.barAt.bottom - run.city.at.y + 8
      chipsAt.bottom = height - 8
      const places = chipPlaces(chipsAt, run.cityChipPlaces)
      const leaders = run.cityLeaders
      leaders.length = 0
      for (let i = 0; i < places.length; i++) if (places[i]!.on && places[i]!.leader) leaders.push(places[i]!)
      marks.leaders = leaders
      run.cityPins ??= roomFor(ROUTE_SAMPLES / 4, grain)
      paintRoute(run.cityPins, marks)
      // The night over it, picked by the matrix, so the city's dimmest light goes first.
      const night = run.night
      const dark = night && letGo > 0 ? paintNight(night, letGo, { width, height, grain }) : 'none'
      cityPrint.begin({ time: seconds })
      // Under the night all of it, nothing of the city shows, and none of it is printed.
      if (dark !== 'all') {
        // Laid on as the painter printed it, where it did for this canvas as it is; else printed here.
        const printed = shown.painted?.cityCells
        if (!(printed && shown.printedFor && cityPrint.stamp(printed, shown.printedFor))) cityPrint.print(shown.light)
        if (cells > 0) cityPrint.cells(run.cityCells, cells)
        if (run.cityPins.width > 0) cityPrint.print(run.cityPins)
      }
      if (night && dark !== 'none') cityPrint.print(night, { seed: ORDERED_CLEAR })
      cityPrint.end(cityInk)
      cityBareAs(false)
      showCityChips(places)
    }

    /** Keeps what was painted for the city, letting go of what was kept before it. */
    const keepCity = (light: LightImage | null, marks: CityMarks | null, pose: CityPose, painted: HeroPainted | null) => {
      const was = run.cityShown?.painted ?? null
      if (was && was !== painted) painter.recycle(was)
      if (!light || !marks || light.width <= 0) {
        if (painted) painter.recycle(painted)
        run.cityShown = null
        cityBare()
        return
      }
      run.cityShown = { light, marks, lights: pose.lights, painted, printedFor: painted?.cityCells ? run.cityPrintedFor : null }
      run.cityPose = pose
      printCity(pose, true)
    }

    /**
     * The story at `progress`, and the city `city` through its own scroll after it, printed if
     * anything in them moved since the last frame.
     */
    const drawGlobe = (progress: number, city: number) => {
      const layout = run.globe
      const { sky, planet, route } = run
      if (!layout || !sky || !planet || !route) return null
      const told = storyPose(layout, progress, stops)
      const frame = run.city.frame
      // What moves with time moves on a beat at a time where drawing all this is cheap, every
      // second or third where it isn't, so the page keeps up.
      let beat = Math.floor(run.beat / run.globeStep) * run.globeStep
      // Into the city: the copy, the pins and the arcs go, the globe turns back to Boston, with
      // what is left of its sway, and comes down on it.
      let pose: CityPose | null = null
      if (city > 0 && frame) {
        const [lon, lat] = storyLook(stops, progress, 0, told.lean)
        const [dl, dp] = still ? [0, 0] : sway(beat / DRIFT_FPS)
        pose = cityPose(layout.rest, [lon + dl, lat + dp], frame, city)
      }
      const width = layout.width
      const height = layout.height
      // Once the city's ground fills the screen the globe under it isn't painted, and nothing of
      // it moves with time: the city's own life is printed on its own beat (printCity).
      // Once the ground has begun to bend into its dome the Earth is behind it for good.
      const covered = pose !== null && pose.mix >= 1 && (pose.camera.near > 0 || cityCovers(pose.camera, width, height))
      if (covered) beat = 0
      run.cityCovered = covered
      const away = !still && painter.offThread
      const ready = away ? painter.ready : globeReady()
      const kept = run.story
      kept.told = told
      kept.keep = pose ? pose.keep : 1
      kept.copy = told.copy * kept.keep
      const disc = pose ? pose.camera.earth : told.disc
      kept.disc.cx = disc.cx
      kept.disc.cy = disc.cy
      kept.disc.r = disc.r
      // The copy comes and goes a line at a time.
      const lines = Math.round(kept.copy * COPY_LINES)
      setVar(sticky, '--copy', lines, run.vars)
      run.copy = lines / COPY_LINES
      story.toggleAttribute('data-up', lines >= COPY_LINES)
      if (!run.visible) return kept
      const key = run.globeKey.begin().add(progress).add(city).add(beat).add(width).add(height)
      if (!key.add(ready ? 1 : 0).changed() && !run.owed) {
        if (run.cityShown && run.cityPose) printCity(run.cityPose)
        return kept
      }
      // One job out at a time: a frame that changes while it is out is painted when it comes back.
      if (away && !painter.idle) {
        run.owed = true
        return kept
      }
      run.owed = false
      globeBare(false)
      const geometry = globePrint.geometry
      if (!geometry) return kept
      const began = performance.now()
      const grain = run.grain
      const seconds = still ? 0 : beat / DRIFT_FPS
      const [lon, lat] = storyLook(stops, progress, 0, told.lean)
      const [dl, dp] = still ? [0, 0] : sway(seconds)
      const view = pose ? pose.camera.view : viewOf([lon + dl, lat + dp])
      const marked = marksOf(told, stops, view)
      // The light is let down under the top bar so its names read; not on the way down to the city,
      // where the globe grows past the bar and the dimming would cut a box out of it.
      const barBox = pose ? null : barOnGlobe()

      // The night the globe hangs in: its band of weather, over the field's own drained ground,
      // coming up as the globe draws back and draining away as it comes down on the city. Held
      // still there is no field, and it prints the ground too.
      const shown = still ? 1 : clamp01((progress - BEATS.zoom[0]) / (BEATS.zoom[1] - BEATS.zoom[0]))
      const drain = pose?.drain ?? 0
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

      // The planet. Until its maps are made it paints nothing; under the city it isn't painted.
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
      light.towns = pose?.towns ?? 1
      light.orbit = pose ? Math.max(orbitOf(kept.disc.r, width, height), pose.dusk) : undefined
      const painted = !away && !covered && paintGlobe(planet, light)

      // The arcs and the pins over them, the traveller's ring, and the chips' leaders; as the city
      // comes they go out a cell at a time. The traveller, a square of the first screen's light,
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
        pin.blue = 0
        // A chip comes in whole once its pin is half in.
        run.chipIn[i] = pin.shown >= 0.5 ? 1 : 0
      }
      // On the way down, home's pin stays as the others and its chip go: one mark held on Boston
      // all the way as the camera comes down on it, until the city's light comes over the
      // globe's and the city's own pins carry it on (printCity).
      const cityOn = pose !== null && pose.mix > 0
      if (pose && marks.pins[0]) seeHome(pose, marks.pins[0], cityOn ? 0 : pose.home)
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

      // The city, over the globe and mixed into its light.
      const cityLight = run.cityLight
      if (pose && cityOn) {
        cityLight.camera = pose.camera
        cityLight.mix = pose.mix
        cityLight.grain = grain
        // Held still, the city is a screen of its own (drawCityStill), not the globe's to take away:
        // emptied here, it was printed again only to be emptied again, and its screen stood bare.
      } else if (!still) cityBare()

      if (away) {
        // Painted on the painter's thread, and printed when it comes back.
        const job = run.storyJob
        job.sky = skyOn ? run.skyLight : null
        job.globe = covered ? null : light
        job.marks = marks
        job.traveller = travelling ? { state, grain, shown: travelled } : null
        job.city = cityOn ? cityLight : null
        // Printed on the CPU here, the city is printed into cells on the painter's thread too, and
        // only laid on here: a whole screen of it took tens of milliseconds of this thread a frame.
        job.cityPrint = cityOn && cityPrint.kind === 'canvas2d' ? cityPrint.geometry : null
        run.cityPrintedFor = job.cityPrint
        // And so is the story on the globe's canvas: on the way down to the city the planet fills it.
        const storyFor = globePrint.kind === 'canvas2d' ? globePrint.geometry : null
        job.storyPrint = storyFor ? { geometry: storyFor, time: seconds % 3600 } : null
        const gen = run.gen
        painter.paint(job, (back) => {
          if (gen !== run.gen || !life.alive || !globePrint.geometry) {
            painter.recycle(back)
            return
          }
          const shown = performance.now()
          printStory(back, seconds, places, storyFor)
          if (pose && back.city && back.cityMarks) keepCity(back.city, back.cityMarks, pose, back)
          else {
            painter.recycle(back)
            if (pose) keepCity(null, null, pose, null)
          }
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
      if (painted) globePrint.print(planet)
      if (route.width > 0) globePrint.print(route)
      if (travelling) globePrint.print(traveller)
      globePrint.end(ink)
      showChips(places)
      showStory()
      if (pose && cityOn) {
        run.cityImage ??= cityImage(width, height, grain)
        cityLight.globe = painted ? planet : null
        const drawn = paintCity(run.cityImage, run.cityMarks, cityLight, cityModel())
        cityLight.globe = null
        keepCity(drawn ? run.cityImage : null, drawn ? run.cityMarks : null, pose, null)
      }
      // The whole of it, painted and printed, sets how often what moves with time moves on.
      run.globeCost = run.globeCost * 0.9 + (performance.now() - began) * 0.1
      run.globeStep = run.globeCost < GLOBE_BUDGET[0] ? 1 : run.globeCost < GLOBE_BUDGET[1] ? 2 : 3
      return kept
    }

    /**
     * Held still, the city has a screen of its own after the globe's: painted once, settled, its
     * windows on and its campuses in, and printed again only when it moves on the screen.
     */
    const drawCityStill = () => {
      const frame = run.city.frame
      const layout = run.globe
      if (!frame || !layout || !cityPrint.geometry) return
      const pose = cityPose(layout.rest, [0, 0], frame, 1)
      if (!run.cityKey.begin().add(run.city.width).add(run.city.height).add(run.grain).changed()) {
        if (run.cityShown) printCity(pose)
        return
      }
      const light = run.cityLight
      light.camera = pose.camera
      light.mix = 1
      light.grain = run.grain
      if (painter.offThread && painter.ready) {
        if (!painter.idle) {
          run.cityKey.reset()
          return
        }
        const job = { kind: 'story', sky: null, globe: null, marks: { width: 0, height: 0, cell: GLOBE_CELL }, traveller: null, city: light } as StoryJob
        painter.paint(job, (back) => {
          if (!life.alive) return painter.recycle(back)
          keepCity(back.city, back.cityMarks, pose, back)
        })
        return
      }
      run.cityImage ??= cityImage(run.city.width, run.city.height, run.grain)
      const drawn = paintCity(run.cityImage, run.cityMarks, light, cityModel())
      keepCity(drawn ? run.cityImage : null, drawn ? run.cityMarks : null, pose, null)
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
            if (life.alive && painted.planet) prepareAssembly(painted.planet, run.globeAt.x, run.globeAt.y)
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
        prepareAssembly(planet, run.globeAt.x, run.globeAt.y)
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
        // Under the city the globe's canvas holds nothing that needs painting again for a move.
        if (!run.cityCovered) run.globeKey.reset()
        run.morphKey.reset()
      }
      // The city's canvas moving (the page letting go) prints its cells again on the lattice.
      const cityMoved = follow(cityPrint, cityCanvas, run.city.width, run.city.height, run.city.at)
      run.letGo = still ? 0 : letGoOf(run.city.at.y, run.city.height)
      const seamMoved = run.seamVisible && follow(seamPrint, seam, run.globe.width, run.seamDepth)
      // The morph, the story after it, and the city after that, each 0 to 1 through its own scroll.
      const t = still ? 1 : clamp01(whole / MORPH_SHARE)
      const later = still ? 1 : clamp01((whole - MORPH_SHARE) / STORY_SHARE)
      const city = still ? 0 : clamp01((whole - MORPH_SHARE - STORY_SHARE) / CITY_SHARE)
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
      // The city's night and its towns' fading are its own: the morph's planet has neither.
      if (city <= 0) {
        run.globeLight.orbit = undefined
        run.globeLight.towns = undefined
      }
      if (!morphing) run.cpuAssembling = false
      if (morphing) drawMorph(t)
      else {
        if (!run.visible || still || t <= 0) showPicture(false)
        if (t <= 0 && !still) {
          // Back at the first screen: its cells are read afresh next time, as they are then.
          run.assembly = null
          run.asked = false
          run.cpuRead = false
          run.picture.read = null
          if (run.showing !== 'bare') drop()
          run.showing = 'bare'
          bare()
        } else drawGlobe(later, city)
      }
      if (still && run.visible) drawCityStill()
      // Printed again for the move only if it wasn't already this frame: where it is is in its key.
      if (cityMoved && run.cityShown && run.cityPose) printCity(run.cityPose)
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
      sizes.disconnect()
      sight.disconnect()
      tall.removeEventListener('change', onTall)
      root.removeAttribute('data-bar-printed')
      document.removeEventListener('scroll', onScroll, { capture: true })
      story.removeEventListener('focusin', onFocus)
      painter.destroy()
      assembler?.destroy()
      globePrint.destroy()
      seamPrint.destroy()
      cityPrint.destroy()
      setFieldPicture?.(null)
      setFieldReveal?.(null)
    }
  }, [still, stops, setFieldReveal, setFieldPicture, watchFieldGeometry, readFieldPixels])

  return (
    <section
      className={styles.stage}
      data-still={still || undefined}
      style={{ '--hold': MORPH_SCREENS, '--story': STORY_SCREENS, '--city': CITY_SCREENS } as CSSProperties}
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
          {/* The city at the end: its canvas over the globe's, and the campuses' names beside their markers. */}
          <div ref={cityRef} className={styles.city}>
            <canvas ref={cityCanvasRef} className={styles.globe} aria-hidden="true" />
            <ul ref={cityChipsRef} className={styles.chips} aria-hidden="true">
              {CITY_PLACES.map((place) => (
                <li key={place.name} className={`${styles.chip} ${styles.cityChip}`}>
                  {place.name}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      {/* The seam's harbor is its wrapper's, not the canvas's own: an opaque ground on the canvas
          itself left a black box in the field at the seam's mirror image down the screen, wherever
          the field showed there (it does now: the sum comes straight after, on the live field). */}
      <div className={styles.seamGround}>
        <canvas ref={seamRef} className={styles.seam} aria-hidden="true" />
      </div>
    </section>
  )
}
