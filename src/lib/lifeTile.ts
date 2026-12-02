// A way in's game of life, drawn in the field's glyphs straight on the page: no tile, no edge (the
// canvas fades out at its foot). Its board shows 10 cells down (or as many as the page says, in
// --board-rows): a cell of margin, seven for the word (so the word stands exactly as tall as the
// rows' names, where the open row's name was) and two below. The game runs three rows deeper than
// it shows, out of sight, which gives the glider gun the twelve rows it needs and lets what falls
// off the foot go on falling. It tells the stage over and over, in three beats. The word: the cells sweep in
// from the left and spell it, and a light runs across it. The story: with the word held still,
// the stage plays out by the rules in the space beside and below it. Start: five cells (the
// R-pentomino) grow into a sprawl right of the word (under it, on a narrow board). Build: Gosper's
// glider gun is put together cell by cell beside the word, then switched on, firing gliders down
// under it; on a board too narrow for the gun, it's the figure eight, a smaller machine that spins. Launch: a fleet of
// spaceships (Conway's own name for them) flies up through the board, round and round. Then the
// word itself comes alive and goes the way of the rules, and it begins again. A living cell is a
// pair of dense glyphs in the way's colour, born white-hot; a dead one thins through lighter
// glyphs as it fades. The pointer brings cells to life where it passes. Pure drawing: WaysIn.tsx
// runs it.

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

/** Cells shown down the board unless the page says otherwise: a cell of margin, seven for the word, two below. */
const ROWS = 10
/** Rows the game runs below what's shown. */
const BELOW = 3
/** Where the word starts: a cell in from the top and the left. */
const WORD_AT = 1
/** The board moves on a generation this often. */
const TICK_MS = 120
/** How quickly a trail fades, each tick. */
const FADE = 0.74
/** Ticks for each beat: the word (sweep and light), the story per stage, the word let go. */
const WORD_TICKS = 40
const STORY_TICKS: Record<LifeStage, number> = { start: 90, build: 106, launch: 84 }
const RELEASE_TICKS = 22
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
/** Gosper's glider gun, as usually drawn (36 wide, 9 high), firing down and to the right. */
const GUN: readonly Cell[] = [
  [24, 0], [22, 1], [24, 1], [12, 2], [13, 2], [20, 2], [21, 2], [34, 2], [35, 2], [11, 3], [15, 3], [20, 3],
  [21, 3], [34, 3], [35, 3], [0, 4], [1, 4], [10, 4], [16, 4], [20, 4], [21, 4], [0, 5], [1, 5], [10, 5],
  [14, 5], [16, 5], [17, 5], [22, 5], [24, 5], [10, 6], [16, 6], [24, 6], [11, 7], [15, 7], [12, 8], [13, 8],
]
/** The figure eight: a 6 × 6 oscillator that spins through ten by ten every eight generations. */
const EIGHT: readonly Cell[] = [[0, 0], [1, 0], [0, 1], [1, 1], [3, 1], [4, 2], [1, 3], [2, 4], [4, 4], [5, 4], [4, 5], [5, 5]]
/** Light, middle and heavy spaceships, as drawn heading left; turned on their side they head up. */
const SHIPS: readonly (readonly Cell[])[] = [
  [[1, 0], [4, 0], [0, 1], [0, 2], [4, 2], [0, 3], [1, 3], [2, 3], [3, 3]],
  [[3, 0], [1, 1], [5, 1], [0, 2], [0, 3], [5, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4]],
  [[3, 0], [4, 0], [1, 1], [6, 1], [0, 2], [0, 3], [6, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4]],
]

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
  /** The column just past the word's last letter. */
  const wordRight = WORD_AT + text.length * 6
  /** rows: the rows the game runs in; shown: the ones on the canvas, above the rest. */
  const size = { width: 0, height: 0, dpr: 1, cell: 0, cols: 0, rows: ROWS + BELOW, shown: ROWS }
  let atlas: Atlas | null = null
  let ground: HTMLCanvasElement | null = null
  const sprites: number[] = []
  /** The gun's cells on this board, in the order they're put together. */
  let gun: Cell[] = []
  const state = {
    wrap: true,
    live: new Uint8Array(0),
    age: new Uint8Array(0),
    ghost: new Float32Array(0),
    /** The word, held still over the board (not under the rules) while it's spelled and told. */
    held: new Uint8Array(0),
    heldAge: new Uint8Array(0),
    phase: 'word' as 'word' | 'story' | 'release',
    t: 0,
    wave: -10,
    placed: 0,
    last: 0,
    due: 0,
    dirty: true,
  }

  const count = () => size.cols * size.rows
  const index = (x: number, y: number) => (x < 0 || y < 0 || x >= size.cols || y >= size.rows ? -1 : y * size.cols + x)

  /** A clear board, keeping the trail if asked. */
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
    const i = index(x, y)
    if (i < 0) return
    if (!state.live[i]) state.age[i] = 0
    state.live[i] = 1
    state.ghost[i] = 0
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
    const { live, age, ghost, wrap, held, heldAge } = state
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
      if (held[i] && heldAge[i]! < 60) heldAge[i]!++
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

  /**
   * The machine Build puts together, beside the word: the glider gun, mirrored to fire down under
   * it, where the board has room (a run of it showed it needs twelve rows, and gets them); else the
   * figure eight, which spins in a ten-cell square.
   */
  function placeGun() {
    const { cols } = size
    if (cols - wordRight - 2 >= 37) {
      const left = cols - 38
      gun = GUN.map(([x, y]) => [left + 35 - x, WORD_AT + y] as Cell).sort((a, b) => b[0] - a[0] || a[1] - b[1])
    } else {
      const left = Math.min(wordRight + 3, cols - 8)
      gun = EIGHT.map(([x, y]) => [left + x, 3 + y] as Cell).sort((a, b) => a[0] - b[0] || a[1] - b[1])
    }
  }

  /** The word: swept in over the trail of whatever was on the board. */
  function spell() {
    clear(true, true)
    state.held = new Uint8Array(count())
    state.heldAge = new Uint8Array(count())
    state.phase = 'word'
    state.t = 0
    state.wave = -10
  }

  /** The story: the word held still, the stage set going in the space beside and below it. */
  function tell() {
    const { cols, rows } = size
    if (stage === 'start') {
      clear(false, true)
      const room = cols - wordRight
      const x = room >= 10 ? wordRight + Math.floor(room / 2) - 1 : Math.max(wordRight + 1, cols - 5)
      for (const [cx, cy] of SEED) put(x + cx, 4 + cy)
    } else if (stage === 'build') {
      clear(false, true)
      state.placed = 0
    } else {
      clear(true, true)
      // Five ships across the board, alternating light, middle and heavy, rising from out of sight
      // below and flying up and round.
      for (let k = 0; k < 5; k++) {
        const ship = SHIPS[[0, 1, 2, 1, 0][k]!]!
        const x = Math.floor(((k + 0.5) * cols) / 5) - 2
        const y = rows - 7 - (k % 2)
        for (const [cx, cy] of ship) put(x + cy, y + cx)
      }
    }
    state.phase = 'story'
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
      if (state.t > WORD_TICKS) tell()
      return
    }
    if (state.phase === 'release') {
      step()
      if (state.t > RELEASE_TICKS) spell()
      return
    }
    if (stage === 'build' && state.placed < gun.length) {
      const [x, y] = gun[state.placed]!
      put(x, y)
      state.placed++
      rest()
    } else if (stage === 'start' && state.t <= 4) rest()
    else step()
    if (state.t > STORY_TICKS[stage] + (stage === 'build' ? gun.length : 0)) release()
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
    const cols = Math.max(40, Math.floor(width / size.cell))
    const resized = cols !== size.cols || shown !== size.shown
    size.cols = cols
    size.shown = shown
    size.rows = shown + BELOW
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
      for (let y = 1; y < size.shown; y += 2) {
        for (let x = 1; x < size.cols; x += 2) drawSprite(g, atlas, size.dpr, hue, false, glyphOf(0.06), (x + 0.5) * size.cell, (y + 0.5) * size.cell, 0.14)
      }
    }
    placeGun()
    if (resized || state.live.length !== count()) begin()
    state.dirty = true
    draw()
  }

  /** From a clear board: the word coming in, or (without motion) simply there. */
  function begin() {
    clear(true, false)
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
    const { cell, cols, dpr } = size
    const { live, age, ghost, held, heldAge } = state
    sprites.length = 0
    const half = cell * 0.22
    const end = Math.min(live.length, cols * size.shown)
    for (let i = 0; i < end; i++) {
      const x = ((i % cols) + 0.5) * cell
      const y = (Math.floor(i / cols) + 0.5) * cell
      const on = live[i] || held[i]
      if (on) {
        const born = held[i] ? heldAge[i] === 0 : age[i] === 0
        const lit = born || (held[i] && state.phase === 'word' && state.wave > -5 && Math.abs((i % cols) - WORD_AT - state.wave) < 1.6)
        // Two dense glyphs side by side fill the cell, so a word reads solid, as the field does
        // where it's thickest; a newborn is the densest of all, and white-hot.
        const glyph = glyphOf(born ? 1 : 0.94)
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
      begin()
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
