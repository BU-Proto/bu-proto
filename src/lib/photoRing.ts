// The ring of photos round the ask at the foot of the landing: the nights people have already
// had, turning slowly round "Come build with us". Taken from the ring round "Beyond work" on
// andreas.vision, measured off its own code: the same path, depth, fade, drift, drag and throw. It
// isn't 3D there either, only flat positions worked out per photo, so it needs no 3D library here:
// each photo is a link placed with a transform (see components/PhotoRing).

import type { ProtoEvent } from '../../shared/api.ts'

export const RING = {
  /** Fewer photos than this and the ask stands on its own: a ring with gaps reads as broken. */
  min: 12,
  /** As many as the reference turns, 24° apart. */
  max: 15,
  /** Across the ring: x = sin t · 0.45 of the stage's width. */
  wide: 0.45,
  /** Down it: y = (0.3 + 0.7 cos t) · 0.33 of the stage's height, so the near side is the low one. */
  deep: 0.33,
  lift: 0.3,
  /** A photo at the back is this big beside one at the front. */
  back: 0.55,
  /** Past this depth (78° round from the front) a photo starts to fade, down to 0.18 at the back. */
  fade: 0.6,
  dim: 0.82,
  /** And to blur, up to 3px at the back, a little after it starts to fade. */
  blur: 3,
  blurFrom: 0.1,
  /** Its turn on its own, in radians a second: once round in 39 seconds. */
  drift: 0.16,
  /** How fast it eases to a new speed, per second: a time constant of 0.625s. */
  ease: 1.6,
  /** A press is a drag only once the pointer has gone this far, in px. */
  deadZone: 6,
  /** Let go after holding still this long (ms) and the ring stays put rather than thrown. */
  throwWindow: 80,
  /** A throw faster than this (radians a second) turns the ring its way from then on. */
  turns: 0.05,
  /** The longest step one frame takes, in seconds, so a slow frame never leaps. */
  maxStep: 0.05,
  /** The shapes a photo may take, width over height; past them it's cropped. */
  aspect: { min: 0.6, max: 1.8 },
} as const

const TAU = Math.PI * 2

/** One photo in the ring: the picture, the night it's from, and its name for screen readers. */
export interface RingPhoto {
  src: string
  /** The event it's from, so the photo opens that night's page. */
  event: Pick<ProtoEvent, 'title' | 'date'>
}

type Night = Pick<ProtoEvent, 'id' | 'title' | 'date' | 'gallery' | 'placeholder' | 'inviteOnly'>

/**
 * The ring's photos: from the galleries of nights that have happened, newest first, one from each
 * night in turn so no one night fills the ring, up to RING.max. Sample nights (placeholders) and
 * invite-only ones are left out: the ring is the room anyone can walk into.
 */
export function ringPhotos(events: readonly Night[], today: string): RingPhoto[] {
  const nights = events
    .filter((event) => event.date <= today && !event.placeholder && !event.inviteOnly && event.gallery.length > 0)
    .toSorted((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  const photos: RingPhoto[] = []
  const seen = new Set<string>()
  const rounds = Math.max(0, ...nights.map((night) => night.gallery.length))
  for (let round = 0; round < rounds && photos.length < RING.max; round++) {
    for (const night of nights) {
      const src = night.gallery[round]
      if (!src || seen.has(src)) continue
      seen.add(src)
      photos.push({ src, event: { title: night.title, date: night.date } })
      if (photos.length === RING.max) break
    }
  }
  return photos
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** An angle brought into (−π, π]. */
export const wrap = (angle: number) => angle - TAU * Math.ceil((angle - Math.PI) / TAU)

export interface Placed {
  /** From the stage's centre, in px, y down. */
  x: number
  y: number
  scale: number
  opacity: number
  /** In px. */
  blur: number
  /** 1 at the front, 0 at the back. */
  depth: number
  /** The near half, drawn over the heading and the line under it; the far half goes behind them. */
  front: boolean
}

/** Where photo `i` of `n` stands with the ring turned to `theta`, on a stage `width` × `height`. */
export function place(i: number, n: number, theta: number, width: number, height: number): Placed {
  const t = (TAU * i) / n + theta
  const cos = Math.cos(t)
  const depth = (1 + cos) / 2
  const k = clamp01((RING.fade - depth) / RING.fade)
  return {
    x: Math.sin(t) * RING.wide * width,
    y: (RING.lift + (1 - RING.lift) * cos) * RING.deep * height,
    scale: RING.back + (1 - RING.back) * depth,
    opacity: 1 - RING.dim * k,
    blur: RING.blur * clamp01((k - RING.blurFrom) / (1 - RING.blurFrom)),
    depth,
    front: depth >= 0.5,
  }
}

/** The photo nearest the front with the ring turned to `theta`. */
export const frontOf = (n: number, theta: number) => ((Math.round((-theta * n) / TAU) % n) + n) % n

/** The turn nearest `theta` that brings photo `i` of `n` to the front. */
export const aimAt = (i: number, n: number, theta: number) => theta - wrap((TAU * i) / n + theta)

export interface Spin {
  theta: number
  /** Radians a second. */
  v: number
  /** Which way it drifts: the way it was last thrown, or sent from the keyboard. */
  dir: 1 | -1
  /** A turn it's gliding to, to bring a photo to the front; null while it drifts. */
  aim: number | null
}

export const startSpin = (): Spin => ({ theta: 0, v: 0, dir: 1, aim: null })

/**
 * One frame of the ring on its own, `dt` seconds on. It glides to its aim if it has one, else
 * eases to its drift, or to a stop when it's `still` (reduced motion, or the keyboard is in it).
 * Returns whether it's at rest, so the frame loop can sleep.
 */
export function step(spin: Spin, dt: number, still: boolean): boolean {
  const s = Math.min(Math.max(dt, 0), RING.maxStep)
  const keep = Math.exp(-RING.ease * s)
  if (spin.aim !== null) {
    const next = spin.aim + (spin.theta - spin.aim) * keep
    spin.v = s > 0 ? (next - spin.theta) / s : spin.v
    spin.theta = next
    if (Math.abs(spin.aim - spin.theta) < 1e-4) {
      spin.theta = spin.aim
      spin.aim = null
    }
    return false
  }
  const target = still ? 0 : RING.drift * spin.dir
  spin.v = target + (spin.v - target) * keep
  spin.theta = wrap(spin.theta + spin.v * s)
  if (still && Math.abs(spin.v) < 5e-4) {
    spin.v = 0
    return true
  }
  return false
}

/** The pointer's hold on the ring: where it went down, and where it was last. */
export interface Hold {
  startX: number
  lastX: number
  /** ms */
  lastT: number
  dragging: boolean
}

/** A press on the ring stops it under the pointer, as a hand would. */
export function press(spin: Spin, x: number, t: number): Hold {
  spin.v = 0
  spin.aim = null
  return { startX: x, lastX: x, lastT: t, dragging: false }
}

/**
 * The pointer moved to `x` at `t` ms on a ring `radius` px across from its centre. Past the dead
 * zone the front photo follows it one for one; the speed it's going is kept for the throw.
 * Returns whether this is (now) a drag.
 */
export function drag(spin: Spin, hold: Hold, x: number, t: number, radius: number): boolean {
  if (!hold.dragging && Math.abs(x - hold.startX) < RING.deadZone) return false
  hold.dragging = true
  const turn = (x - hold.lastX) / radius
  const dt = (t - hold.lastT) / 1000
  spin.theta += turn
  if (dt > 0) spin.v = 0.6 * spin.v + 0.4 * (turn / dt)
  hold.lastX = x
  hold.lastT = t
  return true
}

/** Let go at `t` ms: thrown if it was still moving, its drift turned the way it was thrown. */
export function release(spin: Spin, hold: Hold, t: number) {
  if (t - hold.lastT > RING.throwWindow) spin.v = 0
  if (Math.abs(spin.v) > RING.turns) spin.dir = spin.v > 0 ? 1 : -1
}

/** A photo's shape for its card, width over height, kept within RING.aspect. */
export const cardAspect = (width: number, height: number) =>
  width > 0 && height > 0 ? Math.min(RING.aspect.max, Math.max(RING.aspect.min, width / height)) : 1.5
