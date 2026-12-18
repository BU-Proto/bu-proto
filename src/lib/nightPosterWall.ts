// The landing's posters, live: one canvas over the whole wall's photographs, printed in the field's
// own cells (dither-field/printLayer) from the light nightPoster.ts paints. The posters' boxes are
// read off the page, so the stylesheet alone moves them and the print always fits. It draws only
// while a poster is opening or a photograph is coming in, and rests the rest of the time. Pure
// drawing: NightPosters.tsx runs it.

import { inkIndex, latticeOf, skyInk } from '../dither-field/dither'
import { createLightImage, createPrintLayer, ORDERED_CLEAR, type LightImage, type PrintGeometry } from '../dither-field/printLayer'
import { toneOf } from './coverPrint'
import { clearing, paintPoster, type Plate, type PosterHue, type PosterPhoto } from './nightPoster'

const WALL = {
  /** The most device px the canvas is drawn at per CSS px. */
  maxDpr: 2,
  /** CSS px between two samples of light, and the most samples a wall takes: a bigger one spreads them. */
  sample: 3,
  samples: 90_000,
  /** Seconds a photograph's ink takes to come in once it has loaded. */
  develop: 0.8,
  /** Seconds an open poster is seen in ink as it comes into view, and then takes to come clear. */
  hold: 0.35,
  clear: 1.2,
  /** How far the print has come away when the photograph under it is at its full light. */
  bright: 0.55,
  /** Seconds a loaded photograph waits at most for its brightness, which comes from a copy of its own. */
  wait: 3,
  /** Samples across the small copy a photograph's brightness is read from. */
  plate: 360,
  /** The power its brightness is raised by: under 1 lifts its middle tones, so the ink has enough light in it to read. */
  lift: 0.68,
  /** How much of a poster is on screen before it comes clear. */
  arrive: 0.35,
  /** Seconds the print goes on being drawn after the last poster moved. */
  settle: 0.2,
} as const

/**
 * One poster as the wall prints it: its element and its ink. A photograph is the <img data-photo>
 * in the element; `photo` is the copy of it the page can read, and the part of it kept in sight
 * (the img's own object-position).
 */
export interface PosterSpec {
  node: HTMLElement
  hue: PosterHue
  photo: { readable: string; focus: readonly [x: number, y: number] } | null
}

/** A photograph's brightness from its readable copy, spread from its darkest to its brightest; null when it can't be read. */
async function plateOf(src: string): Promise<Plate | null> {
  try {
    const picture = new Image()
    picture.crossOrigin = 'anonymous'
    picture.src = src
    await picture.decode()
    const across = WALL.plate
    const down = Math.max(2, Math.round((across * picture.naturalHeight) / picture.naturalWidth))
    const small = document.createElement('canvas')
    small.width = across
    small.height = down
    const context = small.getContext('2d', { alpha: false, willReadFrequently: true })
    if (!context) return null
    context.imageSmoothingQuality = 'high'
    context.drawImage(picture, 0, 0, across, down)
    const { data } = context.getImageData(0, 0, across, down)
    const { low, high } = toneOf(data)
    const light = new Float32Array(across * down)
    for (let i = 0; i < light.length; i++) {
      const luma = (0.2126 * data[i * 4]! + 0.7152 * data[i * 4 + 1]! + 0.0722 * data[i * 4 + 2]!) / 255
      light[i] = Math.min(1, Math.max(0, (luma - low) / Math.max(0.25, high - low))) ** WALL.lift
    }
    return { across, down, light }
  } catch {
    return null
  }
}

/**
 * The cells the print would make stars, put out: in a photograph's darks one reads as a stray mark.
 * Each is where it lies on the canvas, and the cell as layer.cells takes it.
 */
function starsOf(geometry: PrintGeometry | null) {
  const list: { x: number; y: number; cell: readonly [col: number, row: number, ink: number] }[] = []
  if (!geometry) return list
  const { col0, row0, across, down, grainPx, fieldDpr } = geometry
  const { middle } = latticeOf(grainPx / fieldDpr)
  const star = inkIndex('pale')
  const dark = inkIndex('void')
  for (let row = row0; row < row0 + down; row++) {
    for (let col = col0; col < col0 + across; col++) {
      if (skyInk(col, row) !== star) continue
      const [x, y] = middle(col, row)
      list.push({ x, y, cell: [col, row, dark] })
    }
  }
  return list
}

const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t))
  return k * k * (3 - 2 * k)
}

/**
 * Prints the wall on `canvas` until the returned function is called. `share` is how many times a
 * folded poster's width the open one takes. With `still` nothing comes in or away over time: each
 * poster is at once as it will stay.
 */
export function runPosterWall(canvas: HTMLCanvasElement, specs: readonly PosterSpec[], { share, still }: { share: number; still: boolean }): () => void {
  const ctx = canvas.getContext('2d')
  if (!ctx || specs.length === 0) return () => undefined
  const layer = createPrintLayer()
  const state = {
    frame: 0,
    seen: false,
    /** When a poster last moved. */
    movedAt: -Infinity,
    width: 0,
    height: 0,
    image: null as LightImage | null,
    geometry: null as PrintGeometry | null,
    stars: [] as ReturnType<typeof starsOf>,
  }
  /**
   * Each poster: its box on the canvas, its photograph's img and brightness, and when the
   * photograph was first there to show and the poster first in view.
   */
  const posters = specs.map(({ node, hue, photo }) => ({
    node,
    hue,
    photo,
    img: node.querySelector<HTMLImageElement>('img[data-photo]'),
    plate: null as Plate | null,
    loadedAt: Infinity,
    seenAt: Infinity,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  }))
  type Hung = (typeof posters)[number]

  /** Reads the posters' boxes off the page; whether any has moved since. */
  const readBoxes = (from: DOMRect) => {
    let moved = false
    for (const poster of posters) {
      const at = poster.node.getBoundingClientRect()
      const x = at.left - from.left
      const y = at.top - from.top
      if (Math.abs(poster.x - x) + Math.abs(poster.y - y) + Math.abs(poster.width - at.width) + Math.abs(poster.height - at.height) < 0.1) continue
      Object.assign(poster, { x, y, width: at.width, height: at.height })
      moved = true
    }
    return moved
  }

  /** How far open a poster is, 0–1, by its width. Stacked or alone, every poster is open. */
  const openness = ({ width }: Hung) => {
    if (posters.length < 2 || Math.abs(posters[0]!.y - posters[1]!.y) > 1) return 1
    const folded = posters.reduce((sum, each) => sum + each.width, 0) / (share + posters.length - 1)
    return Math.min(1, Math.max(0, (width - folded) / (folded * (share - 1))))
  }

  /** Seconds since a poster's photograph was both loaded and in view: under 0 until it is. */
  const since = ({ loadedAt, seenAt }: Hung, now: number) => (now - Math.max(loadedAt, seenAt)) / 1000

  /** Whether a poster's photograph is still coming in, or its print coming away as it arrives. */
  const coming = (poster: Hung, now: number) => {
    const arrived = since(poster, now)
    return now - poster.loadedAt < WALL.develop * 1000 ? poster.loadedAt !== Infinity : arrived >= 0 && arrived < WALL.hold + WALL.clear
  }

  /** Where a poster's photograph lies, as object-fit: cover lays it out; null until it has loaded. */
  const photoOf = ({ img, photo, plate, loadedAt }: Hung, now: number): PosterPhoto | null => {
    if (!img || !photo || loadedAt === Infinity) return null
    const [focusX, focusY] = photo.focus
    const scale = Math.max(img.offsetWidth / img.naturalWidth, img.offsetHeight / img.naturalHeight)
    const width = img.naturalWidth * scale
    const height = img.naturalHeight * scale
    return {
      left: img.offsetLeft + (img.offsetWidth - width) * focusX,
      top: img.offsetTop + (img.offsetHeight - height) * focusY,
      width,
      height,
      plate,
      shown: still ? 1 : ease((now - loadedAt) / 1000 / WALL.develop),
    }
  }

  const draw = (now: number) => {
    state.frame = 0
    if (!state.seen) return
    const at = canvas.getBoundingClientRect()
    if (at.width < 1 || at.height < 1) return
    if (Math.abs(at.width - state.width) + Math.abs(at.height - state.height) > 0.1) {
      state.width = at.width
      state.height = at.height
      state.image = createLightImage({ x: 0, y: 0, width: at.width, height: at.height }, Math.max(WALL.sample, Math.sqrt((at.width * at.height) / WALL.samples)))
    }
    if (readBoxes(at)) state.movedAt = now
    // Until the last poster is where it will stay and as it will look.
    if (now - state.movedAt < WALL.settle * 1000 || (!still && posters.some((poster) => coming(poster, now)))) schedule()

    const dpr = Math.min(WALL.maxDpr, window.devicePixelRatio || 1)
    const pixelWidth = Math.round(at.width * dpr)
    const pixelHeight = Math.round(at.height * dpr)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    const image = state.image!
    image.data.fill(0)
    for (const poster of posters) {
      const { x, y, width, height, hue } = poster
      const come = still ? 1 : ease((since(poster, now) - WALL.hold) / WALL.clear)
      const clear = clearing(openness(poster)) * come
      paintPoster(image, { x, y, width, height, hue, clear, photo: photoOf(poster, now) })
      // It brightens as more of it shows, so the first few places aren't lone bright specks.
      if (poster.img) poster.img.style.opacity = ease(clear / WALL.bright).toFixed(3)
    }

    layer.resize(at.width, at.height, dpr)
    layer.begin({ time: 0, seed: ORDERED_CLEAR })
    layer.print(image)
    if (state.geometry !== layer.geometry) {
      state.geometry = layer.geometry
      state.stars = starsOf(layer.geometry)
    }
    // Only in the dark of a whole print: elsewhere there is a picture to leave alone.
    const out = state.stars.filter(({ x, y }) => {
      const column = Math.min(image.width - 1, Math.max(0, (x / image.scale) | 0))
      const row = Math.min(image.height - 1, Math.max(0, (y / image.scale) | 0))
      const o = (row * image.width + column) * 4
      return image.data[o + 3]! > 0.98 && Math.max(image.data[o]!, image.data[o + 1]!, image.data[o + 2]!) < 0.9
    })
    layer.cells(Int32Array.from(out.flatMap(({ cell }) => cell)), out.length)
    ctx.clearRect(0, 0, pixelWidth, pixelHeight)
    ctx.save()
    // Cut to the posters' whole pixels, so each has a clean edge however the cells lie across it.
    ctx.beginPath()
    for (const box of posters) {
      const left = Math.ceil(box.x * dpr - 0.05)
      const top = Math.ceil(box.y * dpr - 0.05)
      ctx.rect(left, top, Math.floor((box.x + box.width) * dpr + 0.05) - left, Math.floor((box.y + box.height) * dpr + 0.05) - top)
    }
    ctx.clip()
    layer.end(ctx, { clear: false })
    ctx.restore()
  }
  const schedule = () => {
    if (!state.frame) state.frame = requestAnimationFrame(draw)
  }

  // A photograph is let in once it has loaded and its brightness has been read, or been waited for
  // long enough, so it is seen in the ink first. One that never loads leaves the poster its bank.
  const gone = new AbortController()
  for (const poster of posters) {
    const { img, photo } = poster
    if (!img || !photo) continue
    const letIn = () => {
      if (gone.signal.aborted || poster.loadedAt !== Infinity) return
      poster.loadedAt = performance.now()
      img.dataset.photo = 'in'
      schedule()
    }
    const loaded = () => {
      window.setTimeout(letIn, WALL.wait * 1000)
      void plateOf(photo.readable).then((plate) => {
        if (gone.signal.aborted) return
        poster.plate = plate
        letIn()
        schedule()
      })
    }
    if (img.complete && img.naturalWidth > 0) loaded()
    else img.addEventListener('load', loaded, { once: true, signal: gone.signal })
  }

  // A poster opening changes its size, which starts the drawing; draw then follows it to the end.
  const sizes = new ResizeObserver(schedule)
  sizes.observe(canvas)
  const sight = new IntersectionObserver(([entry]) => {
    state.seen = entry?.isIntersecting ?? false
    if (state.seen) schedule()
  })
  sight.observe(canvas)
  const arrival = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        const poster = posters.find(({ node }) => node === target)
        if (!isIntersecting || !poster) continue
        poster.seenAt = performance.now()
        arrival.unobserve(target)
        schedule()
      }
    },
    { threshold: WALL.arrive },
  )
  for (const { node } of posters) {
    sizes.observe(node)
    arrival.observe(node)
  }
  return () => {
    gone.abort()
    cancelAnimationFrame(state.frame)
    sizes.disconnect()
    sight.disconnect()
    arrival.disconnect()
    layer.destroy()
  }
}
