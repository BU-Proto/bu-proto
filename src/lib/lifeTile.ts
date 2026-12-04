// A way in's game of life, drawn in the field's glyphs straight on the page: no tile, no edge. Its
// board is just the word's: a cell of margin round it, seven cells for the word (so the word stands
// exactly as tall as the rows' names, where the open row's name was) and two below it, fading out.
// The game runs a few cells deeper and wider than it shows, out of sight, so what the word turns
// into goes on past the board's edges rather than piling up against them. Over and over: the cells
// sweep in from the left and spell the word, and a light runs across it; the word holds; then it
// comes alive and goes the way of the rules, and it's spelled again over its own trail. A living
// cell is a pair of dense glyphs in the way's colour, born white-hot; a dead one thins through
// lighter glyphs as it fades. The pointer leaves a light where it passes, which fades out on its
// own in half a second or so, the game untouched. Pure drawing: WaysIn.tsx runs it.

import { FROST, GLYPH_HUES, drawAtlas, drawSprite, glyphOf, type Atlas } from './glyphAtlas'

export type LifeStage = 'start' | 'build' | 'launch'

export interface LifeTile {
  resize(): void
  /** Runs the board on to `now` (ms) and draws it if anything changed. */
  frame(now: number): void
  /** Back to the word, from a clear board. */
  restart(): void
  /** Lights the cell under (x, y), CSS px from the canvas's top left, and a neighbour or two, for a moment. */
  paint(x: number, y: number): void
}

/** Cells shown down the board unless the page says otherwise: a cell of margin, seven for the word, two below. */
const ROWS = 10
/** Rows and columns the game runs below and beside what's shown. */
const BELOW = 3
const BESIDE = 4
/** Where the word starts: a cell in from the top and the left. */
const WORD_AT = 1
/** The board moves on a generation this often. */
const TICK_MS = 120
/** While the word is still sweeping in, it moves on this often instead, so the word is there in about half a second. */
const SWEEP_MS = 36
/** How quickly a trail fades, each tick. */
const FADE = 0.74
/** About how long the pointer's light takes to fade out, in ms. */
const SPARK_MS = 480
/** Ticks for each beat: the word (sweep and light), the word held, the word let go. */
const WORD_TICKS = 40
const HOLD_TICKS = 70
const RELEASE_TICKS = 26
const HUE: Record<LifeStage, number> = {
  start: GLYPH_HUES.indexOf('sky'),
  build: GLYPH_HUES.indexOf('iris'),
  launch: GLYPH_HUES.indexOf('rose'),
}
const WORD: Record<LifeStage, string> = { start: 'Start', build: 'Build', launch: 'Launch' }

/** Cells across a way's board: its word, six to a letter, and a cell of margin either side. */
export const boardCols = (stage: LifeStage) => WORD_AT + WORD[stage].length * 6

/** Five by seven letters, just the ones the three words need. */
const FONT: Record<string, readonly string[]> = {
  S: [' ####', '#    ', '#    ', ' ### ', '    #', '    #', '#### '],
  B: ['#### ', '#   #', '#   #', '#### ', '#   #', '#   #', '#### '],
  L: ['#    ', '#    ', '#    ', '#    ', '#    ', '#    ', '#####'],
  t: ['  #  ', '  #  ', '#####', '  #  ', '  #  ', '  #  ', '   ##'],
  a: ['     ', '     ', ' ### ', '    #', ' ####', '#   #', ' ####'],
  r: ['     ', '     ', '# ## ', '##  #', '#    ', '#    ', '#    '],
  u: ['     ', '     ', '#   #', '#   #', '#   #', '#  ##', ' ## #'],
  i: ['  #  ', '     ', ' ##  ', '  #  ', '  #  ', '  #  ', ' ### '],
  l: [' ##  ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  d: ['    #', '    #', ' ####', '#   #', '#   #', '#   #', ' ####'],
  n: ['     ', '     ', '# ## ', '##  #', '#   #', '#   #', '#   #'],
  c: ['     ', '     ', ' ### ', '#    ', '#    ', '#   #', ' ### '],
  h: ['#    ', '#    ', '# ## ', '##  #', '#   #', '#   #', '#   #'],
}

/** The word's cells on the board: [its own column, x, y], a cell in from the top and the left. */
function spelled(text: string) {
  const cells: [number, number, number][] = []
  ;[...text].forEach((letter, index) => {
    FONT[letter]?.forEach((row, y) => {
      for (let x = 0; x < 5; x++) if (row[x] === '#') cells.push([index * 6 + x, WORD_AT + index * 6 + x, WORD_AT + y])
    })
  })
  return cells
}

export function createLifeTile(canvas: HTMLCanvasElement, options: { stage: LifeStage; still: boolean }): LifeTile | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { stage, still } = options
  const hue = HUE[stage]
  const text = WORD[stage]
  const word = spelled(text)
  /** cols, rows: what the game runs in; shownCols, shown: what's on the canvas, at its top left. */
  const size = { width: 0, height: 0, dpr: 1, cell: 0, cols: 0, rows: 0, shownCols: boardCols(stage), shown: ROWS }
  let atlas: Atlas | null = null
  const sprites: number[] = []
  const state = {
    live: new Uint8Array(0),
    age: new Uint8Array(0),
    ghost: new Float32Array(0),
    /** The word, held still over the board (not under the rules) while it's spelled and holds. */
    held: new Uint8Array(0),
    heldAge: new Uint8Array(0),
    /** The pointer's light on each cell, 1 where it's just passed, fading by the frame. */
    spark: new Float32Array(0),
    sparking: false,
    sparkAt: 0,
    phase: 'word' as 'word' | 'hold' | 'release',
    t: 0,
    wave: -10,
    last: 0,
    due: 0,
    dirty: true,
  }

  const count = () => size.cols * size.rows
  const index = (x: number, y: number) => (x < 0 || y < 0 || x >= size.cols || y >= size.rows ? -1 : y * size.cols + x)

  /** A clear board, keeping the trail if asked. */
  function clear(keepTrail: boolean) {
    const n = count()
    const ghost = keepTrail && state.ghost.length === n ? state.ghost : new Float32Array(n)
    if (keepTrail && state.live.length === n) for (let i = 0; i < n; i++) if (state.live[i]) ghost[i] = 1
    state.live = new Uint8Array(n)
    state.age = new Uint8Array(n)
    state.ghost = ghost
    if (state.spark.length !== n) state.spark = new Float32Array(n)
  }

  /** The pointer's light, fading with the time since the last frame. */
  function fadeSparks(now: number) {
    const keep = Math.exp(((state.sparkAt - now) * 3) / SPARK_MS)
    let any = false
    const { spark } = state
    for (let i = 0; i < spark.length; i++) {
      if (!spark[i]) continue
      spark[i]! *= keep
      if (spark[i]! < 0.03) spark[i] = 0
      else any = true
    }
    state.sparking = any
    state.dirty = true
  }

  /** Time passing with no rules applied: the living and the held word get older, the trail fades. */
  function rest() {
    const { live, age, ghost, held, heldAge } = state
    for (let i = 0; i < live.length; i++) {
      if (held[i] && heldAge[i]! < 60) heldAge[i]!++
      if (live[i]) {
        if (age[i]! < 60) age[i]!++
      } else {
        ghost[i]! *= FADE
        if (ghost[i]! < 0.05) ghost[i] = 0
      }
    }
  }

  /** One generation by Conway's rules: born on three neighbours, kept on two or three. */
  function step() {
    const { cols, rows } = size
    const { live, age, ghost } = state
    const next = new Uint8Array(cols * rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let n = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue
            const nx = x + dx
            const ny = y + dy
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
            n += live[ny * cols + nx]!
          }
        }
        const i = y * cols + x
        next[i] = n === 3 || (live[i] && n === 2) ? 1 : 0
      }
    }
    for (let i = 0; i < next.length; i++) {
      if (next[i]) {
        age[i] = live[i] ? Math.min(60, age[i]! + 1) : 0
        ghost[i] = 0
      } else if (live[i]) ghost[i] = 1
      else {
        ghost[i]! *= FADE
        if (ghost[i]! < 0.05) ghost[i] = 0
      }
    }
    state.live = next
  }

  /** The word: swept in over the trail of whatever was on the board. */
  function spell() {
    clear(true)
    state.held = new Uint8Array(count())
    state.heldAge = new Uint8Array(count())
    state.phase = 'word'
    state.t = 0
    state.wave = -10
  }

  /** The word let go: its cells join the board, under the rules like the rest. */
  function release() {
    for (let i = 0; i < state.held.length; i++) {
      if (!state.held[i]) continue
      state.live[i] = 1
      state.age[i] = 30
      state.ghost[i] = 0
    }
    state.held = new Uint8Array(count())
    state.phase = 'release'
    state.t = 0
  }

  function tick() {
    state.t++
    if (state.phase === 'word') {
      for (const [column, x, y] of word) {
        const i = index(x, y)
        if (i >= 0 && column <= state.t * 2 && !state.held[i]) {
          state.held[i] = 1
          state.heldAge[i] = 0
        }
      }
      rest()
      const whole = Math.ceil((text.length * 6) / 2)
      if (state.t > whole + 2) state.wave = (state.t - whole - 2) * 1.6
      if (state.t > WORD_TICKS) {
        state.phase = 'hold'
        state.t = 0
      }
      return
    }
    if (state.phase === 'hold') {
      rest()
      if (state.t > HOLD_TICKS) release()
      return
    }
    step()
    if (state.t > RELEASE_TICKS) spell()
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.min(2, window.devicePixelRatio || 1)
    const shown = Number.parseInt(getComputedStyle(canvas).getPropertyValue('--board-rows'), 10) || ROWS
    size.cell = height / shown
    const resized = shown !== size.shown || !size.rows
    size.shown = shown
    size.rows = shown + BELOW
    size.cols = size.shownCols + BESIDE
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${(size.cell * 0.95).toFixed(1)}px ${family}`, size.cell, size.cell, size.dpr, Math.max(3, size.cell * 0.5))
    if (resized || state.live.length !== count()) begin()
    state.dirty = true
    draw()
  }

  /** From a clear board: the word coming in, or (without motion) simply there. */
  function begin() {
    clear(false)
    spell()
    if (still) {
      for (const [, x, y] of word) {
        const i = index(x, y)
        if (i >= 0) state.held[i] = 1
      }
      state.heldAge.fill(60)
    }
  }

  function draw() {
    if (!atlas || !size.cell) return
    const { cell, cols, dpr, shownCols, shown } = size
    const { live, age, ghost, held, heldAge, spark } = state
    sprites.length = 0
    const half = cell * 0.22
    for (let row = 0; row < shown; row++) {
      for (let column = 0; column < shownCols; column++) {
        const i = row * cols + column
        if (i >= live.length) break
        const x = (column + 0.5) * cell
        const y = (row + 0.5) * cell
        if (live[i] || held[i]) {
          const born = held[i] ? heldAge[i] === 0 : age[i] === 0
          const lit = born || (held[i] && state.phase === 'word' && state.wave > -5 && Math.abs(column - WORD_AT - state.wave) < 1.6)
          // Two dense glyphs side by side fill the cell, so a word reads solid, as the field does
          // where it's thickest; a newborn is the densest of all, and white-hot, as is a cell the
          // pointer has just passed.
          const glyph = glyphOf(born ? 1 : 0.94)
          const glow = Math.max(lit ? 0.9 : 0.4, spark[i]! * 0.9)
          const white = Math.max(lit ? 0.75 : 0, spark[i]! * 0.8)
          sprites.push(glyph, x - half, y, 1, glow, white)
          sprites.push(glyph, x + half, y, 1, glow, white)
        } else if (ghost[i] || spark[i]) {
          const g = Math.max(ghost[i]!, spark[i]!)
          sprites.push(glyphOf(0.25 + 0.45 * g), x, y, 0.15 + 0.5 * g, spark[i]! * 0.5, spark[i]! * 0.5)
        }
      }
    }
    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalAlpha = 1
    context!.clearRect(0, 0, canvas.width, canvas.height)
    for (let i = 0; i < sprites.length; i += 6) {
      if (sprites[i + 4]! > 0.02) drawSprite(context!, atlas, dpr, hue, true, sprites[i]!, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 4]!)
    }
    for (let i = 0; i < sprites.length; i += 6) drawSprite(context!, atlas, dpr, hue, false, sprites[i]!, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 3]!)
    for (let i = 0; i < sprites.length; i += 6) {
      if (sprites[i + 5]! > 0.02) drawSprite(context!, atlas, dpr, FROST, false, sprites[i]!, sprites[i + 1]!, sprites[i + 2]!, sprites[i + 5]!)
    }
    context!.globalAlpha = 1
    state.dirty = false
  }

  return {
    resize,
    frame(now) {
      if (!size.width) resize()
      if (still) {
        if (state.dirty) draw()
        return
      }
      if (state.sparking) fadeSparks(now)
      state.sparkAt = now
      // A long gap (the row was shut, or away) doesn't replay; it picks up where it was.
      if (!state.last || now - state.last > 1000) state.due = now
      state.last = now
      let ticked = false
      while (now >= state.due) {
        tick()
        // Two columns a tick: quick until the whole word is in, then the board's own pace.
        state.due += state.phase === 'word' && state.t * 2 < text.length * 6 ? SWEEP_MS : TICK_MS
        ticked = true
      }
      if (ticked || state.dirty) draw()
    },
    restart() {
      if (!size.cols) return
      begin()
      state.due = 0
      state.last = 0
      state.dirty = true
    },
    paint(x, y) {
      if (!size.cell || still) return
      const column = Math.floor(x / size.cell)
      const row = Math.floor(y / size.cell)
      const light = (cx: number, cy: number, amount: number) => {
        if (cx < 0 || cy < 0 || cx >= size.shownCols || cy >= size.shown) return
        const i = cy * size.cols + cx
        state.spark[i] = Math.max(state.spark[i]!, amount)
      }
      light(column, row, 1)
      light(column + (Math.random() < 0.5 ? 1 : -1), row, 0.5 + Math.random() * 0.4)
      light(column, row + (Math.random() < 0.5 ? 1 : -1), 0.5 + Math.random() * 0.4)
      state.sparking = true
      state.dirty = true
    },
  }
}
