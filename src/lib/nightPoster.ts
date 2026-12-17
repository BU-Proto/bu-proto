// The print over the photographs on the landing's posters (components/NightPosters). A folded poster's
// photograph is printed in one of the site's inks, cell by cell (dither-field/printLayer); as the
// poster opens its cells come away until the photograph itself is there, whole. Where there is no
// photograph the poster has a quiet bank of the ink instead.
//
// Everything here is plain numbers with no DOM: nightPosterWall.ts runs it.

import type { LightImage } from '../dither-field/printLayer.ts'

export type PosterHue = 'sky' | 'iris' | 'rose'

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
const smooth = (from: number, to: number, t: number) => {
  const k = clamp01((t - from) / (to - from))
  return k * k * (3 - 2 * k)
}

/**
 * Each hue's one ink at its most, as the print's red, green and blue. One and no more: a second
 * colour over it would come in as lone bright cells, which read as specks. Build nights and the
 * one-offs share the print's royal, which stays back beside the open photograph; demo night's red
 * is held down to sit with it.
 */
const INK: Record<PosterHue, readonly [red: number, green: number, blue: number]> = {
  sky: [0, 0, 1],
  iris: [0, 0, 1],
  rose: [0.6, 0, 0],
}

// ---- A poster ----------------------------------------------------------------------------------

/** One poster on the wall: its box on the canvas in CSS px, and how it is printed. */
export interface Poster {
  x: number
  y: number
  width: number
  height: number
  hue: PosterHue
  /** How far the print has come away from the photograph, 0–1: see clearing. */
  clear: number
  /** The photograph behind it, once it has loaded; without one the poster is a bank of its ink. */
  photo: PosterPhoto | null
}

/** A poster's photograph, as the print over it reads it. */
export interface PosterPhoto {
  /** Where the whole picture lies, from the poster's top-left corner: it runs past the poster where it is cropped. */
  left: number
  top: number
  width: number
  height: number
  /** How bright it is, or null when its pixels can't be read: its ink is then the bank's. */
  plate: Plate | null
  /** How far it has come in since it loaded, 0–1. */
  shown: number
}

/** A picture's brightness, small: `light` is 0–1 row by row, spread from its darkest to its brightest. */
export interface Plate {
  across: number
  down: number
  light: Float32Array
}

/** How far the print has come away from a poster this far open, 0–1: it starts once the poster has, and is done just before. */
export const clearing = (open: number) => smooth(0.06, 0.96, open)

/** How much ink a picture's darkest and brightest places are printed. */
const PRINTED = { low: 0.04, high: 0.94 } as const

/** The bank of ink on a poster with no photograph, at (u, v), shares of its width and height: light from the upper right, gone by the foot. */
export const bankAt = (u: number, v: number) => 0.8 * smooth(1.05, 0.1, Math.hypot((u - 1) * 0.8, v + 0.05))

/** A picture's brightness at (x, y) on the poster, read between the four samples round it. */
function lightOf({ left, top, width, height }: PosterPhoto, { across, down, light }: Plate, x: number, y: number) {
  const u = Math.min(across - 1.001, Math.max(0, ((x - left) / width) * across - 0.5))
  const v = Math.min(down - 1.001, Math.max(0, ((y - top) / height) * down - 0.5))
  const i = u | 0
  const j = v | 0
  const o = j * across + i
  const high = light[o]! + (light[o + 1]! - light[o]!) * (u - i)
  const low = light[o + across]! + (light[o + across + 1]! - light[o + across]!) * (u - i)
  return high + (low - high) * (v - j)
}

/**
 * Paints a poster's light into its part of `image`, which covers the wall: the light in red, green
 * and blue, and how much of the print is there in the fourth (see printLayer's ORDERED_CLEAR).
 */
export function paintPoster(image: LightImage, { x, y, width, height, hue, clear, photo }: Poster) {
  const { data, scale } = image
  const [red, green, blue] = INK[hue]
  const plate = photo?.plate ?? null
  const cover = photo ? 1 - clear : 1
  // Out to the one sample past each edge the print reads between, and no further, or it would reach the next poster's.
  const i0 = Math.max(0, Math.floor((x - image.x) / scale - 0.5))
  const i1 = Math.min(image.width, Math.ceil((x + width - image.x) / scale + 0.5))
  const j0 = Math.max(0, Math.floor((y - image.y) / scale - 0.5))
  const j1 = Math.min(image.height, Math.ceil((y + height - image.y) / scale + 0.5))
  for (let j = j0; j < j1; j++) {
    const py = image.y + (j + 0.5) * scale - y
    for (let i = i0; i < i1; i++) {
      const px = image.x + (i + 0.5) * scale - x
      let tone = bankAt(px / width, py / height)
      if (photo && plate) tone += (PRINTED.low + (PRINTED.high - PRINTED.low) * lightOf(photo, plate, px, py) - tone) * photo.shown
      const o = (j * image.width + i) * 4
      data[o] = red * tone
      data[o + 1] = green * tone
      data[o + 2] = blue * tone
      data[o + 3] = cover
    }
  }
}
