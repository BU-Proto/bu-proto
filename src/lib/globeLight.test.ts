// npm test: the globe in the print, the sky it hangs in, the seam under it and the marks over it.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blueShare, BLUE_STEPS } from '../dither-field/dither.ts'
import { HOME_PLACE } from '../content/places.ts'
import {
  airAt,
  BAR,
  GLOBE_SAMPLES,
  globeReady,
  globeSurface,
  hazeReach,
  lightImage,
  limbLines,
  paintGlobe,
  paintMarks,
  paintSeam,
  paintSky,
  placeGlobe,
  prepareGlobe,
  seamDepth,
  seamImage,
  skyImage,
  type GlobeLight,
  type LightImage,
} from './globeLight.ts'
import { LIMB, limbOf, storyLook, toLonLat, viewOf, worldStops, type Vec } from './pixelGlobe.ts'

const W = 1440
const H = 900
const HOME = HOME_PLACE.at

/** The sample under a point of the screen, or -1 off the picture. */
const sampleAt = (image: LightImage, x: number, y: number) => {
  const i = Math.floor((x - image.x) / image.scale)
  const j = Math.floor((y - image.y) / image.scale)
  return i < 0 || j < 0 || i >= image.width || j >= image.height ? -1 : (j * image.width + i) * 4
}

const restLight = (overrides: Partial<GlobeLight> = {}): GlobeLight => ({
  disc: { cx: 720, cy: 400, r: 240 },
  view: viewOf(HOME),
  seconds: 0,
  width: W,
  height: H,
  ...overrides,
})

test('the surface is worked out a little at a time, then kept', () => {
  // A budget of nothing still gets on: it works a row at a time until it is done.
  let calls = 0
  let longest = 0
  // The work a step does, timed on this thread's own clock (where Node has one), so other test files
  // running at the same time, taking the machine from it, and the compiler's own threads, don't count.
  const used = () => {
    const spent = typeof process.threadCpuUsage === 'function' ? process.threadCpuUsage() : process.cpuUsage()
    return (spent.user + spent.system) / 1000
  }
  for (;;) {
    const start = used()
    const done = prepareGlobe(0)
    longest = Math.max(longest, used() - start)
    if (done) break
    calls++
  }
  assert.ok(calls > 1)
  assert.ok(globeReady())
  // No one step holds a frame up: the whole of it is cut into pieces of a few ms at most.
  assert.ok(longest < 20, `a step took ${longest.toFixed(1)} ms`)
  const surface = globeSurface()
  assert.equal(globeSurface(), surface)
  assert.equal(surface.land.length, 5)
  assert.equal(surface.land[0]!.across, 1440)
  assert.equal(surface.land[1]!.across, 720)
  assert.equal(surface.cloud[0]!.data.length, surface.cloud[0]!.across * surface.cloud[0]!.down)
})

test('the land map has the land where the land is', () => {
  const { land } = globeSurface()
  const map = land[0]!
  const valueAt = (lon: number, lat: number) => {
    const col = Math.floor(((lon + 180) / 360) * map.across)
    const row = Math.floor(((1 - Math.sin((lat * Math.PI) / 180)) / 2) * map.down)
    return map.data[row * map.across + col]! & 255
  }
  const inland: [number, number][] = [[-98, 38], [20, 10], [100, 60], [135, -25]]
  const sea: [number, number][] = [[-150, 0], [-30, 30], [70, -30], [160, 40]]
  for (const [lon, lat] of inland) assert.ok(valueAt(lon, lat) > 160, `land at ${lon}, ${lat}`)
  for (const [lon, lat] of sea) assert.ok(valueAt(lon, lat) < 96, `sea at ${lon}, ${lat}`)
})

test('the globe paints into the picture it is given, and nothing off it', () => {
  const image = lightImage(W, H, 1.5)
  const data = image.data
  paintGlobe(image, restLight())
  assert.equal(image.data, data)
  assert.ok(image.width * image.height <= GLOBE_SAMPLES)
  // Its corner sits on its own samples' grid.
  assert.equal(Math.round(image.x / image.scale) * image.scale, image.x)
  assert.equal(Math.round(image.y / image.scale) * image.scale, image.y)
  // On the disc the cover is whole; past the haze there's nothing.
  assert.equal(data[sampleAt(image, 720, 400) + 3], 1)
  assert.equal(data[sampleAt(image, 720 + 240 * 0.95, 400) + 3], 1)
  const past = sampleAt(image, 720, 400 - 240 - hazeReach(240) - image.scale * 2)
  assert.ok(past === -1 || data[past + 3] === 0)
})

test('the lit side is bright and the night side is dark', () => {
  const image = lightImage(W, H, 1.5)
  paintGlobe(image, restLight())
  const sum = (x: number, y: number) => {
    const o = sampleAt(image, x, y)
    return image.data[o]! + image.data[o + 1]! + image.data[o + 2]!
  }
  // The light comes from the upper right.
  assert.ok(sum(720 + 120, 400 - 80) > 0.9)
  assert.ok(sum(720 - 180, 400 + 120) < 0.4)
})

test('red never meets full blue without green', () => {
  const image = lightImage(W, H, 1.5)
  for (const view of [viewOf(HOME), viewOf([180, 0]), viewOf([-179.9, 60]), viewOf([0, -80])]) {
    for (const r of [40, 240, 900]) {
      paintGlobe(image, restLight({ view, disc: { cx: 720, cy: 450, r }, seconds: 12, sparks: [{ at: HOME, shown: 1 }] }))
      const { data, width, height } = image
      for (let k = 0; k < width * height * 4; k += 4) {
        const [red, green, blue, cover] = [data[k]!, data[k + 1]!, data[k + 2]!, data[k + 3]!]
        assert.ok(Number.isFinite(red + green + blue + cover))
        assert.ok(red <= 1.001 && green <= 1.001 && blue <= 1.001 && cover <= 1)
        if (cover > 0) assert.ok(green >= Math.min(red, blueShare(blue, BLUE_STEPS)) - 1e-6)
      }
    }
  }
})

test('a globe filling the screen stays within its samples', () => {
  const image = lightImage(W, H, 1.5)
  placeGlobe(image, restLight({ disc: { cx: 720, cy: 450, r: 1000 } }))
  assert.ok(image.width * image.height <= GLOBE_SAMPLES)
  assert.ok(image.x <= 0 && image.y <= 0)
  assert.ok(image.x + image.width * image.scale >= W && image.y + image.height * image.scale >= H)
  // A globe off the screen leaves an empty picture.
  placeGlobe(image, restLight({ disc: { cx: -900, cy: 450, r: 200 } }))
  assert.equal(image.width * image.height, 0)
})

test('where the edge turns from the light over the night side, its air is warm or cool, never a turned-down white', () => {
  // The light swung halfway round behind the planet, as on the way down to the city. A turned-down
  // white lights red and green without blue, and the print draws it as a strip of yellow; the air
  // there is red, or the cool ramp's blues as it turns further from the light, with blue under
  // any green.
  const image = lightImage(W, H, 1.5)
  const disc = { cx: 720, cy: 450, r: 300 }
  const air = 20
  paintGlobe(image, restLight({ disc, air, orbit: 0.5, towns: 0 }))
  const { data } = image
  let checked = 0
  for (let degree = 0; degree < 360; degree += 0.5) {
    const ux = Math.cos((degree * Math.PI) / 180)
    const uy = -Math.sin((degree * Math.PI) / 180)
    // Only where the face under the edge is night: six airs in, it is dark.
    const inside = sampleAt(image, disc.cx + ux * (disc.r - air * 6), disc.cy + uy * (disc.r - air * 6))
    if (data[inside]! + data[inside + 1]! + data[inside + 2]! >= 0.45) continue
    for (let depth = 0.5; depth < air * 2; depth += 1) {
      const o = sampleAt(image, disc.cx + ux * (disc.r - depth), disc.cy + uy * (disc.r - depth))
      const red = data[o]!
      if (red + data[o + 1]! + data[o + 2]! <= 0.05) continue
      checked++
      const green = data[o + 1]!
      const yellow = green > red * 0.5 + 0.02 && data[o + 2]! < green * 0.8
      assert.ok(!yellow, `yellow in the air at ${degree}°, ${depth} px in: red ${red.toFixed(2)}, green ${green.toFixed(2)}, blue ${data[o + 2]!.toFixed(2)}`)
    }
  }
  assert.ok(checked > 20, `only ${checked} samples of air over the night`)
})

test('a spark shows only on the face of the globe, and only where it is getting dark', () => {
  const plain = lightImage(W, H, 1.5)
  const lit = lightImage(W, H, 1.5)
  const view = viewOf(HOME)
  const { east, north, forward } = view
  // A place low on the left of the face, turned from the light (it comes from the upper right, in front).
  const a = -0.8
  const b = -0.5
  const c = Math.sqrt(1 - a * a - b * b)
  const world = [0, 1, 2].map((k) => a * east[k]! + b * north[k]! + c * forward[k]!) as Vec
  const dark = toLonLat(world)
  paintGlobe(plain, restLight({ view }))
  paintGlobe(lit, restLight({ view, sparks: [{ at: dark, shown: 1 }] }))
  const o = sampleAt(lit, 720 + a * 240, 400 - b * 240)
  assert.ok(lit.data[o]! > plain.data[o]! + 0.3)
  // Home, in the middle of the day side: its pin marks it, and its spark doesn't show.
  paintGlobe(lit, restLight({ view, sparks: [{ at: HOME, shown: 1 }] }))
  assert.deepEqual(lit.data.subarray(0, lit.width * lit.height * 4), plain.data.subarray(0, plain.width * plain.height * 4))
  // From the far side, the dark place is behind the globe.
  const behind = viewOf([dark[0] + 180, -dark[1]])
  paintGlobe(plain, restLight({ view: behind }))
  const before = Float32Array.from(plain.data.subarray(0, plain.width * plain.height * 4))
  paintGlobe(plain, restLight({ view: behind, sparks: [{ at: dark, shown: 1 }] }))
  assert.deepEqual(plain.data.subarray(0, plain.width * plain.height * 4), before)
})

test('the bar lets the light down under it, through the ramps, and not past its reach', () => {
  const open = lightImage(W, H, 1.5)
  const under = lightImage(W, H, 1.5)
  const bar = { left: 0, top: 0, right: W, bottom: 300 }
  paintGlobe(open, restLight())
  paintGlobe(under, restLight({ bar }))
  const sum = (image: LightImage, o: number) => image.data[o]! + image.data[o + 1]! + image.data[o + 2]!
  // In the box: less light, the cover kept, so the ground shows through as cells, never as alpha.
  const inside = sampleAt(open, 720, 220)
  assert.ok(sum(open, inside) > 0.5)
  assert.ok(sum(under, inside) < sum(open, inside) * 0.5)
  assert.equal(under.data[inside + 3], open.data[inside + 3])
  // Well past its reach, nothing changes.
  const past = sampleAt(open, 720, 300 + BAR.reach + 20)
  assert.deepEqual([...under.data.subarray(past, past + 4)], [...open.data.subarray(past, past + 4)])
})

test('the route takes a little of the light along it, so its line holds over the cloud', () => {
  const open = lightImage(W, H, 1.5)
  const along = lightImage(W, H, 1.5)
  const route = [
    { x: 600, y: 400, seen: true },
    { x: 840, y: 400, seen: true },
  ]
  paintGlobe(open, restLight())
  paintGlobe(along, restLight({ route }))
  const sum = (image: LightImage, o: number) => image.data[o]! + image.data[o + 1]! + image.data[o + 2]!
  const on = sampleAt(open, 720, 400)
  assert.ok(sum(along, on) < sum(open, on))
  const off = sampleAt(open, 720, 470)
  assert.equal(sum(along, off), sum(open, off))
})

test('given a budget too small to finish the surface, the globe paints nothing and says so', async () => {
  // A fresh copy of the module, whose surface isn't made yet. Named by a string the type checker
  // doesn't follow (it can't read a query), typed as the module it is.
  const again: string = './globeLight.ts?fresh'
  const fresh: typeof import('./globeLight.ts') = await import(again)
  const image = fresh.lightImage(W, H, 1.5)
  assert.equal(fresh.globeReady(), false)
  assert.equal(fresh.paintGlobe(image, restLight({ budget: 0 })), false)
  assert.equal(image.width * image.height, 0)
  assert.equal(fresh.paintGlobe(image, restLight()), true)
  assert.ok(image.width * image.height > 0)
})

test('the sky covers the screen and keeps its weather off the bar and the copy', () => {
  const image = skyImage(W, H)
  const sky = { width: W, height: H, seconds: 30, top: 96, bottom: 700, through: { x: 720, y: 400 } }
  paintSky(image, sky)
  assert.ok(image.width * image.scale >= W && image.height * image.scale >= H)
  let light = 0
  for (let j = 0; j < image.height; j++)
    for (let i = 0; i < image.width; i++) {
      const o = (j * image.width + i) * 4
      assert.equal(image.data[o + 3], 1)
      const y = (j + 0.5) * image.scale
      const here = image.data[o]! + image.data[o + 1]! + image.data[o + 2]!
      if (y < sky.top || y > sky.bottom) assert.equal(here, 0)
      light += here
    }
  assert.ok(light > 0)
  // The weather is night and dusk at most, never royal, even in the cell that lights first.
  for (let k = 0; k < image.width * image.height * 4; k += 4) assert.ok(image.data[k + 2]! < 0.42)
  // Given the globe's disc, its red edge keeps off the disc and a ring of air round it.
  const disc = { cx: 720, cy: 400, r: 200 }
  for (const seconds of [0, 30, 90]) {
    paintSky(image, { ...sky, seconds, disc })
    for (let j = 0; j < image.height; j++)
      for (let i = 0; i < image.width; i++) {
        const x = (i + 0.5) * image.scale
        const y = (j + 0.5) * image.scale
        if (Math.hypot(x - disc.cx, y - disc.cy) < disc.r * 1.25) assert.equal(image.data[(j * image.width + i) * 4]!, 0)
      }
  }
})

test('without its ground the sky covers only its lit samples, over a field already on that ground', () => {
  const image = skyImage(W, H)
  const sky = { width: W, height: H, seconds: 30, top: 96, bottom: 700, through: { x: 720, y: 400 }, ground: false }
  assert.equal(paintSky(image, sky), true)
  let covered = 0
  for (let k = 0; k < image.width * image.height * 4; k += 4) {
    const cover = image.data[k + 3]!
    const here = image.data[k]! + image.data[k + 1]! + image.data[k + 2]!
    assert.ok(cover === 0 || cover === 1)
    if (cover === 1) covered++
    else assert.ok(here < 0.006, 'a lit sample left clear')
  }
  assert.ok(covered > 0 && covered < image.width * image.height, 'some of it, not all')
  // Drained or not yet up, there is nothing to print; with its ground there always is.
  assert.equal(paintSky(image, { ...sky, drain: 1 }), false)
  assert.equal(paintSky(image, { ...sky, shown: 0 }), false)
  assert.equal(paintSky(image, { ...sky, shown: 0, ground: true }), true)
})

test("the drain takes the sky's weather out, far first, until none is left", () => {
  const image = skyImage(W, H)
  const sky = { width: W, height: H, seconds: 0, top: 96, bottom: 700, through: { x: 720, y: 400 } }
  const total = (drain: number) => {
    paintSky(image, { ...sky, drain })
    let sum = 0
    for (let k = 0; k < image.width * image.height * 4; k += 4) sum += image.data[k]! + image.data[k + 1]! + image.data[k + 2]!
    return sum
  }
  const levels = [0, 0.2, 0.4, 0.6, 0.8, 1].map(total)
  for (let k = 1; k < levels.length; k++) assert.ok(levels[k]! <= levels[k - 1]! + 1e-9)
  assert.ok(levels[0]! > 0)
  assert.equal(levels.at(-1), 0)
  // Part way, what's left is near the middle.
  paintSky(image, { ...sky, drain: 0.5 })
  const at = (x: number, y: number) => {
    const o = sampleAt(image, x, y)
    return image.data[o]! + image.data[o + 1]! + image.data[o + 2]!
  }
  let near = 0
  let far = 0
  for (let x = 0; x < W; x += 6) {
    const y = 400 - 0.2 * (x - 720)
    if (Math.abs(x - 720) < 300) near += at(x, y)
    else if (Math.abs(x - 720) > 600) far += at(x, y)
  }
  assert.ok(near > far)
})

test('the seam goes from the sky to the page, its light all ground', () => {
  const image = seamImage(W, H)
  paintSeam(image, { width: W, height: H, shift: 40 })
  assert.ok(image.height * image.scale >= seamDepth(H))
  const rowCover = (j: number) => {
    let sum = 0
    for (let i = 0; i < image.width; i++) sum += image.data[(j * image.width + i) * 4 + 3]!
    return sum / image.width
  }
  assert.ok(rowCover(0) > 0.95)
  // Its first rows whole all the way across, from a row above its top, so it meets the screen's
  // foot with no cell cut in two.
  assert.ok(image.y < 0)
  for (let i = 0; i < image.width * 2; i++) assert.equal(image.data[i * 4 + 3], 1, `the seam's top at ${i}`)
  assert.ok(rowCover(image.height - 1) < 0.05)
  for (let j = 4; j < image.height; j += 4) assert.ok(rowCover(j) <= rowCover(j - 4) + 0.02)
  for (let k = 0; k < image.width * image.height * 4; k += 4) assert.equal(image.data[k]! + image.data[k + 1]! + image.data[k + 2]!, 0)
  assert.equal(seamDepth(900), 135)
  assert.equal(seamDepth(300), 64)
  assert.equal(seamDepth(2000), 160)
})

test('the marks: a white line two cells wide cased in a cell of night, and pins with a cyan heart', () => {
  const image = lightImage(W, H, 1.5)
  const route = [
    { x: 400, y: 400, seen: true },
    { x: 600, y: 420, seen: true },
    { x: 800, y: 380, seen: false },
  ]
  const pins = [{ x: 400, y: 400, seen: true, shown: 1 }, { x: 900, y: 500, seen: false, shown: 1 }]
  paintMarks(image, { width: W, height: H, cell: 12, pins, route })
  const at = (x: number, y: number) => {
    const o = sampleAt(image, x, y)
    return o < 0 ? [0, 0, 0, 0] : [...image.data.subarray(o, o + 4)]
  }
  // Along the first leg, away from the pin: white within the core, the night in the casing, clear past it.
  let white = 0
  let dark = 0
  for (let j = 0; j < image.height; j++)
    for (let i = 0; i < image.width; i++) {
      const x = image.x + (i + 0.5) * image.scale
      const y = image.y + (j + 0.5) * image.scale
      if (x < 450 || x > 580) continue
      const d = Math.abs((y - 400) * 200 - (x - 400) * 20) / Math.hypot(200, 20)
      const o = (j * image.width + i) * 4
      const [red, green, blue, cover] = image.data.subarray(o, o + 4)
      if (d < 1.4) {
        assert.ok(red! > 0.9 && green! > 0.9 && blue! > 0.9 && cover === 1)
        white++
      } else if (d > 1.6 && d < 2.9) {
        assert.ok(red === 0 && green === 0 && blue! > 0.2 && blue! < 0.3 && cover === 1)
        dark++
      } else if (d > 3.1) assert.equal(cover, 0)
    }
  assert.ok(white > 20 && dark > 20)
  // The leg into a place out of sight, and that place's pin, aren't drawn.
  assert.equal(at(700, 400)[3], 0)
  assert.equal(at(900, 500)[3], 0)
  const heart = at(400, 400)
  assert.ok(heart[0] === 0 && heart[1] === 1 && heart[2] === 1 && heart[3] === 1)
  // Nothing shown, nothing drawn.
  paintMarks(image, { width: W, height: H, cell: 12, pins: [{ ...pins[0]!, shown: 0 }], route, trail: 0 })
  assert.equal(image.width * image.height, 0)
})

test('a pin turned blue is a cyan square in a cell of white, with no night round it', () => {
  const image = lightImage(W, H, 1.5)
  paintMarks(image, { width: W, height: H, cell: 12, pins: [{ x: 400, y: 400, seen: true, shown: 1, blue: 1 }] })
  let cyan = 0
  let white = 0
  for (let o = 0; o < image.data.length; o += 4) {
    const [red, green, blue, cover] = image.data.subarray(o, o + 4)
    if (!(cover! > 0)) continue
    // Every sample it covers is its heart's cyan or its edge's white: none is the casing's night.
    if (red === 0 && green === 1 && blue === 1) cyan++
    else if (red! > 0.9 && green! > 0.9 && blue! > 0.9) white++
    else assert.fail(`a sample of ${red}, ${green}, ${blue}`)
  }
  assert.ok(cyan > white && white > 0, `${cyan} cyan, ${white} white`)
})

test("the route holds as a line even where the marks' picture is coarse", () => {
  const image = lightImage(W, H, 1.5)
  // A route across the whole screen makes the picture's samples bigger than a cell.
  const route = [
    { x: 40, y: 60, seen: true },
    { x: 700, y: 420, seen: true },
    { x: 1400, y: 860, seen: true },
  ]
  paintMarks(image, { width: W, height: H, cell: 12, route })
  assert.ok(image.scale > 1.5)
  // Every step along it is on the white: no gaps, no dashes.
  for (let k = 0; k + 1 < route.length; k++) {
    const a = route[k]!
    const b = route[k + 1]!
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y))
    for (let n = 0; n <= steps; n++) {
      const x = a.x + ((b.x - a.x) * n) / steps
      const y = a.y + ((b.y - a.y) * n) / steps
      const o = sampleAt(image, x, y)
      assert.ok(o >= 0 && image.data[o]! > 0.9 && image.data[o + 3] === 1, `a gap at ${x.toFixed(0)}, ${y.toFixed(0)}`)
    }
  }
})

test("the traveller's ring is closed, two cells of the night all round its square", () => {
  const image = lightImage(W, H, 1.5)
  const pins = [{ x: 500, y: 400, seen: true, shown: 1 }]
  const traveller = { x: 492, y: 392, size: 16, shown: 1 }
  paintMarks(image, { width: W, height: H, cell: 12, pins, traveller })
  const { x, y, size } = traveller
  const ring = 2 * 1.5
  // Every sample in the band round the square is covered by the ground, with no light: the ring has no breaks.
  for (let j = 0; j < image.height; j++)
    for (let i = 0; i < image.width; i++) {
      const px = image.x + (i + 0.5) * image.scale
      const py = image.y + (j + 0.5) * image.scale
      const outX = Math.max(x - px, px - (x + size), 0)
      const outY = Math.max(y - py, py - (y + size), 0)
      const inside = px > x && px < x + size && py > y && py < y + size
      if (inside || Math.max(outX, outY) > ring - 0.8) continue
      const o = (j * image.width + i) * 4
      assert.equal(image.data[o + 3], 1)
      assert.equal(image.data[o]! + image.data[o + 1]! + image.data[o + 2]!, 0)
    }
})

test("at the cover the planet's two lines are where it paints them: half-red air at its edge, white at its crest", () => {
  const disc = limbOf(W, H)
  const air = airAt(disc.r, W, H)
  const image = lightImage(W, H, 1.5)
  const view = viewOf(storyLook(worldStops(), 0, 0, LIMB.lean))
  assert.equal(paintGlobe(image, restLight({ disc, view, air })), true)
  const at = (x: number, y: number) => {
    const o = sampleAt(image, x, y)
    return [image.data[o]!, image.data[o + 1]!, image.data[o + 2]!] as const
  }
  for (const x of [0.1, 0.3, 0.55, 0.8, 0.95].map((f) => f * W)) {
    const { red, crest } = limbLines(disc, x, W, H, air)
    assert.ok(Math.abs(red - (disc.cy - Math.sqrt(disc.r ** 2 - (x - disc.cx) ** 2))) < 1e-6, `${x}: the red line is the disc's edge`)
    assert.ok(crest > red + air * 0.3, `${x}: the crest is inside the air`)
    const edge = at(x, red)
    assert.ok(edge[0] > 0.3 && edge[0] < 0.7 && edge[1] < 0.1 && edge[2] < 0.1, `${x}: the edge is half red, ${edge}`)
    const white = at(x, crest)
    assert.ok(white.every((v) => v > 0.75), `${x}: the crest is white, ${white}`)
  }
})

test("an air given is the planet's air, whatever the size of its disc", () => {
  const disc = { cx: 720, cy: 3000, r: 2700 }
  const own = limbLines(disc, 720, W, H)
  const given = limbLines(disc, 720, W, H, 40)
  assert.equal(own.red, given.red)
  assert.ok(given.crest - given.red < own.crest - own.red, 'a thinner air puts the crest nearer the edge')
  assert.ok(airAt(2700, W, H) > airAt(400, W, H), 'a bigger disc has deeper air of its own')
})
