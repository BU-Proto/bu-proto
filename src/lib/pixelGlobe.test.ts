// npm test: the globe after the landing, from the land under it to the arcs it runs out to the world.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOME_PLACE, WORLD_PLACES } from '../content/places.ts'
import { swellLines } from '../dither-field/shapes.ts'
import { isLand } from './landMask.ts'
import { HOME_TALL } from './pageGround.ts'
import {
  angleBetween,
  ARC,
  arcAt,
  arcPoints,
  BEATS,
  bendInto,
  chipPlaces,
  CHIPS,
  chipsFor,
  discThrough,
  type Disc,
  flightWindows,
  FLIGHTS,
  frontCover,
  type GlobeLayout,
  inViewFrom,
  kmBetween,
  LIMB,
  limbOf,
  type Lines,
  marksOf,
  MORPH,
  MORPH_FRONT,
  MORPH_SCREENS,
  morphPose,
  project,
  riseOf,
  SPIN,
  type Stop,
  STORY_SCREENS,
  storyLook,
  storyPose,
  toVec,
  type Vec,
  viewOf,
  worldStops,
} from './pixelGlobe.ts'

/** A screen like the page's: the globe to rest over the copy. */
function layoutFor(width: number, height: number): GlobeLayout {
  const cell = width < 810 ? 10 : 12
  const r = Math.max(48, Math.min(height * 0.27, width * 0.34))
  return {
    width,
    height,
    cell,
    rest: { cx: width / 2, cy: height * 0.12 + r, r },
  }
}

/** Where a disc's top edge is at a column, or nothing past its sides. */
const edgeAt = (disc: Disc, x: number) => {
  const dx = x - disc.cx
  return Math.abs(dx) < disc.r ? disc.cy - Math.sqrt(disc.r * disc.r - dx * dx) : null
}

/** The swell's red edge as the field draws it on a screen, CSS px down at a column: on a tall screen, a part of its width. */
const swellRed = (width: number, height: number) => (x: number) => swellLines(x / width, width <= height ? HOME_TALL.span : undefined).red * height

const SCREENS: [number, number][] = [
  [1440, 900],
  [2560, 1440],
  [1024, 768],
  [390, 844],
]

/** The stops the globe flies to: home, then the world's cities. */
const STOPS = worldStops()
const CITIES = STOPS.slice(1)

/** b less a in longitude, the short way round. */
const lonStep = (a: number, b: number) => ((((b - a + 180) % 360) + 360) % 360) - 180
const length = (v: Vec) => Math.hypot(v[0], v[1], v[2])

test('the land mask knows land from sea', () => {
  const land: [number, number][] = [
    [-98, 38], // Kansas
    [10, 23], // the Sahara
    [134, -25], // Australia
    [-42, 72], // Greenland
    [0, -85], // Antarctica, down to the pole
    [100, 60], // Siberia
  ]
  const sea: [number, number][] = [
    [-40, 30], // the Atlantic
    [-150, 0], // the Pacific
    [80, -20], // the Indian Ocean
    [0, 89.5], // the pole's ice is sea
  ]
  for (const [lon, lat] of land) assert.equal(isLand(lon, lat), true, `${lon}, ${lat} is land`)
  for (const [lon, lat] of sea) assert.equal(isLand(lon, lat), false, `${lon}, ${lat} is sea`)
  // Longitude wraps; the antimeridian reads the same from either side.
  assert.equal(isLand(-98 + 360, 38), true)
  assert.equal(isLand(180, -17), isLand(-180, -17))
})

test('a place looked at sits in the middle, north up and east right, and the far side out of sight', () => {
  const view = viewOf(HOME_PLACE.at)
  const middle = project(toVec(HOME_PLACE.at), view)
  assert.ok(Math.abs(middle.x) < 1e-9 && Math.abs(middle.y) < 1e-9 && Math.abs(middle.depth - 1) < 1e-9)
  // North is up and east is right.
  assert.ok(project(toVec([-71, 50]), view).y > 0)
  assert.ok(project(toVec([-60, 42]), view).x > 0)
  for (const at of [[-75, 40], [-71.4, 41.8], [-100, 30], [-20, 60]] as const) {
    const p = project(toVec(at), view)
    assert.ok(p.depth > 0, `${at} is on the face`)
    assert.ok(Math.abs(Math.hypot(p.x, p.y) ** 2 + p.depth ** 2 - 1) < 1e-9, `${at} is on the sphere`)
  }
  const across = project(toVec([HOME_PLACE.at[0] + 180, -HOME_PLACE.at[1]]), view)
  assert.ok(Math.abs(across.depth + 1) < 1e-9, 'the far side faces away')
  assert.ok(Math.abs(kmBetween(HOME_PLACE.at, [HOME_PLACE.at[0] + 180, -HOME_PLACE.at[1]]) - Math.PI * 6371) < 1, 'half the world away')
})

test('the stops: home first, then every city once as "City, Country", in the order they come into view', () => {
  assert.deepEqual(STOPS[0], { at: HOME_PLACE.at, name: HOME_PLACE.name, alt: HOME_PLACE.alt })
  assert.equal(CITIES.length, WORLD_PLACES.length)
  assert.deepEqual(CITIES.map((s) => s.name).sort(), WORLD_PLACES.map((p) => `${p.name}, ${p.country}`).sort())
  for (const city of CITIES) assert.equal(city.alt, undefined, `${city.name} has one name`)
  // Each as the globe's turn brings it into view; of those that come together, the nearest first.
  for (let i = 1; i < CITIES.length; i++) {
    const [a, b] = [CITIES[i - 1]!, CITIES[i]!]
    const [seenA, seenB] = [inViewFrom(a.at), inViewFrom(b.at)]
    assert.ok(seenA < seenB || (seenA === seenB && angleBetween(HOME_PLACE.at, a.at) <= angleBetween(HOME_PLACE.at, b.at)), `${a.name} before ${b.name}`)
  }
  // The list's order doesn't matter, and every city of the spread is far from home: none is next door.
  assert.deepEqual(worldStops([...WORLD_PLACES].reverse()), STOPS)
  for (const city of CITIES) assert.ok(kmBetween(HOME_PLACE.at, city.at) > 3000, `${city.name} is across the world`)
  assert.deepEqual(worldStops([]), [STOPS[0]])
})

test('an arc follows the great circle from home to its city, its ends on the pins, lifted like a flight in the middle', () => {
  const home = HOME_PLACE.at
  for (const city of CITIES) {
    const a = toVec(home)
    const b = toVec(city.at)
    const angle = angleBetween(home, city.at)
    // Its ends are on the ground, at the pins.
    for (const [t, end] of [[0, a], [1, b]] as const) {
      const p = arcAt(home, city.at, t)
      assert.ok(Math.hypot(p[0] - end[0], p[1] - end[1], p[2] - end[2]) < 1e-9, `${city.name}: the arc ends on its pin at ${t}`)
    }
    // Every point of it is over the great circle: in the plane through home, the city and the middle of the earth.
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    let before = 1
    for (let t = 0.05; t < 1; t += 0.05) {
      const p = arcAt(home, city.at, t)
      assert.ok(Math.abs(p[0] * n[0]! + p[1] * n[1]! + p[2] * n[2]!) < 1e-9, `${city.name} at ${t.toFixed(2)}: off the great circle`)
      // It rises to the middle and comes down again, never below the ground.
      const up = length(p)
      assert.ok(up > 1, `${city.name} at ${t.toFixed(2)}: on the ground`)
      if (t <= 0.5) assert.ok(up >= before - 1e-12, `${city.name} at ${t.toFixed(2)}: dips on the way up`)
      before = up
    }
    // At its middle it is as high as its length says: a long flight higher than a hop, but never towering.
    const top = length(arcAt(home, city.at, 0.5)) - 1
    assert.ok(Math.abs(top - riseOf(angle)) < 1e-9)
    assert.ok(top >= ARC.least - 1e-9 && top <= ARC.most + 1e-9)
    // Drawn as far as it has been flown, in short straight lines, ending where the traveller is.
    for (const upTo of [0.3, 1]) {
      const points = arcPoints(home, city.at, upTo)
      const last = points.at(-1)!
      const at = arcAt(home, city.at, upTo)
      assert.ok(Math.hypot(last[0] - at[0], last[1] - at[1], last[2] - at[2]) < 1e-12)
      assert.ok(points.length >= ARC.fewest * upTo, `${city.name}: too few lines`)
      for (let k = 1; k < points.length; k++) {
        const [p, q] = [points[k - 1]!, points[k]!]
        const step = Math.acos(Math.min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / length(p) / length(q)))
        assert.ok(step <= (ARC.step * Math.PI) / 180 + 1e-9, `${city.name}: a line spans ${((step * 180) / Math.PI).toFixed(2)}°`)
      }
    }
    assert.deepEqual(arcPoints(home, city.at, 0), [])
  }
  // A longer arc rises higher, up to the most.
  assert.ok(riseOf(0.5) < riseOf(1) && riseOf(10) === ARC.most && riseOf(0.01) === ARC.least)
})

test('the flights: one after another through the legs beat, each landing once its city is in view', () => {
  const windows = flightWindows(STOPS)
  assert.equal(windows.length, CITIES.length)
  assert.ok(windows[0]![0] >= FLIGHTS.from - 1e-9)
  assert.ok(Math.abs(windows.at(-1)![1] - BEATS.legs[1]) < 1e-9, 'the last lands as the beat ends')
  for (const [i, [from, to]] of windows.entries()) {
    const city = CITIES[i]!
    assert.ok(to > from + 0.03, `${city.name} has room to fly`)
    if (i > 0) assert.ok(from >= windows[i - 1]![1] + FLIGHTS.breath - 1e-9, `${city.name} takes off before the last has landed`)
    assert.ok(to >= Math.min(inViewFrom(city.at), BEATS.legs[1]) - 1e-9, `${city.name} lands before it is in view`)
  }
  // Every city of the spread comes into view in the story, so the last lands in view too.
  for (const city of CITIES) assert.ok(inViewFrom(city.at) <= BEATS.legs[1] + 0.01, `${city.name} never comes into view`)
})

test("the story's beats: nothing at its start, everything at its end, and nothing goes back", () => {
  const layout = layoutFor(1440, 900)
  const first = storyPose(layout, 0, STOPS)
  assert.equal(first.copy, 0)
  assert.ok(first.flights.every((f) => f === 0))
  assert.ok(first.shown.every((s) => s === 0))
  const last = storyPose(layout, 1, STOPS)
  assert.ok(last.flights.every((f) => f === 1))
  assert.equal(last.copy, 1)
  assert.ok(last.shown.every((s) => s === 1))
  let before = first
  for (let p = 0.0005; p <= 1; p += 0.0005) {
    const now = storyPose(layout, p, STOPS)
    assert.ok(now.copy >= before.copy && now.lean <= before.lean && now.disc.r <= before.disc.r, 'nothing goes back')
    now.flights.forEach((f, i) => assert.ok(f >= before.flights[i]!, 'a flight goes back'))
    now.shown.forEach((s, i) => assert.ok(s >= before.shown[i]!, 'a pin goes back'))
    // A city's pin comes in only as its flight lands.
    now.flights.forEach((f, i) => assert.ok(now.shown[i + 1]! === 0 || f > 1 - FLIGHTS.land, 'a pin comes in before its flight lands'))
    before = now
  }
})

test('the traveller waits at home, flies each arc in turn, lands as each pin comes in, and is gone after the last', () => {
  const layout = layoutFor(1440, 900)
  const windows = flightWindows(STOPS)
  // Waiting at home with home's pin, before the first.
  const early = storyPose(layout, (BEATS.home[1] + windows[0]![0]) / 2, STOPS)
  assert.deepEqual(early.traveller, { on: -1, t: 0, shown: 1 })
  for (const [i, [from, to]] of windows.entries()) {
    const flying = storyPose(layout, (from + to) / 2, STOPS)
    assert.equal(flying.traveller.on, i)
    assert.ok(flying.traveller.t > 0 && flying.traveller.t < 1 && flying.traveller.shown === 1)
    // Landing, it goes as the pin comes in, the one for the other.
    const landing = storyPose(layout, to - (to - from) * 0.02, STOPS)
    assert.equal(landing.traveller.on, i)
    assert.ok(Math.abs(landing.traveller.shown + landing.shown[i + 1]! - 1) < 1e-9)
    // Then it comes together at home again for the next.
    if (i + 1 < windows.length) {
      const between = storyPose(layout, (to + windows[i + 1]![0]) / 2, STOPS)
      assert.equal(between.traveller.on, -1)
      assert.ok(between.traveller.shown > 0 && between.traveller.shown < 1)
    }
  }
  assert.equal(storyPose(layout, (BEATS.legs[1] + 1) / 2, STOPS).traveller.shown, 0)
})

test('the marks fall on the globe: home under the middle when the view is on it, the arcs from home, the traveller on its arc', () => {
  for (const [w, h] of SCREENS) {
    const layout = layoutFor(w, h)
    const big = storyPose(layout, 0.25, STOPS)
    const marks = marksOf(big, STOPS, viewOf(HOME_PLACE.at))
    assert.equal(marks.pins.length, STOPS.length)
    assert.ok(Math.abs(marks.pins[0]!.x - big.disc.cx) < 1e-6 && Math.abs(marks.pins[0]!.y - big.disc.cy) < 1e-6)
    assert.equal(marks.pins[0]!.seen, true)
    for (const progress of [0.3, 0.6, 0.9]) {
      const pose = storyPose(layout, progress, STOPS)
      const { pins, flown, traveller } = marksOf(pose, STOPS, viewOf(storyLook(STOPS, progress, 0, pose.lean)))
      const { cx, cy, r } = pose.disc
      // Each arc flown so far starts on home's pin, a point out of sight between one arc and the next.
      const arcs = pose.flights.filter((f) => f > 0).length
      assert.ok(arcs > 0, `${w}x${h} at ${progress}: some of the arcs are flown`)
      assert.equal(flown.filter((p) => p.x === 0 && p.y === 0 && !p.seen).length, arcs - 1)
      assert.ok(Math.abs(flown[0]!.x - pins[0]!.x) < 1e-6 && Math.abs(flown[0]!.y - pins[0]!.y) < 1e-6)
      // A landed arc ends on its city's pin.
      const landed = pose.flights.findIndex((f) => f === 1)
      if (landed >= 0) {
        const ends = flown.filter((_, k) => k === flown.length - 1 || (!flown[k + 1]!.seen && flown[k + 1]!.x === 0 && flown[k + 1]!.y === 0))
        const pin = pins[landed + 1]!
        assert.ok(ends.some((p) => Math.hypot(p.x - pin.x, p.y - pin.y) < 1e-6), `${w}x${h} at ${progress}: an arc doesn't end on its pin`)
      }
      assert.ok(Math.hypot(traveller.x - cx, traveller.y - cy) <= r * (1 + ARC.most) + 1e-6, `${w}x${h} at ${progress}: the traveller is close over the globe`)
    }
  }
})

test('the globe settles on home, then turns east with the scroll, never back, and home stays on its face', () => {
  const layout = layoutFor(1440, 900)
  let before = storyLook(STOPS, 0)
  // At the cover the view is east of home, and it turns west to settle over home as home's pin comes in.
  assert.ok(Math.abs(lonStep(HOME_PLACE.at[0], before[0]) - SPIN.into) < 1e-9)
  const settled = storyLook(STOPS, BEATS.home[1])
  assert.ok(Math.abs(lonStep(settled[0], HOME_PLACE.at[0])) < 1e-6 && Math.abs(settled[1] - HOME_PLACE.at[1]) < 1e-6)
  let east = 0
  for (let p = 0.001; p <= 1 + 1e-9; p += 0.001) {
    const now = storyLook(STOPS, p)
    const step = lonStep(before[0], now[0])
    if (p <= BEATS.home[1] + 1e-6) assert.ok(step <= 1e-9, `at ${p.toFixed(3)}: the globe turns away from home ${step}°`)
    else {
      assert.ok(step >= -1e-9, `at ${p.toFixed(3)}: the globe turns back ${step}°`)
      east += step
    }
    before = now
    const pose = storyPose(layout, p, STOPS)
    const home = project(toVec(HOME_PLACE.at), viewOf(storyLook(STOPS, p, 0, pose.lean)))
    assert.ok(home.depth > 0.3, `at ${p.toFixed(3)}: home is at the globe's edge (${home.depth.toFixed(2)})`)
  }
  // From home it turns east across the Atlantic and on, a long way.
  assert.ok(east >= 90, `it turns only ${east}° east`)
  // Past the story's end it turns on the same way.
  assert.ok(lonStep(storyLook(STOPS, 1)[0], storyLook(STOPS, 1, 10)[0]) > 9.99)
})

test('the story hangs the globe from its top: from the cover across the top third, it draws back to rest', () => {
  for (const [w, h] of SCREENS) {
    const layout = layoutFor(w, h)
    const { rest } = layout
    const first = storyPose(layout, 0, STOPS)
    assert.deepEqual(first.disc, limbOf(w, h))
    assert.equal(first.lean, LIMB.lean)
    const last = storyPose(layout, 1, STOPS)
    assert.ok(Math.abs(last.disc.r - rest.r) < 1e-6 && Math.abs(last.disc.cx - rest.cx) < 1e-6 && Math.abs(last.disc.cy - rest.cy) < 1e-6)
    assert.equal(last.lean, 0)
    // Its top edge, which the eye follows, never jumps, and nor does its size.
    let before = first
    for (let p = 0.0005; p <= 1; p += 0.0005) {
      const now = storyPose(layout, p, STOPS)
      const moved = Math.hypot(now.disc.cx - before.disc.cx, now.disc.cy - now.disc.r - (before.disc.cy - before.disc.r))
      const grew = now.disc.r / before.disc.r
      assert.ok(moved < 8, `${w}x${h} at ${p.toFixed(4)}: the top jumps ${moved}px`)
      assert.ok(grew < 1.05 && grew > 1 / 1.05, `${w}x${h} at ${p.toFixed(4)}: the size jumps ×${grew}`)
      assert.ok(Math.abs(now.lean - before.lean) < 1, `${w}x${h} at ${p.toFixed(4)}: the lean jumps`)
      before = now
    }
    // At the cover, its edge lies across the top third, and it runs off both sides and the bottom.
    for (const p of [0, BEATS.zoom[0]]) {
      const { cx, cy, r } = storyPose(layout, p, STOPS).disc
      assert.ok(cy - r > h * 0.15 && cy - r < h * 0.4, `${w}x${h}: the edge is at ${Math.round(cy - r)}`)
      assert.ok(cx - r < 0 && cx + r > w && cy + r > h, `${w}x${h}: the face fills the screen below the edge`)
    }
  }
})

test('leaning the view moves the middle south by as much, and nothing else', () => {
  for (const p of [0, 0.2, 0.25, 0.5, 0.9]) {
    const [upright, level] = storyLook(STOPS, p, 0, 0)
    const [lon, lat] = storyLook(STOPS, p, 0, 30)
    assert.equal(lon, upright)
    assert.ok(Math.abs(lat - (level - 30)) < 1e-9)
  }
})

test('every city lands well on the globe and on the screen, and home is on the screen from the moment its pin is in', () => {
  for (const [w, h] of [...SCREENS, [1288, 803] as [number, number]]) {
    const layout = layoutFor(w, h)
    const at = (p: number, stop: Stop) => {
      const pose = storyPose(layout, p, STOPS)
      const q = project(toVec(stop.at), viewOf(storyLook(STOPS, p, 0, pose.lean)))
      return { x: pose.disc.cx + q.x * pose.disc.r, y: pose.disc.cy - q.y * pose.disc.r, depth: q.depth }
    }
    for (const [i, [, landed]] of flightWindows(STOPS).entries()) {
      const city = CITIES[i]!
      const { x, y, depth } = at(landed, city)
      const where = `${w}x${h}: ${city.name} lands at ${Math.round(x)},${Math.round(y)}`
      assert.ok(depth > 0.2, `${where}, at the globe's edge (${depth.toFixed(2)})`)
      assert.ok(x > 0 && x < w && y > 0 && y < h, `${where}, off the screen`)
    }
    for (let p = BEATS.home[0]; p <= 1 + 1e-9; p += 0.005) {
      const { x, y } = at(p, STOPS[0]!)
      assert.ok(x > 0 && x < w && y > 0 && y < h, `${w}x${h} at ${p.toFixed(3)}: home is off the screen at ${Math.round(x)},${Math.round(y)}`)
    }
  }
})

test('chips sit by their pins, never over a pin, the ring or each other, and stay in their band of the screen', () => {
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, pad: number) =>
    a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
  const disc = { cx: 720, cy: 400, r: 240 }
  const sizes = [
    { w: 120, h: 40 },
    { w: 150, h: 40 },
    { w: 140, h: 40 },
    { w: 130, h: 40 },
  ]
  // Pins crowded together, a traveller over them, and pins near the edges, with and without a band.
  const cases = [
    { pins: [{ x: 825, y: 370 }, { x: 822, y: 376 }, { x: 812, y: 392 }, { x: 640, y: 420 }], traveller: { x: 810, y: 360, size: 16 }, top: 0, bottom: 900 },
    { pins: [{ x: 1430, y: 100 }, { x: 10, y: 690 }, { x: 720, y: 400 }, { x: 724, y: 404 }], traveller: null, top: 0, bottom: 900 },
    { pins: [{ x: 825, y: 120 }, { x: 600, y: 650 }, { x: 720, y: 400 }, { x: 900, y: 600 }], traveller: null, top: 90, bottom: 680 },
  ]
  for (const { pins, traveller, top, bottom } of cases) {
    const points = pins.map((p) => ({ ...p, seen: true }))
    const places = chipPlaces({ width: 1440, height: 900, disc, cell: 12, grain: 1.5, pins: points, shown: [1, 1, 1, 1], sizes, traveller, top, bottom })
    const on = places.filter((c) => c.on)
    assert.ok(on.length >= 3, 'room is found for most of them')
    for (const [i, c] of places.entries()) {
      if (!c.on) continue
      assert.ok(c.x >= CHIPS.margin && c.y >= top + CHIPS.margin && c.x + c.w <= 1440 - CHIPS.margin && c.y + c.h <= bottom - CHIPS.margin, `chip ${i} is out of its band`)
      for (const p of points) assert.ok(!overlap(c, { x: p.x - 6, y: p.y - 6, w: 12, h: 12 }, 0), `chip ${i} covers a pin`)
      if (traveller) {
        const ring = 2 * 1.5 + CHIPS.ring * 1.5
        assert.ok(!overlap(c, { x: traveller.x - ring, y: traveller.y - ring, w: traveller.size + ring * 2, h: traveller.size + ring * 2 }, 0), `chip ${i} covers the ring`)
      }
      for (const [k, d] of places.entries()) if (k !== i && d.on) assert.ok(!overlap(c, d, CHIPS.apart - 1e-6), `chips ${i} and ${k} are too close`)
      // A chip pushed off its pin has a leader back to it.
      if (c.leader) assert.ok(c.fromX === pins[i]!.x && c.fromY === pins[i]!.y)
    }
  }
  // A pin out of sight, not yet in, off the screen or outside the band has no chip.
  const hidden = chipPlaces({ width: 1440, height: 900, disc, cell: 12, grain: 1.5, pins: [{ x: 700, y: 400, seen: false }, { x: 760, y: 400, seen: true }], shown: [1, 0], sizes })
  assert.ok(!hidden[0]!.on && !hidden[1]!.on)
  const outside = chipPlaces({ width: 1440, height: 900, disc, cell: 12, grain: 1.5, pins: [{ x: 1500, y: 400, seen: true }, { x: 700, y: 820, seen: true }], shown: [1, 1], sizes, bottom: 760 })
  assert.ok(!outside[0]!.on && !outside[1]!.on)
})

test("home's chip and the last cities landed show theirs: three on a wide screen, one on a phone", () => {
  assert.deepEqual(chipsFor(1440, [1, 0, 0, 0, 0]), [true, false, false, false, false])
  assert.deepEqual(chipsFor(1440, [1, 1, 1, 0.3, 0]), [true, true, true, false, false])
  assert.deepEqual(chipsFor(1440, [1, 1, 1, 1, 1]), [true, false, true, true, true])
  assert.deepEqual(chipsFor(390, [1, 1, 1, 0.6, 0]), [true, false, false, true, false])
  assert.deepEqual(chipsFor(390, [0, 0, 0]), [true, false, false])
})

/**
 * The page as it is laid out on a screen, as measured on the page: the globe's rest between the top
 * bar and the copy, as PixelHero sets it, and the band the chips keep to. The copy sets in two
 * columns on a laptop and in one, taller, on a phone.
 */
function pageFor(width: number, height: number) {
  const top = width < 810 ? 76 : 93
  const copy = width < 810 ? 287 : 218
  const storyTop = height - copy
  const room = storyTop - 32 - top
  const r = Math.max(48, Math.min(height * 0.27, width * 0.34, room / 2))
  const layout: GlobeLayout = { width, height, cell: width < 810 ? 10 : 12, rest: { cx: width / 2, cy: top + Math.max(room, r * 2) / 2, r } }
  return { layout, top, bottom: storyTop }
}

/** A chip's size for its names, CSS px: 13px type, padded 10px a side, in a 1.5px edge. */
const chipSize = (stop: Stop) => ({ w: Math.ceil(Math.max(stop.name.length, stop.alt?.length ?? 0) * 7.4 + 23), h: 29 })

test('through the whole story the chips never cover each other, a pin or the copy, on a laptop and on a phone', () => {
  for (const [w, h] of [[1288, 803], [390, 844]] as const) {
    const { layout, top, bottom } = pageFor(w, h)
    const sizes = STOPS.map(chipSize)
    let most = 0
    for (let p = 0; p <= 1 + 1e-9; p += 0.0025) {
      const pose = storyPose(layout, p, STOPS)
      const { pins, traveller } = marksOf(pose, STOPS, viewOf(storyLook(STOPS, p, 0, pose.lean)))
      const shown = pose.shown.map((s) => (s >= 0.5 ? 1 : 0))
      const size = layout.cell * 2
      const flying = traveller.seen && pose.traveller.shown > 0 ? { x: traveller.x - size / 2, y: traveller.y - size, size } : null
      const places = chipPlaces({ width: w, height: h, disc: pose.disc, cell: layout.cell, grain: 1.5, pins, shown, sizes, traveller: flying, only: chipsFor(w, shown), top, bottom })
      const on = places.filter((c) => c.on)
      most = Math.max(most, on.length)
      assert.ok(on.length <= (w < CHIPS.narrow ? 2 : CHIPS.recent + 1), `${w}x${h} at ${p.toFixed(4)}: ${on.length} chips`)
      for (const [i, c] of places.entries()) {
        if (!c.on) continue
        const where = `${w}x${h} at ${p.toFixed(4)}: ${STOPS[i]!.name}`
        assert.ok(c.x >= 0 && c.x + c.w <= w && c.y >= top && c.y + c.h <= bottom, `${where} is off the screen or over the copy`)
        for (const [k, d] of places.entries()) if (k !== i && d.on) assert.ok(!(c.x < d.x + d.w && d.x < c.x + c.w && c.y < d.y + d.h && d.y < c.y + c.h), `${where} covers ${STOPS[k]!.name}`)
        for (const [k, pin] of pins.entries())
          if (pin.seen && shown[k]) assert.ok(!(c.x < pin.x + 6 && pin.x - 6 < c.x + c.w && c.y < pin.y + 6 && pin.y - 6 < c.y + c.h), `${where} covers ${STOPS[k]!.name}'s pin`)
      }
    }
    // And the names are there to read: home's and a city's at once, at least.
    assert.ok(most >= 2, `${w}x${h}: at most ${most} chips at once`)
  }
})

test('the morph is a screen of scroll, and its parts come in order', () => {
  assert.ok(MORPH_SCREENS >= 0.8 && MORPH_SCREENS <= 1.2, `the morph takes ${MORPH_SCREENS} screens`)
  assert.ok(STORY_SCREENS > 0)
  for (const [name, [from, to]] of Object.entries(MORPH)) assert.ok(from >= 0 && from < to && to <= 1, `${name} is in the morph`)
  // The line along the foot is gone before much of the light has gone over, and the swell's lines
  // are on the planet's before half of it has.
  assert.ok(MORPH.caption[1] <= MORPH.bend[1])
  assert.ok(MORPH.bend[1] < (MORPH.mix[0] + MORPH.mix[1]) / 2)
  // The planet has settled before the last of the light goes over to it, so it goes over onto it still.
  assert.ok(MORPH.settle[1] < MORPH.mix[1])
  // Every cell is the planet's by the end, so the hand-off to the story changes nothing.
  assert.ok(MORPH.mix[1] <= 1)
})

test("the disc through three points of a line is the circle through them, and a line that doesn't rise is a flat disc", () => {
  const circle = { cx: 600, cy: 3000, r: 2600 }
  const disc = discThrough(1200, 800, (x) => edgeAt(circle, x)!)
  assert.ok(Math.abs(disc.cx - circle.cx) < 1e-6 && Math.abs(disc.cy - circle.cy) < 1e-6 && Math.abs(disc.r - circle.r) < 1e-6)
  for (const line of [() => 400, (x: number) => 300 + x * 0.1, (x: number) => 200 + ((x - 600) / 600) ** 2 * -100]) {
    const flat = discThrough(1200, 800, line)
    assert.ok(Math.abs(edgeAt(flat, 600)! - line(600)) < 1e-6, 'its top is on the line at the middle')
    assert.equal(flat.r, 12 * 1200)
  }
})

test("the morph starts on the swell's own edge and settles on the cover, hung from its top", () => {
  for (const [w, h] of SCREENS) {
    const layout = layoutFor(w, h)
    const red = swellRed(w, h)
    const start = discThrough(w, h, red)
    // The swell's red edge rises to a crest, so its disc is a real one: a gentle arc across the
    // whole screen, its top about the middle of the screen.
    assert.ok(start.r > w / 2 && start.cy > h, `${w}x${h}: the swell's disc is ${Math.round(start.r)} across`)
    assert.ok(start.cy - start.r > h * 0.3 && start.cy - start.r < h * 0.6, `${w}x${h}: its top is at ${Math.round(start.cy - start.r)}`)
    for (const x of [0.1, 0.5, 0.9]) assert.ok(Math.abs(edgeAt(start, w * x)! - red(w * x)) < 1e-6, `${w}x${h}: the disc meets the edge at ${x}`)
    const first = morphPose(layout, 0, start)
    assert.deepEqual(first.disc, start)
    assert.deepEqual([first.bend, first.mix, first.caption], [0, 0, 0])
    const last = morphPose(layout, 1, start)
    const cover = limbOf(w, h)
    assert.ok(Math.abs(last.disc.cx - cover.cx) < 1e-6 && Math.abs(last.disc.cy - cover.cy) < 1e-6 && Math.abs(last.disc.r - cover.r) < 1e-6)
    assert.deepEqual([last.bend, last.mix, last.caption], [1, 1, 1])
    // Each part only goes on, and the edge the eye follows never jumps.
    let before = first
    for (let t = 0.001; t <= 1 + 1e-9; t += 0.001) {
      const now = morphPose(layout, t, start)
      assert.ok(now.bend >= before.bend && now.mix >= before.mix && now.caption >= before.caption, `${w}x${h} at ${t.toFixed(3)}: something goes back`)
      const moved = Math.abs(now.disc.cy - now.disc.r - (before.disc.cy - before.disc.r))
      assert.ok(moved < h * 0.004, `${w}x${h} at ${t.toFixed(3)}: the top jumps ${moved}px`)
      assert.ok(now.disc.r / before.disc.r > 0.99, `${w}x${h} at ${t.toFixed(3)}: the size jumps`)
      before = now
    }
  }
})

test("the bend pulls the swell's lines onto the planet's, keeping the crest under the red and both on the screen", () => {
  const swell: Lines[] = [
    { red: 400, crest: 540 },
    { red: 360, crest: 470 },
    { red: 10, crest: 11 },
  ]
  const planet: Lines[] = [
    { red: 420, crest: 500 },
    { red: 240, crest: 330 },
    { red: -40, crest: 900 },
  ]
  const height = 800
  const none = bendInto(new Float32Array(12), swell, planet, 0, height)
  const whole = bendInto(new Float32Array(12), swell, planet, 1, height)
  for (const k of [0, 1]) {
    // At rest the drawn lines are the swell's own; bent the whole way, the planet's.
    assert.deepEqual([none[k * 4], none[k * 4 + 1], none[k * 4 + 2], none[k * 4 + 3]], [swell[k]!.red, swell[k]!.red, swell[k]!.crest, swell[k]!.crest])
    assert.deepEqual([whole[k * 4], whole[k * 4 + 1], whole[k * 4 + 2], whole[k * 4 + 3]], [swell[k]!.red, planet[k]!.red, swell[k]!.crest, planet[k]!.crest])
  }
  // Off the screen or folded over, they are kept on it, the crest at least 2px under the red.
  for (const out of [none, whole]) {
    assert.ok(out[8]! >= 2 && out[9]! >= 2 && out[11]! <= height - 2)
    assert.ok(out[10]! >= out[8]! + 2 && out[11]! >= out[9]! + 2)
  }
  const half = bendInto(new Float32Array(12), swell, planet, 0.5, height)
  assert.equal(half[5], 300)
  assert.equal(half[7], 400)
})

test("without the field, the planet comes in from its red edge down behind a front, each sample once and in the matrix's order", () => {
  const disc = { cx: 400, cy: 1400, r: 1000 }
  const height = 800
  const scale = 4
  const across = 200
  const down = 200
  const planet = () => {
    const data = new Float32Array(across * down * 4)
    for (let k = 0; k < across * down; k++) {
      const y = (Math.floor(k / across) + 0.5) * scale
      const x = ((k % across) + 0.5) * scale
      const top = edgeAt(disc, x) ?? Infinity
      // Light everywhere; the face whole, the air's haze over it a part cover.
      data.set([0.9, 0.5, 0.8, y >= top ? 1 : y >= top - 40 ? 0.4 : 0], k * 4)
    }
    return { width: across, height: down, data, x: 0, y: 0, scale }
  }
  const front = { width: 0, height: 0, data: new Float32Array(across * down * 4), x: 0, y: 0, scale: 1 }
  const whole = planet()
  let passed = new Set<number>()
  for (const mix of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
    const image = planet()
    frontCover(image, mix, disc, height, front)
    assert.deepEqual([front.width, front.height, front.x, front.y, front.scale], [across, down, 0, 0, scale])
    const now = new Set<number>()
    for (let k = 0; k < across * down; k++) {
      const own = whole.data[k * 4 + 3]!
      const kept = image.data[k * 4 + 3]!
      const share = front.data[k * 4 + 3]!
      // A sample is passed (its own cover), passing (in the front, its light whole), or not yet reached.
      assert.ok(kept === 0 || share === 0, `${mix}: a sample in both`)
      if (own < 1) assert.ok(share === 0 && kept <= own, `${mix}: the haze keeps its own picking`)
      if (share > 0) {
        assert.ok(share < 1 && own === 1)
        assert.deepEqual([...front.data.subarray(k * 4, k * 4 + 3)], [...whole.data.subarray(k * 4, k * 4 + 3)])
      }
      if (own === 1 && kept === 1) now.add(k)
    }
    if (mix === 0) assert.equal(now.size + front.data.filter((v, i) => i % 4 === 3 && v > 0).length, 0, 'nothing at 0')
    if (mix === 1) assert.deepEqual([...image.data], [...whole.data], 'all of it at 1')
    // What the front has passed it never gives back, and it passes the top of the face first.
    for (const k of passed) assert.ok(now.has(k), `${mix}: a sample goes back`)
    passed = now
  }
  // Halfway, the top of the face has come in and its foot hasn't been reached.
  const half = planet()
  frontCover(half, 0.5, disc, height, front)
  const at = (x: number, y: number) => (Math.floor(y / scale) * across + Math.floor(x / scale)) * 4 + 3
  assert.equal(half.data[at(400, 404)], 1)
  assert.equal(half.data[at(400, 796)]! + front.data[at(400, 796)]!, 0)
  // The front is soft over its share of the screen and no more.
  assert.ok(MORPH_FRONT > 0 && MORPH_FRONT < 0.5)
})
