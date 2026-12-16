import { DETAIL } from './detail.ts'
import { FIELD } from './settings.ts'

const TAU = Math.PI * 2

/** Phases of the gradient's sway at `time` seconds, wrapped so they stay precise for hours. */
export function swayPhases(time: number): [number, number] {
  return [(time * FIELD.SWAY_X_SPEED) % TAU, (time * FIELD.SWAY_Y_SPEED) % TAU]
}

/** Horizontal sway (fraction of the width) for a point at `y` CSS px. */
export function swayU(y: number, phase: number): number {
  return FIELD.SWAY_X * Math.sin(y * FIELD.SWAY_X_FREQ + phase)
}

/** Vertical sway (fraction of the height) for a point at `x` CSS px. */
export function swayV(x: number, phase: number): number {
  return FIELD.SWAY_Y * Math.sin(x * FIELD.SWAY_Y_FREQ + phase)
}

/** The fine weather in the light at `time` seconds (see detail.ts). Time 0 is the still pose. */
export interface DriftPose {
  /** How far the weather swings light that is half on, before any calming behind text. */
  amount: number
  /** How far its two readings have drifted along the cloud's line, in tiles. */
  flow: [number, number]
}

/**
 * Both readings drift the same way, with the picture's own weather (rightward), the finer one
 * faster, so the weather travels and slowly changes shape and never boils in place.
 */
export function driftPose(time: number, drift: number): DriftPose {
  const travel = (time * FIELD.DRIFT_FLOW) / (DETAIL.cells * DETAIL.size * DETAIL.stretch)
  const wrap = (v: number) => v - Math.floor(v)
  return { amount: drift * FIELD.DRIFT_AMOUNT, flow: [wrap(-travel), wrap(-travel * FIELD.DRIFT_SHEAR)] }
}
