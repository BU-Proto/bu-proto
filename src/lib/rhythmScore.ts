// The landing's rhythm, live: the score of a semester drawn in the field's fine ramp on a canvas,
// a column of glyphs a week, its height and density the size of that week's night. It breathes
// and flows on its own, a playhead runs through the semester and each week answers as it passes,
// and the pointer can lift, strum and play the weeks. Pure drawing: RhythmScore.tsx runs it.

import { FINE_RAMP, hash } from './glyphArt'

export type ScoreHue = 'sky' | 'iris' | 'rose'

/** One week of the score: how tall and dense it stands, its colour, and which beats fall on it. */
export interface ScoreWeek {
  /** Rows lit, out of ROWS. */
  height: number
  /** How big the night is, 0–1: denser glyphs, more light, more sparks. */
  weight: number
  hue: ScoreHue
  /** Whether it glows at rest, as the bigger nights do. */
  glow: boolean
  /** Rows of RHYTHM that fall on this week. */
  beats: readonly number[]
}

export interface ScoreOptions {
  weeks: readonly ScoreWeek[]
  /** Reduced motion: one still frame, redrawn only when the pointer or focus changes it. */
  still: boolean
  /** The week the playhead is on, or null between runs. */
  onPlay?: (week: number | null) => void
  /** The week under the pointer, or null. */
  onHover?: (week: number | null) => void
}

export interface RhythmScore {
  /** Fits the canvas to its box and redraws the glyphs at the new size. */
  resize(): void
  /** Draws the frame at `now` (ms). */
  frame(now: number): void
  /** The first run: the semester builds up week by week as the playhead passes. */
  begin(): void
  /** The pointer at (x, y) in CSS pixels from the canvas's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
  /** A press: plays that week hard, and the rest ripple out from it. Returns the week, if any. */
  tap(x: number): number | null
  /** A beat from the key below (a row of RHYTHM) lifts its weeks and dims the rest. */
  focus(beat: number | null): void
}

/**
 * The score's rows, and rows kept above it for lifts and sparks. How many glyphs go across a week
 * comes from the stage's --across (fewer on a phone, so they're bigger).
 */
const ROWS = 14
const HEADROOM = 5
/** The gap between weeks, as a share of the width (the score's 1.2cqi). */
const GAP = 0.012
const RAMP_TOP = FINE_RAMP.length - 1

/**
 * Seconds the playhead takes over a week, and its rest between runs. The first run, the one that
 * builds the score as it comes into view, goes half again as fast, so the semester is up quickly.
 */
const SWEEP_WEEK = 0.42
const FIRST_SWEEP_WEEK = SWEEP_WEEK / 1.5
const SWEEP_REST = 3.4
/** At most this many sparks in the air at once. */
const MAX_SPARKS = 260

const HUES = ['sky', 'iris', 'rose', 'frost'] as const
const FROST = 3
const hueIndex = (hue: ScoreHue) => HUES.indexOf(hue)

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const glyphOf = (v: number) => Math.round(clamp01(v) * RAMP_TOP)

/** Smooth 0–1 noise over the plane, from the art's own hash, so the grain can flow. */
function noise(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const u = (x - xi) * (x - xi) * (3 - 2 * (x - xi))
  const v = (y - yi) * (y - yi) * (3 - 2 * (y - yi))
  const a = hash(xi, yi)
  const b = hash(xi + 1, yi)
  const c = hash(xi, yi + 1)
  const d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** A palette colour from the page's own variables, as an rgba() the canvas can take. */
function cssColor(name: string, alpha: number): string {
  const rgb = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map(Number)
  const [r = 255, g = 255, b = 255] = rgb.length === 3 && rgb.every((n) => Number.isFinite(n)) ? rgb : []
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

interface Atlas {
  image: HTMLCanvasElement
  /** One sprite's size in device pixels. */
  width: number
  height: number
}

/**
 * Every glyph of the ramp in every colour, drawn once: a crisp core, and apart from it the glow
 * the bigger nights carry (the score's old text-shadow), so a frame is only copies of these.
 */
function drawAtlas(font: string, cellW: number, cellH: number, dpr: number, blur: number): Atlas | null {
  const pad = Math.ceil(blur * 1.6)
  const width = Math.ceil((cellW + pad * 2) * dpr)
  const height = Math.ceil((cellH + pad * 2) * dpr)
  const image = document.createElement('canvas')
  image.width = width * RAMP_TOP
  image.height = height * HUES.length * 2
  const context = image.getContext('2d')
  if (!context) return null
  context.font = font
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const away = 100000
  HUES.forEach((hue, h) => {
    const core = hue === 'frost' ? cssColor('--frost-rgb', 1) : cssColor(`--${hue}-rgb`, 1)
    const deep = hue === 'frost' ? cssColor('--frost-rgb', 0.5) : cssColor(`--${hue}-deep-rgb`, 0.85)
    for (let g = 1; g <= RAMP_TOP; g++) {
      const glyph = FINE_RAMP[g]!
      const x = (g - 1) * width
      // The core.
      context.setTransform(dpr, 0, 0, dpr, x, h * 2 * height)
      context.shadowColor = 'transparent'
      context.fillStyle = core
      context.fillText(glyph, pad + cellW / 2, pad + cellH / 2)
      // The glow alone: the glyph drawn far off the sheet, its shadow thrown back onto it.
      context.setTransform(dpr, 0, 0, dpr, x, (h * 2 + 1) * height)
      context.shadowColor = deep
      context.shadowBlur = blur * dpr
      context.shadowOffsetX = away * dpr
      context.fillText(glyph, pad + cellW / 2 - away, pad + cellH / 2)
      context.shadowOffsetX = 0
      context.shadowBlur = 0
    }
  })
  return { image, width, height }
}

interface Spark {
  week: number
  /** Its glyph column in the week, and its height in rows from the floor. */
  column: number
  row: number
  speed: number
  life: number
  span: number
  hue: number
}

interface Hit {
  at: number
  week: number
  strength: number
  sparks: number
}

export function createRhythmScore(canvas: HTMLCanvasElement, options: ScoreOptions): RhythmScore | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { weeks, still } = options
  const count = weeks.length
  const totalRows = ROWS + HEADROOM

  const size = { width: 0, height: 0, dpr: 1, weekW: 0, gap: 0, cellW: 0, cellH: 0, glyphs: 8 }
  let atlas: Atlas | null = null

  // Each week's state: how far it has grown in, its kick from hits, and its lift and dimming from
  // the pointer and the key, each easing toward a target.
  const grow = new Float32Array(count).fill(still ? 1 : 0)
  const growSpeed = new Float32Array(count)
  const energy = new Float32Array(count)
  const lift = new Float32Array(count)
  const dim = new Float32Array(count).fill(1)
  const shine = new Float32Array(count)
  const lastStrum = new Float32Array(count)

  const sparks: Spark[] = []
  const hits: Hit[] = []
  const random = (() => {
    let seed = 7
    return () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
  })()

  const state = {
    time: 0,
    last: 0,
    begun: still,
    sweepStart: -1,
    /** Seconds a week for the run under way. */
    sweepWeek: FIRST_SWEEP_WEEK,
    playing: null as number | null,
    hover: null as number | null,
    pointerX: 0,
    pointerY: 0,
    pointerOn: false,
    focus: null as number | null,
  }

  const weekLeft = (week: number) => week * (size.weekW + size.gap)
  const weekAt = (x: number) => {
    const week = Math.floor((x + size.gap / 2) / (size.weekW + size.gap))
    return week >= 0 && week < count ? week : null
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    size.width = width
    size.height = height
    size.dpr = dpr
    size.gap = width * GAP
    size.weekW = (width - size.gap * (count - 1)) / count
    const across = Number(getComputedStyle(canvas.parentElement ?? canvas).getPropertyValue('--across'))
    size.glyphs = across > 0 ? across : 8
    size.cellW = size.weekW / size.glyphs
    size.cellH = height / totalRows
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, dpr, Math.min(8, Math.max(3, size.cellH * 0.7)))
    draw()
  }

  function spark(week: number, at?: number) {
    if (sparks.length >= MAX_SPARKS) return
    const spec = weeks[week]
    if (!spec) return
    const span = 0.8 + random() * 1.3 * (0.6 + spec.weight)
    sparks.push({
      week,
      column: Math.floor(random() * size.glyphs),
      row: at ?? height(week, Math.floor(random() * size.glyphs)) - 0.5 + random() * 0.6,
      speed: (2.2 + random() * 3.6) * (0.7 + spec.weight * 0.8),
      life: span,
      span,
      hue: hueIndex(spec.hue),
    })
  }

  /** A week takes a hit: it kicks up and brightens, throws sparks, and grows in if it hadn't. */
  function strike(week: number, strength: number, thrown: number) {
    const spec = weeks[week]
    if (!spec) return
    energy[week] = Math.max(energy[week]!, strength)
    if (grow[week]! < 0.5) growSpeed[week] = 6
    for (let i = 0; i < thrown; i++) spark(week)
  }

  /** Plays a week and sends a ripple out from it, weaker and later the farther it goes. */
  function ripple(from: number, strength: number) {
    for (let week = 0; week < count; week++) {
      const away = Math.abs(week - from)
      if (away === 0) continue
      const reach = strength * 0.62 ** away
      if (reach < 0.06) continue
      hits.push({ at: state.time + away * 0.065, week, strength: reach, sparks: random() < reach ? 1 : 0 })
    }
  }

  /** A column's height in rows right now, at one of its glyph columns: its surface ripples. */
  function height(week: number, column: number): number {
    const spec = weeks[week]!
    const t = state.time
    const kick = 1.2 + spec.weight * 3.6
    const breath = still ? 0 : spec.height * 0.06 * Math.sin(t * 1.3 - week * 0.55) + 0.3 * Math.sin(t * 0.7 + week * 1.7)
    const surface = still ? 0 : 0.42 * Math.sin(t * 2.1 + column * 0.8 + week * 1.3)
    const full = (spec.height + breath + surface + energy[week]! * kick + lift[week]!) * grow[week]!
    // Near the top of the canvas a column slows and stops short of it, so nothing is cut off.
    const knee = totalRows - 4.5
    const over = full - knee
    return Math.max(0, over > 0 ? knee + (3 * over) / (3 + over) : full)
  }

  function step(dt: number) {
    const t = state.time

    // The playhead: a run through the semester, a rest, and again.
    if (state.begun && !still) {
      if (state.sweepStart < 0) state.sweepStart = t
      const before = (t - dt - state.sweepStart) / state.sweepWeek
      const at = (t - state.sweepStart) / state.sweepWeek
      for (let week = 0; week < count; week++) {
        const centre = week + 0.5
        if (before < centre && at >= centre) {
          const spec = weeks[week]!
          strike(week, 0.45 + spec.weight * 0.45, 1 + Math.round(spec.weight * 6))
          // The semester ends on its biggest night, and it carries back through the weeks.
          if (week === count - 1) ripple(week, 0.9)
        }
      }
      const playing = at >= 0 && at < count ? Math.floor(at) : null
      if (playing !== state.playing) {
        state.playing = playing
        options.onPlay?.(playing)
      }
      if (at > count + SWEEP_REST / state.sweepWeek) {
        state.sweepStart = t
        state.sweepWeek = SWEEP_WEEK
      }
    }

    // Hits waiting on a ripple.
    for (let i = hits.length - 1; i >= 0; i--) {
      const hit = hits[i]!
      if (hit.at > t) continue
      strike(hit.week, hit.strength, hit.sparks)
      hits.splice(i, 1)
    }

    const ease = (rate: number) => 1 - Math.exp(-dt * rate)
    for (let week = 0; week < count; week++) {
      const spec = weeks[week]!
      // Growing in: a spring, so a column overshoots a little and settles.
      if (growSpeed[week]! !== 0 || grow[week]! !== 1) {
        if (grow[week]! > 0 || growSpeed[week]! > 0) {
          const pull = 70 * (1 - grow[week]!) - 9 * growSpeed[week]!
          growSpeed[week] = growSpeed[week]! + pull * dt
          grow[week] = Math.max(0, grow[week]! + growSpeed[week]! * dt)
          if (Math.abs(1 - grow[week]!) < 0.002 && Math.abs(growSpeed[week]!) < 0.01) {
            grow[week] = 1
            growSpeed[week] = 0
          }
        }
      }
      energy[week] = energy[week]! * Math.exp(-dt * 2.4)

      const focused = state.focus !== null && spec.beats.includes(state.focus)
      const near = state.hover === null ? 0 : Math.abs(state.hover - week)
      const hovered = state.hover === null ? 0 : near === 0 ? 1 : near === 1 ? 0.35 : 0
      const liftTo = still ? 0 : hovered * (1.4 + spec.weight * 1.4) + (focused ? 1.2 : 0)
      lift[week] = lift[week]! + (liftTo - lift[week]!) * (still ? 1 : ease(9))
      const dimTo = state.focus !== null && !focused ? 0.3 : 1
      dim[week] = dim[week]! + (dimTo - dim[week]!) * (still ? 1 : ease(8))
      const shineTo = (focused ? 0.55 : 0) + hovered * 0.6
      shine[week] = shine[week]! + (shineTo - shine[week]!) * (still ? 1 : ease(10))

      // The bigger nights keep throwing the odd spark, even at rest.
      if (!still && grow[week]! > 0.6 && random() < dt * (0.12 + spec.weight * 1.3)) spark(week)
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]!
      s.life -= dt
      s.row += s.speed * dt
      s.speed *= Math.exp(-dt * 0.9)
      // Now and then a spark steps sideways, still on the grid.
      if (random() < dt * 1.6) s.column = Math.min(size.glyphs - 1, Math.max(0, s.column + (random() < 0.5 ? -1 : 1)))
      if (s.life <= 0 || s.row >= totalRows) sparks.splice(i, 1)
    }
  }

  function sprite(hue: number, glow: boolean, glyph: number, x: number, y: number, alpha: number) {
    if (!atlas || glyph <= 0 || alpha <= 0.01) return
    context!.globalAlpha = alpha > 1 ? 1 : alpha
    const { width, height: h } = atlas
    context!.drawImage(
      atlas.image,
      (glyph - 1) * width,
      (hue * 2 + (glow ? 1 : 0)) * h,
      width,
      h,
      Math.round(x * size.dpr - width / 2),
      Math.round(y * size.dpr - h / 2),
      width,
      h,
    )
  }

  // The cells of a frame, gathered first so every glow sits under every glyph, as text-shadow did.
  const cells: number[] = []

  function draw() {
    if (!atlas) return
    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalAlpha = 1
    context!.clearRect(0, 0, canvas.width, canvas.height)
    cells.length = 0
    const t = state.time
    const { cellW, cellH } = size
    const floor = size.height
    const sweep = state.begun && !still && state.sweepStart >= 0 ? (t - state.sweepStart) / state.sweepWeek : -10
    const sweepX = sweep * (size.weekW + size.gap)
    const sweepOn = sweep > -0.5 && sweep < count + 0.5 ? 1 : 0
    const radius = cellH * 3.4

    for (let week = 0; week < count; week++) {
      const spec = weeks[week]!
      const hue = hueIndex(spec.hue)
      const left = weekLeft(week)
      const rest = spec.glow ? 1 : 0.66
      const kick = energy[week]!
      for (let column = 0; column < size.glyphs; column++) {
        const x = left + (column + 0.5) * cellW
        const top = height(week, column)
        const band = sweepOn ? Math.exp(-(((x - sweepX) / (cellW * 2.4)) ** 2)) : 0
        const rows = Math.min(totalRows, Math.ceil(top))
        for (let row = 0; row < rows; row++) {
          const y = floor - (row + 0.5) * cellH
          const light = state.pointerOn ? Math.exp(-((x - state.pointerX) ** 2 + (y - state.pointerY) ** 2) / (2 * radius * radius)) : 0
          // Grain that flows up the column, and slow bands of light rising through it.
          const grain = still ? hash(column + week * 13, row) - 0.5 : noise(column * 0.9 + week * 7.3, row * 0.8 - t * 1.7) - 0.5
          const flow = still ? 0 : 0.1 * spec.weight * Math.sin(row * 0.75 - t * 3 + week * 0.6)
          let v: number
          if (row < top - 1) {
            v = spec.weight * (0.9 + 0.1 * Math.cos(column * 1.3)) + grain * (0.2 + light * 0.4) + flow
          } else {
            // The top row frays, and flickers.
            const frac = top - row
            if (!still && hash(column + week * 8, row + Math.floor(t * 5)) > 0.8) continue
            if (still && hash(row, column + week) > 0.75) continue
            v = spec.weight * 0.7 * Math.min(1, frac + 0.3) + grain * 0.2
          }
          v = (v + kick * 0.3 + light * 0.22 + band * 0.12 + shine[week]! * 0.12) * dim[week]!
          const glyph = glyphOf(v)
          if (glyph <= 0) continue
          const alpha = Math.min(1, rest + kick * 0.5 + light * 0.4 + shine[week]! * 0.3) * (0.35 + 0.65 * dim[week]!)
          const glow = ((spec.glow ? 0.9 : 0) + kick * 0.9 + light * 0.55 + shine[week]! * 0.6) * dim[week]!
          const white = band * 0.42 + kick * 0.18 + light * 0.25
          cells.push(hue, glyph, x, y, alpha, glow, white)
        }
        // Between runs nothing; during one, a faint scan down the empty part of the score.
        if (band > 0.25) {
          for (let row = rows; row < ROWS; row++) {
            if (hash(column + week * 8, row + Math.floor(t * 12)) > 0.55) continue
            cells.push(FROST, 3, x, floor - (row + 0.5) * cellH, band * 0.16, 0, 0)
          }
        }
      }
    }

    for (const s of sparks) {
      const fade = s.life / s.span
      const glyph = fade > 0.7 ? 12 : fade > 0.45 ? 9 : fade > 0.2 ? 5 : 1
      const x = weekLeft(s.week) + (s.column + 0.5) * cellW
      const y = floor - (Math.floor(s.row) + 0.5) * cellH
      cells.push(s.hue, glyph, x, y, 0.25 + fade * 0.75, 0.9 * fade, fade * 0.2)
    }

    // Glows first, then the glyphs, then a little white where the light runs through them.
    for (let i = 0; i < cells.length; i += 7) {
      if (cells[i + 5]! > 0.02) sprite(cells[i]!, true, cells[i + 1]!, cells[i + 2]!, cells[i + 3]!, cells[i + 5]!)
    }
    for (let i = 0; i < cells.length; i += 7) sprite(cells[i]!, false, cells[i + 1]!, cells[i + 2]!, cells[i + 3]!, cells[i + 4]!)
    for (let i = 0; i < cells.length; i += 7) {
      if (cells[i + 6]! > 0.03) sprite(FROST, false, cells[i + 1]!, cells[i + 2]!, cells[i + 3]!, cells[i + 6]!)
    }
  }

  return {
    resize,
    frame(now: number) {
      const seconds = now / 1000
      const dt = state.last ? Math.min(1 / 20, Math.max(0, seconds - state.last)) : 0
      state.last = seconds
      if (!still) state.time += dt
      step(dt)
      draw()
    },
    begin() {
      if (state.begun) return
      state.begun = true
      state.sweepStart = -1
    },
    pointer(x, y) {
      if (x === null || y === undefined) {
        state.pointerOn = false
        if (state.hover !== null) {
          state.hover = null
          options.onHover?.(null)
        }
      } else {
        state.pointerOn = true
        state.pointerX = x
        state.pointerY = y
        const week = weekAt(x)
        if (week !== state.hover) {
          state.hover = week
          options.onHover?.(week)
          // Running the pointer across the weeks strums them.
          if (week !== null && !still && state.time - lastStrum[week]! > 0.12) {
            lastStrum[week] = state.time
            const spec = weeks[week]!
            strike(week, 0.3 + spec.weight * 0.3, 1 + Math.round(spec.weight * 3))
          }
        }
      }
      if (still) {
        step(0)
        draw()
      }
    },
    tap(x) {
      const week = weekAt(x)
      if (week === null || still) return week
      const spec = weeks[week]!
      if (grow[week]! < 0.5) growSpeed[week] = 6
      grow[week] = Math.max(grow[week]!, 0.01)
      strike(week, 1, 8 + Math.round(spec.weight * 18))
      ripple(week, 0.8)
      return week
    },
    focus(beat) {
      state.focus = beat
      if (still) {
        step(0)
        draw()
      }
    },
  }
}
