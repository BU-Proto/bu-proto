import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { reducedMotion } from '../lib/useInView'
import {
  ARRIVED_MS,
  buildScene,
  CELL,
  compose,
  DRIFT_FPS,
  driftAt,
  HARBOR,
  HUES,
  pose,
  seedTile,
  SEED_ACROSS,
  skyAt,
  type Paint,
  type Rect,
  type Scene,
  type Sky,
} from '../lib/pixelHero'
import styles from './PixelHero.module.css'

const NAME = 'Proto'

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
 * The landing's opening. A sky in the field's colours fills the first screen, with a window of
 * harbor around the name, its clouds drifting a cell at a time. Scrolling
 * holds the screen while the name's letters lift away and the sky drains from its far corners, in
 * hard steps, into a tile hidden in the window behind the name; the tile closes in from its edge
 * until it's whole. Then "Proto" comes back a letter at a time, and the tile flies on an arc into
 * the square after it, and the page lets go.
 *
 * The geometry and timing are all in lib/pixelHero; this measures, reads the scroll and paints.
 * Under reduced motion there's no hold and no sky: the landed name shows at once.
 */
export function PixelHero() {
  const stickyRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const slotRef = useRef<HTMLSpanElement>(null)
  // Read once, on the first render, so the markup and the drawing agree for the page's life.
  const [still] = useState(() => typeof window !== 'undefined' && reducedMotion())

  useEffect(() => {
    const sticky = stickyRef.current
    const stage = sticky?.parentElement
    const canvas = canvasRef.current
    const title = titleRef.current
    const slot = slotRef.current
    const context = canvas?.getContext('2d')
    if (!sticky || !stage || !canvas || !title || !slot || !context) return

    const mounted = performance.now()
    // Everything the loop keeps between frames, in one place.
    const run = {
      scene: null as Scene | null,
      sky: { cells: [], camo: [] } as Sky,
      /** Bumped whenever the sky is redrawn from the noise, so the frame's key changes with it. */
      skyVersion: 0,
      fills: [] as (string | CanvasPattern)[],
      dpr: 1,
      width: 0,
      height: 0,
      /** The pending frame, if any: one at a time. */
      frame: 0,
      visible: true,
      drifting: false,
      lastDrift: -Infinity,
      key: '',
      /** The screen density the drawing was made for, watched for a change. */
      density: null as MediaQueryList | null,
    }

    const seed = seedImage()
    if (seed) sticky.style.setProperty('--seed', seed)

    /**
     * The face is drawn on a grid of 38/1000 em, which the stylesheet sizes to whole CSS px. Each
     * line is moved the last fraction of a device pixel so its letters start on one and its
     * baseline lies on one, so every square of every letter has hard edges. It's moved in the
     * layout, not by a transform, so a browser that rounds text onto pixels itself still can.
     */
    const snapLetters = () => {
      const lines = [...title.children] as HTMLElement[]
      for (const line of lines) line.style.left = line.style.top = ''
      const onPixel = (v: number) => Math.round(v * run.dpr) / run.dpr - v
      // The baseline, read off an empty box sitting on it in the second line, whose letters never
      // move off their places; both lines share it.
      const steady = lines.at(-1)
      if (!steady) return
      const probe = document.createElement('span')
      probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
      steady.append(probe)
      const dy = onPixel(probe.getBoundingClientRect().top)
      probe.remove()
      for (const line of lines) {
        const first = line.querySelector(`.${styles.word}`)
        if (!first) continue
        line.style.left = `${onPixel(first.getBoundingClientRect().left)}px`
        line.style.top = `${dy}px`
      }
    }

    const measure = () => {
      run.width = sticky.clientWidth
      run.height = sticky.clientHeight
      if (!run.width || !run.height) return
      const cell = Number.parseFloat(getComputedStyle(stage).getPropertyValue('--cell')) || CELL
      run.dpr = window.devicePixelRatio || 1
      snapLetters()
      canvas.width = Math.round(run.width * run.dpr)
      canvas.height = Math.round(run.height * run.dpr)
      const box = sticky.getBoundingClientRect()
      const scale = box.width / run.width || 1
      const rectOf = (el: Element): Rect => {
        const r = el.getBoundingClientRect()
        return { x: (r.left - box.left) / scale, y: (r.top - box.top) / scale, w: r.width / scale, h: r.height / scale }
      }
      const at = rectOf(slot)
      run.scene = buildScene({
        width: run.width,
        height: run.height,
        cell,
        title: rectOf(title),
        slot: { x: at.x, y: at.y, size: at.h },
      })
      run.sky = skyAt(run.scene, still ? 0 : driftAt(run.width, performance.now() - mounted))
      run.skyVersion++
      run.fills = fillsFor(context, Math.max(1, Math.round((cell / 10) * run.dpr)))
      run.key = ''
    }

    const progressNow = () => {
      if (still) return 1
      const outer = stage.getBoundingClientRect()
      const inner = sticky.getBoundingClientRect()
      const travel = outer.height - inner.height
      return travel > 0 ? Math.min(1, Math.max(0, (inner.top - outer.top) / travel)) : 1
    }

    const tick = () => {
      run.frame = 0
      if (!run.scene) return
      const now = performance.now()
      const ms = still ? Infinity : now - mounted
      if (run.drifting && now - run.lastDrift >= 1000 / DRIFT_FPS) {
        run.lastDrift = now
        run.sky = skyAt(run.scene, driftAt(run.width, ms))
        run.skyVersion++
      }
      const at = pose(run.scene, progressNow(), ms)
      const next = `${run.skyVersion}|${at.threshold}|${at.fe}|${at.at}|${at.box.x}|${at.box.y}|${at.box.size}`
      if (next !== run.key) {
        run.key = next
        const { sky: skyPaint, tile } = compose(run.scene, run.sky, at)
        context.clearRect(0, 0, canvas.width, canvas.height)
        fill(context, skyPaint, run.fills, run.dpr)
        fill(context, tile, run.fills, run.dpr)
      }
      sticky.style.setProperty('--out', String(at.out))
      sticky.toggleAttribute('data-swapped', at.swapped)
      sticky.toggleAttribute('data-landed', at.landed)
      run.drifting = !still && run.visible && at.threshold > 0
      if (ms < ARRIVED_MS || run.drifting) kick()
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
    // The pixel face changes the name's size when it arrives.
    void document.fonts?.ready.then(() => {
      measure()
      kick()
    })
    const sight = new IntersectionObserver(([entry]) => {
      run.visible = entry?.isIntersecting ?? true
      kick()
    })
    sight.observe(sticky)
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
      if (run.visible) kick()
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })

    return () => {
      cancelAnimationFrame(run.frame)
      sizes.disconnect()
      sight.disconnect()
      run.density?.removeEventListener('change', onDensity)
      document.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [still])

  return (
    <section className={styles.stage} data-still={still || undefined}>
      <div ref={stickyRef} className={styles.sticky}>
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
      </div>
    </section>
  )
}
