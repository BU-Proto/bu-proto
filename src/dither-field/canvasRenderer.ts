import { driftPose, swayPhases, swayU, swayV } from './ambient'
import { DETAIL, DETAIL_LIE, DETAIL_NORM, detailTile, pushLight, WEATHER_REACH } from './detail'
import { BAYER8, bayerRank, BLUE_BIAS, BLUE_GAIN, BLUE_SPREAD, BLUE_STEPS, cellHash, INK_TONE, INKS, inkIndex, latticeOf, skyInk, STATE_INK, TAIL_RANKS, tailThreshold } from './dither'
import { sampleGradient } from './gradient'
import type { FieldFrame, FieldGeometry, FieldRenderer, Zone } from './renderer'
import { ZONE } from './settings'
import { shapeFrames, type GradientMap } from './shapes'

/** The fallback works every cell out on the CPU, so it redraws at most this often, in seconds. */
const EVERY = 1 / 30
/** Cells to a block's side. Light and weather are worked out a block at a time, ink a cell at a time. */
const BLOCK = 2
/** Blocks between the nodes the picture's light is read at; between nodes it runs straight. */
const SPAN = 4
/** Cells between nodes: the lattice's window is cut to whole multiples, and the matrix repeats in it. */
const STEP = BLOCK * SPAN

/** What a node carries each frame: red, green and blue, how open the sky is, and how much of its light and weather the cell keeps. */
const CARRY = 5

/** Each ink as one little-endian RGBA word, opaque. */
const WORDS = Uint32Array.from(INKS, ([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0)
const GROUND = inkIndex('void')
const PALE = inkIndex('pale')
const GROUND_WORD = WORDS[GROUND]!
const WHITE_WORD = WORDS[inkIndex('white')]!
const PALE_WORD = WORDS[PALE]!
const DUST_WORD = WORDS[inkIndex('dust')]!
const GROUND_FILL = `rgb(${INKS[GROUND]!.join(' ')})`
/** The time is wrapped as webglRenderer wraps it, so the stars beat as they do there. */
const TIME_WRAP = 3600

/** Whether a star is dimmed at `time` (s): it holds for a few seconds, dims a step, and comes back. */
const starDims = (col: number, row: number, time: number) => time > 0 && (time * (0.08 + 0.1 * cellHash(col, row, 5)) + cellHash(col, row, 9)) % 1 > 0.82
/** Each ink's tone, by its word (dither's INK_TONE). */
const TONE_OF_WORD = new Map(Array.from(WORDS, (word, ink) => [word, INK_TONE[ink]!]))

/** How sure a cell of the zone is to be in it, 0–1 (webglRenderer's zoneReach, line for line). */
function zoneReach(dx: number, dy: number, radius: number) {
  const far = Math.hypot(dx, dy)
  if (far <= radius) return 1
  const turn = (Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1
  const ray = Math.floor(turn * ZONE.RAYS + 0.5) % ZONE.RAYS
  const reach = radius * (ZONE.REACH[0] + (ZONE.REACH[1] - ZONE.REACH[0]) * cellHash(ray, 0, 31))
  const past = far - radius
  if (past >= reach) return 0
  const beats = 4 + 7 * cellHash(ray, 0, 37)
  const phase = (cellHash(ray, 0, 41) * 2 - 1) * Math.PI
  if (Math.sin((far / radius) * beats * Math.PI + phase) < -0.05) return 0
  return (1 - past / reach) ** 1.5
}
/** A state's ink as a word (dither's STATE_INK). */
const STATE_WORD = Uint32Array.from(STATE_INK, (ink) => WORDS[ink]!)
/**
 * Each cell of the matrix, row by row: its threshold, what its rank adds to blue's step, and
 * whether it is one of the lowest ranks, whose thresholds are each cell's own (dither.ts
 * tailThreshold) and are worked out where they are needed.
 */
const THRESHOLD = Float32Array.from(BAYER8, (rank) => (rank + 0.5) / 64)
const BLUE_LEAN = Float32Array.from(THRESHOLD, (threshold) => BLUE_SPREAD * (0.5 - threshold) + 0.5 - BLUE_BIAS)
const IN_TAIL = Uint8Array.from(BAYER8, (rank) => (rank < TAIL_RANKS ? 1 : 0))

/**
 * Fallback for browsers without WebGL2: the same lattice, the same dither (dither.ts) and the
 * same weather (detail.ts), worked out on the CPU into a picture of one pixel a cell, then drawn
 * turned and enlarged with hard edges. To keep up, it reads the picture's light at nodes eight
 * cells apart and runs it straight between them, and weathers it a block of four cells at a time;
 * each cell still gets its own threshold, so the grain is the same. The wind doesn't slide it.
 */
export class CanvasFieldRenderer implements FieldRenderer {
  readonly kind = 'canvas2d'
  /** The picture stays put here; sliding it per cell every frame needs the GPU. */
  readonly canWarp = false
  /** A page's picture doesn't take the cells over here either: the page prints it on its own canvas instead. */
  readonly canPicture = false
  private readonly canvas: HTMLCanvasElement | OffscreenCanvas
  private readonly ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  private readonly onDestroy: (() => void) | undefined
  /** One pixel per dither cell: off the page where it can be, so the same renderer runs on a worker (canvasWorker). */
  private readonly cellCanvas: HTMLCanvasElement | OffscreenCanvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
  private readonly cellCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  private readonly rgb = new Float32Array(3)
  private readonly tile = detailTile()
  private image: ImageData | null = null
  private words: Uint32Array | null = null
  private geometry: FieldGeometry | null = null
  /** The lattice's cells that reach the screen: the first column and row, and how many of each. */
  private col0 = 0
  private row0 = 0
  private across = 0
  private down = 0
  /** Per row of blocks: the first block on screen and the one after the last. */
  private spans = new Int32Array(0)
  /** Per cell: the ink of empty sky there, the same as words, and its place in the reveal's ragged edge (made when first needed). */
  private sky = new Uint8Array(0)
  private skyWords = new Uint32Array(0)
  private grit: Uint8Array | null = null
  /** The nodes: how many, where each is on screen (CSS px), and where it reads the wake's grid. */
  private nodesAcross = 0
  private nodeX = new Float32Array(0)
  private nodeY = new Float32Array(0)
  private nodeCell = new Int32Array(0)
  /** The picture's light at the nodes for its two latest paintings (3 a node, 0–1), and which they are. */
  private keyFrom = new Float32Array(0)
  private keyTo = new Float32Array(0)
  private fromMap: GradientMap | null = null
  private toMap: GradientMap | null = null
  private fromTime = NaN
  private toTime = NaN
  /** This frame's light at the nodes (CARRY a node). */
  private now = new Float32Array(0)
  /** The same along one row of blocks. */
  private line = new Float32Array(0)
  private drawnAt = -Infinity
  private drawnKey = ''
  /** Whether the last frame had the zone on it, so it is taken off when it goes. */
  private zoneShown = false
  /**
   * The cells the zone has inked over, and their own inks, as pairs: put back before the next zone
   * or frame. Whether every cell shows the field (none is past the reveal), and if not, which do.
   */
  private zoneSaved = new Uint32Array(0)
  private zoneCount = 0
  private allShown = true
  private shown: Uint8Array | null = null
  /** The part of the picture of one pixel a cell changed since it was last sent: [left, top, right, bottom). */
  private readonly dirty = new Int32Array(4)
  /** Every cell of empty sky that is not the ground (its stars), and the stars alone (made when first needed). */
  private skyLit: Int32Array | null = null
  private stars: Int32Array | null = null
  private spanKey = ''

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, onDestroy?: () => void) {
    this.canvas = canvas
    this.ctx = ctx
    this.onDestroy = onDestroy
    const cellCtx = this.cellCanvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
    if (!cellCtx) throw new Error('Canvas 2D is not supported in this browser')
    this.cellCtx = cellCtx
  }

  setGeometry(geometry: FieldGeometry): void {
    this.geometry = geometry
    const { canvas } = this
    const { grainPx, pixelWidth, pixelHeight, dpr } = geometry
    canvas.width = pixelWidth
    canvas.height = pixelHeight
    // On a worker the canvas is the page's, handed over: the page sets its size on the screen (canvasWorkerClient).
    if ('style' in canvas) {
      canvas.style.width = `${geometry.width}px`
      canvas.style.height = `${geometry.height}px`
    }
    // The lattice's cells under the screen's four corners bound every cell that reaches it.
    const lattice = latticeOf(grainPx)
    const corners = [lattice.cellAt(0, 0), lattice.cellAt(pixelWidth, 0), lattice.cellAt(0, pixelHeight), lattice.cellAt(pixelWidth, pixelHeight)]
    const whole = (v: number) => Math.floor(v / STEP) * STEP
    this.col0 = whole(Math.min(...corners.map((c) => c[0])))
    this.row0 = whole(Math.min(...corners.map((c) => c[1])))
    const across = (this.across = whole(Math.max(...corners.map((c) => c[0])) - this.col0) + STEP)
    const down = (this.down = whole(Math.max(...corners.map((c) => c[1])) - this.row0) + STEP)
    this.cellCanvas.width = across
    this.cellCanvas.height = down
    this.image = this.cellCtx.createImageData(across, down)
    this.words = new Uint32Array(this.image.data.buffer)
    this.words.fill(WORDS[GROUND]!)

    const { cos, sin } = lattice
    // A point of the lattice (in cells from the window's corner) on screen, in device px.
    const screenX = (u: number, v: number) => ((this.col0 + u) * cos - (this.row0 + v) * sin) * grainPx
    const screenY = (u: number, v: number) => ((this.col0 + u) * sin + (this.row0 + v) * cos) * grainPx

    const blocksAcross = across / BLOCK
    const blocksDown = down / BLOCK
    this.spans = new Int32Array(blocksDown * 2)
    const margin = grainPx * BLOCK
    for (let j = 0; j < blocksDown; j++) {
      let first = blocksAcross
      let last = 0
      for (let i = 0; i < blocksAcross; i++) {
        const x = screenX(i * BLOCK + 1, j * BLOCK + 1)
        const y = screenY(i * BLOCK + 1, j * BLOCK + 1)
        if (x < -margin || y < -margin || x > pixelWidth + margin || y > pixelHeight + margin) continue
        if (i < first) first = i
        last = i + 1
      }
      this.spans[j * 2] = first
      this.spans[j * 2 + 1] = last
    }

    this.sky = new Uint8Array(across * down)
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) this.sky[j * across + i] = skyInk(this.col0 + i, this.row0 + j)
    this.skyWords = Uint32Array.from(this.sky, (ink) => WORDS[ink]!)
    this.grit = null
    this.shown = null
    this.allShown = true
    this.zoneCount = 0
    this.skyLit = null
    this.stars = null
    this.clean()

    const na = (this.nodesAcross = across / STEP + 1)
    const nb = down / STEP + 1
    this.nodeX = new Float32Array(na * nb)
    this.nodeY = new Float32Array(na * nb)
    this.nodeCell = new Int32Array(na * nb)
    for (let b = 0; b < nb; b++)
      for (let a = 0; a < na; a++) {
        const x = screenX(a * STEP, b * STEP)
        const y = screenY(a * STEP, b * STEP)
        const n = b * na + a
        this.nodeX[n] = x / dpr
        this.nodeY[n] = y / dpr
        const ci = Math.min(geometry.cols - 1, Math.max(0, Math.floor(x / geometry.cellPxW)))
        const cj = Math.min(geometry.rows - 1, Math.max(0, Math.floor(y / geometry.cellPxH)))
        this.nodeCell[n] = (cj * geometry.cols + ci) * 4
      }
    this.keyFrom = new Float32Array(na * nb * 3)
    this.keyTo = new Float32Array(na * nb * 3)
    this.fromMap = this.toMap = null
    this.now = new Float32Array(na * nb * CARRY)
    this.line = new Float32Array(na * CARRY)
    this.drawnAt = -Infinity
    this.drawnKey = ''
  }

  /** The light of one painting at every node, swayed as at `time`. */
  private readKey(map: GradientMap, time: number, span: readonly [number, number], into: Float32Array): void {
    const { geometry, rgb, nodeX, nodeY } = this
    if (!geometry) return
    const [phaseX, phaseY] = swayPhases(time)
    const still = time === 0
    for (let n = 0; n < nodeX.length; n++) {
      const x = nodeX[n]!
      const y = nodeY[n]!
      const u = span[0] + (span[1] - span[0]) * (x / geometry.width)
      sampleGradient(map, u + (still ? 0 : swayU(y, phaseX)), y / geometry.height + (still ? 0 : swayV(x, phaseY)), rgb)
      into[n * 3] = rgb[0]! / 255
      into[n * 3 + 1] = rgb[1]! / 255
      into[n * 3 + 2] = rgb[2]! / 255
    }
  }

  draw(frame: FieldFrame): void {
    const { geometry, image, words } = this
    if (!geometry || !image || !words) return
    const { settings, cells, reveal } = frame
    const time = frame.time % TIME_WRAP
    // Drained all the way there is only the empty sky: it's laid once, then only its stars beat,
    // and the light under it isn't worked out at all until the field comes back. As on the GPU,
    // the zone isn't drawn over it.
    if (reveal && reveal.level <= 0) {
      let changed = false
      if (this.drawnKey !== 'ground' || frame.cellsChanged) {
        this.drawnKey = 'ground'
        this.zoneCount = 0
        words.set(this.skyWords)
        this.floorGround(cells)
        this.beatStars(time)
        this.cellCtx.putImageData(image, 0, 0)
        this.clean()
        changed = true
      } else changed = this.beatStars(time)
      if (changed || this.zoneShown) this.composite(null)
      return
    }
    const key = `${settings.shape}|${settings.light}|${settings.drift}|${settings.span[0]}|${settings.span[1]}|${reveal ? `${reveal.level}|${reveal.x}|${reveal.y}` : ''}`
    const due = time === 0 || time - this.drawnAt >= EVERY || time < this.drawnAt
    if (!due && key === this.drawnKey) {
      // The cells stand as they are; the zone moves over them every frame.
      if (frame.zone || this.zoneShown) this.composite(frame.zone)
      return
    }
    this.drawnAt = time
    this.drawnKey = key

    // The picture's two latest paintings, read at the nodes. When the later becomes the earlier, its reading is kept.
    const frames = shapeFrames(settings.shape, time)
    const spanKey = `${settings.span[0]}|${settings.span[1]}`
    if (spanKey !== this.spanKey) {
      this.spanKey = spanKey
      this.fromMap = this.toMap = null
    }
    if (frames.from === this.toMap && frames.fromTime === this.toTime) {
      const kept = this.keyTo
      this.keyTo = this.keyFrom
      this.keyFrom = kept
      this.fromMap = this.toMap
      this.fromTime = this.toTime
      this.toMap = null
    }
    if (frames.from !== this.fromMap || frames.fromTime !== this.fromTime) {
      this.readKey(frames.from, frames.fromTime, settings.span, this.keyFrom)
      this.fromMap = frames.from
      this.fromTime = frames.fromTime
    }
    if (frames.to !== this.toMap || frames.toTime !== this.toTime) {
      this.readKey(frames.to, frames.toTime, settings.span, this.keyTo)
      this.toMap = frames.to
      this.toTime = frames.toTime
    }

    // This frame's light at the nodes: between the paintings, turned down behind text and toward a floor.
    const { keyFrom, keyTo, now, nodeCell } = this
    const mix = frames.mix
    for (let n = 0, count = nodeCell.length; n < count; n++) {
      const o = nodeCell[n]!
      const open = cells[o + 1]! / 255
      const keeps = cells[o]! / 255
      const share = keeps * settings.light * open
      const k = n * 3
      const q = n * CARRY
      now[q] = (keyFrom[k]! + (keyTo[k]! - keyFrom[k]!) * mix) * share
      now[q + 1] = (keyFrom[k + 1]! + (keyTo[k + 1]! - keyFrom[k + 1]!) * mix) * share
      now[q + 2] = (keyFrom[k + 2]! + (keyTo[k + 2]! - keyFrom[k + 2]!) * mix) * share
      now[q + 3] = open
      now[q + 4] = keeps
    }

    // The zone's cells were inked over in the picture: the frame has just inked every cell afresh.
    this.zoneCount = 0
    this.ink(frame)
    this.cellCtx.putImageData(image, 0, 0)
    this.clean()
    this.composite(frame.zone)
  }

  /** Nothing of the picture of one pixel a cell is waiting to be sent. */
  private clean(): void {
    const { dirty } = this
    dirty[0] = dirty[1] = 0x7fffffff
    dirty[2] = dirty[3] = 0
  }

  /** A cell of the picture changed. */
  private touch(i: number, j: number): void {
    const { dirty } = this
    if (i < dirty[0]!) dirty[0] = i
    if (j < dirty[1]!) dirty[1] = j
    if (i + 1 > dirty[2]!) dirty[2] = i + 1
    if (j + 1 > dirty[3]!) dirty[3] = j + 1
  }

  /** The cells, turned and enlarged onto the screen, with the zone among them. */
  private composite(zone: Zone | null): void {
    const { ctx, geometry, image, dirty, words, zoneSaved } = this
    if (!geometry || !image || !words) return
    // Last frame's zone off the picture, and this frame's on.
    for (let n = 0; n < this.zoneCount; n++) {
      const k = zoneSaved[n * 2]!
      words[k] = zoneSaved[n * 2 + 1]!
      this.touch(k % this.across, (k / this.across) | 0)
    }
    this.zoneCount = 0
    this.zoneShown = zone !== null
    if (zone) this.inkZone(zone)
    if (dirty[2]! > dirty[0]!) this.cellCtx.putImageData(image, 0, 0, dirty[0]!, dirty[1]!, dirty[2]! - dirty[0]!, dirty[3]! - dirty[1]!)
    this.clean()
    const { pixelWidth, pixelHeight } = geometry
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = GROUND_FILL
    ctx.fillRect(0, 0, pixelWidth, pixelHeight)
    ctx.imageSmoothingEnabled = false
    this.drawCells(1, 0, 0)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }

  /**
   * The zone round the cursor, as webglRenderer draws it: cells ZONE.STEP of the print's to a
   * side, each reading the tone of the print's cells under it, white or the ground by its rank.
   * Inked into the picture of one pixel a cell, so its cells are the print's own, hard-edged; a
   * cell past the reveal keeps the ground, as on the GPU.
   */
  private inkZone(zone: Zone): void {
    const { geometry, words, across, down, col0, row0, shown, allShown } = this
    if (!geometry || !words) return
    const { dpr, grainPx } = geometry
    const step = ZONE.STEP
    const size = step * grainPx
    const { cos, sin } = latticeOf(size)
    const cx = zone.x * dpr
    const cy = zone.y * dpr
    const radius = zone.radius * dpr
    const far = radius * (1 + ZONE.REACH[1]) + size
    // The zone's middle on the coarse lattice, and how many of its cells reach as far as the zone.
    const u = (cx * cos + cy * sin) / size
    const v = (-cx * sin + cy * cos) / size
    const reach = Math.ceil(far / size)
    const room = (2 * reach + 1) ** 2 * step * step * 2
    if (this.zoneSaved.length < room) this.zoneSaved = new Uint32Array(room)
    const saved = this.zoneSaved
    let count = 0
    for (let row = Math.floor(v) - reach; row <= Math.floor(v) + reach; row++)
      for (let col = Math.floor(u) - reach; col <= Math.floor(u) + reach; col++) {
        const mu = (col + 0.5) * size
        const mv = (row + 0.5) * size
        const sure = zoneReach(mu * cos - mv * sin - cx, mu * sin + mv * cos - cy, radius)
        if (sure <= 0 || cellHash(col, row, 23) >= sure) continue
        let tone = 0
        let cells = 0
        for (let j = 0; j < step; j++)
          for (let i = 0; i < step; i++) {
            const c = col * step + i - col0
            const r = row * step + j - row0
            if (c < 0 || r < 0 || c >= across || r >= down) continue
            tone += TONE_OF_WORD.get(words[r * across + c]!) ?? 0
            cells++
          }
        if (!cells) continue
        const word = (tone / cells) * ZONE.GAIN + ZONE.FLOOR > (bayerRank(col & 7, row & 7) + 0.5) / 64 ? WHITE_WORD : GROUND_WORD
        for (let j = 0; j < step; j++)
          for (let i = 0; i < step; i++) {
            const c = col * step + i - col0
            const r = row * step + j - row0
            if (c < 0 || r < 0 || c >= across || r >= down) continue
            const k = r * across + c
            if (!allShown && !shown![k]) continue
            saved[count * 2] = k
            saved[count * 2 + 1] = words[k]!
            count++
            words[k] = word
            this.touch(c, r)
          }
      }
    this.zoneCount = count
  }

  /** Drained: the sky's stars go out toward a page's floor, as on the GPU. */
  private floorGround(cells: Uint8Array): void {
    const { geometry, words, sky, across, col0, row0 } = this
    if (!geometry || !words) return
    const { cols, rows, cellPxH, grainPx } = geometry
    let open = true
    for (let j = 0; j < rows && open; j++) open = cells[j * cols * 4 + 1] === 255
    if (open) return
    if (!this.skyLit) {
      const lit: number[] = []
      for (let k = 0; k < sky.length; k++) if (sky[k] !== GROUND) lit.push(k)
      this.skyLit = Int32Array.from(lit)
    }
    const { cos, sin } = latticeOf(grainPx)
    for (const k of this.skyLit) {
      const col = col0 + (k % across)
      const row = row0 + ((k / across) | 0)
      const y = ((col + 0.5) * sin + (row + 0.5) * cos) * grainPx
      const at = Math.min(rows - 1, Math.max(0, Math.floor(y / cellPxH)))
      const share = cells[at * cols * 4 + 1]! / 255
      if (share < 1 && cellHash(col, row, 13) >= share) words[k] = GROUND_WORD
    }
  }

  /** Drained: each star of the sky dimmed or lit for `time`. Returns whether any changed. */
  private beatStars(time: number): boolean {
    const { words, sky, across, col0, row0 } = this
    if (!words) return false
    if (!this.stars) {
      const stars: number[] = []
      for (let k = 0; k < sky.length; k++) if (sky[k] === PALE) stars.push(k)
      this.stars = Int32Array.from(stars)
    }
    let changed = false
    for (const k of this.stars) {
      const was = words[k]!
      // Gone out toward the floor.
      if (was === GROUND_WORD) continue
      const i = k % across
      const j = (k / across) | 0
      const word = starDims(col0 + i, row0 + j, time) ? DUST_WORD : PALE_WORD
      if (word === was) continue
      words[k] = word
      this.touch(i, j)
      changed = true
    }
    return changed
  }

  /** The picture of one pixel a cell, drawn on the lattice, `scale` times as big about (`cx`, `cy`). */
  private drawCells(scale: number, cx: number, cy: number): void {
    const { ctx, geometry } = this
    if (!geometry) return
    const { grainPx } = geometry
    const { cos, sin } = latticeOf(grainPx)
    const a = cos * grainPx
    const b = sin * grainPx
    const e = (this.col0 * cos - this.row0 * sin) * grainPx
    const f = (this.col0 * sin + this.row0 * cos) * grainPx
    ctx.setTransform(a * scale, b * scale, -b * scale, a * scale, e * scale + cx * (1 - scale), f * scale + cy * (1 - scale))
    ctx.drawImage(this.cellCanvas, 0, 0)
  }

  /** Every cell's ink for this frame, into the picture of one pixel a cell. */
  private ink(frame: FieldFrame): void {
    const { geometry, words, across, down, col0, row0, sky, now, line, tile, spans, nodesAcross: na } = this
    if (!geometry || !words) return
    const { settings, reveal } = frame
    const time = frame.time % TIME_WRAP
    const ground = GROUND_WORD

    // Past the reveal there is only the ground, the empty sky's stars: each cell's place in
    // the order is its distance from the reveal's point and a little of its own grit.
    let hiding = false
    let hideX = 0
    let hideY = 0
    let hideScale = 0
    let level = 1
    if (reveal && reveal.level < 1) {
      const { width, height } = geometry
      const far =
        Math.max(
          Math.hypot(reveal.x, reveal.y),
          Math.hypot(width - reveal.x, reveal.y),
          Math.hypot(reveal.x, height - reveal.y),
          Math.hypot(width - reveal.x, height - reveal.y),
        ) || 1
      hiding = true
      hideX = reveal.x
      hideY = reveal.y
      hideScale = 0.82 / far
      level = reveal.level
      if (!this.grit) {
        this.grit = new Uint8Array(across * down)
        for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) this.grit[j * across + i] = cellHash(col0 + i, row0 + j, 11) * 255
      }
      this.shown ??= new Uint8Array(across * down)
    }
    const grit = this.grit
    const shown = this.shown
    this.allShown = !hiding
    const beat = time > 0

    // The weather: the tile read twice a block, drifting along the cloud's line (detail.ts).
    const { amount, flow } = driftPose(time, settings.drift)
    const size = DETAIL.size
    const mask = size - 1
    const flowA = flow[0] * size
    const flowB = flow[1] * size
    const finer = DETAIL.second.scale
    const swingScale = (WEATHER_REACH * amount * DETAIL_NORM) / 255
    const second = DETAIL.second.weight
    const half = 127.5 * (1 + second)
    const [gainRed, gainGreen, gainBlue] = DETAIL.gain
    const alongStep = (BLOCK * DETAIL_LIE.cos) / (DETAIL.cells * DETAIL.stretch)
    const acrossStep = (-BLOCK * DETAIL_LIE.sin) / DETAIL.cells

    const { cos, sin } = latticeOf(geometry.grainPx)
    const css = geometry.grainPx / geometry.dpr
    const blocksDown = down / BLOCK

    for (let j = 0; j < blocksDown; j++) {
      const first = spans[j * 2]!
      const last = spans[j * 2 + 1]!
      if (first >= last) continue
      const rowTop = j * BLOCK

      // This row's light at the node columns it crosses.
      const b = j >> 2
      const fy = ((j & 3) * BLOCK + 1) / STEP
      for (let a = first >> 2, end = ((last - 1) >> 2) + 1; a <= end; a++) {
        const upper = (b * na + a) * CARRY
        const lower = upper + na * CARRY
        const q = a * CARRY
        for (let c = 0; c < CARRY; c++) line[q + c] = now[upper + c]! + (now[lower + c]! - now[upper + c]!) * fy
      }

      // Where this row's blocks read the tile: the first block's place along and across the cloud's line.
      const along0 = ((col0 + 1) * DETAIL_LIE.cos + (row0 + rowTop + 1) * DETAIL_LIE.sin) / (DETAIL.cells * DETAIL.stretch) - 0.5
      const across0 = ((row0 + rowTop + 1) * DETAIL_LIE.cos - (col0 + 1) * DETAIL_LIE.sin) / DETAIL.cells - 0.5

      // The middle of this row's first block on screen, CSS px, and the step to the next.
      const midU = col0 + 1
      const midV = row0 + rowTop + 1
      const startX = (midU * cos - midV * sin) * css
      const startY = (midU * sin + midV * cos) * css
      const stepX = BLOCK * cos * css
      const stepY = BLOCK * sin * css

      for (let i = first; i < last; i++) {
        const q = (i >> 2) * CARRY
        const fx = ((i & 3) * BLOCK + 1) / STEP
        let red = line[q]! + (line[q + CARRY]! - line[q]!) * fx
        let green = line[q + 1]! + (line[q + CARRY + 1]! - line[q + 1]!) * fx
        let blue = line[q + 2]! + (line[q + CARRY + 2]! - line[q + 2]!) * fx
        const open = line[q + 3]! + (line[q + CARRY + 3]! - line[q + 3]!) * fx

        if (swingScale > 0 && red + green + blue > 0) {
          const keeps = line[q + 4]! + (line[q + CARRY + 4]! - line[q + 4]!) * fx
          const tileX = along0 + i * alongStep
          const tileY = across0 + i * acrossStep
          const xa = tileX + flowA
          const xA = Math.floor(xa)
          const fxA = xa - xA
          const yA = Math.floor(tileY)
          const fyA = tileY - yA
          const a0 = xA & mask
          const a1 = (xA + 1) & mask
          const rowA0 = (yA & mask) * size
          const rowA1 = ((yA + 1) & mask) * size
          const topA = tile[rowA0 + a0]! + (tile[rowA0 + a1]! - tile[rowA0 + a0]!) * fxA
          const lowA = tile[rowA1 + a0]! + (tile[rowA1 + a1]! - tile[rowA1 + a0]!) * fxA
          const xb = (tileX + 0.5) * finer - 0.5 + flowB
          const yb = (tileY + 0.5) * finer - 0.5
          const xB = Math.floor(xb)
          const fxB = xb - xB
          const yB = Math.floor(yb)
          const fyB = yb - yB
          const b0 = xB & mask
          const b1 = (xB + 1) & mask
          const rowB0 = (yB & mask) * size
          const rowB1 = ((yB + 1) & mask) * size
          const topB = tile[rowB0 + b0]! + (tile[rowB0 + b1]! - tile[rowB0 + b0]!) * fxB
          const lowB = tile[rowB1 + b0]! + (tile[rowB1 + b1]! - tile[rowB1 + b0]!) * fxB
          const swing = (topA + (lowA - topA) * fyA + second * (topB + (lowB - topB) * fyB) - half) * swingScale * keeps
          // Moved as weathered() moves light (detail.ts).
          red = pushLight(red, swing * gainRed)
          green = pushLight(green, swing * gainGreen)
          blue = pushLight(blue, swing * gainBlue)
        }
        const blueAt = blue * BLUE_GAIN

        // How far this block is into the reveal's order, before each cell's own grit.
        const order = hiding ? Math.hypot(startX + i * stepX - hideX, startY + i * stepY - hideY) * hideScale : 0

        const colLeft = i * BLOCK
        for (let dy = 0; dy < BLOCK; dy++) {
          const row = rowTop + dy
          const matrixRow = (row & 7) << 3
          for (let dx = 0; dx < BLOCK; dx++) {
            const col = colLeft + dx
            const k = row * across + col
            if (hiding) {
              const hidden = order + grit![k]! * (0.18 / 255) >= level
              shown![k] = hidden ? 0 : 1
              if (hidden) {
                const ink = sky[k]!
                words[k] = ink === GROUND || (open < 1 && cellHash(col0 + col, row0 + row, 13) >= open) ? ground : ink === PALE && beat && starDims(col0 + col, row0 + row, time) ? DUST_WORD : WORDS[ink]!
                continue
              }
            }
            const m = matrixRow | (col & 7)
            const tail = IN_TAIL[m] ? tailThreshold(col0 + col, row0 + row) : -1
            const threshold = tail < 0 ? THRESHOLD[m]! : tail
            let step = Math.floor(blueAt + (tail < 0 ? BLUE_LEAN[m]! : BLUE_SPREAD * (0.5 - tail) + 0.5 - BLUE_BIAS))
            step = step < 0 ? 0 : step > BLUE_STEPS ? BLUE_STEPS : step
            const state = (red > threshold ? 8 : 0) + (green > threshold ? 4 : 0) + step
            if (state > 0) {
              words[k] = STATE_WORD[state]!
              continue
            }
            // Empty sky: its stars, which go out toward a page's floor, and the stars beat.
            const ink = sky[k]!
            words[k] = ink === GROUND || (open < 1 && cellHash(col0 + col, row0 + row, 13) >= open) ? ground : ink === PALE && beat && starDims(col0 + col, row0 + row, time) ? DUST_WORD : WORDS[ink]!
          }
        }
      }
    }
  }

  /** The canvas's pixels as last drawn, rows from the bottom up (FieldRenderer's read). */
  read(done: (pixels: Uint8Array, geometry: FieldGeometry) => void): void {
    const { geometry } = this
    if (!geometry) return
    done(bottomUp(this.ctx.getImageData(0, 0, geometry.pixelWidth, geometry.pixelHeight)), geometry)
  }

  destroy(): void {
    this.onDestroy?.()
  }
}

/** An ImageData's pixels with its rows turned bottom up, as WebGL reads them. */
export function bottomUp(image: ImageData): Uint8Array {
  const { width, height, data } = image
  const out = new Uint8Array(width * height * 4)
  const row = width * 4
  for (let y = 0; y < height; y++) out.set(data.subarray(y * row, y * row + row), (height - 1 - y) * row)
  return out
}
