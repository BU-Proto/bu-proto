import { useEffect, useRef } from 'react'
import type { FieldGeometry } from '../dither-field'
import { createLightImage, createPrintLayer, type LightImage } from '../dither-field/printLayer'
import { airAt, GLOBE_SAMPLES, globeReady, lightImage, paintGlobe, prepareGlobe } from '../lib/globeLight'
import { storyLook, viewOf, worldStops } from '../lib/pixelGlobe'
import styles from './Footer.module.css'

/**
 * The horizon's numbers, CSS px: the air's depth over the lit edge at most, and how far under the
 * edge the face starts to go to night and is all night, so the words stand on the dark.
 */
const HORIZON = {
  air: 64,
  fall: [24, 240] as const,
  /** How far round the words the night's stars thin out, CSS px. */
  hush: 28,
  /** At or under this width the rim sits at rimNarrow, as Footer.module.css has it. */
  narrow: 560,
  rimNarrow: 120,
  /** The planet's radius, in widths of the screen: wide enough that its crest stays near level. */
  radius: 2.8,
}

/**
 * Lets the planet's face down into the night under its lit edge (HORIZON.fall), sample by sample:
 * its light falls through the ramps to nothing while its cover holds, so its cells go to the night
 * ground in the dither's own order and the crest stays a thin lit band.
 */
function nightfall(image: LightImage, cx: number, cy: number, r: number, hush: (x: number, y: number) => number) {
  const { width, height, data, scale } = image
  const [from, to] = HORIZON.fall
  for (let i = 0; i < width; i++) {
    const x = image.x + (i + 0.5) * scale - cx
    const edge = Math.abs(x) < r ? cy - Math.sqrt(r * r - x * x) : cy
    for (let j = 0; j < height; j++) {
      const y = image.y + (j + 0.5) * scale
      const below = y - edge
      if (below <= from) continue
      const t = Math.min(1, (below - from) / (to - from))
      const keep = 1 - t * t * (3 - 2 * t)
      const o = (j * width + i) * 4
      data[o]! *= keep
      data[o + 1]! *= keep
      data[o + 2]! *= keep
      // Gone to night round the words, the face's cover thins too, so its stars keep off them.
      if (keep < 0.05) data[o + 3]! *= hush(image.x + (i + 0.5) * scale, y)
    }
  }
}

/**
 * The footer's night and the planet rising in it, printed in the field's own cells: the page's
 * ground thins out, cell by cell, into the night (the drain), and under it the landing's planet
 * shows its lit edge, its air red over white over the cyan of the day, and its face going down into
 * the dark the links stand on. It is the landing's own planet (lib/globeLight), seen from where the
 * landing's story starts, a disc far wider than the screen so only its crest shows.
 *
 * The cells sit on the field's lattice (watchFieldGeometry), so where the field shows above the
 * footer (the landing) the two meet cell for cell. The lattice is fixed to the screen, so while the
 * footer is in sight it is printed again as it scrolls; the pictures are painted only when its size
 * changes. The planet's surface is worked out in idle time, a few ms at a time, from when the page
 * opens; till then the night is printed alone.
 */
export function FooterHorizon({ watchFieldGeometry }: { watchFieldGeometry?: (listener: (geometry: FieldGeometry) => void) => () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const layer = createPrintLayer()
    const state = {
      frame: 0,
      idle: 0,
      visible: false,
      width: 0,
      height: 0,
      grain: 1.5,
      painted: false,
      planetOn: false,
      drain: null as LightImage | null,
      night: null as LightImage | null,
      planet: null as LightImage | null,
      stale: true,
      /** Whether the next frame must be printed even if nothing moved. */
      fresh: true,
    }

    /** The pictures for a footer this size: the drain into the night, the night, and the planet. */
    const paint = (width: number, height: number) => {
      // The drain's depth and the rim's, set here on the footer for its words to keep clear of.
      const narrow = width <= HORIZON.narrow
      const drainDepth = Math.min(height, Math.round(Math.min(140, Math.max(96, width * 0.1))))
      const rim = narrow ? HORIZON.rimNarrow : Math.round(Math.min(190, Math.max(130, width * 0.11)))
      const footer = canvas.parentElement
      footer?.style.setProperty('--drain', `${drainDepth}px`)
      footer?.style.setProperty('--rim', `${rim}px`)
      // The words, as boxes on the canvas a little larger than they are: the night's stars and
      // dust thin out round them and are gone under them, so no star sits on a letter.
      const origin = canvas.getBoundingClientRect()
      const words = Array.from(footer?.querySelectorAll('p, li') ?? [], (el) => {
        const r = el.getBoundingClientRect()
        return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top }
      })
      const hush = (x: number, y: number) => {
        let keep = 1
        for (const w of words) {
          const dx = Math.max(w.left - x, 0, x - w.right)
          const dy = Math.max(w.top - y, 0, y - w.bottom)
          keep = Math.min(keep, Math.min(1, Math.hypot(dx, dy) / HORIZON.hush))
        }
        return keep
      }
      // The drain: no cover at its top, all of it at its foot, its cells picked by the print's hash
      // (not the matrix, whose first cells are the very ones the sky inks as dust), so the dust and
      // stars come in evenly over the whole of it, out of the page's ground or the field.
      const drain = createLightImage({ x: 0, y: 0, width, height: drainDepth }, 3)
      for (let j = 0; j < drain.height; j++) {
        const y = drain.y + (j + 0.5) * drain.scale
        const cover = Math.min(1, Math.max(0, y / drainDepth))
        const share = cover * cover * (3 - 2 * cover)
        for (let i = 0; i < drain.width; i++) drain.data[(j * drain.width + i) * 4 + 3] = share
      }
      // The night under it, to the footer's foot: no light, so the cells are the sky's, all cover
      // but round the words.
      const night = createLightImage({ x: 0, y: drainDepth, width, height: Math.max(1, height - drainDepth) }, 6)
      for (let j = 0; j < night.height; j++) {
        const y = night.y + (j + 0.5) * night.scale
        for (let i = 0; i < night.width; i++) night.data[(j * night.width + i) * 4 + 3] = hush(night.x + (i + 0.5) * night.scale, y)
      }
      state.drain = drain
      state.night = night
      // The planet: wide enough that only its crest shows, its top `rim` px down.
      const r = Math.max(width * HORIZON.radius, 1100)
      const cx = width * 0.56
      const cy = rim + r
      // Room for as many samples as the globe takes (paintGlobe spreads them over the box).
      const planet = state.planet ?? lightImage(Math.ceil(Math.sqrt(GLOBE_SAMPLES)), Math.ceil(Math.sqrt(GLOBE_SAMPLES)), 1)
      state.planetOn = false
      if (globeReady()) {
        state.planetOn = paintGlobe(planet, {
          disc: { cx, cy, r },
          view: viewOf(storyLook(worldStops(), 0)),
          seconds: 0,
          width,
          height,
          grain: state.grain,
          air: Math.min(HORIZON.air, airAt(r, width, height)),
          orbit: 1,
        })
        if (state.planetOn) nightfall(planet, cx, cy, r, hush)
      }
      state.planet = planet
      state.painted = true
    }

    const draw = () => {
      state.frame = 0
      if (!state.visible) return
      const box = canvas.getBoundingClientRect()
      const width = Math.round(box.width)
      const height = Math.round(box.height)
      if (width <= 0 || height <= 0) return
      const dpr = window.devicePixelRatio || 1
      const sized = width !== state.width || height !== state.height
      const pixelWidth = Math.round(width * dpr)
      const pixelHeight = Math.round(height * dpr)
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth
        canvas.height = pixelHeight
        state.fresh = true
      }
      if (sized || state.stale) {
        state.width = width
        state.height = height
        paint(width, height)
        state.stale = false
      }
      const moved = layer.resize(width, height, dpr, box.left, box.top)
      if (!moved && !sized && !state.fresh) return
      state.fresh = false
      layer.begin()
      if (state.night) layer.print(state.night)
      if (state.drain) layer.print(state.drain)
      if (state.planetOn && state.planet) layer.print(state.planet)
      layer.end(ctx)
    }
    const schedule = () => {
      if (!state.frame) state.frame = requestAnimationFrame(draw)
    }
    const repaint = () => {
      state.stale = true
      state.fresh = true
      schedule()
    }

    // The planet's surface, a few ms at a time while the page is idle, then painted in.
    // With a deadline: the landing draws every frame, which leaves little idle time, so each step
    // runs within a tenth of a second whether or not the page goes idle.
    const idle = window.requestIdleCallback
      ? (run: () => void) => window.requestIdleCallback(run, { timeout: 100 })
      : (run: () => void) => window.setTimeout(run, 50)
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout
    const prepare = () => {
      state.idle = 0
      if (prepareGlobe(8)) {
        repaint()
        return
      }
      state.idle = idle(prepare) as number
    }
    if (!globeReady()) state.idle = idle(prepare) as number

    const stopField = watchFieldGeometry?.((geometry) => {
      layer.setField(geometry)
      state.grain = geometry.grainPx / geometry.dpr
      repaint()
    })
    const sight = new IntersectionObserver(
      ([entry]) => {
        state.visible = Boolean(entry?.isIntersecting)
        if (state.visible) {
          state.fresh = true
          schedule()
        }
      },
      { rootMargin: '200px 0px' },
    )
    sight.observe(canvas)
    const sizes = new ResizeObserver(repaint)
    sizes.observe(canvas)
    document.addEventListener('scroll', schedule, { capture: true, passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(state.frame)
      if (state.idle) cancelIdle(state.idle)
      stopField?.()
      sight.disconnect()
      sizes.disconnect()
      document.removeEventListener('scroll', schedule, { capture: true })
      window.removeEventListener('resize', schedule)
      layer.destroy()
    }
  }, [watchFieldGeometry])

  return <canvas ref={canvasRef} className={styles.horizon} aria-hidden="true" />
}
