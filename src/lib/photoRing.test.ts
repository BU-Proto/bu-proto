// npm test: the ring of photos round the ask turns, fades and answers a hand the way the reference
// does (andreas.vision's "Beyond work", measured off its own code), and picks its photos fairly.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RING, aimAt, cardAspect, drag, frontOf, place, press, release, ringPhotos, startSpin, step, wrap } from './photoRing.ts'

const TAU = Math.PI * 2
const DEG = Math.PI / 180
const near = (actual: number, expected: number, within: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= within, `${what}: ${actual} is not within ${within} of ${expected}`)

type Night = Parameters<typeof ringPhotos>[0][number]
const night = (id: number, date: string, photos: number, more: Partial<Night> = {}): Night => ({
  id,
  title: `Night ${id}`,
  date,
  gallery: Array.from({ length: photos }, (_, k) => `/n${id}/${k}.jpg`),
  placeholder: false,
  inviteOnly: false,
  ...more,
})

test('the ring takes photos from nights that have happened, newest first, one night at a time', () => {
  const events = [
    night(1, '2026-10-01', 3),
    night(2, '2026-11-01', 2),
    night(3, '2026-12-01', 1),
    night(4, '2027-01-01', 4), // still to come
  ]
  const photos = ringPhotos(events, '2026-12-01')
  assert.deepEqual(
    photos.map((photo) => photo.src),
    ['/n3/0.jpg', '/n2/0.jpg', '/n1/0.jpg', '/n2/1.jpg', '/n1/1.jpg', '/n1/2.jpg'],
  )
  assert.deepEqual(photos[0].event, { title: 'Night 3', date: '2026-12-01' })
})

test('sample nights, invite-only nights and repeated photos stay out; the ring holds at most RING.max', () => {
  const events = [
    night(1, '2026-10-01', 24),
    night(2, '2026-10-02', 5, { placeholder: true }),
    night(3, '2026-10-03', 5, { inviteOnly: true }),
    { ...night(4, '2026-10-04', 0), gallery: ['/n1/0.jpg', '/n4/a.jpg'] },
  ]
  const photos = ringPhotos(events, '2026-12-01')
  assert.equal(photos.length, RING.max)
  assert.ok(photos.every((photo) => photo.src.startsWith('/n1/') || photo.src.startsWith('/n4/')))
  assert.equal(new Set(photos.map((photo) => photo.src)).size, photos.length)
  assert.deepEqual(ringPhotos([], '2026-12-01'), [])
})

test('a photo stands, shrinks, fades and blurs round the ring as the reference measures', () => {
  const [w, h] = [1216, 900]
  const front = place(0, 15, 0, w, h)
  near(front.x, 0, 1e-9, 'front x')
  near(front.y, 0.33 * h, 1e-9, 'front y')
  assert.deepEqual([front.scale, front.opacity, front.blur, front.front], [1, 1, 0, true])

  // Measured: still whole at 78.5° round, 0.86 and 0.22px at the side, 0.18 and 3px at the back.
  const turned = (deg: number) => place(0, 15, deg * DEG, w, h)
  near(turned(78).opacity, 1, 1e-9, 'opacity at 78°')
  near(turned(90).opacity, 0.863, 0.001, 'opacity at 90°')
  near(turned(90).blur, 0.222, 0.001, 'blur at 90°')
  near(turned(90).scale, 0.775, 1e-9, 'scale at 90°')
  near(turned(90).x, 0.45 * w, 1e-9, 'x at 90°')
  near(turned(120).opacity, 0.52, 0.01, 'opacity at 120°')
  near(turned(120).blur, 1.6, 0.05, 'blur at 120°')
  const back = turned(180)
  near(back.scale, 0.55, 1e-9, 'scale at the back')
  near(back.opacity, 0.18, 1e-9, 'opacity at the back')
  near(back.blur, 3, 1e-9, 'blur at the back')
  near(back.y, -0.4 * 0.33 * h, 1e-9, 'y at the back')

  // The near half passes over the words, the far half under them.
  assert.equal(turned(89).front, true)
  assert.equal(turned(91).front, false)
  // The photos are 24° apart, and turning the ring by that brings the next one round.
  near(place(1, 15, -24 * DEG, w, h).x, 0, 1e-9, 'the next photo, a step on')
})

test('the front photo and the turn that brings any photo there', () => {
  for (const n of [12, 15]) {
    for (const theta of [-7, -1, 0, 0.3, 2, 9]) {
      const front = frontOf(n, theta)
      const best = Array.from({ length: n }, (_, i) => Math.cos((TAU * i) / n + theta)).indexOf(
        Math.max(...Array.from({ length: n }, (_, i) => Math.cos((TAU * i) / n + theta))),
      )
      assert.equal(front, best, `front of ${n} at ${theta}`)
      for (let i = 0; i < n; i++) {
        const aim = aimAt(i, n, theta)
        assert.equal(frontOf(n, aim), i, `aim at ${i}`)
        assert.ok(Math.abs(aim - theta) <= Math.PI + 1e-9, 'the short way round')
      }
    }
  }
  near(wrap(Math.PI), Math.PI, 1e-12, 'wrap π')
  near(wrap(-Math.PI), Math.PI, 1e-12, 'wrap −π')
  near(wrap(7), 7 - TAU, 1e-12, 'wrap 7')
})

const run = (spin: ReturnType<typeof startSpin>, seconds: number, fps: number, still = false) => {
  let rest = false
  for (let k = 0; k < Math.round(seconds * fps); k++) rest = step(spin, 1 / fps, still)
  return rest
}

test('on its own it eases up to a turn every 39 seconds, and under reduced motion it comes to rest', () => {
  const spin = startSpin()
  run(spin, 0.625, 60)
  near(spin.v, RING.drift * (1 - Math.exp(-1)), 0.002, 'a time constant of 0.625s')
  run(spin, 10, 60)
  near(spin.v, 0.16, 1e-4, 'the drift')
  const from = spin.theta
  run(spin, TAU / RING.drift, 60)
  near(wrap(spin.theta - from), 0, 0.01, 'once round in 39.3s')

  assert.equal(run(spin, 10, 60, true), true, 'it sleeps once still')
  assert.equal(spin.v, 0)
  // A slow frame is one short step, never a leap.
  const slow = startSpin()
  slow.v = RING.drift
  step(slow, 1, false)
  near(slow.theta, RING.drift * RING.maxStep, 1e-3, 'a 1s frame moves 50ms')
})

test('a photo brought round glides to the front the same at any frame rate, then the drift takes over', () => {
  const at = (fps: number) => {
    const spin = startSpin()
    spin.aim = aimAt(3, 15, 0)
    run(spin, 1, fps)
    return spin
  }
  near(at(30).theta, at(144).theta, 1e-9, '30 and 144 fps')
  const spin = at(60)
  run(spin, 12, 60, true)
  assert.equal(spin.aim, null)
  assert.equal(frontOf(15, spin.theta), 3)
})

test('a hand stops the ring, turns it one for one past the dead zone, and throws it', () => {
  const radius = 0.45 * 1216
  const spin = startSpin()
  spin.v = RING.drift
  const hold = press(spin, 500, 0)
  assert.equal(spin.v, 0, 'a press stops it')
  assert.equal(drag(spin, hold, 505, 16, radius), false, 'still in the dead zone')
  assert.equal(spin.theta, 0)
  assert.equal(drag(spin, hold, 520, 32, radius), true)
  // The front photo has followed the pointer from where it went down.
  near(place(0, 15, spin.theta, 1216, 900).x, 20, 0.01, 'one for one')
  // Measured: 400px turns it 41.9° on a laptop.
  const far = startSpin()
  const farHold = press(far, 500, 0)
  for (let k = 1; k <= 20; k++) drag(far, farHold, 500 + k * 20, k * 16, radius)
  near(far.theta / DEG, 41.9, 0.1, '400px')

  // Thrown leftwards: it keeps going, and drifts that way afterwards.
  const thrown = startSpin()
  const throwHold = press(thrown, 500, 0)
  for (let k = 1; k <= 10; k++) drag(thrown, throwHold, 500 - k * 20, k * 16, radius)
  release(thrown, throwHold, 170)
  assert.ok(thrown.v < -1, `thrown at ${thrown.v}`)
  assert.equal(thrown.dir, -1)

  // Let go after holding still: it stays put, and keeps the way it drifted before.
  const held = startSpin()
  const heldHold = press(held, 500, 0)
  drag(held, heldHold, 560, 16, radius)
  release(held, heldHold, 200)
  assert.equal(held.v, 0)
  assert.equal(held.dir, 1)
})

test('a photo keeps its own shape within bounds', () => {
  assert.equal(cardAspect(720, 480), 1.5)
  assert.equal(cardAspect(480, 720), 2 / 3)
  assert.equal(cardAspect(4000, 1000), RING.aspect.max)
  assert.equal(cardAspect(500, 2000), RING.aspect.min)
  assert.equal(cardAspect(0, 0), 1.5)
})
