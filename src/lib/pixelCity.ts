// The city at the end of the landing, as data. Once the globe has drawn back and the copy has come
// up, scrolling on takes the copy, the pins and the arcs away, drains the weather off the night and
// turns the globe back west until Boston faces the screen. Then it comes down on the city: the
// globe grows, evenly, a doubling for every few dozen px of scroll, as the light swings round
// behind it and the night side comes up, and Boston's lights come up out of that night, first as a
// web of streets, then as the river, the bridges and the blocks, until the blocks stand up as
// buildings. As it settles the ground bends into a little planet of its own, the horizon curving
// round the top of the screen the way the planet's lit edge curved across the cover, and the four
// campuses come in one after another, nearest first: Northeastern, Boston University across
// Kenmore, MIT across the river, and Harvard up the far bank.
//
// Nothing here is drawn: this keeps the stretch's timing, the camera (where the globe's disc is,
// how far it has come in and how the ground bends), the city's own frame on a screen, and where its
// pins fall. lib/bostonMap has the city's ground and buildings, lib/cityLight paints them in the
// print, and PixelHero measures, scrolls and prints.
//
// The camera is the globe's own, all the way down. The globe is drawn looking straight down at a
// place (pixelGlobe's View), a disc on the screen; the city is drawn the same way on a sphere of
// its own, its ground the city's plane wrapped round it from the camera's pole. While that sphere
// is the Earth, the city lands exactly where the globe has Boston, so one can take over from the
// other in place; then the sphere shrinks to a few kilometres across, and the plane bends into a
// dome with a horizon.

import { CITY_PLACES, type CityPlace, type LonLat } from '../content/places.ts'
import { viewOf, type Disc, type Vec, type View } from './pixelGlobe.ts'
import { clamp01 } from './pixelHero.ts'

/** Screens of scroll the city takes, after the globe's story. */
export const CITY_SCREENS = 2

/** The city's beats, as shares of its scroll. */
export const CITY_BEATS = {
  /** The copy, the pins and the arcs go. */
  out: [0, 0.08],
  /** The weather drains off the night, far samples first. */
  drain: [0.02, 0.3],
  /** The globe turns back west until Boston faces the screen. */
  turn: [0.03, 0.3],
  /** The light swings round behind the globe as it turns, and night falls on Boston. */
  dusk: [0.04, 0.26],
  /** The globe comes down on Boston, evenly in scale. */
  zoom: [0.16, 0.64],
  /** The ground bends into a dome and the view leans out over it toward the horizon. */
  dome: [0.5, 0.78],
  /** The windows come on. */
  lights: [0.6, 0.84],
  /** The campuses' pins and chips, one after another, the gaps closing as they go. */
  places: [
    [0.7, 0.75],
    [0.745, 0.795],
    [0.785, 0.835],
    [0.82, 0.87],
  ],
  /** The copy, a line at a time. */
  copy: [0.86, 0.94],
} as const

/** The Earth's radius, km. */
export const EARTH_KM = 6371

/**
 * The city's plane: kilometres east and north of a point on the Charles by the Harvard Bridge, as
 * the ground is at Boston's latitude. Everything of the city is laid out on it (lib/bostonMap).
 */
export const PLANE = { lon: -71.095, lat: 42.357, east: 111.32 * Math.cos((42.357 * Math.PI) / 180), north: 111.05 } as const

/** A place's point on the city's plane, km east and north. */
export const toPlane = ([lon, lat]: LonLat): [number, number] => [(lon - PLANE.lon) * PLANE.east, (lat - PLANE.lat) * PLANE.north]
/** And back. */
export const fromPlane = (e: number, n: number): LonLat => [PLANE.lon + e / PLANE.east, PLANE.lat + n / PLANE.north]

/**
 * How the city sits on a screen once the camera has settled: the camera's pole on the plane (the
 * dome's crown, `pole`) and where it is on the screen (`at`), the scale at the pole in CSS px a
 * km (`k`), the dome's radius in km (`R`), how far the view leans out toward the horizon and how
 * far it is turned from north up, anticlockwise, in radians (`lean`, `heading`), and how near the
 * camera is (`near`, cityCamera's).
 */
export type CityFrame = { pole: [number, number]; at: { x: number; y: number }; k: number; R: number; lean: number; heading: number; near: number }

/**
 * The framing. The view leans from straight down, so the far bank rises toward the horizon and the
 * buildings show their faces, further on a wide screen than on a phone, which looks down more
 * steeply so the campuses spread down its height (`lean`, a phone's then a wide screen's); and on
 * a phone it is turned (`heading`) so the line from Northeastern to Harvard runs up the screen.
 * The camera hangs `1 / near` of the dome's radii from its middle, so near things are bigger than
 * far ones: the foreground's buildings large and leaning out, the far skyline small and flat along
 * the horizon, as a lens looking down into a bowl sees a city. All four campuses show, with
 * `margin` km round them; a wider screen's crown is `east` km east of theirs, toward downtown
 * and the Zakim. Harvard is kept at most `far` of the way from the crown to the horizon, so it reads,
 * and the dome is never flatter than `flattest` km across.
 */
export const CITY_FRAME = {
  lean: [(28 * Math.PI) / 180, (44 * Math.PI) / 180],
  heading: [(26 * Math.PI) / 180, 0],
  near: 0.45,
  margin: [0.42, 0.3],
  east: 0.55,
  far: 0.7,
  flattest: 40,
} as const

/**
 * Where a point `angle` radians round the dome from the crown (up the screen positive), on the
 * crown's meridian, is up the screen from the disc's middle, in radii, for a view leaning `lean`
 * and a camera `near` (cityCamera): its height as seen, made larger the nearer it is.
 */
export const upOf = (angle: number, lean: number, near: number) => Math.sin(lean + angle) / (1 - near * Math.cos(lean + angle))
/** How far up the screen the horizon is from the disc's middle, in radii: where the camera's sight grazes the dome. */
export const horizonOf = (near: number) => 1 / Math.sqrt(1 - near * near)

/**
 * Where the city settles on a screen `width` CSS px wide, between `top` (under the copy, where
 * the horizon may come up to) and `bottom` (where the nearest campus may come down to).
 */
export function cityFrame(width: number, top: number, bottom: number, places: readonly CityPlace[] = CITY_PLACES): CityFrame {
  const { near, far, flattest } = CITY_FRAME
  const tall = Math.max(1, bottom - top)
  // Wider screens take in more of the city to the east, lean further out over it, and keep north up.
  const wide = clamp01((width / tall - 0.6) / (1.9 - 0.6))
  const lean = CITY_FRAME.lean[0] + (CITY_FRAME.lean[1] - CITY_FRAME.lean[0]) * wide
  const heading = CITY_FRAME.heading[0] + (CITY_FRAME.heading[1] - CITY_FRAME.heading[0]) * wide
  const [sideMargin, upMargin] = CITY_FRAME.margin
  // The campuses across the screen (u) and up it (v), the view turned by the heading.
  const ch = Math.cos(heading)
  const sh = Math.sin(heading)
  let u0 = Infinity
  let u1 = -Infinity
  let v0 = Infinity
  let v1 = -Infinity
  for (const place of places) {
    const [e, n] = toPlane(place.at)
    const u = e * ch + n * sh
    const v = -e * sh + n * ch
    u0 = Math.min(u0, u)
    u1 = Math.max(u1, u)
    v0 = Math.min(v0, v)
    v1 = Math.max(v1, v)
  }
  u0 -= sideMargin
  u1 += sideMargin
  v0 -= upMargin
  v1 += upMargin
  // A wider screen turns its crown a little east, toward downtown, which runs off its edge as the
  // near buildings do: only the campuses must fit.
  const pu = (u0 + u1) / 2 + CITY_FRAME.east * wide
  const pv = (v0 + v1) / 2
  const pole: [number, number] = [pu * ch - pv * sh, pu * sh + pv * ch]
  const half = Math.max(pu - u0, u1 - pu)
  const margin = Math.min(40, width * 0.05)
  const across = width / 2 - margin
  const below = pv - v0
  const above = v1 - pv
  const edge = Math.acos(near)
  // Down the screen: from the horizon to the near edge, for a dome R across, in radii.
  const down = (R: number) => horizonOf(near) - upOf(-below / R, lean, near)
  // Across it at the crown's row, in radii.
  const side = (R: number) => {
    const a = Math.min(Math.PI / 2, half / R)
    return Math.sin(a) / (1 - near * Math.cos(a) * Math.cos(lean))
  }
  // The dome as round as keeps Harvard clear of the horizon, and flatter only where a tall screen
  // asks it to be: the ratio of what it shows across to what it shows down, to the screen's. A wide
  // screen keeps the dome round and takes in more sky.
  const roundest = above / (far * (edge - lean))
  const want = across / tall
  let R: number = roundest
  if (want < 1 && side(roundest) / down(roundest) > want) {
    let lo = roundest
    let hi: number = flattest
    if (side(hi) / down(hi) > want) R = hi
    else {
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2
        if (side(mid) / down(mid) > want) lo = mid
        else hi = mid
      }
      R = (lo + hi) / 2
    }
  }
  const r = Math.min(tall / down(R), across / side(R))
  // The near edge on `bottom`, the horizon wherever that puts it.
  const cy = bottom + r * upOf(-below / R, lean, near)
  return { pole, at: { x: width / 2, y: cy - r * upOf(0, lean, near) }, k: r / R, R, lean, heading, near }
}

/**
 * The camera: the disc the city's sphere makes on the screen (`cx`, `cy`, `r`, CSS px), that
 * sphere's radius in km (`R`) and so the scale, `k` CSS px a km; the pole the plane is wrapped
 * round, on the plane and as the ground's up, east and north there (`U`, `E`, `N`, on the Earth);
 * the view, as the globe's; how near the camera is (`near`: it hangs 1 / near of the sphere's
 * radii from its middle, and 0 is the globe's own view from far off, where nothing is bigger for
 * being nearer); and the Earth's own disc, which the globe is drawn on, the same as the city's
 * while the city's sphere is the Earth.
 */
export type CityCamera = {
  cx: number
  cy: number
  r: number
  near: number
  R: number
  k: number
  pole: [number, number]
  U: Vec
  E: Vec
  N: Vec
  view: View
  earth: Disc
}

/** Everything about the city `progress` through its own scroll, 0 to 1. */
export type CityPose = {
  /** What's left of the story's own marks: the copy, the pins, the arcs. */
  keep: number
  /** How much of the weather has drained, 0 to 1. */
  drain: number
  /** How far the city's light has taken over from the globe's, 0 to 1. */
  mix: number
  /** How much of the globe's towns' light is left, 0 to 1. */
  towns: number
  /** How far round behind the globe its light has swung, at the least (globeLight's orbit). */
  dusk: number
  /**
   * Boston's own glow while the globe goes dark: through the dark between the globe's light going
   * and the city's streets coming there is always one light on the screen, the one the camera is
   * coming down on. It comes up on the globe as night falls on the city, a warm spark (`home`, 0
   * to 1), and grows as the camera comes in (`homeSize`, its radius in CSS px); as the city's own
   * light takes over from the globe's, the spark goes with the globe and the city carries on the
   * glow in its own cool light (`halo`, 0 to 1), until its streets are big enough to hold the eye.
   */
  home: number
  homeSize: number
  halo: number
  /** How far the windows have come on, 0 to 1. */
  lights: number
  /** How far each campus's pin and chip have come in, in CITY_PLACES' order. */
  shown: number[]
  /** How far the copy has come up, 0 to 1. */
  copy: number
  camera: CityCamera
}

const span = (v: number, [a, b]: readonly [number, number]) => clamp01((v - a) / (b - a))
const smooth01 = (t: number) => t * t * (3 - 2 * t)
/** Eased at both ends with no jolt at either: speed and its change both come in from nothing. */
const smoother01 = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
/** b less a in longitude, the short way round: -180 to 180. */
const lonFrom = (a: number, b: number) => ((((b - a + 180) % 360) + 360) % 360) - 180
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** a × p + b × q. */
const mixed = (a: Vec, p: number, b: Vec, q: number): Vec => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]

/**
 * The scale the city's light takes over from the globe's between, CSS px a km: from where the
 * metro round Boston is a few px across to where it is a patch of light a few dozen across.
 */
export const CITY_MIX = [0.045, 0.32] as const
/**
 * The scale the globe's own towns go out between, CSS px a km: before a town's few warm texels can
 * grow into blots, and gone by the time the city's lights come up in their place.
 */
export const CITY_TOWNS = [0.05, 0.3] as const

/**
 * Boston's glow through the dark (CityPose's home): its radius, CSS px, from a spark's to its
 * fullest, as the scale (CSS px a km) grows between `grow`, evenly in its log so it grows from the
 * first; and the scale it goes out between,
 * once the city's streets are a patch of light bigger than it is.
 */
export const HOME_GLOW = { size: [6, 44], grow: [0.031, 2.5], out: [1.6, 6] } as const
/** How far `lk` (a log) is between two scales, 0 to 1. */
const between = (lk: number, [a, b]: readonly [number, number]) => clamp01((lk - Math.log(a)) / (Math.log(b) - Math.log(a)))

/**
 * How the scale goes on the way down, as shares of the zoom: through the dark between the globe's
 * towns going out and the city's streets coming up, where the screen holds only Boston growing out
 * of the night as a patch of light (CITY_PASS, CSS px a km), it goes faster, in `pass` of the
 * zoom, and spends what that saves on the globe going dark and on the city's streets and blocks.
 */
export const CITY_PASS = { scale: [0.22, 5], share: [0.27, 0.47] } as const

/**
 * The scale's log at `zoom` (0 to 1) of the way from `from` to `to` (logs too): through the knots
 * CITY_PASS puts, by a monotone cubic, so its speed never jumps and it never turns back.
 */
function scaleAt(from: number, to: number, zoom: number) {
  const span = to - from
  if (!(span > 0)) return from + span * zoom
  const a = clamp01((Math.log(CITY_PASS.scale[0]) - from) / span)
  const b = clamp01((Math.log(CITY_PASS.scale[1]) - from) / span)
  const xs = [0, CITY_PASS.share[0], CITY_PASS.share[1], 1]
  const ys = [0, Math.min(a, b - 0.01), Math.max(b, a + 0.01), 1]
  // Fritsch and Carlson's slopes: each knot's the mean of its two sides', none past three times either.
  const d = [0, 1, 2].map((i) => (ys[i + 1]! - ys[i]!) / (xs[i + 1]! - xs[i]!))
  const m = [d[0]!, (d[0]! + d[1]!) / 2, (d[1]! + d[2]!) / 2, d[2]!]
  for (let i = 0; i < 3; i++) {
    const di = d[i]!
    if (di === 0) {
      m[i] = m[i + 1] = 0
      continue
    }
    const al = m[i]! / di
    const be = m[i + 1]! / di
    const h = Math.hypot(al, be)
    if (h > 3) {
      m[i] = (3 * al * di) / h
      m[i + 1] = (3 * be * di) / h
    }
  }
  const z = clamp01(zoom)
  const i = z < xs[1]! ? 0 : z < xs[2]! ? 1 : 2
  const w = xs[i + 1]! - xs[i]!
  const t = (z - xs[i]!) / w
  const t2 = t * t
  const t3 = t2 * t
  const y = (2 * t3 - 3 * t2 + 1) * ys[i]! + (t3 - 2 * t2 + t) * w * m[i]! + (-2 * t3 + 3 * t2) * ys[i + 1]! + (t3 - t2) * w * m[i + 1]!
  return from + span * y
}

/**
 * The camera `progress` through the city's scroll (0 to 1), from the globe at `rest` looking at
 * `from` (where the story's view ended), to `frame` (cityFrame). The view turns from `from` to the
 * pole, then comes down on it: the scale grows by equal ratios, eased at both ends (smoother01),
 * and the pole is pinned on the screen to a point that moves from where the resting globe shows
 * it to where the frame has it, as far as the scale has come, so it never runs off the screen.
 * Then the sphere shrinks to the frame's dome, its curvature growing evenly, as the view leans
 * out toward the horizon.
 */
export function cityCamera(rest: Disc, from: LonLat, frame: CityFrame, progress: number): CityCamera {
  const [poleLon, poleLat] = fromPlane(frame.pole[0], frame.pole[1])
  const turn = smooth01(span(progress, CITY_BEATS.turn))
  const zoom = smoother01(span(progress, CITY_BEATS.zoom))
  const dome = smooth01(span(progress, CITY_BEATS.dome))
  const lon = from[0] + lonFrom(from[0], poleLon) * turn
  const lat = from[1] + (poleLat - from[1]) * turn
  const lean = frame.lean * dome
  const near = frame.near * dome
  // Looking straight down at the look, turned by the heading as it comes down, then leaning out.
  const look = viewOf([lon, lat])
  const h = frame.heading * zoom
  const ch = Math.cos(h)
  const sh = Math.sin(h)
  const east = mixed(look.east, ch, look.north, sh)
  const up = mixed(look.north, ch, look.east, -sh)
  const cl = Math.cos(lean)
  const sl = Math.sin(lean)
  const view: View = { east, north: mixed(look.forward, sl, up, cl), forward: mixed(look.forward, cl, up, -sl) }
  const flat = viewOf([poleLon, poleLat])
  const U = flat.forward
  const k0 = rest.r / EARTH_KM
  const k = Math.exp(scaleAt(Math.log(k0), Math.log(frame.k), zoom))
  const R = 1 / (1 / EARTH_KM + (1 / frame.R - 1 / EARTH_KM) * dome)
  // Where the pole is on the resting globe now, and where it is pinned.
  const ux = dot(U, view.east)
  const uy = dot(U, view.north)
  const px = rest.cx + rest.r * ux + (frame.at.x - (rest.cx + rest.r * ux)) * zoom
  const py = rest.cy - rest.r * uy + (frame.at.y - (rest.cy - rest.r * uy)) * zoom
  const r = R * k
  const er = EARTH_KM * k
  // Nearer, the pole is drawn bigger by as much, so the disc is put that much further off it.
  const big = 1 / (1 - near * dot(U, view.forward))
  return {
    cx: px - r * big * ux,
    cy: py + r * big * uy,
    r,
    near,
    R,
    k,
    pole: [frame.pole[0], frame.pole[1]],
    U,
    E: flat.east,
    N: flat.north,
    view,
    earth: { cx: px - er * ux, cy: py + er * uy, r: er },
  }
}

/** Everything about the city `progress` through its scroll (cityCamera, and the beats). */
export function cityPose(rest: Disc, from: LonLat, frame: CityFrame, progress: number): CityPose {
  const camera = cityCamera(rest, from, frame, progress)
  const lk = Math.log(camera.k)
  return {
    keep: 1 - smooth01(span(progress, CITY_BEATS.out)),
    drain: smooth01(span(progress, CITY_BEATS.drain)),
    mix: smooth01(clamp01((lk - Math.log(CITY_MIX[0])) / (Math.log(CITY_MIX[1]) - Math.log(CITY_MIX[0])))),
    towns: 1 - smooth01(clamp01((lk - Math.log(CITY_TOWNS[0])) / (Math.log(CITY_TOWNS[1]) - Math.log(CITY_TOWNS[0])))),
    dusk: smooth01(span(progress, CITY_BEATS.dusk)),
    home: smooth01(span(progress, CITY_BEATS.dusk)),
    homeSize: HOME_GLOW.size[0] + (HOME_GLOW.size[1] - HOME_GLOW.size[0]) * between(lk, HOME_GLOW.grow),
    halo: 1 - smooth01(between(lk, HOME_GLOW.out)),
    lights: smooth01(span(progress, CITY_BEATS.lights)),
    shown: CITY_BEATS.places.map((beat) => smooth01(span(progress, beat))),
    copy: smooth01(span(progress, CITY_BEATS.copy)),
    camera,
  }
}

/** A point on the screen, CSS px, how near it is (toward the viewer, in the sphere's radii) and whether it's in sight. */
export type Seen = { x: number; y: number; depth: number; seen: boolean }

/**
 * The plane's point (`e`, `n`, km) `h` km over the ground, as the camera sees it, into `out`. The
 * plane is wrapped round the sphere from the pole: a point d km from it lies d / R radians round.
 */
export function seeGround(camera: CityCamera, e: number, n: number, h: number, out: Seen): Seen {
  const { U, E, N, view, R, r, cx, cy } = camera
  const de = e - camera.pole[0]
  const dn = n - camera.pole[1]
  const d = Math.hypot(de, dn)
  const a = d / R
  const c = Math.cos(a)
  const s = d > 1e-12 ? Math.sin(a) / d : 1 / R
  const lift = 1 + h / R
  const px = (c * U[0] + s * (de * E[0] + dn * N[0])) * lift
  const py = (c * U[1] + s * (de * E[1] + dn * N[1])) * lift
  const pz = (c * U[2] + s * (de * E[2] + dn * N[2])) * lift
  const x = px * view.east[0] + py * view.east[1] + pz * view.east[2]
  const y = px * view.north[0] + py * view.north[1] + pz * view.north[2]
  const depth = px * view.forward[0] + py * view.forward[1] + pz * view.forward[2]
  const big = r / (1 - camera.near * depth)
  out.x = cx + x * big
  out.y = cy - y * big
  out.depth = depth
  out.seen = camera.near > 0 ? depth / lift > camera.near : depth > 0 || x * x + y * y > 1
  return out
}

/** How high over the ground each campus's pin stands, km: on its landmark's top, in CITY_PLACES' order. */
export const PLACE_LIFT = [0.03, 0.045, 0.06, 0.03] as const

/** Where each campus's pin is on the screen, as the globe's pins are (pixelGlobe's Point), into `out`. */
export function placesSeen(camera: CityCamera, places: readonly CityPlace[] = CITY_PLACES, out: Seen[] = [], height = 1): Seen[] {
  while (out.length < places.length) out.push({ x: 0, y: 0, depth: 0, seen: false })
  out.length = places.length
  for (let i = 0; i < places.length; i++) {
    const [e, n] = toPlane(places[i]!.at)
    seeGround(camera, e, n, (PLACE_LIFT[i] ?? 0.03) * height, out[i]!)
  }
  return out
}

