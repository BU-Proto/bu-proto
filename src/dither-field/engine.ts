import { FluidField } from './fluid'
import { createValueNoise } from './noise'
import { createFieldRenderer, type FieldGeometry, type FieldRenderer, type Reveal, type WarpField } from './renderer'
import { FIELD, FOG, ZONE, type FieldSettings } from './settings'
import { buildClearMask, CLEAR_SELECTOR } from './textClearing'

/** Pointer-downs inside elements marked `data-fog-ignore` (e.g. the tweak panel) don't splash. */
const IGNORE_SELECTOR = '[data-fog-ignore]'
/** The zone's springs are stepped this often, in seconds. */
const ZONE_STEP = 1 / 240
/** The element whose top edge is the field's floor on this page, if it has one. */
const FLOOR_SELECTOR = '[data-field-floor]'
/**
 * Drained, the field is only its ground, whose one motion is the stars' beat: a star dims and
 * comes back a few times a minute. Drawn this often, in seconds, no step of it is late enough to see.
 */
const GROUND_BEAT = 1 / 8

/** Whether a reveal leaves nothing of the field but its ground. */
const drains = (reveal: Reveal | null) => reveal !== null && reveal.level <= 0

/**
 * Box-blur a grid of w × h nodes holding two interleaved floats each, in place, with edges
 * clamped. Running sums keep it linear in the grid size whatever the radius.
 */
function blurPairs(data: Float32Array, scratch: Float32Array, w: number, h: number, r: number): void {
  const inv = 1 / (2 * r + 1)
  for (let j = 0; j < h; j++) {
    const row = j * w
    for (let c = 0; c < 2; c++) {
      let sum = 0
      for (let o = -r; o <= r; o++) sum += data[(row + (o < 0 ? 0 : o > w - 1 ? w - 1 : o)) * 2 + c]
      for (let i = 0; i < w; i++) {
        scratch[(row + i) * 2 + c] = sum * inv
        const add = i + r + 1 > w - 1 ? w - 1 : i + r + 1
        const drop = i - r < 0 ? 0 : i - r
        sum += data[(row + add) * 2 + c] - data[(row + drop) * 2 + c]
      }
    }
  }
  for (let i = 0; i < w; i++) {
    for (let c = 0; c < 2; c++) {
      let sum = 0
      for (let o = -r; o <= r; o++) sum += scratch[((o < 0 ? 0 : o > h - 1 ? h - 1 : o) * w + i) * 2 + c]
      for (let j = 0; j < h; j++) {
        data[(j * w + i) * 2 + c] = sum * inv
        const add = j + r + 1 > h - 1 ? h - 1 : j + r + 1
        const drop = j - r < 0 ? 0 : j - r
        sum += scratch[(add * w + i) * 2 + c] - scratch[(drop * w + i) * 2 + c]
      }
    }
  }
}

/**
 * Bilinear sample of a node grid (w × h nodes, `stride` floats per node, starting at `offset`)
 * at node coordinates (x, y), clamped to the grid.
 */
function sampleNodes(
  data: Float32Array,
  w: number,
  h: number,
  stride: number,
  offset: number,
  x: number,
  y: number,
): number {
  x = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x
  y = y < 0 ? 0 : y > h - 1.001 ? h - 1.001 : y
  const i = x | 0
  const j = y | 0
  const fx = x - i
  const fy = y - j
  const a = (j * w + i) * stride + offset
  const b = a + w * stride
  return (
    (data[a] * (1 - fx) + data[a + stride] * fx) * (1 - fy) + (data[b] * (1 - fx) + data[b + stride] * fx) * fy
  )
}

/**
 * Runs the field in a full-viewport canvas: a tilted lattice of small square cells, each one flat
 * ink, dithered from a picture of light (see dither.ts and shapes.ts).
 *
 * - The picture stays where it is apart from a slow ambient sway and the waves that drift through
 *   its brightness.
 * - The cursor's wind (a Stable-Fluids simulation) carries the picture: it slides under the cells
 *   around the pointer and eases back, while the cells stay put. Every few seconds a gentle swell
 *   slides a patch of it on its own, so the field keeps breathing.
 * - Along the pointer's path a fog is laid down that lights the cells under it, born where the
 *   pointer passes and gone within about a second.
 * - Behind marked text the picture's light comes down, so copy set on the field stays readable.
 *
 * The CPU runs the fluid, lays the fog onto a coarse grid and works out how far the picture has
 * slid. The WebGL2 renderer does the rest per cell on the GPU; where WebGL2 isn't available, a
 * Canvas 2D renderer draws the same field a few times a second, held in place. The engine owns
 * its DOM listeners and animation loop; call `destroy()` to release them.
 */
export class DitherFieldEngine {
  private readonly renderer: FieldRenderer
  private readonly noise = createValueNoise(FOG.NOISE_N)
  private readonly motionQuery: MediaQueryList
  private readonly clearObserver: ResizeObserver | null

  private settings: FieldSettings
  private reduceMotion: boolean

  // Grid.
  private geometry: FieldGeometry | null = null
  /** The wake's cell size relative to the reference fog's 11px cells; scales brush and rings. */
  private readonly sizeScale = FOG.CELL / FOG.REF_CELL
  /** 4 bytes per cell of the wake's grid for the renderer: its share of the light, a spare, wake on, wake strength. */
  private cells = new Uint8Array(0)
  /** How much of the field is drawn; null is all of it. */
  private reveal: Reveal | null = null

  // Per column / row, fixed for a given grid.
  private colX = new Float32Array(0)
  private colNode = new Int32Array(0)
  private colFrac = new Float32Array(0)
  private rowY = new Float32Array(0)
  private rowNode = new Int32Array(0)
  private rowFrac = new Float32Array(0)

  // Fluid.
  private fluid: FluidField | null = null
  /** How far the wind has carried the picture, for the renderer to slide it. */
  private warp: WarpField | null = null
  private warpScratch = new Float32Array(0)
  /** Longest slide in the warp field, CSS px. */
  private warpReach = 0
  /** Cells whose fog bytes were written last frame: [i0, j0, i1, j1] inclusive. */
  private fogRect: [number, number, number, number] | null = null
  private clearMask: Float32Array = new Float32Array(0)
  /** The clear mask changed, so `cells` needs uploading even if the fog didn't move. */
  private shareChanged = false
  private texTime = 0

  // Pointer.
  private hasPointer = false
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
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    this.reduceMotion = this.motionQuery.matches
    this.clearObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(this.scheduleClearMask)

    window.addEventListener('pointermove', this.onPointerMove, { passive: true })
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true })
    window.addEventListener('pointerout', this.onPointerOut)
    window.addEventListener('resize', this.onResize)
    window.addEventListener('scroll', this.scheduleClearMask, { passive: true })
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    // Copy set in a face that arrives late moves when it does: measure the clearing again.
    document.fonts.addEventListener('loadingdone', this.scheduleClearMask)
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
  watchGeometry(listener: (geometry: FieldGeometry) => void): () => void {
    this.geometryListeners.add(listener)
    return () => this.geometryListeners.delete(listener)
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
      this.measureClearMask(document.querySelectorAll(CLEAR_SELECTOR))
    }
    this.groundAt = -Infinity
    if (!this.running) this.render(0)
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
    if (this.clearObserver) {
      this.clearObserver.disconnect()
      for (const element of elements) this.clearObserver.observe(element)
      // The floor moves when the page's ground does, which changes its height.
      const floor = document.querySelector(FLOOR_SELECTOR)
      if (floor) this.clearObserver.observe(floor)
    }
    this.measureClearMask(elements)
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.stop()
    cancelAnimationFrame(this.clearFrame)
    window.clearTimeout(this.resizeTimer)
    this.clearObserver?.disconnect()
    this.densityQuery?.removeEventListener('change', this.onDensityChange)
    this.densityQuery = null
    this.geometryListeners.clear()
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointerout', this.onPointerOut)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('scroll', this.scheduleClearMask)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    document.fonts.removeEventListener('loadingdone', this.scheduleClearMask)
    this.motionQuery.removeEventListener('change', this.onMotionChange)
    this.renderer.destroy()
  }

  // ---- setup --------------------------------------------------------------------------------

  private build(): void {
    const width = Math.max(1, window.innerWidth)
    const height = Math.max(1, window.innerHeight)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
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
    for (let o = 0; o < this.cells.length; o += 4) this.cells[o] = this.cells[o + 1] = 255
    this.fogRect = null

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
    this.layoutCells(geometry, fluid)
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

  /** Precompute where each column and row of the wake's grid sits on the fluid grid. */
  private layoutCells(geometry: FieldGeometry, fluid: FluidField): void {
    const { cols, rows, cellW, cellH } = geometry
    this.colX = new Float32Array(cols)
    this.colNode = new Int32Array(cols)
    this.colFrac = new Float32Array(cols)
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * cellW
      const node = Math.min(x * fluid.scaleX, fluid.cols - 1.001)
      this.colX[i] = x
      this.colNode[i] = node | 0
      this.colFrac[i] = node - (node | 0)
    }
    this.rowY = new Float32Array(rows)
    this.rowNode = new Int32Array(rows)
    this.rowFrac = new Float32Array(rows)
    for (let j = 0; j < rows; j++) {
      const y = (j + 0.5) * cellH
      const node = Math.min(y * fluid.scaleY, fluid.rows - 1.001)
      this.rowY[j] = y
      this.rowNode[j] = node | 0
      this.rowFrac[j] = node - (node | 0)
    }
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
    if (!this.running || !fluid) return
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
    this.texTime += dt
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
    const cellsChanged = this.paintFog(warping) || this.shareChanged
    this.shareChanged = false
    this.renderer.draw({
      time,
      cells: this.cells,
      cellsChanged,
      settings: this.settings,
      warp: warping ? this.warp : null,
      reveal: this.reveal,
      zone: this.zoneOut && this.running && this.zoneR > 0.5 ? { x: this.zoneX, y: this.zoneY, radius: this.zoneR } : null,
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
    const radius = Math.max(1, Math.round(FIELD.WARP_BLUR * Math.min(scaleX, scaleY)))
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
    const scale = shear > FIELD.WARP_LIMIT ? FIELD.WARP_LIMIT / shear : 1
    let reach = 0
    for (let k = 0; k < data.length; k++) {
      const d = (data[k] *= scale)
      if (d > reach) reach = d
      else if (-d > reach) reach = -d
    }
    this.warpReach = reach
    return true
  }

  /**
   * The fog's part of each cell of the wake's grid: how strongly it lights the cells under it,
   * grained by a drifting noise so it reads as light through mist. Only the cells around the fog
   * are visited. With `warping`, the renderer draws the picture where the wind has carried it, so
   * the fog is read there. Returns whether any cell changed.
   */
  private paintFog(warping: boolean): boolean {
    const { fluid, geometry, warp, cells, clearMask, noise } = this
    if (!fluid || !geometry || !warp) return false
    const { cols, rows, cellW, cellH } = geometry
    const hadFog = this.fogRect !== null

    // Put last frame's cells back to "no fog".
    if (this.fogRect) {
      const [a0, b0, a1, b1] = this.fogRect
      for (let j = b0; j <= b1; j++) {
        for (let o = (j * cols + a0) * 4, end = (j * cols + a1) * 4; o <= end; o += 4) {
          cells[o + 2] = 0
          cells[o + 3] = 0
        }
      }
      this.fogRect = null
    }
    const box = fluid.fogBox
    if (fluid.maxDensity < FOG.MIN_DENSITY || box.i1 < box.i0) return hadFog

    // The fog's nodes in cells, widened by a node for interpolation and by the longest slide.
    const margin = warping ? this.warpReach : 0
    const i0 = Math.max(0, Math.floor(((box.i0 - 1) / fluid.scaleX - margin) / cellW))
    const i1 = Math.min(cols - 1, Math.ceil(((box.i1 + 1) / fluid.scaleX + margin) / cellW))
    const j0 = Math.max(0, Math.floor(((box.j0 - 1) / fluid.scaleY - margin) / cellH))
    const j1 = Math.min(rows - 1, Math.ceil(((box.j1 + 1) / fluid.scaleY + margin) / cellH))
    if (i1 < i0 || j1 < j0) return hadFog
    this.fogRect = [i0, j0, i1, j1]

    const { colX, colNode, colFrac, rowY, rowNode, rowFrac } = this
    const { cols: fw, rows: fh, density, scaleX, scaleY } = fluid
    const shift = warp.data
    const flow = this.texTime * FOG.TEX_FLOW
    const texStepX = (cellW / cellH) * FOG.TEX_SCALE
    for (let j = j0; j <= j1; j++) {
      const y = rowY[j]
      const fy = rowFrac[j]
      const nodeRow = rowNode[j] * fw
      for (let i = i0; i <= i1; i++) {
        const k = j * cols + i
        let d: number
        if (warping) {
          // Where this cell is drawn: solve p + shift(p) = home by two fixed-point steps.
          const x = colX[i]
          let px = x - sampleNodes(shift, fw, fh, 2, 0, x * scaleX, y * scaleY)
          let py = y - sampleNodes(shift, fw, fh, 2, 1, x * scaleX, y * scaleY)
          const sx = sampleNodes(shift, fw, fh, 2, 0, px * scaleX, py * scaleY)
          const sy = sampleNodes(shift, fw, fh, 2, 1, px * scaleX, py * scaleY)
          px = x - sx
          py = y - sy
          d = sampleNodes(density, fw, fh, 1, 0, px * scaleX, py * scaleY)
        } else {
          const fx = colFrac[i]
          const n00 = nodeRow + colNode[i]
          d =
            (density[n00] * (1 - fx) + density[n00 + 1] * fx) * (1 - fy) +
            (density[n00 + fw] * (1 - fx) + density[n00 + fw + 1] * fx) * fy
        }
        if (d < FOG.MIN_DENSITY) continue
        const c = clearMask[k]
        const keep = c > 0 ? 1 - c * c * (3 - 2 * c) : 1
        if (keep < 0.5) continue
        if (d > 1) d = 1
        const o = k * 4
        const n = noise.sample(i * texStepX + flow, j * FOG.TEX_SCALE - flow * 0.7)
        const texture = FOG.TEX_FLOOR + (1 - FOG.TEX_FLOOR) * Math.pow(n, FOG.TEX_SHAPE)
        cells[o + 2] = 1
        cells[o + 3] = (texture * d * keep * 255 + 0.5) | 0
      }
    }
    return true
  }

  private measureClearMask(elements: Iterable<Element>): void {
    const { geometry } = this
    if (!geometry) return
    const mask = buildClearMask(elements, geometry.cols, geometry.rows, geometry.cellW, geometry.cellH)
    this.clearMask = mask
    // Each cell's share of the picture's light: all of it on open ground, less behind text.
    for (let k = 0; k < mask.length; k++) this.cells[k * 4] = ((1 - mask[k]! * (1 - FIELD.TEXT_LIGHT)) * 255 + 0.5) | 0
    this.shareChanged = true
    this.measureFloor()
    if (!this.running) this.render(0)
  }

  /**
   * How open the sky is, row by row: all of it, down to nothing at the page's floor. Marks the
   * cells changed only where a row's openness did.
   */
  private measureFloor(): void {
    const { geometry, cells } = this
    if (!geometry) return
    const floor = document.querySelector(FLOOR_SELECTOR)
    const top = floor ? floor.getBoundingClientRect().top : Infinity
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
    // Like the reference, the trail follows a mouse or pen; touch drags are left to scrolling.
    if (event.pointerType === 'touch') return
    const hadPointer = this.hasPointer
    const dx = event.clientX - this.pointerX
    const dy = event.clientY - this.pointerY
    const elapsed = (event.timeStamp - this.pointerTime) / 1000
    this.hasPointer = true
    this.pointerX = event.clientX
    this.pointerY = event.clientY
    this.pointerTime = event.timeStamp
    // Drained, there is no picture for the wind to carry.
    if (!hadPointer || !this.running || !this.fluid || drains(this.reveal)) return
    this.fluid.stroke(dx, dy, event.clientX, event.clientY, elapsed, this.settings.wind, this.sizeScale)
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
   * Text moved or resized: recompute the clear mask on the next frame. Drained, nothing of the
   * picture shows to step back from text, so only the floor is followed, and the text is measured
   * when the field comes back.
   */
  private readonly scheduleClearMask = (): void => {
    if (this.clearFrame || this.destroyed) return
    this.clearFrame = requestAnimationFrame(() => {
      this.clearFrame = 0
      if (!this.booted || this.destroyed) return
      if (drains(this.reveal)) {
        this.clearStale = true
        if (document.querySelector(FLOOR_SELECTOR)) this.measureFloor()
        if (this.shareChanged && !this.running) this.render(0)
        return
      }
      this.measureClearMask(document.querySelectorAll(CLEAR_SELECTOR))
    })
  }
}
