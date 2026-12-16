// The landing's opening, as data. The site's dithered field fills the first screen (dither-field's
// swell), its caption along the foot. Scrolling takes the caption away a letter at a time and
// drains the field from its far corners in hard steps while a tile in the middle condenses out of
// it with the field's own light gathered into it; then the tagline types in and the tile flies on
// an arc into the square slot after it, lands as its full stop with a flash of white-hot, and
// cools. No DOM here: PixelHero measures, scrolls and paints, and tells the field how much of
// itself to draw. What the tile, the marks and the landing look like, cell by cell, is in
// lib/openingLight, drawn as the field is drawn: the print.
//
// The sequence and its timing follow andreas.vision's opening, used with its author's permission.
// Proto's part is the colour and the ground: the print's inks on its night sky, so the drained
// screen is harbor rather than paper white.

/**
 * CSS px per layout cell: the measure the seal's box and the tile are set out in. The stylesheet
 * sets it (see .stage's --cell), smaller on a phone.
 */
export const CELL = 22
/** The tile's side at home, in layout cells: the seal's box's width. */
export const TILE_CELLS = 14
/** The seam's cloud drifts one screen width in this many seconds. */
export const WIND = 40
/** The field comes up on load over this long, in this many steps, out from the tile. */
export const SPREAD_MS = 900
export const STEPS = 12
/** The drain's steps: a tick, not a fade. */
export const DRAIN_STEPS = Math.max(2, Math.round(STEPS * 0.6))
/** Where in the hold the second line comes in. */
export const SWAP = 0.62
/** Where in the hold the caption at the foot has gone, a letter at a time from its first. */
export const CAPTION = 0.15
/** Where in the hold the tile takes off for the slot, and where it lands. */
export const FLIGHT = [0.6, 0.85] as const
/** The landing's flash: how much of the hold it takes to cool after the landing, in how many ticks. */
export const FLASH = { span: 0.05, steps: 4 } as const
/** When the opening has finished coming up. */
export const ARRIVED_MS = SPREAD_MS + 300
/** The drift redraws at most this many times a second. */
export const DRIFT_FPS = 24
export type Rect = { x: number; y: number; w: number; h: number }
export type Box = { x: number; y: number; size: number }

/** The screen and where its copy sits, in CSS px from the top left of the held screen. */
export type Layout = {
  width: number
  height: number
  /** CSS px per cell. */
  cell: number
  /** The seal's box, where the name stood: the tile sits behind it. */
  title: Rect
  /** The square after the tagline the tile lands in. */
  slot: Box
}

export type Scene = {
  layout: Layout
  /** The tile's square at rest: TILE_CELLS layout cells a side, centred on the seal's box. */
  home: Box
}

export type Pose = {
  /** How far the field has come up on load, and the tile with it. */
  ge: number
  fe: number
  /** The drain, 1 to 0 in DRAIN_STEPS steps. */
  at: number
  /** The flight, evenly with the scroll, 0 at home to 1 in the slot. */
  flight: number
  /** The flight, eased, 0 at home to 1 in the slot. */
  et: number
  /** How much of the field is drawn, out from the tile: 1 all of it, 0 none (dither-field's reveal). */
  threshold: number
  box: Box
  landed: boolean
  swapped: boolean
  /** How much of the caption has typed in on load (the share of its letters, coming up with the field), and how much has gone. */
  typed: number
  untyped: number
  /** The landing's flash: 1 as the tile lands, cooling to 0 in FLASH.steps ticks as the hold goes on. */
  flash: number
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** v in [0, 1] rounded up to the next of `steps` steps, so it moves in ticks. */
export const stepped = (v: number, steps: number) => (v <= 0 ? 0 : v >= 1 ? 1 : Math.ceil(v * steps) / steps)
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export function buildScene(layout: Layout): Scene {
  const { title, cell } = layout
  const size = TILE_CELLS * cell
  return { layout, home: { x: title.x + title.w / 2 - size / 2, y: title.y + title.h / 2 - size / 2, size } }
}

/** Where the drift has the seam's cloud after `ms` on screen. */
export const driftAt = (width: number, ms: number) => (ms / 1000) * (width / WIND)

/**
 * The tile's square `flight` of the way along its flight (0 at home, 1 in the slot, evenly in the
 * scroll): eased out of home and into the slot, and lifted on an arc between. Written into `into`
 * if given.
 */
export function flightBox(scene: Scene, flight: number, into: Box = { x: 0, y: 0, size: 0 }): Box {
  const { home, layout } = scene
  const { slot, height } = layout
  const et = easeInOutCubic(clamp01(flight))
  const arc = Math.sin(Math.PI * et) * height * 0.08
  into.x = home.x + (slot.x - home.x) * et
  into.y = home.y + (slot.y - home.y) * et - arc
  into.size = home.size + (slot.size - home.size) * et
  return into
}

/** An empty pose, for pose() to write into frame after frame. */
export const emptyPose = (): Pose => ({
  ge: 0,
  fe: 0,
  at: 1,
  flight: 0,
  et: 0,
  threshold: 1,
  box: { x: 0, y: 0, size: 0 },
  landed: false,
  swapped: false,
  typed: 0,
  untyped: 0,
  flash: 0,
})

/**
 * Everything about the opening at a point in the hold (`progress`, 0 to 1) and a time since it
 * mounted (`ms`; Infinity under reduced motion, which also holds progress at 1). Written into
 * `into` if given, so a page's loop makes nothing new.
 */
export function pose(scene: Scene, progress: number, ms: number, into: Pose = emptyPose()): Pose {
  const ge = stepped(clamp01(ms / SPREAD_MS), STEPS)
  const fe = clamp01(ge / 0.3)
  const at = stepped(1 - clamp01((progress - 0.05) / 0.5), DRAIN_STEPS)
  const flight = clamp01((progress - FLIGHT[0]) / (FLIGHT[1] - FLIGHT[0]))
  const et = easeInOutCubic(flight)
  into.ge = ge
  into.fe = fe
  into.at = at
  into.flight = flight
  into.et = et
  into.threshold = Math.min(ge, at)
  flightBox(scene, flight, into.box)
  into.landed = et >= 1
  into.swapped = progress >= SWAP
  into.typed = ge
  into.untyped = clamp01(progress / CAPTION)
  into.flash = et >= 1 ? stepped(1 - clamp01((progress - FLIGHT[1]) / FLASH.span), FLASH.steps) : 0
  return into
}
