// npm test: the globe after the landing, from the land under it to the route it flies.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOME_PLACE, placeOf } from '../content/places.ts'
import { isLand } from './landMask.ts'
import {
  BEATS,
  cloudAt,
  coverOf,
  frameOf,
  type GlobeLayout,
  globePose,
  gridOf,
  kmBetween,
  lookAt,
  MAX_STOPS,
  middleOf,
  NEAR_KM,
  planStops,
  project,
  seamHeight,
  seamPaint,
  SEAM_ROWS,
  SPIN,
  toVec,
  type Trip,
  unproject,
  viewOf,
} from './pixelGlobe.ts'
import { tileTurned } from './pixelHero.ts'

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

test('clouds wrap round the globe without a seam', () => {
  for (let lat = -80; lat <= 80; lat += 5) assert.equal(cloudAt(-180, lat), cloudAt(180, lat), `at ${lat}`)
  let some = 0
  for (let lon = -180; lon < 180; lon += 3) for (let lat = -60; lat <= 60; lat += 3) some += cloudAt(lon, lat) > 0 ? 1 : 0
  assert.ok(some > 0, 'there is some cloud')
})

test('a place looked at sits in the middle, and a point on the face finds its place again', () => {
  const view = viewOf(HOME_PLACE.at)
  const middle = project(toVec(HOME_PLACE.at), view)
  assert.ok(Math.abs(middle.x) < 1e-9 && Math.abs(middle.y) < 1e-9 && Math.abs(middle.depth - 1) < 1e-9)
  // North is up and east is right.
  assert.ok(project(toVec([-71, 50]), view).y > 0)
  assert.ok(project(toVec([-60, 42]), view).x > 0)
  for (const at of [[-75, 40], [-71.4, 41.8], [-100, 30], [-20, 60]] as const) {
    const p = project(toVec(at), view)
    assert.ok(p.depth > 0)
    const back = unproject(p.x, p.y, view)
    assert.ok(back, `${at} is on the face`)
    assert.ok(kmBetween(back, at) < 0.01, `${at} comes back as ${back}`)
  }
  assert.equal(unproject(0.8, 0.8, view), null, 'off the face is nowhere')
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

test('the cover disc reaches past every corner of the screen', () => {
  for (const [w, h] of SCREENS) {
    const { cx, cy, r } = coverOf(w, h)
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) assert.ok(Math.hypot(x - cx, y - cy) < r, `${w}x${h}`)
  }
})

test('the globe grows from the tile, covers the screen, and draws back to rest without a jump', () => {
  for (const [w, h] of SCREENS) {
    const layout = layoutFor(w, h)
    const { slot, rest } = layout
    const first = globePose(layout, 0, 2)
    assert.deepEqual(first.disc, { cx: slot.x + slot.size / 2, cy: slot.y + slot.size / 2, r: slot.size / 2 })
    assert.equal(first.field, false)
    assert.equal(first.fade, 0)
    assert.equal(first.copy, 0)
    const last = globePose(layout, 1, 2)
    assert.ok(Math.abs(last.disc.r - rest.r) < 1e-6 && Math.abs(last.disc.cx - rest.cx) < 1e-6 && Math.abs(last.disc.cy - rest.cy) < 1e-6)
    assert.equal(last.route, 2)
    assert.equal(last.copy, 1)
    assert.deepEqual(last.shown, [1, 1, 1])

    let before = first
    for (let p = 0.0005; p <= 1; p += 0.0005) {
      const now = globePose(layout, p, 2)
      const moved = Math.hypot(now.disc.cx - before.disc.cx, now.disc.cy - before.disc.cy)
      const grew = now.disc.r / before.disc.r
      assert.ok(moved < 8, `${w}x${h} at ${p.toFixed(4)}: the centre jumps ${moved}px`)
      assert.ok(grew < 1.05 && grew > 1 / 1.05, `${w}x${h} at ${p.toFixed(4)}: the size jumps ×${grew}`)
      assert.ok(now.route >= before.route && now.copy >= before.copy && now.fade >= before.fade, 'nothing goes back')
      // The field comes on once the globe covers the screen, and not before.
      if (now.field && !before.field) {
        const { cx, cy, r } = now.disc
        for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) assert.ok(Math.hypot(x - cx, y - cy) <= r, 'covered')
      }
      if (now.field) assert.ok(p >= BEATS.grow[1] - 1e-9)
      before = now
    }
  }
})

test('the tile turns into the globe corners first, and every cell by the end', () => {
  const across = 14
  const turned = (turn: number) => {
    let n = 0
    for (let row = 0; row < across; row++) for (let col = 0; col < across; col++) n += tileTurned(col, row, across, turn) ? 1 : 0
    return n
  }
  assert.equal(turned(0), 0)
  assert.equal(turned(1), across * across)
  let last = 0
  for (let t = 0.05; t < 1; t += 0.05) {
    const n = turned(t)
    assert.ok(n >= last, 'more cells turn as it goes')
    last = n
    if (tileTurned(7, 7, across, t)) assert.ok(tileTurned(0, 0, across, t), 'the middle never before a corner')
  }
})

/** The cells a paint covers, by "col,row". */
function cellsOf(paint: Map<number, number[]>, cell: number) {
  const out = new Map<string, number>()
  for (const [fill, rects] of paint)
    for (let i = 0; i < rects.length; i += 4) out.set(`${Math.round(rects[i]! / cell)},${Math.round(rects[i + 1]! / cell)}`, fill)
  return out
}

test('the globe paints only on its face until the field comes on, then every cell but inland', () => {
  const stops = planStops([{ name: 'Providence', starts: '2027-01-15', location: 'Providence, RI' }], TODAY)
  const view = viewOf(HOME_PLACE.at)
  for (const [w, h] of SCREENS) {
    const layout = layoutFor(w, h)
    const grid = gridOf(w, h, layout.cell)
    const { cell } = layout

    const small = globePose(layout, 0.1, 1)
    assert.equal(small.field, false)
    const { cx, cy, r } = small.disc
    for (const key of cellsOf(frameOf(layout, grid, small, stops, view).paint, cell).keys()) {
      const [col, row] = key.split(',').map(Number) as [number, number]
      const d = Math.hypot((col + 0.5) * cell - cx, (row + 0.5) * cell - cy)
      assert.ok(d <= r + cell, `${w}x${h}: ${key} is off the globe`)
    }

    const big = globePose(layout, 0.25, 1)
    assert.equal(big.field, true)
    const frame = frameOf(layout, grid, big, stops, view)
    const painted = cellsOf(frame.paint, cell)
    for (let row = 0; row < grid.rows; row++)
      for (let col = 0; col < grid.cols; col++) {
        if (painted.has(`${col},${row}`)) continue
        const u = ((col + 0.5) * cell - big.disc.cx) / big.disc.r
        const v = (big.disc.cy - (row + 0.5) * cell) / big.disc.r
        const at = unproject(u, v, view)
        assert.ok(at && isLand(at[0], at[1]), `${w}x${h}: ${col},${row} is bare but not land`)
      }
    // Home is under the middle when the view is on it.
    assert.ok(Math.abs(frame.pins[0]!.x - big.disc.cx) < 1e-6 && Math.abs(frame.pins[0]!.y - big.disc.cy) < 1e-6)
    assert.equal(frame.pins[0]!.seen, true)
  }
})

test('the seam ends on a whole cell and meets the field in its hues', () => {
  for (const [w, h] of [[1440, 905], [390, 844], [2560, 1440]] as const) {
    const cell = w < 810 ? 10 : 12
    const tall = seamHeight(h, cell)
    assert.equal((h + tall) % cell, 0)
    assert.ok(tall > (SEAM_ROWS - 1) * cell && tall <= SEAM_ROWS * cell)
    const grid = gridOf(w, h, cell)
    const paint = seamPaint(w, h, cell, grid)
    const first = Math.floor(h / cell)
    for (const [fill, rects] of paint)
      for (let i = 0; i < rects.length; i += 4) {
        const [x, y, rw, rh] = rects.slice(i, i + 4) as [number, number, number, number]
        assert.ok(x >= 0 && y >= 0 && x + rw <= w + 1e-9 && y + rh <= tall + 1e-9, `${w}x${h}: a cell out of the seam`)
        // The partial row the screen ends in carries on in the same hue.
        if (y === 0 && first < grid.rows) assert.equal(Math.floor(fill / 5), grid.hues[first * grid.cols + Math.round(x / cell)])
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
    let before = lookAt(stops, 0, 0)
    let turned = 0
    for (let p = 0.001; p <= 1 + 1e-9; p += 0.001) {
      const now = lookAt(stops, p, globePose(layout, p, stops.length - 1).route)
      const step = lonStep(before[0], now[0])
      assert.ok(step * way >= -1e-9, `${name} at ${p.toFixed(3)}: the globe turns back ${step}°`)
      turned += step
      before = now
    }
    // It spins in as it grows, then keeps on turning to the end.
    assert.ok(Math.abs(turned) >= SPIN.into + 50, `${name}: it turns only ${turned}°`)
    // Home is under the middle once the globe has grown.
    const home = lookAt(stops, BEATS.home[1], 0)
    assert.ok(Math.abs(lonStep(home[0], HOME_PLACE.at[0])) < 1e-6 && Math.abs(home[1] - HOME_PLACE.at[1]) < 1e-6)
  }
})

test('every place shown is well on the globe and on the screen, at every step of the turn', () => {
  for (const [name, trips] of Object.entries(ROUTES))
    for (const [w, h] of SCREENS) {
      const layout = layoutFor(w, h)
      const stops = planStops(trips, TODAY)
      for (let p = 0; p <= 1 + 1e-9; p += 0.005) {
        const pose = globePose(layout, p, stops.length - 1)
        const view = viewOf(lookAt(stops, p, pose.route))
        stops.forEach((stop, i) => {
          if (pose.shown[i]! <= 0) return
          const q = project(toVec(stop.at), view)
          const x = pose.disc.cx + q.x * pose.disc.r
          const y = pose.disc.cy - q.y * pose.disc.r
          const where = `${name} ${w}x${h} at ${p.toFixed(3)}: ${stop.name}`
          // No more than 60° from the middle, well in from the edge, whatever the idle sway adds.
          assert.ok(q.depth > 0.5, `${where} is at the globe's edge (${q.depth.toFixed(2)})`)
          assert.ok(x > 0 && x < w && y > 0 && y < h, `${where} is off the screen at ${Math.round(x)},${Math.round(y)}`)
        })
      }
    }
})
