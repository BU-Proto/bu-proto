import { FluidField } from './fluid'
import { createFieldRenderer, type FieldGeometry, type FieldPicture, type FieldRenderer, type Reveal, type WarpField } from './renderer'
import { CUT, cutPace, FIELD, FOG, ZONE, type FieldSettings } from './settings'
import { CLEAR_SELECTOR, clearBoxes, clearMask, sameBoxes } from './textClearing'

/** Pointer-downs inside elements marked `data-fog-ignore` (e.g. the tweak panel) don't splash. */
const IGNORE_SELECTOR = '[data-fog-ignore]'
/** The zone's springs are stepped this often, in seconds. */
const ZONE_STEP = 1 / 240
/** The element whose top edge is the field's floor on this page, if it has one. */
const FLOOR_SELECTOR = '[data-field-floor]'
/**
 * Elements a page lays over the field that hide it wherever they are: opaque bands as wide as the
 * screen. While they and the floor between them cover the whole screen, the field draws nothing.
 */
const COVER_SELECTOR = '[data-field-cover]'
/**
 * The field rests only while its covers reach this share of a screen past its top and its foot, and
 * marked text that far off the screen is left unmeasured: so the field is drawing again, and the
 * text's light let down, well before either comes on.
 */
const PAGE_MARGIN = 0.25
/**
 * Drained, the field is only its ground, whose one motion is the stars' beat: a star dims and
 * comes back a few times a minute. Drawn this often, in seconds, no step of it is late enough to see.
 */
const GROUND_BEAT = 1 / 8

/** Whether a reveal leaves nothing of the field but its ground. */
const drains = (reveal: Reveal | null) => reveal !== null && reveal.level <= 0

/** Running sums down each column for blurPairs, kept between frames. */
let columnSums = new Float64Array(0)

/**
 * Box-blur a grid of w × h nodes holding two interleaved floats each, in place, with edges
 * clamped. Running sums keep it linear in the grid size whatever the radius. Both passes walk the
 * grid row by row, in memory order (the pass down the columns keeps a running sum for each column),
 * and each sum takes the same steps in the same order as it would a column at a time.
 */
function blurPairs(data: Float32Array, scratch: Float32Array, w: number, h: number, r: number): void {
  const inv = 1 / (2 * r + 1)
  const last = w - 1
  for (let j = 0; j < h; j++) {
    const row = j * w * 2
    let sumX = 0
    let sumY = 0
    for (let o = -r; o <= r; o++) {
      const at = row + (o < 0 ? 0 : o > last ? last : o) * 2
      sumX += data[at]!
      sumY += data[at + 1]!
    }
    for (let i = 0; i < w; i++) {
      const out = row + i * 2
      scratch[out] = sumX * inv
      scratch[out + 1] = sumY * inv
      const add = row + (i + r + 1 > last ? last : i + r + 1) * 2
      const drop = row + (i - r < 0 ? 0 : i - r) * 2
      sumX += data[add]! - data[drop]!
      sumY += data[add + 1]! - data[drop + 1]!
    }
  }
  const span = w * 2
  if (columnSums.length < span) columnSums = new Float64Array(span)
  const sums = columnSums
  sums.fill(0, 0, span)
  for (let o = -r; o <= r; o++) {
    const row = (o < 0 ? 0 : o > h - 1 ? h - 1 : o) * span
    for (let k = 0; k < span; k++) sums[k] += scratch[row + k]!
  }
  for (let j = 0; j < h; j++) {
    const out = j * span
    const add = (j + r + 1 > h - 1 ? h - 1 : j + r + 1) * span
    const drop = (j - r < 0 ? 0 : j - r) * span
    for (let k = 0; k < span; k++) {
      data[out + k] = sums[k]! * inv
      sums[k] += scratch[add + k]! - scratch[drop + k]!
    }
  }
}

/**
 * Runs the field in a full-viewport canvas: a tilted lattice of small square cells, each one flat
 * ink, dithered from a picture of light (see dither.ts and shapes.ts).
 *
 * - The picture stays where it is apart from a slow ambient sway and the waves that drift through
 *   its brightness.
 * - The cursor's wind (a Stable-Fluids simulation) carries the print: the cells round the pointer,
 *   inks and all, are pushed along its path as one soft sheet and ease back home. Nothing is
 *   added to the print or taken from it; the dots that are there are moved. Every few seconds a
 *   gentle swell slides a patch of it on its own, so the field keeps breathing.
 * - Behind marked text the picture's light comes down, so copy set on the field stays readable.
 *
 * The CPU runs the fluid and works out how far it has carried the print. The WebGL2 renderer does
 * the rest per pixel on the GPU; where WebGL2 isn't available, a Canvas 2D renderer draws the same
 * field a few times a second, held in place. While nothing of the field can be seen (the page's
 * floor or its covers over the whole screen) the loop rests. The engine owns its DOM listeners and
 * animation loop; call `destroy()` to release them.
 */
export class DitherFieldEngine {
  private readonly renderer: FieldRenderer
  private readonly motionQuery: MediaQueryList
  private readonly clearObserver: ResizeObserver | null

  private settings: FieldSettings
  private reduceMotion: boolean

  // Grid.
  private geometry: FieldGeometry | null = null
  /** The wake's cell size relative to the reference fog's 11px cells; scales brush and rings. */
  private readonly sizeScale = FOG.CELL / FOG.REF_CELL
  /** 4 bytes per cell of the wake's grid for the renderer: its share of the light, how open the sky is, two spare. */
  private cells = new Uint8Array(0)
  /** How much of the field is drawn; null is all of it. */
  private reveal: Reveal | null = null
  /** A page's picture taking the field's cells over, if any (FieldPicture). */
  private picture: FieldPicture | null = null

  /** Each row's middle, CSS px, fixed for a given grid. */
  private rowY = new Float32Array(0)

  // Fluid.
  private fluid: FluidField | null = null
  /** How far the wind has carried the picture, for the renderer to slide it. */
  private warp: WarpField | null = null
  private warpScratch = new Float32Array(0)
  /** The clear mask or the floor changed, so `cells` needs uploading. */
  private shareChanged = false

  // Pointer.
  private hasPointer = false
  /**
   * The cursor's path for the cut (CUT), oldest first: x and y in CSS px, when it was made
   * (performance.now, seconds), whether it joins the point before it, and its pace (cutPace).
   */
  private cutPath: { x: number; y: number; t: number; joined: boolean; pace: number }[] = []
  private readonly cutPoints = new Float32Array(CUT.MAX_POINTS * 4)
  private readonly cutPaces = new Float32Array(CUT.MAX_POINTS)
  /** The pointer's speed as the cut reads it, px/s, eased from one move to the next. */
  private cutSpeed = 0
  /**
   * The zone round the cursor: whether it's out, its middle and radius (CSS px) and how fast each
   * is moving, and how long it stays where a finger touched.
   */
  private zoneOut = false
  private zoneX = 0
  private zoneY = 0
  private zoneVX = 0
  private zoneVY = 0
  private zoneR = 0
  private zoneVR = 0
  private zoneHold = 0
  private pointerX = 0
  private pointerY = 0
  private pointerTime = 0

  // Drained (see GROUND_BEAT): when the ground was last drawn, and whether text has moved
  // since the clear mask was last measured.
  private groundAt = -Infinity
  private clearStale = false
  /**
   * Nothing of the field can be seen: the page's floor is above the screen, or its covers lie over
   * all of it. The loop rests, and starts again, drawing at once, when any of it shows.
   */
  private covered = false
  /** The marked text as the clear mask last saw it, cell boxes on the wake's grid: i0, i1, j0, j1 each. */
  private clearBoxes: number[] = []
  private nextBoxes: number[] = []
  /**
   * The page's layout as last read, in px down the document, so a scroll needs no read of it: the
   * floor's top (Infinity without one), each cover's top and bottom, and how far down the marked
   * text ran. Read again whenever anything may have moved other than by scrolling (stale).
   */
  private readonly laid = { stale: true, floor: Infinity, covers: [] as number[], textTop: Infinity, textBottom: -Infinity }
  private readonly textExtent = { top: Infinity, bottom: -Infinity }
  /** What the resize observer watches: the marked text, the floor and the covers. */
  private observed = new Set<Element>()
  /**
   * Where the page is scrolled to, CSS px. A page that drives its own scroll (smooth scrolling)
   * knows without asking the browser, which would have to bring its layout up to date first, in the
   * middle of a frame other things have changed (setScrollSource).
   */
  private scrollTop: () => number = () => window.scrollY

  // The screen's density: watched, as moving to another screen or zooming changes it.
  private densityQuery: MediaQueryList | null = null
  private readonly geometryListeners = new Set<(geometry: FieldGeometry) => void>()

  // Lifecycle.
  private booted = false
  private destroyed = false
  private running = false
  private raf = 0
  private lastFrame = 0
  private resizeTimer = 0
  private clearFrame = 0

  constructor(canvas: HTMLCanvasElement, settings: FieldSettings) {
    this.settings = settings
    this.renderer = createFieldRenderer(canvas, this.onRendererRestored)
    // Without the GPU the browser composites on the CPU too, and a frosted blur over the moving
    // field is worked out afresh every frame: the page drops it (index.css) where the field is the CPU's.
    if (this.renderer.kind === 'canvas2d') document.documentElement.setAttribute('data-field-cpu', '')
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    this.reduceMotion = this.motionQuery.matches
    this.clearObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(this.relayout)

    window.addEventListener('pointermove', this.onPointerMove, { passive: true })
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true })
    window.addEventListener('pointerout', this.onPointerOut)
    window.addEventListener('resize', this.onResize)
    window.addEventListener('scroll', this.scheduleClearMask, { passive: true })
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    // Copy set in a face that arrives late moves when it does: measure the clearing again.
    document.fonts.addEventListener('loadingdone', this.relayout)
    this.motionQuery.addEventListener('change', this.onMotionChange)

    this.booted = true
    this.build()
    this.start()
  }

  /** Which renderer is drawing: 'webgl2', or 'canvas2d' where WebGL2 isn't available. */
  get rendererKind(): FieldRenderer['kind'] {
    return this.renderer.kind
  }

  /**
   * The field's size and density as it draws now: its px to a CSS px (dpr, at most 2) and its
   * cells' side in device px (grainPx). What prints on the field should take its cells from here
   * (PrintLayer.setField), so the two are one lattice on any screen.
   */
  get fieldGeometry(): FieldGeometry | null {
    return this.geometry
  }

  /** Call `listener` with the field's geometry each time it changes; returns a function to stop. */
  /** The field's pixels as last drawn, where it draws on the CPU (FieldRenderer's read); whether it can. */
  readPixels(done: (pixels: Uint8Array, geometry: FieldGeometry) => void): boolean {
    if (!this.renderer.read || this.destroyed) return false
    this.renderer.read(done)
    return true
  }

  watchGeometry(listener: (geometry: FieldGeometry) => void): () => void {
    this.geometryListeners.add(listener)
    return () => this.geometryListeners.delete(listener)
  }

  /** Where to read how far the page is scrolled from, CSS px, if not the window's own scrollY. */
  setScrollSource(scrollTop: (() => number) | null): void {
    this.scrollTop = scrollTop ?? (() => window.scrollY)
  }

  /** Apply new settings; rebuilds the grid only when the grain changes. */
  setSettings(next: FieldSettings): void {
    const prev = this.settings
    this.settings = next
    if (!this.booted || this.destroyed) return
    if (next.grain !== prev.grain) this.build()
    if (!this.running) this.render(0)
  }

  /** Draw only part of the field, out from a point; null draws all of it. */
  setReveal(reveal: Reveal | null): void {
    const was = this.reveal
    if (was === reveal || (was && reveal && was.level === reveal.level && was.x === reveal.x && was.y === reveal.y)) return
    this.reveal = reveal
    if (!this.booted || this.destroyed) return
    const drained = drains(reveal)
    if (drained === drains(was)) {
      // Drained, where the drain points to changes nothing on the screen.
      if (!this.running && !drained) this.render(0)
      return
    }
    if (drained) {
      // Nothing of the picture shows from here on: the wind and its fog are let go, so the field
      // comes back still.
      this.fluid?.reset()
    } else if (this.clearStale) {
      // Text moved while the field was drained: measure it before the picture shows round it again.
      this.clearStale = false
      this.measureClearMask()
    }
    this.groundAt = -Infinity
    if (!this.running) this.render(0)
  }

  /**
   * Hand the field's cells over to a page's picture of light, and bend the field's own to meet it
   * (FieldPicture), or null for none. The page keeps the picture and changes it in place, bumping
   * its version; the field draws it with its next frame. Whether this renderer can (canPicture):
   * where it can't, the page prints the picture itself.
   */
  setPicture(picture: FieldPicture | null): boolean {
    this.picture = picture
    if (this.booted && !this.destroyed && !this.running) this.render(0)
    return this.renderer.canPicture
  }

  /** Whether a page's picture can take the field's cells over here (see setPicture). */
  get canPicture(): boolean {
    return this.renderer.canPicture
  }

  /** Clear the wake, still the wind and put the picture back in place. */
  settle(): void {
    this.fluid?.reset()
    if (this.booted && !this.running) this.render(0)
  }

  /** Re-measure the elements marked `data-fog-clear` (call after showing or hiding them). */
  refreshClearMask(): void {
    if (!this.booted || this.destroyed) return
    const elements = document.querySelectorAll(CLEAR_SELECTOR)
    const observer = this.clearObserver
    if (observer) {
      // The floor moves when the page's ground does, which changes its height; a cover that changes
      // size can bare the field without a scroll, and moves what is below it. Each is watched once:
      // watching one again would have it report its size again, and the layout be read for nothing.
      const watched = new Set<Element>(elements)
      const floor = document.querySelector(FLOOR_SELECTOR)
      if (floor) watched.add(floor)
      for (const cover of document.querySelectorAll(COVER_SELECTOR)) watched.add(cover)
      for (const element of this.observed) if (!watched.has(element)) observer.unobserve(element)
      for (const element of watched) if (!this.observed.has(element)) observer.observe(element)
      this.observed = watched
    }
    this.laid.stale = true
    this.measurePage(elements)
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.stop()
    cancelAnimationFrame(this.clearFrame)
    window.clearTimeout(this.resizeTimer)
    this.clearObserver?.disconnect()
    this.observed.clear()
    this.densityQuery?.removeEventListener('change', this.onDensityChange)
    this.densityQuery = null
    this.geometryListeners.clear()
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointerout', this.onPointerOut)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('scroll', this.scheduleClearMask)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    document.fonts.removeEventListener('loadingdone', this.relayout)
    this.motionQuery.removeEventListener('change', this.onMotionChange)
    this.renderer.destroy()
  }

  // ---- setup --------------------------------------------------------------------------------

  private build(): void {
    const width = Math.max(1, window.innerWidth)
    const height = Math.max(1, window.innerHeight)
    // Drawn on the CPU, the field and everything printed on it go at one device px a CSS px: a
    // quarter of the pixels to work out, lay on and composite, which the CPU (and, without the GPU,
    // the browser's compositing) has to do every frame. The cells are a little larger for it.
    const dpr = this.renderer.kind === 'canvas2d' ? 1 : Math.min(2, window.devicePixelRatio || 1)
    const cellPx = Math.max(1, Math.round(FOG.CELL * dpr))
    const pixelWidth = Math.max(1, Math.round(width * dpr))
    const pixelHeight = Math.max(1, Math.round(height * dpr))
    const geometry: FieldGeometry = {
      width,
      height,
      dpr,
      pixelWidth,
      pixelHeight,
      grainPx: Math.max(2, Math.round(this.settings.grain * dpr)),
      cols: Math.ceil(pixelWidth / cellPx),
      rows: Math.ceil(pixelHeight / cellPx),
      cellPxW: cellPx,
      cellPxH: cellPx,
      cellW: cellPx / dpr,
      cellH: cellPx / dpr,
    }
    this.geometry = geometry
    this.cells = new Uint8Array(geometry.cols * geometry.rows * 4)
    // A new grid: the text is laid on it afresh, whatever it covered on the last.
    this.clearBoxes = [-1]
    for (let o = 0; o < this.cells.length; o += 4) this.cells[o] = this.cells[o + 1] = 255

    // The reference sizes its fluid grid from its character cells × RES_SCALE; the wake's grid
    // stands in for them here.
    let fluidCols = Math.ceil(width / FOG.CELL) * FOG.RES_SCALE
    let fluidRows = Math.ceil(height / FOG.CELL) * FOG.RES_SCALE
    const crowding = Math.sqrt((fluidCols * fluidRows) / FOG.MAX_NODES)
    if (crowding > 1) {
      fluidCols /= crowding
      fluidRows /= crowding
    }
    const fluid = new FluidField(width, height, Math.round(fluidCols), Math.round(fluidRows))
    this.fluid = fluid
    this.warp = {
      data: new Float32Array(fluid.size * 2),
      cols: fluid.cols,
      rows: fluid.rows,
      scaleX: fluid.scaleX,
      scaleY: fluid.scaleY,
    }
    this.warpScratch = new Float32Array(fluid.size * 2)
    this.rowY = Float32Array.from({ length: geometry.rows }, (_, j) => (j + 0.5) * geometry.cellH)
    this.renderer.setGeometry(geometry)
    this.watchDensity(window.devicePixelRatio || 1)
    this.refreshClearMask()
    for (const listener of this.geometryListeners) listener(geometry)
  }

  /** Rebuild when the screen's density moves off `dpr` (another screen, or the page zoomed). */
  private watchDensity(dpr: number): void {
    this.densityQuery?.removeEventListener('change', this.onDensityChange)
    this.densityQuery = window.matchMedia(`(resolution: ${dpr}dppx)`)
    this.densityQuery.addEventListener('change', this.onDensityChange)
  }

  // ---- loop ---------------------------------------------------------------------------------

  private start(): void {
    if (this.running || !this.booted || this.destroyed) return
    if (this.reduceMotion) {
      this.render(0)
      return
    }
    this.running = true
    this.lastFrame = 0
    this.raf = requestAnimationFrame(this.frame)
  }

  private stop(): void {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  private readonly frame = (now: number): void => {
    this.raf = 0
    const { fluid } = this
    // Out of sight, the loop rests until some of the field shows again (setCovered).
    if (!this.running || !fluid || this.covered) return
    let dt = this.lastFrame ? (now - this.lastFrame) / 1000 : 0.016
    this.lastFrame = now
    if (dt > 0.05) dt = 0.05
    else if (dt <= 0) dt = 0.016
    const time = now / 1000
    if (drains(this.reveal)) {
      // Only the ground shows: no picture to carry, no fog, no zone over it. It is drawn at the
      // stars' beat, or at once when how open the sky is changes.
      this.moveZone(dt)
      if (this.shareChanged || time - this.groundAt >= GROUND_BEAT || time < this.groundAt) this.render(time)
      this.raf = requestAnimationFrame(this.frame)
      return
    }
    fluid.step(dt, this.settings.trailLength, this.renderer.canWarp ? this.settings.push : 0)
    this.moveZone(dt)
    this.render(time)
    this.raf = requestAnimationFrame(this.frame)
  }

  // ---- each frame ---------------------------------------------------------------------------

  private render(time: number): void {
    if (!this.geometry) return
    if (drains(this.reveal)) {
      // The renderers draw drained ground from how open the sky is and the time alone.
      this.groundAt = time
      const cellsChanged = this.shareChanged
      this.shareChanged = false
      this.renderer.draw({ time, cells: this.cells, cellsChanged, settings: this.settings, warp: null, reveal: this.reveal, zone: null })
      return
    }
    const warping = this.renderer.canWarp && this.updateWarp()
    const cellsChanged = this.shareChanged
    this.shareChanged = false
    this.renderer.draw({
      time,
      cells: this.cells,
      cellsChanged,
      settings: this.settings,
      warp: warping ? this.warp : null,
      reveal: this.reveal,
      zone: this.settings.zone > 0 && this.zoneOut && this.running && this.zoneR > 0.5 ? { x: this.zoneX, y: this.zoneY, radius: this.zoneR } : null,
      cut: this.cutFrame(),
      picture: this.picture,
    })
  }

  /**
   * The zone round the cursor: it comes out where the pointer is, growing from nothing, follows it
   * on a spring, a little behind, and shrinks away when the pointer leaves.
   */
  private moveZone(dt: number): void {
    this.zoneHold = Math.max(0, this.zoneHold - dt)
    const wanted = this.settings.zone > 0 && (this.hasPointer || this.zoneHold > 0)
    if (wanted && !this.zoneOut) {
      this.zoneOut = true
      this.zoneX = this.pointerX
      this.zoneY = this.pointerY
      this.zoneVX = this.zoneVY = this.zoneR = this.zoneVR = 0
    }
    if (!this.zoneOut) return
    const width = this.geometry?.width ?? 0
    const radius = wanted ? Math.min(ZONE.MAX, Math.max(ZONE.MIN, width * ZONE.SIZE)) * Math.min(1, this.settings.zone) : 0
    const [follow, followDamping] = ZONE.FOLLOW
    const [grow, growDamping] = ZONE.GROW
    // In short steps, so the springs stay steady whatever the frame rate.
    for (let left = dt; left > 0; left -= ZONE_STEP) {
      const h = Math.min(left, ZONE_STEP)
      this.zoneVX += (follow * (this.pointerX - this.zoneX) - followDamping * this.zoneVX) * h
      this.zoneVY += (follow * (this.pointerY - this.zoneY) - followDamping * this.zoneVY) * h
      this.zoneVR += (grow * (radius - this.zoneR) - growDamping * this.zoneVR) * h
      this.zoneX += this.zoneVX * h
      this.zoneY += this.zoneVY * h
      this.zoneR += this.zoneVR * h
    }
    if (!wanted && this.zoneR < 0.5) {
      this.zoneOut = false
      this.zoneR = 0
    }
  }

  /**
   * Turn the fluid's carried coordinates into the displacement the renderer slides the picture
   * by. Where the wind shears hard, the whole field is scaled back so the picture stretches at
   * most by WARP_LIMIT and never folds over itself. Returns false when nothing has moved.
   */
  private updateWarp(): boolean {
    const { fluid, geometry, warp } = this
    if (!fluid || !geometry || !warp || fluid.charactersHome) return false
    const { cols: w, rows: h, charU, charV, scaleX, scaleY } = fluid
    const { data } = warp
    const toU = 1 / (w - 1)
    const toV = 1 / (h - 1)
    let moved = 0
    for (let j = 0; j < h; j++) {
      const homeV = j * toV
      for (let i = 0, k = j * w; i < w; i++, k++) {
        const dx = (charU[k] - i * toU) * geometry.width
        const dy = (charV[k] - homeV) * geometry.height
        data[k * 2] = dx
        data[k * 2 + 1] = dy
        const m = (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy)
        if (m > moved) moved = m
      }
    }
    if (moved < 0.05) return false

    // The wind is concentrated in a narrow band along the path; blur its displacement so the
    // picture slides as one smooth sheet instead of tearing at the band's edges.
    const radius = Math.max(1, Math.round(this.settings.pushBlur * Math.min(scaleX, scaleY)))
    blurPairs(data, this.warpScratch, w, h, radius)
    blurPairs(data, this.warpScratch, w, h, radius)

    // The steepest stretch anywhere: an upper bound on how much the picture is scaled.
    let shear = 0
    for (let j = 0; j < h - 1; j++) {
      for (let i = 0, k = j * w; i < w - 1; i++, k++) {
        const o = k * 2
        const xx = (data[o + 2] - data[o]) * scaleX
        const xy = (data[o + w * 2] - data[o]) * scaleY
        const yx = (data[o + 3] - data[o + 1]) * scaleX
        const yy = (data[o + w * 2 + 1] - data[o + 1]) * scaleY
        const sx = (xx < 0 ? -xx : xx) + (xy < 0 ? -xy : xy)
        const sy = (yx < 0 ? -yx : yx) + (yy < 0 ? -yy : yy)
        if (sx > shear) shear = sx
        if (sy > shear) shear = sy
      }
    }
    if (shear > FIELD.WARP_LIMIT) {
      const scale = FIELD.WARP_LIMIT / shear
      for (let k = 0; k < data.length; k++) data[k] *= scale
    }
    return true
  }

  /**
   * Measures what the page has laid over the field, after a scroll, a resize or new content: the
   * floor and the covers (whether any of the field shows), and the marked text, which is measured
   * only while the picture shows round it; until then it is noted as stale, as when drained.
   */
  private measurePage(elements?: Iterable<Element>): void {
    const covered = this.coveredNow()
    if (covered || drains(this.reveal)) {
      this.clearStale = true
      this.measureFloor()
      if (this.shareChanged && !this.running) this.render(0)
    } else {
      this.clearStale = false
      this.measureClearMask(elements)
    }
    this.setCovered(covered)
  }

  /**
   * The page's layout read into document px (laid): done when it may have moved other than by a
   * scroll, never for a scroll alone, so scrolling reads no layout here.
   */
  private readLayout(): void {
    const laid = this.laid
    laid.stale = false
    const scroll = window.scrollY
    const width = document.documentElement.clientWidth
    const floor = document.querySelector(FLOOR_SELECTOR)
    laid.floor = floor ? floor.getBoundingClientRect().top + scroll : Infinity
    laid.covers.length = 0
    for (const cover of document.querySelectorAll(COVER_SELECTOR)) {
      const box = cover.getBoundingClientRect()
      if (box.left <= 0.5 && box.right >= width - 0.5 && box.bottom > box.top) laid.covers.push(box.top + scroll, box.bottom + scroll)
    }
  }

  private measureClearMask(elements?: Iterable<Element>): void {
    const { geometry, laid } = this
    if (!geometry) return
    if (laid.stale) this.readLayout()
    // Text well off the screen, where it was last measured, and no text on the mask: nothing to
    // read, nothing changes.
    const scroll = this.scrollTop()
    const height = geometry.height
    const margin = height * PAGE_MARGIN
    const away = laid.textBottom - scroll < -margin || laid.textTop - scroll > height + margin
    if (!away || this.clearBoxes.length > 0) {
      // The mask hangs only on the cells the text covers: while those are the same (text held
      // still while the page scrolls), so is the mask, and nothing is redone.
      const extent = this.textExtent
      const boxes = clearBoxes(elements ?? document.querySelectorAll(CLEAR_SELECTOR), geometry.cols, geometry.rows, geometry.cellW, geometry.cellH, this.nextBoxes, extent)
      // The boxes are read off the layout as it is, so they go down the page by the window's own scroll.
      const at = window.scrollY
      laid.textTop = extent.top + at
      laid.textBottom = extent.bottom + at
      if (!sameBoxes(boxes, this.clearBoxes)) {
        this.nextBoxes = this.clearBoxes
        this.clearBoxes = boxes
        const mask = clearMask(boxes, geometry.cols, geometry.rows)
        // Each cell's share of the picture's light: all of it on open ground, less behind text.
        for (let k = 0; k < mask.length; k++) this.cells[k * 4] = ((1 - mask[k]! * (1 - FIELD.TEXT_LIGHT)) * 255 + 0.5) | 0
        this.shareChanged = true
      }
    }
    this.measureFloor()
    if (!this.running && this.shareChanged) this.render(0)
  }

  /**
   * Whether nothing of the field can be seen: the page's floor (under which the field is only plain
   * ground, the floor's own colour) and its covers (COVER_SELECTOR), each as wide as the screen,
   * running on unbroken from PAGE_MARGIN of a screen over its top to as far under its foot.
   */
  private coveredNow(): boolean {
    const { laid, geometry } = this
    if (laid.stale) this.readLayout()
    const scroll = this.scrollTop()
    const height = geometry?.height ?? window.innerHeight
    const margin = height * PAGE_MARGIN
    const covers = laid.covers
    let reach = -margin
    for (let moved = true; moved && reach < height + margin; ) {
      moved = false
      if (laid.floor - scroll <= reach + 0.5) {
        reach = Infinity
        break
      }
      for (let k = 0; k < covers.length; k += 2) {
        const top = covers[k]! - scroll
        const bottom = covers[k + 1]! - scroll
        if (top <= reach + 0.5 && bottom > reach) {
          reach = bottom
          moved = true
        }
      }
    }
    return reach >= height + margin
  }

  /**
   * The field goes out of sight, or comes back. Going, it draws once more as it stands (under a
   * floor still fading in, that is plain ground); coming back, it draws at once, in this frame, and
   * its loop runs on.
   */
  private setCovered(covered: boolean): void {
    if (covered === this.covered) return
    this.covered = covered
    if (covered) {
      this.render(this.running ? performance.now() / 1000 : 0)
      return
    }
    if (this.clearStale && !drains(this.reveal)) {
      this.clearStale = false
      this.measureClearMask()
    }
    if (this.running && !this.raf) this.frame(performance.now())
  }

  /**
   * How open the sky is, row by row: all of it, down to nothing at the page's floor. Marks the
   * cells changed only where a row's openness did.
   */
  private measureFloor(): void {
    const { geometry, cells, laid } = this
    if (!geometry) return
    if (laid.stale) this.readLayout()
    const top = laid.floor - this.scrollTop()
    for (let j = 0; j < geometry.rows; j++) {
      const t = Math.min(1, Math.max(0, (top - this.rowY[j]!) / FIELD.FLOOR_FADE))
      const open = (t * t * (3 - 2 * t) * 255 + 0.5) | 0
      const start = j * geometry.cols * 4 + 1
      if (cells[start] === open) continue
      this.shareChanged = true
      for (let o = start, end = (j + 1) * geometry.cols * 4; o < end; o += 4) cells[o] = open
    }
  }

  // ---- events -------------------------------------------------------------------------------

  private readonly onPointerMove = (event: PointerEvent): void => {
    // The wind follows a mouse or pen; touch drags are left to scrolling.
    if (event.pointerType === 'touch') return
    const hadPointer = this.hasPointer
    const dx = event.clientX - this.pointerX
    const dy = event.clientY - this.pointerY
    const elapsed = (event.timeStamp - this.pointerTime) / 1000
    this.hasPointer = true
    this.pointerX = event.clientX
    this.pointerY = event.clientY
    this.pointerTime = event.timeStamp
    this.cutTo(event.clientX, event.clientY, hadPointer, hadPointer && elapsed > 0 ? Math.hypot(dx, dy) / elapsed : 0)
    // Drained, there is no picture for the wind to carry.
    if (!hadPointer || !this.running || !this.fluid || drains(this.reveal)) return
    this.fluid.stroke(dx, dy, event.clientX, event.clientY, elapsed, this.settings.wind, this.sizeScale)
  }

  /**
   * The cut follows the pointer: a point each MIN_STEP px it goes, so holding still cuts nothing.
   * One that comes after the pointer left, or after the last point healed, starts a new stroke.
   */
  private cutTo(x: number, y: number, hadPointer: boolean, speed: number): void {
    if (this.settings.cut <= 0 || !this.running || drains(this.reveal)) return
    // A fresh stroke starts from its own first speed; after that each move eases it along.
    this.cutSpeed = hadPointer ? this.cutSpeed + (speed - this.cutSpeed) * CUT.SPEED_EASE : speed
    const path = this.cutPath
    const now = performance.now() / 1000
    const last = path[path.length - 1]
    const live = last !== undefined && now - last.t < CUT.LIFE * (1 + CUT.LIFE_FAST * last.pace)
    if (live && hadPointer && Math.hypot(x - last.x, y - last.y) < CUT.MIN_STEP) return
    path.push({ x, y, t: now, joined: live && hadPointer, pace: cutPace(this.cutSpeed) })
    if (path.length > CUT.MAX_POINTS) path.shift()
  }

  /** The cut as it stands this frame, its healed points let go, or null with nothing left of it. */
  private cutFrame(): { points: Float32Array; paces: Float32Array; count: number; box: [number, number, number, number] } | null {
    const path = this.cutPath
    if (this.settings.cut <= 0 || !this.running) {
      path.length = 0
      return null
    }
    const now = performance.now() / 1000
    let gone = 0
    const span = (pace: number) => CUT.LIFE * (1 + CUT.LIFE_FAST * pace)
    while (gone < path.length && now - path[gone]!.t >= span(path[gone]!.pace)) gone++
    if (gone) path.splice(0, gone)
    if (path.length < 2) return null
    const points = this.cutPoints
    const paces = this.cutPaces
    const depth = Math.min(1, this.settings.cut)
    let widest = 0
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    path.forEach((point, k) => {
      points[k * 4] = point.x
      points[k * 4 + 1] = point.y
      points[k * 4 + 2] = Math.max(0, 1 - (now - point.t) / span(point.pace)) * depth
      points[k * 4 + 3] = k > 0 && point.joined ? 1 : 0
      paces[k] = point.pace
      if (point.pace > widest) widest = point.pace
      if (point.x < left) left = point.x
      if (point.x > right) right = point.x
      if (point.y < top) top = point.y
      if (point.y > bottom) bottom = point.y
    })
    // Out as far as the widest point's groove (ragged up to a quarter past it) and its rim.
    const reach = (CUT.WIDTH[0] + (CUT.WIDTH[1] - CUT.WIDTH[0]) * widest) * 1.25 + CUT.RIM[0] + (CUT.RIM[1] - CUT.RIM[0]) * widest
    return { points, paces, count: path.length, box: [left - reach, top - reach, right + reach, bottom + reach] }
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.target instanceof Element && event.target.closest(IGNORE_SELECTOR)) return
    this.hasPointer = true
    this.pointerX = event.clientX
    this.pointerY = event.clientY
    this.pointerTime = event.timeStamp
    // A finger has no hover: the zone comes out where it touched, and stays a moment.
    if (event.pointerType === 'touch') {
      this.hasPointer = false
      this.zoneHold = ZONE.TOUCH_HOLD
    }
    if (this.running && !drains(this.reveal)) this.fluid?.splash(event.clientX, event.clientY, this.sizeScale)
  }

  private readonly onPointerOut = (event: PointerEvent): void => {
    // Leaving the window: forget the last position so re-entry doesn't count as a long, fast move.
    if (!event.relatedTarget) this.hasPointer = false
  }

  /** The screen's density changed: draw at the new one at once, and tell what prints on the field. */
  private readonly onDensityChange = (): void => {
    if (!this.booted || this.destroyed) return
    window.clearTimeout(this.resizeTimer)
    this.build()
    this.render(this.running ? performance.now() / 1000 : 0)
  }

  private readonly onResize = (): void => {
    window.clearTimeout(this.resizeTimer)
    this.resizeTimer = window.setTimeout(() => {
      if (!this.booted || this.destroyed) return
      this.build()
      this.render(this.running ? performance.now() / 1000 : 0)
    }, 120)
  }

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.stop()
    else this.start()
  }

  private readonly onMotionChange = (event: MediaQueryListEvent): void => {
    this.reduceMotion = event.matches
    if (this.reduceMotion) {
      this.stop()
      this.fluid?.reset()
    }
    this.start()
  }

  /** A lost WebGL context came back: repaint a still frame (a running loop repaints anyway). */
  private readonly onRendererRestored = (): void => {
    if (this.booted && !this.destroyed && !this.running) this.render(0)
  }

  /**
   * The page scrolled, or text or a cover moved or resized: measure it all again on the next frame
   * (measurePage). Drained or covered, nothing of the picture shows to step back from text, so only
   * the floor and the covers are followed, and the text is measured when the field comes back.
   */
  private readonly scheduleClearMask = (): void => {
    if (this.clearFrame || this.destroyed) return
    this.clearFrame = requestAnimationFrame(() => {
      this.clearFrame = 0
      if (!this.booted || this.destroyed) return
      this.measurePage()
    })
  }
  /** Something on the page changed size, or a face arrived: its layout is read again with the next measure. */
  private readonly relayout = (): void => {
    this.laid.stale = true
    this.scheduleClearMask()
  }

}
