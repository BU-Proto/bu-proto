// The Founders Circle's field, in 3D with three.js. Loaded on its own (FieldScene imports this
// module dynamically), so three only reaches the browser on the Founders page.
//
// Tens of thousands of points make a living surface that rolls slowly into the fog: everyone at
// Proto. At its center a ring of the same points rises out of the surface and glows yellow: the
// Circle, part of the same ground and standing apart from it. The first time it's seen the camera
// comes down from overhead, the field lights outward from the center and the ring rises.
//
// The field builds things. Run after run, thousands of points near the center (and a few thousand
// kept hidden in the floor just for this) spiral up and assemble. No two visits get the same show:
// each run is a handful of builds drawn at random, in no order, from everything the field can make.
// That's the everyday shapes (Saturn and its ring, a trefoil knot, a spiral galaxy, a double helix,
// a rocket with a flickering flame) and the finds (see FINDS): a chip, Boston's skyline, a graphics
// card with its fans spinning, the Zakim, the Lorenz attractor, a black hole. Somewhere among them,
// once a run, is the Proto mark, read from /proto-seal.svg and built as a solid; when it comes
// first it's printed in from the bottom up with a yellow line at its edge, then held while a band of
// light crosses it. Each build blooms outward and swirls into the next, before it all pours back
// down into the field. The camera circles slowly on its own and looks up at whatever is being built.
//
// The rarer a find, the better the build and the less often it's drawn; the rarest (a launch, the
// Game of Life played on the floor) come only now and then. Typing a find's word anywhere on the
// page builds it next; so do five quick clicks on the field (a rare one) and a charge held well
// past full (an epic or legendary one).
//
// It answers the pointer. The points under it rise into a glowing hill. Pressing and holding
// charges: the points there spiral up into a turning column, and letting go sends a shockwave out
// whose size is the charge. A quick click sends a small one. Dragging spins the field the way the
// hand moves and leaves it there; a flick keeps it spinning, slowing to a stop. Given `onApply`,
// the ring is a way in: pointing at it lifts it and clicking it calls `onApply`; without one it's
// part of the field like any other point. Every few seconds a scan line sweeps the field from the
// horizon in. It only draws while it's on screen, and every ease runs on elapsed time, so it moves
// the same at any frame rate.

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
 * What the field builds. Each run is RUN_BUILDS builds drawn at random (see DRAW_WEIGHT), each by
 * its id in the shader and how many seconds it holds, with MORPH seconds between, and the Proto
 * mark (LOGO) at a place of its own among them; then it all pours back down and rests REST seconds
 * before the next run.
 */
interface Stage {
  id: number
  hold: number
}
/** How many builds a run draws, besides the Proto mark. */
const RUN_BUILDS = 5
/** The Proto mark's id: past every shape's, so the shader can tell it apart. */
const LOGO = 40
/** Saturn, the trefoil knot, the galaxy, the double helix, the rocket (shapeAt in the shader). */
const SHAPE_STAGES: readonly Stage[] = [
  { id: 0, hold: 4.6 },
  { id: 1, hold: 4.6 },
  { id: 2, hold: 4.8 },
  { id: 3, hold: 4.4 },
  { id: 4, hold: 4.6 },
]
/** The rocket's id: the launch, when it comes, takes its place. */
const ROCKET = 4
const LOGO_HOLD = 6.2
const REST = 5
/** The first run starts as soon as the arrival is done. */
const FIRST_REST = 0.4
const RISE = 2.2
/** The Proto mark prints in more slowly than a shape rises. */
const LOGO_RISE = 3.2
const MORPH = 2
const FALL = 2.6
/** The Proto mark's file, and its viewBox: x, y, width and height. */
const LOGO_FILE = '/proto-seal.svg'
const LOGO_BOX = [-4, -4, 108, 108] as const
/** How wide the mark is built, in the field's units, and how deep. */
const LOGO_SIZE = 4.6
const LOGO_DEPTH = 0.26

/**
 * The finds: shapes the field only builds now and then, or when asked. The rarer the tier, the
 * better the build: the uncommon ones are good-looking objects, the rare ones have something moving
 * in them, the epic ones are all motion, and the legendary ones change what the field itself does.
 * Each run draws them among its builds as often as their tier allows (DRAW_WEIGHT); typing one of
 * its words anywhere on the page (outside a form) builds it next. LIFE isn't a shape: it plays the
 * Game of Life on the floor.
 */
export type FindTier = 'uncommon' | 'rare' | 'epic' | 'legendary' | 'seasonal'
export type FindKey =
  | 'chip'
  | 'atom'
  | 'skyline'
  | 'kenmore'
  | 'blocks'
  | 'gpu'
  | 'neural'
  | 'glider'
  | 'zakim'
  | 'stonehenge'
  | 'eiffel'
  | 'goldengate'
  | 'lorenz'
  | 'blackhole'
  | 'liftoff'
  | 'life'
  | 'pumpkin'
interface Find {
  key: FindKey
  id: number
  tier: FindTier
  hold: number
  /** Typed anywhere on the page, any of these builds it next. */
  words: readonly string[]
}
const LIFE = -1
const FINDS: readonly Find[] = [
  { key: 'chip', id: 11, tier: 'uncommon', hold: 6, words: ['chip', 'cpu'] },
  { key: 'atom', id: 12, tier: 'uncommon', hold: 6, words: ['atom'] },
  { key: 'skyline', id: 17, tier: 'uncommon', hold: 6.5, words: ['boston', 'skyline'] },
  { key: 'kenmore', id: 21, tier: 'uncommon', hold: 6, words: ['kenmore', 'citgo'] },
  { key: 'blocks', id: 24, tier: 'uncommon', hold: 9, words: ['blocks', 'stack'] },
  { key: 'gpu', id: 10, tier: 'rare', hold: 6.5, words: ['gpu', 'graphics'] },
  { key: 'neural', id: 13, tier: 'rare', hold: 7, words: ['neural', 'brain'] },
  { key: 'glider', id: 14, tier: 'rare', hold: 7, words: ['glider', 'hacker'] },
  { key: 'zakim', id: 16, tier: 'rare', hold: 6.5, words: ['zakim', 'bridge'] },
  { key: 'stonehenge', id: 18, tier: 'rare', hold: 6.5, words: ['stonehenge'] },
  { key: 'eiffel', id: 19, tier: 'rare', hold: 6.5, words: ['eiffel', 'paris'] },
  { key: 'goldengate', id: 20, tier: 'rare', hold: 7, words: ['golden', 'goldengate'] },
  { key: 'lorenz', id: 15, tier: 'epic', hold: 8, words: ['lorenz', 'chaos', 'butterfly'] },
  { key: 'blackhole', id: 22, tier: 'epic', hold: 7.5, words: ['blackhole', 'void'] },
  { key: 'liftoff', id: 23, tier: 'legendary', hold: 5.2, words: ['launch', 'liftoff', 'rocket'] },
  { key: 'life', id: LIFE, tier: 'legendary', hold: 0, words: ['life', 'conway'] },
  { key: 'pumpkin', id: 25, tier: 'seasonal', hold: 6.5, words: ['pumpkin', 'spooky'] },
]
/**
 * How likely a find is to be drawn for a run, by tier, against an everyday shape's 1: about two of
 * a run's five builds are finds, the rarer the less often. The legendary ones aren't drawn like
 * the rest (they change the run itself): each run rolls LEGENDARY_ODDS for one. Seasonal ones come
 * only on their day.
 */
const DRAW_WEIGHT: Partial<Record<FindTier, number>> = { uncommon: 0.5, rare: 0.3, epic: 0.12 }
const LEGENDARY_ODDS = 0.012

/** The Lorenz attractor's path, sampled into a 64 by 64 texture. */
const LORENZ_SIDE = 64
/** The falling blocks: at most this many cells, in a well this many columns wide. */
const BLOCKS_MAX = 128
const BLOCKS_COLUMNS = 7
/** The Game of Life on the floor: a grid this many cells a side, each this wide, for this long. */
const LIFE_N = 36
const LIFE_CELL = 0.55
const LIFE_TIME = 13
const LIFE_STEP = 0.16
/** Points kept only for building, hidden in the floor until they lift. */
const EXTRA_BUILDERS = 6000
/**
 * On a phone the field is lighter: a sparser floor that stops nearer the horizon (the fog hides
 * the rest anyway), fewer building points, a lower drawing resolution and no antialiasing, and a
 * little larger points so the sparser floor still reads.
 */
const PHONE = { step: 0.5, far: -40, extras: 2000, pixelRatio: 1.5, size: 28 }

const VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  attribute vec3 aLogo;
  attribute float aExtra;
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
  uniform float uAgeA;
  uniform float uAgeB;
  uniform float uCamAngle;
  uniform float uLife;
  uniform sampler2D uLifeTex;
  uniform sampler2D uLorenz;
  uniform sampler2D uBlocks;
  uniform float uBlocksN;
  uniform vec4 uPulses[${PULSES}];
  varying float vAlpha;
  varying float vMint;
  varying float vScan;

  const float TAU = 6.2831853;
  const float PI = 3.1415927;
  const vec3 BUILD_CENTER = vec3(0.0, 3.1, 0.0);

  float terrain(vec2 p, float t) {
    return 0.22 * sin(p.x * 0.23 + t * 0.35) * cos(p.y * 0.19 - t * 0.27)
      + 0.12 * sin((p.x + p.y) * 0.55 + t * 0.6)
      + 0.05 * sin(p.x * 1.3 - p.y * 0.9 + t * 1.1);
  }

  float hash(float n) {
    return fract(sin(n) * 43758.5453);
  }

  // A point on the unit sphere's surface, from two random numbers.
  vec3 onSphere(float a, float b) {
    float phi = acos(2.0 * b - 1.0);
    return vec3(sin(phi) * cos(a), cos(phi), sin(phi) * sin(a));
  }

  vec3 turnY(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  }

  vec3 turnZ(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
  }

  // Tips a shape about the x axis, so a flat one lying in the floor's plane leans toward +z.
  vec3 tipX(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  }

  // A point on a box's surface (size: half its width, height and depth), from four random numbers.
  vec3 onBox(vec3 size, vec4 r) {
    float face = floor(r.x * 6.0);
    vec2 q = vec2(r.y, r.z) * 2.0 - 1.0;
    vec3 p = face < 1.0 ? vec3(1.0, q) : face < 2.0 ? vec3(-1.0, q) : face < 3.0 ? vec3(q.x, 1.0, q.y)
      : face < 4.0 ? vec3(q.x, -1.0, q.y) : face < 5.0 ? vec3(q, 1.0) : vec3(q, -1.0);
    return p * size;
  }

  // A point on one of a box's twelve edges.
  vec3 onBoxEdge(vec3 size, float a, float b) {
    float e = floor(a * 12.0);
    float k = b * 2.0 - 1.0;
    float axis = floor(e / 4.0);
    float c = mod(e, 4.0);
    vec2 sg = vec2(mod(c, 2.0) * 2.0 - 1.0, floor(c / 2.0) * 2.0 - 1.0);
    vec3 p = axis < 0.5 ? vec3(k, sg) : axis < 1.5 ? vec3(sg.x, k, sg.y) : vec3(sg, k);
    return p * size;
  }

  // A point on a square's outline, half-width 1.
  vec2 onSquare(float a, float b) {
    float side = floor(a * 4.0);
    float k = b * 2.0 - 1.0;
    return side < 1.0 ? vec2(k, 1.0) : side < 2.0 ? vec2(k, -1.0) : side < 3.0 ? vec2(1.0, k) : vec2(-1.0, k);
  }

  float inTri(vec2 p, vec2 a, vec2 b, vec2 c) {
    vec2 v0 = c - a;
    vec2 v1 = b - a;
    vec2 v2 = p - a;
    float d00 = dot(v0, v0);
    float d01 = dot(v0, v1);
    float d11 = dot(v1, v1);
    float d20 = dot(v2, v0);
    float d21 = dot(v2, v1);
    float den = d00 * d11 - d01 * d01;
    float s = (d11 * d20 - d01 * d21) / den;
    float r = (d00 * d21 - d01 * d20) / den;
    return step(0.0, s) * step(0.0, r) * step(s + r, 1.0);
  }

  // The rocket: body, rounded nose, three fins and a flame (hot is 1 for the flame's points).
  vec3 rocketAt(float z, float u, float v, float w, float x1, float x2, float t, float flame, out float hot) {
    hot = 0.0;
    if (z < 0.48) return vec3(0.62 * cos(u), -1.5 + 2.5 * v, 0.62 * sin(u));
    if (z < 0.64) {
      float rr = 0.62 * sqrt(1.0 - v);
      return vec3(rr * cos(u), 1.0 + 1.5 * v, rr * sin(u));
    }
    if (z < 0.84) {
      float fin = floor(w * 3.0) * TAU / 3.0 + 0.5;
      float rr = 0.62 + 0.9 * v;
      return vec3(cos(fin) * rr, -1.7 + v * 0.3 + x1 * (1.4 - v * 1.15), sin(fin) * rr);
    }
    hot = 1.0;
    float flick = 1.0 + 0.3 * sin(t * 13.0 + w * 25.0);
    float rr = 0.48 * (1.0 - v) * sqrt(x2);
    return vec3(rr * cos(u), -1.6 - v * 1.35 * flick * flame, rr * sin(u));
  }

  vec2 gliderCell(float phase, float i) {
    if (phase < 0.5) return i < 0.5 ? vec2(1.0, 0.0) : i < 1.5 ? vec2(2.0, 1.0) : i < 2.5 ? vec2(0.0, 2.0) : i < 3.5 ? vec2(1.0, 2.0) : vec2(2.0, 2.0);
    if (phase < 1.5) return i < 0.5 ? vec2(0.0, 1.0) : i < 1.5 ? vec2(2.0, 1.0) : i < 2.5 ? vec2(1.0, 2.0) : i < 3.5 ? vec2(2.0, 2.0) : vec2(1.0, 3.0);
    if (phase < 2.5) return i < 0.5 ? vec2(2.0, 1.0) : i < 1.5 ? vec2(0.0, 2.0) : i < 2.5 ? vec2(2.0, 2.0) : i < 3.5 ? vec2(1.0, 3.0) : vec2(2.0, 3.0);
    return i < 0.5 ? vec2(1.0, 1.0) : i < 1.5 ? vec2(2.0, 2.0) : i < 2.5 ? vec2(3.0, 2.0) : i < 3.5 ? vec2(1.0, 3.0) : vec2(2.0, 3.0);
  }

  float layerSize(float layer) {
    return layer < 0.5 ? 3.0 : layer < 2.5 ? 5.0 : 2.0;
  }

  vec3 nodeAt(float layer, float i, float n) {
    return vec3(-3.0 + layer * 2.0, (i - (n - 1.0) * 0.5) * 0.95, 0.0);
  }

  // Boston's skyline, left to right: each building's middle, half its width and its height. The
  // Pru is the fourth and the Hancock the seventh.
  vec3 building(float b) {
    if (b < 0.5) return vec3(-3.45, 0.32, 1.6);
    if (b < 1.5) return vec3(-2.85, 0.28, 2.3);
    if (b < 2.5) return vec3(-2.25, 0.33, 1.9);
    if (b < 3.5) return vec3(-1.5, 0.38, 3.9);
    if (b < 4.5) return vec3(-0.8, 0.3, 2.4);
    if (b < 5.5) return vec3(-0.2, 0.26, 1.7);
    if (b < 6.5) return vec3(0.35, 0.27, 4.5);
    if (b < 7.5) return vec3(0.98, 0.33, 2.9);
    if (b < 8.5) return vec3(1.65, 0.28, 2.1);
    if (b < 9.5) return vec3(2.3, 0.36, 3.1);
    return vec3(3.1, 0.3, 1.5);
  }

  float eiffelHalf(float hn) {
    float k = 1.0 - clamp(hn, 0.0, 1.0);
    return 1.55 * k * k + 0.06;
  }

  // The Golden Gate's main cable: sagging between the towers, falling to the anchors at each end.
  float gateCable(float x) {
    float ax = min(abs(x), 4.0);
    if (ax < 2.0) return -0.95 + 2.7 * (x * 0.5) * (x * 0.5);
    float k = 1.0 - (ax - 2.0) * 0.5;
    return -1.15 + 2.9 * k * k;
  }

  // The sign's neon: stuttering on at first, then steady with a rare blink.
  float neon(float age, float t) {
    if (age < 1.7) return step(0.42, hash(floor(age * 13.0) + 3.0));
    return 1.0 - step(0.975, hash(floor(t * 9.0)));
  }

  float grin(vec2 f) {
    float top = -0.38 + 0.22 * f.x * f.x;
    float bottom = -0.95 + 0.3 * f.x * f.x;
    float tooth = step(0.5, fract(f.x * 2.2 + 0.25));
    return step(abs(f.x), 1.05) * step(f.y, top - tooth * 0.14) * step(bottom + (1.0 - tooth) * 0.12, f.y);
  }

  vec3 lorenzAt(float i) {
    vec2 uv = (vec2(mod(i, ${LORENZ_SIDE}.0), floor(i / ${LORENZ_SIDE}.0)) + 0.5) / ${LORENZ_SIDE}.0;
    return texture2D(uLorenz, uv).xyz;
  }

  // A point's place on one of the shapes, from its own random numbers, around BUILD_CENTER. age is
  // seconds since the shape began, for the ones that move. fx.x is how yellow the point glows, fx.y
  // whether it's hidden. Only points with aSeed.z under 0.55 build, so z is that share stretched
  // back to 0 to 1.
  vec3 shapeAt(float id, vec4 s, float t, float age, out vec2 fx) {
    fx = vec2(0.0);
    float u = s.x * TAU;
    float v = s.y;
    float z = min(s.z / 0.55, 0.999);
    float w = s.w;
    float h1 = fract(s.x * 7.31 + s.y * 3.17);
    float h2 = fract(s.y * 11.7 + s.w * 5.31);
    float h3 = fract(s.w * 17.1 + s.x * 2.93);
    float h4 = fract(s.x * 23.3 + s.w * 13.7);
    float hot = 0.0;

    if (id < 0.5) {
      // Saturn: the planet, and a flat ring with a gap in it (tipped toward the camera in placed).
      if (z < 0.4) return 1.25 * onSphere(u, v);
      float rr = 1.9 + 0.85 * v;
      rr += step(2.4, rr) * 0.14;
      return vec3(rr * cos(u), (w - 0.5) * 0.06, rr * sin(u));
    }
    if (id < 1.5) {
      // A trefoil knot, a fuzzy tube round its line.
      vec3 k = vec3(sin(u) + 2.0 * sin(2.0 * u), cos(u) - 2.0 * cos(2.0 * u), -sin(3.0 * u));
      return k * 0.78 + vec3(0.0, 0.35, 0.0) + 0.24 * onSphere(v * TAU, w);
    }
    if (id < 2.5) {
      // A spiral galaxy: a bright bulge and two arms winding out (tipped toward the camera).
      if (z < 0.2) return onSphere(u, v) * vec3(1.0, 0.5, 1.0) * 0.8 * sqrt(w);
      float rr = 0.5 + 2.8 * v;
      float arm = floor(w * 2.0) * PI;
      float a = rr * 1.4 + arm + (fract(s.x * 13.7) - 0.5) * (0.45 + 0.25 * v);
      return vec3(cos(a) * rr, (fract(s.x * 7.1) - 0.5) * 0.16, sin(a) * rr);
    }
    if (id < 3.5) {
      // A double helix.
      float strand = step(0.5, z) * PI;
      float y = (v - 0.5) * 5.2;
      float a = y * 1.5 + strand;
      float radius = 1.15 + 0.14 * sin(u * 3.0);
      return vec3(cos(a) * radius, y, sin(a) * radius) + 0.1 * vec3(cos(u), 0.0, sin(u));
    }
    if (id < 4.5) {
      // A rocket, nose up, its flame flickering yellow.
      vec3 p = rocketAt(z, u, v, w, h1, h3, t, 1.0, hot);
      fx.x = hot * 0.7;
      return p + vec3(0.0, 0.25, 0.0);
    }

    if (id < 10.5) {
      // A graphics card: the shroud, two fans that spin, the connector's teeth, the bracket.
      if (z < 0.2) {
        // The front plate, with round holes for the fans: points that land in one go to its rim.
        vec2 q = vec2((v - 0.5) * 6.2, (h1 - 0.5) * 1.7);
        vec2 f1 = q - vec2(-1.45, 0.0);
        vec2 f2 = q - vec2(1.45, 0.0);
        if (dot(f1, f1) < 0.62) q = vec2(-1.45, 0.0) + normalize(f1 + 0.001) * 0.79;
        else if (dot(f2, f2) < 0.62) q = vec2(1.45, 0.0) + normalize(f2 + 0.001) * 0.79;
        return vec3(q, 0.3);
      }
      if (z < 0.34) {
        vec3 e = onBoxEdge(vec3(3.1, 0.85, 0.3), h1, v);
        // A light strip along the top front edge, breathing.
        fx.x = step(0.84, e.y) * step(0.29, e.z) * (0.55 + 0.45 * sin(t * 2.0 + e.x * 1.5));
        return e;
      }
      if (z < 0.78) {
        float fan = step(0.5, h1);
        float rr = 0.12 + 0.62 * sqrt(v);
        float blade = floor(h2 * 7.0);
        float a = blade * TAU / 7.0 + t * 7.0 * (fan * 2.0 - 1.0) + rr * 1.1 + (h3 - 0.5) * 0.22;
        if (h4 < 0.12) {
          a = u;
          rr = 0.1 * sqrt(v);
        }
        fx.x = 0.25;
        return vec3(mix(-1.45, 1.45, fan) + cos(a) * rr, sin(a) * rr, 0.36);
      }
      if (z < 0.9) {
        float tooth = floor(h1 * 28.0);
        return vec3(-2.5 + tooth * 0.12 + h2 * 0.06, -0.92 - h3 * 0.22, (v - 0.5) * 0.08);
      }
      return vec3(-3.28, -1.3 + 2.15 * v, (h1 - 0.5) * 0.62);
    }
    if (id < 11.5) {
      // A chip, face on: the package and die edges, sixteen cores lighting up in waves, pins all round.
      if (z < 0.16) return vec3(onSquare(h1, v) * (h2 < 0.6 ? 1.55 : 1.32), 0.0);
      if (z < 0.72) {
        float cell = floor(h1 * 16.0);
        vec2 c = vec2(mod(cell, 4.0), floor(cell / 4.0)) - 1.5;
        vec2 local = vec2(v, h2) - 0.5;
        if (h3 < 0.35) local = onSquare(h4, v) * 0.5;
        fx.x = smoothstep(0.55, 1.0, sin(t * 3.0 - (c.x + c.y) * 1.2));
        return vec3(c * 0.64 + local * 0.5, 0.08);
      }
      float along = -1.32 + (floor(h2 * 12.0) + 0.5) * 0.22;
      float reach = 1.6 + v * 0.42;
      float side = floor(h1 * 4.0);
      vec2 q = side < 1.0 ? vec2(along, reach) : side < 2.0 ? vec2(along, -reach) : side < 3.0 ? vec2(reach, along) : vec2(-reach, along);
      return vec3(q, 0.0);
    }
    if (id < 12.5) {
      // An atom: a nucleus, three orbits, and an electron running round each.
      if (z < 0.2) {
        float k = floor(h1 * 7.0);
        vec3 c = k < 1.0 ? vec3(0.0) : 0.24 * normalize(vec3(hash(k * 3.1) - 0.5, hash(k * 5.7) - 0.5, hash(k * 9.3) - 0.5));
        fx.x = step(0.5, hash(k * 1.7));
        return c + 0.2 * onSphere(u, v);
      }
      float orbit = floor(h2 * 3.0);
      float tilt = orbit * PI / 3.0;
      if (z < 0.85) return turnZ(vec3(cos(u) * 2.7, sin(u) * 0.95, 0.0), tilt) + 0.025 * onSphere(h3 * TAU, h4);
      float a = t * (1.9 + orbit * 0.4) + orbit * 2.1;
      fx.x = 1.0;
      return turnZ(vec3(cos(a) * 2.7, sin(a) * 0.95, 0.0), tilt) + 0.16 * onSphere(u, v);
    }
    if (id < 13.5) {
      // A neural network: four layers of nodes wired to the next, a pulse running left to right.
      float pulse = fract(age * 0.42) * 1.3 - 0.15;
      if (z < 0.3) {
        float layer = floor(h1 * 4.0);
        float n = layerSize(layer);
        float d = layer / 3.0 - pulse;
        fx.x = exp(-d * d / 0.006) + 0.2;
        return nodeAt(layer, floor(h2 * n), n) + 0.2 * onSphere(u, v);
      }
      float gap = floor(h1 * 3.0);
      float na = layerSize(gap);
      float nb = layerSize(gap + 1.0);
      vec3 a = nodeAt(gap, floor(h2 * na), na);
      vec3 b = nodeAt(gap + 1.0, floor(h3 * nb), nb);
      float d = (gap + v) / 3.0 - pulse;
      fx.x = exp(-d * d / 0.004) * 0.9;
      return mix(a, b, v) + 0.02 * onSphere(u, h4);
    }
    if (id < 14.5) {
      // The glider from the Game of Life, the hackers' emblem, stepping across its grid.
      float gen = floor(age * 2.6);
      float phase = mod(gen, 4.0);
      float shift = mod(floor(gen / 4.0), 4.0);
      if (z < 0.82) {
        vec2 c = gliderCell(phase, floor(h1 * 5.0)) + shift;
        fx.x = 0.85;
        return vec3((c - 3.0) * vec2(0.82, -0.82), 0.0) + onBox(vec3(0.34), vec4(h2, v, h3, h4));
      }
      vec2 g = floor(vec2(h1, h2) * 8.0);
      return vec3((g - 3.5) * vec2(0.82, -0.82), -0.3);
    }
    if (id < 15.5) {
      // The Lorenz attractor, the butterfly of chaos theory: points streaming along its path.
      float n = ${LORENZ_SIDE * LORENZ_SIDE}.0;
      float f = fract(s.x + age * 0.045) * (n - 2.0);
      vec3 p = mix(lorenzAt(floor(f)), lorenzAt(floor(f) + 1.0), fract(f));
      fx.x = smoothstep(-0.4, 0.4, p.x) * 0.8;
      return p + 0.035 * onSphere(u, v);
    }
    if (id < 16.5) {
      // The Zakim Bridge: two towers like upside-down Ys, cables fanning down to the deck, the
      // spires lit.
      float tx = (step(0.5, h2) * 2.0 - 1.0) * 1.55;
      if (z < 0.26) {
        // The deck: its two edges and the girder under them, running well past the cables.
        float girder = step(0.67, h3);
        return vec3((v - 0.5) * 7.8, -1.0 - girder * 0.2 + (h1 - 0.5) * 0.06, girder > 0.5 ? 0.0 : step(0.5, h4) * 0.7 - 0.35);
      }
      if (z < 0.44) {
        if (h1 < 0.6) {
          float leg = step(0.5, h3) * 2.0 - 1.0;
          return mix(vec3(tx, -2.0, leg * 0.6), vec3(tx, 0.5, 0.0), v) + 0.04 * onSphere(u, h4);
        }
        fx.x = 0.9;
        return vec3(tx, 0.5 + v * 2.1, 0.0) + 0.06 * onSphere(u, h4);
      }
      float k = floor(h1 * 10.0);
      float side = step(0.5, h3) * 2.0 - 1.0;
      float plane = step(0.5, h4) * 0.7 - 0.35;
      fx.x = 0.12;
      return mix(vec3(tx, 0.85 + k * 0.16, 0.0), vec3(tx + side * (0.3 + k * 0.17), -1.0, plane), v);
    }
    if (id < 17.5) {
      // Boston's skyline, the Pru and the Hancock standing tallest, windows lit here and there.
      float b = floor(h1 * 11.0);
      vec3 bd = building(b);
      float base = -2.3;
      bool pru = b > 2.5 && b < 3.5;
      if (pru && h3 < 0.1) return vec3(bd.x, base + bd.z + v * 0.8, 0.0);
      if (z < 0.22) {
        float e = floor(h2 * 3.0);
        vec2 q = e < 1.0 ? vec2(bd.x - bd.y, base + v * bd.z) : e < 2.0 ? vec2(bd.x + bd.y, base + v * bd.z) : vec2(bd.x + (v * 2.0 - 1.0) * bd.y, base + bd.z);
        return vec3(q, 0.0);
      }
      float cols = max(2.0, floor(bd.y * 2.0 / 0.16));
      float rows = floor(bd.z / 0.2);
      float cx = floor(v * cols);
      float cy = floor(h2 * rows);
      vec2 q = vec2(bd.x - bd.y + (cx + 0.5) * (bd.y * 2.0 / cols), base + (cy + 0.5) * (bd.z / rows));
      // The Pru's top is narrower.
      if (pru && q.y > base + bd.z - 0.45) q.x = bd.x + (q.x - bd.x) * 0.62;
      fx.x = step(0.72, hash(b * 31.0 + cx * 7.0 + cy * 13.0 + floor(t * 0.5 + hash(b + cx * 3.0 + cy) * 4.0)));
      return vec3(q + (vec2(h3, h4) - 0.5) * 0.05, 0.0);
    }
    if (id < 18.5) {
      // Stonehenge: a circle of stones with lintels round the top, the horseshoe of tall
      // trilithons inside, and a few stones missing, as they are.
      float ground = -1.2;
      // Sixteen stones in the circle, with clear gaps between them; two are missing.
      if (z < 0.58) {
        float k = floor(h1 * 16.0);
        if (k > 4.5 && k < 5.5) k = 4.0;
        if (k > 11.5 && k < 12.5) k = 13.0;
        float a = k * TAU / 16.0;
        return vec3(cos(a) * 2.4, ground + 0.95, sin(a) * 2.4) + turnY(onBox(vec3(0.16, 0.95, 0.24), vec4(h2, v, h3, h4)), a);
      }
      // Lintels across the tops, over every other gap.
      if (z < 0.74) {
        float k = floor(h1 * 8.0) * 2.0;
        float a = (k + 0.5 + (v - 0.5) * 1.25) * TAU / 16.0;
        float rr = 2.4 + (h3 - 0.5) * 0.3;
        return vec3(cos(a) * rr, ground + 2.0 + (h2 - 0.5) * 0.2, sin(a) * rr);
      }
      float k = floor(h1 * 5.0);
      float a = PI * 0.5 + (k - 2.0) * 0.95;
      vec3 c = vec3(cos(a) * 1.3, ground, sin(a) * 1.3);
      if (h2 < 0.75) {
        float leg = step(0.5, h3) * 2.0 - 1.0;
        return c + vec3(0.0, 1.25, 0.0) + turnY(onBox(vec3(0.14, 1.25, 0.17), vec4(h4, v, w, h3)) + vec3(0.0, 0.0, leg * 0.32), a);
      }
      return c + vec3(0.0, 2.6, 0.0) + turnY(onBox(vec3(0.13, 0.11, 0.52), vec4(h4, v, w, h3)), a);
    }
    if (id < 19.5) {
      // The Eiffel Tower: four legs curving up into one, braced in a lattice, its two platforms,
      // the arches between its feet, and the mast.
      float base = -2.3;
      float height = 5.9;
      if (z < 0.3) {
        vec2 corner = vec2(step(0.5, h1) * 2.0 - 1.0, step(0.5, h2) * 2.0 - 1.0);
        float hw = eiffelHalf(v);
        return vec3(corner.x * hw, base + v * height, corner.y * hw) + 0.03 * onSphere(u, h3);
      }
      if (z < 0.74) {
        float levels = 16.0;
        float lv = floor(h1 * levels);
        float hn = (lv + mix(v, 1.0 - v, step(0.5, h3))) / levels * 0.86;
        float hw = eiffelHalf(hn);
        float x = (v * 2.0 - 1.0) * hw;
        float face = floor(h2 * 4.0);
        vec3 p = face < 1.0 ? vec3(x, 0.0, hw) : face < 2.0 ? vec3(x, 0.0, -hw) : face < 3.0 ? vec3(hw, 0.0, x) : vec3(-hw, 0.0, x);
        p.y = base + hn * height;
        return p;
      }
      if (z < 0.86) {
        float hn = h1 < 0.6 ? 0.19 : 0.43;
        vec2 q = onSquare(h2, v) * (eiffelHalf(hn) + 0.14);
        fx.x = 0.4;
        return vec3(q.x, base + hn * height + (h3 - 0.5) * 0.12, q.y);
      }
      if (z < 0.94) {
        float face = floor(h1 * 4.0);
        float k = v * 2.0 - 1.0;
        float y = base + (1.0 - k * k) * 0.95;
        float hw = eiffelHalf((y - base) / height);
        float x = k * hw;
        return face < 1.0 ? vec3(x, y, hw) : face < 2.0 ? vec3(x, y, -hw) : face < 3.0 ? vec3(hw, y, x) : vec3(-hw, y, x);
      }
      fx.x = 0.8 * step(0.6, v);
      return vec3(0.0, base + height * (0.86 + v * 0.14), 0.0) + 0.05 * onSphere(u, h1);
    }
    if (id < 20.5) {
      // The Golden Gate: two tall towers, the main cables, the suspenders, the deck, and fog
      // rolling in under it.
      float plane = step(0.5, h3) * 0.7 - 0.35;
      if (z < 0.12) return vec3((v - 0.5) * 8.2, -1.15 + (h1 - 0.5) * 0.08, plane);
      if (z < 0.32) {
        float tx = (step(0.5, h1) * 2.0 - 1.0) * 2.0;
        if (h2 < 0.72) return vec3(tx + (h4 - 0.5) * 0.12, -2.6 + v * 4.6, plane);
        float beam = floor(h4 * 4.0);
        return vec3(tx, -0.4 + beam * 0.62 + (v - 0.5) * 0.1, (h1 - 0.5) * 1.4 * 0.5);
      }
      if (z < 0.6) {
        float x = (v - 0.5) * 8.0;
        return vec3(x, gateCable(x) + (h1 - 0.5) * 0.05, plane);
      }
      if (z < 0.9) {
        float x = (floor(h1 * 32.0) - 15.5) * 0.25;
        return vec3(x, mix(-1.15, gateCable(x), v), plane);
      }
      return vec3(mod(h1 * 9.0 + t * 0.35, 9.0) - 4.5, -2.2 + h2 * 0.7 + 0.15 * sin(t + h1 * 20.0), (h4 - 0.5) * 2.0);
    }
    if (id < 21.5) {
      // A nod to the sign over Kenmore Square: a square, a triangle in it, flickering on like
      // neon, up on its frame.
      float lit = neon(age, t);
      if (z < 0.32) {
        fx.y = 1.0 - lit;
        return vec3(onSquare(h1, v) * (h2 < 0.5 ? 1.55 : 1.4) + vec2(0.0, 0.6), 0.0);
      }
      if (z < 0.78) {
        float r1 = v;
        float r2 = h1;
        if (r1 + r2 > 1.0) {
          r1 = 1.0 - r1;
          r2 = 1.0 - r2;
        }
        vec2 a = vec2(-1.0, -0.55);
        vec2 q = a + (vec2(1.0, -0.55) - a) * r1 + (vec2(0.0, 1.15) - a) * r2;
        fx.x = lit;
        fx.y = 1.0 - lit;
        return vec3(q + vec2(0.0, 0.6), 0.05);
      }
      float leg = step(0.5, h1) * 2.0 - 1.0;
      if (h2 < 0.55) return vec3(leg * 1.2, -0.95 - v * 1.65, 0.0);
      return vec3(mix(-1.2, 1.2, v), -0.95 - mix(v, 1.0 - v, step(0.5, h3)) * 1.65, 0.0);
    }
    if (id < 22.5) {
      // A black hole: its disk swirling round it, faster the nearer in, seen nearly edge on; the
      // light from behind it bent into a ring round the shadow; and nothing in the middle.
      if (z < 0.72) {
        float rr = 1.35 + 2.1 * v * v;
        float a = u + t * 2.6 / (rr * sqrt(rr));
        vec3 p = tipX(vec3(cos(a) * rr, (h1 - 0.5) * 0.05 * rr, sin(a) * rr), 0.2);
        fx.x = 1.0 - (rr - 1.35) / 2.1;
        fx.y = step(p.z, 0.0) * step(length(p.xy), 1.2);
        return p;
      }
      float rr = 1.28 + (h1 - 0.5) * 0.12 + 0.18 * abs(sin(u));
      fx.x = 0.6 + 0.4 * abs(sin(u));
      return vec3(cos(u) * rr * 1.05, sin(u) * rr, 0.0);
    }
    if (id < 23.5) {
      // The rocket again, but this time it goes: a shudder, the flame growing, then up and away,
      // leaving its smoke on the pad.
      float launch = 1.6;
      float go = max(0.0, age - launch);
      if (z > 0.84 && h2 < 0.45) {
        float spread = (0.3 + h1 * 1.6) * min(1.0, 0.3 + go * 0.7);
        return vec3(cos(u) * spread, -2.6 + h3 * 0.5 * (1.0 + go), sin(u) * spread);
      }
      float shake = (1.0 - step(launch, age)) * smoothstep(0.4, launch, age) * 0.05 * sin(t * 70.0 + w * 3.0);
      vec3 p = rocketAt(z, u, v, w, h1, h3, t, 1.0 + 1.8 * smoothstep(0.6, launch, age), hot);
      fx.x = hot * 0.9;
      return p + vec3(shake, 0.25 + 1.6 * go * go, 0.0);
    }
    if (id < 24.5) {
      // Falling blocks: four-square pieces dropping one after another and stacking up in a well.
      if (z > 0.94) {
        float side = floor(h1 * 3.0);
        return side < 1.0 ? vec3(-2.05, -2.85 + v * 5.0, 0.0) : side < 2.0 ? vec3(2.05, -2.85 + v * 5.0, 0.0) : vec3((v - 0.5) * 4.1, -2.85, 0.0);
      }
      float cell = min(floor(z / 0.94 * uBlocksN), uBlocksN - 1.0);
      vec4 c = texture2D(uBlocks, vec2((cell + 0.5) / ${BLOCKS_MAX}.0, 0.5));
      float fall = clamp((age - c.z) / 0.42, 0.0, 1.0);
      float row = mix(12.0, c.y, fall * fall);
      fx.x = mod(c.w, 2.0) * 0.8;
      fx.y = 1.0 - step(c.z, age);
      return vec3((c.x - ${(BLOCKS_COLUMNS - 1) / 2}.0) * 0.58, -2.55 + row * 0.58, 0.0) + onBox(vec3(0.24), vec4(h1, v, h2, h3));
    }
    // A jack-o'-lantern: a ribbed pumpkin, its stem, and a face cut in the front, lit from inside.
    if (z < 0.86) {
      vec3 d = onSphere(u, v);
      float rib = 1.0 - 0.07 * (1.0 - abs(cos(atan(d.z, d.x) * 4.0)));
      vec3 p = d * 1.9 * rib * vec3(1.0, 0.78, 1.0);
      vec2 f = p.xy;
      float eyes = max(inTri(f, vec2(-0.95, 0.25), vec2(-0.25, 0.25), vec2(-0.6, 0.8)), inTri(f, vec2(0.25, 0.25), vec2(0.95, 0.25), vec2(0.6, 0.8)));
      float cut = step(0.2, d.z) * max(max(eyes, inTri(f, vec2(-0.18, -0.15), vec2(0.18, -0.15), vec2(0.0, 0.18))), grin(f));
      fx.x = cut;
      return mix(p, p * 0.55, cut);
    }
    return vec3(0.12 * cos(u) + v * 0.12, 1.4 + v * 0.55, 0.12 * sin(u));
  }

  // A shape in place. The everyday ones spin slowly about their own axis; Saturn's ring and the
  // galaxy then lean toward the camera. Most finds face the camera, swaying a little so their depth
  // shows (the bridges a little more side-on); the solid ones (the Lorenz attractor, Stonehenge, the
  // Eiffel Tower, the launch) spin. The Proto mark faces the camera, turning a little either way.
  // How much each find is scaled, so the wide and tall ones fit beside the page's words.
  float findScale(float id) {
    if (id < 10.5) return 0.72;
    if (id < 11.5) return 1.0;
    if (id < 12.5) return 0.85;
    if (id < 13.5) return 0.75;
    if (id < 14.5) return 0.9;
    if (id < 15.5) return 0.85;
    if (id < 16.5) return 0.62;
    if (id < 17.5) return 0.66;
    if (id < 18.5) return 1.0;
    if (id < 19.5) return 0.72;
    if (id < 20.5) return 0.6;
    if (id < 21.5) return 0.85;
    if (id < 22.5) return 0.9;
    if (id < 23.5) return 0.9;
    if (id < 24.5) return 0.62;
    return 1.0;
  }

  vec3 placed(float id, vec4 s, float t, float age, out vec2 fx) {
    fx = vec2(0.0);
    if (id > ${(LOGO - 0.5).toFixed(1)}) return turnY(aLogo, -uCamAngle + 0.22 * sin(t * 0.5));
    vec3 p = shapeAt(id, s, t, age, fx);
    if (id > 9.5) {
      // Stonehenge turns slowly and leans toward the camera, so the circle reads from above.
      if (id > 17.5 && id < 18.5) return turnY(tipX(turnY(p, t * 0.25), 0.32), -uCamAngle);
      bool spins = (id > 14.5 && id < 15.5) || (id > 18.5 && id < 19.5) || (id > 22.5 && id < 23.5);
      if (spins) return turnY(p * findScale(id), t * 0.3 + s.w * 0.02);
      float lean = (id > 15.5 && id < 16.5) || (id > 19.5 && id < 20.5) ? 0.5 : 0.0;
      return turnY(p * findScale(id), -uCamAngle + lean + 0.28 * sin(t * 0.4));
    }
    p = turnY(p, t * 0.35 + s.w * 0.04);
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

    // The Game of Life, played on the floor itself: each live cell's points (the hidden building
    // points too, so the cells read solid) stand up and glow, and the rest of the board dims.
    float alive = 0.0;
    float board = 0.0;
    if (uLife > 0.001) {
      vec2 cell = floor((position.xz + ${((LIFE_N * LIFE_CELL) / 2).toFixed(2)}) / ${LIFE_CELL.toFixed(2)});
      if (cell.x >= 0.0 && cell.y >= 0.0 && cell.x < ${LIFE_N}.0 && cell.y < ${LIFE_N}.0) {
        board = uLife;
        alive = texture2D(uLifeTex, (cell + 0.5) / ${LIFE_N}.0).r * uLife * (1.0 - ring);
      }
      h += alive * 1.3;
    }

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

    // Building: about half the points near the center (never the ring's), and the points kept
    // just for building, lift off and take their place on the shape, each leaving at its own moment
    // and spiralling in on the way. For the Proto mark every point near the center joins in, and it
    // prints in from the bottom up, each point flashing yellow as it lands.
    float m = uShapeMix;
    float logo = (uShapeA > ${(LOGO - 0.5).toFixed(1)} ? 1.0 - m : 0.0) + (uShapeB > ${(LOGO - 0.5).toFixed(1)} ? m : 0.0);
    float shapeBuilder = step(aSeed.z, 0.55) * (1.0 - smoothstep(7.0, 12.0, r));
    float logoBuilder = 1.0 - smoothstep(10.0, 15.0, r);
    float builder = max(mix(shapeBuilder, logoBuilder, logo) * (1.0 - ring), aExtra);
    float order = clamp(aLogo.y / ${LOGO_SIZE.toFixed(1)} + 0.5, 0.0, 1.0);
    float delay = mix(aSeed.w * 0.4, order * 0.62 + aSeed.w * 0.05, logo);
    float lifted = clamp((uBuild - delay) / mix(0.6, 0.33, logo), 0.0, 1.0) * builder;
    lifted = lifted * lifted * (3.0 - 2.0 * lifted);
    vec2 fx = vec2(0.0);
    float glint = 0.0;
    if (lifted > 0.0) {
      vec2 fxA;
      vec2 fxB;
      vec3 a = placed(uShapeA, aSeed, t, uAgeA, fxA);
      vec3 b = placed(uShapeB, aSeed, t, uAgeB, fxB);
      vec3 shape = mix(a, b, m);
      fx = mix(fxA, fxB, m);
      // Between two shapes the points bloom outward and swirl, rather than sliding straight across.
      float bloom = sin(m * PI);
      shape += normalize(shape + vec3(0.0, 0.001, 0.0)) * bloom * (0.6 + 0.7 * aSeed.w);
      shape = turnY(shape, bloom * (0.4 + aSeed.x) * 0.9);
      // Rising, they spiral in round the build's center.
      shape = turnY(shape, (1.0 - lifted) * (1.4 + aSeed.y * 2.2));
      shape += BUILD_CENTER + 0.04 * vec3(sin(t * 2.0 + aSeed.x * 40.0), cos(t * 1.7 + aSeed.y * 40.0), sin(t * 1.3 + aSeed.z * 40.0));
      vec3 arc = vec3(0.0, sin(lifted * PI) * 1.6, 0.0);
      p = mix(p, shape, lifted) + arc * step(lifted, 0.999);
      // A band of light sweeps across the finished mark every few seconds.
      float sweep = mod(t * 1.7, 9.0) - 4.5;
      float g = aLogo.x * 0.6 + aLogo.y * 0.8 - sweep;
      glint = logo * step(0.999, uBuild) * exp(-g * g / 0.18);
    }

    // The scan line, sweeping in from the horizon.
    float fromScan = p.z - uScan;
    float scan = exp(-fromScan * fromScan / 0.3) * (1.0 - lifted);

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float depth = -view.z;
    float lift = clamp(ring * uBoot + near + core + wave + lifted * 0.8 + alive * 1.5, 0.0, 1.5);
    float mark = lifted * logo;
    float landing = mark * lifted * (1.0 - lifted) * 4.0;
    gl_PointSize = uSize * uPixelRatio * (1.0 + lift * 0.6 + scan * 0.6 + mark * 0.5 + glint * 0.7 + fx.x * lifted * 0.3 + alive * 0.9) / depth;
    float fog = 1.0 - exp(-uFog * uFog * depth * depth);
    // On arrival the field comes on outward from the center.
    float reach = uBoot * 80.0;
    float on = 1.0 - smoothstep(reach - 8.0, reach, r);
    float shimmer = 0.5 + 0.5 * sin(t * 3.0 + aSeed.x * 30.0);
    // The Proto mark is drawn white, as it is everywhere else; the other shapes shimmer yellow, and
    // the parts of a find that light up glow yellow.
    vMint = clamp(ring * uBoot * (0.75 + 0.25 * uRingHover) + near * 0.8 + core + wave * 0.9 + lifted * (1.0 - logo) * (0.25 + 0.35 * shimmer) + lifted * fx.x * 0.7 + landing * 0.9 + alive, 0.0, 1.0);
    vScan = max(scan, mark * 0.6 + glint * 0.9);
    vAlpha = max(on, lifted) * (1.0 - fog) * (0.42 + 0.58 * clamp(lift + scan * 0.8 + mark + glint, 0.0, 1.0));
    // The points kept for building hide in the floor until they lift; a find can hide some of its own.
    vAlpha *= mix(1.0, max(lifted, alive), aExtra) * (1.0 - fx.y * lifted) * (1.0 - board * 0.75 * (1.0 - alive));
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

function fieldGeometry(step: number, extras: number, far = FAR): { geometry: THREE.BufferGeometry; count: number } {
  const positions: number[] = []
  const seeds: number[] = []
  const extra: number[] = []
  const next = random(7)
  for (let z = far; z <= NEAR; z += step) {
    for (let x = -HALF_WIDTH; x <= HALF_WIDTH; x += step) {
      positions.push(x, 0, z)
      seeds.push(next(), next(), next(), next())
      extra.push(0)
    }
  }
  // The points kept just for building: scattered on the floor near the center, hidden there until
  // they lift. Their third seed stays under 0.55, the builders' share, like the floor's builders.
  for (let i = 0; i < extras; i++) {
    const radius = 8 * Math.sqrt(next())
    const angle = next() * Math.PI * 2
    positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
    seeds.push(next(), next(), next() * 0.55, next())
    extra.push(1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4))
  geometry.setAttribute('aExtra', new THREE.Float32BufferAttribute(extra, 1))
  // Each point's place in the Proto mark, filled in once the mark has loaded (see loadLogo).
  geometry.setAttribute('aLogo', new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3))
  return { geometry, count: positions.length / 3 }
}

/**
 * Reads the Proto mark, fills it on a small canvas, and gives every point a spot in it, built as
 * a solid: most points on its front and back faces, the rest on its edges and spread through its
 * depth, so the outline reads crisp and the mark has walls when it turns. Resolves false if the
 * mark can't be read.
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
    const isOn = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && pixels[(y * size + x) * 4 + 3]! > 127
    const filled: number[] = []
    const edges: number[] = []
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!isOn(x, y)) continue
        filled.push(y * size + x)
        if (!isOn(x - 1, y) || !isOn(x + 1, y) || !isOn(x, y - 1) || !isOn(x, y + 1)) edges.push(y * size + x)
      }
    }
    if (filled.length === 0) return false

    const attribute = geometry.getAttribute('aLogo') as THREE.BufferAttribute
    const next = random(11)
    for (let i = 0; i < attribute.count; i++) {
      const onEdge = edges.length > 0 && next() < 0.4
      const pool = onEdge ? edges : filled
      const pixel = pool[Math.floor(next() * pool.length)]!
      const u = ((pixel % size) + next()) / size
      const v = (Math.floor(pixel / size) + next()) / size
      // Edges run through the mark's depth; the rest sit on its front or back face.
      const z = onEdge ? (next() * 2 - 1) * LOGO_DEPTH : (next() < 0.5 ? -1 : 1) * LOGO_DEPTH * (0.85 + 0.15 * next())
      attribute.setXYZ(i, (u - 0.5) * LOGO_SIZE, (0.5 - v) * LOGO_SIZE, z)
    }
    attribute.needsUpdate = true
    return true
  } catch {
    return false
  }
}

/**
 * The Lorenz attractor's path: the system run past its start, then sampled, scaled to the size of
 * the other shapes, into a texture the shader reads along.
 */
function lorenzTexture(): THREE.DataTexture {
  const data = new Float32Array(LORENZ_SIDE * LORENZ_SIDE * 4)
  const state = { x: 0.1, y: 0, z: 0 }
  const dt = 0.005
  const step = () => {
    const { x, y, z } = state
    state.x += 10 * (y - x) * dt
    state.y += (x * (28 - z) - y) * dt
    state.z += (x * y - (8 / 3) * z) * dt
  }
  for (let i = 0; i < 2000; i++) step()
  for (let i = 0; i < LORENZ_SIDE * LORENZ_SIDE; i++) {
    step()
    step()
    data.set([state.x * 0.11, (state.z - 25) * 0.11, state.y * 0.11, 1], i * 4)
  }
  const texture = new THREE.DataTexture(data, LORENZ_SIDE, LORENZ_SIDE, THREE.RGBAFormat, THREE.FloatType)
  texture.needsUpdate = true
  return texture
}

/** The seven four-square pieces, as cells (x right, y up). */
const PIECES: readonly (readonly [number, number])[][] = [
  [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [1, 1]],
  [[0, 0], [1, 0], [1, 1], [2, 1]],
  [[1, 0], [2, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [0, 1]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
]

/**
 * A stack of falling blocks: pieces dropped one by one into the well, each where it lands lowest
 * (with a little chance), written into `data` as each cell's column, row, the second it starts to
 * fall and which piece it's part of. Returns how many cells there are.
 */
function stackBlocks(data: Float32Array, next: () => number): number {
  const taken = new Set<string>()
  const free = (x: number, y: number) => x >= 0 && x < BLOCKS_COLUMNS && y >= 0 && !taken.has(`${x},${y}`)
  const turn = (cells: readonly (readonly [number, number])[], times: number) => {
    let out = cells.map(([x, y]) => [x, y] as [number, number])
    for (let i = 0; i < times; i++) out = out.map(([x, y]) => [y, -x])
    const minX = Math.min(...out.map(([x]) => x))
    const minY = Math.min(...out.map(([, y]) => y))
    return out.map(([x, y]) => [x - minX, y - minY] as [number, number])
  }
  data.fill(0)
  let count = 0
  for (let piece = 0; piece < 18 && count <= BLOCKS_MAX - 4; piece++) {
    const shape = PIECES[Math.floor(next() * PIECES.length)]!
    let best: { cells: [number, number][]; x: number; y: number; score: number } | null = null
    for (let rotation = 0; rotation < 4; rotation++) {
      const cells = turn(shape, rotation)
      const width = Math.max(...cells.map(([x]) => x)) + 1
      for (let x = 0; x + width <= BLOCKS_COLUMNS; x++) {
        let y = 16
        while (y > 0 && cells.every(([cx, cy]) => free(x + cx, y - 1 + cy))) y--
        const top = y + Math.max(...cells.map(([, cy]) => cy))
        const score = top + next() * 1.2
        if (!best || score < best.score) best = { cells, x, y, score }
      }
    }
    if (!best) break
    const landed = best
    if (landed.y + Math.max(...landed.cells.map(([, cy]) => cy)) > 8) break
    for (const [cx, cy] of landed.cells) {
      taken.add(`${landed.x + cx},${landed.y + cy}`)
      data.set([landed.x + cx, landed.y + cy, 0.3 + piece * 0.42, piece], count * 4)
      count++
    }
  }
  return count
}

/** The Game of Life on a small square grid with dead edges: one generation. */
function lifeStep(grid: Uint8Array, out: Uint8Array) {
  for (let y = 0; y < LIFE_N; y++) {
    for (let x = 0; x < LIFE_N; x++) {
      let around = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue
          const nx = x + dx
          const ny = y + dy
          if (nx >= 0 && ny >= 0 && nx < LIFE_N && ny < LIFE_N) around += grid[ny * LIFE_N + nx]!
        }
      }
      const alive = grid[y * LIFE_N + x] === 1
      out[y * LIFE_N + x] = around === 3 || (alive && around === 2) ? 1 : 0
    }
  }
}

/** A Game of Life to start: a random soup in the middle, gliders heading in from the corners. */
function lifeSeed(grid: Uint8Array, next: () => number) {
  grid.fill(0)
  const middle = LIFE_N / 2
  for (let y = middle - 13; y < middle + 13; y++) {
    for (let x = middle - 13; x < middle + 13; x++) grid[y * LIFE_N + x] = next() < 0.34 ? 1 : 0
  }
  const glider: readonly [number, number][] = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]]
  const corners: readonly [number, number, number, number][] = [
    [2, 2, 1, 1],
    [LIFE_N - 3, 2, -1, 1],
    [2, LIFE_N - 3, 1, -1],
    [LIFE_N - 3, LIFE_N - 3, -1, -1],
  ]
  for (const [ox, oy, sx, sy] of corners) {
    for (const [gx, gy] of glider) grid[(oy + gy * sy) * LIFE_N + ox + gx * sx] = 1
  }
}

/** A find that belongs to today in Boston: the Zakim on Marathon Monday, a pumpkin on Halloween. */
function seasonalFind(): Find | null {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric', weekday: 'short' }).formatToParts(new Date())
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const month = Number(part('month'))
  const day = Number(part('day'))
  const key: FindKey | null = month === 10 && day === 31 ? 'pumpkin' : month === 4 && part('weekday') === 'Mon' && day >= 15 && day <= 21 ? 'zakim' : null
  return key ? findOf(key) : null
}

const findOf = (key: FindKey) => FINDS.find((find) => find.key === key)!

/**
 * Draws `count` of `pool` at random, each as likely as its weight and none twice, in the order
 * they came out: so a run is in no order, and the likelier ones aren't always first.
 */
function drawWeighted<T extends { weight: number }>(pool: readonly T[], count: number, next: () => number): T[] {
  const left = [...pool]
  const drawn: T[] = []
  while (drawn.length < count && left.length > 0) {
    const total = left.reduce((sum, item) => sum + item.weight, 0)
    let at = next() * total
    let pick = left.length - 1
    for (let i = 0; i < left.length; i++) {
      at -= left[i]!.weight
      if (at < 0) {
        pick = i
        break
      }
    }
    drawn.push(...left.splice(pick, 1))
  }
  return drawn
}

/** Shown once per visit in the browser's console, for whoever looks. */
const consoleHint = { shown: false }

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const easeOut = (value: number) => 1 - Math.pow(1 - clamp01(value), 3)
const smooth = (value: number) => {
  const x = clamp01(value)
  return x * x * (3 - 2 * x)
}
/** A signed coordinate with a fixed width, for the readout: "+12.40", "−03.10". */
const coordinate = (value: number) => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(2).padStart(5, '0')}`

export interface FieldLabels {
  /** The readout while a charge builds, and once it's held past full. */
  charge: string
  overcharge: string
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
  /** A find has started to build (or the Game of Life to play): which one, and how rare. */
  onFind?: (find: { key: FindKey; tier: FindTier }) => void
}

/**
 * Draws the field into `host`, sized to it. On the host's parent it sets `data-hover` while the
 * pointer is on the Circle, `data-charging` while a charge is building, and `data-touched` after
 * the first move or press.
 * Returns a function that stops it and frees everything it made.
 */
export function mountField(host: HTMLElement, { onReady, onApply, readout, labels, fov = 36, onFind }: FieldOptions): () => void {
  const frame = host.parentElement ?? host
  const css = getComputedStyle(host)
  const sun = new THREE.Color(css.getPropertyValue('--sun').trim() || '#fbf989')
  const frost = new THREE.Color(css.getPropertyValue('--frost').trim() || '#ffffff')

  const phone = window.innerWidth < 700
  const renderer = new THREE.WebGLRenderer({ antialias: !phone, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, phone ? PHONE.pixelRatio : 2))
  // The page's own ground, so the scene never ends on an edge.
  renderer.setClearColor(new THREE.Color(css.getPropertyValue('--harbor').trim() || '#0c1d27'), 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const canvas = renderer.domElement
  // Sideways drags turn the camera; up and down still scroll the page.
  canvas.style.touchAction = 'pan-y'
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200)

  const { geometry, count } = phone ? fieldGeometry(PHONE.step, PHONE.extras, PHONE.far) : fieldGeometry(0.32, EXTRA_BUILDERS)
  const pulses = Array.from({ length: PULSES }, () => new THREE.Vector4(0, 0, -100, 0))
  // This visit's own dice: seeded off the browser's, not the clock, so two loads a moment apart
  // (a reload, a second tab) still get different shows.
  const chance = random(Math.floor(Math.random() * 4294967296))

  // What some finds read in the shader: the Lorenz path, the blocks' stack, the Game of Life.
  const lorenz = lorenzTexture()
  const blocksData = new Float32Array(BLOCKS_MAX * 4)
  const blocks = new THREE.DataTexture(blocksData, BLOCKS_MAX, 1, THREE.RGBAFormat, THREE.FloatType)
  const blocksCount = { value: stackBlocks(blocksData, chance) }
  blocks.needsUpdate = true
  const lifeGrid = new Uint8Array(LIFE_N * LIFE_N)
  const lifeNext = new Uint8Array(LIFE_N * LIFE_N)
  const lifeData = new Uint8Array(LIFE_N * LIFE_N * 4)
  const lifeTexture = new THREE.DataTexture(lifeData, LIFE_N, LIFE_N, THREE.RGBAFormat, THREE.UnsignedByteType)
  lifeTexture.needsUpdate = true
  const showLife = () => {
    for (let i = 0; i < lifeGrid.length; i++) lifeData[i * 4] = lifeGrid[i] ? 255 : 0
    lifeTexture.needsUpdate = true
  }
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uSize: { value: phone ? PHONE.size : 24 },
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
      uAgeA: { value: 0 },
      uAgeB: { value: 0 },
      uCamAngle: { value: 0 },
      uLife: { value: 0 },
      uLifeTex: { value: lifeTexture },
      uLorenz: { value: lorenz },
      uBlocks: { value: blocks },
      uBlocksN: { value: blocksCount.value },
      uPulses: { value: pulses },
      uColor: { value: frost },
      uAccent: { value: sun },
    },
  })
  scene.add(new THREE.Points(geometry, material))

  // ---- The show: what the field builds, run after run ----------------------------------------
  // Each run is a few builds drawn at random, in no order, with the Proto mark somewhere among them
  // (once it has loaded; if it can't be read, runs go without it); then it all pours back down and
  // rests. The Game of Life plays in place of a rest. A find that's asked for (typed, or summoned
  // on the field) builds next.
  interface RunStage {
    id: number
    hold: number
    find?: Find
  }
  type Phase = 'rest' | 'rise' | 'hold' | 'morph' | 'fall' | 'life'
  const logoReady = { value: false }
  void loadLogo(geometry).then((loaded) => {
    logoReady.value = loaded
  })
  const seasonal = seasonalFind()
  const show = {
    phase: 'rest' as Phase,
    clock: 0,
    restFor: FIRST_REST,
    riseFor: RISE,
    run: [] as RunStage[],
    index: 0,
    ageA: 0,
    ageB: 0,
    lifeNext: false,
    lifeTimer: 0,
    queued: null as RunStage | null,
    /** What the last run drew, so the next one draws from the rest. */
    drawn: new Set<number>(),
  }
  const stageOf = (find: Find): RunStage => ({ id: find.id, hold: find.hold, find })
  const logoStage = (): RunStage => ({ id: LOGO, hold: LOGO_HOLD })

  /** A find is starting: tell the page, and lay out a fresh stack if it's the blocks. */
  const announce = (stage: RunStage | undefined) => {
    if (!stage?.find) return
    if (stage.find.key === 'blocks') {
      blocksCount.value = stackBlocks(blocksData, chance)
      blocks.needsUpdate = true
      material.uniforms.uBlocksN!.value = blocksCount.value
    }
    onFind?.({ key: stage.find.key, tier: stage.find.tier })
  }

  /** Everything a run can draw: the everyday shapes, and the finds as often as their tier allows. */
  const builds: readonly { stage: RunStage; weight: number }[] = [
    ...SHAPE_STAGES.map((stage) => ({ stage, weight: 1 })),
    ...FINDS.flatMap((find) => {
      const weight = DRAW_WEIGHT[find.tier]
      return weight ? [{ stage: stageOf(find), weight }] : []
    }),
  ]

  const planRun = (): RunStage[] => {
    // A new draw each run, from what the last run left out, in the order it comes out.
    const fresh = builds.filter((build) => !show.drawn.has(build.stage.id))
    const run: RunStage[] = drawWeighted(fresh.length >= RUN_BUILDS ? fresh : builds, RUN_BUILDS, chance).map((build) => ({ ...build.stage }))
    show.drawn = new Set(run.map((stage) => stage.id))
    // Something else goes in at a place of its own, anywhere in the run.
    const insert = (stage: RunStage) => run.splice(Math.floor(chance() * (run.length + 1)), 0, stage)
    if (logoReady.value) insert(logoStage())
    if (seasonal && !run.some((stage) => stage.id === seasonal.id)) insert(stageOf(seasonal))
    if (chance() < LEGENDARY_ODDS) {
      const legendary = FINDS.filter((find) => find.tier === 'legendary')
      const find = legendary[Math.floor(chance() * legendary.length)]
      if (find?.key === 'life') show.lifeNext = true
      // The launch goes last, in place of what was there (and of the rocket, its other self, if
      // that was drawn too), so it leaves and the run comes down behind it.
      else if (find) {
        const rocket = run.findIndex((stage) => stage.id === ROCKET)
        if (rocket >= 0) run.splice(rocket, 1)
        else run.pop()
        run.push(stageOf(find))
      }
    }
    return run
  }

  const startRun = (run: RunStage[]) => {
    show.run = run
    show.index = 0
    show.phase = 'rise'
    show.clock = 0
    show.riseFor = run[0]?.id === LOGO ? LOGO_RISE : RISE
    show.ageA = 0
    show.ageB = 0
    announce(run[0])
  }

  const beginLife = () => {
    lifeSeed(lifeGrid, chance)
    showLife()
    show.phase = 'life'
    show.clock = 0
    show.lifeTimer = 0
    onFind?.({ key: 'life', tier: findOf('life').tier })
  }

  /** Moves the show on by `dt` seconds and says where the build stands. */
  const advance = (dt: number) => {
    show.clock += dt
    show.ageA += dt
    show.ageB += dt
    for (let guard = 0; guard < 6; guard++) {
      const stage = show.run[show.index]
      if (show.phase === 'rest') {
        if (show.clock < show.restFor) break
        const queued = show.queued
        show.queued = null
        startRun(queued ? [queued] : planRun())
      } else if (show.phase === 'life') {
        if (show.clock < LIFE_TIME) break
        show.phase = 'rest'
        show.clock = 0
        show.restFor = show.queued ? 0.3 : REST * 0.5
      } else if (show.phase === 'rise') {
        if (show.clock < show.riseFor) break
        show.clock -= show.riseFor
        show.phase = 'hold'
      } else if (show.phase === 'hold') {
        if (!stage || show.clock < stage.hold) break
        show.clock -= stage.hold
        if (show.index >= show.run.length - 1) show.phase = 'fall'
        else {
          show.phase = 'morph'
          show.ageB = 0
          announce(show.run[show.index + 1])
        }
      } else if (show.phase === 'morph') {
        if (show.clock < MORPH) break
        show.clock -= MORPH
        show.index += 1
        show.phase = 'hold'
        show.ageA = show.ageB
      } else {
        if (show.clock < FALL) break
        show.clock -= FALL
        if (show.lifeNext) {
          show.lifeNext = false
          beginLife()
        } else {
          show.phase = 'rest'
          show.restFor = show.queued ? 0.3 : REST
        }
      }
    }
    if (show.phase === 'life') {
      show.lifeTimer += dt
      while (show.lifeTimer >= LIFE_STEP) {
        show.lifeTimer -= LIFE_STEP
        lifeStep(lifeGrid, lifeNext)
        lifeGrid.set(lifeNext)
        showLife()
      }
    }
    const id = show.run[show.index]?.id ?? 0
    const after = show.run[show.index + 1]?.id ?? id
    const life = show.phase === 'life' ? Math.min(smooth(show.clock / 0.8), smooth((LIFE_TIME - show.clock) / 1)) : 0
    const frame = { lift: 0, a: id, b: id, mix: 0, ageA: show.ageA, ageB: show.ageB, life }
    if (show.phase === 'rise') frame.lift = smooth(show.clock / show.riseFor)
    else if (show.phase === 'hold') frame.lift = 1
    else if (show.phase === 'morph') Object.assign(frame, { lift: 1, b: after, mix: smooth(show.clock / MORPH) })
    else if (show.phase === 'fall') frame.lift = 1 - smooth(show.clock / FALL)
    return frame
  }

  /** Something asked for this stage: build it as soon as it can be. */
  const summon = (stage: RunStage) => {
    if (stage.find?.key === 'life') {
      if (show.phase === 'life') return
      if (show.phase === 'rest') {
        beginLife()
        return
      }
      // Bring the run down now, and play it after.
      show.lifeNext = true
      if (show.phase !== 'fall') {
        show.run = show.run.slice(0, show.index + 1)
        if (show.phase === 'hold') show.clock = Math.max(show.clock, (show.run[show.index]?.hold ?? 0) - 0.2)
      }
      return
    }
    if (show.phase === 'rest' || show.phase === 'fall' || show.phase === 'life') {
      show.queued = stage
      if (show.phase === 'rest') show.restFor = Math.min(show.restFor, show.clock + 0.1)
      if (show.phase === 'life') show.clock = Math.max(show.clock, LIFE_TIME - 1)
      return
    }
    const current = show.run[show.index]
    const upNext = show.run[show.index + 1]
    if (current?.id === stage.id || upNext?.id === stage.id) return
    show.run.splice(show.phase === 'morph' ? show.index + 2 : show.index + 1, 0, stage)
    // What's up now makes way: straight away if it's built, briefly once it is if it's rising.
    if (show.phase === 'hold' && current) show.clock = Math.max(show.clock, current.hold - 0.3)
    if (show.phase === 'rise' && current) current.hold = Math.min(current.hold, 0.8)
  }

  // Typed anywhere on the page (but not into a form), a find's word builds it next; "proto"
  // brings back the Proto mark.
  const typed = { text: '' }
  const onKey = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.key.length !== 1) return
    const target = event.target as HTMLElement | null
    if (target && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName))) return
    if (!/^[a-z]$/i.test(event.key)) {
      typed.text = ''
      return
    }
    typed.text = (typed.text + event.key.toLowerCase()).slice(-16)
    if (typed.text.endsWith('proto') && logoReady.value) {
      typed.text = ''
      summon(logoStage())
      return
    }
    const find = FINDS.find((each) => each.words.some((word) => typed.text.endsWith(word)))
    if (find) {
      typed.text = ''
      summon(stageOf(find))
    }
  }
  window.addEventListener('keydown', onKey)

  // On the field: five quick clicks summon a rare find; holding a full charge on well past full
  // summons an epic or legendary one when it's let go.
  const clicks: number[] = []
  const pick = (tiers: readonly FindTier[]) => {
    const pool = FINDS.filter((find) => tiers.includes(find.tier))
    return pool[Math.floor(chance() * pool.length)]!
  }

  if (!consoleHint.shown) {
    consoleHint.shown = true
    console.info('%cThe field takes requests.', 'color: #fbf989', 'Try typing gpu, boston or launch anywhere on the page. Some things it only builds once in a while.')
  }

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
  const press = { down: false, lastX: 0, lastAt: 0, moved: 0, charge: 0, dragging: false, over: 0 }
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
      press.over = 0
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
    press.over = 0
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
    const overcharged = press.over > 1.4
    press.over = 0
    // On the Circle, a press is the way in. Anywhere else it sends a ring out, as big as the charge.
    if (onApply && pointer.overCircle && press.charge < 0.25) {
      onApply()
      press.charge = 0
      return
    }
    if (onGround) pulseAt(pointer.onField.x, pointer.onField.y, 0.7 + press.charge * 1.8 + (overcharged ? 1 : 0))
    press.charge = 0
    if (overcharged) {
      summon(stageOf(pick(['epic', 'legendary'])))
      return
    }
    clicks.push(event.timeStamp)
    while (clicks.length > 0 && event.timeStamp - clicks[0]! > 2500) clicks.shift()
    if (clicks.length >= 5) {
      clicks.length = 0
      summon(stageOf(pick(['rare'])))
    }
  }

  const onLeave = () => {
    pointer.inside = false
    pointer.overCircle = false
  }

  const onCancel = () => {
    press.down = false
    press.dragging = false
    press.charge = 0
    press.over = 0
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
    // The show starts once the arrival is done.
    const build = boot >= 1 ? advance(dt) : { lift: 0, a: 0, b: 0, mix: 0, ageA: 0, ageB: 0, life: 0 }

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
    // On a tall screen (a phone) the camera stands back while something is built, so it fits.
    const tall = camera.aspect < 0.85
    target.radius = 13 - progress * 2.6 - build.lift * 1.2 + (tall ? build.lift * 7 : 0)
    target.height = 4.4 - progress * 1.2 - pointer.pageY * 0.3 + 0.5 * Math.sin(time * 0.21) + build.lift * 0.6
    // While the Game of Life plays, the camera rises to look down on the floor like a board.
    target.radius -= build.life * 4
    target.height += build.life * 7
    // While something is being built, the camera looks up past it, so what's built stands low in
    // the frame, clear of the page's words at the top. On a tall screen (a phone) it looks a little
    // higher still.
    target.lookY = 0.3 + build.lift * 3.5 + (tall ? 1.6 - build.lift * 0.9 : 0)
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
    if (press.down && !press.dragging) {
      // Held on past a full charge, it overcharges.
      if (press.charge >= 1) press.over += dt
      press.charge = Math.min(1, press.charge + dt / CHARGE_TIME)
    }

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
    uniforms.uAgeA!.value = build.ageA
    uniforms.uAgeB!.value = build.ageB
    uniforms.uLife!.value = build.life
    uniforms.uCamAngle!.value = current.angle
    // The scan line: far to near, then a rest.
    const phase = (time % SCAN_EVERY) / SCAN_TIME
    uniforms.uScan!.value = boot >= 1 && phase < 1 ? FAR + (NEAR - FAR) * phase : 999

    // The readout, a few times a second: where the pointer is on the field, and any charge.
    loop.ticks += 1
    if (readout && loop.ticks % 4 === 0) {
      readout.textContent = pointer.inside
        ? `X ${coordinate(pointer.onField.x)}  Z ${coordinate(pointer.onField.y)}${press.charge > 0.05 ? `  ${press.over > 0 ? labels.overcharge : labels.charge} ${Math.round(press.charge * 100 + press.over * 40)}%` : ''}`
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
    window.removeEventListener('keydown', onKey)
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
    lorenz.dispose()
    blocks.dispose()
    lifeTexture.dispose()
    renderer.dispose()
    canvas.remove()
  }
}
