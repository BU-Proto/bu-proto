import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAMPUS_PARTS } from './bostonCampuses.ts'
import { BUILD_STEPS, BUILT, buildAt, buildPicture, buildPlace, builtNothing, buildShape, GROUND, heightOf, paintBuild, PODIUM, ROOF, seen, shapeOf, TERRACE, TOWER, viewOf, type Box, type BuildForm, type BuildShape } from './buildLight.ts'

const SCREENS = [
  { width: 1440, height: 810 },
  { width: 390, height: 844 },
] as const
const form = (along: number, idea = 1) => buildAt(along, idea, builtNothing())
const shape = (along: number, idea = 1) => shapeOf(form(along, idea), buildShape())
const boxes = ({ ground, podium, terrace, tower, roof }: BuildShape) => [ground, podium, terrace, ...tower, roof]

/** How light each patch of a painting is, about 19 px square: what the eye sees move, where the stripes of a wall going by would count as all of it changing. */
function patches({ width, height, data }: ReturnType<typeof buildPicture>) {
  const wide = Math.ceil(width / 8)
  const out = new Float64Array(wide * Math.ceil(height / 8) * 3)
  for (let j = 0, o = 0; j < height; j++) for (let i = 0; i < width; i++, o += 4) for (let c = 0; c < 3; c++) out[((j >> 3) * wide + (i >> 3)) * 3 + c]! += data[o + c]! / 64
  return out
}
/** The mean difference between two paintings' patches, and the second's light. */
function compare(a: Float64Array, b: Float64Array) {
  let change = 0
  let light = 0
  b.forEach((v, k) => {
    change += Math.abs(v - a[k]!)
    light += v
  })
  return { change: change / b.length, light: light / b.length }
}

test('each step keeps all of the ones before it, and the last is the whole building', () => {
  assert.deepEqual(form(0, 0), builtNothing())
  assert.deepEqual(form(BUILD_STEPS), BUILT)
  for (let at = 1; at <= BUILD_STEPS; at++) {
    const before = form(at - 1)
    const now = form(at)
    for (const key of Object.keys(now) as (keyof BuildForm)[]) assert.ok(now[key] >= before[key], `${key} at ${at}`)
  }
})

test('it ends as the real building, box for box', () => {
  assert.deepEqual(boxes(shape(BUILD_STEPS)).map((box) => Object.values(box).map((v) => Math.round(v * 1000) / 1000)), [GROUND, PODIUM, TERRACE, ...TOWER, ROOF].map((box) => Object.values(box)))
})

test('it is one shape all the way: every level on the one under it, over some of it, from the first', () => {
  for (const idea of [0, 0.35, 0.7, 1]) {
    for (let at = 0; at <= 3; at += 0.02) {
      const { ground, podium, terrace, tower, roof } = shape(at, idea)
      const stack = [ground, podium, ...tower, roof]
      stack.forEach((box, k) => {
        if (k === 0) return assert.equal(box.z0, 0)
        const under = stack[k - 1]!
        assert.equal(box.z0, under.z1, `at ${at} level ${k} has come off the one under it`)
        assert.ok(box.z1 >= box.z0 && box.x0 < under.x1 && box.x1 > under.x0 && box.y0 < under.y1 && box.y1 > under.y0, `at ${at} level ${k} is not over the one under it`)
      })
      assert.equal(terrace.z0, podium.z1)
      if (terrace.z1 > terrace.z0) assert.ok(terrace.x1 <= podium.x1 && terrace.x1 >= terrace.x0)
      // A level with no height to it yet lies flush on the one under it.
      tower.forEach((box, k) => {
        if (k > 0 && box.z1 === box.z0) assert.deepEqual([box.x0, box.x1, box.y0, box.y1], [tower[k - 1]!.x0, tower[k - 1]!.x1, tower[k - 1]!.y0, tower[k - 1]!.y1], `at ${at} level ${k}`)
      })
      if (idea < 1) break
    }
  }
})

test('it grows evenly with the scroll: never at a stand, and nowhere in a burst', () => {
  // A wheel's step on an 810 px screen: the podium's length as the screen shows it, through its step, and the tower's height through the two after.
  const step = 100 / 810
  const place = buildPlace(1440, 810)
  const long = (at: number) => {
    const { podium } = shape(at)
    const view = viewOf(place, form(at), 1440, 810)
    return seen(view, podium.x1, podium.y1, podium.z0)[0] - seen(view, podium.x0, podium.y0, podium.z0)[0]
  }
  const height = (at: number) => heightOf(shape(at))
  for (const [size, from, to] of [[long, 0, 1], [height, 1, 3]] as const) {
    const even = ((size(to) - size(from)) * step) / (to - from)
    for (let at = from; at + step <= to; at += 0.01) {
      const more = size(at + step) - size(at)
      assert.ok(more > even * 0.5 && more < even * 1.5, `at ${at.toFixed(2)} a step of the wheel grows it ${more}, ${even} being even`)
    }
  }
})

test('it only ever grows on the screen, as the camera draws back from it', () => {
  for (const { width, height } of SCREENS) {
    const place = buildPlace(width, height)
    let least = 0
    for (let at = -1; at <= 3; at += 0.02) {
      const now = at < 0 ? form(0, 1 + at) : form(at)
      const { podium, terrace, tower } = shapeOf(now, buildShape())
      const view = viewOf(place, now, width, height)
      const top = Math.min(...[podium, terrace, ...tower].filter((box) => box.z1 > box.z0).map((box) => seen(view, box.x1, box.y0, box.z1)[1]))
      const wide = seen(view, podium.x1, podium.y1, podium.z0)[0] - seen(view, podium.x0, podium.y0, podium.z0)[0]
      const size = (place.horizon - top) + wide
      assert.ok(size > least - 0.5, `${width}: it is smaller at ${at}`)
      least = size
      assert.ok(seen(view, podium.x1, podium.y1, podium.z0)[0] < width, `${width}: off the screen at ${at}`)
    }
  }
})

test('it runs through small changes, on and back, and is never dark', () => {
  // The fastest the page lets it go by (NightsScene), a frame at a time.
  const frame = 3.2 / 60
  for (const { width, height } of SCREENS) {
    const picture = buildPicture(width, height)
    paintBuild(picture, form(0, 0), width, height, 1)
    const night = compare(patches(picture), patches(picture)).light * 0.95
    paintBuild(picture, form(0), width, height, 1)
    let was = patches(picture)
    for (let at = frame; at <= BUILD_STEPS; at += frame) {
      paintBuild(picture, form(at), width, height, 1)
      const is = patches(picture)
      const { change, light } = compare(was, is)
      assert.ok(change < 0.015, `${width}: it jumps by ${change} at ${at}`)
      assert.ok(light > night, `${width}: it goes dark at ${at}`)
      was = is
    }
    // What's painted is only ever what the form says, so back again is the same pictures.
    paintBuild(picture, form(2.4), width, height, 1)
    const once = picture.data.slice()
    paintBuild(picture, BUILT, width, height, 1)
    paintBuild(picture, form(2.4), width, height, 1)
    assert.deepEqual(picture.data, once)
  }
})

test('the small shape is there, lit, from the first, and more of it as the idea comes on', () => {
  for (const { width, height } of SCREENS) {
    const picture = buildPicture(width, height)
    const lit = (idea: number) => {
      paintBuild(picture, form(0, idea), width, height, 1)
      let much = 0
      for (let k = 0; k < picture.data.length; k += 4) much += picture.data[k]!
      return much
    }
    let last = 0
    for (const idea of [0, 0.25, 0.5, 0.75, 1]) {
      const now = lit(idea)
      assert.ok(now > last, `${width}: no more of it at ${idea}`)
      last = now
    }
  }
})

test('the whole building stands on the screen, clear of the sum', () => {
  for (const { width, height } of [...SCREENS, { width: 1366, height: 650 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 }]) {
    const tall = width < height
    const place = buildPlace(width, height)
    for (const box of [GROUND, PODIUM, TERRACE, ...TOWER, ROOF]) {
      for (const x of [box.x0, box.x1]) for (const y of [box.y0, box.y1]) for (const z of [box.z0, box.z1]) {
        const [across, down] = seen(place, x, y, z)
        assert.ok(across > (tall ? 0 : width * 0.48) && across < width, `${width}: ${across} across`)
        assert.ok(down > (tall ? height * 0.6 : 70) && down < height, `${width}: ${down} down`)
      }
    }
  }
})

test('its boxes are the real ones: the building as the map has it, to a metre or two', () => {
  // OpenStreetMap's parts, turned to the building's axes: its south wall runs a little south of east.
  const numbers = (code: string) => {
    const out: number[] = []
    let value = 0
    let shift = 0
    for (const char of code) {
      const five = char.charCodeAt(0) - 63
      value |= (five & 31) << shift
      shift += 5
      if (five & 32) continue
      out.push(value & 1 ? ~(value >> 1) : value >> 1)
      value = shift = 0
    }
    return out
  }
  const angle = Math.atan2(-12, 73)
  const parts = CAMPUS_PARTS.bu!.split(' ').map((code) => {
    const [top, foot, , length, ...steps] = numbers(code)
    let east = 0
    let north = 0
    const along: number[] = []
    const back: number[] = []
    for (let k = 0; k < length!; k++) {
      east += steps[k * 2]!
      north += steps[k * 2 + 1]!
      along.push((east + 689) * Math.cos(angle) + (north + 790) * Math.sin(angle))
      back.push((north + 790) * Math.cos(angle) - (east + 689) * Math.sin(angle))
    }
    return { x0: Math.min(...along), x1: Math.max(...along), y0: Math.min(...back), y1: Math.max(...back), z0: foot!, z1: top! }
  })
  for (const box of [...TOWER, TERRACE, ROOF, PODIUM, GROUND]) {
    const part = parts.find(({ z0, z1, x0 }) => z0 === box.z0 && z1 === box.z1 && Math.abs(x0 - box.x0) < 2)
    assert.ok(part, `${box.z0} to ${box.z1} m is on the map`)
    // The ground floor and the podium run further back behind the tower, out of sight.
    const sides: (keyof Box)[] = box === PODIUM || box === GROUND ? ['x0', 'x1', 'y0'] : ['x0', 'x1', 'y0', 'y1']
    for (const side of sides) assert.ok(Math.abs(part[side] - box[side]) < 2.2, `${side} of ${box.z0} to ${box.z1} m: ${box[side]} for ${part[side].toFixed(1)}`)
  }
})

test('its light is light: between none and all, and none of it at level 0', () => {
  const picture = buildPicture(1440, 810)
  for (let at = 0; at <= BUILD_STEPS; at += 0.25) {
    paintBuild(picture, form(at), 1440, 810, 1)
    assert.ok(picture.data.every((v) => v >= 0 && v <= 1))
  }
  paintBuild(picture, BUILT, 1440, 810, 0)
  assert.equal(picture.data.filter((v, k) => k % 4 !== 3 && v !== 0).length, 0)
})
