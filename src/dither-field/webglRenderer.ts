import { driftPose, swayPhases } from './ambient'
import { DETAIL, DETAIL_GLSL, detailTile } from './detail'
import { DITHER_GLSL, inkIndex, TILT } from './dither'
import { gradientPixels } from './gradient'
import type { FieldFrame, FieldGeometry, FieldRenderer } from './renderer'
import { FIELD, FOG, ZONE } from './settings'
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

// Per pixel: which cell of the tilted lattice it is in, and that cell's one ink. The cell reads
// the picture's light at its own middle (between its two latest paintings, swaying, and slid by
// the wind), turned down behind marked text, with the fine weather through it (detail.ts) and the
// cursor's wake added on top, and dithers it (dither.ts). Every pixel of a cell gets the same
// answer, so cells are flat and hard-edged. Round the cursor, in the zone, cells a few times as
// big read how bright the print is under them and are white or the ground by the same matrix.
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

// The picture's light at a point of the lattice (in cells), with the wake's lift there and how
// open the sky is.
vec3 lightAt(vec2 lattice, out float lift, out float open) {
  vec2 css = onScreen(lattice) / uDpr;
  // The part of the picture over this cell lives, at rest, this far upwind.
  vec2 home = css;
  if (uWarpOn > 0.5) home += texture(uWarp, (css * uWarpScale + 0.5) / uWarpSize).rg;
  vec2 at = home / uView;
  vec3 light = gradient(vec2(mix(uSpan.x, uSpan.y, at.x), at.y) + sway(home));

  // From the CPU, on the wake's grid: the cell's share of the light, how open the sky is there,
  // and the wake over it.
  vec4 state = texture(uCells, css * uDpr / uCell / vec2(uGrid));
  open = state.g;
  light *= state.r * uLight * open;
  lift = state.b > 0.0 ? state.a * open * ${glsl(FOG.LIFT)} : 0.0;
  if (uDrift > 0.0) {
    // The weather lies on the lattice and goes where the wind has carried the picture.
    vec2 slid = (home - css) * uDpr / uGrain;
    vec2 lies = lattice + vec2(slid.x * uTilt.x + slid.y * uTilt.y, slid.y * uTilt.x - slid.x * uTilt.y);
    light = weather(light, lies, uDriftFlow, uDrift * state.r);
  }

  return light;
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
  // The cell of the lattice this pixel is in, and that cell's middle on screen.
  ivec2 cell = ivec2(floor(vec2(screen.x * uTilt.x + screen.y * uTilt.y, screen.y * uTilt.x - screen.x * uTilt.y) / uGrain));
  vec2 css = onScreen(vec2(cell) + 0.5) / uDpr;

  // Past the reveal there is only the ground: the empty sky, its dust and its stars, going out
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

  float lift;
  float open;
  vec3 light = lightAt(vec2(cell) + 0.5, lift, open);
  int ink = ditherInk(light, lift, cell);
  // Toward a page's floor the sky's own dust and stars go out as well, so the field ends on
  // plain ground.
  bool sky = ink == ${inkIndex('dust')} || ink == ${inkIndex('pale')};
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
      float zoneLift;
      float zoneOpen;
      vec3 zoneLight = lightAt(middle, zoneLift, zoneOpen);
      float tone = 0.0;
      for (int j = 0; j < ${ZONE.STEP}; j++)
        for (int i = 0; i < ${ZONE.STEP}; i++) tone += INK_TONE[ditherInk(zoneLight, zoneLift, coarse * ${ZONE.STEP} + ivec2(i, j))];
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

/**
 * Draws the field with one fullscreen fragment shader. The CPU uploads a few bytes per cell of
 * the wake's grid and the wind's displacement each frame; the GPU resolves every dither cell.
 */
export class WebGLFieldRenderer implements FieldRenderer {
  readonly kind = 'webgl2'
  readonly canWarp = true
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
    gl.drawArrays(gl.TRIANGLES, 0, 3)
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

    const uniforms = {} as Record<UniformName, WebGLUniformLocation | null>
    for (const name of UNIFORMS) uniforms[name] = gl.getUniformLocation(program, name)
    gl.uniform1i(uniforms.uGradient, UNIT_GRADIENT)
    gl.uniform1i(uniforms.uGradientNext, UNIT_GRADIENT_NEXT)
    gl.uniform1i(uniforms.uDetail, UNIT_DETAIL)
    gl.uniform1i(uniforms.uCells, UNIT_CELLS)
    gl.uniform1i(uniforms.uWarp, UNIT_WARP)
    gl.uniform2f(uniforms.uWarpSize, 1, 1)
    this.map = null
    this.mapNext = null
    return { program, vao, gradient, gradientNext, detail, cells, warp, warpCols: 1, warpRows: 1, uniforms }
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
