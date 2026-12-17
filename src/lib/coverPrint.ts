// A picture printed in the site's own art: the covers of wins and events, each set in the inks and
// the grain of the first screen's print, so a pixel-art train, a dark screenshot and a white logo
// card all read as plates of the one artwork, and still as themselves.
//
// The picture's light is read as the print reads any light (dither-field/dither.ts): a lattice of
// small square cells turned TILT, each cell one flat ink, toned only by the 8 × 8 matrix. How
// bright a place in the picture is picks how far along the footer's dawn it goes (DAWN): the night
// and royal of the sky over the planet, then magenta and rose where the red air comes into the
// blue, red, gold and yellow down to the white of the day, so every cover is a plate of the same
// dawn the page ends on. Its tones are first spread a little over the ramp's whole length, so a
// dark screenshot still has its words in gold and white and a pale card its logo in deep blue,
// and the brightest white is held under the ramp's top, so a white card is a yellow-and-white
// plate and not a lamp on the page.
//
// The cells are the field's own size on screen (its grain, at its device px), so a cover has the
// same grain as the sky round it. Everything here is pure numbers: coverPrint.worker.ts draws the
// picture small and hands its pixels here, off the page's thread.

import { cellInk, INKS, latticeOf } from '../dither-field/dither.ts'
import { FIELD_MAX_DPR, PRINT_GRAIN } from '../dither-field/printLayer.ts'
import { ramp } from '../dither-field/shapes.ts'

/** How a picture is set in the print. */
export const COVER_PRINT = {
  /**
   * The share of the picture's darkest and brightest places left out when its tones are spread
   * over the ramp: a few stray pixels should not decide the whole plate's contrast.
   */
  levelsClip: 0.01,
  /** How far the tones are spread, 0 (as they are) to 1 (darkest to brightest, the whole ramp). */
  levelsStrength: 0.6,
  /** The least spread of tones a picture is stretched from, so a flat one is not blown up to noise. */
  levelsMinSpan: 0.25,
  /** How far along the dawn the brightest place goes: under 1, so white is yellow and white, not white alone. */
  top: 0.92,
  /**
   * The tone a picture's average is brought toward, 0–1, so the plates sit at one brightness on
   * the page, each keeping its own darks and lights in their order. A dark one (a screenshot of a
   * dark app) is lifted by bending its curve, a power no lower than `lift`, which raises its mids
   * and leaves its black and white where they are; a bright one (a white card, a page of notes) is
   * turned down whole, by no more than `dim`, which keeps its mids apart where bending would sink
   * them into the dark.
   */
  key: 0.45,
  lift: 0.55,
  dim: 0.86,
} as const

/** How a cover fills its frame (FitPicture). */
export const COVER_FIT = {
  /**
   * How far a picture's shape can be from its frame's and still fill it, cropped a little: a 3:2
   * photo in a 16:9 frame fills it. Past this it's shown whole instead (a square or tall flyer, a
   * phone screenshot), so nothing on it is cut off.
   */
  fillsWithin: 1.25,
  /**
   * The same for a picture shown as it is (not printed): only a shape this close to the frame's
   * fills it, so a screenshot's words are never cut at its sides; anything else is shown whole,
   * centred on a mat of its own edge's colour.
   */
  plainFillsWithin: 1.06,
  /** The picture again, behind one shown whole: this much bigger than the frame, and this bright. */
  backdropScale: 1.18,
  backdropLight: 0.55,
} as const

/** Whether a picture of this shape (width over height) fills a frame of that shape, rather than being shown whole. */
export function fillsFrame(shape: number, frame: number, within: number = COVER_FIT.fillsWithin) {
  if (!(shape > 0) || !(frame > 0)) return true
  return Math.max(shape / frame, frame / shape) <= within
}

/** A box, in the units of the frame it is in. */
export type Box = { x: number; y: number; width: number; height: number }

/** A picture `width` × `height` scaled by `scale` about the middle of a frame `frameWidth` × `frameHeight`. */
const centred = (width: number, height: number, frameWidth: number, frameHeight: number, scale: number): Box => ({
  x: (frameWidth - width * scale) / 2,
  y: (frameHeight - height * scale) / 2,
  width: width * scale,
  height: height * scale,
})

/**
 * Where a picture goes in its frame, as FitPicture lays it out: filling the frame, cropped, when
 * its shape is close to the frame's; otherwise whole in the middle, over a copy of itself filling
 * the frame and a little more (the backdrop, which is drawn blurred and dimmed).
 */
export function placePicture(width: number, height: number, frameWidth: number, frameHeight: number): { picture: Box; backdrop: Box | null } {
  const across = frameWidth / width
  const down = frameHeight / height
  const fill = centred(width, height, frameWidth, frameHeight, Math.max(across, down))
  if (fillsFrame(width / height, frameWidth / frameHeight)) return { picture: fill, backdrop: null }
  return {
    picture: centred(width, height, frameWidth, frameHeight, Math.min(across, down)),
    backdrop: centred(width, height, frameWidth, frameHeight, Math.max(across, down) * COVER_FIT.backdropScale),
  }
}

/** The device px a cover is printed at, for the screen's: the field's own, which stops at FIELD_MAX_DPR. */
export const printDpr = (devicePixelRatio: number) => Math.min(FIELD_MAX_DPR, Math.max(1, devicePixelRatio || 1))

/** A cell's side in device px at that density: the field's grain, worked out as its engine does. */
export const printGrainPx = (dpr: number) => Math.max(2, Math.round(PRINT_GRAIN * dpr))

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)

/** A pixel's brightness, 0–1: its luma (Rec. 709 on its encoded values), as dither.ts reads an ink's. */
const lumaOf = (r: number, g: number, b: number) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255

/** How a picture's brightness is read onto the ramp: see toneOf. */
export type Tone = { low: number; high: number; bend: number; exposure: number }

/** A brightness, 0–1, spread from the picture's darkest and brightest toward the whole range. */
function spread(luma: number, low: number, high: number) {
  const stretched = clamp01((luma - low) / Math.max(COVER_PRINT.levelsMinSpan, high - low))
  return clamp01(luma + (stretched - luma) * COVER_PRINT.levelsStrength)
}

/**
 * How a picture's pixels, RGBA row by row, are read onto the ramp: the darkest and brightest they
 * go, leaving out COVER_PRINT's clip at each end, which its tones are spread from; and the power
 * its spread tones are bent by, or the share they are turned down to, to bring their average to
 * COVER_PRINT's key.
 */
export function toneOf(pixels: Uint8ClampedArray): Tone {
  const counts = new Uint32Array(256)
  const total = pixels.length >> 2
  for (let i = 0; i < pixels.length; i += 4) counts[Math.round(lumaOf(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!) * 255)]!++
  const clip = total * COVER_PRINT.levelsClip
  let darkest = 0
  let below = counts[0]!
  while (darkest < 255 && below <= clip) below += counts[++darkest]!
  let brightest = 255
  let above = counts[255]!
  while (brightest > 0 && above <= clip) above += counts[--brightest]!
  const low = darkest / 255
  const high = Math.max(darkest, brightest) / 255
  let sum = 0
  for (let k = 0; k < 256; k++) sum += counts[k]! * spread(k / 255, low, high)
  const average = total > 0 ? sum / total : COVER_PRINT.key
  if (average > COVER_PRINT.key) return { low, high, bend: 1, exposure: Math.max(COVER_PRINT.dim, COVER_PRINT.key / average) }
  const bend = average > 0 ? Math.log(COVER_PRINT.key) / Math.log(average) : COVER_PRINT.lift
  return { low, high, bend: Math.max(COVER_PRINT.lift, bend), exposure: 1 }
}

/**
 * The footer's dawn, as the print's light, from the dark up: night, dusk and royal; red coming in
 * over the royal (magenta and pink among it); rose and red as the blue goes; gold and yellow as
 * green comes in; and white with blue's return.
 */
const DAWN = ramp([
  [0, 0, 0, 0],
  [0.14, 0, 0, 0.32],
  [0.3, 0, 0, 0.62],
  [0.42, 0.38, 0, 0.72],
  [0.52, 0.72, 0, 0.5],
  [0.62, 0.9, 0.12, 0.16],
  [0.72, 0.95, 0.52, 0.08],
  [0.82, 0.97, 0.8, 0.36],
  [0.92, 0.98, 0.9, 0.78],
  [1, 0.985, 0.91, 0.95],
])

// The dawn, read once into a table, so a place's light is a look-up.
const RAMP_STEPS = 1024
const RAMP_TOP = RAMP_STEPS - 1
const DAWN_TABLE = new Float32Array(RAMP_STEPS * 3)
for (let k = 0; k < RAMP_STEPS; k++) DAWN_TABLE.set(DAWN(k / RAMP_TOP), k * 3)

/**
 * The light a pixel prints as, each of red, green and blue 0–1 as dither.ts reads them, into `out`
 * at `at`, for the picture's tone (toneOf).
 */
export function printLight(r: number, g: number, b: number, tone: Tone, out: Float32Array, at: number) {
  const amount = COVER_PRINT.top * tone.exposure * Math.pow(spread(lumaOf(r, g, b), tone.low, tone.high), tone.bend)
  const k = Math.round(amount * RAMP_TOP) * 3
  out[at] = DAWN_TABLE[k]!
  out[at + 1] = DAWN_TABLE[k + 1]!
  out[at + 2] = DAWN_TABLE[k + 2]!
}

/**
 * The print of a picture: `pixels`, RGBA row by row, `across` × `down`, the picture drawn small to
 * fill the whole plate (one pixel about a cell), printed into a plate `width` × `height` device px
 * in cells `grainPx` device px to a side. RGBA row by row, every pixel opaque. `seed`, a whole
 * number, sets where on the field the plate's cells are read from (the same seed, the same cells).
 */
export function printCover(
  pixels: Uint8ClampedArray,
  across: number,
  down: number,
  width: number,
  height: number,
  grainPx: number,
  seed = 0,
): Uint8ClampedArray<ArrayBuffer> {
  const tone = toneOf(pixels)
  const light = new Float32Array(across * down * 3)
  for (let i = 0, j = 0; i < pixels.length; i += 4, j += 3) printLight(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!, tone, light, j)

  // The window of the lattice the plate lies in: the columns and rows its four corners fall in.
  const lattice = latticeOf(grainPx)
  const corners = [lattice.cellAt(0, 0), lattice.cellAt(width, 0), lattice.cellAt(0, height), lattice.cellAt(width, height)]
  const col0 = Math.min(...corners.map(([col]) => col)) - 1
  const row0 = Math.min(...corners.map(([, row]) => row)) - 1
  const cols = Math.max(...corners.map(([col]) => col)) + 2 - col0
  const rows = Math.max(...corners.map(([, row]) => row)) + 2 - row0

  // Each cell's ink, from the light at its middle, read between the four pixels round it. The
  // cells are read as if moved along the field by a whole number of matrices that `seed` picks, so
  // the matrix's order holds and each cover's few stars and specks of dust fall in places of its own.
  const shiftCol = (seed % 1024) * 8
  const shiftRow = (Math.floor(seed / 1024) % 1024) * 8
  const scaleX = across / width
  const scaleY = down / height
  const inks = new Uint8Array(cols * rows)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const [x, y] = lattice.middle(col0 + col, row0 + row)
      const u = Math.min(across - 1, Math.max(0, x * scaleX - 0.5))
      const v = Math.min(down - 1, Math.max(0, y * scaleY - 0.5))
      const u0 = Math.floor(u)
      const v0 = Math.floor(v)
      const u1 = Math.min(across - 1, u0 + 1)
      const v1 = Math.min(down - 1, v0 + 1)
      const fu = u - u0
      const fv = v - v0
      const wa = (1 - fu) * (1 - fv)
      const wb = fu * (1 - fv)
      const wc = (1 - fu) * fv
      const wd = fu * fv
      const a = (v0 * across + u0) * 3
      const b = (v0 * across + u1) * 3
      const c = (v1 * across + u0) * 3
      const d = (v1 * across + u1) * 3
      const red = light[a]! * wa + light[b]! * wb + light[c]! * wc + light[d]! * wd
      const green = light[a + 1]! * wa + light[b + 1]! * wb + light[c + 1]! * wc + light[d + 1]! * wd
      const blue = light[a + 2]! * wa + light[b + 2]! * wb + light[c + 2]! * wc + light[d + 2]! * wd
      inks[row * cols + col] = cellInk(red, green, blue, 0, col0 + col + shiftCol, row0 + row + shiftRow)
    }
  }

  // Every device px takes its cell's ink.
  const out = new Uint8ClampedArray(width * height * 4)
  const { cos, sin } = lattice
  for (let py = 0; py < height; py++) {
    const y = py + 0.5
    for (let px = 0; px < width; px++) {
      const x = px + 0.5
      const col = Math.floor((x * cos + y * sin) / grainPx) - col0
      const row = Math.floor((-x * sin + y * cos) / grainPx) - row0
      const ink = INKS[inks[row * cols + col]!]!
      const o = (py * width + px) * 4
      out[o] = ink[0]
      out[o + 1] = ink[1]
      out[o + 2] = ink[2]
      out[o + 3] = 255
    }
  }
  return out
}
