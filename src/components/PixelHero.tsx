import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import handArt from '../assets/hand/hand.png'
import handBones from '../assets/hand/bones.png'
import { GLOBE_COPY } from '../content/home'
import { scrollPageTo } from '../lib/smoothScroll'
import { reducedMotion } from '../lib/useInView'
import {
  BEATS,
  frameOf,
  GLOBE_CELL,
  globePose,
  gridOf,
  lookAt,
  planStops,
  seamHeight,
  seamPaint,
  STORY_SCREENS,
  sway,
  viewOf,
  type GlobeFrame,
  type GlobeLayout,
  type GlobePose,
  type Grid,
  type Point,
  type Trip,
} from '../lib/pixelGlobe'
import {
  HAND_SCREENS,
  handLayout,
  handPose,
  hueOf,
  paintHand,
  prepareArt,
  specksOf,
  type Art,
  type HandArt,
  type HandPose,
  type HandScreen,
} from '../lib/pixelHand'
import {
  ARRIVED_MS,
  buildScene,
  CELL,
  compose,
  DRIFT_FPS,
  driftAt,
  grainOf,
  HARBOR,
  HUES,
  pose,
  radialOrder,
  seedTile,
  SEED_ACROSS,
  skyAt,
  type Paint,
  type Rect,
  type Scene,
  type Sky,
} from '../lib/pixelHero'
import { markOf, SKY_GLYPHS } from '../lib/skyGlyphs'
import { SampleTag } from './SampleTag'
import styles from './PixelHero.module.css'

const NAME = 'Proto'

/** Screens of scroll the opening holds for, before the story: the drain, the swap, the landing. */
const HOLD_SCREENS = 0.8
/** The shares of the whole hold that are the opening's, the globe's story's and the hand's. */
const WHOLE = HOLD_SCREENS + STORY_SCREENS + HAND_SCREENS
const OPENING_SHARE = HOLD_SCREENS / WHOLE
const STORY_SHARE = STORY_SCREENS / WHOLE
const HAND_SHARE = HAND_SCREENS / WHOLE
/** How far into the story the hand's picture starts to load, so it's in before the hand comes up. */
const ART_LOAD = 0.3
/** Seeds the order the field drains in at the end. */
const DRAIN_SEED = 53

/** The route's line, its casing, the pins: harbor on a paper casing, so it reads over land and sea. */
const MARK_INK = '#000'
const MARK_CASING = '#e3eaf0'

/** Today, on the reader's own calendar, as the hackathons' dates are written. */
function today() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * The name one letter to a part, each with the little square that pops in ahead of it, on
 * alternating sides. `--i` sets its turn in the stagger.
 */
const letters = (word: string) =>
  [...word].map((letter, i) => (
    <span key={i} className={styles.word} data-side={i % 2 ? 'right' : 'left'} style={{ '--i': i } as CSSProperties}>
      <span className={styles.mark} />
      <span className={styles.text}>{letter}</span>
    </span>
  ))

/**
 * Each fill for a hue and tone: the light, the light checkered with the deep, the deep, the deep
 * checkered with harbor, harbor. The checkers are 2 × 2 blocks of `block` device px, laid from the
 * canvas's corner so they line up across every cell.
 */
function fillsFor(context: CanvasRenderingContext2D, block: number) {
  const checker = (base: string, over: string) => {
    const tile = document.createElement('canvas')
    tile.width = tile.height = block * 2
    const ink = tile.getContext('2d')!
    ink.fillStyle = base
    ink.fillRect(0, 0, block * 2, block * 2)
    ink.fillStyle = over
    ink.fillRect(0, 0, block, block)
    ink.fillRect(block, block, block, block)
    return context.createPattern(tile, 'repeat') ?? base
  }
  return HUES.flatMap(({ light, deep }) => [light, checker(light, deep), deep, checker(deep, HARBOR), HARBOR])
}

/** The face the sky is typed in, and a glyph's size against its square. */
const GLYPH_FONT = "500 12px 'JetBrains Mono'"
const GLYPH_SIZE = 1.4

/** The sky's glyphs in each hue's light and deep, drawn once at a square's size in device px. */
type GlyphSheet = { image: HTMLCanvasElement; side: number; grain: number }

function glyphSheet(grain: number, dpr: number): GlyphSheet {
  const side = Math.max(1, Math.round(grain * dpr))
  const image = document.createElement('canvas')
  image.width = side * SKY_GLYPHS.length
  image.height = side * HUES.length * 2
  const ink = image.getContext('2d')
  if (ink) {
    ink.font = `500 ${grain * GLYPH_SIZE * dpr}px 'JetBrains Mono', ui-monospace, monospace`
    ink.textAlign = 'center'
    ink.textBaseline = 'middle'
    HUES.flatMap(({ light, deep }) => [light, deep]).forEach((colour, row) => {
      ink.fillStyle = colour
      ;[...SKY_GLYPHS].forEach((glyph, col) => ink.fillText(glyph, (col + 0.5) * side, (row + 0.5) * side))
    })
  }
  return { image, side, grain }
}

/** Types each square as its glyph, stretched over the square as the tile flies and grows. */
function typeOut(context: CanvasRenderingContext2D, paint: Paint, sheet: GlyphSheet, dpr: number) {
  const { image, side, grain } = sheet
  const px = (v: number) => Math.round(v * dpr)
  for (const [index, list] of paint) {
    const hue = Math.floor(index / 5)
    const tone = index % 5
    for (let i = 0; i < list.length; i += 4) {
      const x = list[i]!
      const y = list[i + 1]!
      const mark = markOf(hue, tone, Math.round(x / grain), Math.round(y / grain))
      if (!mark) continue
      const X = px(x)
      const Y = px(y)
      const w = px(x + list[i + 2]!) - X
      const h = px(y + list[i + 3]!) - Y
      context.drawImage(image, mark.glyph * side, mark.colour * side, side, side, X, Y, w, h)
    }
  }
}

/** Fills each list of rects, every edge on a device pixel, one path per fill. */
function fill(context: CanvasRenderingContext2D, paint: Paint, fills: (string | CanvasPattern)[], dpr: number) {
  const px = (v: number) => Math.round(v * dpr)
  for (const [index, list] of paint) {
    const path = new Path2D()
    for (let i = 0; i < list.length; i += 4) {
      const x = px(list[i]!)
      const y = px(list[i + 1]!)
      path.rect(x, y, px(list[i]! + list[i + 2]!) - x, px(list[i + 1]! + list[i + 3]!) - y)
    }
    context.fillStyle = fills[index]!
    context.fill(path)
  }
}

/**
 * The route and its pins over the globe's cells: the route flown so far, each pin a square with a
 * hole, and the traveller's shadow on the ground under it. `trail` is how much of the route's line
 * is left as the hand comes.
 */
function drawMarks(context: CanvasRenderingContext2D, frame: GlobeFrame, now: GlobePose, cell: number, dpr: number, trail = 1) {
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  const width = Math.max(2, Math.round(cell * 0.2))
  const trace = (points: Point[]) => {
    context.beginPath()
    let on = false
    for (const p of points) {
      if (!p.seen) {
        on = false
        continue
      }
      if (on) context.lineTo(p.x, p.y)
      else context.moveTo(p.x, p.y)
      on = true
    }
    context.stroke()
  }
  context.lineCap = 'butt'
  context.lineJoin = 'round'
  context.globalAlpha = trail
  if (trail > 0)
    for (const [ink, size] of [
      [MARK_CASING, width * 3],
      [MARK_INK, width],
    ] as const) {
      context.strokeStyle = ink
      context.lineWidth = size
      trace(frame.flown)
    }

  const on = (v: number) => Math.round(v * dpr) / dpr
  const square = (x: number, y: number, side: number, ink: string) => {
    context.fillStyle = ink
    context.fillRect(on(x - side / 2), on(y - side / 2), on(side), on(side))
  }
  frame.pins.forEach((pin, i) => {
    const shown = now.shown[i] ?? 0
    if (!pin.seen || shown <= 0) return
    const grow = 0.6 + 0.4 * (1 - (1 - shown) ** 3)
    context.globalAlpha = shown
    square(pin.x, pin.y, (cell + width * 2) * grow, MARK_CASING)
    square(pin.x, pin.y, cell * grow, MARK_INK)
    square(pin.x, pin.y, (cell / 2) * grow, MARK_CASING)
  })
  const shadow = frame.shadow
  if (shadow.seen && (now.shown[0] ?? 0) > 0) {
    context.globalAlpha = 0.35 * (now.shown[0] ?? 0)
    context.fillStyle = MARK_INK
    context.beginPath()
    context.ellipse(shadow.x, shadow.y, cell * 0.9, cell * 0.35, 0, 0, Math.PI * 2)
    context.fill()
  }
  context.globalAlpha = 1
  context.setTransform(1, 0, 0, 1, 0, 0)
}

/** The marks' tile, drawn once at 12 px a cell with 3 px checkers, as an image for the stylesheet. */
function seedImage() {
  const canvas = document.createElement('canvas')
  const cell = 12
  canvas.width = canvas.height = SEED_ACROSS * cell
  const context = canvas.getContext('2d')
  if (!context) return null
  const paint: Paint = new Map()
  seedTile().forEach((spot, k) => {
    const list = paint.get(spot.hue * 5 + spot.tone) ?? []
    list.push((k % SEED_ACROSS) * cell, Math.floor(k / SEED_ACROSS) * cell, cell, cell)
    paint.set(spot.hue * 5 + spot.tone, list)
  })
  fill(context, paint, fillsFor(context, 3), 1)
  return `url(${canvas.toDataURL()})`
}

/**
 * The landing's opening. A sky in the field's colours, typed in characters (lib/skyGlyphs), fills
 * the first screen, with a window of harbor around the name, its clouds drifting a cell at a time.
 * Scrolling
 * holds the screen while the name's letters lift away and the sky drains from its far corners, in
 * hard steps, into a tile hidden in the window behind the name; the tile closes in from its edge
 * until it's whole. Then "Proto" comes back a letter at a time, and the tile flies on an arc into
 * the square after it.
 *
 * Held on, the name fades and the tile grows into a globe (lib/pixelGlobe) that fills the screen,
 * close in on Boston; the route flies out to the next trips as it draws back to a small globe on a
 * field of its own sea, and the copy comes up under it.
 *
 * Held on again, the copy and the route go, the field drains to harbor far cells first, and the
 * globe comes down into a hand that comes up out of the dark to meet it (lib/pixelHand): the
 * team's picture of a hand, dot for dot, its dots in the globe's own colours, lit by the globe, the
 * air round it a spray of light, specks orbiting the globe as it turns on with the scroll. The
 * fingers close round the globe as it lands, and then the hand lives: its fingers stroke the globe
 * one after another, the light streams out of it, embers leave its edge. Then the page lets go.
 *
 * The geometry and timing are all in lib/pixelHero, lib/pixelGlobe and lib/pixelHand; this
 * measures, reads the scroll and paints. Under reduced motion nothing is held: the landed name,
 * then the finished globe with its copy, a screen each, and the page lets go through a bank of
 * cloud back down to harbor.
 */
export function PixelHero({ trips = [] }: { trips?: readonly Trip[] }) {
  const stickyRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const slotRef = useRef<HTMLSpanElement>(null)
  const ballRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<HTMLCanvasElement>(null)
  const travellerRef = useRef<HTMLSpanElement>(null)
  const chipsRef = useRef<HTMLUListElement>(null)
  const storyRef = useRef<HTMLDivElement>(null)
  const orbitRef = useRef<HTMLSpanElement>(null)
  const seamRef = useRef<HTMLCanvasElement>(null)
  // Read once, on the first render, so the markup and the drawing agree for the page's life.
  const [still] = useState(() => typeof window !== 'undefined' && reducedMotion())
  const stops = useMemo(() => planStops(trips, today()), [trips])

  useEffect(() => {
    const sticky = stickyRef.current
    const track = sticky?.parentElement
    const canvas = canvasRef.current
    const title = titleRef.current
    const slot = slotRef.current
    const ball = ballRef.current
    const globe = globeRef.current
    const traveller = travellerRef.current
    const chipList = chipsRef.current
    const story = storyRef.current
    const orbit = orbitRef.current
    const seam = seamRef.current
    const context = canvas?.getContext('2d')
    const ink = globe?.getContext('2d')
    const seamInk = seam?.getContext('2d')
    if (!sticky || !track || !canvas || !title || !slot || !context) return
    if (!ball || !globe || !traveller || !chipList || !story || !orbit || !seam || !ink || !seamInk) return
    const chips = [...chipList.children] as HTMLElement[]

    const mounted = performance.now()
    // Everything the loop keeps between frames, in one place.
    const run = {
      scene: null as Scene | null,
      sky: { cells: [], camo: [] } as Sky,
      /** Bumped whenever the sky is redrawn from the noise, so the frame's key changes with it. */
      skyVersion: 0,
      /** The sky's glyphs, drawn at its squares' size, and that size in CSS px. */
      sheet: null as GlyphSheet | null,
      grain: 0,
      dpr: 1,
      width: 0,
      height: 0,
      /** The pending frame, if any: one at a time. */
      frame: 0,
      visible: true,
      seamVisible: false,
      /** Something on screen moves with time: the clouds, the globe's sway, the seam. */
      idle: false,
      /** The opening's sky is up and on screen, so its clouds drift. */
      skyLive: false,
      lastDrift: -Infinity,
      /** The drift's tick, counted at DRIFT_FPS since the page opened. */
      beat: 0,
      key: '',
      /** The screen density the drawing was made for, watched for a change. */
      density: null as MediaQueryList | null,
      globe: null as GlobeLayout | null,
      grid: null as Grid | null,
      globeFills: [] as (string | CanvasPattern)[],
      globeKey: '',
      seamKey: '',
      seamFills: [] as (string | CanvasPattern)[],
      chipSizes: [] as { w: number; h: number }[],
      /** How far the copy has come up, to know whether focus inside it needs the page moved. */
      copy: 0,
      /** The hand's screen of dots, its picture once it's in, and its last painting. */
      hand: null as HandScreen | null,
      art: null as HandArt | null,
      artAsked: false,
      handWords: null as Uint32Array | null,
      handImage: null as ImageData | null,
      handKey: '',
      /** What painting the living hand costs here, in ms, smoothed, and how many beats it moves on at a time. */
      handCost: 0,
      handStep: 1,
      /** Each of the globe's cells' turn to drain at the end, out from where it rests. */
      drainOrder: new Float32Array(0),
    }
    // The hand is painted a dot to a pixel here, then drawn up onto the globe's canvas.
    const handLayer = document.createElement('canvas')
    const handInk = handLayer.getContext('2d')

    const seed = seedImage()
    if (seed) sticky.style.setProperty('--seed', seed)

    /** The globe's screen: its grid, where it starts and rests, its fills, the chips' sizes, the seam. */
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
      run.grid = gridOf(width, height, cell)
      const block = Math.max(1, Math.round(2 * run.dpr))
      run.globeFills = fillsFor(ink, block)
      run.chipSizes = chips.map((chip) => ({ w: chip.offsetWidth, h: chip.offsetHeight }))
      seam.width = Math.round(width * run.dpr)
      seam.height = Math.round(seamHeight(height, cell) * run.dpr)
      seam.style.height = `${seamHeight(height, cell)}px`
      run.seamFills = fillsFor(seamInk, block)
      run.globeKey = run.seamKey = run.handKey = ''
      if (still || !handInk) return
      // The hand's dots, a whole number of device px each, laid from the corner as the reference's are.
      const place = handLayout(width, height, top, run.dpr)
      const cols = Math.ceil(globe.width / place.px)
      const rows = Math.ceil(globe.height / place.px)
      run.hand = { cols, rows, dot: place.dot, cell, field: run.grid, layout: place }
      handLayer.width = cols
      handLayer.height = rows
      run.handImage = handInk.createImageData(cols, rows)
      run.handWords = new Uint32Array(run.handImage.data.buffer)
      run.drainOrder = radialOrder(run.grid.cols, run.grid.rows, { x: run.globe.rest.cx / cell, y: run.globe.rest.cy / cell }, DRAIN_SEED)
    }

    /**
     * The hand's picture and its moving parts, read into memory once, a while before they're
     * needed. Never under reduced motion.
     */
    const loadArt = () => {
      if (still || run.artAsked) return
      run.artAsked = true
      const read = (src: string) => {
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
      // Without its parts the hand holds still; without the hand the globe still comes down onto
      // harbor, a few stars round it.
      Promise.all([read(handArt), read(handBones).catch(() => null)])
        .then(([art, rig]) => {
          run.art = prepareArt(art, rig)
          run.handKey = run.globeKey = ''
          kick()
        })
        .catch(() => undefined)
    }

    /** The sky's glyphs, drawn again at the squares' size; the next frame draws with them. */
    const drawSheet = () => {
      if (!run.grain) return
      run.sheet = glyphSheet(run.grain, run.dpr)
      run.key = ''
    }

    const measure = () => {
      run.width = canvas.clientWidth
      run.height = canvas.clientHeight
      if (!run.width || !run.height) return
      const cell = Number.parseFloat(getComputedStyle(track).getPropertyValue('--cell')) || CELL
      run.dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(run.width * run.dpr)
      canvas.height = Math.round(run.height * run.dpr)
      const box = canvas.getBoundingClientRect()
      const scale = box.width / run.width || 1
      const rectOf = (el: Element): Rect => {
        const r = el.getBoundingClientRect()
        return { x: (r.left - box.left) / scale, y: (r.top - box.top) / scale, w: r.width / scale, h: r.height / scale }
      }
      const at = rectOf(slot)
      // The window is carved round the name's own letters as they stand at rest, not round the
      // heading's box, whose line height and second line run well past them: across, the first
      // line's letters by their places in it, which their entrance and their lift don't move;
      // down, cap top to baseline, which the slot is, a cap high on the baseline. The second line
      // and the slot come in only once the sky has drained.
      const line = title.querySelector<HTMLElement>(`.${styles.before}`)
      const words = line ? ([...line.children] as HTMLElement[]) : []
      const name = rectOf(title)
      if (line && words.length > 0) {
        const from = rectOf(line).x
        const left = from + Math.min(...words.map((word) => word.offsetLeft))
        const right = from + Math.max(...words.map((word) => word.offsetLeft + word.offsetWidth))
        Object.assign(name, { x: left, y: at.y, w: right - left, h: at.h })
      }
      run.scene = buildScene({
        width: run.width,
        height: run.height,
        cell,
        title: name,
        slot: { x: at.x, y: at.y, size: at.h },
      })
      run.sky = skyAt(run.scene, still ? 0 : driftAt(run.width, performance.now() - mounted))
      run.skyVersion++
      run.grain = grainOf(cell)
      drawSheet()
      measureGlobe()
    }

    /** How far down the hold the page is, 0 to 1, opening and story together. */
    const progressNow = () => {
      if (still) return 1
      const outer = track.getBoundingClientRect()
      const inner = sticky.getBoundingClientRect()
      const travel = outer.height - inner.height
      return travel > 0 ? Math.min(1, Math.max(0, (inner.top - outer.top) / travel)) : 1
    }

    /** The chips beside their pins, and the traveller over its spot; hidden off the globe's face. */
    const place = (frame: GlobeFrame | null, now: GlobePose | null) => {
      const layout = run.globe
      // Home first: each chip beside its pin on the right, else the left, else under whichever
      // chip it would cover, so places next door to each other still read.
      const taken: Rect[] = []
      const clash = (r: Rect) => taken.find((o) => r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h)
      chips.forEach((chip, i) => {
        const pin = frame?.pins[i]
        const shown = now?.shown[i] ?? 0
        if (!layout || !pin || !pin.seen || shown <= 0) {
          chip.style.opacity = '0'
          return
        }
        const size = run.chipSizes[i] ?? { w: 0, h: 0 }
        const gap = layout.cell * 1.1
        const margin = 12
        const fits = (x: number) => x >= margin && x + size.w <= layout.width - margin
        const top = Math.min(layout.height - size.h - margin, Math.max(margin, pin.y - size.h / 2))
        const sides = [pin.x + gap, pin.x - gap - size.w].filter(fits)
        // Neither side has room on a narrow screen: keep it on, as close to the right side as fits.
        const pushed = Math.max(margin, Math.min(pin.x + gap, layout.width - margin - size.w))
        let right = sides.length === 0 || sides[0] === pin.x + gap
        let box: Rect = { x: sides[0] ?? pushed, y: top, w: size.w, h: size.h }
        for (const x of sides) {
          const r = { ...box, x }
          if (!clash(r)) {
            box = r
            right = x === pin.x + gap
            break
          }
        }
        for (let other = clash(box), n = 0; other && n < taken.length; other = clash(box), n++) box = { ...box, y: other.y + other.h + 4 }
        taken.push(box)
        const { x, y } = box
        const grow = 0.6 + 0.4 * (1 - (1 - shown) ** 3)
        chip.style.opacity = String(shown)
        chip.style.transformOrigin = right ? 'left center' : 'right center'
        chip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) scale(${grow})`
      })
      const shown = now?.shown[0] ?? 0
      const at = frame?.traveller
      if (!at || !at.seen || shown <= 0) {
        traveller.style.opacity = '0'
        return
      }
      traveller.style.opacity = String(shown)
      traveller.style.transform = `translate3d(${Math.round(at.x)}px, ${Math.round(at.y)}px, 0) translate(-50%, -100%)`
    }

    /**
     * The hand and the light round it, painted again only when they've moved, then drawn up onto
     * the globe's canvas, a dot to a whole number of device px; and the specks round the globe.
     */
    const drawHand = (h: HandPose) => {
      const screen = run.hand
      const image = run.handImage
      const words = run.handWords
      if (!screen || !image || !words || !handInk) return
      if (h.meet <= 0 && h.light <= 0) return
      const { cx, cy, r } = h.disc
      // Alive, it moves with time as well as with the scroll: every beat where painting it is
      // cheap, every second or third where it isn't, so the page keeps up.
      const seconds = h.live > 0 ? (Math.floor(run.beat / run.handStep) * run.handStep) / DRIFT_FPS : 0
      const key = `${h.meet}|${h.light}|${h.open}|${h.live}|${seconds}|${cx}|${cy}|${r}|${run.art ? 1 : 0}`
      if (key !== run.handKey) {
        run.handKey = key
        const began = performance.now()
        paintHand(words, screen, run.art, h, seconds)
        run.handCost = run.handCost * 0.9 + (performance.now() - began) * 0.1
        run.handStep = run.handCost < 8 ? 1 : run.handCost < 16 ? 2 : 3
        handInk.putImageData(image, 0, 0)
      }
      const dotPx = screen.layout.px
      ink.imageSmoothingEnabled = false
      ink.drawImage(handLayer, 0, 0, screen.cols * dotPx, screen.rows * dotPx)
      if (h.light <= 0) return
      // Each speck in the light of the globe's hue where it is, as the hand's dots are.
      const snap = (v: number) => Math.floor((v * run.dpr) / dotPx) * dotPx
      for (const speck of specksOf(h.disc, run.beat / DRIFT_FPS, (h.turn * Math.PI) / 90, h.light)) {
        ink.fillStyle = HUES[hueOf(screen.field, screen.cell, speck.x, speck.y)]!.light
        ink.fillRect(snap(speck.x), snap(speck.y), speck.size * dotPx, speck.size * dotPx)
      }
    }

    /**
     * The story at `progress`, and the hand `hand` through its own scroll after it, drawn if
     * anything in them moved since the last frame.
     */
    const drawGlobe = (progress: number, hand: number) => {
      const layout = run.globe
      const grid = run.grid
      if (!layout || !grid) return null
      const told = globePose(layout, progress, stops.length - 1)
      // Into the hand: the copy, the pins and the route go, and the globe comes down into the palm.
      const h = hand > 0 && run.hand ? handPose(layout.height, layout.rest, run.hand.layout.palm, hand) : null
      const now = h ? { ...told, disc: h.disc, copy: told.copy * h.keep, shown: told.shown.map((v) => v * h.keep) } : told
      sticky.style.setProperty('--fade', String(now.fade))
      sticky.style.setProperty('--copy', String(now.copy))
      run.copy = now.copy
      story.toggleAttribute('data-up', now.copy >= 0.5)
      if (progress <= 0) {
        if (run.globeKey !== 'none') {
          ink.clearRect(0, 0, globe.width, globe.height)
          place(null, null)
          run.globeKey = 'none'
        }
        return now
      }
      const key = `${progress}|${hand}|${run.beat}|${layout.width}|${layout.height}|${run.art ? 1 : 0}`
      if (key === run.globeKey) return now
      run.globeKey = key
      const [lon, lat] = lookAt(stops, progress, now.route, h?.turn ?? 0)
      const [dl, dp] = still ? [0, 0] : sway(run.beat / DRIFT_FPS)
      const drain = h && h.drain > 0 ? { order: run.drainOrder, level: h.drain } : undefined
      const frame = frameOf(layout, grid, now, stops, viewOf([lon + dl, lat + dp]), drain)
      ink.clearRect(0, 0, globe.width, globe.height)
      fill(ink, frame.paint, run.globeFills, run.dpr)
      drawMarks(ink, frame, now, layout.cell, run.dpr, h?.keep ?? 1)
      if (h) drawHand(h)
      place(frame, now)
      return now
    }

    const drawSeam = () => {
      const layout = run.globe
      const grid = run.grid
      if (!layout || !grid) return
      const shift = still ? 0 : driftAt(layout.width, (run.beat * 1000) / DRIFT_FPS)
      const key = `${shift}|${layout.width}|${layout.height}`
      if (key === run.seamKey) return
      run.seamKey = key
      seamInk.clearRect(0, 0, seam.width, seam.height)
      fill(seamInk, seamPaint(layout.width, layout.height, layout.cell, grid, shift), run.seamFills, run.dpr)
    }

    const tick = () => {
      run.frame = 0
      if (!run.scene) return
      const now = performance.now()
      const ms = still ? Infinity : now - mounted
      if (run.idle && now - run.lastDrift >= 1000 / DRIFT_FPS) {
        run.lastDrift = now
        run.beat = Math.floor((ms * DRIFT_FPS) / 1000)
        if (run.skyLive) {
          run.sky = skyAt(run.scene, driftAt(run.width, ms))
          run.skyVersion++
        }
      }
      const whole = progressNow()
      const later = still ? 1 : Math.min(1, Math.max(0, (whole - OPENING_SHARE) / STORY_SHARE))
      const hand = still ? 0 : Math.min(1, Math.max(0, (whole - OPENING_SHARE - STORY_SHARE) / HAND_SHARE))
      if (later >= ART_LOAD) loadArt()
      const at = pose(run.scene, still ? 1 : Math.min(1, whole / OPENING_SHARE), ms)
      run.skyLive = run.visible && at.threshold > 0
      const told = drawGlobe(later, hand)
      // Past the landing the tile grows with the globe, square round the disc, its cells turning.
      // Held still, the two screens stand apart: the tile stays in the name, the globe below.
      const disc = !still && told && later > 0 ? told.disc : null
      const box = disc ? { x: disc.cx - disc.r, y: disc.cy - disc.r, size: disc.r * 2 } : at.box
      const turn = disc ? told!.turn : 0
      const next = `${run.skyVersion}|${at.threshold}|${at.fe}|${at.at}|${box.x}|${box.y}|${box.size}|${turn}`
      if (next !== run.key) {
        run.key = next
        const { sky: skyPaint, tile } = compose(run.scene, run.sky, { ...at, box }, turn)
        context.clearRect(0, 0, canvas.width, canvas.height)
        if (run.sheet) {
          typeOut(context, skyPaint, run.sheet, run.dpr)
          typeOut(context, tile, run.sheet, run.dpr)
        }
      }
      if (run.seamVisible) drawSeam()
      sticky.style.setProperty('--out', String(at.out))
      sticky.toggleAttribute('data-swapped', at.swapped)
      sticky.toggleAttribute('data-landed', at.landed)
      sticky.toggleAttribute('data-story', later > 0)
      run.idle = !still && (run.skyLive || (run.visible && later > 0) || run.seamVisible)
      if (ms < ARRIVED_MS || run.idle) kick()
    }
    const kick = () => {
      if (!run.frame) run.frame = requestAnimationFrame(tick)
    }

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
      measure()
      kick()
    })
    // The sky's glyphs are drawn on a canvas, which doesn't ask for a face: ask, and draw them again.
    void document.fonts
      ?.load(GLYPH_FONT, SKY_GLYPHS)
      .then(() => {
        drawSheet()
        kick()
      })
      .catch(() => undefined)
    const sight = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === seam) run.seamVisible = entry.isIntersecting
        else run.visible = entry.isIntersecting
      }
      kick()
    })
    sight.observe(sticky)
    // Held, the field has drained to harbor by the time the page lets go, so the seam stays dark.
    if (still) sight.observe(seam)
    // A window dragged to a screen of another density keeps its size, so nothing above sees it:
    // watch the density itself, and draw again at the new one.
    const onDensity = () => {
      watchDensity()
      measure()
      kick()
    }
    const watchDensity = () => {
      run.density?.removeEventListener('change', onDensity)
      run.density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
      run.density.addEventListener('change', onDensity)
    }
    watchDensity()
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
      cancelAnimationFrame(run.frame)
      sizes.disconnect()
      sight.disconnect()
      run.density?.removeEventListener('change', onDensity)
      document.removeEventListener('scroll', onScroll, { capture: true })
      story.removeEventListener('focusin', onFocus)
    }
  }, [still, stops])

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
            <span ref={travellerRef} className={styles.traveller} aria-hidden="true" />
            <ul ref={chipsRef} className={styles.chips} aria-hidden="true">
              {stops.map((stop) => (
                <li key={stop.at.join()} className={styles.chip}>
                  <span className={styles.chipMark} />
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
            <h1 ref={titleRef} className={styles.title} aria-label={NAME}>
              <span className={styles.before} aria-hidden="true">
                {letters(NAME)}
              </span>
              <span className={styles.after} aria-hidden="true">
                {letters(NAME)}
                <span ref={slotRef} className={styles.slot} />
              </span>
            </h1>
          </div>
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
