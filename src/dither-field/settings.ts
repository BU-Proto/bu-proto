import type { ShapeName } from './shapes.ts'

/** Everything a page can tune (see lib/pageGround). */
export interface FieldSettings {
  /** A dither cell's side in CSS px: the field's grain. */
  grain: number
  /** Multiplier on the force the cursor puts into the fluid. */
  wind: number
  /** Multiplier on how long the cursor's wake lingers. */
  trailLength: number
  /** Fraction of the wind that carries the print's cells along, 0–1 (0 keeps them still). */
  push: number
  /**
   * How far, in CSS px, the carry is blurred so the cells go as one surface (FIELD.WARP_BLUR by
   * default). Smaller keeps the slide to the cells near the stroke: in fine cells a wide blur reads
   * as a soft sheet dragged along.
   */
  pushBlur: number
  /** Strength of the fine weather that drifts through the picture's light; 0 turns it off. */
  drift: number
  /** How bright the picture is, 0–1: a page can turn its light down, never recolour it. */
  light: number
  /** Which shape the light takes (see shapes.ts). */
  shape: ShapeName
  /**
   * The part of the picture's width the screen shows, from and to, each 0–1. The whole of it by
   * default; a tall screen can show a part, so the picture isn't pressed narrow.
   */
  span: readonly [number, number]
  /**
   * A zone round the cursor where the print turns to coarse black and white, 0–1 (0, the default,
   * has none; between, it is that much smaller): see ZONE.
   */
  zone: number
  /**
   * How deep the cursor cuts into the print as it moves, 0–1 (0, the default, cuts nothing): a
   * shallow groove along its path that heals behind it. See CUT.
   */
  cut: number
}

export const DEFAULT_FIELD_SETTINGS: FieldSettings = {
  grain: 1.5,
  wind: 1,
  trailLength: 1,
  push: 0.25,
  pushBlur: 20,
  drift: 1,
  light: 1,
  shape: 'tides',
  span: [0, 1],
  zone: 0,
  cut: 0,
}

/**
 * The zone round the cursor. Inside it the print's light is read in cells STEP of the field's to a
 * side, and each is white or the ground by the same ordered matrix: coarse black and white. Its
 * edge is ragged: RAYS streaks round it reach past its radius by a share of it (REACH, from and
 * to), broken by gaps, thinning out as they go.
 */
export const ZONE = {
  /** Its radius: a share of the screen's width, within MIN and MAX CSS px. */
  SIZE: 0.07,
  MIN: 72,
  MAX: 120,
  STEP: 3,
  RAYS: 200,
  REACH: [0.1, 0.65],
  /** How it reads the light: GAIN times as bright, plus FLOOR, so the night sky keeps a few white cells. */
  GAIN: 1.1,
  FLOOR: 0.03,
  /**
   * Springs, as stiffness and damping per unit mass: its middle following the cursor, a little
   * behind and gliding; its radius growing in when the cursor comes and shrinking away when it goes.
   */
  FOLLOW: [300, 25],
  GROW: [120, 20],
  /** A finger has no hover: how long the zone stays where it touched, in seconds. */
  TOUCH_HOLD: 0.9,
} as const

/** How many columns, evenly across the screen from its left edge to its right, a page's bend of the field is given at (FieldPicture.bend). */
export const BEND_KNOTS = 17

/**
 * How a page's picture's light takes the field's over as its mix comes in (FieldPicture.mix): a
 * cell's share of the picture is the mix held back by `sweep` times its depth under the bend's upper
 * line (down to the screen's foot), so the picture comes in from that line down, each cell over
 * the last 1 − `sweep` of the mix, and neighbouring cells together. Between, a cell's light is the
 * two mixed as shares of cells (dither.ts inkBetween): the change is the print's own ordered fade,
 * never a scatter of the two pictures' cells, which read as static.
 */
export const PICTURE_TAKE = { sweep: 0.5 } as const

/**
 * The cursor cutting into the print as it moves (the `cut` setting), like a knife drawn through
 * the top of it and not all the way down. Its path is kept as points, one each MIN_STEP CSS px it
 * moves, at most MAX_POINTS; holding still cuts nothing. Each point keeps how fast the cursor was
 * going there (px/s, eased by SPEED_EASE from one move to the next so one jittery sample can't
 * spike it), read as a pace from 0 at SPEED_SLOW to 1 at SPEED_FAST on a smooth curve that levels
 * off at both ends: a slow drag is a hairline nick, a fast swipe a wide gash.
 *
 * Along the path is a groove WIDTH CSS px to a side, from WIDTH[0] slow to WIDTH[1] fast, narrowing
 * as it heals: in it the print's light comes down to FLOOR of itself (lower when fast), the layer
 * under the top one, never bare ground. In a rim RIM px past it the cells read the print from up
 * to SHIFT px nearer the line and are PILE brighter, so what the groove pushed aside lies along
 * both its edges. A point heals LIFE seconds after it was made, and up to LIFE_FAST longer as share
 * of that when fast.
 */
export const CUT = {
  MIN_STEP: 3,
  MAX_POINTS: 48,
  SPEED_SLOW: 150,
  SPEED_FAST: 2400,
  SPEED_EASE: 0.45,
  LIFE: 0.5,
  LIFE_FAST: 0.4,
  WIDTH: [2.5, 9] as const,
  FLOOR: [0.5, 0.4] as const,
  RIM: [4, 11] as const,
  SHIFT: [2, 6] as const,
  PILE: 0.6,
} as const

/** How fast a pointer is going as the cut reads it, 0 at CUT.SPEED_SLOW to 1 at CUT.SPEED_FAST, levelling off at both. */
export function cutPace(speed: number): number {
  const t = Math.min(1, Math.max(0, (speed - CUT.SPEED_SLOW) / (CUT.SPEED_FAST - CUT.SPEED_SLOW)))
  return t * t * (3 - 2 * t)
}

/**
 * The ways a page's picture can take the field's cells (renderer.ts's FieldPicture.take), each a
 * hard edge, or (`assemble`) each cell at its own moment:
 * - `front`: a line under the bend's upper line, `[above, fringe]` CSS px, moving down the screen
 *   with the mix; the picture above it.
 * - `iris`: a circle round `[x, y]` of radius `r`, `fringe` CSS px; the picture inside it.
 * - `curtain`: the bend's lower line, `[fringe]` CSS px; the picture under it.
 * - `tile`: a square round `[x, y]`, `half` its half side, its corners giving way first until it
 *   is round and then the round of it from its top down as the mix comes, `fringe` CSS px; the
 *   picture where it has given way.
 * - `assemble`: each cell at its arrival (ASSEMBLE), all of the planet together round `[x, y]`
 *   (`[outer]` CSS px its outer circle) at the moment `[t]`; the picture where it has arrived and
 *   only the ground elsewhere, for the page draws what is still on its way itself.
 */
export const TAKE = { mix: 0, front: 1, iris: 2, curtain: 3, tile: 4, assemble: 5 } as const

/**
 * When each cell of a page's picture arrives as the field's cells are reassembled into it (TAKE's
 * assemble), as a share of the way. `sweep` of the way runs from the cells on its outer circle (the
 * planet's air) to those at the screen's foot; it is 0, so the whole planet arrives at once and no
 * front crosses it as a second ring. Each cell is a little earlier or later by its rank in the
 * matrix, `jitter` of the way in all, so the planet comes on as a dithered dissolve over the shape
 * the particles have made, and the rest of the way holds it whole before the story draws back.
 * What the page moves into each cell lands with it (lib/reassemble's arrivalAt).
 *
 * The order the cells come in is a hash of the cell (cellHash with `seed`), not its rank in the
 * matrix: the planet's dim air is dithered by that rank, so only its lowest-ranked cells are lit,
 * and a dissolve in the matrix's order brought every one of them in at its very start, the whole
 * haze in a sudden pop over a few px of scroll. In an order of its own, every tone comes on evenly
 * through the whole of the dissolve.
 */
export const ASSEMBLE = { arrive: [0.62, 0.96], sweep: 0, jitter: 0.34, seed: 53 } as const

/** The picture under the cells: how it sways and drifts on its own. */
export const FIELD = {
  /**
   * Ambient life: the picture sways slowly (amplitude as a fraction of the viewport, spatial
   * frequency per px, phase speed in rad/s).
   */
  SWAY_X: 0.01,
  SWAY_X_FREQ: 0.0149,
  SWAY_X_SPEED: 0.33,
  SWAY_Y: 0.008,
  SWAY_Y_FREQ: 0.0123,
  SWAY_Y_SPEED: -0.27,
  /**
   * The fine weather in the light (detail.ts): how far it swings light that is half on, at a
   * `drift` setting of 1, how fast it drifts along the lattice's rows, in dither cells a second,
   * and how much faster its finer reading goes.
   */
  DRIFT_AMOUNT: 0.8,
  DRIFT_FLOW: 7,
  DRIFT_SHEAR: 1.6,
  /**
   * The cursor moves the print's own cells, inks and all: they are carried with a fraction of the
   * wind (the `push` setting) and ease back home at PUSH_RELAX per second. The slide is blurred
   * over about WARP_BLUR px (a page's `pushBlur`) so the cells move as one surface, and where the wind shears hard it
   * is scaled back so the sheet stretches by at most WARP_LIMIT and never folds.
   */
  PUSH_RELAX: 2.5,
  WARP_BLUR: 20,
  WARP_LIMIT: 0.4,
  /** Extra damping (per second) on the wind from CALM_AFTER seconds after the pointer stops. */
  CALM_AFTER: 0.5,
  CALM_DAMPING: 1.5,
  /**
   * Ambient breathing: every GUST_EVERY seconds or so, a patch about GUST_RADIUS px across
   * slides up to GUST_SLIDE px over GUST_LIFE seconds and eases back.
   */
  GUST_EVERY: 2.4,
  GUST_RADIUS: 150,
  GUST_SLIDE: 14,
  GUST_LIFE: 1.8,
  /**
   * A page can give the field a floor (an element marked data-field-floor): over this many px above
   * it the picture's light, the wake and the sky's stars go out, so the field ends on plain
   * ground exactly where the page's ground begins.
   */
  FLOOR_FADE: 260,
  /** Behind marked text the picture's light comes down to this share, so the copy reads. */
  TEXT_LIGHT: 0.22,
} as const

/**
 * The cursor's wind: a Stable-Fluids simulation that carries the print (see FIELD's PUSH and WARP),
 * with a fog it lays along the pointer's path that says where the wind is still stirring.
 * Constants and formulas follow the reference fog (fluid-simulation.js). Its lengths are px on an
 * 11px grid (REF_CELL) and scale with the wake's own grid, so it keeps its proportions.
 */
export const FOG = {
  REF_CELL: 11,
  /** The wake's grid, CSS px a cell: what the fluid, the wake and the text clearing are laid on. */
  CELL: 10,
  /**
   * Fluid grid resolution relative to that grid, capped at MAX_NODES so very large screens stay
   * smooth (the wake just gets slightly softer there).
   */
  RES_SCALE: 1.3,
  MAX_NODES: 50000,
  /** Pointer velocity (px/s) to force, brush radius (px), speed-based brush growth. */
  FORCE_SCALE: 0.5,
  HOVER_RADIUS: 13,
  DRAG_SCALE: 0.015,
  DRAG_MAX: 14,
  /** Velocity diffusion per step and solver iterations. */
  DIFFUSION: 0.7,
  ITERATIONS: 5,
  PROJECT_ITERS: 10,
  /** exp(-k·dt) decay: the wind lingers, the fog fades in about a second. */
  VEL_DISSIP: 0.3,
  DEN_DISSIP: 1.2,
  /** Density a stroke deposits, and the ceilings for strokes and clicks. */
  STRENGTH: 1.15,
  MOVE_CAP: 1.4,
  SPLASH_CAP: 1.8,
  /** Click shockwave: four rings that ease outward and fade. */
  SPLASH_RANGE: 170,
  SPLASH_THICKNESS: 90,
  SPLASH_RINGS: 4,
  SPLASH_LIFE: 0.4,
  SPLASH_DEPOSIT: 0.15,
  SPLASH_FORCE_MAG: 2.5,
  SPLASH_TRAVEL_EASE: 2.5,
  SPLASH_DEN_DECAY: 2,
  SPLASH_FORCE_DECAY: 1.2,
  /** Fog below this density is gone. */
  MIN_DENSITY: 0.02,
  /** The fog steps back where it crosses elements marked data-fog-clear. */
  CLEAR_GAIN: 2.4,
  CLEAR_PAD: 5,
  CLEAR_BLUR: 2,
} as const
