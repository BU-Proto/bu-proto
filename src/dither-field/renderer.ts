import { CanvasFieldRenderer } from './canvasRenderer'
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
 * A picture of light a page hands the field to print in the field's own cells, taking them over
 * from the field's own: how the landing turns its first screen into the next one in place. Each
 * cell is the field's ink or the picture's, dithered by the same rule, and goes over once. At a mix
 * of 1 the cells are exactly the ones a print layer (printLayer.ts) would print from the same
 * picture, so the page can take the picture over at once.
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
   * How many of the field's cells the picture has taken, 0 to 1. A cell taken shows the picture's
   * ink, one not yet taken its own; they go over a cell at a time, each once (settings'
   * PICTURE_TAKE), so no cell ever shows an ink that neither picture has there. The field's sway
   * and the wind's push go as the picture comes, so at 1 nothing is left of the field but its
   * lattice.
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
  destroy(): void
}

/**
 * Draw with WebGL2 where it's available: the GPU works out every cell each frame, so the whole
 * field can stay in motion at full frame rate. Otherwise fall back to Canvas 2D.
 * `onRestored` runs when a lost WebGL context comes back, so a still frame can be redrawn.
 */
export function createFieldRenderer(canvas: HTMLCanvasElement, onRestored: () => void): FieldRenderer {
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
