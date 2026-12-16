// The traveller's light, as the print draws it: the first screen's swell gathered into a square
// that flies the route over the globe (lib/globeLight's paintMarks draws its ring of the ground).
//
// Nothing in this file draws. The painter fills a picture of light, three amounts (red, green and
// blue, as the dither reads them) and a cover for each point, and the page's print layer turns it
// into cells on the field's own lattice. The square is the landing's field at rest (dither-field's
// swell) pressed into it: red air over white-hot over cyan and royal, the screen's whole band of
// light, held up off the dark so it prints to its edges and reads as a square, never a patch of
// sky, with the field's fine weather drifting through it.

import { driftPose } from '../dither-field/ambient.ts'
import { DETAIL, detailSwing, detailTile, weathered } from '../dither-field/detail.ts'
import { BLUE_STEPS, blueShare, TILT } from '../dither-field/dither.ts'
import { cool, lit, shapeMap, warm, type Light } from '../dither-field/shapes.ts'
import type { LightImage } from '../dither-field/printLayer.ts'
import { DEFAULT_FIELD_SETTINGS } from '../dither-field/settings.ts'

/**
 * A picture of light for the print layer (dither-field/printLayer.ts): four numbers a point, row by
 * row from the top left, red, green and blue light (0–1, as the dither reads them) and cover (0
 * leaves a cell clear, 1 inks it). (x, y) is where the first point's square starts on the canvas,
 * in CSS px, and `scale` the CSS px from one point to the next.
 */
export type { LightImage }

/** A square on the canvas, in CSS px. */
export type Square = { x: number; y: number; size: number }

/** An empty picture that can hold up to `capacity` points, for painting into frame after frame. */
export function lightImage(capacity: number): LightImage {
  return { width: 0, height: 0, data: new Float32Array(Math.max(1, capacity) * 4), x: 0, y: 0, scale: 1 }
}

/** The most points a picture holds. */
const capacityOf = (image: LightImage) => Math.floor(image.data.length / 4)

/**
 * Lays a picture over a square, its points tiling it exactly: as near `step` CSS px apart as fits
 * in what the picture holds, never closer. Returns the points a side.
 */
export function fitSquare(image: LightImage, square: Square, step: number) {
  const most = Math.floor(Math.sqrt(capacityOf(image)))
  const across = Math.max(1, Math.min(most, Math.ceil(square.size / step - 1e-6)))
  image.width = image.height = across
  image.x = square.x
  image.y = square.y
  image.scale = square.size / across
  return across
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/**
 * The field's cell, in CSS px, on a screen of density `dpr`: a whole number of the field's device
 * px, two at least, where the field draws at the screen's density up to 2 (engine.ts).
 */
export function grainAt(dpr: number) {
  const field = Math.min(2, dpr)
  return Math.max(2, Math.round(DEFAULT_FIELD_SETTINGS.grain * field)) / field
}

/**
 * The fine weather through a point's light (detail.ts), each of red, green and blue by its own
 * gain. It swings green further than blue, so where red meets blue's last step green is held up
 * again after it, as lit() holds it: red and blue meet in white, never in magenta.
 */
function weatherInto(out: Float32Array, swing: number, amount: number) {
  for (let c = 0; c < 3; c++) out[c] = weathered(out[c]!, swing, amount * DETAIL.gain[c]!)
  out[1] = Math.max(out[1]!, Math.min(out[0]!, blueShare(out[2]!, BLUE_STEPS)))
}

const shade = new Float32Array(3)

// The square's picture.

/**
 * How the field's picture is gathered into the square. The square takes the whole width of the
 * landing's picture and the band of it from the red air (`top`) down through the sea (`bottom`),
 * in screen heights. Its light is held up to at least `floor` of the way out of the dark, warm
 * where the picture is warm and cool where it's cool, so the square is printed to its edges and
 * reads as a square, never a patch of sky.
 */
export const GATHER = { size: 128, top: 0.45, bottom: 0.84, floor: [0.4, 0.6] as const } as const

/** The square's picture: GATHER.size points a side of red, green and blue, row by row. */
export type TilePicture = { size: number; light: Float32Array }

let gathered: TilePicture | null = null

/**
 * The square's picture, painted once: the landing's field (dither-field's swell, at rest) gathered
 * into a square. Painting the field costs a few milliseconds the first time; after that it's kept.
 */
export function tilePicture(): TilePicture {
  if (gathered) return gathered
  const map = shapeMap('swell', 0)
  const { size, top, bottom, floor } = GATHER
  const light = new Float32Array(size * size * 3)
  const at = new Float32Array(3)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      sampleMap(map.data, map.width, map.height, i / (size - 1), top + ((bottom - top) * j) / (size - 1), at)
      const own: Light = [at[0]! / 255, at[1]! / 255, at[2]! / 255]
      const held = lit(own, own[0] >= own[2] ? warm(floor[0]) : cool(floor[1]))
      const k = j * size + i
      light[k * 3] = held[0]
      light[k * 3 + 1] = held[1]
      light[k * 3 + 2] = held[2]
    }
  return (gathered = { size, light })
}

/** A map of light (0–255, three a point) read smoothly at (u, v), each 0–1, into `out`. */
function sampleMap(data: ArrayLike<number>, width: number, height: number, u: number, v: number, out: Float32Array) {
  const x = clamp01(u) * (width - 1)
  const y = clamp01(v) * (height - 1)
  const i = Math.min(width - 2, Math.floor(x))
  const j = Math.min(height - 2, Math.floor(y))
  const fx = x - i
  const fy = y - j
  for (let c = 0; c < 3; c++) {
    const a = data[(j * width + i) * 3 + c]!
    const b = data[(j * width + i + 1) * 3 + c]!
    const d = data[((j + 1) * width + i) * 3 + c]!
    const e = data[((j + 1) * width + i + 1) * 3 + c]!
    out[c] = (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy
  }
}

/** The square's picture read smoothly at (u, v), each 0–1, into `out` (0–1). */
function pictureAt(picture: TilePicture, u: number, v: number, out: Float32Array) {
  const { size, light } = picture
  const x = clamp01(u) * (size - 1)
  const y = clamp01(v) * (size - 1)
  const i = Math.min(size - 2, Math.floor(x))
  const j = Math.min(size - 2, Math.floor(y))
  const fx = x - i
  const fy = y - j
  const a = (j * size + i) * 3
  const b = a + 3
  const d = a + size * 3
  const e = d + 3
  for (let c = 0; c < 3; c++) {
    const top = light[a + c]! + (light[b + c]! - light[a + c]!) * fx
    out[c] = top + (light[d + c]! + (light[e + c]! - light[d + c]!) * fx - top) * fy
  }
}

// The square.

/**
 * How the square is painted: a point a cell, near enough, up to `most` points a side; and how far
 * the weather swings its light, at a full screen's band of it and at a few pins' size, by its size
 * in cells (`at`).
 */
export const TILE = {
  step: 1.5,
  most: 128,
  weather: [0.8, 0.45] as const,
  weatherAt: [160, 48] as const,
} as const

/** Where the square is and the time, for its weather's drift. */
export type TileState = {
  /** Where it is, on the canvas, in CSS px. */
  box: Square
  /** Seconds the page has been open. */
  seconds: number
}

/**
 * Paint the square for a frame into `image`, which it lays over the square. `grain` is the field's
 * cell in CSS px (grainAt), so the weather keeps its size against the cells, and lies on the
 * lattice and goes with the square: it is measured in cells from its corner.
 */
export function paintTile(image: LightImage, picture: TilePicture, state: TileState, grain: number) {
  const { box, seconds } = state
  const across = fitSquare(image, box, Math.max(TILE.step, box.size / TILE.most))
  const data = image.data
  if (!(box.size > 0)) {
    data.fill(0, 0, across * across * 4)
    return
  }
  const tile = detailTile()
  const { flow } = driftPose(seconds, DEFAULT_FIELD_SETTINGS.drift)
  const cells = box.size / grain
  const weather = TILE.weather[1] + (TILE.weather[0] - TILE.weather[1]) * smooth(TILE.weatherAt[1], TILE.weatherAt[0], cells)
  const cos = Math.cos(TILT)
  const sin = Math.sin(TILT)
  const per = image.scale / grain
  for (let j = 0; j < across; j++) {
    const v = (j + 0.5) / across
    for (let i = 0; i < across; i++) {
      const u = (i + 0.5) / across
      const o = (j * across + i) * 4
      pictureAt(picture, u, v, shade)
      const dx = (i + 0.5) * per
      const dy = (j + 0.5) * per
      weatherInto(shade, detailSwing(tile, dx * cos + dy * sin, dy * cos - dx * sin, flow), weather)
      data[o] = shade[0]!
      data[o + 1] = shade[1]!
      data[o + 2] = shade[2]!
      data[o + 3] = 1
    }
  }
}
