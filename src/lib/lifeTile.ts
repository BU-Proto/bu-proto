// A way in's game of life, drawn in the field's glyphs straight on the page: no tile, no edge (the
// canvas fades out where it ends). Its board is 29 cells tall, so a word spelled in it, seven cells
// high, stands as tall as the rows' names, set a cell in from the top and the left so no glyph of
// it touches an edge; it spans the canvas's width. It tells the stage in two
// beats, over and over: the cells sweep in from the left and spell the word where the row's name
// was, a light runs across it, then the word is left as a fading trail and the stage plays out by
// the rules. Start: five cells (the R-pentomino) grow into a sprawl. Build: Gosper's glider gun is
// put together cell by cell, then switched on and fires. Launch: a fleet of spaceships (Conway's own
// name for them) flies up and round. A living cell is a dense glyph in the way's colour, born
// bright and white-hot; a dead one thins through lighter glyphs as it fades. The pointer brings
// cells to life where it passes. Pure drawing: WaysIn.tsx runs it.

import { FROST, GLYPH_HUES, drawAtlas, drawSprite, glyphOf, type Atlas } from './glyphAtlas'

export type LifeStage = 'start' | 'build' | 'launch'

export interface LifeTile {
  resize(): void
  /** Runs the board on to `now` (ms) and draws it if anything changed. */
  frame(now: number): void
  /** Back to the word, from a clear board. */
  restart(): void
  /** Brings the cell under (x, y), CSS px from the canvas's top left, and a neighbour or two to life. */
  paint(x: number, y: number): void
}

/** Cells down the board: a margin of one, then four words' worth (a word is seven). */
export const LIFE_ROWS = 29
/** Where the word starts: a cell in from the top and the left. */
const WORD_AT = 1
/** The board moves on a generation this often. */
const TICK_MS = 120
/** Ticks the word holds the board, sweep and light included. */
const WORD_TICKS = 44
/** How quickly a trail fades, each tick. */
const FADE = 0.74
const HUE: Record<LifeStage, number> = {
  start: GLYPH_HUES.indexOf('sky'),
  build: GLYPH_HUES.indexOf('iris'),
  launch: GLYPH_HUES.indexOf('rose'),
}
const WORD: Record<LifeStage, string> = { start: 'Start', build: 'Build', launch: 'Launch' }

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

type Cell = readonly [number, number]
/** The R-pentomino: five cells that keep growing for over a thousand generations. */
const SEED: readonly Cell[] = [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]]
/** Gosper's glider gun, as usually drawn; it's flipped on the board so its gliders fly up. */
const GUN: readonly Cell[] = [
  [24, 0], [22, 1], [24, 1], [12, 2], [13, 2], [20, 2], [21, 2], [34, 2], [35, 2], [11, 3], [15, 3], [20, 3],
  [21, 3], [34, 3], [35, 3], [0, 4], [1, 4], [10, 4], [16, 4], [20, 4], [21, 4], [0, 5], [1, 5], [10, 5],
  [14, 5], [16, 5], [17, 5], [22, 5], [24, 5], [10, 6], [16, 6], [24, 6], [11, 7], [15, 7], [12, 8], [13, 8],
]
/** The gun put together from its left end. */
const ORDER = [...GUN].sort((a, b) => a[0] - b[0] || a[1] - b[1])
/** Light, middle and heavy spaceships, as drawn heading left; turned on their side they head up. */
const SHIPS: readonly (readonly Cell[])[] = [
  [[1, 0], [4, 0], [0, 1], [0, 2], [4, 2], [0, 3], [1, 3], [2, 3], [3, 3]],
  [[3, 0], [1, 1], [5, 1], [0, 2], [0, 3], [5, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4]],
  [[3, 0], [4, 0], [1, 1], [6, 1], [0, 2], [0, 3], [6, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4]],
]

/** The word's cells: [its own column, board x, board y], from the board's top left. */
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
  const word = spelled(WORD[stage])
  const size = { width: 0, height: 0, dpr: 1, cell: 0, cols: 0, rows: LIFE_ROWS }
  let atlas: Atlas | null = null
  let ground: HTMLCanvasElement | null = null
  const sprites: number[] = []
  const state = {
    wrap: true,
    live: new Uint8Array(0),
    age: new Uint8Array(0),
    ghost: new Float32Array(0),
    phase: 'word' as 'word' | 'story',
    t: 0,
    wave: -10,
    placed: 0,
    run: 0,
    last: 0,
    due: 0,
    dirty: true,
  }

  const count = () => size.cols * size.rows

  /** A clear board, keeping the trail if there is one. */
  function clear(wrap: boolean, keepTrail: boolean) {
    const n = count()
    const ghost = keepTrail && state.ghost.length === n ? state.ghost : new Float32Array(n)
    if (keepTrail && state.live.length === n) for (let i = 0; i < n; i++) if (state.live[i]) ghost[i] = 1
    state.wrap = wrap
    state.live = new Uint8Array(n)
    state.age = new Uint8Array(n)
    state.ghost = ghost
  }

  function put(x: number, y: number) {
    if (x < 0 || y < 0 || x >= size.cols || y >= size.rows) return
    const i = y * size.cols + x
    if (!state.live[i]) state.age[i] = 0
    state.live[i] = 1
    state.ghost[i] = 0
  }

  /** Time passing with no rules applied: the living get older, the trail fades. */
  function rest() {
    const { live, age, ghost } = state
    for (let i = 0; i < live.length; i++) {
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
    const { live, age, ghost, wrap } = state
    const next = new Uint8Array(cols * rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let n = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue
            let nx = x + dx
            let ny = y + dy
            if (wrap) {
              nx = (nx + cols) % cols
              ny = (ny + rows) % rows
            } else if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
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

  /** The word, from a board left with only the trail of whatever was there. */
  function spell() {
    clear(true, true)
    state.phase = 'word'
    state.t = 0
    state.wave = -10
  }

  /** The stage's own life, set going over the word's trail. */
  function tell() {
    const { cols, rows } = size
    if (stage === 'start') {
      clear(true, true)
      const x = Math.floor(cols * 0.3)
      const y = Math.floor(rows * 0.55)
      for (const [cx, cy] of SEED) put(x + cx, y + cy)
    } else if (stage === 'build') {
      clear(false, true)
      state.placed = 0
      state.run = 0
    } else {
      clear(true, true)
      // Five ships across the board, low down, alternating light, middle and heavy.
      for (let k = 0; k < 5; k++) {
        const ship = SHIPS[[0, 1, 2, 1, 0][k]!]!
        const x = Math.floor(((k + 0.5) * cols) / 5) - 2
        const y = rows - 9 - (k % 2) * 7
        for (const [cx, cy] of ship) put(x + cy, y + cx)
      }
    }
    state.phase = 'story'
    state.t = 0
    state.wave = -10
  }

  function tick() {
    state.t++
    if (state.phase === 'word') {
      for (const [column, x, y] of word) if (column <= state.t * 2) put(x, y)
      rest()
      const whole = Math.ceil((WORD[stage].length * 6) / 2)
      if (state.t > whole + 2) state.wave = (state.t - whole - 2) * 1.6
      if (state.t > WORD_TICKS) tell()
      return
    }
    if (stage === 'start') {
      if (state.t > 4) step()
      else rest()
      if (state.t > 110) spell()
    } else if (stage === 'build') {
      const next = ORDER[state.placed]
      if (next) {
        put(WORD_AT + 2 + next[0], size.rows - 11 + 8 - next[1])
        state.placed++
        rest()
      } else {
        state.run++
        step()
        if (state.run > 80) spell()
      }
    } else {
      step()
      if (state.t > 95) spell()
    }
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.min(2, window.devicePixelRatio || 1)
    size.cell = height / LIFE_ROWS
    const cols = Math.max(40, Math.floor(width / size.cell))
    const resized = cols !== size.cols
    size.cols = cols
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    const family = getComputedStyle(canvas).fontFamily || 'monospace'
    atlas = drawAtlas(`${(size.cell * 0.95).toFixed(1)}px ${family}`, size.cell, size.cell, size.dpr, Math.max(3, size.cell * 0.5))
    // The empty board, drawn once: a faint dot at every fourth cell, so it reads as the field at rest.
    ground = document.createElement('canvas')
    ground.width = canvas.width
    ground.height = canvas.height
    const g = ground.getContext('2d')
    if (g && atlas) {
      for (let y = 1; y < size.rows; y += 2) {
        for (let x = 1; x < size.cols; x += 2) drawSprite(g, atlas, size.dpr, hue, false, glyphOf(0.06), (x + 0.5) * size.cell, (y + 0.5) * size.cell, 0.14)
      }
    }
    if (resized || state.live.length !== count()) {
      clear(true, false)
      if (still) {
        for (const [, x, y] of word) put(x, y)
        state.age.fill(60)
      } else spell()
    }
    state.dirty = true
    draw()
  }

  function draw() {
    if (!atlas || !size.cell) return
    const { cell, cols, dpr } = size
    const { live, age, ghost } = state
    sprites.length = 0
    for (let i = 0; i < live.length; i++) {
      const x = ((i % cols) + 0.5) * cell
      const y = (Math.floor(i / cols) + 0.5) * cell
      if (live[i]) {
        const born = age[i] === 0
        const lit = born || (state.phase === 'word' && state.wave > -5 && Math.abs((i % cols) - state.wave) < 1.6)
        // Two dense glyphs side by side fill the cell, so a word reads solid, as the field does
        // where it's thickest; a newborn is the densest of all, and white-hot.
        const glyph = glyphOf(born ? 1 : 0.94)
        const half = cell * 0.22
        sprites.push(glyph, x - half, y, 1, lit ? 0.9 : 0.4, lit ? 0.75 : 0)
        sprites.push(glyph, x + half, y, 1, lit ? 0.9 : 0.4, lit ? 0.75 : 0)
      } else if (ghost[i]) {
        const g = ghost[i]!
        sprites.push(glyphOf(0.25 + 0.45 * g), x, y, 0.15 + 0.5 * g, 0, 0)
      }
    }
    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalAlpha = 1
    context!.clearRect(0, 0, canvas.width, canvas.height)
    if (ground) context!.drawImage(ground, 0, 0)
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
      // A long gap (the row was shut, or away) doesn't replay; it picks up where it was.
      if (!state.last || now - state.last > 1000) state.due = now
      state.last = now
      let ticked = false
      while (now >= state.due) {
        tick()
        state.due += TICK_MS
        ticked = true
      }
      if (ticked || state.dirty) draw()
    },
    restart() {
      if (!size.cols) return
      clear(true, false)
      if (still) {
        for (const [, x, y] of word) put(x, y)
        state.age.fill(60)
      } else spell()
      state.due = 0
      state.last = 0
      state.dirty = true
    },
    paint(x, y) {
      if (!size.cell || still) return
      const cx = Math.floor(x / size.cell)
      const cy = Math.floor(y / size.cell)
      put(cx, cy)
      if (Math.random() < 0.6) put(cx + (Math.random() < 0.5 ? 1 : -1), cy)
      if (Math.random() < 0.6) put(cx, cy + (Math.random() < 0.5 ? 1 : -1))
      state.dirty = true
    },
  }
}
