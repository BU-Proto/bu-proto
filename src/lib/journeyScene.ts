// The journey, live: one scene in the field's glyphs, told in four stages as the section scrolls.
// The same dots are a loose crowd (show up), pull into teams that turn around one idea (team up),
// stack what they make brick by brick, keeping some and knocking some off (build), and launch it
// over the people who came to watch (ship). Pure drawing: JourneyScene.tsx runs it.

import { hash } from './glyphArt'
import { FROST, drawAtlas, drawSprite, noise, type Atlas } from './glyphAtlas'

export interface JourneyOptions {
  /** Reduced motion: whole stages only, each one a still picture. */
  still: boolean
}

export interface JourneyScene {
  /** Fits the canvas to its box, and lays the scene out again for the new size. */
  resize(): void
  /** Draws the frame at `now` (ms). */
  frame(now: number): void
  /** The crowd walks in. */
  begin(): void
  /** Where the story is, 0–3: whole numbers are the stages, in between a change under way. */
  story(at: number): void
  /** The pointer at (x, y) in CSS pixels from the canvas's top left, or null when it leaves. */
  pointer(x: number | null, y?: number): void
  /** A press: a wave out from it, and whatever is there answers (a team spins, a build is cut, one launches). */
  tap(x: number, y: number): void
}

export const STAGES = 4
const SHOW = 0
const TEAM = 1
const BUILD = 2
const SHIP = 3

/** Ramp glyphs by name (glyphArt's FINE_RAMP). */
const G = { dot: 1, colon: 3, semi: 4, tick: 5, dash: 6, tilde: 7, plus: 9, star: 12, x: 13, o: 14, pct: 15, hash: 16, at: 17 } as const
const SKY = 0
const IRIS = 1
const ROSE = 2

/**
 * What each team builds, as bricks a row from the floor up. Every one is TEAM_SIZE bricks, one for
 * each of the team's dots. A brick is three glyphs wide with one between, and rows alternate so
 * the joints don't line up.
 */
const SHAPES: readonly (readonly number[])[] = [
  [4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2, 2, 1],
  [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
  [4, 3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 3, 2, 2, 1, 1],
  [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  [2, 2, 3, 3, 4, 4, 4, 4, 4, 4, 4, 3, 3, 2, 2],
]
const TEAM_SIZE = 48
const ARMS = 3
/** Glyphs a team's widest build takes, and the room a team wants around it. */
const BUILD_CELLS = 15
const ZONE_CELLS = 17

interface Slot {
  /** The brick's middle glyph, in glyphs from the build's middle column. */
  dx: number
  row: number
}

const SLOTS: readonly (readonly Slot[])[] = SHAPES.map((widths) =>
  widths.flatMap((width, row) =>
    Array.from({ length: width }, (_, brick) => ({ dx: -2 * width + 4 * brick + 2 + (row % 2 ? 1 : -1), row })),
  ),
)

/** Seconds a build takes to go up, have its top knocked off and go up again. */
const BUILD_PERIOD = 7.5
/** How much of a build always stands; the rest is what gets tried, cut and tried again. */
const KEEP = 0.45
/** How long (as a share of the build) a brick takes to fall into its place. */
const DROP = 0.06
/** Seconds between one team's launches. */
const SHIP_PERIOD = 8
/** How far a dot can lag the rest when the scene changes stage, so the change sweeps across. */
const STAGGER = 0.32
/** Where each team's launch is in the still picture: one rising, one bursting, the rest waiting. */
const STILL_SHIP = [0.66, 0.3, 0.8, 0.25, 0.35]
const MAX_SPARKS = 240
/** The glyph size the scene's distances and speeds were set at; bigger screens scale from it. */
const BASE_CELL = 15
/** Canvas pixels at most, so a big screen at 2x doesn't cost more than it shows. */
const PIXEL_BUDGET = 4.5e6
const TAU = Math.PI * 2

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (v: number) => {
  const x = clamp01(v)
  return x * x * (3 - 2 * x)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const frac = (v: number) => v - Math.floor(v)

/** A build's colour by height, as the field runs: sky at the foot, iris, then rose at the top. */
const bandHue = (row: number, rows: number) => (row < rows * 0.34 ? SKY : row < rows * 0.67 ? IRIS : ROSE)

/** One dot as a stage places it. */
interface Place {
  x: number
  y: number
  glyph: number
  hue: number
  alpha: number
  glow: number
  white: number
  /** How much it's a brick (three glyphs wide) rather than a dot. */
  brick: number
  /** In the build stage, whether it's laid. */
  laid: boolean
}

const place = (): Place => ({ x: 0, y: 0, glyph: 0, hue: 0, alpha: 0, glow: 0, white: 0, brick: 0, laid: false })

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  fall: number
  life: number
  span: number
  hue: number
}

interface Wave {
  x: number
  y: number
  at: number
}

export function createJourneyScene(canvas: HTMLCanvasElement, options: JourneyOptions): JourneyScene | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { still } = options

  const size = { width: 0, height: 0, dpr: 1, cellW: 0, cellH: 0, cols: 0, rows: 0, unit: 1 }
  let atlas: Atlas | null = null

  // The layout: the floor's row, each team's room and middle column, and where it turns.
  const geo = { floorRow: 0, floorY: 0, zoneW: 0, teams: 0, cx: [] as number[], tx: [] as number[], ty: [] as number[], reach: 0 }

  // The dots: whose team each is in (-1 for the crowd that stays loose), its place in it, three
  // evenly spread seeds, and the push the pointer gives it, easing back.
  let count = 0
  let team = new Int8Array(0)
  let member = new Uint8Array(0)
  let seedA = new Float32Array(0)
  let seedB = new Float32Array(0)
  let seedC = new Float32Array(0)
  let ox = new Float32Array(0)
  let oy = new Float32Array(0)
  let vx = new Float32Array(0)
  let vy = new Float32Array(0)
  let px = new Float32Array(0)
  let py = new Float32Array(0)
  let laid = new Uint8Array(0)
  // Where each dot was drawn last frame, and how fast it's going, for its trail.
  let qx = new Float32Array(0)
  let qy = new Float32Array(0)
  let tvx = new Float32Array(0)
  let tvy = new Float32Array(0)

  // Per team: how far round it has turned, a spin from a tap, where its build and launch are.
  const angle = new Float32Array(5)
  const spin = new Float32Array(5)
  const buildShift = new Float32Array(5)
  const shipShift = new Float32Array(5)
  const progress = new Float32Array(5)
  const phase = new Float32Array(5)
  const cheer = new Float32Array(5)
  const cutting = new Uint8Array(5)

  // The frame's glyphs, a cell each: the heaviest dot in a cell sets its glyph and colour.
  let stamp = new Uint32Array(0)
  let touched = new Int32Array(0)
  let gGlyph = new Uint8Array(0)
  let gHue = new Uint8Array(0)
  let gAlpha = new Float32Array(0)
  let gGlow = new Float32Array(0)
  let gWhite = new Float32Array(0)
  let touchedCount = 0
  let frameNo = 0

  const sparks: Spark[] = []
  const waves: Wave[] = []
  const random = (() => {
    let seed = 11
    return () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
  })()

  const state = {
    time: 0,
    last: 0,
    begun: still,
    arriveAt: 0,
    at: 0,
    target: 0,
    pointerOn: false,
    pointerX: 0,
    pointerY: 0,
    /** The pointer's pull on the crowd's depth, -1 to 1 each way, easing after it. */
    parX: 0,
    parY: 0,
  }

  /** How much of a stage is on screen: 1 on it, falling to 0 a stage away. */
  const presence = (stage: number) => clamp01(1 - Math.abs(state.at - stage))

  function layout() {
    const { width, height, cellW, cellH } = size
    const teams = Math.max(2, Math.min(SHAPES.length, Math.floor(width / (ZONE_CELLS * cellW))))
    geo.teams = teams
    geo.zoneW = width / teams
    geo.floorRow = size.rows - 5
    geo.floorY = geo.floorRow * cellH
    geo.cx = Array.from({ length: teams }, (_, j) => Math.round(((j + 0.5) * geo.zoneW) / cellW) * cellW)
    // Turning, the teams stand in two rows, so each has room for its arms.
    const top = Math.ceil(teams / 2)
    geo.tx = Array.from({ length: teams }, (_, j) => (j < top ? (j + 0.5) / top : (j - top + 0.5) / (teams - top)) * width)
    geo.ty = Array.from({ length: teams }, (_, j) => height * (j < top ? 0.27 : 0.62))
    geo.reach = Math.min((width / top) * 0.36, height * 0.16)

    const crowd = teams * 34
    const total = teams * TEAM_SIZE + crowd
    if (total !== count) {
      count = total
      team = new Int8Array(total)
      member = new Uint8Array(total)
      seedA = new Float32Array(total)
      seedB = new Float32Array(total)
      seedC = new Float32Array(total)
      ox = new Float32Array(total)
      oy = new Float32Array(total)
      vx = new Float32Array(total)
      vy = new Float32Array(total)
      px = new Float32Array(total)
      py = new Float32Array(total)
      laid = new Uint8Array(total)
      qx = new Float32Array(total)
      qy = new Float32Array(total)
      tvx = new Float32Array(total)
      tvy = new Float32Array(total)
      for (let i = 0; i < total; i++) {
        const inTeam = i < teams * TEAM_SIZE
        team[i] = inTeam ? Math.floor(i / TEAM_SIZE) : -1
        member[i] = inTeam ? i % TEAM_SIZE : i - teams * TEAM_SIZE
        // Evenly spread sequences, not random ones: no clumps and no holes in the crowd.
        seedA[i] = frac(i * 0.618034 + 0.13)
        seedB[i] = frac(i * 0.754878 + 0.41)
        seedC[i] = frac(i * 0.56984 + 0.07)
      }
    }

    const cells = size.cols * size.rows
    if (stamp.length !== cells) {
      stamp = new Uint32Array(cells)
      touched = new Int32Array(cells)
      gGlyph = new Uint8Array(cells)
      gHue = new Uint8Array(cells)
      gAlpha = new Float32Array(cells)
      gGlow = new Float32Array(cells)
      gWhite = new Float32Array(cells)
    }
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    // Sharp up to 2x, within a budget of pixels on a big screen.
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(PIXEL_BUDGET / (width * height)))
    size.width = width
    size.height = height
    size.dpr = Math.max(1, dpr)
    // The glyphs grow with the scene, by its width and its height, so a bigger screen shows the
    // same picture bigger rather than more empty room around it.
    size.cellH = Math.max(11, Math.min(26, width / 34, height / 38))
    size.cellW = size.cellH * 0.6
    size.unit = size.cellH / BASE_CELL
    size.cols = Math.ceil(width / size.cellW)
    size.rows = Math.floor(height / size.cellH)
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    layout()
    step(0)
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${size.cellH}px ${family}`, size.cellW, size.cellH, size.dpr, Math.min(12, Math.max(3, size.cellH * 0.6)))
    draw(0)
  }

  /** A team's build, 0–1: up from KEEP, held, then the top knocked back down to KEEP. */
  function buildAt(j: number): number {
    if (still) return 0.92
    const u = frac((state.time + buildShift[j]!) / BUILD_PERIOD + j * 0.29)
    if (u < 0.78) return KEEP + (1 - KEEP) * smooth(u / 0.78)
    if (u < 0.84) return 1
    return 1 - (1 - KEEP) * ((u - 0.84) / 0.16)
  }

  /** Where a team is in its launch, 0–1: rebuilt on the pad, waiting, shaking, rising, bursting. */
  function shipAt(j: number): number {
    if (still) return STILL_SHIP[j] ?? 0.3
    return frac((state.time + shipShift[j]!) / SHIP_PERIOD + j / geo.teams)
  }

  /** A spark, its speeds given at the base glyph size and scaled to the scene's. */
  /** How far a build of `rows` rises before it bursts: up to where its top stays in the scene. */
  function liftOf(rows: number): number {
    const half = (rows * size.cellH) / 2
    return Math.max(0, geo.floorY - half - Math.max(size.height * 0.2, half + size.cellH * 2))
  }

  function spark(x: number, y: number, vx0: number, vy0: number, hue: number, span: number, fall = 0) {
    if (sparks.length >= MAX_SPARKS) return
    const u = size.unit
    sparks.push({ x, y, vx: vx0 * u, vy: vy0 * u, fall: fall * u, life: span, span, hue })
  }

  /** Places dot i as `stage` has it now. */
  function put(stage: number, i: number, o: Place) {
    const t = state.time
    const { width: W, height: H, cellW, cellH } = size
    const a = seedA[i]!
    const b = seedB[i]!
    const c = seedC[i]!
    const j = team[i]!
    const k = member[i]!
    o.brick = 0
    o.white = 0
    o.laid = false

    // The crowd, loose: everyone at the start, and the ones not on a team yet once teams form. They
    // stand in threes, talking, each three at its own depth: nearer ones bigger and brighter, and
    // the pointer shifts the depths a little against each other.
    if (stage === SHOW || (stage === TEAM && j < 0)) {
      const unit = size.unit
      const g = Math.floor(i / 3)
      const ga = frac(g * 0.618034 + 0.13)
      const gb = frac(g * 0.754878 + 0.41)
      const gc = frac(g * 0.56984 + 0.07)
      const depth = hash(g, 61)
      const shift = depth - 0.4
      const gx = W * (0.05 + 0.9 * ga) + 18 * unit * Math.sin(t * 0.27 + gc * TAU) + state.parX * shift * 30 * unit
      const gy = H * (0.47 + (gb + gc - 1) * 0.38) + 11 * unit * Math.cos(t * 0.23 + gb * TAU) + state.parY * shift * 20 * unit
      const seat = ((i % 3) * TAU) / 3 + g + t * 0.35 * (g % 2 ? 1 : -1)
      const r = cellH * (0.85 + 0.15 * Math.sin(t * 1.3 + i))
      o.x = gx + Math.cos(seat) * r * 1.5
      o.y = gy + Math.sin(seat) * r * 0.8
      o.hue = i % 3
      if (stage === TEAM) {
        o.glyph = depth > 0.5 ? G.colon : G.dot
        o.alpha = 0.16 + 0.18 * depth
        o.glow = 0
      } else {
        o.glyph = depth > 0.62 ? G.o : depth > 0.3 ? (hash(i, 5) < 0.6 ? G.o : G.plus) : G.colon
        o.alpha = 0.3 + 0.6 * depth
        o.glow = depth > 0.62 ? 0.3 : 0.04
      }
      return
    }

    // The crowd under the floor: people walking between the builds, then the ones who came to watch.
    if (j < 0) {
      const row = geo.floorRow + 1 + Math.floor(b * 3)
      o.hue = i % 3
      o.glyph = G.o
      if (stage === BUILD) {
        const span = W + 60
        const speed = (16 + 26 * hash(i, 11)) * size.unit * (c < 0.5 ? 1 : -1)
        o.x = (((a * span + speed * t) % span) + span) % span - 30
        o.y = (row + 0.5) * cellH
        const edge = clamp01(Math.min(o.x + 30, W + 30 - o.x) / 40)
        o.alpha = (0.3 + 0.25 * hash(i, 7)) * edge
        o.glow = 0.08
        return
      }
      o.x = W * (0.02 + 0.96 * a)
      let lit = 0
      for (let other = 0; other < geo.teams; other++) {
        lit += cheer[other]! * Math.exp(-(((o.x - geo.cx[other]!) / (geo.zoneW * 0.8)) ** 2))
      }
      lit = Math.min(1, lit)
      o.y = (row + 0.5) * cellH - lit * cellH * 0.9 * Math.max(0, Math.sin(t * 10 + i * 1.7))
      o.glyph = lit > 0.45 && hash(i, Math.floor(t * 6)) > 0.7 ? G.star : G.o
      o.alpha = 0.4 + 0.5 * lit
      o.glow = 0.08 + 0.6 * lit
      return
    }

    // A team turning around its idea: three arms, one for each kind of work.
    if (stage === TEAM) {
      const arm = k % ARMS
      const along = Math.floor(k / ARMS)
      const last = TEAM_SIZE / ARMS - 1
      const reach = geo.reach * (1 + 0.05 * Math.sin(t * 1.6 + j * 2))
      const r = reach * (0.14 + (0.86 * along) / last)
      const turn = angle[j]! + (arm * TAU) / ARMS + along * 0.15
      o.x = geo.tx[j]! + Math.cos(turn) * r
      o.y = geo.ty[j]! + Math.sin(turn) * r
      o.glyph = along === last ? G.star : along % 2 ? G.plus : G.o
      o.hue = arm
      o.alpha = 0.95
      // Every so often a light runs out from the idea along the arms, with the ring around it.
      const front = frac(t * 0.38 + j * 0.29) * (last + 4)
      const lit = Math.exp(-((along - front) ** 2) / 2)
      o.glow = 0.3 + 0.35 * (1 - along / last) + 0.45 * lit
      o.white = 0.35 * lit
      return
    }

    const shape = j % SHAPES.length
    const slots = SLOTS[shape]!
    const slot = slots[k]!
    const rows = SHAPES[shape]!.length
    const sx = geo.cx[j]! + (slot.dx + 0.5) * cellW
    const sy = (geo.floorRow - 1 - slot.row + 0.5) * cellH
    const share = (k + 0.5) / TEAM_SIZE
    o.hue = bandHue(slot.row, rows)
    o.x = sx
    o.y = sy
    o.glyph = G.hash
    o.brick = 1
    o.alpha = 1

    if (stage === BUILD) {
      const p = progress[j]!
      const down = clamp01((p - share) / DROP)
      if (down >= 1) {
        // Laid: the newest bricks still warm.
        const fresh = clamp01(1 - (p - share) / 0.14)
        // A line of light runs up the build now and then, checking it.
        const scan = frac(t * 0.21 + j * 0.37) * (rows + 10) - 4
        const checked = Math.exp(-((slot.row - scan) ** 2) / 1.4)
        o.glow = 0.22 + 0.55 * fresh + 0.35 * checked
        o.white = 0.22 * fresh + 0.3 * checked
        o.laid = true
        return
      }
      // Not yet laid: a part circling over the top of the build with the rest, then falling into
      // its place. Knocked off, it flashes as it goes back up.
      const front = slots[Math.min(TEAM_SIZE - 1, Math.floor(p * TEAM_SIZE))]!.row
      const frontY = (geo.floorRow - 1 - front) * cellH
      const round = t * 1.1 * (j % 2 ? -1 : 1) + k * 2.39996
      const near = (Math.sin(round) + 1) / 2
      const wx = geo.cx[j]! + Math.cos(round) * (BUILD_CELLS / 2) * cellW
      const wy = frontY - 3.4 * cellH + Math.sin(round) * 1.1 * cellH
      const fall = down * down
      o.x = lerp(wx, sx, fall)
      o.y = lerp(wy, sy, fall)
      o.glyph = down > 0.5 ? G.hash : near > 0.5 ? G.x : G.plus
      o.brick = down
      o.alpha = lerp(0.35 + 0.5 * near, 1, down)
      o.glow = 0.25 + 0.35 * near
      o.white = cutting[j] ? 0.45 * (1 - down) * clamp01(down * 4) : 0
      return
    }

    // Ship: rebuilt on the pad, a wait, a shake, up, and a burst over the crowd.
    const towerH = rows * cellH
    const padY = geo.floorY - towerH / 2
    const lift = liftOf(rows)
    const u = phase[j]!
    o.glow = 0.4
    if (u < 0.14) {
      const down = clamp01((u - 0.12 * share) / 0.02)
      o.y = sy - (1 - down) * (1 - down) * 5 * cellH
      o.alpha = down
    } else if (u < 0.42) {
      o.glow = 0.4 + 0.15 * Math.sin(t * 3 + k * 0.7)
    } else if (u < 0.5) {
      const shake = (u - 0.42) / 0.08
      o.x += (hash(k, Math.floor(t * 28)) - 0.5) * 3 * size.unit * shake
      o.glow = 0.5 + 0.5 * shake
      o.white = 0.2 * shake
    } else if (u < 0.72) {
      const rise = (u - 0.5) / 0.22
      o.y -= lift * rise ** 2.2
      o.x += Math.sin(rise * 8 + j) * 1.5
      o.glow = 0.95
      o.white = 0.15
    } else if (u < 0.97) {
      const burst = (u - 0.72) / 0.25
      const seconds = burst * 0.25 * SHIP_PERIOD
      const dx = sx - geo.cx[j]!
      const dy = sy - padY
      const length = Math.hypot(dx, dy) || 1
      const bend = (hash(k, 13) - 0.5) * 0.8
      const ux = dx / length
      const uy = dy / length
      const speed = (90 + 150 * hash(k, 17)) * size.unit * (1 - 0.35 * burst)
      o.x = sx + (ux * Math.cos(bend) - uy * Math.sin(bend)) * speed * seconds * 0.8
      o.y = sy - lift + (ux * Math.sin(bend) + uy * Math.cos(bend)) * speed * seconds + 60 * size.unit * seconds * seconds
      const fade = 1 - burst
      o.glyph = fade > 0.75 ? G.star : fade > 0.5 ? G.plus : fade > 0.25 ? G.tick : G.dot
      o.brick = clamp01(1 - burst * 5)
      o.alpha = fade
      o.glow = fade
    } else {
      o.alpha = 0
    }
  }

  function step(dt: number) {
    const t = state.time
    if (still) state.at = Math.round(state.target)
    else state.at += (state.target - state.at) * (1 - Math.exp(-dt * 5))

    for (let j = 0; j < geo.teams; j++) {
      angle[j] = angle[j]! + dt * (0.5 + spin[j]!) * (j % 2 ? -1 : 1)
      spin[j] = spin[j]! * Math.exp(-dt * 1.4)
      progress[j] = buildAt(j)
      cutting[j] = !still && frac((t + buildShift[j]!) / BUILD_PERIOD + j * 0.29) >= 0.84 ? 1 : 0
      phase[j] = shipAt(j)
      const u = phase[j]!
      cheer[j] = u >= 0.5 && u < 0.72 ? ((u - 0.5) / 0.22) * 0.35 : u >= 0.72 && u < 0.97 ? 1 - ((u - 0.72) / 0.25) * 0.8 : 0
    }
    if (still || dt <= 0) return

    const pull = 1 - Math.exp(-dt * 2.5)
    const toX = state.pointerOn && size.width ? (state.pointerX / size.width) * 2 - 1 : 0
    const toY = state.pointerOn && size.height ? (state.pointerY / size.height) * 2 - 1 : 0
    state.parX += (toX - state.parX) * pull
    state.parY += (toY - state.parY) * pull

    // Ideas over the crowd: a spark here and there, rising.
    const show = presence(SHOW)
    if (state.begun && count && random() < dt * 2.6 * show) {
      const i = Math.floor(random() * count)
      spark(px[i]!, py[i]! - size.cellH, (random() - 0.5) * 10, -28 - random() * 20, FROST, 1.1 + random() * 0.6)
    }
    // A build shaking on the pad throws sparks off its foot.
    const ship = presence(SHIP)
    for (let j = 0; j < geo.teams; j++) {
      const u = phase[j]!
      if (ship > 0.5 && u >= 0.42 && u < 0.56 && random() < dt * 40) {
        const side = random() < 0.5 ? -1 : 1
        spark(geo.cx[j]! + side * random() * 7 * size.cellW, geo.floorY - size.cellH * 0.5, side * (30 + random() * 60), -10 - random() * 40, random() < 0.5 ? ROSE : FROST, 0.5 + random() * 0.4, 80)
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]!
      s.life -= dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.vy += s.fall * dt
      s.vx *= Math.exp(-dt * 1.2)
      if (s.life <= 0) sparks.splice(i, 1)
    }
    for (let i = waves.length - 1; i >= 0; i--) if (t - waves[i]!.at > 0.9) waves.splice(i, 1)
  }

  function splat(x: number, y: number, glyph: number, hue: number, alpha: number, glow: number, white: number) {
    if (alpha <= 0.02 || glyph <= 0) return
    const col = Math.floor(x / size.cellW)
    const row = Math.floor(y / size.cellH)
    if (col < 0 || row < 0 || col >= size.cols || row >= size.rows) return
    const at = row * size.cols + col
    if (stamp[at] !== frameNo) {
      stamp[at] = frameNo
      touched[touchedCount++] = at
      gGlyph[at] = glyph
      gHue[at] = hue
      gAlpha[at] = alpha
      gGlow[at] = glow
      gWhite[at] = white
      return
    }
    if (glyph > gGlyph[at]!) {
      gGlyph[at] = glyph
      gHue[at] = hue
    }
    gAlpha[at] = Math.min(1, Math.max(gAlpha[at]!, alpha) + 0.12)
    gGlow[at] = Math.max(gGlow[at]!, glow)
    gWhite[at] = Math.max(gWhite[at]!, white)
  }

  const A = place()
  const B = place()
  const cells: number[] = []

  function draw(dt: number) {
    if (!atlas || !count) return
    frameNo = (frameNo + 1) >>> 0 || 1
    touchedCount = 0
    const t = state.time
    const { cellW, cellH } = size
    const from = Math.min(STAGES - 1, Math.floor(state.at))
    const between = from < STAGES - 1 ? state.at - from : 0
    const building = presence(BUILD) > 0.95
    const reach = cellH * 7
    const physics = !still && dt > 0

    for (let i = 0; i < count; i++) {
      if (!state.begun) break
      // Each dot changes stage a little after or before the rest, so a change sweeps through.
      const mine = between > 0 ? smooth((between - STAGGER * hash(i, 91)) / (1 - STAGGER)) : 0
      put(from, i, A)
      if (mine > 0) {
        put(from + 1, i, B)
        const swoop = Math.sin(Math.PI * mine) * 22 * size.unit * hash(i, 23)
        A.x = lerp(A.x, B.x, mine)
        A.y = lerp(A.y, B.y, mine) - swoop
        A.alpha = lerp(A.alpha, B.alpha, mine)
        A.glow = lerp(A.glow, B.glow, mine)
        A.white = lerp(A.white, B.white, mine)
        A.brick = lerp(A.brick, B.brick, mine)
        if (mine >= 0.5) {
          A.glyph = B.glyph
          A.hue = B.hue
          A.laid = B.laid
        }
      }

      // Walking in from the left, the nearer side first, each three together.
      if (!still) {
        const walk = clamp01((t - state.arriveAt - 0.15 - 1.4 * frac(Math.floor(i / 3) * 0.618034 + 0.13)) / 1.2)
        if (walk < 1) {
          const ease = 1 - (1 - walk) ** 3
          A.x = lerp(-(40 + 90 * hash(i, 31)) * size.unit, A.x, ease)
          A.alpha *= clamp01(walk * 2)
        }
      }

      // The pointer pushes dots aside; they spring back.
      if (physics) {
        let fx = -70 * ox[i]! - 11 * vx[i]!
        let fy = -70 * oy[i]! - 11 * vy[i]!
        if (state.pointerOn) {
          const dx = A.x + ox[i]! - state.pointerX
          const dy = A.y + oy[i]! - state.pointerY
          const d2 = dx * dx + dy * dy
          if (d2 < reach * reach) {
            const d = Math.sqrt(d2) || 1
            const push = (1 - d / reach) ** 2 * 3200 * size.unit
            fx += (dx / d) * push
            fy += (dy / d) * push
          }
        }
        vx[i] = vx[i]! + fx * dt
        vy[i] = vy[i]! + fy * dt
        ox[i] = ox[i]! + vx[i]! * dt
        oy[i] = oy[i]! + vy[i]! * dt
      }
      const x = A.x + ox[i]!
      const y = A.y + oy[i]!
      px[i] = x
      py[i] = y

      // How fast it's going, eased, from where it was drawn last; a jump (a dot wrapping round,
      // or the scene laid out again) isn't speed.
      if (physics) {
        const mx = x - qx[i]!
        const my = y - qy[i]!
        if (Math.abs(mx) + Math.abs(my) > cellH * 8) {
          tvx[i] = 0
          tvy[i] = 0
        } else {
          const ease = 1 - Math.exp(-dt * 16)
          tvx[i] = tvx[i]! + (mx / dt - tvx[i]!) * ease
          tvy[i] = tvy[i]! + (my / dt - tvy[i]!) * ease
        }
      }
      qx[i] = x
      qy[i] = y
      // Anything moving fast leaves a short trail behind it: falling bricks, launches, bursts, and
      // every dot on its way from one stage to the next.
      const speed = Math.hypot(tvx[i]!, tvy[i]!)
      if (speed > cellH * 7 && A.alpha > 0.05) {
        const gap = cellH * 0.7
        const steps = Math.min(5, Math.floor(Math.min(cellH * 4.5, speed * 0.07) / gap))
        const backX = -tvx[i]! / speed
        const backY = -tvy[i]! / speed
        for (let m = 1; m <= steps; m++) {
          const fade = 1 - m / (steps + 1)
          splat(x + backX * gap * m, y + backY * gap * m, m === 1 ? G.colon : m === 2 ? G.tick : G.dot, A.hue, A.alpha * 0.6 * fade, A.glow * 0.6 * fade, 0)
        }
      }

      // A brick landing knocks off a spark or two; one lifted off the top throws one up.
      const now = A.laid ? 1 : 0
      if (now !== laid[i]) {
        if (building && physics) {
          if (now) {
            spark(x, y, -30 - random() * 30, -20 - random() * 20, A.hue, 0.5, 90)
            spark(x, y, 30 + random() * 30, -20 - random() * 20, A.hue, 0.5, 90)
          } else spark(x, y, (random() - 0.5) * 30, -50 - random() * 30, FROST, 0.6, 40)
        }
        laid[i] = now
      }

      splat(x, y, A.glyph, A.hue, A.alpha, A.glow, A.white)
      if (A.brick > 0.05) {
        splat(x - cellW, y, G.pct, A.hue, A.alpha * A.brick, A.glow * A.brick, A.white * A.brick)
        splat(x + cellW, y, G.pct, A.hue, A.alpha * A.brick, A.glow * A.brick, A.white * A.brick)
      }
    }

    // Each team's idea, at the middle of its turn.
    const turning = presence(TEAM)
    if (turning > 0.02 && state.begun) {
      const last = TEAM_SIZE / ARMS - 1
      for (let j = 0; j < geo.teams; j++) {
        const pulse = 0.75 + 0.25 * Math.sin(t * 3 + j)
        splat(geo.tx[j]!, geo.ty[j]!, G.at, FROST, turning * pulse, turning, 0.35 * turning)
        // A faint ring goes out with the light on the arms, as if the idea were pulling them round.
        const age = frac(t * 0.38 + j * 0.29)
        const r = geo.reach * (0.14 + (0.86 * age * (last + 4)) / last)
        const fade = (1 - age) * 0.4 * turning
        if (still || fade < 0.02) continue
        const steps = Math.ceil((TAU * r) / (cellW * 1.4))
        for (let s = 0; s < steps; s++) {
          const turn = (s / steps) * TAU + angle[j]!
          splat(geo.tx[j]! + Math.cos(turn) * r, geo.ty[j]! + Math.sin(turn) * r, G.dot, FROST, fade, fade * 0.6, 0)
        }
      }
    }

    // The floor the builds stand on.
    const floor = clamp01(state.at - 1)
    if (floor > 0.02) {
      const y = geo.floorY + cellH * 0.5
      for (let col = 0; col < size.cols; col++) {
        const x = (col + 0.5) * cellW
        let under = 0
        for (let j = 0; j < geo.teams; j++) if (Math.abs(x - geo.cx[j]!) <= (BUILD_CELLS / 2 + 1) * cellW) under = 1
        splat(x, y, G.dash, FROST, floor * (0.14 + 0.22 * under), 0, 0)
      }
    }

    const ship = presence(SHIP)
    if (ship > 0.02) {
      // The sky comes out over the launches: stars, twinkling.
      const stars = Math.floor(size.cols * size.rows * 0.008)
      for (let s = 0; s < stars; s++) {
        const twinkle = 0.5 + 0.5 * Math.sin(t * (0.7 + 1.8 * hash(s, 79)) + s * 1.7)
        const kind = hash(s, 83)
        splat(
          hash(s, 71) * size.width,
          hash(s, 73) * geo.floorY * 0.78,
          kind > 0.93 ? G.plus : kind > 0.75 ? G.tick : G.dot,
          hash(s, 89) > 0.7 ? SKY : FROST,
          ship * (0.1 + 0.45 * twinkle * twinkle),
          ship * 0.35 * twinkle,
          0,
        )
      }
      for (let j = 0; j < geo.teams; j++) {
        const u = phase[j]!
        // Smoke rolls out along the floor from the shake, and thins once it's up.
        if (u >= 0.42 && u < 0.84) {
          const age = (u - 0.42) * SHIP_PERIOD
          const thin = u < 0.72 ? 1 : 1 - (u - 0.72) / 0.12
          const spread = Math.min(1, age / 1.6) * 11
          for (let row = 0; row < 3; row++) {
            const reachCells = spread * (1 - row * 0.3)
            const y = geo.floorY - (row + 0.5) * cellH
            for (let d = -Math.ceil(reachCells); d <= Math.ceil(reachCells); d++) {
              const edge = 1 - Math.abs(d) / (reachCells + 0.5)
              if (edge <= 0) continue
              const puff = noise(d * 0.45 + t * 1.3 * (d < 0 ? 1 : -1) + j * 5, row * 0.9 - t * 0.7) * edge
              if (puff < 0.26) continue
              const glyph = puff > 0.6 ? G.tilde : puff > 0.42 ? G.colon : G.dot
              splat(geo.cx[j]! + (d + 0.5) * cellW, y, glyph, FROST, puff * 0.65 * thin * ship, puff * 0.25 * thin * ship, 0)
            }
          }
        }
        // The burst opens with a flash, a ring going out fast.
        if (u >= 0.72 && u < 0.79) {
          const age = (u - 0.72) / 0.07
          const rows = SHAPES[j % SHAPES.length]!.length
          const centreY = geo.floorY - (rows * cellH) / 2 - liftOf(rows)
          const r = cellH * (1 + 7 * (1 - (1 - age) ** 2))
          const fade = (1 - age) * 0.85 * ship
          const steps = Math.ceil((TAU * r) / (cellW * 1.6))
          for (let s = 0; s < steps; s++) {
            const turn = (s / steps) * TAU
            splat(geo.cx[j]! + Math.cos(turn) * r, centreY + Math.sin(turn) * r * 0.85, age < 0.5 ? G.star : G.plus, s % 2 ? ROSE : FROST, fade, fade, fade * 0.4)
          }
          if (age < 0.4) splat(geo.cx[j]!, centreY, G.at, FROST, 1 - age, 1, 0.8)
        }
      }
    }

    // A build on its way up leaves a trail.
    if (ship > 0.02) {
      for (let j = 0; j < geo.teams; j++) {
        const u = phase[j]!
        if (u < 0.5 || u >= 0.76) continue
        const rows = SHAPES[j % SHAPES.length]!.length
        const lift = liftOf(rows)
        const rise = Math.min(1, (u - 0.5) / 0.22)
        const climbed = lift * rise ** 2.2
        const fading = u < 0.72 ? 1 : 1 - (u - 0.72) / 0.04
        const length = Math.min(18, Math.floor(climbed / cellH))
        for (let m = 0; m < length; m++) {
          const y = geo.floorY - climbed + (m + 0.5) * cellH
          const spread = 1 + Math.floor(m * 0.45)
          for (let d = -spread; d <= spread; d++) {
            const x = geo.cx[j]! + (d + 0.5) * cellW
            if (hash(d + j * 31, m + Math.floor(t * 20)) < 0.3 + m * 0.035) continue
            const glyph = m < 2 ? G.star : m < 5 ? G.plus : m < 9 ? G.colon : G.dot
            const fade = (1 - m / length) * 0.85 * ship * fading
            splat(x, y, glyph, (m + d) % 2 ? ROSE : FROST, fade, fade, 0)
          }
        }
      }
    }

    // A tap's wave.
    for (const wave of waves) {
      const age = (t - wave.at) / 0.9
      if (age < 0 || age >= 1) continue
      const r = (24 + 230 * (1 - (1 - age) ** 3)) * size.unit
      const steps = Math.max(12, Math.ceil((TAU * r) / cellW))
      const fade = (1 - age) * 0.55
      for (let s = 0; s < steps; s++) {
        const turn = (s / steps) * TAU
        splat(wave.x + Math.cos(turn) * r, wave.y + Math.sin(turn) * r, age < 0.4 ? G.plus : G.colon, FROST, fade, fade, 0)
      }
    }

    for (const s of sparks) {
      const fade = s.life / s.span
      const glyph = fade > 0.7 ? G.star : fade > 0.45 ? G.plus : fade > 0.2 ? G.tick : G.dot
      splat(s.x, s.y, glyph, s.hue, 0.25 + fade * 0.75, 0.9 * fade, fade * 0.2)
    }

    // Gathered into sprites, the pointer's light on them.
    cells.length = 0
    const light = cellH * 4.2
    for (let n = 0; n < touchedCount; n++) {
      const at = touched[n]!
      const col = at % size.cols
      const row = (at - col) / size.cols
      const x = (col + 0.5) * cellW
      const y = (row + 0.5) * cellH
      const near = state.pointerOn ? Math.exp(-((x - state.pointerX) ** 2 + (y - state.pointerY) ** 2) / (2 * light * light)) : 0
      cells.push(gHue[at]!, gGlyph[at]!, x, y, gAlpha[at]! + near * 0.35, gGlow[at]! + near * 0.6, gWhite[at]! + near * 0.3)
    }

    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalAlpha = 1
    context!.clearRect(0, 0, canvas.width, canvas.height)
    const sheet = atlas
    const dpr = size.dpr
    // Glows first, then the glyphs, then a little white where the light runs through them.
    for (let i = 0; i < cells.length; i += 7) {
      if (cells[i + 5]! > 0.02) drawSprite(context!, sheet, dpr, cells[i]!, true, cells[i + 1]!, cells[i + 2]!, cells[i + 3]!, cells[i + 5]!)
    }
    for (let i = 0; i < cells.length; i += 7) drawSprite(context!, sheet, dpr, cells[i]!, false, cells[i + 1]!, cells[i + 2]!, cells[i + 3]!, cells[i + 4]!)
    for (let i = 0; i < cells.length; i += 7) {
      if (cells[i + 6]! > 0.03) drawSprite(context!, sheet, dpr, FROST, false, cells[i + 1]!, cells[i + 2]!, cells[i + 3]!, cells[i + 6]!)
    }
  }

  /** The team whose room x is in. */
  const teamAt = (x: number) => Math.max(0, Math.min(geo.teams - 1, Math.floor(x / (geo.zoneW || 1))))

  return {
    resize,
    frame(now: number) {
      const seconds = now / 1000
      const dt = state.last ? Math.min(1 / 20, Math.max(0, seconds - state.last)) : 0
      state.last = seconds
      if (!still) state.time += dt
      step(dt)
      draw(dt)
    },
    begin() {
      if (state.begun) return
      state.begun = true
      state.arriveAt = state.time
    },
    story(at) {
      state.target = Math.max(0, Math.min(STAGES - 1, at))
      if (still) {
        step(0)
        draw(0)
      }
    },
    pointer(x, y) {
      if (still) return
      if (x === null || y === undefined) {
        state.pointerOn = false
        return
      }
      state.pointerOn = true
      state.pointerX = x
      state.pointerY = y
    },
    tap(x, y) {
      if (still || !state.begun) return
      const t = state.time
      waves.push({ x, y, at: t })
      const radius = 220 * size.unit
      for (let i = 0; i < count; i++) {
        const dx = px[i]! - x
        const dy = py[i]! - y
        const d = Math.hypot(dx, dy)
        if (d > radius) continue
        const kick = (1 - d / radius) ** 1.5 * 700 * size.unit
        vx[i] = vx[i]! + (dx / (d || 1)) * kick
        vy[i] = vy[i]! + (dy / (d || 1)) * kick
      }
      const j = teamAt(x)
      const stage = Math.round(state.at)
      if (stage === SHOW) {
        for (let s = 0; s < 12; s++) {
          const turn = (s / 12) * TAU
          spark(x, y, Math.cos(turn) * 90, Math.sin(turn) * 90 - 20, s % 3, 0.9)
        }
      } else if (stage === TEAM) {
        let near = 0
        for (let other = 1; other < geo.teams; other++) {
          if (Math.hypot(geo.tx[other]! - x, geo.ty[other]! - y) < Math.hypot(geo.tx[near]! - x, geo.ty[near]! - y)) near = other
        }
        spin[near] = spin[near]! + 5
      } else if (stage === BUILD) {
        // Cut it: the top comes off from where it stands now.
        const p = progress[j]!
        const u = frac((t + buildShift[j]!) / BUILD_PERIOD + j * 0.29)
        const cut = 0.84 + ((1 - p) / (1 - KEEP)) * 0.16
        if (u < 0.84 && p > KEEP + 0.05) buildShift[j] = buildShift[j]! + (cut - u) * BUILD_PERIOD
      } else {
        // Launch it now, if it's waiting on the pad.
        const u = phase[j]!
        if (u >= 0.14 && u < 0.42) shipShift[j] = shipShift[j]! + (0.42 - u) * SHIP_PERIOD
      }
    },
  }
}
