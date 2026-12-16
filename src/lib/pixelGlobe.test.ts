// npm test: the globe after the landing, from the land under it to the route it flies.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOME_PLACE, placeOf } from '../content/places.ts'
import { isLand } from './landMask.ts'
import {
  BEATS,
  chipPlaces,
  CHIPS,
  chipsFor,
  type GlobeLayout,
  kmBetween,
  marksOf,
  MAX_STOPS,
  middleOf,
  NEAR_KM,
  planStops,
  project,
  SPIN,
  storyLook,
  storyPose,
  toVec,
  type Trip,
  viewOf,
} from './pixelGlobe.ts'

const TODAY = '2026-12-13'

/** A screen like the page's: the tile landed after the name, the globe to rest over the copy. */
function layoutFor(width: number, height: number): GlobeLayout {
  const cell = width < 810 ? 10 : 12
  const size = Math.round(Math.min(width, height) * 0.08)
  const r = Math.max(48, Math.min(height * 0.27, width * 0.34))
  return {
    width,
    height,
    cell,
    slot: { x: width * 0.62, y: height * 0.4, size },
    rest: { cx: width / 2, cy: height * 0.12 + r, r },
  }
}

const SCREENS: [number, number][] = [
  [1440, 900],
  [2560, 1440],
  [1024, 768],
  [390, 844],
]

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

test('places read their locations whatever the case or a trailing country', () => {
  assert.deepEqual(placeOf('Providence, RI'), placeOf('providence,  ri, USA'))
  assert.ok(placeOf('  Philadelphia, PA '))
  assert.equal(placeOf('Online'), null)
  assert.equal(placeOf('Somewhere, ZZ'), null)
})

test('the route: home first, then each place once at its soonest, nearest first', () => {
  const trips: Trip[] = [
    { name: 'Gone', starts: '2026-11-01', location: 'New Haven, CT' },
    { name: 'Remote', starts: '2027-01-10', location: 'Providence, RI', mode: 'online' },
    { name: 'Lost', starts: '2027-01-10', location: 'A barn somewhere' },
    { name: 'Next door', starts: '2027-01-10', location: 'Cambridge, MA' },
    { name: 'Philly', starts: '2027-03-01', location: 'Philadelphia, PA', placeholder: true },
    { name: 'Later in Providence', starts: '2027-02-20', location: 'Providence, RI' },
    { name: 'Providence', starts: '2027-01-15', location: 'Providence, RI' },
  ]
  const stops = planStops(trips, TODAY)
  assert.deepEqual(
    stops.map((s) => s.name),
    [HOME_PLACE.name, 'Providence', 'Philly'],
  )
  assert.deepEqual(
    stops.map((s) => s.sample),
    [false, false, true],
  )
  assert.equal(stops[1]!.alt, 'Providence, RI')
  assert.ok(kmBetween(placeOf('Cambridge, MA')!, HOME_PLACE.at) < NEAR_KM, 'Cambridge counts as home')
  assert.deepEqual(planStops([], TODAY), [{ at: HOME_PLACE.at, name: HOME_PLACE.name, alt: HOME_PLACE.alt, sample: false }])
})

test('past the most stops, the route keeps the nearest, the middle and the farthest', () => {
  const at = ['Providence, RI', 'New York, NY', 'Philadelphia, PA', 'Pittsburgh, PA', 'London, UK']
  const trips: Trip[] = at.map((location, i) => ({ name: location, starts: `2027-0${i + 1}-01`, location }))
  const stops = planStops(trips.reverse(), TODAY)
  assert.equal(stops.length, MAX_STOPS + 1)
  assert.deepEqual(
    stops.slice(1).map((s) => s.name),
    ['Providence, RI', 'Philadelphia, PA', 'London, UK'],
  )
})

test("the story's beats: nothing at its start, everything at its end, and nothing goes back", () => {
  const layout = layoutFor(1440, 900)
  const first = storyPose(layout, 0, 2)
  assert.equal(first.fade, 0)
  assert.equal(first.copy, 0)
  assert.equal(first.route, 0)
  assert.deepEqual(first.shown, [0, 0, 0])
  const last = storyPose(layout, 1, 2)
  assert.equal(last.route, 2)
  assert.equal(last.copy, 1)
  assert.deepEqual(last.shown, [1, 1, 1])
  let before = first
  for (let p = 0.0005; p <= 1; p += 0.0005) {
    const now = storyPose(layout, p, 2)
    assert.ok(now.route >= before.route && now.copy >= before.copy && now.fade >= before.fade && now.turn >= before.turn, 'nothing goes back')
    before = now
  }
})

test('the marks fall on the globe: home under the middle when the view is on it, the traveller over the route', () => {
  const stops = planStops(
    [
      { name: 'Providence', starts: '2027-01-15', location: 'Providence, RI' },
      { name: 'Stanford', starts: '2027-02-15', location: 'Stanford, CA' },
    ],
    TODAY,
  )
  for (const [w, h] of SCREENS) {
    const layout = layoutFor(w, h)
    const big = storyPose(layout, 0.25, stops.length - 1)
    const marks = marksOf(big, stops, viewOf(HOME_PLACE.at))
    assert.equal(marks.pins.length, stops.length)
    assert.ok(Math.abs(marks.pins[0]!.x - big.disc.cx) < 1e-6 && Math.abs(marks.pins[0]!.y - big.disc.cy) < 1e-6)
    assert.equal(marks.pins[0]!.seen, true)
    for (const progress of [0.3, 0.6, 0.9]) {
      const pose = storyPose(layout, progress, stops.length - 1)
      const { traveller, shadow, flown } = marksOf(pose, stops, viewOf(storyLook(stops, progress, pose.route, 0, pose.lean)))
      const { cx, cy, r } = pose.disc
      assert.ok(Math.hypot(shadow.x - cx, shadow.y - cy) <= r + 1e-6, `${w}x${h} at ${progress}: the shadow is on the globe`)
      assert.ok(Math.hypot(traveller.x - cx, traveller.y - cy) <= r * 1.2, `${w}x${h} at ${progress}: the traveller is close over it`)
      assert.ok(flown.length > 0, 'some of the route is flown')
    }
  }
})

/** Routes the globe might fly: the real one, west; one far west; one east; one both ways. */
const ROUTES: Record<string, Trip[]> = {
  west: [
    { name: 'Hack@Brown', starts: '2027-01-24', location: 'Providence, RI' },
    { name: 'PennApps', starts: '2027-02-10', location: 'Philadelphia, PA' },
    { name: 'TreeHacks', starts: '2027-02-14', location: 'Stanford, CA' },
  ],
  far: [{ name: 'Far', starts: '2027-01-24', location: 'Seattle, WA' }],
  east: [{ name: 'Over the sea', starts: '2027-01-24', location: 'London, UK' }],
  both: [
    { name: 'South', starts: '2027-01-24', location: 'Atlanta, GA' },
    { name: 'East', starts: '2027-02-10', location: 'London, UK' },
    { name: 'West', starts: '2027-03-10', location: 'Vancouver, BC' },
  ],
}

/** b less a in longitude, the short way round. */
const lonStep = (a: number, b: number) => ((((b - a + 180) % 360) + 360) % 360) - 180

test("the route's middle is halfway across its longitudes and its latitudes", () => {
  const [lon, lat] = middleOf(planStops(ROUTES.west!, TODAY))
  assert.ok(Math.abs(lon - (HOME_PLACE.at[0] + placeOf('Stanford, CA')![0]) / 2) < 1e-9)
  assert.ok(Math.abs(lat - (HOME_PLACE.at[1] + placeOf('Stanford, CA')![1]) / 2) < 1e-9)
  const both = middleOf(planStops(ROUTES.both!, TODAY))
  assert.ok(Math.abs(both[0] - (placeOf('London, UK')![0] + placeOf('Vancouver, BC')![0]) / 2) < 1e-9)
  assert.deepEqual(middleOf(planStops([], TODAY)), HOME_PLACE.at)
})

test('the globe turns with the scroll, the way the route goes, a long way and never back', () => {
  for (const [name, way] of [['west', -1], ['far', -1], ['east', 1]] as const) {
    const stops = planStops(ROUTES[name]!, TODAY)
    const layout = layoutFor(1440, 900)
    let before = storyLook(stops, 0, 0)
    let turned = 0
    for (let p = 0.001; p <= 1 + 1e-9; p += 0.001) {
      const now = storyLook(stops, p, storyPose(layout, p, stops.length - 1).route)
      const step = lonStep(before[0], now[0])
      assert.ok(step * way >= -1e-9, `${name} at ${p.toFixed(3)}: the globe turns back ${step}°`)
      turned += step
      before = now
    }
    // It spins in as it grows, then keeps on turning to the end.
    assert.ok(Math.abs(turned) >= SPIN.into + 50, `${name}: it turns only ${turned}°`)
    // Home is under the middle once the globe has grown, the view not leaning.
    const home = storyLook(stops, BEATS.home[1], 0)
    assert.ok(Math.abs(lonStep(home[0], HOME_PLACE.at[0])) < 1e-6 && Math.abs(home[1] - HOME_PLACE.at[1]) < 1e-6)
  }
})

test('the story hangs the globe from its top: it swells to lie across the top third, then draws back to rest', () => {
  for (const [w, h] of SCREENS) {
    const layout = layoutFor(w, h)
    const { slot, rest } = layout
    const first = storyPose(layout, 0, 2)
    assert.deepEqual(first.disc, { cx: slot.x + slot.size / 2, cy: slot.y + slot.size / 2, r: slot.size / 2 })
    assert.equal(first.lean, 0)
    const last = storyPose(layout, 1, 2)
    assert.ok(Math.abs(last.disc.r - rest.r) < 1e-6 && Math.abs(last.disc.cx - rest.cx) < 1e-6 && Math.abs(last.disc.cy - rest.cy) < 1e-6)
    assert.equal(last.lean, 0)
    // Its top edge, which the eye follows, never jumps, and nor does its size.
    let before = first
    for (let p = 0.0005; p <= 1; p += 0.0005) {
      const now = storyPose(layout, p, 2)
      const moved = Math.hypot(now.disc.cx - before.disc.cx, now.disc.cy - now.disc.r - (before.disc.cy - before.disc.r))
      const grew = now.disc.r / before.disc.r
      assert.ok(moved < 8, `${w}x${h} at ${p.toFixed(4)}: the top jumps ${moved}px`)
      assert.ok(grew < 1.05 && grew > 1 / 1.05, `${w}x${h} at ${p.toFixed(4)}: the size jumps ×${grew}`)
      assert.ok(Math.abs(now.lean - before.lean) < 1, `${w}x${h} at ${p.toFixed(4)}: the lean jumps`)
      before = now
    }
    // Grown, its edge lies across the top third, and it runs off both sides and the bottom.
    for (const p of [BEATS.grow[1], BEATS.zoom[0]]) {
      const { cx, cy, r } = storyPose(layout, p, 2).disc
      assert.ok(cy - r > h * 0.15 && cy - r < h * 0.4, `${w}x${h}: the edge is at ${Math.round(cy - r)}`)
      assert.ok(cx - r < 0 && cx + r > w && cy + r > h, `${w}x${h}: the face fills the screen below the edge`)
    }
  }
})

test('leaning the view moves the middle south by as much, and nothing else', () => {
  const stops = planStops(ROUTES.west!, TODAY)
  for (const p of [0, 0.2, 0.25, 0.5, 0.9]) {
    const route = storyPose(layoutFor(1440, 900), p, stops.length - 1).route
    const [upright, level] = storyLook(stops, p, route, 0, 0)
    const [lon, lat] = storyLook(stops, p, route, 0, 30)
    assert.equal(lon, upright)
    assert.ok(Math.abs(lat - (level - 30)) < 1e-9)
  }
})

test('in the story every place shown is well on the globe and on the screen, the cover included', () => {
  for (const [name, trips] of Object.entries(ROUTES))
    for (const [w, h] of SCREENS) {
      const layout = layoutFor(w, h)
      const stops = planStops(trips, TODAY)
      for (let p = 0; p <= 1 + 1e-9; p += 0.005) {
        const pose = storyPose(layout, p, stops.length - 1)
        const view = viewOf(storyLook(stops, p, pose.route, 0, pose.lean))
        stops.forEach((stop, i) => {
          if (pose.shown[i]! <= 0) return
          const q = project(toVec(stop.at), view)
          const x = pose.disc.cx + q.x * pose.disc.r
          const y = pose.disc.cy - q.y * pose.disc.r
          const where = `${name} ${w}x${h} at ${p.toFixed(3)}: ${stop.name}`
          assert.ok(q.depth > 0.5, `${where} is at the globe's edge (${q.depth.toFixed(2)})`)
          assert.ok(x > 0 && x < w && y > 0 && y < h, `${where} is off the screen at ${Math.round(x)},${Math.round(y)}`)
        })
      }
    }
})

test('chips sit by their pins, never over a pin, the ring or each other, and stay on the screen', () => {
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, pad: number) =>
    a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
  const disc = { cx: 720, cy: 400, r: 240 }
  const sizes = [
    { w: 120, h: 40 },
    { w: 150, h: 40 },
    { w: 140, h: 40 },
    { w: 130, h: 40 },
  ]
  // Pins crowded together, as the east coast is at rest, a traveller over them, and pins near the edges.
  const cases = [
    { pins: [{ x: 825, y: 370 }, { x: 822, y: 376 }, { x: 812, y: 392 }, { x: 640, y: 420 }], traveller: { x: 810, y: 360, size: 16 } },
    { pins: [{ x: 1430, y: 10 }, { x: 10, y: 890 }, { x: 720, y: 400 }, { x: 724, y: 404 }], traveller: null },
  ]
  for (const { pins, traveller } of cases) {
    const points = pins.map((p) => ({ ...p, seen: true }))
    const places = chipPlaces({ width: 1440, height: 900, disc, cell: 12, grain: 1.5, pins: points, shown: [1, 1, 1, 1], sizes, traveller })
    const on = places.filter((c) => c.on)
    assert.ok(on.length >= 3, 'room is found for most of them')
    for (const [i, c] of places.entries()) {
      if (!c.on) continue
      assert.ok(c.x >= CHIPS.margin && c.y >= CHIPS.margin && c.x + c.w <= 1440 - CHIPS.margin && c.y + c.h <= 900 - CHIPS.margin, `chip ${i} is off the screen`)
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
  // A pin out of sight or not yet in has no chip.
  const hidden = chipPlaces({ width: 1440, height: 900, disc, cell: 12, grain: 1.5, pins: [{ x: 700, y: 400, seen: false }, { x: 760, y: 400, seen: true }], shown: [1, 0], sizes })
  assert.ok(!hidden[0]!.on && !hidden[1]!.on)
})

test('on a narrow screen only home and the leg flying show their chips', () => {
  assert.deepEqual(chipsFor(1440, 1.5, 4), [true, true, true, true])
  assert.deepEqual(chipsFor(390, 0.4, 4), [true, true, false, false])
  assert.deepEqual(chipsFor(390, 1.5, 4), [true, false, true, false])
  assert.deepEqual(chipsFor(390, 3, 4), [true, false, false, true])
})
