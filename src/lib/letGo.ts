// The page letting go of the city at the landing's end, as data. Once the city has settled the
// held screen scrolls away up the page, and as it goes the city goes back into the night it came
// out of: first the campuses' names, whole, and their pins, a cell at a time, the way they came in
// but backwards, Harvard first and Northeastern last; then the night climbs the city from its foot,
// cell by cell in the print's own matrix, until it is past the city's top. Under the held screen
// the seam (globeLight's paintSeam) thins that night out into the page's own ground, so the city,
// the night and the ground the next section stands on are one gradient riding up the screen.
//
// The night is printed over the city as light 0 with a cover, picked by the matrix (printLayer's
// ORDERED_CLEAR): a cover of c inks the night on every cell whose rank in the matrix is under c, and
// those are the cells the print lights first. So the city's dimmest light goes first, its streets
// and its haze, and its brightest last, the campuses' roofs and the towers' lights: the city dims
// as the print dims anything, and is never cut by a line or faded as a picture.
//
// The night is held to the city, from its foot up: the foot, which the page lifts into sight as it
// lets go, is the night's from the first px of the move, and the band the city thins out across
// deepens from there to its whole depth before it climbs. So no edge of the held screen is ever
// seen as one.
//
// Nothing here is drawn: this keeps how far the page has let go, when each place goes, how far the
// night has climbed, and the picture of the night to print. PixelHero measures, scrolls and prints.

import type { LightImage } from '../dither-field/printLayer.ts'
import { clamp01 } from './pixelHero.ts'

/**
 * The let-go's beats, as shares of it: 0 as the held screen starts to move, 1 as its foot leaves
 * the top of the screen. Lengths are shares of the screen's height.
 */
export const LET_GO = {
  /** The campuses go, one after another, the last in first, over this share. */
  places: [0, 0.14],
  /** Each place takes this share to go, its pin a cell at a time; its name goes whole halfway. */
  place: 0.05,
  /** The night climbs the city from its foot until all of it is the night's, over this share. */
  night: [0, 1],
  /** The band the city thins out across, at its deepest. */
  band: 0.55,
  /** How far the band's edge wanders up and down across the screen, as a share of the band. */
  ragged: 0.22,
  /** The night's picture, in cells a sample: coarse enough to be cheap, fine enough that its edge reads as cells. */
  cells: 2,
} as const

/** How far the page has let go of the held screen whose top is `top` CSS px down the viewport (above it, less than 0), 0 to 1. */
export const letGoOf = (top: number, height: number) => (height > 0 ? clamp01(-top / height) : 0)

/**
 * How much of place `index`'s pin is left at let-go `k`, 0 to 1, of `count` places in the order
 * they came in: the last in goes first. Its name is shown while at least half its pin is.
 */
export function placeLeft(k: number, index: number, count: number) {
  const [from, to] = LET_GO.places
  const turn = count > 1 ? (count - 1 - index) / (count - 1) : 0
  const start = from + turn * (to - from - LET_GO.place)
  return 1 - clamp01((k - start) / LET_GO.place)
}

/**
 * How far up the city the night's band reaches at let-go `k`, from its foot, as a share of its
 * height: 0 before it starts, and by its end far enough that the band, wandering, is over the top.
 * It climbs evenly with the scroll, so it reads as held by it.
 */
export function nightDepth(k: number) {
  const [from, to] = LET_GO.night
  return clamp01((k - from) / (to - from)) * (1 + LET_GO.band * (1 + LET_GO.ragged))
}

/** How far the band's edge is moved at `x` CSS px across, -1 to 1: a few slow waves, so it never reads as a ruled line. */
export const wander = (x: number) => 0.55 * Math.sin(x * 0.0107 + 1.3) + 0.3 * Math.sin(x * 0.0263 + 4.1) + 0.15 * Math.sin(x * 0.0611 + 2.2)

/** A picture with room for the night over a canvas `width` × `height` CSS px with cells `grain` px a side. */
export function nightImage(width: number, height: number, grain: number): LightImage {
  const scale = grain * LET_GO.cells
  const across = Math.ceil(width / scale) + 2
  const down = Math.ceil(height / scale) + 2
  return { width: 0, height: 0, data: new Float32Array(across * down * 4), x: 0, y: 0, scale }
}

/** Scratch for paintNight: where the band's edge is at each column, made again only when a wider canvas needs more. */
let edge = new Float64Array(0)

/** What paintNight found: none of the canvas under the night, part of it, or all of it. */
export type NightShown = 'none' | 'part' | 'all'

/**
 * The night over the city's canvas, `width` × `height` CSS px with cells `grain` px a side, at
 * let-go `k`: light 0 everywhere, laid in `image` (nightImage's, for this canvas and grain) from
 * the band's top down to the canvas's foot. Its cover is all of it under the band and none over
 * it, eased across it. Until the band is its whole depth it runs from the foot to where the night
 * has reached (nightDepth), and wanders only as much as it is deep, so it comes up out of the foot
 * from nothing. Under the band every sample is whole, with nothing worked out.
 */
export function paintNight(image: LightImage, k: number, canvas: { width: number; height: number; grain: number }): NightShown {
  const { width, height } = canvas
  const scale = canvas.grain * LET_GO.cells
  const depth = nightDepth(k)
  const band = Math.min(depth, LET_GO.band)
  const wobble = LET_GO.ragged * band
  // The band on the canvas, in rows: over the first nothing is covered, from the last on everything is.
  const first = Math.floor((height * (1 - depth - wobble)) / scale)
  // (A whisker off, so a band just over the top by its sums leaves the whole canvas the night's.)
  const last = Math.ceil((height * (1 - depth + band + wobble)) / scale - 1e-9)
  const across = Math.ceil(width / scale) + 1
  const down = Math.ceil(height / scale) + 1
  image.scale = scale
  image.x = 0
  const from = Math.max(0, first)
  const rows = down - from
  if (!(depth > 0) || rows <= 0 || across * rows * 4 > image.data.length) {
    image.width = image.height = 0
    return 'none'
  }
  image.y = from * scale
  image.width = across
  image.height = rows
  const { data } = image
  // Where the band's edge is in each column, up from the foot, worked out once a column.
  if (edge.length < across) edge = new Float64Array(across)
  for (let i = 0; i < across; i++) edge[i] = depth - wander((i + 0.5) * scale) * wobble
  for (let j = 0; j < rows; j++) {
    const row = from + j
    const up = 1 - ((row + 0.5) * scale) / height
    const whole = row >= last
    for (let i = 0, o = j * across * 4; i < across; i++, o += 4) {
      data[o] = data[o + 1] = data[o + 2] = 0
      if (whole) data[o + 3] = 1
      else {
        const t = clamp01((edge[i]! - up) / band)
        data[o + 3] = t * t * (3 - 2 * t)
      }
    }
  }
  return last <= 0 ? 'all' : 'part'
}
