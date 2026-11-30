// The Founders Circle's field, in 3D with three.js. Loaded on its own (FieldScene imports this
// module dynamically), so three only reaches the browser on the Founders page.
//
// Tens of thousands of points make a living surface that rolls slowly into the fog: everyone at
// Proto. At its center a ring of the same points rises out of the surface and glows mint: the
// Circle, part of the same ground and standing apart from it. The first time it's seen the camera
// comes down from overhead, the field lights outward from the center and the ring rises.
//
// The field builds things. Every so often thousands of points near the center lift off, swirl up
// and assemble into a shape (Saturn and its ring, a trefoil knot, a spiral galaxy, a double helix,
// a rocket with a flickering flame) and flow from one into the next, ending on the Proto mark,
// turned to face the camera, before they pour back down into the field. The flat ones (Saturn's
// ring, the galaxy) tip toward the camera so they never read edge-on. The mark is read from
// /proto-seal.svg; if it can't be, the field ends on the rocket. The camera circles slowly on its
// own and looks up at whatever is being built.
//
// It answers the pointer. The points under it rise into a glowing hill. Pressing and holding
// charges: the points there spiral up into a turning column, and letting go sends a shockwave out
// whose size is the charge. A quick click sends a small one. Dragging spins the field the way the
// hand moves and leaves it there; a flick keeps it spinning, slowing to a stop. Given `onApply`, the ring is a way in: pointing at it lifts it and clicking it calls
// `onApply`; without one it's part of the field like any other point. Every few
// seconds a scan line sweeps the field from the horizon in. It only draws while it's on screen,
// and every ease runs on elapsed time, so it moves the same at any frame rate.

import * as THREE from 'three'

const HALF_WIDTH = 32
const NEAR = 16
const FAR = -62
const FOG = 0.04
/** The Circle's ring, on the floor around the center. */
const RING = 3.2

const PULSES = 8
const PULSE_LIFE = 5
/** How long a full charge takes, in seconds. */
const CHARGE_TIME = 1.4
/** How long the arrival takes, in milliseconds. */
const BOOT_MS = 2800
/** A scan line crosses the field every this many seconds, taking SCAN_TIME of them. */
const SCAN_EVERY = 9
const SCAN_TIME = 3.2
/** The camera's own slow turn round the field, in radians a second. */
const ORBIT_SPEED = 0.05
/** How far a drag turns the camera: radians per screen width dragged (about two-thirds of a turn). */
const DRAG_TURN = 4
/** How quickly a flick's spin dies away, per second, and the fastest a flick can spin. */
const SPIN_FRICTION = 2.4
const SPIN_MAX = 6

/**
 * What the field builds, in order: each shape's id in the shader and how many seconds it holds,
 * with MORPH seconds between, after REST seconds as a plain field. Then it all pours back down and
 * starts again. The Proto mark (LOGO) closes the run, held longest, once it has loaded.
 */
interface Stage {
  id: number
  hold: number
}
/** The Proto mark's id: past every shape's, so the shader can tell it apart. */
const LOGO = 9
/** Saturn, the trefoil knot, the galaxy, the double helix, the rocket (shapeAt in the shader). */
const SHAPE_STAGES: readonly Stage[] = [
  { id: 0, hold: 4.6 },
  { id: 1, hold: 4.6 },
  { id: 2, hold: 4.8 },
  { id: 3, hold: 4.4 },
  { id: 4, hold: 4.6 },
]
const LOGO_STAGE: Stage = { id: LOGO, hold: 7.5 }
const REST = 5
const RISE = 2.2
const MORPH = 2
const FALL = 2.6
/** The Proto mark's file, and its viewBox: x, y, width and height. */
const LOGO_FILE = '/proto-seal.svg'
const LOGO_BOX = [-4, -4, 108, 108] as const
/** How wide the mark is built, in the field's units. */
const LOGO_SIZE = 5.4

const VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  attribute vec3 aLogo;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uFog;
  uniform float uBoot;
  uniform vec2 uPointer;
  uniform float uPointerOn;
  uniform float uCharge;
  uniform float uRingHover;
  uniform float uScan;
  uniform float uBuild;
  uniform float uShapeA;
  uniform float uShapeB;
  uniform float uShapeMix;
  uniform float uCamAngle;
  uniform vec4 uPulses[${PULSES}];
  varying float vAlpha;
  varying float vMint;
  varying float vScan;

  const float TAU = 6.2831853;
  const vec3 BUILD_CENTER = vec3(0.0, 3.1, 0.0);

  float terrain(vec2 p, float t) {
    return 0.22 * sin(p.x * 0.23 + t * 0.35) * cos(p.y * 0.19 - t * 0.27)
      + 0.12 * sin((p.x + p.y) * 0.55 + t * 0.6)
      + 0.05 * sin(p.x * 1.3 - p.y * 0.9 + t * 1.1);
  }

  // A point on the unit sphere's surface, from two random numbers.
  vec3 onSphere(float a, float b) {
    float phi = acos(2.0 * b - 1.0);
    return vec3(sin(phi) * cos(a), cos(phi), sin(phi) * sin(a));
  }

  // A point's place on one of the shapes, from its own random numbers. Around BUILD_CENTER. Only
  // points with aSeed.z under 0.55 build the shapes, so z is that share stretched back to 0 to 1:
  // without it the second strand of the helix got one point in ten.
  vec3 shapeAt(float id, vec4 s, float t) {
    float u = s.x * TAU;
    float v = s.y;
    float z = min(s.z / 0.55, 0.999);
    if (id < 0.5) {
      // Saturn: the planet, and a flat ring with a gap in it (tipped toward the camera in placed).
      if (z < 0.4) return 1.4 * onSphere(u, v);
      float rr = 2.15 + 0.95 * v;
      rr += step(2.7, rr) * 0.16;
      return vec3(rr * cos(u), (s.w - 0.5) * 0.06, rr * sin(u));
    } else if (id < 1.5) {
      // A trefoil knot, a fuzzy tube round its line.
      vec3 k = vec3(sin(u) + 2.0 * sin(2.0 * u), cos(u) - 2.0 * cos(2.0 * u), -sin(3.0 * u));
      return k * 0.78 + vec3(0.0, 0.35, 0.0) + 0.24 * onSphere(v * TAU, s.w);
    } else if (id < 2.5) {
      // A spiral galaxy: a bright bulge and two arms winding out (tipped toward the camera).
      if (z < 0.2) return onSphere(u, v) * vec3(1.0, 0.5, 1.0) * 0.8 * sqrt(s.w);
      float rr = 0.5 + 2.8 * v;
      float arm = floor(s.w * 2.0) * 3.14159;
      float a = rr * 1.4 + arm + (fract(s.x * 13.7) - 0.5) * (0.45 + 0.25 * v);
      return vec3(cos(a) * rr, (fract(s.x * 7.1) - 0.5) * 0.16, sin(a) * rr);
    } else if (id < 3.5) {
      // A double helix.
      float strand = step(0.5, z) * 3.14159;
      float y = (v - 0.5) * 5.2;
      float a = y * 1.5 + strand;
      float radius = 1.15 + 0.14 * sin(u * 3.0);
      return vec3(cos(a) * radius, y, sin(a) * radius) + 0.1 * vec3(cos(u), 0.0, sin(u));
    }
    // A rocket, nose up: the body, a rounded nose, three fins and a flame that flickers.
    vec3 p;
    if (z < 0.48) {
      p = vec3(0.62 * cos(u), -1.5 + 2.5 * v, 0.62 * sin(u));
    } else if (z < 0.64) {
      float rr = 0.62 * sqrt(1.0 - v);
      p = vec3(rr * cos(u), 1.0 + 1.5 * v, rr * sin(u));
    } else if (z < 0.84) {
      float fin = floor(s.w * 3.0) * TAU / 3.0 + 0.5;
      float outward = v;
      float up = fract(s.x * 5.3);
      float rr = 0.62 + 0.9 * outward;
      p = vec3(cos(fin) * rr, -1.7 + outward * 0.3 + up * (1.4 - outward * 1.15), sin(fin) * rr);
    } else {
      float flick = 1.0 + 0.3 * sin(t * 13.0 + s.w * 25.0);
      float rr = 0.48 * (1.0 - v) * sqrt(fract(s.x * 9.1));
      p = vec3(rr * cos(u), -1.6 - v * 1.35 * flick, rr * sin(u));
    }
    return p + vec3(0.0, 0.25, 0.0);
  }

  vec3 turnY(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  }

  // Tips a shape about the x axis, so a flat one lying in the floor's plane leans toward +z.
  vec3 tipX(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  }

  // A shape in place, turning: each spins slowly about its own axis. The flat ones (Saturn's ring,
  // the galaxy) and the Proto mark (its points' own aLogo) then turn to face the camera wherever
  // it is, so they never read edge-on or backwards.
  vec3 placed(float id, vec4 s, float t) {
    if (id > ${(LOGO - 0.5).toFixed(1)}) return turnY(aLogo, -uCamAngle);
    vec3 p = turnY(shapeAt(id, s, t), t * 0.35 + s.w * 0.04);
    if (id < 0.5) return turnY(tipX(p, 0.6), -uCamAngle);
    if (id > 1.5 && id < 2.5) return turnY(tipX(p, 1.1), -uCamAngle);
    return p;
  }

  void main() {
    vec3 p = position;
    float t = uTime;
    float r = length(p.xz);

    // The Circle: a ring rising out of the field, calm water inside it. Squares written out:
    // pow() is undefined for a negative base in GLSL.
    float fromRing = r - ${RING.toFixed(1)};
    float ring = exp(-fromRing * fromRing / 0.16);
    float inside = 1.0 - smoothstep(${(RING - 0.7).toFixed(1)}, ${(RING - 0.2).toFixed(1)}, r);
    float h = terrain(p.xz, t) * (1.0 - inside * 0.85);
    float crest = 0.7 + 0.12 * sin(t * 1.6 + atan(p.z, p.x) * 6.0) + 0.45 * uRingHover;
    h += ring * uBoot * crest;

    // Shockwaves: rings running out from where they started, as big as their charge.
    float wave = 0.0;
    for (int i = 0; i < ${PULSES}; i++) {
      float age = t - uPulses[i].z;
      if (age > 0.0 && age < ${PULSE_LIFE.toFixed(1)}) {
        float d = length(p.xz - uPulses[i].xy);
        float off = d - age * (7.0 + 3.0 * uPulses[i].w);
        wave += exp(-off * off / (0.8 + uPulses[i].w)) * (1.0 - age / ${PULSE_LIFE.toFixed(1)}) * uPulses[i].w;
      }
    }
    h += wave * 0.4;

    // The pointer: a hill under it. Held down, the points there spiral up into a column.
    vec2 away = p.xz - uPointer;
    float d2 = dot(away, away);
    float near = uPointerOn * exp(-d2 / 3.2);
    float core = uPointerOn * uCharge * exp(-d2 / 1.6);
    float turn = core * (2.0 + t * 3.0);
    vec2 turned = vec2(cos(turn) * away.x - sin(turn) * away.y, sin(turn) * away.x + cos(turn) * away.y);
    p.xz = uPointer + mix(away, turned * (1.0 - 0.55 * core), core);
    h += near * 0.75 + core * 3.4;
    p.y = h;

    // Building: about half the points near the center (never the ring's) lift off and take their
    // place on the shape, each leaving at its own moment and arcing up on the way. For the Proto
    // mark every point near the center joins in, so it reads solid: the rest rise from the floor
    // as the shape before it turns into the mark.
    float logo = (uShapeA > ${(LOGO - 0.5).toFixed(1)} ? 1.0 - uShapeMix : 0.0) + (uShapeB > ${(LOGO - 0.5).toFixed(1)} ? uShapeMix : 0.0);
    float shapeBuilder = step(aSeed.z, 0.55) * (1.0 - smoothstep(7.0, 12.0, r));
    float logoBuilder = 1.0 - smoothstep(10.0, 15.0, r);
    float builder = mix(shapeBuilder, logoBuilder, logo) * (1.0 - ring);
    float lifted = clamp((uBuild - aSeed.w * 0.4) / 0.6, 0.0, 1.0) * builder;
    lifted = lifted * lifted * (3.0 - 2.0 * lifted);
    vec3 shape = mix(placed(uShapeA, aSeed, t), placed(uShapeB, aSeed, t), uShapeMix) + BUILD_CENTER;
    shape += 0.04 * vec3(sin(t * 2.0 + aSeed.x * 40.0), cos(t * 1.7 + aSeed.y * 40.0), sin(t * 1.3 + aSeed.z * 40.0));
    vec3 arc = vec3(0.0, sin(lifted * 3.14159) * 1.6, 0.0);
    p = mix(p, shape, lifted) + arc * builder * step(0.001, lifted) * step(lifted, 0.999);

    // The scan line, sweeping in from the horizon.
    float fromScan = p.z - uScan;
    float scan = exp(-fromScan * fromScan / 0.3) * (1.0 - lifted);

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float depth = -view.z;
    float lift = clamp(ring * uBoot + near + core + wave + lifted * 0.8, 0.0, 1.5);
    float mark = lifted * logo;
    gl_PointSize = uSize * uPixelRatio * (1.0 + lift * 0.6 + scan * 0.6 + mark * 0.5) / depth;
    float fog = 1.0 - exp(-uFog * uFog * depth * depth);
    // On arrival the field comes on outward from the center.
    float reach = uBoot * 80.0;
    float on = 1.0 - smoothstep(reach - 8.0, reach, r);
    float shimmer = 0.5 + 0.5 * sin(t * 3.0 + aSeed.x * 30.0);
    // The Proto mark is drawn white, as it is everywhere else; the other shapes shimmer mint.
    vMint = clamp(ring * uBoot * (0.75 + 0.25 * uRingHover) + near * 0.8 + core + wave * 0.9 + lifted * (1.0 - logo) * (0.25 + 0.35 * shimmer), 0.0, 1.0);
    vScan = max(scan, mark * 0.6);
    vAlpha = max(on, lifted) * (1.0 - fog) * (0.42 + 0.58 * clamp(lift + scan * 0.8 + mark, 0.0, 1.0));
  }
`

const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uAccent;
  varying float vAlpha;
  varying float vMint;
  varying float vScan;

  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = 1.0 - smoothstep(0.16, 0.5, r);
    if (a <= 0.0) discard;
    vec3 color = mix(uColor, uAccent, vMint);
    color = mix(color, vec3(1.0), vScan * 0.55);
    gl_FragColor = vec4(color, a * vAlpha);
    #include <colorspace_fragment>
  }
`

/** A small, steady random source, so the field's points are scattered the same way every time. */
function random(seed: number) {
  const state = { value: seed >>> 0 }
  return () => {
    state.value = (Math.imul(state.value, 1664525) + 1013904223) >>> 0
    return state.value / 4294967296
  }
}

function fieldGeometry(step: number): { geometry: THREE.BufferGeometry; count: number } {
  const positions: number[] = []
  const seeds: number[] = []
  const next = random(7)
  for (let z = FAR; z <= NEAR; z += step) {
    for (let x = -HALF_WIDTH; x <= HALF_WIDTH; x += step) {
      positions.push(x, 0, z)
      seeds.push(next(), next(), next(), next())
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4))
  // Each point's place in the Proto mark, filled in once the mark has loaded (see loadLogo).
  geometry.setAttribute('aLogo', new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3))
  return { geometry, count: positions.length / 3 }
}

/**
 * Reads the Proto mark, fills it on a small canvas, and gives every point a random spot inside it,
 * with a little depth so it reads as solid in 3D. Resolves false if the mark can't be read.
 */
async function loadLogo(geometry: THREE.BufferGeometry): Promise<boolean> {
  try {
    const response = await fetch(LOGO_FILE)
    if (!response.ok) return false
    const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml')
    const shape = svg.querySelector('path')?.getAttribute('d')
    if (!shape) return false

    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return false
    const [left, top, width, height] = LOGO_BOX
    const scale = size / Math.max(width, height)
    context.setTransform(scale, 0, 0, scale, -left * scale, -top * scale)
    context.fillStyle = '#fff'
    context.fill(new Path2D(shape), 'evenodd')

    const pixels = context.getImageData(0, 0, size, size).data
    const filled: number[] = []
    for (let i = 0; i < size * size; i++) if (pixels[i * 4 + 3]! > 127) filled.push(i)
    if (filled.length === 0) return false

    const attribute = geometry.getAttribute('aLogo') as THREE.BufferAttribute
    const next = random(11)
    for (let i = 0; i < attribute.count; i++) {
      const pixel = filled[Math.floor(next() * filled.length)]!
      const u = ((pixel % size) + next()) / size
      const v = (Math.floor(pixel / size) + next()) / size
      attribute.setXYZ(i, (u - 0.5) * LOGO_SIZE, (0.5 - v) * LOGO_SIZE, (next() - 0.5) * 0.32)
    }
    attribute.needsUpdate = true
    return true
  } catch {
    return false
  }
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const easeOut = (value: number) => 1 - Math.pow(1 - clamp01(value), 3)
const smooth = (value: number) => {
  const x = clamp01(value)
  return x * x * (3 - 2 * x)
}
/** A signed coordinate with a fixed width, for the readout: "+12.40", "−03.10". */
const coordinate = (value: number) => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(2).padStart(5, '0')}`

/** Where the build stands at `time`: how lifted, which shapes and how far between them. */
function buildAt(time: number, stages: readonly Stage[]) {
  const first = stages[0]!.id
  const last = stages[stages.length - 1]!.id
  const span = stages.reduce((sum, stage) => sum + stage.hold, 0) + (stages.length - 1) * MORPH
  const t = time % (REST + RISE + span + FALL)
  if (t < REST) return { lift: 0, a: first, b: first, mix: 0, shape: -1 }
  if (t < REST + RISE) return { lift: smooth((t - REST) / RISE), a: first, b: first, mix: 0, shape: first }
  const built = t - REST - RISE
  if (built >= span) return { lift: 1 - smooth((built - span) / FALL), a: last, b: last, mix: 0, shape: -1 }
  let into = built
  for (let index = 0; index < stages.length; index++) {
    const stage = stages[index]!
    if (into < stage.hold) return { lift: 1, a: stage.id, b: stage.id, mix: 0, shape: stage.id }
    into -= stage.hold
    const after = stages[index + 1]
    if (after) {
      if (into < MORPH) {
        const mix = smooth(into / MORPH)
        return { lift: 1, a: stage.id, b: after.id, mix, shape: mix < 0.5 ? stage.id : after.id }
      }
      into -= MORPH
    }
  }
  return { lift: 1, a: last, b: last, mix: 0, shape: last }
}

export interface FieldLabels {
  /** The readout while a charge builds. */
  charge: string
}

export interface FieldOptions {
  /** After the first frame, with how many points the field has. */
  onReady: (points: number) => void
  /** Someone clicked the Circle. Leave it out where the ring shouldn't be a link. */
  onApply?: () => void
  /** Where to write the pointer's position on the field, as it moves. */
  readout?: HTMLElement | null
  labels: FieldLabels
  /** The camera's vertical field of view in degrees. Wider draws everything smaller. */
  fov?: number
}

/**
 * Draws the field into `host`, sized to it. On the host's parent it sets `data-hover` while the
 * pointer is on the Circle, `data-charging` while a charge is building, and `data-touched` after
 * the first move or press.
 * Returns a function that stops it and frees everything it made.
 */
export function mountField(host: HTMLElement, { onReady, onApply, readout, labels, fov = 36 }: FieldOptions): () => void {
  const frame = host.parentElement ?? host
  const css = getComputedStyle(host)
  const mint = new THREE.Color(css.getPropertyValue('--mint').trim() || '#9df0a8')
  const frost = new THREE.Color(css.getPropertyValue('--frost').trim() || '#ffffff')

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(0x000000, 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const canvas = renderer.domElement
  // Sideways drags turn the camera; up and down still scroll the page.
  canvas.style.touchAction = 'pan-y'
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200)

  // Fewer points on a phone.
  const { geometry, count } = fieldGeometry(window.innerWidth < 700 ? 0.42 : 0.32)
  const pulses = Array.from({ length: PULSES }, () => new THREE.Vector4(0, 0, -100, 0))
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uSize: { value: 24 },
      uFog: { value: FOG },
      uBoot: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 60) },
      uPointerOn: { value: 0 },
      uCharge: { value: 0 },
      uRingHover: { value: 0 },
      uScan: { value: 999 },
      uBuild: { value: 0 },
      uShapeA: { value: 0 },
      uShapeB: { value: 0 },
      uShapeMix: { value: 0 },
      uCamAngle: { value: 0 },
      uPulses: { value: pulses },
      uColor: { value: frost },
      uAccent: { value: mint },
    },
  })
  scene.add(new THREE.Points(geometry, material))

  // The Proto mark joins the run once it has loaded; until then (or if it can't be read) the field
  // ends on the rocket.
  const stages = { list: SHAPE_STAGES }
  void loadLogo(geometry).then((loaded) => {
    if (loaded) stages.list = [...SHAPE_STAGES, LOGO_STAGE]
  })

  // The camera: where it's going and where it is, eased toward each other. It starts overhead,
  // for the arrival, and then circles on its own.
  const target = { angle: 0, radius: 12.5, height: 4.2, lookY: 0.3 }
  const current = { angle: -0.9, radius: 5, height: 24, lookY: 0.3 }
  const look = new THREE.Vector3(0, 0.3, 0)

  const pointer = {
    pageX: 0,
    pageY: 0,
    ndc: new THREE.Vector2(),
    inside: false,
    onField: new THREE.Vector2(0, 60),
    fieldTarget: new THREE.Vector2(0, 60),
    strength: 0,
    overCircle: false,
  }
  const press = { down: false, lastX: 0, lastAt: 0, moved: 0, charge: 0, dragging: false }
  /** What's left of a flick: radians per second, slowing to a stop. */
  const spin = { velocity: 0 }
  const raycaster = new THREE.Raycaster()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const hit = new THREE.Vector3()
  const loop = { frame: 0, running: false, ready: false, start: performance.now(), boot: -1, last: 0, pulse: 0, ticks: 0, orbit: 0, pan: 0 }

  const seconds = () => (performance.now() - loop.start) / 1000

  const pulseAt = (x: number, z: number, strength: number) => {
    pulses[loop.pulse]!.set(x, z, seconds(), strength)
    loop.pulse = (loop.pulse + 1) % PULSES
  }

  /** Where the pointer is on the field, and whether it's on the Circle. */
  const aim = () => {
    raycaster.setFromCamera(pointer.ndc, camera)
    const onGround = raycaster.ray.intersectPlane(ground, hit)
    if (onGround && hit.length() < 70) {
      pointer.fieldTarget.set(hit.x, hit.z)
      pointer.overCircle = Math.hypot(hit.x, hit.z) < RING + 0.9
    } else {
      pointer.overCircle = false
    }
    return Boolean(onGround)
  }

  const toLocal = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    pointer.ndc.set((x / box.width) * 2 - 1, -(y / box.height) * 2 + 1)
  }

  const onWindowPointer = (event: PointerEvent) => {
    pointer.pageX = (event.clientX / window.innerWidth) * 2 - 1
    pointer.pageY = (event.clientY / window.innerHeight) * 2 - 1
  }

  const onMove = (event: PointerEvent) => {
    frame.dataset.touched = ''
    pointer.inside = true
    toLocal(event)
    if (!press.down) return
    const dx = event.clientX - press.lastX
    const seconds = Math.max(0.004, (event.timeStamp - press.lastAt) / 1000)
    press.lastX = event.clientX
    press.lastAt = event.timeStamp
    press.moved += Math.abs(dx)
    // Past a few pixels sideways (a few more for a finger, so a tap stays a tap), a press is a
    // drag: it spins the field, and the charge lets go.
    if (press.moved > (event.pointerType === 'touch' ? 8 : 3)) {
      press.dragging = true
      press.charge = 0
      // Grab and pull: the field turns the way the hand moves, the same amount on any screen, and
      // stays where it's left (the camera's own slow circle carries on from there).
      const turn = (-dx * DRAG_TURN) / Math.max(1, canvas.clientWidth)
      loop.orbit += turn
      // The hand's speed, smoothed over the last few moves, for the spin after letting go.
      spin.velocity = spin.velocity * 0.5 + (turn / seconds) * 0.5
    }
  }

  const onDown = (event: PointerEvent) => {
    frame.dataset.touched = ''
    pointer.inside = true
    toLocal(event)
    aim()
    press.down = true
    press.lastX = event.clientX
    press.lastAt = event.timeStamp
    press.moved = 0
    press.charge = 0
    press.dragging = false
    // Grabbing a spinning field stops it.
    spin.velocity = 0
    canvas.setPointerCapture(event.pointerId)
  }

  const onUp = (event: PointerEvent) => {
    if (!press.down) return
    press.down = false
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    if (press.dragging) {
      press.dragging = false
      // A flick spins on; a hand that stopped before letting go leaves the field still.
      const flicked = event.timeStamp - press.lastAt < 80
      spin.velocity = flicked ? Math.max(-SPIN_MAX, Math.min(SPIN_MAX, spin.velocity)) : 0
      return
    }
    toLocal(event)
    const onGround = aim()
    // On the Circle, a press is the way in. Anywhere else it sends a ring out, as big as the charge.
    if (onApply && pointer.overCircle && press.charge < 0.25) onApply()
    else if (onGround) pulseAt(pointer.onField.x, pointer.onField.y, 0.7 + press.charge * 1.8)
    press.charge = 0
  }

  const onLeave = () => {
    pointer.inside = false
    pointer.overCircle = false
  }

  const onCancel = () => {
    press.down = false
    press.dragging = false
    press.charge = 0
  }

  window.addEventListener('pointermove', onWindowPointer, { passive: true })
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onCancel)
  canvas.addEventListener('pointerleave', onLeave)

  const resize = () => {
    const { width, height } = host.getBoundingClientRect()
    if (width === 0 || height === 0) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(host)
  resize()

  const draw = (now: number) => {
    const time = seconds()
    // Every ease below runs on elapsed time, not frames, so it moves the same at any frame rate.
    const dt = Math.min(0.25, Math.max(0, time - loop.last))
    loop.last = time
    const follow = (perSecond: number) => 1 - Math.exp(-perSecond * dt)
    if (loop.boot < 0) loop.boot = now
    const boot = clamp01((now - loop.boot) / BOOT_MS)
    // The building starts its cycle once the arrival is done.
    const build = buildAt(Math.max(0, (now - loop.boot - BOOT_MS) / 1000), stages.list)

    // How far the section has scrolled through the screen, 0 as it enters and 1 as it leaves.
    const box = host.getBoundingClientRect()
    const progress = clamp01((window.innerHeight - box.top) / (window.innerHeight + box.height))

    // A flick's spin, slowing to a stop.
    if (!press.down && spin.velocity !== 0) {
      loop.orbit += spin.velocity * dt
      spin.velocity *= Math.exp(-SPIN_FRICTION * dt)
      if (Math.abs(spin.velocity) < 0.01) spin.velocity = 0
    }
    // The camera's own slow circle, once it has arrived.
    if (boot >= 1) loop.orbit += ORBIT_SPEED * dt
    target.angle = loop.orbit + (progress - 0.5) * 0.6 + pointer.pageX * 0.08
    target.radius = 13 - progress * 2.6 - build.lift * 1.2
    target.height = 4.4 - progress * 1.2 - pointer.pageY * 0.3 + 0.5 * Math.sin(time * 0.21) + build.lift * 0.6
    // While something is being built, the camera looks up at it. On a tall screen (a phone) it
    // looks higher still, so what's built stands low in the frame, under the page's words.
    target.lookY = 0.3 + build.lift * 2.4 + (camera.aspect < 0.85 ? 1.6 : 0)
    const ease = follow(boot < 1 ? 1.8 : 3.2)
    // Held, the field keeps up with the hand; otherwise the camera eases.
    current.angle += (target.angle - current.angle) * (press.dragging ? follow(18) : ease)
    current.radius += (target.radius - current.radius) * ease
    current.height += (target.height - current.height) * ease
    current.lookY += (target.lookY - current.lookY) * follow(1.6)
    // On a wide screen the page's words sit at the left, so the camera slides left (along its own
    // right-hand side) and what's being built stands well right of them.
    loop.pan += ((camera.aspect > 1.25 ? 2.7 : 0) - loop.pan) * follow(2)
    const rightX = Math.cos(current.angle)
    const rightZ = -Math.sin(current.angle)
    camera.position.set(
      Math.sin(current.angle) * current.radius - rightX * loop.pan,
      current.height,
      Math.cos(current.angle) * current.radius - rightZ * loop.pan,
    )
    look.set(-rightX * loop.pan, current.lookY, -rightZ * loop.pan)
    camera.lookAt(look)

    // The pointer on the field, followed smoothly.
    if (pointer.inside) aim()
    pointer.onField.lerp(pointer.fieldTarget, follow(15))
    const fieldOn = pointer.inside && !press.dragging ? 1 : 0
    pointer.strength += (fieldOn - pointer.strength) * follow(5)
    if (press.down && !press.dragging) press.charge = Math.min(1, press.charge + dt / CHARGE_TIME)

    const hovering = Boolean(onApply) && pointer.inside && pointer.overCircle && !press.down
    if (hovering) frame.dataset.hover = ''
    else delete frame.dataset.hover
    if (press.charge > 0.05) frame.dataset.charging = ''
    else delete frame.dataset.charging
    canvas.style.cursor = hovering ? 'pointer' : press.dragging ? 'grabbing' : 'grab'

    const uniforms = material.uniforms
    uniforms.uTime!.value = time
    uniforms.uBoot!.value = easeOut(boot * 1.1)
    uniforms.uPointer!.value = pointer.onField
    uniforms.uPointerOn!.value = pointer.strength
    uniforms.uCharge!.value = press.charge
    uniforms.uRingHover!.value += ((hovering ? 1 : 0) - uniforms.uRingHover!.value) * follow(6)
    uniforms.uBuild!.value = build.lift
    uniforms.uShapeA!.value = build.a
    uniforms.uShapeB!.value = build.b
    uniforms.uShapeMix!.value = build.mix
    uniforms.uCamAngle!.value = current.angle
    // The scan line: far to near, then a rest.
    const phase = (time % SCAN_EVERY) / SCAN_TIME
    uniforms.uScan!.value = boot >= 1 && phase < 1 ? FAR + (NEAR - FAR) * phase : 999

    // The readout, a few times a second: where the pointer is on the field, and any charge.
    loop.ticks += 1
    if (readout && loop.ticks % 4 === 0) {
      readout.textContent = pointer.inside
        ? `X ${coordinate(pointer.onField.x)}  Z ${coordinate(pointer.onField.y)}${press.charge > 0.05 ? `  ${labels.charge} ${Math.round(press.charge * 100)}%` : ''}`
        : ''
    }

    renderer.render(scene, camera)
    if (!loop.ready) {
      loop.ready = true
      onReady(count)
    }
    if (loop.running) loop.frame = requestAnimationFrame(draw)
  }

  const run = (on: boolean) => {
    if (on === loop.running) return
    loop.running = on
    cancelAnimationFrame(loop.frame)
    if (on) {
      loop.last = seconds()
      loop.frame = requestAnimationFrame(draw)
    }
  }

  // Changes can arrive batched (off screen, then on): the last one is the one that holds.
  const visible = { onScreen: false }
  const seen = new IntersectionObserver((entries) => {
    visible.onScreen = Boolean(entries.at(-1)?.isIntersecting)
    run(visible.onScreen && !document.hidden)
  })
  seen.observe(host)
  const onVisibility = () => run(visible.onScreen && !document.hidden)
  document.addEventListener('visibilitychange', onVisibility)

  return () => {
    run(false)
    seen.disconnect()
    sizes.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pointermove', onWindowPointer)
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('pointercancel', onCancel)
    canvas.removeEventListener('pointerleave', onLeave)
    delete frame.dataset.hover
    delete frame.dataset.charging
    geometry.dispose()
    material.dispose()
    renderer.dispose()
    canvas.remove()
  }
}
