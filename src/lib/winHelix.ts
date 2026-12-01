// The ring's thread: a double helix in the field's glyphs, run round the track the win cards ride.
// It's tied at every card and turns between them, its near strand bright and its far one dim, with
// rungs across, and light runs round it from card to card. Pure drawing: WinOrbit.tsx runs it in
// step with the cards, every frame.

import { FROST, drawAtlas, drawSprite, type Atlas } from './glyphAtlas'

/** Where the ring's cards are this frame, in the stage's CSS pixels (WinOrbit's own measures). */
export interface HelixTrack {
  width: number
  height: number
  /** How far an item's centre travels from the middle at the top of its arc. */
  reach: number
  /** Where the arcs start rising, in from each side. */
  edge: number
  entry: number
  span: number
  /** An item's size at rest, and the step from one item to the next. */
  card: number
  pitch: number
  /** The left of item 0 now. */
  row: number
  count: number
}

export interface HelixOptions {
  /** A card's light from the helix, 0–1, whenever it changes. */
  onLight?: (index: number, light: number) => void
}

export interface WinHelix {
  /** Fits the canvas to its box. */
  resize(): void
  /** Draws the frame at `now` (ms) round the cards where `track` has them. */
  frame(now: number, track: HelixTrack): void
  /** The pointer at (x, y) from the stage's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
  /** A press: light runs both ways round the ring from it, and it throws sparks. */
  tap(x: number, y: number): void
}

const SKY = 0
const IRIS = 1
const ROSE = 2
/** Ramp glyphs by name (glyphArt's FINE_RAMP). */
const G = { dot: 1, colon: 3, tick: 5, plus: 9, star: 12, o: 14, at: 17 } as const

/** Half turns of the helix between one card and the next on its arc. */
const TWISTS = 3
/** How fast it turns, in radians a second. */
const SPIN = 1.6
/** How fast light runs round it, in screen widths a second. */
const PULSE_SPEED = 0.2
/** Seconds it takes to thread itself in from the right the first time. */
const THREAD_IN = 1.8
const PIXEL_BUDGET = 5e6
const MAX_SPARKS = 160
const TAU = Math.PI * 2

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))
const frac = (v: number) => v - Math.floor(v)

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  span: number
  hue: number
}

interface Run {
  x: number
  at: number
  side: number
  dir: number
}

export function createWinHelix(canvas: HTMLCanvasElement, options: HelixOptions = {}): WinHelix | null {
  const context = canvas.getContext('2d')
  if (!context) return null

  const size = { width: 0, height: 0, dpr: 1, cellH: 0, cellW: 0, card: 0 }
  let atlas: Atlas | null = null
  const state = { time: 0, last: 0, born: -1, pointerOn: false, pointerX: 0, pointerY: 0 }
  const lights = new Float32Array(64)
  const sparks: Spark[] = []
  const runs: Run[] = []
  const sprites: number[] = []
  const random = (() => {
    let seed = 5
    return () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
  })()

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(PIXEL_BUDGET / (width * height))))
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    size.card = 0
  }

  /** The glyphs are sized off the cards, so the thread keeps to them on any screen. */
  function fit(card: number) {
    if (Math.abs(card - size.card) < 0.5 && atlas) return
    size.card = card
    size.cellH = Math.max(11, Math.min(22, card * 0.11))
    size.cellW = size.cellH * 0.6
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, size.dpr, Math.min(10, Math.max(3, size.cellH * 0.6)))
  }

  function spark(x: number, y: number, speed: number, hue: number) {
    if (sparks.length >= MAX_SPARKS) return
    const turn = random() * TAU
    const span = 0.6 + random() * 0.6
    sparks.push({ x, y, vx: Math.cos(turn) * speed, vy: Math.sin(turn) * speed, life: span, span, hue })
  }

  function push(hue: number, glyph: number, x: number, y: number, alpha: number, glow: number, white: number) {
    if (alpha > 0.02 && glyph > 0) sprites.push(hue, glyph, x, y, alpha, glow, white)
  }

  return {
    resize,
    frame(now, track) {
      if (!size.width) resize()
      if (!size.width || !track.card) return
      fit(track.card)
      const seconds = now / 1000
      const dt = state.last ? Math.min(1 / 20, Math.max(0, seconds - state.last)) : 0
      state.last = seconds
      state.time += dt
      const t = state.time
      if (state.born < 0) state.born = t
      const { width: W, height: H, cellW, cellH } = size
      const middle = H / 2

      // The track an item's centre rides at x, as WinOrbit moves it: level at the sides, rising to
      // the top of its arc in the middle (over the statement on one arc, under it on the other).
      const liftAt = (x: number) => {
        const travel = clamp01((track.entry - (x - track.card / 2)) / track.span)
        return easeInOut(1 - Math.abs(2 * travel - 1))
      }
      const trackY = (x: number, side: number) => middle + side * track.reach * liftAt(x)

      // Light running round the ring: over the top left to right, under the bottom right to left,
      // two at a time, and any a tap sent off.
      const margin = track.card
      const around = W + margin * 2
      const glow = cellW * 7
      const lightAt = (x: number, side: number, width = glow) => {
        let light = 0
        for (let k = 0; k < 2; k++) {
          const along = frac(t * PULSE_SPEED * (W / around) + k / 2 + (side > 0 ? 0.25 : 0))
          const at = side < 0 ? along * around - margin : W + margin - along * around
          light += Math.exp(-(((x - at) / width) ** 2))
        }
        for (const run of runs) {
          if (run.side !== side) continue
          const age = t - run.at
          const at = run.x + run.dir * age * W * PULSE_SPEED * 1.8
          light += (1 - age / 1.8) * 1.3 * Math.exp(-(((x - at) / width) ** 2))
        }
        return Math.min(1.4, light)
      }
      for (let i = runs.length - 1; i >= 0; i--) if (t - runs[i]!.at > 1.8) runs.splice(i, 1)

      // It threads itself in from the right, the way the cards come.
      const threaded = clamp01((t - state.born) / THREAD_IN)
      const from = W + margin - threaded * around

      sprites.length = 0
      const spacing = cellW * 1.05
      const amplitude = track.card * 0.27
      const bulge = track.card * 0.75
      for (const side of [-1, 1]) {
        // Cards on this arc sit at whole steps of u; the helix is tied there and turns between.
        const anchor = track.row + track.card / 2 + (side > 0 ? track.pitch : 0)
        const step = 2 * track.pitch
        let run = spacing
        let lastX = -margin
        let lastY = trackY(lastX, side)
        let n = 0
        for (let x = -margin; x <= W + margin; x += 1.5) {
          const y = trackY(x, side)
          run += Math.hypot(x - lastX, y - lastY)
          lastX = x
          lastY = y
          if (run < spacing) continue
          run = 0
          n++
          if (x < from) continue
          const tx = 1.5
          const ty = trackY(x + 1.5, side) - y
          const length = Math.hypot(tx, ty) || 1
          const nx = -ty / length
          const ny = tx / length
          const u = (x - anchor) / step
          const tied = Math.abs(Math.sin(Math.PI * u)) ** 0.7
          const near = state.pointerOn ? Math.exp(-((x - state.pointerX) ** 2 + (y - state.pointerY) ** 2) / (2 * bulge * bulge)) : 0
          const reach = amplitude * (tied * (1 + 0.1 * Math.sin(t * 1.3 + x * 0.012)) + 0.9 * near)
          const theta = Math.PI * TWISTS * u + side * SPIN * t
          const light = lightAt(x, side) + near * 0.5
          const head = clamp01((x - from) / (cellW * 6))
          for (let strand = 0; strand < 2; strand++) {
            const turn = theta + strand * Math.PI
            const offset = reach * Math.sin(turn)
            const depth = Math.cos(turn)
            const front = depth > 0
            // Near, it's round and bright; going behind, it thins to a cross, then a colon, but it
            // stays in sight, so the two strands read as two all the way round.
            let glyph: number = front ? (depth > 0.45 ? G.o : G.plus) : depth > -0.55 ? G.plus : G.colon
            if (front && light > 0.55) glyph = depth > 0.5 ? G.at : G.star
            const alpha = (front ? 0.62 + 0.38 * depth : 0.3 + 0.18 * (1 + depth)) + light * 0.45
            push(
              strand ? ROSE : SKY,
              glyph,
              x + nx * offset,
              y + ny * offset,
              alpha * head,
              ((front ? 0.4 * depth : 0) + light * 0.8) * head,
              light * 0.45 * head,
            )
          }
          // Rungs across, where the strands are far enough apart to show them.
          const apart = Math.abs(reach * Math.sin(theta))
          if (n % 2 === 0 && apart > cellH * 0.8) {
            const dots = Math.min(5, Math.floor((apart * 2) / (cellH * 0.75)))
            for (let d = 1; d < dots; d++) {
              const along = (d / dots) * 2 - 1
              const offset = reach * Math.sin(theta) * along
              push(IRIS, G.colon, x + nx * offset, y + ny * offset, (0.26 + light * 0.4) * head, (0.1 + light * 0.4) * head, 0)
            }
          }
        }
      }

      // Each card the light reaches glows, and throws a few sparks as it catches.
      for (let index = 0; index < track.count; index++) {
        const x = track.row + track.card / 2 + index * track.pitch
        const side = index % 2 === 0 ? -1 : 1
        const shown = x > -track.card && x < W + track.card && x >= from
        const light = shown ? Math.min(1, lightAt(x, side, track.card * 0.45)) : 0
        const was = lights[index] ?? 0
        if (Math.abs(light - was) > 0.03 || (light === 0 && was !== 0)) {
          if (light > 0.6 && was <= 0.6) {
            const y = trackY(x, side)
            for (let s = 0; s < 8; s++) spark(x, y, (60 + random() * 90) * (track.card / 120), side < 0 ? SKY : ROSE)
          }
          lights[index] = light
          options.onLight?.(index, light)
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]!
        s.life -= dt
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.vx *= Math.exp(-dt * 2)
        s.vy *= Math.exp(-dt * 2)
        if (s.life <= 0) {
          sparks.splice(i, 1)
          continue
        }
        const fade = s.life / s.span
        push(s.hue, fade > 0.66 ? G.star : fade > 0.33 ? G.plus : G.dot, s.x, s.y, 0.3 + fade * 0.7, fade, fade * 0.3)
      }

      context.setTransform(1, 0, 0, 1, 0, 0)
      context.globalAlpha = 1
      context.clearRect(0, 0, canvas.width, canvas.height)
      if (!atlas) return
      const dpr = size.dpr
      // Glows first, then the glyphs, then a little white where the light is.
      for (let i = 0; i < sprites.length; i += 7) {
        if (sprites[i + 5]! > 0.02) drawSprite(context, atlas, dpr, sprites[i]!, true, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 5]!)
      }
      for (let i = 0; i < sprites.length; i += 7) drawSprite(context, atlas, dpr, sprites[i]!, false, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 4]!)
      for (let i = 0; i < sprites.length; i += 7) {
        if (sprites[i + 6]! > 0.03) drawSprite(context, atlas, dpr, FROST, false, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!, sprites[i + 6]!)
      }
    },
    pointer(x, y) {
      if (x === null || y === undefined) {
        state.pointerOn = false
        return
      }
      state.pointerOn = true
      state.pointerX = x
      state.pointerY = y
    },
    tap(x, y) {
      const side = y < size.height / 2 ? -1 : 1
      runs.push({ x, at: state.time, side, dir: 1 }, { x, at: state.time, side, dir: -1 })
      for (let s = 0; s < 14; s++) spark(x, y, 80 + random() * 140, s % 3)
    },
  }
}
