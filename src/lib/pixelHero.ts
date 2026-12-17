// The landing's first screen, as data. The site's dithered field fills it (dither-field's swell): a
// night sky over currents of light rolling across its lower half, red and white-hot over blue, the
// poster's planet seen edge on. On load the field comes up out from the middle of the screen in hard
// steps, and the tagline along its foot types in with it a letter at a time. Scrolling takes the
// tagline away a letter at a time from its first, as the swell starts to turn into the planet
// (lib/pixelGlobe's morph). No DOM here: PixelHero measures, scrolls and prints, and tells the field
// how much of itself to draw.
//
// The timing follows andreas.vision's opening, used with its author's permission. Proto's part is
// the colour and the ground: the print's inks on its night sky.

/** The seam's cloud drifts one screen width in this many seconds. */
export const WIND = 40
/** The field comes up on load over this long, in this many steps, out from the middle. */
export const SPREAD_MS = 900
export const STEPS = 12
/** When the first screen has finished coming up. */
export const ARRIVED_MS = SPREAD_MS + 300
/** The drift redraws at most this many times a second. */
export const DRIFT_FPS = 24
export type Rect = { x: number; y: number; w: number; h: number }
export type Box = { x: number; y: number; size: number }

/** The first screen at a moment: how far it has come up on load, and how far its tagline has gone. */
export type Opening = {
  /** How much of the field is drawn, out from the middle of the screen: 1 all of it (dither-field's reveal). */
  field: number
  /** The share of the tagline's letters typed in, coming up with the field, and the share gone. */
  typed: number
  untyped: number
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** v in [0, 1] rounded up to the next of `steps` steps, so it moves in ticks. */
export const stepped = (v: number, steps: number) => (v <= 0 ? 0 : v >= 1 ? 1 : Math.ceil(v * steps) / steps)

/** Where the drift has the seam's cloud after `ms` on screen. */
export const driftAt = (width: number, ms: number) => (ms / 1000) * (width / WIND)

/** An empty opening, for opening() to write into frame after frame. */
export const emptyOpening = (): Opening => ({ field: 0, typed: 0, untyped: 0 })

/**
 * The first screen `ms` after it mounted (Infinity under reduced motion, where it is whole at once)
 * with `gone` of its tagline taken away by the scroll (0 to 1, the morph's caption beat). Written
 * into `into` if given, so a page's loop makes nothing new.
 */
export function opening(ms: number, gone: number, into: Opening = emptyOpening()): Opening {
  const up = stepped(clamp01(ms / SPREAD_MS), STEPS)
  into.field = up
  into.typed = up
  into.untyped = clamp01(gone)
  return into
}
