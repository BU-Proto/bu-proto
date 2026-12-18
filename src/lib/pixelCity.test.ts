// npm test: the city at the landing's end: Boston's geography as the ground lays it down, where the
// campuses are against each other and the river, how the camera comes down on them from the globe,
// and where their chips go.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CITY_PLACES, HOME_PLACE } from '../content/places.ts'
import { BUILDING_FLOATS, cityModel, COUNTRY, GROUND, groundAt, inside, KIND, MAP, METRO, type GroundLevel } from './bostonMap.ts'
import { INK_NAMES, inkIndex } from '../dither-field/dither.ts'
import { CITY_MARK, CITY_MARK_FLOATS, cityCellsOn, cityImage, cityMarks, HEIGHT, paintCity, windowsFor } from './cityLight.ts'
import { chipPlaces, project, toVec, viewOf, type ChipsAt } from './pixelGlobe.ts'
import { CITY_BEATS, CITY_LANDMARKS, cityCamera, cityFrame, cityPose, EARTH_KM, fromPlane, HOME_PIN, horizonOf, landmarksSeen, placesSeen, seeGround, toPlane, type Seen } from './pixelCity.ts'

const place = (name: string) => {
  const found = CITY_PLACES.find((p) => p.name.startsWith(name))
  assert.ok(found, name)
  return toPlane(found.at)
}
const MIT = () => place('Massachusetts')
const HARVARD = () => place('Harvard')
const BU = () => place('Boston University')
const NORTHEASTERN = () => place('Northeastern')

/** The screens the city is checked on: a laptop, a big one, a phone. */
const SCREENS = [
  { width: 1288, height: 803, top: 240, bottom: 720 },
  { width: 1440, height: 900, top: 250, bottom: 810 },
  { width: 390, height: 844, top: 290, bottom: 760 },
] as const

/** The globe resting over the copy, as PixelHero measures it on a screen. */
const restOf = (width: number, height: number) => {
  const r = Math.max(48, Math.min(height * 0.27, width * 0.34))
  return { cx: width / 2, cy: height * 0.12 + r, r }
}

test('the plane goes from a place and back to it', () => {
  for (const { at } of CITY_PLACES) {
    const [e, n] = toPlane(at)
    const [lon, lat] = fromPlane(e, n)
    assert.ok(Math.abs(lon - at[0]) < 1e-9 && Math.abs(lat - at[1]) < 1e-9)
  }
})

test('the campuses lie as they do in Boston', () => {
  const [me, mn] = MIT()
  const [he, hn] = HARVARD()
  const [be, bn] = BU()
  const [ne, nn] = NORTHEASTERN()
  // Harvard is up the river to the north-west of MIT, both in Cambridge north of Boston's bank.
  assert.ok(he < me - 1 && hn > mn + 1, 'Harvard north-west of MIT')
  // BU is west of MIT across the river, on the Boston side, south of it.
  assert.ok(be < me && bn < mn, 'BU south-west of MIT')
  // Northeastern is south of everything else, east of BU.
  assert.ok(nn < bn && nn < mn && nn < hn && ne > be, 'Northeastern south, east of BU')
  // The campuses are a few kilometres apart, Harvard to Northeastern the furthest.
  assert.ok(Math.hypot(he - ne, hn - nn) > 4 && Math.hypot(he - ne, hn - nn) < 5)
})

test('the Charles runs between MIT and the Boston bank, and the campuses stand on land', () => {
  const city = cityModel()
  for (const name of ['Massachusetts', 'Harvard', 'Boston University', 'Northeastern']) {
    const [e, n] = place(name)
    assert.notEqual(groundAt(city, e, n), GROUND.water, `${name} on land`)
  }
  // Due south of the Great Dome, the river before the Boston bank, MIT's own bank before it.
  const [me, mn] = MIT()
  const southward = Array.from({ length: 100 }, (_, k) => groundAt(city, me, mn - k * 0.01))
  const wet = southward.indexOf(GROUND.water)
  assert.ok(wet > 10 && wet < 60, `the river ${wet * 10} m south of the dome`)
  assert.ok(southward.slice(wet).some((g) => g !== GROUND.water), 'the Boston bank past it')
  // From BU straight to MIT the line crosses the river.
  const [be, bn] = BU()
  const crossing = Array.from({ length: 50 }, (_, k) => groundAt(city, be + ((me - be) * k) / 49, bn + ((mn - bn) * k) / 49))
  assert.ok(crossing.includes(GROUND.water), 'BU and MIT are either side of the river')
  // The Harvard Bridge carries Mass Ave over it.
  const [ae, an] = toPlane([-71.0912, 42.3543])
  assert.equal(groundAt(city, ae, an), GROUND.bridge)
  // The harbor is east of downtown, the Common is a park, Fenway's field glows.
  assert.equal(groundAt(city, ...toPlane([-71.035, 42.356])), GROUND.water)
  assert.equal(groundAt(city, ...toPlane([-71.066, 42.355])), GROUND.park)
  assert.equal(groundAt(city, ...toPlane([-71.097, 42.3465])), GROUND.field)
})

/** How lit a texel of a picture of ground light is: its green and blue, as the print reads them toward cyan. */
const litAt = (level: GroundLevel, half: number, e: number, n: number) => {
  const i = Math.floor((e + half) / level.texel)
  const j = Math.floor((half - n) / level.texel)
  const o = (j * level.size + i) * 3
  return (level.data[o + 1]! + level.data[o + 2]!) / 255
}

test('the ground reads as a city: its streets in order, its blocks dark between them, its banks lit', () => {
  const city = cityModel()
  const finest = city.levels[0]!
  // Each class's typical light across the core, the median of its texels'.
  const lights = new Map<number, number[]>()
  for (let j = 0; j < finest.size; j += 3)
    for (let i = 0; i < finest.size; i += 3) {
      const e = -MAP.half + (i + 0.5) * finest.texel
      const n = MAP.half - (j + 0.5) * finest.texel
      if (Math.abs(e) > 3 || Math.abs(n) > 3) continue
      const cls = city.ground[j * finest.size + i]!
      if (!lights.has(cls)) lights.set(cls, [])
      lights.get(cls)!.push(litAt(finest, MAP.half, e, n))
    }
  const median = (cls: number) => {
    const all = (lights.get(cls) ?? []).sort((a, b) => a - b)
    assert.ok(all.length > 0, `some ground of class ${cls}`)
    return all[all.length >> 1]!
  }
  const order = [GROUND.water, GROUND.land, GROUND.street, GROUND.avenue, GROUND.road, GROUND.bridge].map(median)
  for (let k = 1; k < order.length; k++) assert.ok(order[k]! > order[k - 1]!, `each class of ground brighter than the last: ${order.map((v) => v.toFixed(2))}`)
  // The parks are darker than the streets round them, and green: not blocks.
  assert.ok(median(GROUND.park) < median(GROUND.street))
  // The Esplanade's edge along the Charles is lit, the river beside it dark.
  const [ee, en] = toPlane([-71.0745, 42.3565])
  let bank = 0
  for (let k = 0; k < 40; k++) {
    const n = en + k * 0.005
    if (groundAt(city, ee, n) === GROUND.water) break
    bank = Math.max(bank, litAt(finest, MAP.half, ee, n))
  }
  assert.ok(bank > order[2]!, 'the bank is a brighter line than a side street')
})

test('a coarser level of the ground keeps its streets as lines, not a blur', () => {
  const city = cityModel()
  const fine = city.levels[0]!
  const coarse = city.levels[3]!
  // Down Commonwealth Avenue through Back Bay: brighter than the mean of the texels it is drawn from.
  let kept = 0
  let mean = 0
  const [ae, an] = toPlane([-71.0815, 42.3505])
  for (let k = 0; k < 8; k++) {
    const e = ae + k * coarse.texel
    kept = Math.max(kept, litAt(coarse, MAP.half, e, an))
    let sum = 0
    for (let dj = 0; dj < 8; dj++) for (let di = 0; di < 8; di++) sum += litAt(fine, MAP.half, e - coarse.texel / 2 + (di + 0.5) * fine.texel, an - coarse.texel / 2 + (dj + 0.5) * fine.texel)
    mean = Math.max(mean, sum / 64)
  }
  assert.ok(kept > mean * 1.1, `a street ${kept.toFixed(2)} over its texels' mean ${mean.toFixed(2)}`)
})

test("the metro round the city is the map's: Boston its brightest, the sea dark, the highways lit through the country", () => {
  const { metro } = cityModel()
  const finest = metro[0]!
  const around = (e: number, n: number, r: number) => {
    let sum = 0
    let count = 0
    for (let dn = -r; dn <= r; dn += 0.1)
      for (let de = -r; de <= r; de += 0.1) {
        sum += litAt(finest, METRO.half, e + de, n + dn)
        count++
      }
    return sum / count
  }
  const [de, dn] = toPlane([-71.06, 42.358])
  const boston = around(de, dn, 2)
  // Out west in the country between Route 128 and Route 495, and out in Massachusetts Bay.
  const country = around(...toPlane([-71.36, 42.4]), 2)
  const bay = around(...toPlane([-70.75, 42.4]), 2)
  assert.ok(boston > country * 1.3, `Boston ${boston.toFixed(2)} over the country ${country.toFixed(2)}`)
  assert.ok(bay < country, 'the sea darker than the land')
  // The Mass Pike runs west through the country as a line of light.
  const [pe, pn] = toPlane([-71.42, 42.298])
  let line = 0
  for (let k = -12; k <= 12; k++) line = Math.max(line, litAt(finest, METRO.half, pe, pn + k * 0.05))
  assert.ok(line > country * 2, `the highway ${line.toFixed(2)} through the country ${country.toFixed(2)}`)
})

test('the campuses stand up round their pins, few buildings else, none in the water, the landmarks the tallest', () => {
  const city = cityModel()
  // Only the campuses and the skyline's towers stand: a thousand or so buildings, not the city's tens of thousands.
  assert.ok(city.count > 800 && city.count < 1400, `${city.count} buildings`)
  const near = CITY_PLACES.map(() => 0)
  let tallest = 0
  for (let b = 0; b < city.count; b++) {
    const o = b * BUILDING_FLOATS
    const [e, n] = [city.buildings[o]!, city.buildings[o + 1]!]
    assert.notEqual(groundAt(city, e, n), GROUND.water)
    tallest = Math.max(tallest, city.buildings[o + 2]!)
    // Each campus's buildings are its own, round its pin.
    const campus = city.buildings[o + 11]!
    if (campus > 0) {
      const [pe, pn] = toPlane(CITY_PLACES[campus - 1]!.at)
      if (Math.hypot(e - pe, n - pn) < 0.6) near[campus - 1]!++
    }
  }
  near.forEach((count, i) => assert.ok(count > 30, `${count} of ${CITY_PLACES[i]!.name}'s buildings round its pin`))
  // 200 Clarendon, at 241 m.
  assert.ok(Math.abs(tallest - 0.241) < 1e-6)
  // Every building's outline closes round its middle: its rings run on from one to the next.
  for (let b = 0; b < city.count; b++) {
    const o = b * BUILDING_FLOATS
    const from = city.rings[city.buildings[o + 6]!]!
    const to = city.rings[city.buildings[o + 7]!]!
    assert.ok(to - from >= 3, 'a ring of three points at least')
  }
})

test('settled, all four campuses are on the screen, under the horizon and clear of its edges', () => {
  for (const { width, height, top, bottom } of SCREENS) {
    const frame = cityFrame(width, top, bottom)
    const camera = cityCamera(restOf(width, height), [40, 58], frame, 1)
    const horizon = camera.cy - camera.r * horizonOf(camera.near)
    assert.ok(horizon >= top - 1, `${width}: the horizon under the copy (${horizon.toFixed(0)} ≥ ${top})`)
    const seen = placesSeen(camera, CITY_PLACES, [], HEIGHT)
    for (let i = 0; i < seen.length; i++) {
      const pin = seen[i]!
      assert.ok(pin.seen, `${width}: ${CITY_PLACES[i]!.name} in sight`)
      assert.ok(pin.x > 8 && pin.x < width - 8, `${width}: ${CITY_PLACES[i]!.name} across (${pin.x.toFixed(0)})`)
      assert.ok(pin.y > horizon + 8 && pin.y < bottom + 4, `${width}: ${CITY_PLACES[i]!.name} down (${pin.y.toFixed(0)})`)
    }
    // Nearest at the foot, furthest up toward the horizon: Northeastern, then BU and MIT, then Harvard.
    const [ne, bu, mit, harvard] = seen as [Seen, Seen, Seen, Seen]
    assert.ok(ne.y > bu.y && ne.y > mit.y && harvard.y < bu.y && harvard.y < mit.y, `${width}: in depth`)
    // MIT across the river from BU: further up the screen; Harvard left of MIT.
    assert.ok(mit.y < bu.y && harvard.x < mit.x, `${width}: across the river`)
  }
})

test("while the city's sphere is the Earth, it lands where the globe has the same place", () => {
  const { width, height, top, bottom } = SCREENS[0]
  const frame = cityFrame(width, top, bottom)
  for (const progress of [0.2, 0.3, 0.4, 0.45]) {
    const camera = cityCamera(restOf(width, height), [40, 58], frame, progress)
    assert.ok(Math.abs(camera.R - EARTH_KM) < 1, 'still the Earth')
    for (const { at } of CITY_PLACES) {
      const [e, n] = toPlane(at)
      const city = seeGround(camera, e, n, 0, { x: 0, y: 0, depth: 0, seen: false })
      const q = project(toVec(at), camera.view)
      const x = camera.earth.cx + q.x * camera.earth.r
      const y = camera.earth.cy - q.y * camera.earth.r
      // Within a cell, even as the globe grows to hundreds of thousands of px across.
      assert.ok(Math.hypot(city.x - x, city.y - y) < 1.5, `${progress}: ${(Math.hypot(city.x - x, city.y - y)).toFixed(2)} px`)
    }
  }
})

test('the camera comes down evenly, with no jump', () => {
  for (const { width, height, top, bottom } of SCREENS) {
    const frame = cityFrame(width, top, bottom)
    const rest = restOf(width, height)
    // It starts on the resting globe.
    const first = cityCamera(rest, [40, 58], frame, 0)
    assert.ok(Math.abs(first.earth.cx - rest.cx) < 1e-6 && Math.abs(first.earth.cy - rest.cy) < 1e-6 && Math.abs(first.earth.r - rest.r) < 1e-6)
    // The scale grows by equal ratios a step at most so much, never back; the pole never leaps.
    const steps = 2000
    let last = first
    let lastPole = seeGround(first, ...frame.pole, 0, { x: 0, y: 0, depth: 0, seen: false })
    let biggest = 0
    for (let k = 1; k <= steps; k++) {
      const camera = cityCamera(rest, [40, 58], frame, k / steps)
      const ratio = Math.log(camera.k / last.k)
      assert.ok(ratio >= -1e-12, 'the scale never shrinks')
      biggest = Math.max(biggest, ratio)
      const pole = seeGround(camera, ...frame.pole, 0, { x: 0, y: 0, depth: 0, seen: false })
      if (k / steps > CITY_BEATS.turn[1]) assert.ok(Math.hypot(pole.x - lastPole.x, pole.y - lastPole.y) < 4, `${width}: the pole moves ${Math.hypot(pole.x - lastPole.x, pole.y - lastPole.y).toFixed(1)} px at ${k / steps}`)
      last = camera
      lastPole = pole
    }
    assert.ok(biggest < 0.05, `${width}: the most the scale grows in a 2000th of the scroll is ${(Math.exp(biggest) * 100 - 100).toFixed(1)}%`)
    // It ends where the frame has it.
    const end = cityCamera(rest, [40, 58], frame, 1)
    assert.ok(Math.abs(end.k - frame.k) < 1e-9 && Math.abs(end.R - frame.R) < 1e-9)
    assert.ok(Math.hypot(lastPole.x - frame.at.x, lastPole.y - frame.at.y) < 0.5)
  }
})

test('the city takes over from the globe on its night side, in the stretch\'s middle', () => {
  const { width, height, top, bottom } = SCREENS[0]
  const frame = cityFrame(width, top, bottom)
  const rest = restOf(width, height)
  let from = -1
  let to = -1
  for (let k = 0; k <= 1000; k++) {
    const pose = cityPose(rest, [40, 58], frame, k / 1000)
    if (from < 0 && pose.mix > 0) from = k / 1000
    if (to < 0 && pose.mix >= 1) to = k / 1000
    // It comes in once the globe has turned to Boston and night has fallen on it.
    if (pose.mix > 0) assert.ok(pose.dusk > 0.9, `the city comes at ${k / 1000} on a dark globe`)
  }
  assert.ok(from > CITY_BEATS.zoom[0] && to < CITY_BEATS.dome[0], `${from} to ${to}`)
})

test("Boston's pin holds on Boston all the way down, the same pin all the way, until its streets are up", () => {
  const [e, n] = toPlane(HOME_PLACE.at)
  const seen: Seen = { x: 0, y: 0, depth: 0, seen: false }
  for (const { width, height, top, bottom } of SCREENS) {
    const frame = cityFrame(width, top, bottom)
    const rest = restOf(width, height)
    let was = 1
    for (let k = 0; k <= 1000; k++) {
      const pose = cityPose(rest, [40, 58], frame, k / 1000)
      // Whole from the story's end until the streets are a web of light bigger than it is, then
      // going, and never back.
      if (pose.camera.k < HOME_PIN.out[0]) assert.equal(pose.home, 1, `the pin at ${k / 1000}`)
      assert.ok(pose.home <= was, `the pin comes back at ${k / 1000}`)
      was = pose.home
      // Gone before the campuses' own pins come in.
      if (pose.shown.some((shown) => shown > 0)) assert.equal(pose.home, 0, `the pin at ${k / 1000} is still in with the campuses'`)
      // While it is in, it is on the screen, as the city's camera sees Boston.
      if (pose.home > 0) {
        seeGround(pose.camera, e, n, 0, seen)
        assert.ok(seen.seen && seen.x > 0 && seen.x < width && seen.y > 0 && seen.y < height, `the pin at ${k / 1000} is at ${seen.x}, ${seen.y}`)
      }
    }
    assert.equal(cityPose(rest, [40, 58], frame, 1).home, 0)
  }
})

test("the campuses' chips keep clear of each other, of the copy and of the landmarks, on a laptop and a phone", () => {
  for (const { width, height, top, bottom } of SCREENS) {
    const frame = cityFrame(width, top, bottom)
    const camera = cityCamera(restOf(width, height), [40, 58], frame, 1)
    const pins = placesSeen(camera, CITY_PLACES, [], HEIGHT)
    // About as wide as each name is at 13 px, two lines on a phone for the longest.
    const narrow = width < 600
    const sizes = CITY_PLACES.map((p) => {
      const w = p.name.length * 7 + 24
      return narrow && w > 250 ? { w: 250, h: 46 } : { w, h: 28 }
    })
    const copyFoot = top - 28
    const clear = landmarksSeen(camera, [], HEIGHT)
    assert.equal(clear.length, CITY_LANDMARKS.length * 4, `${width}: every landmark in sight`)
    const at: ChipsAt = { width, height, disc: camera, cell: 12, grain: 1.5, pins, shown: [1, 1, 1, 1], sizes, top: copyFoot + 8, bottom: height - 8, clear }
    const places = chipPlaces(at)
    for (let i = 0; i < places.length; i++) {
      const a = places[i]!
      assert.ok(a.on, `${width}: ${CITY_PLACES[i]!.name}'s chip has room`)
      assert.ok(a.x >= 0 && a.x + a.w <= width && a.y >= copyFoot && a.y + a.h <= height, `${width}: ${CITY_PLACES[i]!.name} on the screen, under the copy`)
      for (let j = i + 1; j < places.length; j++) {
        const b = places[j]!
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y
        assert.ok(apart, `${width}: ${CITY_PLACES[i]!.name} and ${CITY_PLACES[j]!.name} apart`)
      }
      for (const pin of pins) {
        const over = pin.x > a.x && pin.x < a.x + a.w && pin.y > a.y && pin.y < a.y + a.h
        assert.ok(!over, `${width}: ${CITY_PLACES[i]!.name}'s chip off the pins`)
      }
      // Off the landmarks, where a screen is wide enough to have room beside the pin for it.
      if (!narrow)
        for (let k = 0; k < clear.length; k += 4) {
          const apart = a.x + a.w <= clear[k]! || clear[k + 2]! <= a.x || a.y + a.h <= clear[k + 1]! || clear[k + 3]! <= a.y
          assert.ok(apart, `${width}: ${CITY_PLACES[i]!.name}'s chip off the landmarks`)
        }
    }
  }
})

test('the settled city paints its windows, and they come on as its lights do', () => {
  const { width, height, top, bottom } = SCREENS[0]
  const frame = cityFrame(width, top, bottom)
  const camera = cityCamera(restOf(width, height), [40, 58], frame, 1)
  const image = cityImage(width, height)
  const marks = cityMarks()
  const painted = paintCity(image, marks, { camera, width, height, grain: 1.5, mix: 1, windows: windowsFor(frame.k, frame.lean, 1.5), fade: 40 })
  assert.ok(painted && image.width > 0)
  let windows = 0
  for (let k = 0; k < marks.count; k++) if ([CITY_MARK.window, CITY_MARK.cyan, CITY_MARK.yellow].includes(marks.data[k * CITY_MARK_FLOATS + 2] as 0)) windows++
  assert.ok(windows > 100, `${windows} windows`)
  const out = new Int32Array(marks.count * 3)
  let last = 0
  for (const lights of [0, 0.25, 0.5, 0.75, 1]) {
    const n = cityCellsOn(marks, { lights, seconds: 0 }, 0, 0, 1.5, out)
    assert.ok(n >= last, 'more come on as the lights do')
    last = n
  }
  // Over the horizon there is only the night and the city's glow: nothing is inked far above it.
  const horizon = camera.cy - camera.r * horizonOf(camera.near)
  const j = Math.floor((horizon - 80) / image.scale)
  if (j > 0) for (let i = 0; i < image.width; i++) assert.equal(image.data[(j * image.width + i) * 4 + 3], 0)
})

test('the view the city settles on leans out toward the horizon, north up on a wide screen', () => {
  const wide = cityFrame(1440, 250, 810)
  const phone = cityFrame(390, 290, 760)
  assert.equal(wide.heading, 0)
  assert.ok(phone.heading > 0 && phone.lean < wide.lean)
  const look = viewOf(fromPlane(...wide.pole))
  assert.ok(Math.abs(Math.hypot(...look.east) - 1) < 1e-9)
})

/** The building whose footprint a place is in, by its outer and inner rings, or -1. */
function buildingAt(city: ReturnType<typeof cityModel>, lonLat: readonly [number, number]) {
  const [e, n] = toPlane(lonLat)
  for (let b = 0; b < city.count; b++) {
    const o = b * BUILDING_FLOATS
    if (city.buildings[o + 13]! > 0) continue
    let within = false
    for (let r = city.buildings[o + 6]!; r < city.buildings[o + 7]!; r++) {
      const ring: [number, number][] = []
      for (let p = city.rings[r]!; p < city.rings[r + 1]!; p++) ring.push([city.points[p * 2]!, city.points[p * 2 + 1]!])
      if (inside(ring, e, n)) within = !within
    }
    if (within) return b
  }
  return -1
}

test("each campus's landmarks stand where they are: the Great Dome, the steeples, the river houses' towers", () => {
  const city = cityModel()
  // The Great Dome on Building 10, over Killian Court.
  const dome = buildingAt(city, [-71.09199, 42.35966])
  assert.ok(dome >= 0 && city.buildings[dome * BUILDING_FLOATS + 4] === KIND.dome, 'the Great Dome')
  // Marsh Chapel's spire on Boston University's stretch of Commonwealth Avenue.
  const chapel = buildingAt(city, [-71.10643, 42.35066])
  assert.ok(chapel >= 0 && city.buildings[chapel * BUILDING_FLOATS + 4] === KIND.spire, "Marsh Chapel's spire")
  // Towers stood on Harvard's roofs, each on the roof of the building it rises from, and the river
  // houses' cupolas in their own inks: Lowell's blue, Dunster's red, Eliot's white.
  const towers: { host: number; base: number; kind: number; ink: number }[] = []
  for (let b = 0; b < city.count; b++) {
    const o = b * BUILDING_FLOATS
    const host = city.buildings[o + 13]! - 1
    if (host < 0) continue
    // Each stands on the roof of what it is on: a tower on its building, a part on the part under it.
    const roof = city.buildings[host * BUILDING_FLOATS + 12]! + city.buildings[host * BUILDING_FLOATS + 2]!
    assert.ok(city.buildings[o + 12]! >= roof - 1e-6, 'it stands on its roof')
    const kind = city.buildings[o + 4]!
    if (kind !== KIND.spire && kind !== KIND.cupola) continue
    towers.push({ host, base: city.buildings[o + 12]!, kind, ink: city.buildings[o + 14]! })
    assert.ok(Math.abs(city.buildings[o + 12]! - roof) < 1e-6, 'a tower stands on its roof')
    assert.equal(city.buildings[host * BUILDING_FLOATS + 11], 4, "a tower on one of Harvard's roofs")
  }
  assert.ok(towers.length >= 5, `${towers.length} towers`)
  const cupolas = towers.filter((t) => t.kind === KIND.cupola).map((t) => INK_NAMES[t.ink])
  assert.deepEqual(cupolas.sort(), ['cyan', 'red', 'white'])
  // Lowell House, Dunster House and Memorial Hall are among Harvard's buildings.
  for (const at of [[-71.11835, 42.37053], [-71.11586, 42.36835], [-71.11491, 42.37594]] as const) assert.ok(buildingAt(city, at) >= 0, `a building at ${at}`)
})

test("Boston University's skyline stands as built: the Center for Computing and Data Sciences' stacked boxes, Warren Towers' three towers", () => {
  const city = cityModel()
  /** Every building whose outline holds a place, as its foot and top, m. */
  const standing = (at: readonly [number, number]) => {
    const [e, n] = toPlane(at)
    const found: { b: number; foot: number; top: number }[] = []
    for (let b = 0; b < city.count; b++) {
      const o = b * BUILDING_FLOATS
      let within = false
      for (let r = city.buildings[o + 6]!; r < city.buildings[o + 7]!; r++) {
        const ring: [number, number][] = []
        for (let p = city.rings[r]!; p < city.rings[r + 1]!; p++) ring.push([city.points[p * 2]!, city.points[p * 2 + 1]!])
        if (inside(ring, e, n)) within = !within
      }
      if (within) found.push({ b, foot: city.buildings[o + 12]! * 1000, top: (city.buildings[o + 12]! + city.buildings[o + 2]!) * 1000 })
    }
    return found.sort((a, b) => a.foot - b.foot)
  }
  // The Center for Computing and Data Sciences: a stack of boxes from the street to its roof at
  // 93 m, each standing on the one under it, the tallest thing on the campus, lit through its glass.
  const cds = standing([-71.10308, 42.35006])
  assert.ok(cds.length >= 6, `${cds.length} boxes`)
  assert.equal(cds[0]!.foot, 0)
  assert.ok(Math.abs(cds[cds.length - 1]!.top - 93) < 1, `its roof at ${cds[cds.length - 1]!.top.toFixed(0)} m`)
  for (let k = 1; k < cds.length; k++) assert.ok(Math.abs(cds[k]!.foot - cds[k - 1]!.top) < 1, `box ${k} on the one under it`)
  assert.ok(cds.some(({ b }) => city.buildings[b * BUILDING_FLOATS + 4] === KIND.lantern), 'lit through its glass')
  // Its boxes step out and back: they are not one outline stood up nine times.
  const middles = cds.map(({ b }) => city.buildings[b * BUILDING_FLOATS]!)
  assert.ok(Math.max(...middles) - Math.min(...middles) > 0.005, 'the boxes offset')
  // Warren Towers: three towers of 18 floors over a base of four, not one block as tall as the towers.
  const towers = [[-71.10447, 42.34935], [-71.10392, 42.34929], [-71.10337, 42.34922]] as const
  for (const at of towers) {
    const here = standing(at)
    assert.equal(here.length, 1, `one building at ${at}`)
    assert.ok(Math.abs(here[0]!.top - 62) < 1, `a tower at ${at}`)
  }
  const base = standing([-71.10414, 42.34932])
  assert.ok(base.length === 1 && base[0]!.top < 20, 'the base between the towers is low')
})

test('the campuses keep their lawns: Killian Court, Harvard Yard, Centennial Common', () => {
  const city = cityModel()
  assert.equal(groundAt(city, ...toPlane([-71.0916, 42.3592])), GROUND.lawn, 'Killian Court')
  assert.equal(groundAt(city, ...toPlane([-71.11646, 42.37446])), GROUND.lawn, "Harvard Yard's Tercentenary Theatre")
  assert.equal(groundAt(city, ...toPlane([-71.0904, 42.3371])), GROUND.lawn, 'Centennial Common')
})

test("the settled city's buildings are cells of their own, each a whole ink, and the ground under them is the ground's", () => {
  const { width, height, top, bottom } = SCREENS[0]
  const frame = cityFrame(width, top, bottom)
  const camera = cityCamera(restOf(width, height), [40, 58], frame, 1)
  const image = cityImage(width, height)
  const marks = cityMarks()
  paintCity(image, marks, { camera, width, height, grain: 1.5, mix: 1, windows: windowsFor(frame.k, frame.lean, 1.5), fade: 40 })
  let cells = 0
  let royal = 0
  for (let k = 0; k < marks.count; k++) {
    const o = k * CITY_MARK_FLOATS
    if (marks.data[o + 2] !== CITY_MARK.ink) continue
    const ink = marks.data[o + 3]!
    assert.ok(Number.isInteger(ink) && ink >= 0 && ink < INK_NAMES.length, `ink ${ink}`)
    cells++
    if (ink === inkIndex('royal')) royal++
  }
  // Thousands of cells, the roofs' solid royal the most of them.
  assert.ok(cells > 5000, `${cells} cells`)
  assert.ok(royal > cells / 4, `${royal} of ${cells} royal`)
  // Under them the picture holds the ground's light, which is never the roofs' full blue.
  let full = 0
  for (let k = 0; k < image.width * image.height; k++) if (image.data[k * 4 + 2]! > 0.99 && image.data[k * 4 + 1]! < 0.01) full++
  assert.ok(full < 50, `${full} samples of roof left in the ground`)
})

/** The mean light (green and blue) of a picture's finest level over a square `reach` km either side of a point of the plane. */
function lightAround(level: GroundLevel, half: number, e: number, n: number, reach: number) {
  const i0 = Math.max(0, Math.floor((e - reach + half) / level.texel))
  const i1 = Math.min(level.size - 1, Math.floor((e + reach + half) / level.texel))
  const j0 = Math.max(0, Math.floor((half - n - reach) / level.texel))
  const j1 = Math.min(level.size - 1, Math.floor((half - n + reach) / level.texel))
  let sum = 0
  let count = 0
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const o = (j * level.size + i) * 3
      sum += level.data[o + 1]! + level.data[o + 2]!
      count++
    }
  return sum / count / 255
}

test('the country round the metro is its coast, its cities and its roads, each picture four times the last', () => {
  const city = cityModel()
  assert.equal(city.country.length, COUNTRY.length)
  let last: { half: number; texel: number } = { half: METRO.half, texel: METRO.texel }
  COUNTRY.forEach((picture, p) => {
    assert.equal(picture.texel, last.texel * 4)
    assert.ok(picture.half >= last.half * 4)
    last = picture
    const level = city.country[p]![0]!
    assert.equal(level.size, Math.round((2 * picture.half) / picture.texel))
    const reach = picture.texel * 6
    // Boston is lit, more than the woods of New Hampshire; the open sea out past the Cape is darkest.
    const boston = lightAround(level, picture.half, 0, 0, reach)
    const woods = lightAround(level, picture.half, -60, 120, reach)
    const sea = lightAround(level, picture.half, 150, -60, reach)
    assert.ok(boston > woods * 1.3, `picture ${p}: Boston ${boston.toFixed(2)} against the woods' ${woods.toFixed(2)}`)
    assert.ok(sea < woods, `picture ${p}: the sea ${sea.toFixed(2)} under the land's ${woods.toFixed(2)}`)
    // New York is brighter than the country round it, where the picture reaches it.
    if (picture.half > 300) assert.ok(lightAround(level, picture.half, -244, -178, reach) > woods * 1.3, `picture ${p}: New York`)
  })
})

test('coming down from the globe, the scale grows evenly in its log, and no frame of the city is empty', () => {
  const { width, height, top, bottom } = SCREENS[0]
  const frame = cityFrame(width, top, bottom)
  const rest = restOf(width, height)
  // Evenly: the log of the scale is a straight line in the zoom's eased share.
  const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  const [from, to] = CITY_BEATS.zoom
  const k0 = Math.log(cityCamera(rest, [40, 58], frame, 0).k)
  for (let q = from; q <= to; q += 0.01) {
    const share = smoother((q - from) / (to - from))
    const k = Math.log(cityCamera(rest, [40, 58], frame, q).k)
    assert.ok(Math.abs(k - (k0 + (Math.log(frame.k) - k0) * share)) < 1e-9, `the scale at ${q.toFixed(2)}`)
  }
  // From when the country's light has come over the globe's to the settled city, every frame holds
  // lights all over the ground: never a flat field with one blot of light. (Early on the globe's
  // limb is still on the screen, past the ground.)
  const image = cityImage(width, height)
  const marks = cityMarks()
  for (let q = CITY_BEATS.country[1]; q <= CITY_BEATS.dome[0]; q += 0.03) {
    const pose = cityPose(rest, [40, 58], frame, q)
    paintCity(image, marks, { camera: pose.camera, width, height, grain: 1.5, mix: pose.mix, windows: windowsFor(frame.k, frame.lean, 1.5), fade: 0 })
    const across = image.width
    let lit = 0
    let covered = 0
    const quarters = [0, 0, 0, 0]
    for (let j = 0; j < image.height; j++)
      for (let i = 0; i < across; i++) {
        const o = (j * across + i) * 4
        if (!(image.data[o + 3]! > 0)) continue
        covered++
        if (image.data[o + 1]! + image.data[o + 2]! > 0.6) {
          lit++
          quarters[(i < across / 2 ? 0 : 1) + (j < image.height / 2 ? 0 : 2)]!++
        }
      }
    assert.ok(covered > image.width * image.height * 0.6, `${q.toFixed(2)}: the ground covers the screen`)
    assert.ok(lit > covered * 0.01, `${q.toFixed(2)}: ${lit} lit of ${covered}`)
    for (const quarter of quarters) assert.ok(quarter > 0, `${q.toFixed(2)}: lights in every quarter of the screen (${quarters})`)
  }
})

test('the settled horizon is the city\'s light going up into the night through the dither, not a line', () => {
  for (const { width, height, top, bottom } of SCREENS) {
    const frame = cityFrame(width, top, bottom)
    const camera = cityCamera(restOf(width, height), [40, 58], frame, 1)
    const image = cityImage(width, height)
    paintCity(image, cityMarks(), { camera, width, height, grain: 1.5, mix: 1, windows: windowsFor(frame.k, frame.lean, 1.5), fade: 40 })
    // Up each column across the middle of the screen, from the ground into the air over it: no
    // sample is a solid line (both green and blue whole, or blue whole alone), the air's light
    // falls away as it goes up, and by a few dozen px over the ground it is all but gone.
    let columns = 0
    for (let i = Math.floor(image.width * 0.3); i < image.width * 0.7; i += 7) {
      const x = (i + 0.5) * image.scale
      const X = (x - camera.cx) / camera.r
      const rim = camera.cy - camera.r * Math.sqrt(horizonOf(camera.near) ** 2 - X * X)
      const first = Math.floor(rim / image.scale)
      let last = Infinity
      for (let j = first; j >= 0; j--) {
        const o = (j * image.width + i) * 4
        if (!(image.data[o + 3]! > 0)) break
        const green = image.data[o + 1]!
        const blue = image.data[o + 2]!
        assert.ok(blue < 0.9 && green < 0.5, `${width}: the air ${(rim - (j + 0.5) * image.scale).toFixed(0)} px over the ground (${green.toFixed(2)}, ${blue.toFixed(2)})`)
        const up = rim - (j + 0.5) * image.scale
        if (up > 2) {
          assert.ok(blue <= last + 1e-6, `${width}: the air dims going up (${blue.toFixed(3)} over ${last.toFixed(3)})`)
          last = blue
        }
        if (up > 60) assert.ok(blue < 0.08, `${width}: the air ${up.toFixed(0)} px up is near the night (${blue.toFixed(3)})`)
      }
      columns++
    }
    assert.ok(columns > 10)
  }
})
