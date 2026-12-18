// The GPU's side of the semester (lib/semester.ts): its picture of light, painted small, is laid
// over the screen and printed by the print's own rule (dither-field/dither.ts), with the field's
// fine weather in it (detail.ts), one pass a frame. Drawn off the page and copied onto the page's
// canvas, so when the GPU goes the same canvas can take a still instead.

import { driftPose } from '../dither-field/ambient.ts'
import { DETAIL, DETAIL_GLSL, detailTile } from '../dither-field/detail.ts'
import { DITHER_GLSL, inkIndex, TILT } from '../dither-field/dither.ts'
import type { SemesterLight } from './semester.ts'

const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uSize;     // the canvas, device px
uniform float uGrain;   // a cell's side
uniform sampler2D uLight;
uniform vec2 uFlow;     // how far the fine weather has drifted
uniform float uWeather; // and how much of it there is
uniform vec4 uHand;     // the pointer: x, y, reach, and how much light it brings
out vec4 ink;
${DITHER_GLSL}
${DETAIL_GLSL}
const vec2 TURN = vec2(${Math.cos(TILT)}, ${Math.sin(TILT)});

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  ivec2 cell = ivec2(floor(vec2(dot(px, TURN), dot(px, vec2(-TURN.y, TURN.x))) / uGrain));
  vec2 mid = (vec2(cell) + 0.5) * uGrain;
  vec2 at = vec2(mid.x * TURN.x - mid.y * TURN.y, mid.x * TURN.y + mid.y * TURN.x);
  vec3 light = weather(texture(uLight, at / uSize).rgb, vec2(cell) + 0.5, uFlow, uWeather);
  vec2 off = (at - uHand.xy) / max(uHand.z, 1.0);
  // The pointer's light falls on the water only, so it never strews cells over the sky.
  float hand = uHand.w * exp(-dot(off, off)) * smoothstep(0.25, 0.55, light.b);
  int state = ditherInk(light, hand, cell);
  // No stars: the sky here is for the words, and the only light in it is the semester's.
  ink = vec4(INKS[state == ${inkIndex('pale')} ? ${inkIndex('void')} : state], 1.0);
}
`

const UNIFORMS = ['uSize', 'uGrain', 'uLight', 'uDetail', 'uFlow', 'uWeather', 'uHand'] as const

export interface SemesterFrame {
  light: SemesterLight
  grainPx: number
  seconds: number
  /** Where the pointer is on the canvas, device px, how far its light reaches, and how much there is. */
  hand: { x: number; y: number; reach: number; strength: number }
}

export interface SemesterPrinter {
  /** Prints a frame onto the page's canvas. False once the GPU has gone. */
  draw: (target: CanvasRenderingContext2D, frame: SemesterFrame) => boolean
  release: () => void
}

/** A printer, or null where there's no WebGL2. */
export function semesterPrinter(): SemesterPrinter | null {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  const at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>
  gl.uniform1i(at.uLight, 0)
  gl.uniform1i(at.uDetail, 1)

  const texture = (unit: number, wrap: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  }
  texture(1, gl.REPEAT)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, DETAIL.size, DETAIL.size, 0, gl.RED, gl.UNSIGNED_BYTE, detailTile())
  // Last, so it is the one bound for each frame's light.
  texture(0, gl.CLAMP_TO_EDGE)

  return {
    draw: (target, { light, grainPx, seconds, hand }) => {
      if (gl.isContextLost()) return false
      const { width, height } = target.canvas
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      gl.viewport(0, 0, width, height)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, light.width, light.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, light.data)
      const { amount, flow } = driftPose(seconds, 1)
      gl.uniform2f(at.uSize, width, height)
      gl.uniform1f(at.uGrain, grainPx)
      gl.uniform2f(at.uFlow, flow[0], flow[1])
      gl.uniform1f(at.uWeather, amount)
      gl.uniform4f(at.uHand, hand.x, hand.y, hand.reach, hand.strength)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      target.drawImage(canvas, 0, 0)
      return true
    },
    release: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
