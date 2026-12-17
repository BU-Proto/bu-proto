import { CanvasFieldRenderer } from './canvasRenderer'
import { canDrawOffThread, CanvasWorkerFieldRenderer } from './canvasWorkerClient'
import type { FieldSettings } from './settings'
export { BEND_KNOTS } from './settings'
import { WebGLFieldRenderer } from './webglRenderer'

/** The screen, the dither lattice laid over it, and the coarser grid the cursor's wake is kept on. */
export interface FieldGeometry {
  /** Viewport, CSS px. */
  width: number
  height: number
  dpr: number
  /** Drawing buffer, device px. */
  pixelWidth: number
  pixelHeight: number
  /** A dither cell's side in whole device px, so every cell is the same size and stays crisp. */
  grainPx: number
  /** The wake's grid: its size, and its cells in whole device px and in CSS px. */
  cols: number
  rows: number
  cellPxW: number
  cellPxH: number
  cellW: number
  cellH: number
}

/**
 * How far the wind has carried the picture, on the fluid's grid: for each node, two floats (CSS
 * px) from a point on screen back to the home of the part of the picture drifting over it.
 */
export interface WarpField {
  data: Float32Array
  cols: number
  rows: number
  /** Fluid nodes per CSS px. */
  scaleX: number
  scaleY: number
}

/**
 * How much of the field is drawn: the cells within `level` (0 to 1) of the way from a point on
 * screen (CSS px) to its farthest corner, a little ragged. Past it there is only the ground: the
 * empty sky and its stars, as the print has it wherever no light is on. A page uses it to
 * bring the field up from a point, or drain it into one.
 */
export interface Reveal {
  level: number
  x: number
  y: number
}

/**
 * A picture of light a page hands the field to print in the field's own cells, its light taking
 * over from the field's own: how the landing turns its first screen into the next one in place.
 * Between, each cell's light is the two mixed as shares of cells and dithered by the same rule, so
 * the screen is one print changing tone. At a mix of 1 the cells are exactly the ones a print layer
 * (printLayer.ts) would print from the same picture, so the page can take the picture over at once.
 */
export interface FieldPicture {
  /**
   * The light, as a print layer reads it (printLayer's LightImage): red, green, blue and cover for
   * each sample, its first sample's corner at (`x`, `y`) on the viewport and `scale` CSS px a side.
   */
  image: { width: number; height: number; data: Float32Array; x: number; y: number; scale: number }
  /** Changed whenever the samples or the size change, so they are sent again. */
  version: number
  /**
   * How far the picture's light has taken the field's over, 0 to 1: a cell's share of it comes in
   * from the bend's upper line down (settings' PICTURE_TAKE), smoothly across the screen, and its
   * ink is the two lights mixed by that share (dither.ts inkBetween), so neighbouring cells change
   * together in the matrix's order and nothing scatters. The field's sway and the wind's push go as
   * the picture comes, so at 1 nothing is left of the field but its lattice.
   */
  mix: number
  /**
   * The field's own picture bent to meet the page's, or null to leave it as it is. For each of
   * BEND_KNOTS columns, four numbers, viewport CSS px down: two lines across the field's picture at
   * rest, the upper and the lower, and where each is drawn now. Down each column the picture is
   * stretched straight between the screen's top, the two lines and its foot; between columns the
   * lines run straight.
   */
  bend: Float32Array | null
  /**
   * How the picture takes the cells, if not by the mix (null or left out): settings' TAKE way first, then
   * its four numbers. Each of these ways takes a cell whole or not at all, at a hard edge that is
   * only a few cells of the matrix wide, so the two pictures meet at a line and never show through
   * each other. The mix still says how far the picture has come, for the field's sway and wind.
   */
  take?: Float32Array | null
  /**
   * The field's own picture gathered into a part of the screen, or null to leave it where it is:
   * where a point on the screen (CSS px) reads it, `[sx, sy, ox, oy]` (it reads x·sx + ox, y·sy +
   * oy), then the box it is kept to, `[left, top, right, bottom]`. Outside the box, and wherever it
   * reads past the screen, there is only the ground. The lattice never moves: only where its cells
   * read the light.
   */
  gather?: Float32Array | null
  /**
   * Called once with the next frame's pixels as drawn (RGBA, rows from the bottom up, the field's
   * device px) and its geometry, then cleared: how a page picks up the field's cells exactly as
   * they are on the screen, to move them itself. The GPU copies them while it goes on drawing, and
   * they are handed over a frame or two later, so nothing waits on them. Only where the field can
   * take a picture.
   */
  read?: ((pixels: Uint8Array, geometry: FieldGeometry) => void) | null
}

/** The zone of coarse black and white round the cursor this frame: its middle and radius, in CSS px. */
export interface Zone {
  x: number
  y: number
  radius: number
}

/**
 * The cursor's cut this frame (see CUT): `count` points along its path, oldest first, four numbers
 * each: x and y in CSS px, how much of its life is left (1 new, 0 healed, times the cut's depth),
 * and 1 if it joins the point before it or 0 where a new stroke starts. `paces` has each point's
 * pace, 0 slow to 1 fast (cutPace). `box` bounds the path at its widest, left, top, right and
 * bottom in CSS px.
 */
export interface Cut {
  points: Float32Array
  paces: Float32Array
  count: number
  box: readonly [number, number, number, number]
}

/**
 * What a renderer draws for one frame. `cells` holds 4 bytes per cell of the wake's grid, row by
 * row: how much of the picture's own light and drift the cell keeps (0–255, less behind text),
 * how open the sky is there (0–255, falling to 0 at a page's floor), and two spare bytes.
 */
export interface FieldFrame {
  /** Seconds, for the ambient sway; 0 draws the still pose. */
  time: number
  cells: Uint8Array
  /** False when `cells` is byte-for-byte what the last frame sent. */
  cellsChanged: boolean
  settings: FieldSettings
  /** Present when the picture should be drawn where the wind has carried it. */
  warp: WarpField | null
  reveal: Reveal | null
  zone: Zone | null
  /** The cursor's cut, if the page asks for one (WebGL2 only; Canvas 2D draws without it). */
  cut?: Cut | null
  /** A page's picture to take the cells over, if any (only where `canPicture`). */
  picture?: FieldPicture | null
}

export interface FieldRenderer {
  readonly kind: 'webgl2' | 'canvas2d'
  /** Whether this renderer can slide the picture with the wind (`FieldFrame.warp`). */
  readonly canWarp: boolean
  /** Whether this renderer can hand its cells over to a page's picture and bend its own (`FieldFrame.picture`). */
  readonly canPicture: boolean
  setGeometry(geometry: FieldGeometry): void
  draw(frame: FieldFrame): void
  /**
   * Where the field is drawn on the CPU: its pixels as last drawn (RGBA, rows from the bottom up,
   * device px, as FieldPicture's read hands them) and its geometry, handed to `done` a moment
   * later; for a page that moves the field's own cells (the reassembly) where the field can't take
   * its picture. Where it can, FieldPicture's read does this.
   */
  read?(done: (pixels: Uint8Array, geometry: FieldGeometry) => void): void
  destroy(): void
}

/**
 * Draw with WebGL2 where it's available: the GPU works out every cell each frame, so the whole
 * field can stay in motion at full frame rate. Otherwise fall back to Canvas 2D.
 * `onRestored` runs when a lost WebGL context comes back, so a still frame can be redrawn.
 */
export function createFieldRenderer(canvas: HTMLCanvasElement, onRestored: () => void): FieldRenderer {
  // A canvas handed to a worker once can't be drawn on from the page again, nor handed over twice:
  // a field made again on it (the page's effects run again, as they do in development) draws on a
  // fresh twin laid over it instead.
  if (handedOver.has(canvas)) return onTwin(canvas, (twin) => createFieldRenderer(twin, onRestored))
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  })
  if (gl) {
    try {
      return new WebGLFieldRenderer(canvas, gl, onRestored)
    } catch (error) {
      console.warn('[dither-field] WebGL2 setup failed; drawing with Canvas 2D instead.', error)
    }
  }
  // Without WebGL2 every cell is worked out on the CPU: on a worker where the canvas can be handed
  // to one, so the page's own thread, and the scroll with it, is never held up by the field.
  if (!gl && canDrawOffThread(canvas)) {
    try {
      const renderer = new CanvasWorkerFieldRenderer(canvas)
      handedOver.add(canvas)
      return renderer
    } catch (error) {
      console.warn('[dither-field] The field could not be drawn on a worker; drawing it on the page instead.', error)
    }
  }
  const ctx = gl ? null : canvas.getContext('2d')
  if (ctx) return new CanvasFieldRenderer(canvas, ctx)
  // The canvas is held by a WebGL context that couldn't be set up: draw on a twin laid over it.
  const twin = canvas.cloneNode(false) as HTMLCanvasElement
  const twinCtx = twin.getContext('2d')
  if (!twinCtx) throw new Error('Canvas 2D is not supported in this browser')
  canvas.after(twin)
  canvas.style.visibility = 'hidden'
  return new CanvasFieldRenderer(twin, twinCtx, () => {
    twin.remove()
    canvas.style.visibility = ''
  })
}

/** The canvases handed to a worker (CanvasWorkerFieldRenderer): the page can't draw on them again. */
const handedOver = new WeakSet<HTMLCanvasElement>()

/**
 * A renderer made on a twin of `canvas` laid over it, `canvas` hidden under it; when the renderer
 * goes, the twin goes and `canvas` shows again.
 */
function onTwin(canvas: HTMLCanvasElement, make: (twin: HTMLCanvasElement) => FieldRenderer): FieldRenderer {
  const twin = canvas.cloneNode(false) as HTMLCanvasElement
  canvas.after(twin)
  canvas.style.visibility = 'hidden'
  const renderer = make(twin)
  const destroy = renderer.destroy.bind(renderer)
  renderer.destroy = () => {
    destroy()
    twin.remove()
    canvas.style.visibility = ''
  }
  return renderer
}
