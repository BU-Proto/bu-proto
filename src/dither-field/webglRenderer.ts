import { driftPose, swayPhases } from './ambient'
import { DETAIL, DETAIL_GLSL, detailTile } from './detail'
import { DITHER_GLSL, inkIndex, TILT } from './dither'
import { gradientPixels } from './gradient'
import { PRINT_SEED } from './printLayer'
import type { FieldFrame, FieldGeometry, FieldPicture, FieldRenderer } from './renderer'
import { ASSEMBLE, BEND_KNOTS, CUT, FIELD, PICTURE_TAKE, TAKE, ZONE } from './settings'
import { shapeFrames, type GradientMap } from './shapes'

/** A number as a GLSL float literal. */
const glsl = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n))

// One triangle that covers the viewport; no vertex buffers needed.
const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`

// Per pixel: which cell of the tilted lattice it is in, and that cell's one ink. The cursor's wind
// carries the print itself: a pixel is first moved back to where what it shows sits at rest, so
// the cells, inks and all, are pushed along and ease home, and nothing is added or taken away.
// The cell reads the picture's light at its own middle (between its two latest paintings, and
// swaying), turned down behind marked text, with the fine weather through it (detail.ts), and
// dithers it (dither.ts). Every pixel of a cell gets the same answer, so cells are flat and
// hard-edged. Round the cursor, in the zone, cells a few times as big read how bright the print is
// under them and are white or the ground by the same matrix. A page can hand it a picture of its
// own (FieldPicture): the field's picture is bent to meet it (only where it is read: the lattice
// and the matrix never move), and as the page's picture's mix comes in each cell's light passes
// from the field's to the picture's, mixed as shares of cells (dither.ts ditherBetween), so the
// two are one print changing tone in the matrix's own order, from the bend's upper line down.
const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uGradient;
uniform sampler2D uGradientNext;
uniform float uMix;
uniform sampler2D uCells;
uniform sampler2D uWarp;
uniform float uWarpOn;
uniform vec2 uWarpScale;
uniform vec2 uWarpSize;
uniform vec2 uView;
uniform vec2 uCanvas;
uniform float uDpr;
uniform vec2 uCell;
uniform ivec2 uGrid;
uniform vec2 uSway;
uniform vec2 uMapSize;
uniform vec2 uSpan;
uniform float uDrift;
uniform vec2 uDriftFlow;
uniform float uLight;
uniform float uGrain;
uniform vec2 uTilt;
uniform float uTime;
uniform vec4 uReveal;
uniform vec4 uZone;
uniform vec4 uCut[${CUT.MAX_POINTS}];
uniform float uCutPace[${CUT.MAX_POINTS}];
uniform int uCutCount;
uniform vec4 uCutBox;
uniform highp sampler2D uPicture;
uniform ivec2 uPictureSize;
uniform vec3 uPictureBox;
uniform float uPictureMix;
uniform vec4 uBend[${BEND_KNOTS}];
uniform float uBendOn;
uniform float uTakeMode;
uniform vec4 uTake;
uniform vec4 uGather;
uniform vec4 uGatherKeep;
uniform float uGatherOn;

out vec4 fragColor;
${DITHER_GLSL}${DETAIL_GLSL}
vec3 gradient(vec2 uv) {
  vec2 st = (clamp(uv, 0.0, 1.0) * (uMapSize - 1.0) + 0.5) / uMapSize;
  return mix(texture(uGradient, st).rgb, texture(uGradientNext, st).rgb, uMix);
}

vec2 sway(vec2 css) {
  return vec2(
    ${glsl(FIELD.SWAY_X)} * sin(css.y * ${glsl(FIELD.SWAY_X_FREQ)} + uSway.x),
    ${glsl(FIELD.SWAY_Y)} * sin(css.x * ${glsl(FIELD.SWAY_Y_FREQ)} + uSway.y)
  );
}

// A point of the lattice (in cells) on screen, in device px.
vec2 onScreen(vec2 lattice) {
  vec2 mid = lattice * uGrain;
  return vec2(mid.x * uTilt.x - mid.y * uTilt.y, mid.x * uTilt.y + mid.y * uTilt.x);
}

// A point on screen (device px) on the lattice, in cells: onScreen's inverse.
vec2 onLattice(vec2 screen) {
  return vec2(screen.x * uTilt.x + screen.y * uTilt.y, screen.y * uTilt.x - screen.x * uTilt.y) / uGrain;
}

// The cursor's cut at a cell (settings' CUT): where the cell reads the print from, and how much of
// its light it keeps. In the groove along the path the light comes down to the layer under the top
// one, its edge ragged by the cell's hash; in the rim past it the cell reads from nearer the line
// and a little brighter, so what the groove pushed aside lies along its edges. Both heal with the
// path's points, and are as wide and deep as the cursor was fast there (its pace, along the segment).
vec2 cutAt(ivec2 cell, out float keep) {
  vec2 at = vec2(cell) + 0.5;
  keep = 1.0;
  if (uCutCount < 2) return at;
  vec2 p = onScreen(at);
  if (p.x < uCutBox.x || p.y < uCutBox.y || p.x > uCutBox.z || p.y > uCutBox.w) return at;
  float dist = 1e9;
  float life = 0.0;
  float pace = 0.0;
  vec2 normal = vec2(0.0);
  for (int i = 1; i < ${CUT.MAX_POINTS}; i++) {
    if (i >= uCutCount) break;
    vec4 b = uCut[i];
    if (b.w < 0.5) continue;
    vec4 a = uCut[i - 1];
    vec2 ab = b.xy - a.xy;
    float len2 = max(dot(ab, ab), 1e-4);
    float t = clamp(dot(p - a.xy, ab) / len2, 0.0, 1.0);
    vec2 q = a.xy + ab * t;
    float d = distance(p, q);
    if (d < dist) {
      dist = d;
      life = mix(a.z, b.z, t);
      pace = mix(uCutPace[i - 1], uCutPace[i], t);
      normal = d > 1e-3 ? (p - q) / d : vec2(-ab.y, ab.x) / sqrt(len2);
    }
  }
  if (life <= 0.0) return at;
  float width = mix(${glsl(CUT.WIDTH[0])}, ${glsl(CUT.WIDTH[1])}, pace);
  float edge = width * uDpr * life * (0.75 + 0.5 * cellHash(cell, 43));
  if (dist < edge) {
    keep = mix(1.0, mix(${glsl(CUT.FLOOR[0])}, ${glsl(CUT.FLOOR[1])}, pace), life);
    return at;
  }
  float rim = mix(${glsl(CUT.RIM[0])}, ${glsl(CUT.RIM[1])}, pace) * uDpr;
  float past = dist - edge;
  if (past >= rim) return at;
  float fall = 1.0 - past / rim;
  keep = 1.0 + ${glsl(CUT.PILE)} * life * fall;
  return onLattice(p - normal * mix(${glsl(CUT.SHIFT[0])}, ${glsl(CUT.SHIFT[1])}, pace) * uDpr * life * fall);
}

// The bend at a column of the screen (CSS px across): the upper line at rest and where it's drawn,
// then the lower's.
vec4 bendAt(float x) {
  float k = clamp(x / uView.x, 0.0, 1.0) * ${glsl(BEND_KNOTS - 1)};
  int i = min(int(k), ${BEND_KNOTS - 2});
  return mix(uBend[i], uBend[i + 1], k - float(i));
}

// Where a point on screen (CSS px) reads the picture down its column: as it is, or bent to meet a
// page's picture, stretched straight between the screen's top, the bend's two lines and its foot.
float bentY(vec2 css) {
  if (uBendOn < 0.5) return css.y;
  vec4 b = bendAt(css.x);
  if (css.y < b.y) return css.y * b.x / max(b.y, 0.001);
  if (css.y < b.w) return b.x + (css.y - b.y) * (b.z - b.x) / max(b.w - b.y, 0.001);
  return b.z + (css.y - b.w) * (uView.y - b.z) / max(uView.y - b.w, 0.001);
}

// The picture's light at a point of the lattice (in cells), and how open the sky is. Its sway goes
// as a page's picture comes in.
vec3 lightAt(vec2 lattice, out float open) {
  vec2 css = onScreen(lattice) / uDpr;
  // From the CPU, on the wake's grid: the cell's share of the light and how open the sky is there.
  vec4 state = texture(uCells, css * uDpr / uCell / vec2(uGrid));
  open = state.g;
  // Gathered by a page: the cell reads the picture somewhere else, and outside what is kept of it
  // there is only the ground.
  vec2 from = css;
  if (uGatherOn > 0.5) {
    from = css * uGather.xy + uGather.zw;
    if (css.x < uGatherKeep.x || css.y < uGatherKeep.y || css.x > uGatherKeep.z || css.y > uGatherKeep.w
      || from.x < 0.0 || from.y < 0.0 || from.x > uView.x || from.y > uView.y) return vec3(0.0);
  }
  vec2 at = vec2(from.x, bentY(from)) / uView;
  vec3 light = gradient(vec2(mix(uSpan.x, uSpan.y, at.x), at.y) + sway(from) * (1.0 - uPictureMix));

  light *= state.r * uLight * open;
  // The weather lies on the lattice.
  if (uDrift > 0.0) light = weather(light, lattice, uDriftFlow, uDrift * state.r);

  return light;
}

// A page's picture's light at a cell, read as a print layer reads it (printLayer's PRINT_SHADER):
// the cover at the sample the cell's middle is in, the light between the four round it, each
// counting by its cover. Dark where the picture leaves the cell clear.
vec3 pictureAt(ivec2 cell, vec2 css) {
  vec2 at = (css - uPictureBox.xy) / uPictureBox.z;
  ivec2 near = ivec2(floor(at));
  if (near.x < 0 || near.y < 0 || near.x >= uPictureSize.x || near.y >= uPictureSize.y) return vec3(0.0);
  float cover = texelFetch(uPicture, near, 0).a;
  if (!(cover > 0.0)) return vec3(0.0);
  if (cover < 1.0 && cellHash(cell, ${PRINT_SEED}) >= cover) return vec3(0.0);
  vec2 b = at - 0.5;
  vec2 low = floor(b);
  vec2 f = b - low;
  ivec2 last = uPictureSize - 1;
  ivec2 p0 = clamp(ivec2(low), ivec2(0), last);
  ivec2 p1 = clamp(ivec2(low) + 1, ivec2(0), last);
  vec4 a00 = texelFetch(uPicture, p0, 0);
  vec4 a10 = texelFetch(uPicture, ivec2(p1.x, p0.y), 0);
  vec4 a01 = texelFetch(uPicture, ivec2(p0.x, p1.y), 0);
  vec4 a11 = texelFetch(uPicture, p1, 0);
  vec2 g = 1.0 - f;
  float w00 = g.x * g.y * a00.a;
  float w10 = f.x * g.y * a10.a;
  float w01 = g.x * f.y * a01.a;
  float w11 = f.x * f.y * a11.a;
  float norm = 1.0 / (w00 + w10 + w01 + w11);
  return (w00 * a00.rgb + w10 * a10.rgb + w01 * a01.rgb + w11 * a11.rgb) * norm;
}

// How much of a cell's light is a page's picture's, 0 to 1, as its mix comes in (settings'
// PICTURE_TAKE): the mix, held back by the cell's depth under the bend's upper line, so the picture
// comes in from that line down. It runs smoothly across the screen, so neighbouring cells change
// together and the change is the print's own fade, never a scatter.
float pictureShare(vec2 css) {
  float edge = 0.0;
  if (uBendOn > 0.5) {
    float k = clamp(css.x / uView.x, 0.0, 1.0) * ${glsl(BEND_KNOTS - 1)};
    int i = min(int(k), ${BEND_KNOTS - 2});
    edge = mix(uBend[i].y, uBend[i + 1].y, k - float(i));
  }
  float down = clamp((css.y - edge) / max(uView.y - edge, 1.0), 0.0, 1.0);
  return clamp((uPictureMix - down * ${glsl(PICTURE_TAKE.sweep)}) / ${glsl(1 - PICTURE_TAKE.sweep)}, 0.0, 1.0);
}

// Whether a page's picture has taken a cell whole, by one of the hard edges of renderer.ts's TAKE.
// Each edge is a few cells wide, laid by the matrix's own order, so it is a clean line on the
// lattice: neither stepped nor scattered.
bool pictureTakes(ivec2 cell, vec2 css) {
  float fringe = (float(bayerRank(cell)) + 0.5) / 64.0 - 0.5;
  int mode = int(uTakeMode + 0.5);
  if (mode == ${TAKE.front}) {
    // A line under the bend's upper line, moving down the screen with the mix.
    float edge = (uBendOn > 0.5 ? bendAt(css.x).y : 0.0) - uTake.x;
    float line = edge + uPictureMix * (uView.y + uTake.y - edge);
    return css.y + fringe * uTake.y < line;
  }
  if (mode == ${TAKE.iris}) return distance(css, uTake.xy) + fringe * uTake.w < uTake.z;
  if (mode == ${TAKE.curtain}) return css.y + fringe * uTake.x > (uBendOn > 0.5 ? bendAt(css.x).w : uView.y);
  if (mode == ${TAKE.assemble}) {
    // Arrived: the sweep from the outer circle to the screen's foot (none, so the planet arrives
    // all at once), each cell a little early or late by its own hash (not its rank: see ASSEMBLE),
    // as lib/reassemble's arrivalAt.
    float inner = uTake.y - uView.y;
    float away = clamp((uTake.w - distance(css, uTake.xy)) / max(uTake.w - inner, 1.0), 0.0, 1.0);
    float arrive = ${glsl(ASSEMBLE.arrive[0])} + ${glsl(ASSEMBLE.sweep)} * away + ${glsl(ASSEMBLE.jitter)} * cellHash(cell, ${ASSEMBLE.seed});
    return arrive <= uTake.z;
  }
  // The tile: its corners give way first, the farthest first, until it is round; then the planet
  // comes over the round of it from its lit top down, never a ring round a heart.
  float far = length(css - uTake.xy) / uTake.z;
  float down = clamp((css.y - uTake.y + uTake.z) / (uTake.z * 2.0), 0.0, 1.0);
  float turn = far > 1.0 ? (1.41421356 - far) / 0.41421356 * 0.3 : 0.3 + down * 0.68;
  return turn + fringe * uTake.w / (uTake.z * 2.0) < uPictureMix;
}

// How sure a cell of the zone is to be in it, 0–1, for its middle's offset from the zone's middle
// (device px) and the zone's radius: solid inside the radius; past it, streaks round it reach a
// share of the radius further, broken by gaps and thinning out as they go.
float zoneReach(vec2 offset, float radius) {
  float far = length(offset);
  if (far <= radius) return 1.0;
  float turn = fract(atan(offset.y, offset.x) / 6.28318531 + 1.0);
  ivec2 ray = ivec2(int(floor(turn * ${glsl(ZONE.RAYS)} + 0.5)) % ${ZONE.RAYS}, 0);
  float reach = radius * mix(${glsl(ZONE.REACH[0])}, ${glsl(ZONE.REACH[1])}, cellHash(ray, 31));
  float past = far - radius;
  if (past >= reach) return 0.0;
  float beats = 4.0 + 7.0 * cellHash(ray, 37);
  float phase = (cellHash(ray, 41) * 2.0 - 1.0) * 3.14159265;
  if (sin(far / radius * beats * 3.14159265 + phase) < -0.05) return 0.0;
  return pow(1.0 - past / reach, 1.5);
}

void main() {
  // Device px from the top-left corner; pixel centers sit on .5.
  vec2 screen = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  // What the wind has carried here sits, at rest, this far upwind: the pixel shows that. A page's
  // picture isn't carried, so the push goes as it comes in.
  if (uWarpOn > 0.5) screen += texture(uWarp, (screen / uDpr * uWarpScale + 0.5) / uWarpSize).rg * uDpr * (1.0 - uPictureMix);
  // The cell of the lattice this pixel is in, and that cell's middle on screen.
  ivec2 cell = ivec2(floor(vec2(screen.x * uTilt.x + screen.y * uTilt.y, screen.y * uTilt.x - screen.x * uTilt.y) / uGrain));
  vec2 css = onScreen(vec2(cell) + 0.5) / uDpr;

  // Past the reveal there is only the ground: the empty sky and its stars, going out
  // toward a page's floor as the sky's own do.
  if (uReveal.x < 1.0) {
    float order = min(1.0, distance(css, uReveal.yz) / uReveal.w * 0.82 + cellHash(cell, 11) * 0.18);
    if (order >= uReveal.x) {
      int ground = skyInk(cell);
      float openSky = texture(uCells, css * uDpr / uCell / vec2(uGrid)).g;
      if (openSky < 1.0 && ground != ${inkIndex('void')} && cellHash(cell, 13) >= openSky) ground = ${inkIndex('void')};
      if (ground == ${inkIndex('pale')} && uTime > 0.0) {
        float beat = fract(uTime * (0.08 + 0.1 * cellHash(cell, 5)) + cellHash(cell, 9));
        if (beat > 0.82) ground = ${inkIndex('dust')};
      }
      fragColor = vec4(INKS[ground], 1.0);
      return;
    }
  }

  float open;
  float keep;
  vec2 source = cutAt(cell, keep);
  vec3 light = lightAt(source, open) * keep;
  // A page's picture's light takes the cell's over as its share comes in: between, the two mixed
  // as shares of cells; once whole, the picture's ink exactly as a print layer prints it. The
  // cursor cuts the picture as it does the field.
  vec2 at = onScreen(source) / uDpr;
  float share = uPictureMix >= 1.0 ? 1.0
    : uPictureMix <= 0.0 ? 0.0
    : uTakeMode > 0.5 ? (pictureTakes(cell, css) ? 1.0 : 0.0)
    : pictureShare(css);
  int ink = share >= 1.0 ? ditherInk(pictureAt(cell, at) * keep, 0.0, cell)
    : share > 0.0 ? ditherBetween(light, pictureAt(cell, at) * keep, share, cell)
    : ditherInk(light, 0.0, cell);
  // Being reassembled, a cell not yet arrived is the ground: what is on its way is the page's.
  if (share <= 0.0 && uPictureMix > 0.0 && int(uTakeMode + 0.5) == ${TAKE.assemble}) ink = skyInk(cell);
  // Toward a page's floor the sky's own stars go out as well, so the field ends on
  // plain ground.
  bool sky = ink == ${inkIndex('pale')};
  if (open < 1.0 && sky && cellHash(cell, 13) >= open) ink = ${inkIndex('void')};
  // A star holds for a few seconds, dims a step, and comes back.
  if (ink == ${inkIndex('pale')} && uTime > 0.0) {
    float beat = fract(uTime * (0.08 + 0.1 * cellHash(cell, 5)) + cellHash(cell, 9));
    if (beat > 0.82) ink = ${inkIndex('dust')};
  }
  if (uZone.w > 0.0) {
    // The zone round the cursor: its cells are STEP of the print's to a side, and read the print's
    // tone under them, from the ground to white, against their own rank in the matrix.
    ivec2 coarse = ivec2(floor(vec2(cell) / ${glsl(ZONE.STEP)}));
    vec2 middle = (vec2(coarse) + 0.5) * ${glsl(ZONE.STEP)};
    float reach = zoneReach(onScreen(middle) - uZone.xy, uZone.z);
    if (reach > 0.0 && cellHash(coarse, 23) < reach) {
      float zoneOpen;
      vec3 zoneLight = lightAt(middle, zoneOpen);
      float tone = 0.0;
      for (int j = 0; j < ${ZONE.STEP}; j++)
        for (int i = 0; i < ${ZONE.STEP}; i++) tone += INK_TONE[ditherInk(zoneLight, 0.0, coarse * ${ZONE.STEP} + ivec2(i, j))];
      tone = tone / ${glsl(ZONE.STEP * ZONE.STEP)} * ${glsl(ZONE.GAIN)} + ${glsl(ZONE.FLOOR)};
      ink = tone > (float(bayerRank(coarse)) + 0.5) / 64.0 ? ${inkIndex('white')} : ${inkIndex('void')};
    }
  }
  fragColor = vec4(INKS[ink], 1.0);
}
`

const UNIFORMS = [
  'uGradient',
  'uGradientNext',
  'uMix',
  'uDetail',
  'uCells',
  'uWarp',
  'uWarpOn',
  'uWarpScale',
  'uWarpSize',
  'uView',
  'uCanvas',
  'uDpr',
  'uCell',
  'uGrid',
  'uSway',
  'uMapSize',
  'uSpan',
  'uDrift',
  'uDriftFlow',
  'uLight',
  'uGrain',
  'uTilt',
  'uTime',
  'uReveal',
  'uZone',
  'uCut',
  'uCutPace',
  'uCutCount',
  'uCutBox',
  'uPicture',
  'uPictureSize',
  'uPictureBox',
  'uPictureMix',
  'uBend',
  'uBendOn',
  'uTakeMode',
  'uTake',
  'uGather',
  'uGatherKeep',
  'uGatherOn',
] as const

type UniformName = (typeof UNIFORMS)[number]

interface GLState {
  program: WebGLProgram
  vao: WebGLVertexArrayObject
  gradient: WebGLTexture
  gradientNext: WebGLTexture
  detail: WebGLTexture
  cells: WebGLTexture
  warp: WebGLTexture
  /** A page's picture of light, and the size it was allocated at. */
  picture: WebGLTexture
  pictureWidth: number
  pictureHeight: number
  /** Size the warp texture was allocated at. */
  warpCols: number
  warpRows: number
  uniforms: Record<UniformName, WebGLUniformLocation | null>
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Could not create a shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    const log = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(`Shader failed to compile: ${log}`)
  }
  return shader
}

function texture(gl: WebGL2RenderingContext, unit: number, filter: number): WebGLTexture {
  const tex = gl.createTexture()
  if (!tex) throw new Error('Could not create a texture')
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return tex
}

const UNIT_GRADIENT = 0
const UNIT_CELLS = 1
const UNIT_WARP = 2
const UNIT_GRADIENT_NEXT = 3
const UNIT_DETAIL = 4
const UNIT_PICTURE = 5

/**
 * Draws the field with one fullscreen fragment shader. The CPU uploads a few bytes per cell of
 * the wake's grid and the wind's displacement each frame; the GPU resolves every dither cell.
 */
export class WebGLFieldRenderer implements FieldRenderer {
  readonly kind = 'webgl2'
  readonly canWarp = true
  readonly canPicture = true
  private readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly onRestored: () => void
  private state: GLState | null = null
  private geometry: FieldGeometry | null = null
  /** The paintings in the two gradient textures (a moving shape hands back new ones as it moves). */
  private map: GradientMap | null = null
  private mapNext: GradientMap | null = null
  /** The cells texture was (re)allocated and holds nothing yet. */
  private cellsStale = true
  /** The page's picture last sent, by its version: -1 is none. */
  private pictureVersion = -1
  /** The cut's points in device px, for its uniform. */
  private readonly cutScratch = new Float32Array(CUT.MAX_POINTS * 4)
  /** A read of the field's cells the GPU is still copying (FieldPicture.read). */
  private reading: { buffer: WebGLBuffer; fence: WebGLSync; read: NonNullable<FieldPicture['read']>; geometry: FieldGeometry } | null = null

  constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, onRestored: () => void) {
    this.canvas = canvas
    this.gl = gl
    this.onRestored = onRestored
    this.state = this.init()
    canvas.addEventListener('webglcontextlost', this.onContextLost)
    canvas.addEventListener('webglcontextrestored', this.onContextRestored)
  }

  setGeometry(geometry: FieldGeometry): void {
    this.geometry = geometry
    const { canvas, gl, state } = this
    canvas.width = geometry.pixelWidth
    canvas.height = geometry.pixelHeight
    canvas.style.width = `${geometry.width}px`
    canvas.style.height = `${geometry.height}px`
    if (!state) return
    gl.viewport(0, 0, geometry.pixelWidth, geometry.pixelHeight)
    gl.activeTexture(gl.TEXTURE0 + UNIT_CELLS)
    gl.bindTexture(gl.TEXTURE_2D, state.cells)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, geometry.cols, geometry.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    this.cellsStale = true
    const u = state.uniforms
    gl.uniform2f(u.uCanvas, geometry.pixelWidth, geometry.pixelHeight)
    gl.uniform1f(u.uDpr, geometry.dpr)
    gl.uniform2f(u.uCell, geometry.cellPxW, geometry.cellPxH)
    gl.uniform2i(u.uGrid, geometry.cols, geometry.rows)
    gl.uniform2f(u.uView, geometry.width, geometry.height)
    gl.uniform1f(u.uGrain, geometry.grainPx)
    gl.uniform2f(u.uTilt, Math.cos(TILT), Math.sin(TILT))
  }

  draw(frame: FieldFrame): void {
    const { gl, state, geometry } = this
    if (!state || !geometry || gl.isContextLost()) return
    const u = state.uniforms
    const { settings } = frame

    if (frame.cellsChanged || this.cellsStale) {
      this.cellsStale = false
      gl.activeTexture(gl.TEXTURE0 + UNIT_CELLS)
      gl.bindTexture(gl.TEXTURE_2D, state.cells)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, geometry.cols, geometry.rows, gl.RGBA, gl.UNSIGNED_BYTE, frame.cells)
    }

    // Wrapped, so the stars' beat stays precise for hours.
    gl.uniform1f(u.uTime, frame.time % 3600)
    const { reveal } = frame
    if (reveal && reveal.level <= 0) {
      // Drained: every cell is the ground, worked out from how open the sky is and the time alone
      // (the shader returns before the picture, the wind, the weather or the zone are read).
      gl.uniform4f(u.uReveal, reveal.level, 0, 0, 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return
    }

    gl.uniform2f(u.uSway, ...swayPhases(frame.time))
    gl.uniform1f(u.uLight, settings.light)
    gl.uniform2f(u.uSpan, settings.span[0], settings.span[1])
    const { amount, flow } = driftPose(frame.time, settings.drift)
    gl.uniform1f(u.uDrift, amount)
    gl.uniform2f(u.uDriftFlow, ...flow)
    if (reveal && reveal.level < 1) {
      const far = Math.max(
        Math.hypot(reveal.x, reveal.y),
        Math.hypot(geometry.width - reveal.x, reveal.y),
        Math.hypot(reveal.x, geometry.height - reveal.y),
        Math.hypot(geometry.width - reveal.x, geometry.height - reveal.y),
      )
      gl.uniform4f(u.uReveal, reveal.level, reveal.x, reveal.y, far || 1)
    } else {
      gl.uniform4f(u.uReveal, 1, 0, 0, 1)
    }
    const { zone } = frame
    if (zone) gl.uniform4f(u.uZone, zone.x * geometry.dpr, zone.y * geometry.dpr, zone.radius * geometry.dpr, 1)
    else gl.uniform4f(u.uZone, 0, 0, 1, 0)
    const { cut } = frame
    if (cut && cut.count > 1) {
      const dpr = geometry.dpr
      const points = this.cutScratch
      for (let k = 0; k < cut.count; k++) {
        points[k * 4] = cut.points[k * 4]! * dpr
        points[k * 4 + 1] = cut.points[k * 4 + 1]! * dpr
        points[k * 4 + 2] = cut.points[k * 4 + 2]!
        points[k * 4 + 3] = cut.points[k * 4 + 3]!
      }
      gl.uniform4fv(u.uCut, points, 0, cut.count * 4)
      gl.uniform1fv(u.uCutPace, cut.paces, 0, cut.count)
      gl.uniform1i(u.uCutCount, cut.count)
      gl.uniform4f(u.uCutBox, cut.box[0] * dpr, cut.box[1] * dpr, cut.box[2] * dpr, cut.box[3] * dpr)
    } else {
      gl.uniform1i(u.uCutCount, 0)
    }
    const { warp } = frame
    gl.uniform1f(u.uWarpOn, warp ? 1 : 0)
    if (warp) {
      gl.activeTexture(gl.TEXTURE0 + UNIT_WARP)
      gl.bindTexture(gl.TEXTURE_2D, state.warp)
      if (warp.cols !== state.warpCols || warp.rows !== state.warpRows) {
        state.warpCols = warp.cols
        state.warpRows = warp.rows
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, warp.cols, warp.rows, 0, gl.RG, gl.FLOAT, warp.data)
        gl.uniform2f(u.uWarpSize, warp.cols, warp.rows)
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, warp.cols, warp.rows, gl.RG, gl.FLOAT, warp.data)
      }
      gl.uniform2f(u.uWarpScale, warp.scaleX, warp.scaleY)
    }
    const frames = shapeFrames(settings.shape, frame.time)
    if (frames.from !== this.map) {
      this.map = frames.from
      this.upload(UNIT_GRADIENT, state.gradient, frames.from)
      gl.uniform2f(u.uMapSize, frames.from.width, frames.from.height)
    }
    if (frames.to !== this.mapNext) {
      this.mapNext = frames.to
      this.upload(UNIT_GRADIENT_NEXT, state.gradientNext, frames.to)
    }
    gl.uniform1f(u.uMix, frames.mix)
    this.setPicture(frame.picture ?? null)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // A page asked to read this frame's cells: copied now, while the frame is still in the buffer,
    // into a buffer of the GPU's own, and handed over once the GPU has done it, a frame or two on,
    // so the page never waits on it.
    this.collect()
    const read = frame.picture?.read
    if (read && frame.picture && !this.reading) {
      frame.picture.read = null
      const buffer = gl.createBuffer()
      if (!buffer) return
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
      gl.bufferData(gl.PIXEL_PACK_BUFFER, geometry.pixelWidth * geometry.pixelHeight * 4, gl.STREAM_READ)
      gl.readPixels(0, 0, geometry.pixelWidth, geometry.pixelHeight, gl.RGBA, gl.UNSIGNED_BYTE, 0)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      if (fence) this.reading = { buffer, fence, read, geometry }
      else gl.deleteBuffer(buffer)
    }
  }

  /** A read of the field's cells the GPU has finished: handed to the page that asked. */
  private collect(): void {
    const { gl, reading } = this
    if (!reading) return
    const status = gl.clientWaitSync(reading.fence, 0, 0)
    if (status !== gl.ALREADY_SIGNALED && status !== gl.CONDITION_SATISFIED) return
    this.reading = null
    const { geometry } = reading
    const pixels = new Uint8Array(geometry.pixelWidth * geometry.pixelHeight * 4)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, reading.buffer)
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    gl.deleteSync(reading.fence)
    gl.deleteBuffer(reading.buffer)
    reading.read(pixels, geometry)
  }

  /** A page's picture: its light sent when it has changed, how many cells it has taken, and the bend. */
  private setPicture(picture: FieldPicture | null): void {
    const { gl, state } = this
    if (!state) return
    const u = state.uniforms
    const { image } = picture ?? { image: null }
    // A picture whose samples have gone (moved to another thread to be painted into again) is none.
    const whole = image && image.data.length >= image.width * image.height * 4
    const mix = picture && image && whole && image.width > 0 && image.height > 0 ? Math.min(1, Math.max(0, picture.mix)) : 0
    gl.uniform1f(u.uPictureMix, mix)
    if (mix > 0 && image && picture!.version !== this.pictureVersion) {
      this.pictureVersion = picture!.version
      const data = image.data.subarray(0, image.width * image.height * 4)
      gl.activeTexture(gl.TEXTURE0 + UNIT_PICTURE)
      gl.bindTexture(gl.TEXTURE_2D, state.picture)
      if (image.width !== state.pictureWidth || image.height !== state.pictureHeight) {
        state.pictureWidth = image.width
        state.pictureHeight = image.height
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, image.width, image.height, 0, gl.RGBA, gl.FLOAT, data)
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, image.width, image.height, gl.RGBA, gl.FLOAT, data)
      }
      gl.uniform2i(u.uPictureSize, image.width, image.height)
    }
    if (mix > 0 && image) gl.uniform3f(u.uPictureBox, image.x, image.y, image.scale)
    const bend = picture?.bend
    gl.uniform1f(u.uBendOn, bend && bend.length >= BEND_KNOTS * 4 ? 1 : 0)
    if (bend && bend.length >= BEND_KNOTS * 4) gl.uniform4fv(u.uBend, bend, 0, BEND_KNOTS * 4)
    // How it takes the cells: by a hard edge, or (none) by the mix. Either way nothing is taken
    // before the mix has begun, and everything once it is whole.
    const take = picture?.take
    const edged = take && take.length >= 5 && take[0]! > 0 && image && whole && image.width > 0
    gl.uniform1f(u.uTakeMode, edged ? take[0]! : 0)
    if (edged) gl.uniform4f(u.uTake, take[1]!, take[2]!, take[3]!, take[4]!)
    const gather = picture?.gather
    const gathered = gather && gather.length >= 8
    gl.uniform1f(u.uGatherOn, gathered ? 1 : 0)
    if (gathered) {
      gl.uniform4f(u.uGather, gather[0]!, gather[1]!, gather[2]!, gather[3]!)
      gl.uniform4f(u.uGatherKeep, gather[4]!, gather[5]!, gather[6]!, gather[7]!)
    }
  }

  private upload(unit: number, texture: WebGLTexture, shape: GradientMap): void {
    const { gl } = this
    const map = gradientPixels(shape)
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, map.width, map.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, map.data)
  }

  destroy(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)
    const { gl, state } = this
    this.state = null
    if (!state || gl.isContextLost()) return
    // The context itself stays with the canvas (React may mount a new engine on it).
    gl.deleteTexture(state.gradient)
    gl.deleteTexture(state.gradientNext)
    gl.deleteTexture(state.detail)
    gl.deleteTexture(state.cells)
    gl.deleteTexture(state.warp)
    gl.deleteTexture(state.picture)
    gl.deleteVertexArray(state.vao)
    gl.deleteProgram(state.program)
  }

  private init(): GLState {
    const { gl } = this
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
    const program = gl.createProgram()
    if (!program) throw new Error('Could not create a shader program')
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = gl.getProgramInfoLog(program)
      gl.deleteProgram(program)
      throw new Error(`Shader program failed to link: ${log}`)
    }
    gl.useProgram(program)

    const vao = gl.createVertexArray()
    if (!vao) throw new Error('Could not create a vertex array')
    gl.bindVertexArray(vao)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)

    const gradient = texture(gl, UNIT_GRADIENT, gl.LINEAR)
    const gradientNext = texture(gl, UNIT_GRADIENT_NEXT, gl.LINEAR)
    const detail = texture(gl, UNIT_DETAIL, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, DETAIL.size, DETAIL.size, 0, gl.RED, gl.UNSIGNED_BYTE, detailTile())
    const cells = texture(gl, UNIT_CELLS, gl.LINEAR)
    const warp = texture(gl, UNIT_WARP, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array(2))
    // Read a sample at a time (texelFetch), as a print layer reads its light: never filtered.
    const picture = texture(gl, UNIT_PICTURE, gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4))

    const uniforms = {} as Record<UniformName, WebGLUniformLocation | null>
    for (const name of UNIFORMS) uniforms[name] = gl.getUniformLocation(program, name)
    gl.uniform1i(uniforms.uGradient, UNIT_GRADIENT)
    gl.uniform1i(uniforms.uGradientNext, UNIT_GRADIENT_NEXT)
    gl.uniform1i(uniforms.uDetail, UNIT_DETAIL)
    gl.uniform1i(uniforms.uCells, UNIT_CELLS)
    gl.uniform1i(uniforms.uWarp, UNIT_WARP)
    gl.uniform2f(uniforms.uWarpSize, 1, 1)
    gl.uniform1i(uniforms.uPicture, UNIT_PICTURE)
    gl.uniform2i(uniforms.uPictureSize, 1, 1)
    gl.uniform1f(uniforms.uPictureMix, 0)
    gl.uniform1f(uniforms.uBendOn, 0)
    gl.uniform1f(uniforms.uTakeMode, 0)
    gl.uniform1f(uniforms.uGatherOn, 0)
    this.map = null
    this.mapNext = null
    this.pictureVersion = -1
    return { program, vao, gradient, gradientNext, detail, cells, warp, picture, pictureWidth: 1, pictureHeight: 1, warpCols: 1, warpRows: 1, uniforms }
  }

  private readonly onContextLost = (event: Event): void => {
    // Ask the browser to restore the context; until then draw() is a no-op.
    event.preventDefault()
    this.state = null
  }

  private readonly onContextRestored = (): void => {
    try {
      this.state = this.init()
    } catch (error) {
      console.warn('[dither-field] Could not restore the WebGL context.', error)
      return
    }
    if (this.geometry) this.setGeometry(this.geometry)
    this.onRestored()
  }
}
