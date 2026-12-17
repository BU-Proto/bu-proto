import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Sense } from '../content/about'
import { cellHash, INK_HEX } from '../dither-field/dither'
import { pageScrollTop } from '../lib/smoothScroll'
import { reducedMotion, useInView } from '../lib/useInView'
import styles from './ProtoDefinition.module.css'

/**
 * The hold, in screens of scroll: the headword gathers and rests, then each sense's word forms
 * out of the one before it and rests while the sense is read.
 */
const GATHER = 0.55
const REST = 0.15
const MORPH = 0.26
const READ = 0.26
/** How far into a word's forming its sense comes up under it. */
const SAY_AT = 0.5

/** How late a cell may set off, as a share of a move, and how long each then takes. */
const LATEST = 0.42
const TRAVEL = 1 - LATEST
/** A cell's side: this share of the stage's width, within these CSS px. */
const CELL = { share: 1 / 230, min: 4, max: 9 } as const
/** Where a word stands on the stage and how much of it it may take: the headword alone in the
    middle, a sense's word higher, over its sense. Shares of the stage's width and height. */
const HEADWORD = { wide: 0.78, tall: 0.46, middle: 0.47 } as const
const SENSE_WORD = { wide: 0.96, tall: 0.3, middle: 0.34 } as const
/** The cursor after a word, as on the site's name: its width, its height and its gap, in ems. */
const CURSOR = { wide: 0.46, tall: 0.085, gap: 0.07 } as const
/** Stars that never join a word, per 10,000 cells of sky. */
const STARS = 26
/** How far a cell's path bows on its way, as a share of the stage's height: gathering, and between words. */
const BOW = { gather: 0.5, morph: 0.16 } as const

/** The inks cells travel in. Landed, a cell is white, or its sense's colour past the word's stem. */
const TRAVEL_INKS = [INK_HEX.cyan, INK_HEX.royal, INK_HEX.red, INK_HEX.yellow, INK_HEX.white] as const
const WHITE = TRAVEL_INKS.length
const HUE_INK = { sky: '#2cdaf5', iris: '#8fa5ff', rose: '#ff6b5e' } as const
const HUES = ['sky', 'iris', 'rose'] as const
/** Every colour a cell can be, by number: the travel inks, white, then the hues. */
const PALETTE = [...TRAVEL_INKS, INK_HEX.white, ...HUES.map((hue) => HUE_INK[hue])]
const hueInk = (hue: Sense['hue']) => (hue ? WHITE + 1 + HUES.indexOf(hue) : WHITE)

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/** What to spell: a word, where its stem ends (the rest takes `ink`), and whether a cursor follows. */
interface Spelling {
  word: string
  stem: number
  ink: number
  cursor: boolean
  place: { wide: number; tall: number; middle: number }
}

/** A word set in cells, left to right: each cell's place and its landed colour. */
interface Setting {
  cols: Int16Array
  rows: Int16Array
  inks: Uint8Array
  count: number
  /** The cursor's cells, as a box, and its colour. */
  cursor: { col: number; row: number; cols: number; rows: number; ink: number } | null
}

function setWord(spelling: Spelling, cols: number, rows: number): Setting | null {
  const plate = document.createElement('canvas')
  plate.width = cols
  plate.height = rows
  const ink = plate.getContext('2d', { willReadFrequently: true })
  if (!ink) return null
  const { word, place } = spelling
  // The print's headline face, heavy, as wide and as tall as its place allows.
  const face = (px: number) => `700 ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  ink.font = face(100)
  const after = spelling.cursor ? CURSOR.gap + CURSOR.wide : 0
  const perEm = ink.measureText(word).width / 100 + after
  const em = Math.min((cols * place.wide) / perEm, (rows * place.tall) / 0.95)
  ink.font = face(em)
  ink.textBaseline = 'alphabetic'
  const wide = ink.measureText(word).width
  const left = (cols - (wide + after * em)) / 2
  // Its x-height sits on its middle: the baseline a little under it.
  const baseline = rows * place.middle + em * 0.27
  const stemEnd = left + ink.measureText(word.slice(0, spelling.stem)).width
  ink.fillStyle = '#fff'
  ink.fillText(word, left, baseline)

  const dots = ink.getImageData(0, 0, cols, rows).data
  const at: number[] = []
  // A column at a time, so cell k of one word is near cell k of the next: what's on the left
  // stays on the left as one word turns into another.
  for (let col = 0; col < cols; col++) for (let row = 0; row < rows; row++) if (dots[(row * cols + col) * 4 + 3]! >= 120) at.push(col, row)
  const count = at.length / 2
  if (count === 0) return null
  const setting: Setting = { cols: new Int16Array(count), rows: new Int16Array(count), inks: new Uint8Array(count), count, cursor: null }
  for (let k = 0; k < count; k++) {
    setting.cols[k] = at[k * 2]!
    setting.rows[k] = at[k * 2 + 1]!
    setting.inks[k] = at[k * 2]! >= stemEnd - 0.5 ? spelling.ink : WHITE
  }
  if (spelling.cursor) {
    setting.cursor = {
      col: Math.round(left + wide + CURSOR.gap * em),
      row: Math.round(baseline - CURSOR.tall * em),
      cols: Math.max(2, Math.round(CURSOR.wide * em)),
      rows: Math.max(1, Math.round(CURSOR.tall * em)),
      ink: spelling.ink,
    }
  }
  return setting
}

/** The stage's cells: every word set, and a pool of motes, each with a place in the sky and its own timing. */
interface Sky {
  cell: number
  cols: number
  rows: number
  words: Setting[]
  count: number
  skyCol: Int16Array
  skyRow: Int16Array
  delay: Float32Array
  bow: Float32Array
  ink: Uint8Array
  /** Each mote's colour this frame, so the colours are set a few times a frame and not once a mote. */
  shade: Uint8Array
  x: Float32Array
  y: Float32Array
  stars: { col: number; row: number; beat: number }[]
}

function layOut(spellings: readonly Spelling[], width: number, height: number): Sky | null {
  const cell = Math.min(CELL.max, Math.max(CELL.min, Math.round(width * CELL.share)))
  const cols = Math.floor(width / cell)
  const rows = Math.floor(height / cell)
  if (cols < 20 || rows < 12) return null
  const words: Setting[] = []
  for (const spelling of spellings) {
    const setting = setWord(spelling, cols, rows)
    if (!setting) return null
    words.push(setting)
  }
  // As many motes as the fullest word has cells; in a smaller word some share a cell.
  const count = Math.max(...words.map((word) => word.count))
  const sky: Sky = {
    cell,
    cols,
    rows,
    words,
    count,
    skyCol: new Int16Array(count),
    skyRow: new Int16Array(count),
    delay: new Float32Array(count),
    bow: new Float32Array(count),
    ink: new Uint8Array(count),
    shade: new Uint8Array(count),
    x: new Float32Array(count),
    y: new Float32Array(count),
    stars: Array.from({ length: Math.round((cols * rows * STARS) / 10000) }, (_, k) => ({
      col: Math.floor(cellHash(k, 7, 6) * cols),
      row: Math.floor(cellHash(k, 11, 6) * rows),
      beat: cellHash(k, 13, 6),
    })),
  }
  for (let k = 0; k < count; k++) {
    sky.skyCol[k] = Math.floor(cellHash(k, 1, 1) * cols)
    sky.skyRow[k] = Math.floor(cellHash(k, 2, 2) * rows)
    // The left sets off first, loosely, so a word is written as much as gathered.
    sky.delay[k] = LATEST * (0.6 * (k / count) + 0.4 * cellHash(k, 3, 3))
    sky.bow[k] = cellHash(k, 5, 5) - 0.5
    sky.ink[k] = Math.floor(cellHash(k, 4, 4) * TRAVEL_INKS.length)
  }
  return sky
}

/** Where the scroll has the entry: the word forming (from the one before it, or from the sky), how far, and what's said under it. */
interface Moment {
  /** The word forming or formed (0 is the headword), and the one it forms out of (-1 is the sky). */
  to: number
  from: number
  formed: number
  /** The sense said under it, -1 for how the headword is said, or null for nothing yet. */
  said: number | null
}

function momentAt(screens: number, senses: number): Moment {
  if (screens < GATHER + REST) {
    const formed = clamp01(screens / GATHER)
    return { from: -1, to: 0, formed, said: formed >= 1 ? -1 : null }
  }
  const past = screens - GATHER - REST
  const sense = Math.min(senses - 1, Math.floor(past / (MORPH + READ)))
  const formed = clamp01((past - sense * (MORPH + READ)) / MORPH)
  return { from: sense, to: sense + 1, formed, said: formed >= SAY_AT ? sense : null }
}

interface ProtoDefinitionProps {
  title: string
  word: string
  say: string
  kind: string
  senses: readonly Sense[]
}

/**
 * What the name means, as a dictionary's entry held on screen, a sense to a screen. The headword
 * isn't set: it gathers. A sky of loose cells, in the print's inks, draws itself together into
 * "proto" as the page scrolls into the hold, each cell turning white as it lands, the site's
 * cursor blinking after it. Then, a sense at a time, the same cells come apart and form that
 * sense's word (prōtos, prototype, protostar, Proto), the part past the stem in the sense's colour,
 * and the sense is said large under it. All of it follows the scroll, so it runs backward too. The
 * words are drawn in the print's square cells on a canvas; the real words are there for screen
 * readers. Under reduced motion nothing is held: the headword is simply there, gathered, and the
 * senses are set under it, each under its word.
 */
export function ProtoDefinition({ title, word, say, kind, senses }: ProtoDefinitionProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [stageRef, inView] = useInView<HTMLDivElement>('0px', 0, true)
  const [still] = useState(() => typeof window === 'undefined' || reducedMotion())
  const [said, setSaid] = useState<number | null>(null)
  const hold = GATHER + REST + senses.length * (MORPH + READ)

  useEffect(() => {
    const section = sectionRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!section || !canvas || !context) return
    const spellings: Spelling[] = [
      { word, stem: word.length, ink: WHITE, cursor: true, place: HEADWORD },
      ...senses.map((sense) => ({
        word: sense.word,
        // Past "proto", where the word begins with it: the part the sense adds.
        stem: sense.word.toLowerCase().startsWith(word) ? word.length : sense.word.length,
        ink: hueInk(sense.hue),
        cursor: Boolean(sense.cursor),
        place: SENSE_WORD,
      })),
    ]
    const state: { sky: Sky | null; top: number; vh: number; stale: boolean; frame: number; said: number | null } = { sky: null, top: 0, vh: 0, stale: true, frame: 0, said: null }

    const size = () => {
      const box = canvas.getBoundingClientRect()
      const density = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(box.width * density)
      canvas.height = Math.round(box.height * density)
      context.setTransform(density, 0, 0, density, 0, 0)
      state.sky = layOut(still ? spellings.slice(0, 1) : spellings, box.width, box.height)
      state.stale = true
    }

    const draw = (now: number) => {
      const sky = state.sky
      if (!sky) return
      if (state.stale) {
        state.top = section.getBoundingClientRect().top + window.scrollY
        state.vh = window.innerHeight
        state.stale = false
      }
      const moment = still ? { from: -1, to: 0, formed: 1, said: null } : momentAt((pageScrollTop() - state.top) / state.vh, senses.length)
      if (moment.said !== state.said) setSaid((state.said = moment.said))

      const { cell, count, shade, x, y } = sky
      const to = sky.words[moment.to]!
      const from = moment.from < 0 ? null : sky.words[moment.from]!
      const bow = (from ? BOW.morph : BOW.gather) * sky.rows
      context.clearRect(0, 0, canvas.width, canvas.height)

      // The stars that stay stars, each on its own slow beat.
      context.fillStyle = INK_HEX.white
      for (const star of sky.stars) {
        context.globalAlpha = still ? 0.4 : 0.22 + 0.4 * (0.5 + 0.5 * Math.sin(now / 900 + star.beat * 40))
        context.fillRect(star.col * cell, star.row * cell, cell, cell)
      }
      context.globalAlpha = 1

      // Where each mote is and what colour: on its way it's in its travel ink, along a bowed path,
      // on the lattice all the way; landed, it's the word's.
      for (let k = 0; k < count; k++) {
        const t = ease(clamp01((moment.formed - sky.delay[k]!) / TRAVEL))
        const b = Math.min(to.count - 1, Math.floor((k * to.count) / count))
        const a = from ? Math.min(from.count - 1, Math.floor((k * from.count) / count)) : 0
        const fromCol = from ? from.cols[a]! : sky.skyCol[k]!
        const fromRow = from ? from.rows[a]! : sky.skyRow[k]!
        const bend = Math.sin(Math.PI * t) * sky.bow[k]! * bow
        x[k] = Math.round(fromCol + (to.cols[b]! - fromCol) * t + bend * 0.6)
        y[k] = Math.round(fromRow + (to.rows[b]! - fromRow) * t + bend)
        shade[k] = t >= 1 ? to.inks[b]! : t <= 0 && from ? from.inks[a]! : sky.ink[k]!
      }
      for (let ink = 0; ink < PALETTE.length; ink++) {
        context.fillStyle = PALETTE[ink]!
        for (let k = 0; k < count; k++) if (shade[k] === ink) context.fillRect(x[k]! * cell, y[k]! * cell, cell, cell)
      }

      // Whole: the cursor after it, blinking as a terminal's does.
      const cursor = moment.formed >= 1 ? to.cursor : null
      if (cursor && (still || Math.floor(now / 560) % 2 === 0)) {
        context.fillStyle = cursor.ink === WHITE ? HUE_INK.iris : PALETTE[cursor.ink]!
        context.fillRect(cursor.col * cell, cursor.row * cell, cursor.cols * cell, cursor.rows * cell)
      }
    }

    const sizes = new ResizeObserver(size)
    sizes.observe(canvas)
    // The page above can grow without the canvas changing size.
    const page = new ResizeObserver(() => {
      state.stale = true
    })
    page.observe(document.body)
    size()
    draw(0)

    // Only while it's on screen, and never under reduced motion, where it's drawn once.
    if (still || !inView) {
      return () => {
        sizes.disconnect()
        page.disconnect()
      }
    }
    const tick = (now: number) => {
      draw(now)
      state.frame = requestAnimationFrame(tick)
    }
    state.frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(state.frame)
      sizes.disconnect()
      page.disconnect()
    }
  }, [word, senses, still, inView])

  return (
    <section ref={sectionRef} className={styles.entry} data-still={still || undefined} style={{ '--hold': hold } as CSSProperties} aria-labelledby="proto-word">
      <div ref={stageRef} className={styles.stage}>
        <div className={styles.sky}>
          <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
        </div>
        <p className={styles.kicker}>
          {title}
          {!still && said !== null && said >= 0 && (
            <span className={styles.count} aria-hidden="true">
              <span data-hue={senses[said]!.hue}>{said + 1}</span> / {senses.length}
            </span>
          )}
        </p>
        <h2 id="proto-word" className={styles.srOnly}>
          {word}
        </h2>
        <div className={styles.copy}>
          <p className={styles.how} data-on={still || said === -1 || undefined}>
            <span>{say}</span>
            <span>{kind}</span>
          </p>
          <ol className={styles.senses}>
            {senses.map((sense, index) => (
              <li key={sense.word} className={styles.sense} data-hue={sense.hue} data-on={still || said === index || undefined}>
                {/* Drawn on the canvas where it moves; set here where it doesn't, and for screen readers. */}
                <h3 className={still ? styles.word : styles.srOnly}>{sense.word}</h3>
                <p className={styles.label}>
                  <span className={styles.number}>{index + 1}</span>
                  {sense.label}
                </p>
                <p className={styles.text}>{sense.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
