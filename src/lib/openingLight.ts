// The opening's light, as the print draws it.
//
// The first screen is the site's field: the night sky over currents of red, white-hot and blue
// light, every mark of it a cell of one turned lattice, toned only by the ordered dither (see
// dither-field/dither.ts). What happens after it is drawn the same way, here. Nothing in this file
// draws: each painter fills a picture of light, three amounts (red, green and blue, as the dither
// reads them) and a cover for each point, and the page's print layer turns it into cells on the
// field's own lattice, so the opening's cells line up with the field's behind them.
//
// The tile is the field gathered in. As the field drains from the screen's far corners, a square
// in the middle condenses out of it, its cells coming in scattered all over it in the print's own
// hash order, the newest of each step hot, on the night that goes from under it first, with the
// same currents in it: red air over white-hot over cyan and royal, the screen's whole band of
// light pressed into a square. Then it flies on an arc into the slot after the tagline and lands
// there as the line's full stop, a flash of white-hot that cools back into its own light. Past the
// landing it rounds off into the globe: its cells give way corners first, and the cells at the
// front of the turn catch the light as they go, the globe's air forming at its edge.
//
// Each letter of the tagline brings a mark beside it, one motif for all of them, of the pins'
// family: a square of whole cells, a ring round a hotter heart, that steps up the warm ramp from
// red to white as its letter lands and goes out a share of its cells at a time.

import { driftPose } from '../dither-field/ambient.ts'
import { DETAIL, detailSwing, detailTile, weathered } from '../dither-field/detail.ts'
import { BLUE_STEPS, blueShare, TILT } from '../dither-field/dither.ts'
import { cool, lit, shapeMap, warm, type Light } from '../dither-field/shapes.ts'
import type { LightImage } from '../dither-field/printLayer.ts'
import { DEFAULT_FIELD_SETTINGS } from '../dither-field/settings.ts'
import { flightBox, type Scene } from './pixelHero.ts'

/**
 * A picture of light for the print layer (dither-field/printLayer.ts): four numbers a point, row by
 * row from the top left, red, green and blue light (0–1, as the dither reads them) and cover (0
 * leaves a cell clear, 1 inks it, a share between inks that share of the cells, each picked by its
 * own hash, so an edge comes and goes a cell at a time). (x, y) is where the first point's square
 * starts on the canvas, in CSS px, and `scale` the CSS px from one point to the next.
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

/**
 * Lays a picture over a w × h rect at (x, y), its points `step` CSS px apart, or wider so they fit
 * in what the picture holds.
 */
export function fitRect(image: LightImage, x: number, y: number, w: number, h: number, step: number) {
  let scale = step
  while (Math.ceil(w / scale) * Math.ceil(h / scale) > capacityOf(image)) scale *= 1.05
  image.x = x
  image.y = y
  image.scale = scale
  image.width = Math.max(1, Math.ceil(w / scale))
  image.height = Math.max(1, Math.ceil(h / scale))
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

// Light, without making anything new: the print's ramps read off once into tables, and its way of
// laying one light over another, on three numbers in place.

const RAMP_STEPS = 64
const rampTable = (ramp: (amount: number) => Light) => {
  const table = new Float32Array((RAMP_STEPS + 1) * 3)
  for (let k = 0; k <= RAMP_STEPS; k++) table.set(ramp(k / RAMP_STEPS), k * 3)
  return table
}
const WARM = rampTable(warm)
const COOL = rampTable(cool)
/** Each ramp's three amounts summed at each step: rising all the way, so it can be read back. */
const sumsOf = (table: Float32Array) => Float32Array.from({ length: RAMP_STEPS + 1 }, (_, k) => table[k * 3]! + table[k * 3 + 1]! + table[k * 3 + 2]!)
const WARM_SUM = sumsOf(WARM)
const COOL_SUM = sumsOf(COOL)

/** How far along a ramp (0–1) its light sums to `sum`. */
function placeOnRamp(sums: Float32Array, sum: number) {
  if (sum <= sums[0]!) return 0
  if (sum >= sums[RAMP_STEPS]!) return 1
  let low = 0
  let high = RAMP_STEPS
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (sums[mid]! <= sum) low = mid
    else high = mid
  }
  return (low + (sum - sums[low]!) / (sums[high]! - sums[low]!)) / RAMP_STEPS
}

/** The light `amount` of the way out of the dark along a ramp, into `out`. */
function rampInto(table: Float32Array, amount: number, out: Float32Array) {
  const x = clamp01(amount) * RAMP_STEPS
  const k = Math.min(RAMP_STEPS - 1, Math.floor(x))
  const t = x - k
  for (let c = 0; c < 3; c++) out[c] = table[k * 3 + c]! + (table[k * 3 + 3 + c]! - table[k * 3 + c]!) * t
}

/** Lay a light over `out` as the print does (shapes.ts lit): the stronger of each, white where red meets blue's last step. */
function litInto(out: Float32Array, red: number, green: number, blue: number) {
  const r = Math.max(out[0]!, red)
  const b = Math.max(out[2]!, blue)
  out[1] = Math.max(out[1]!, green, Math.min(r, blueShare(b, BLUE_STEPS)))
  out[0] = r
  out[2] = b
}

const ramped = new Float32Array(3)

/**
 * Heat a point's light `amount` of the way up its own ramp: warm light to white through yellow,
 * cool light to white through cyan, so a flash cools back through the colours it came from and
 * never turns the blue pink.
 */
function heatInto(out: Float32Array, amount: number) {
  if (amount <= 0) return
  rampInto(out[0]! >= out[2]! ? WARM : COOL, amount, ramped)
  litInto(out, ramped[0]!, ramped[1]!, ramped[2]!)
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

// The tile's picture.

/**
 * How the field's picture is gathered into the square. The square takes the whole width of the
 * landing's picture and the band of it from the red air (`top`) down through the sea (`bottom`),
 * in screen heights. Its light is held up to at least `floor` of the way out of the dark, warm
 * where the picture is warm and cool where it's cool, so the square is printed to its edges and
 * reads as a square, never a patch of sky.
 */
export const GATHER = { size: 128, top: 0.45, bottom: 0.84, floor: [0.4, 0.6] as const } as const

/**
 * The tile's picture: GATHER.size points a side of red, green and blue, row by row; and for each
 * point, which of the print's two ramps its light is nearest (1 cool, 0 warm) and how far along
 * it, so a part of the picture can go out the way the print's light does, back down its ramp.
 */
export type TilePicture = { size: number; light: Float32Array; ramp: Uint8Array; amount: Float32Array }

let gathered: TilePicture | null = null

/**
 * The tile's picture, painted once: the landing's field (dither-field's swell, at rest) gathered
 * into a square. Painting the field costs a few milliseconds the first time; after that it's kept.
 */
export function tilePicture(): TilePicture {
  if (gathered) return gathered
  const map = shapeMap('swell', 0)
  const { size, top, bottom, floor } = GATHER
  const light = new Float32Array(size * size * 3)
  const ramp = new Uint8Array(size * size)
  const amount = new Float32Array(size * size)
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
      // Which ramp it's on, and how far along: each ramp's light only grows along it, so the sum
      // of its three amounts finds the place.
      const onCool = held[0] < held[2]
      ramp[k] = onCool ? 1 : 0
      amount[k] = placeOnRamp(onCool ? COOL_SUM : WARM_SUM, held[0] + held[1] + held[2])
    }
  return (gathered = { size, light, ramp, amount })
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

/** The tile's picture read smoothly at (u, v), each 0–1, into `out` (0–1). */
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

/** How far along its ramp the tile's picture is at (u, v): above 0 warm, below 0 cool. */
function amountAt(picture: TilePicture, u: number, v: number) {
  const { size, ramp, amount } = picture
  const k = Math.round(clamp01(v) * (size - 1)) * size + Math.round(clamp01(u) * (size - 1))
  return ramp[k] ? -amount[k]! : amount[k]!
}

// The tile.

/**
 * The tile's timing in cells. As the field drains, the tile condenses out of it: its cells come in
 * in the print's own hash order, so a cell once in stays in and the square fills as a dissolve,
 * each step's cells scattered all over it. Only `1 - scatter` of a cell's turn is where it stands,
 * the edge a little before the middle, as the field's light reaches it from outside. The night
 * goes from under the square `lead` ahead of the tile's light, so a cell not in yet is the ground,
 * its dust and its stars, never what's left of the field there. Each drain step's newest cells come
 * in `arrive` hot and cool back down their own ramps in `cool` ticks of `tick` ms.
 *
 * Past the landing the tile turns into the globe the other way round: its cells give way by their
 * distance from its middle, the far corners first, `spread` of each one's turn left to its place
 * so the front breaks up, and the cells at the front run hot as they go.
 */
export const TILE = {
  scatter: 0.85,
  lead: 0.3,
  arrive: 0.75,
  cool: 3,
  tick: 70,
  spread: 0.18,
  /** How hot the cells leaving at the front of the turn run. */
  depart: 0.9,
  /**
   * The landing's flash: how hot its last tick still runs. Below about this the tile's own light is
   * as hot already, so its ticks are spread from here to white.
   */
  cooled: 0.45,
  /** How far the weather swings the light, at the tile's full size and at a full stop's. */
  weather: [0.8, 0.45] as const,
  /** The cells a side at which the weather is at its full size's, and at a full stop's. */
  weatherAt: [160, 48] as const,
} as const

/** Everything that says how the tile looks in a frame. */
export type TileState = {
  /** Where it is, on the canvas, in CSS px. */
  box: Square
  /** The drain, 1 (the field whole, the tile hidden) to 0 (the field gone, the tile whole): pixelHero's Pose.at. */
  at: number
  /** How far the page's load has come out from the tile, 0 to 1: Pose.fe. */
  fe: number
  /** How far the tile has turned into the globe, 0 to 1. */
  turn: number
  /** The landing's flash, 1 just landed to 0 settled: Pose.flash. */
  flash: number
  /** Seconds the page has been open, for the weather's drift. */
  seconds: number
  /**
   * The drain's step before this one (Pose.at as it was), and ms since this one came: the cells
   * that came in between are the newest, and run hot for a few ticks. Without them none are.
   */
  was?: number
  since?: number
}

/**
 * How finely the tile is painted: a point a cell, near enough, up to `TILE_MOST` points a side;
 * past that the points spread, a cell and a half apart at its full size, which its light, smooth
 * at that scale, doesn't show: the cells' own grain is the dither's.
 */
export const TILE_STEP = 1.5
export const TILE_MOST = 128

/** How much of the tile has come in, 0 to 1, as the drain (`at`, 1 to 0) and the load (`fe`) go. */
export const tileShare = (at: number, fe: number) => Math.min(clamp01(1 - at), clamp01(fe))

/**
 * The share of cells in at a point `edge` of the way from the tile's middle to its edge (0 to 1,
 * across the square, not round), with `share` of the whole tile in. The print picks which by each
 * cell's own hash, so the cells in at a share are always among those in at a larger one.
 */
export function tileCover(share: number, edge: number) {
  if (share <= 0) return 0
  if (share >= 1) return 1
  return clamp01((share - (1 - TILE.scatter) * (1 - edge)) / TILE.scatter)
}

/** How hot the newest cells still run, `since` ms after they came: in ticks, from TILE.arrive to none. */
export function arrivalHeat(since: number) {
  if (!(since >= 0)) return 0
  const tick = Math.floor(since / TILE.tick)
  return tick >= TILE.cool ? 0 : TILE.arrive * (1 - tick / TILE.cool)
}

/**
 * The tile as three pictures over the same points, printed in this order: the night under it, its
 * newest cells running hot, and the rest of it in its own light. Printed with the same seed, the
 * print's hash nests them, so each cell takes one of the three or none.
 */
export type TileLayers = { ground: LightImage; fresh: LightImage; tile: LightImage }

/** Three empty pictures for paintTileLayers. */
export function tileLayers(): TileLayers {
  return { ground: lightImage(TILE_MOST * TILE_MOST), fresh: lightImage(TILE_MOST * TILE_MOST), tile: lightImage(TILE_MOST * TILE_MOST) }
}

const PAINT_TILE = 0
const PAINT_FRESH = 1
const PAINT_GROUND = 2

/**
 * Paint the tile for a frame into `image`, which it lays over the tile's square: its cells in, in
 * its own light. `grain` is the field's cell in CSS px (grainAt), so the weather keeps its size
 * against the cells.
 */
export function paintTile(image: LightImage, picture: TilePicture, state: TileState, grain: number) {
  paintTilePart(image, picture, state, grain, PAINT_TILE, tileShare(state.at, state.fe))
}

/**
 * Paint the tile for a frame into its three pictures (tileLayers): the night going from under it
 * ahead of it, its newest cells hot, and the rest. Print them in that order onto one canvas.
 */
export function paintTileLayers(layers: TileLayers, picture: TilePicture, state: TileState, grain: number) {
  const share = tileShare(state.at, state.fe)
  // The share in at the step before: the cells between it and this one are the newest. Going back
  // up the drain there are none; they just go.
  const heat = arrivalHeat(state.since ?? -1)
  const before = state.was !== undefined && heat > 0 ? Math.min(share, tileShare(state.was, state.fe)) : share
  paintTilePart(layers.ground, picture, state, grain, PAINT_GROUND, share > 0 && share < 1 ? Math.min(1, share + TILE.lead) : 0)
  paintTilePart(layers.fresh, picture, state, grain, PAINT_FRESH, before < share ? share : 0, heat)
  paintTilePart(layers.tile, picture, state, grain, PAINT_TILE, before)
}

function paintTilePart(image: LightImage, picture: TilePicture, state: TileState, grain: number, part: number, share: number, arriving = 0) {
  const { box, at, fe, turn, flash, seconds } = state
  const across = fitSquare(image, box, Math.max(TILE_STEP, box.size / TILE_MOST))
  const data = image.data
  // Nothing of it shows before the drain begins or after the turn is done.
  if (share <= 0 || at >= 1 || fe <= 0 || turn >= 1 || box.size <= 0) {
    data.fill(0, 0, across * across * 4)
    return
  }
  const { spread } = TILE
  const tile = detailTile()
  const { flow } = driftPose(seconds, DEFAULT_FIELD_SETTINGS.drift)
  const cells = box.size / grain
  const weather = TILE.weather[1] + (TILE.weather[0] - TILE.weather[1]) * smooth(TILE.weatherAt[1], TILE.weatherAt[0], cells)
  const cos = Math.cos(TILT)
  const sin = Math.sin(TILT)
  const per = image.scale / grain
  const landing = flash > 0 ? TILE.cooled + (1 - TILE.cooled) * flash : 0
  for (let j = 0; j < across; j++) {
    const v = (j + 0.5) / across
    const ey = Math.abs(2 * v - 1)
    for (let i = 0; i < across; i++) {
      const u = (i + 0.5) / across
      const o = (j * across + i) * 4
      const far = Math.min(1, Math.hypot(2 * u - 1, 2 * v - 1) / Math.SQRT2)
      // Its cells come in as the field drains, and give way to the globe corners first.
      const kept = clamp01((1 - far - turn * (1 + spread) + spread) / spread)
      const cover = Math.min(tileCover(share, Math.max(Math.abs(2 * u - 1), ey)), kept)
      if (cover <= 0) {
        data[o] = data[o + 1] = data[o + 2] = data[o + 3] = 0
        continue
      }
      if (part === PAINT_GROUND) {
        data[o] = data[o + 1] = data[o + 2] = 0
        data[o + 3] = cover
        continue
      }
      pictureAt(picture, u, v, shade)
      // The weather lies on the lattice and goes with the tile: measured in cells from its corner.
      const dx = (i + 0.5) * per
      const dy = (j + 0.5) * per
      weatherInto(shade, detailSwing(tile, dx * cos + dy * sin, dy * cos - dx * sin, flow), weather)
      // The newest cells run hot, and so do those at the front of the turn: light pouring in, and
      // the globe's air forming at its edge. The landing heats it all.
      heatInto(shade, Math.max(arriving, TILE.depart * (1 - kept), landing))
      data[o] = shade[0]!
      data[o + 1] = shade[1]!
      data[o + 2] = shade[2]!
      data[o + 3] = cover
    }
  }
}

// The wake.

/**
 * The flight's wake. The tile leaves its light behind it as it flies, the way a long exposure
 * does, its red over its white over its blue, going out back down the print's ramps and a cell at
 * a time the further back it is. It reaches back `length` of the flight, evenly in the scroll, so
 * it's longest where the tile is fastest, and at take-off and landing, where the tile hardly
 * moves, it's under the tile. It's painted `step` CSS px a point, `steps` squares along it.
 */
export const WAKE = { length: 0.16, steps: 24, step: 3, fade: [0.3, 1] as const } as const

const wakeBoxes = new Float32Array((WAKE.steps + 1) * 3)
const faded = new Float32Array(3)

/**
 * Paint the wake behind the tile `flight` of the way along (pixelHero's Pose.flight) into
 * `image`, which it lays over the wake. Empty before take-off and after the landing.
 */
export function paintWake(image: LightImage, picture: TilePicture, scene: Scene, flight: number) {
  if (flight <= 0 || flight >= 1) {
    image.width = image.height = 0
    return
  }
  const { steps } = WAKE
  const back = Math.max(0, flight - WAKE.length)
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (let k = 0; k <= steps; k++) {
    const box = flightBox(scene, flight - ((flight - back) * k) / steps)
    wakeBoxes[k * 3] = box.x
    wakeBoxes[k * 3 + 1] = box.y
    wakeBoxes[k * 3 + 2] = box.size
    x0 = Math.min(x0, box.x)
    y0 = Math.min(y0, box.y)
    x1 = Math.max(x1, box.x + box.size)
    y1 = Math.max(y1, box.y + box.size)
  }
  fitRect(image, x0, y0, x1 - x0, y1 - y0, WAKE.step)
  const { width, height, scale, data } = image
  const [nearest, farthest] = WAKE.fade
  for (let j = 0; j < height; j++) {
    const y = image.y + (j + 0.5) * scale
    for (let i = 0; i < width; i++) {
      const x = image.x + (i + 0.5) * scale
      const o = (j * width + i) * 4
      data[o + 3] = 0
      // Every square of the flight the point was in, the newer the more: as a long exposure
      // sums the light that passed. The two ramps are summed apart and the stronger kept, so red
      // and blue never mix into magenta, and the newest says how far it has gone out.
      let newest = -1
      let warmSum = 0
      let warmWeight = 0
      let coolSum = 0
      let coolWeight = 0
      for (let k = 0; k <= steps; k++) {
        const bx = wakeBoxes[k * 3]!
        const by = wakeBoxes[k * 3 + 1]!
        const size = wakeBoxes[k * 3 + 2]!
        if (x < bx || y < by || x >= bx + size || y >= by + size) continue
        // Under the tile itself, nothing.
        if (k === 0) break
        if (newest < 0) newest = k
        const weight = 1 - ((flight - back) * k) / steps / WAKE.length
        const along = amountAt(picture, (x - bx) / size, (y - by) / size)
        if (along < 0) {
          coolSum -= weight * along
          coolWeight += weight
        } else {
          warmSum += weight * along
          warmWeight += weight
        }
      }
      if (newest < 0 || warmWeight + coolWeight <= 0) continue
      const age = ((flight - back) * newest) / steps / WAKE.length
      const cool = coolWeight > warmWeight
      const along = cool ? coolSum / coolWeight : warmSum / warmWeight
      rampInto(cool ? COOL : WARM, along * (1 - (nearest + (farthest - nearest) * age)), faded)
      data[o] = faded[0]!
      data[o + 1] = faded[1]!
      data[o + 2] = faded[2]!
      data[o + 3] = 1 - age
    }
  }
}

// The marks.

/** Where a letter's mark stands at rest, on the canvas, in CSS px, and which way it grows. */
export type MarkPlace = {
  /** The box the stylesheet sets out for the mark (.mark), beside the letter's foot. */
  x: number
  y: number
  size: number
  /** -1 for a mark on a letter's left, 1 on its right. */
  side: -1 | 1
  /** The letter's place along the tagline, 0 to 1 (the stylesheet's --f). */
  f: number
}

/** Where the lattice lies under a canvas: a cell's side, and the canvas's corner on the viewport, all in CSS px. */
export type MarkLattice = { grain: number; originX: number; originY: number }

/**
 * The tagline's timing, in ms, kept in step with the stylesheet (.stage's --word and --span): each
 * letter takes `word`, and they start over `span`, from the moment the tagline is swapped in
 * (`delay` after it), closer together as they go.
 */
export const TYPE = { word: 500, span: 420, delay: 0 } as const

/** When a letter starts, in ms after the tagline begins, for its place along the line. */
export const letterAt = (f: number) => TYPE.delay + TYPE.span * (1 - (1 - f) * (1 - f))

/** When the last mark has gone out, in ms after the tagline begins. */
export const MARKS_MS = letterAt(1) + TYPE.word

/**
 * Each letter's mark, one motif for every letter, of the pins' family (globeLight's): a square of
 * whole cells on the lattice, a ring round a heart a step hotter, in the print's warm light. It
 * comes in small and red as its letter is due, and steps up the warm ramp as the letter lands,
 * the stylesheet's ticks: red, then yellow sparks, then yellow, then white as the letter is
 * whole. Then it goes out a share of its cells at a time, in the print's hash order, the rest a
 * step further down the ramp each tick.
 *
 * `steps` are the ticks in shares of the letter's time, `levels` how far up the warm ramp its ring
 * is at each and `sizes` its side then, in shares of its whole side. Its whole side is `cells` of
 * the letter's mark box in cells, at least `least` and at most `most`. `heart` is how much hotter
 * the heart runs than the ring. Going out, it has `out` ticks over `outSpan` of the letter's time.
 */
export const MARK = {
  steps: [0, 0.15, 0.3, 0.45, 0.55] as const,
  levels: [0.3, 0.5, 0.72, 0.9] as const,
  sizes: [0.5, 0.75, 1, 1] as const,
  heart: 0.2,
  cells: 0.62,
  least: 4,
  most: 8,
  out: 3,
  outSpan: 0.3,
} as const

/** A mark at a moment: its side in cells (0 when not shown), its ring's level up the warm ramp, and the share of its cells inked. */
export type MarkState = { cells: number; level: number; cover: number }

/** A mark's whole side, in cells, for its place and the field's cell (CSS px). */
export function markCells(place: MarkPlace, grain: number) {
  return Math.max(MARK.least, Math.min(MARK.most, Math.round((place.size * MARK.cells) / grain)))
}

/** A mark's state at `ms` after the tagline begins, for its letter at `f` and its whole side `whole` (cells), written into `into`. */
export function markState(f: number, ms: number, whole: number, into: MarkState = { cells: 0, level: 0, cover: 0 }) {
  const p = (ms - letterAt(f)) / TYPE.word
  const { steps, levels, sizes } = MARK
  into.cells = into.level = into.cover = 0
  if (!(p >= steps[0])) return into
  const settled = steps[steps.length - 1]!
  if (p < settled) {
    let k = 0
    while (k < levels.length - 1 && p >= steps[k + 1]!) k++
    into.cells = Math.max(2, Math.round(whole * sizes[k]!))
    into.level = levels[k]!
    into.cover = 1
    return into
  }
  // Going out in ticks: at each a share of its cells gone and the rest a step further down.
  const tick = Math.floor(((p - settled) / MARK.outSpan) * MARK.out)
  if (tick >= MARK.out) return into
  into.cells = whole
  into.level = levels[levels.length - 1]! * (1 - (tick + 1) / (MARK.out + 1))
  into.cover = 1 - (tick + 1) / (MARK.out + 1)
  return into
}

/** The square round a mark at its whole side, on the canvas, in CSS px: the turned square's bounds. */
function markSquare(place: MarkPlace, grain: number): Square {
  const side = markCells(place, grain) * grain * (Math.cos(TILT) + Math.sin(TILT)) + grain * 2
  return { x: place.x + place.size / 2 - side / 2, y: place.y + place.size / 2 - side / 2, size: side }
}

/** The rect round every mark at its whole side: where the marks' picture goes. */
function marksBounds(places: readonly MarkPlace[], grain = TILE_STEP): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const place of places) {
    const big = markSquare(place, grain)
    x0 = Math.min(x0, big.x)
    y0 = Math.min(y0, big.y)
    x1 = Math.max(x1, big.x + big.size)
    y1 = Math.max(y1, big.y + big.size)
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 }
}

/**
 * How many points the marks' picture needs for `places`, at half a cell a point: what lets each
 * mark's edge fall exactly on the lattice's cells (a cell's middle is never more than a third of
 * a cell from its point's).
 */
export function marksRoom(places: readonly MarkPlace[], grain: number) {
  const { w, h } = marksBounds(places, grain)
  return Math.ceil((w * 2) / grain + 1) * Math.ceil((h * 2) / grain + 1)
}

/**
 * Lays the marks' picture over all of them at their whole side, half a cell a point (or wider, if
 * it holds fewer points than marksRoom). Do it once the marks have been measured.
 */
export function fitMarks(image: LightImage, places: readonly MarkPlace[], grain = TILE_STEP) {
  const bounds = marksBounds(places, grain)
  fitRect(image, bounds.x, bounds.y, bounds.w, bounds.h, grain / 2)
  // Laid anew: the next painting clears all of it.
  if (lastMarks === image) lastMarks = null
}

const marking: MarkState = { cells: 0, level: 0, cover: 0 }
const markLight = new Float32Array(3)
/** The marks' last painted points, so the next frame clears only those. */
let lastMarks: LightImage | null = null
const marksDirty = new Int32Array(4)

/**
 * Paint the letters' marks at `ms` after the tagline begins into `image` (laid over them by
 * fitMarks), each a square of whole cells of `lattice`. Returns whether any is showing, so the
 * page knows when to stop drawing them.
 */
export function paintMarks(image: LightImage, places: readonly MarkPlace[], ms: number, lattice: MarkLattice) {
  const { width, height, scale, data } = image
  const { grain, originX, originY } = lattice
  // Clear what was painted last time, or all of it the first time and after a refit.
  if (lastMarks !== image || marksDirty[2]! > width || marksDirty[3]! > height) {
    data.fill(0, 0, width * height * 4)
    lastMarks = image
  } else for (let j = marksDirty[1]!; j < marksDirty[3]!; j++) data.fill(0, (j * width + marksDirty[0]!) * 4, (j * width + marksDirty[2]!) * 4)
  marksDirty.fill(0)
  marksDirty[0] = width
  marksDirty[1] = height
  const cos = Math.cos(TILT)
  const sin = Math.sin(TILT)
  let showing = false
  for (const place of places) {
    const whole = markCells(place, grain)
    const { cells, level, cover } = markState(place.f, ms, whole, marking)
    if (cells <= 0) continue
    showing = true
    // The square's first column and row on the lattice, round the middle of the mark's box.
    const vx = place.x + place.size / 2 + originX
    const vy = place.y + place.size / 2 + originY
    const c0 = Math.round((vx * cos + vy * sin) / grain - cells / 2)
    const r0 = Math.round((vy * cos - vx * sin) / grain - cells / 2)
    const reach = (cells / 2 + 1) * grain * (cos + sin)
    const i0 = Math.max(0, Math.floor((vx - originX - reach - image.x) / scale))
    const i1 = Math.min(width, Math.ceil((vx - originX + reach - image.x) / scale))
    const j0 = Math.max(0, Math.floor((vy - originY - reach - image.y) / scale))
    const j1 = Math.min(height, Math.ceil((vy - originY + reach - image.y) / scale))
    if (i0 < marksDirty[0]!) marksDirty[0] = i0
    if (j0 < marksDirty[1]!) marksDirty[1] = j0
    if (i1 > marksDirty[2]!) marksDirty[2] = i1
    if (j1 > marksDirty[3]!) marksDirty[3] = j1
    for (let j = j0; j < j1; j++) {
      const y = image.y + (j + 0.5) * scale + originY
      for (let i = i0; i < i1; i++) {
        const x = image.x + (i + 0.5) * scale + originX
        // The cell the point is in: a point is never far enough from its cell's middle to be read
        // by another, so the square's edge is the lattice's.
        const col = Math.floor((x * cos + y * sin) / grain) - c0
        const row = Math.floor((y * cos - x * sin) / grain) - r0
        if (col < 0 || row < 0 || col >= cells || row >= cells) continue
        const ring = col === 0 || row === 0 || col === cells - 1 || row === cells - 1
        rampInto(WARM, ring || cells < 4 ? level : Math.min(1, level + MARK.heart), markLight)
        const o = (j * width + i) * 4
        data[o] = markLight[0]!
        data[o + 1] = markLight[1]!
        data[o + 2] = markLight[2]!
        data[o + 3] = cover
      }
    }
  }
  return showing
}
