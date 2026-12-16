// npm test: the hand drawn in the print's light, from the dark it rises out of to the embers
// leaving the globe in its palm.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BLUE_STEPS, blueShare, inkIndex } from '../dither-field/dither.ts'
import { printCellUnder, printGeometry } from '../dither-field/printLayer.ts'
import { cool, warm } from '../dither-field/shapes.ts'
import { handCellsOn, handLightLayers, type LightImage, litRows, paintHandLight, prepareHandLight } from './handLight.ts'
import { type Art, type Disc, HAND_ART, handLayout, handPose, type HandPose, hash3 } from './pixelHand.ts'

const W = 1440
const H = 900
const TOP = 108
const DPR = 2
const GRAIN = Math.max(2, Math.round(1.5 * DPR)) / DPR
const layout = handLayout(W, H, TOP, DPR)
const scene = { layout, grain: GRAIN }

/** Where the globe rests over the copy, as PixelHero measures it. */
function restOf(width: number, height: number, top: number): Disc {
  const room = height - top - 220
  const r = Math.max(48, Math.min(height * 0.27, width * 0.34, room / 2))
  return { cx: width / 2, cy: top + Math.max(room, r * 2) / 2, r }
}
const rest = restOf(W, H, TOP)
const poseAt = (progress: number, change: Partial<HandPose> = {}): HandPose => ({ ...handPose(H, rest, layout.palm, progress), ...change })

/** A picture with the hand's tone, the air's, and where the hand is, given pixel by pixel in the picture's own pixels. */
function artOf(at: (x: number, y: number) => { hand?: number; air?: number; isHand?: boolean }): Art {
  const { width, height } = HAND_ART
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = at(x, y)
      const i = (y * width + x) * 4
      data[i] = Math.round((v.hand ?? 0) * 255)
      data[i + 1] = Math.round((v.air ?? 0) * 255)
      data[i + 2] = v.isHand ? 255 : 0
      data[i + 3] = 255
    }
  return { width, height, data }
}

const { pad, hand: box } = HAND_ART
/** The hand's skin all one tone in the reference's box round it, and the air lit in a sparse spray. */
const inBox = (x: number, y: number) => x >= box.left && x < box.right && y >= pad + box.top && y < pad + box.bottom
const art = artOf((x, y) => ({ isHand: inBox(x, y), hand: inBox(x, y) ? 0.7 : 0, air: !inBox(x, y) && hash3(x, y, 5) < 0.08 ? 1 : 0 }))
/** Moving: the parts move as their outlines have them. */
const light = prepareHandLight(art, true)

/** A picture of light's samples, each with its place on the screen (CSS px), light and cover. */
function* samplesOf(image: LightImage) {
  const { width, height, data, scale } = image
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const o = (j * width + i) * 4
      yield { i, j, x: image.x + (i + 0.5) * scale, y: image.y + (j + 0.5) * scale, r: data[o]!, g: data[o + 1]!, b: data[o + 2]!, cover: data[o + 3]! }
    }
}
const coverAt = (image: LightImage, x: number, y: number) => {
  const i = Math.floor((x - image.x) / image.scale)
  const j = Math.floor((y - image.y) / image.scale)
  return i < 0 || j < 0 || i >= image.width || j >= image.height ? 0 : image.data[(j * image.width + i) * 4 + 3]!
}

/** Each light a ramp gives, to a hundredth. */
const keysOf = (ramp: (t: number) => readonly [number, number, number]) => {
  const keys = new Set<number>()
  for (let k = 0; k <= 8192; k++) {
    const [r, g, b] = ramp(k / 8192)
    keys.add(Math.round(r * 100) * 10201 + Math.round(g * 100) * 101 + Math.round(b * 100))
  }
  return keys
}
const RAMPS = new Map([
  [cool, keysOf(cool)],
  [warm, keysOf(warm)],
])
/** Whether a light lies on a ramp, to within the ramp's own steps. */
function onRamp(ramp: typeof cool, r: number, g: number, b: number) {
  const keys = RAMPS.get(ramp)!
  const [x, y, z] = [r, g, b].map((v) => Math.round(v * 100)) as [number, number, number]
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (keys.has((x + i) * 10201 + (y + j) * 101 + (z + k))) return true
  return false
}
const inDisc = (x: number, y: number, disc: Disc, by = 0) => (x - disc.cx) ** 2 + (y - disc.cy) ** 2 < (disc.r - by) ** 2
const EMBER = new Set((['yellow', 'gold', 'red'] as const).map(inkIndex))
const EXACT_INKS = new Set((['white', 'yellow', 'gold', 'red', 'cyan', 'royal'] as const).map(inkIndex))

test('before the hand comes up or the light, nothing; and nothing left of a frame before', () => {
  const layers = handLightLayers(W, H, GRAIN)
  paintHandLight(layers, light, scene, poseAt(1), 7)
  for (const layer of [layers.air, layers.hand]) assert.ok(layer.data.some((v) => v > 0))
  assert.ok(layers.cells.count > 0)
  paintHandLight(layers, light, scene, poseAt(0), 7)
  for (const layer of [layers.air, layers.hand]) assert.ok(layer.data.every((v) => v === 0))
  assert.equal(layers.cells.count, 0)
})

test('the rows a frame lit hold every sample it lit, so the print need read no others', () => {
  const layers = handLightLayers(W, H, GRAIN)
  for (const [progress, seconds] of [
    [1, 3],
    [0.5, 1],
    [0.38, 0],
  ] as const) {
    paintHandLight(layers, light, scene, poseAt(progress), seconds)
    for (const which of ['air', 'hand'] as const) {
      const [from, to] = litRows(layers, which)
      for (const s of samplesOf(layers[which])) if (s.cover > 0 || s.r > 0 || s.b > 0) assert.ok(s.j >= from! && s.j < to!, `${which} row ${s.j} lit outside ${from}–${to}`)
    }
  }
})

test('every light is a ramp\'s, red meeting blue only through white; the marks are exact inks, never on the hand', () => {
  const layers = handLightLayers(W, H, GRAIN)
  const geometry = printGeometry(W, H, DPR)
  const cells = new Int32Array(3 * 20000)
  const under = new Int32Array(2)
  for (const [progress, seconds] of [
    [0.45, 0],
    [0.66, 2.1],
    [1, 3.3],
  ] as const) {
    paintHandLight(layers, light, scene, poseAt(progress), seconds)
    for (const which of ['air', 'hand'] as const)
      for (const s of samplesOf(layers[which])) {
        if (!(s.cover > 0)) continue
        // Red and blue together always bring green with them, as the print's lit() has it: never magenta.
        assert.ok(s.g >= Math.min(s.r, blueShare(s.b, BLUE_STEPS)) - 1e-6, `${which} at ${s.x}, ${s.y}: ${s.r} ${s.g} ${s.b} would print magenta`)
        if (which === 'air' || s.r === 0 || s.b === 0) assert.ok(onRamp(cool, s.r, s.g, s.b) || onRamp(warm, s.r, s.g, s.b), `${which} ${s.r} ${s.g} ${s.b} is on neither ramp`)
      }
    // The marks: single cells, each an exact ink, none on the hand, laid on the field's own lattice.
    const count = handCellsOn(layers, geometry.originX, geometry.originY, GRAIN, cells)
    assert.equal(count, layers.cells.count)
    for (let k = 0; k < count; k++) {
      const x = layers.cells.data[k * 3]!
      const y = layers.cells.data[k * 3 + 1]!
      assert.ok(EXACT_INKS.has(cells[k * 3 + 2]!), `a mark in ink ${cells[k * 3 + 2]}`)
      assert.equal(coverAt(layers.hand, x, y), 0, `a mark on the hand at ${x}, ${y}`)
      printCellUnder(geometry, x, y, under)
      assert.deepEqual([cells[k * 3], cells[k * 3 + 1]], [under[0], under[1]], 'a mark off the lattice')
    }
  }
})

/** Where a sample of the hand's picture is in the reference's picture, in its pixels, for a hand `now`. */
const pictureAt = (s: { x: number; y: number }, now: HandPose) => ({
  x: s.x / layout.dot - layout.x,
  y: (s.y - now.lift) / layout.dot - layout.y + pad,
})

/** The least cover the hand's picture gives where it has no dots: only its dark, the ground, and no dot. */
const DARK = 1 / 256

test('the hand is the reference\'s own dots: white light, as many as its tone, its dark the ground', () => {
  const layers = handLightLayers(W, H, GRAIN)
  const now = poseAt(1)
  paintHandLight(layers, light, scene, now, 3)
  let dots = 0
  let cyan = 0
  for (const s of samplesOf(layers.hand)) {
    if (!(s.cover > 0)) continue
    // White and cyan only: the print lays down as many dots as the cover, in its matrix's order, and
    // as many of those white as the red, the rest cyan.
    assert.deepEqual([s.g, s.b], [1, 1], `the hand at ${s.x}, ${s.y} is ${s.r} ${s.g} ${s.b}`)
    assert.ok(s.r <= s.cover + 1e-6, `more red than dots at ${s.x}, ${s.y}`)
    // Away from the globe all its dots are white; by it, some of them cyan in its light.
    const d = Math.hypot(s.x - now.disc.cx, s.y - now.disc.cy) / now.disc.r
    if (d > 1.6) assert.ok(Math.abs(s.r - s.cover) < 1e-6, `a cyan dot far from the globe at ${s.x}, ${s.y}`)
    else if (d < 1.05 && s.cover > 0.2 && s.r < 0.6 * s.cover) cyan++
    const at = pictureAt(s, now)
    // Well inside the reference's hand, away from the globe and the parts' folds, the cover is its tone.
    if (d < 1.2) continue
    if (inBox(at.x + 4, at.y + 4) && inBox(at.x - 4, at.y - 4) && at.x > 300 && at.y > pad + 200) {
      assert.ok(Math.abs(s.cover - 0.7) < 0.02, `the palm's heel at ${at.x}, ${at.y} has cover ${s.cover}, not its tone`)
      dots++
    }
  }
  assert.ok(dots > 100, `${dots} samples of the heel`)
  assert.ok(cyan > 100, `${cyan} samples lit by the globe`)
  // Where its tone has no dots, it is still there, dark in front of the light round it.
  const none = artOf((x, y) => ({ isHand: inBox(x, y), hand: 0 }))
  const unlit = prepareHandLight(none, true)
  paintHandLight(layers, unlit, scene, now, 3)
  let ground = 0
  for (const s of samplesOf(layers.hand)) {
    if (!(s.cover > 0)) continue
    assert.ok(s.cover <= DARK, `a dot at ${s.x}, ${s.y} where the reference has none`)
    ground++
  }
  assert.ok(ground > 1000, `${ground} samples of the hand's dark`)
})

test('the hand comes up dark, and its dots come on as the light comes up', () => {
  const layers = handLightLayers(W, H, GRAIN)
  const means: number[] = []
  for (const progress of [0.25, 0.4, 0.5, 0.6, 0.7]) {
    paintHandLight(layers, light, scene, poseAt(progress), 0)
    let sum = 0
    let count = 0
    for (const s of samplesOf(layers.hand)) {
      if (!(s.cover > 0)) continue
      sum += s.cover
      count++
    }
    assert.ok(count > 1000, `the hand is there at ${progress}`)
    means.push(sum / count)
  }
  // Before the light, only its dark.
  assert.ok(means[0]! <= DARK + 1e-9, `${means[0]} before the light`)
  for (let k = 1; k < means.length; k++) assert.ok(means[k]! > means[k - 1]!, `its dots go out at step ${k}`)
  assert.ok(means[means.length - 1]! > 0.5, 'and once the light is up, it is the reference')
})

test('over the globe\'s face only the fingers in front of it show, their dots and not their dark', () => {
  const layers = handLightLayers(W, H, GRAIN)
  for (const [progress, seconds] of [
    [0.66, 2.1],
    [1, 3.3],
  ] as const) {
    const now = poseAt(progress)
    paintHandLight(layers, light, scene, now, seconds)
    const { cx, cy, r } = now.disc
    for (const s of samplesOf(layers.hand)) {
      if (!(s.cover > 0) || !inDisc(s.x, s.y, now.disc, 2)) continue
      assert.ok(s.cover > DARK, `the hand's dark over the globe at ${s.x - cx}, ${s.y - cy}`)
      // Only the fingers, at the globe's lower left.
      assert.ok(s.x < cx + 0.35 * r && s.y > cy - 0.1 * r, `the hand over the globe at ${s.x - cx}, ${s.y - cy}`)
    }
  }
})

test('with the globe\'s picture, its edge glows on into the air round it with no dark between', () => {
  const now = poseAt(1)
  const { cx, cy, r } = now.disc
  // A globe lit inside, its haze round it all cover and no light: the gap the air must fill.
  const scale = GRAIN
  const gw = Math.ceil(W / scale)
  const gh = Math.ceil(H / scale)
  const globe: LightImage = { width: gw, height: gh, data: new Float32Array(gw * gh * 4), x: 0, y: 0, scale }
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const d = Math.hypot((i + 0.5) * scale - cx, (j + 0.5) * scale - cy)
      const o = (j * gw + i) * 4
      if (d < r) globe.data.set([0, 0.6, 1, 1], o)
      else if (d < r + 10) globe.data.set([0, 0, 0, 1], o)
    }
  const layers = handLightLayers(W, H, GRAIN)
  paintHandLight(layers, light, { ...scene, globe }, now, 3)
  const hand = layers.hand
  for (let deg = -150; deg <= -20; deg += 2) {
    const a = (deg * Math.PI) / 180
    const x = cx + Math.cos(a) * (r + 3)
    const y = cy + Math.sin(a) * (r + 3)
    const i = Math.floor((x - hand.x) / hand.scale)
    const j = Math.floor((y - hand.y) / hand.scale)
    const o = (j * hand.width + i) * 4
    assert.ok(hand.data[o + 3]! > 0 && hand.data[o + 2]! > 0.2, `dark just past the globe's edge at ${deg}°`)
  }
})

test('embers: thirty or forty at once, leaving the globe\'s lit upper right, each a head with a short trail down the warm ramp', () => {
  const layers = handLightLayers(W, H, GRAIN)
  const now = poseAt(1)
  const { cx, cy, r } = now.disc
  const geometry = printGeometry(W, H, DPR)
  const cells = new Int32Array(3 * 20000)
  let total = 0
  let upper = 0
  let right = 0
  let trails = 0
  const frames = 24
  for (let f = 0; f < frames; f++) {
    paintHandLight(layers, light, scene, now, 4 + f * 0.37)
    const count = handCellsOn(layers, geometry.originX, geometry.originY, GRAIN, cells)
    const at = new Map<number, number>()
    for (let k = 0; k < count; k++) if (EMBER.has(cells[k * 3 + 2]!)) at.set(cells[k * 3]! * 100003 + cells[k * 3 + 1]!, cells[k * 3 + 2]!)
    for (let k = 0; k < count; k++) {
      const ink = cells[k * 3 + 2]!
      if (!EMBER.has(ink)) continue
      total++
      const x = layers.cells.data[k * 3]!
      const y = layers.cells.data[k * 3 + 1]!
      if (y < cy) upper++
      if (x > cx - 0.2 * r) right++
      // A trail: a cell beside it a step down the warm ramp.
      const down = ink === inkIndex('yellow') ? inkIndex('gold') : ink === inkIndex('gold') ? inkIndex('red') : -1
      for (let dc = -2; dc <= 2 && down >= 0; dc++)
        for (let dr = -2; dr <= 2; dr++) if (at.get((cells[k * 3]! + dc) * 100003 + cells[k * 3 + 1]! + dr) === down) trails++
    }
  }
  const each = total / frames
  assert.ok(each >= 30 && each <= 110, `${each} ember cells a frame`)
  assert.ok(upper / total > 0.75, `${upper / total} of them above the globe's middle`)
  assert.ok(right / total > 0.6, `${right / total} of them to its right`)
  assert.ok(trails > frames * 3, `${trails} trailing cells`)
})

test('the palm stays put while the parts move; only what a part can reach changes', () => {
  const layers = handLightLayers(W, H, GRAIN)
  const now = poseAt(1)
  paintHandLight(layers, light, scene, now, 1)
  const before = Float32Array.from(layers.hand.data)
  paintHandLight(layers, light, scene, now, 2.3)
  const after = layers.hand.data
  let moved = 0
  let heel = 0
  for (const s of samplesOf(layers.hand)) {
    const o = (s.j * layers.hand.width + s.i) * 4
    const at = pictureAt(s, now)
    // The heel of the palm, far from every part, never moves.
    const onHeel = at.x > 330 && at.y > pad + 208 && s.cover > 0
    if (onHeel) heel++
    if (after[o + 3] !== before[o + 3]) {
      moved++
      assert.ok(!onHeel, `the heel moved at ${at.x}, ${at.y}`)
    }
  }
  assert.ok(heel > 50, `${heel} samples of the heel`)
  assert.ok(moved > 100, 'and the parts do move')
})

test('a hand that doesn\'t move is all palm, and stays put alive', () => {
  const still = prepareHandLight(art, false)
  const layers = handLightLayers(W, H, GRAIN)
  const now = poseAt(1)
  paintHandLight(layers, still, scene, now, 1)
  const before = Float32Array.from(layers.hand.data)
  paintHandLight(layers, still, scene, now, 4.4)
  assert.deepEqual(layers.hand.data, before)
  assert.ok(before.some((v) => v > 0))
})

test('the hand is where the reference has it', () => {
  const square = (x: number, y: number) => x >= 150 && x < 300 && y >= pad + 150 && y < pad + 230
  const shaped = prepareHandLight(
    artOf((x, y) => ({ isHand: square(x, y), hand: square(x, y) ? 0.7 : 0 })),
    false,
    { parts: [] },
  )
  const layers = handLightLayers(W, H, GRAIN)
  const now = poseAt(1)
  paintHandLight(layers, shaped, scene, now, 1)
  const dot = layout.dot
  const at = (x: number, y: number) => coverAt(layers.hand, layout.x * dot + x * dot, (layout.y - pad) * dot + (pad + y) * dot + now.lift)
  assert.ok(at(280, 220) > 0, 'inside it')
  assert.equal(at(280, 260), 0, 'under it')
  assert.equal(at(320, 200), 0, 'beside it')
})
