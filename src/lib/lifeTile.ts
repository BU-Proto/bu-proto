// A way in's tile: Conway's game of life on a 40 × 25 board of rounded cells, in the way's deep
// tone on its own colour. It tells the stage in two beats, over and over: the cells sweep in and
// spell the word ("Start", "Build", "Launch") with a light running across it once it's whole, then
// the word is left as a fading trail and the stage plays out by the rules. Start: five cells (the
// R-pentomino) grow into a sprawl. Build: Gosper's glider gun is put together cell by cell, then
// switched on and fires. Launch: a fleet of spaceships (Conway's own name for them) flies up and
// round. A cell is born white and grows to size, casts a small shadow, and shrinks as it fades;
// the pointer brings cells to life where it passes. Pure drawing: WaysIn.tsx runs it.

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

const COLS = 40
const ROWS = 25
/** The board moves on a generation this often. */
const TICK_MS = 120
/** Ticks the word holds the board, sweep and light included. */
const WORD_TICKS = 44
/** How quickly a trail fades, each tick. */
const FADE = 0.74
/** Each stage's cells: the deep tone of its colour. */
const TONE: Record<LifeStage, string> = { start: '#0c3a55', build: '#251c66', launch: '#5e1a36' }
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
/** The fleet: which ship, and where on the board. */
const FLEET: readonly (readonly [number, number, number])[] = [[0, 4, 15], [1, 12, 9], [2, 20, 17], [1, 28, 6], [0, 34, 13]]

interface World {
  wrap: boolean
  live: Uint8Array
  /** Ticks since each living cell was born, up to a point. */
  age: Uint8Array
  /** How much of each dead cell's trail is left, 1 to 0. */
  ghost: Float32Array
}

const blank = (wrap: boolean, ghost?: Float32Array): World => ({
  wrap,
  live: new Uint8Array(COLS * ROWS),
  age: new Uint8Array(COLS * ROWS),
  ghost: ghost ?? new Float32Array(COLS * ROWS),
})

function put(world: World, x: number, y: number) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return
  const i = y * COLS + x
  if (!world.live[i]) world.age[i] = 0
  world.live[i] = 1
  world.ghost[i] = 0
}

/** Time passing with no rules applied: the living get older, the trail fades. */
function rest(world: World) {
  for (let i = 0; i < world.live.length; i++) {
    if (world.live[i]) {
      if (world.age[i]! < 60) world.age[i]!++
    } else {
      world.ghost[i]! *= FADE
      if (world.ghost[i]! < 0.05) world.ghost[i] = 0
    }
  }
}

/** One generation by Conway's rules: born on three neighbours, kept on two or three. */
function step(world: World) {
  const { live, age, ghost, wrap } = world
  const next = new Uint8Array(COLS * ROWS)
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      let n = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          let nx = x + dx
          let ny = y + dy
          if (wrap) {
            nx = (nx + COLS) % COLS
            ny = (ny + ROWS) % ROWS
          } else if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue
          n += live[ny * COLS + nx]!
        }
      }
      const i = y * COLS + x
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
  world.live = next
}

/** The board as it was, left only as a fading trail. */
function trail(world: World) {
  for (let i = 0; i < world.live.length; i++) if (world.live[i]) world.ghost[i] = 1
  return world.ghost
}

/** The word's cells, centred: [its own column, board x, board y], and where it starts across. */
function spelled(text: string) {
  const width = text.length * 6 - 1
  const left = Math.floor((COLS - width) / 2)
  const top = Math.floor((ROWS - 7) / 2)
  const cells: [number, number, number][] = []
  ;[...text].forEach((letter, index) => {
    FONT[letter]?.forEach((row, y) => {
      for (let x = 0; x < 5; x++) if (row[x] === '#') cells.push([index * 6 + x, left + index * 6 + x, top + y])
    })
  })
  return { cells, width, left }
}

export function createLifeTile(canvas: HTMLCanvasElement, options: { stage: LifeStage; still: boolean }): LifeTile | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const { stage, still } = options
  const tone = TONE[stage]
  const word = spelled(WORD[stage])
  const size = { width: 0, height: 0, dpr: 1, cell: 0 }
  let grid: HTMLCanvasElement | null = null
  const state = {
    world: blank(true),
    phase: 'word' as 'word' | 'story',
    t: 0,
    wave: -10,
    placed: 0,
    run: 0,
    last: 0,
    due: 0,
    dirty: true,
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    size.width = width
    size.height = height
    size.dpr = Math.min(2, window.devicePixelRatio || 1)
    size.cell = width / COLS
    canvas.width = Math.round(width * size.dpr)
    canvas.height = Math.round(height * size.dpr)
    // The empty board, drawn once: every cell a faint square in the tone.
    grid = document.createElement('canvas')
    grid.width = canvas.width
    grid.height = canvas.height
    const g = grid.getContext('2d')
    if (g) {
      g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
      g.fillStyle = tone
      g.globalAlpha = 0.07
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) square(g, x * size.cell, y * size.cell, size.cell * 0.875, size.cell)
    }
    state.dirty = true
    draw()
  }

  /** A cell's rounded square, `side` across, centred in its place on the board. */
  function square(target: CanvasRenderingContext2D, x: number, y: number, side: number, cell: number) {
    const inset = (cell - side) / 2
    const radius = Math.min(side / 2, cell * 0.19)
    target.beginPath()
    if (target.roundRect) target.roundRect(x + inset, y + inset, side, side, radius)
    else target.rect(x + inset, y + inset, side, side)
    target.fill()
  }

  /** The word, from a board left with only the trail of whatever was there. */
  function spell() {
    state.world = blank(true, trail(state.world))
    state.phase = 'word'
    state.t = 0
    state.wave = -10
  }

  /** The stage's own life, set going over the word's trail. */
  function tell() {
    const ghost = trail(state.world)
    if (stage === 'start') {
      state.world = blank(true, ghost)
      for (const [x, y] of SEED) put(state.world, 19 + x, 11 + y)
    } else if (stage === 'build') {
      state.world = blank(false, ghost)
      state.placed = 0
      state.run = 0
    } else {
      state.world = blank(true, ghost)
      for (const [kind, x, y] of FLEET) for (const [cx, cy] of SHIPS[kind]!) put(state.world, x + cy, y + cx)
    }
    state.phase = 'story'
    state.t = 0
    state.wave = -10
  }

  function tick() {
    const world = state.world
    state.t++
    if (state.phase === 'word') {
      for (const [column, x, y] of word.cells) if (column <= state.t * 2) put(world, x, y)
      rest(world)
      const whole = Math.ceil(word.width / 2)
      if (state.t > whole + 2) state.wave = (state.t - whole - 2) * 1.6
      if (state.t > WORD_TICKS) tell()
      return
    }
    if (stage === 'start') {
      if (state.t > 4) step(world)
      else rest(world)
      if (state.t > 110) spell()
    } else if (stage === 'build') {
      const next = ORDER[state.placed]
      if (next) {
        put(world, 2 + next[0], 14 + 8 - next[1])
        state.placed++
        rest(world)
      } else {
        state.run++
        step(world)
        if (state.run > 80) spell()
      }
    } else {
      step(world)
      if (state.t > 95) spell()
    }
  }

  function draw() {
    if (!size.cell) return
    const { cell, dpr } = size
    const { live, age, ghost } = state.world
    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.clearRect(0, 0, canvas.width, canvas.height)
    if (grid) context!.drawImage(grid, 0, 0)
    context!.setTransform(dpr, 0, 0, dpr, 0, 0)
    const full = cell * 0.875
    // The trail first, under everything: cells shrinking as they fade.
    context!.fillStyle = tone
    for (let i = 0; i < ghost.length; i++) {
      const g = ghost[i]!
      if (live[i] || !g) continue
      context!.globalAlpha = g * 0.34
      square(context!, (i % COLS) * cell, Math.floor(i / COLS) * cell, full * (0.35 + 0.65 * g), cell)
    }
    // Then the living: a small shadow each, the cell over it, born white and growing to size.
    const lift = cell * 0.12
    context!.globalAlpha = 0.22
    for (let i = 0; i < live.length; i++) {
      if (!live[i]) continue
      const side = full * Math.min(1, 0.45 + age[i]! * 0.28)
      square(context!, (i % COLS) * cell + lift * 0.6, Math.floor(i / COLS) * cell + lift, side, cell)
    }
    context!.globalAlpha = 1
    for (let i = 0; i < live.length; i++) {
      if (!live[i]) continue
      const x = i % COLS
      const lit = age[i] === 0 || (state.phase === 'word' && state.wave > -5 && Math.abs(x - word.left - state.wave) < 1.6)
      context!.fillStyle = lit ? '#ffffff' : tone
      square(context!, x * cell, Math.floor(i / COLS) * cell, full * Math.min(1, 0.45 + age[i]! * 0.28), cell)
    }
    state.dirty = false
  }

  // Without motion the word is simply there, whole.
  if (still) {
    for (const [, x, y] of word.cells) put(state.world, x, y)
    state.world.age.fill(60)
  }

  return {
    resize,
    frame(now) {
      if (still) {
        if (state.dirty) draw()
        return
      }
      if (!size.width) resize()
      // A long gap (the tile was away) doesn't replay; it picks up where it was.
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
      state.world = blank(true)
      if (still) {
        for (const [, x, y] of word.cells) put(state.world, x, y)
        state.world.age.fill(60)
      } else spell()
      state.due = 0
      state.last = 0
      state.dirty = true
    },
    paint(x, y) {
      if (!size.cell || still) return
      const cx = Math.floor(x / size.cell)
      const cy = Math.floor(y / size.cell)
      put(state.world, cx, cy)
      if (Math.random() < 0.6) put(state.world, cx + (Math.random() < 0.5 ? 1 : -1), cy)
      if (Math.random() < 0.6) put(state.world, cx, cy + (Math.random() < 0.5 ? 1 : -1))
      state.dirty = true
    },
  }
}
