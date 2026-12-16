// The nav pill's selection: one liquid blob that springs from item to item.
//
// Two navigations are folded into it. From a gooey one, the blob is drawn under an SVG filter that
// blurs it and then cuts its alpha off hard (LIQUID.blur, LIQUID.contrast), so its edge is always
// a smooth, rounded meniscus, and it rests on the current page's item, going back there when the
// pointer leaves. From a bouncy one, it travels on a livelier spring, and where there is nothing to
// rest on it fades out where it is instead of sliding home.
//
// The two ends of the blob are sprung apart: the end in the direction of travel on a quick spring
// that all but never overshoots (lead), so it lands on its item and stays there, and the end
// behind it on the gooey one's own, softer spring (trail). So on the way it stretches out like a
// drop pulled along, and as it lands the end behind catches up and gives a little past its mark:
// the bounce is the drop gathering itself, never the pill flying past its item. It is held inside
// the pill (`bounds`), so whatever give there is presses against the pill's end rather than out
// through it. When it appears from nothing it forms as a drop in the middle of the item and swells
// into the pill; when it goes, it draws back into a drop, which the filter swallows. (It also keeps
// how much of it shows, `opacity`, for a page that asks for reduced motion, where it only fades.)
//
// Everything here is plain numbers, so it can be tested without a page; useLiquidPill draws it.

export interface SpringConfig {
  readonly stiffness: number
  readonly damping: number
}

export const LIQUID = {
  /** The end of the blob ahead of the travel: quick, and nearly critical (damping ratio 0.88, under 1% over). */
  lead: { stiffness: 520, damping: 40 },
  /** The end behind, and the top and bottom: the gooey navigation's spring (ratio 0.75). */
  trail: { stiffness: 350, damping: 28 },
  /** How much of it shows, 0 to 1: critically damped, so it never flickers past either end. */
  fade: { stiffness: 400, damping: 40 },
  /** The filter: the blur's standard deviation, px, and the alpha's gain (alpha' = gain × alpha − 7). */
  blur: 8,
  contrast: 18,
  /**
   * How far the filter pushes a straight edge out, px. The cut lands at blurred alpha 7.5 / 18,
   * which for a blur of 8 is 1.7 px outside the edge, so the blob is drawn that much inside the
   * item's box and shows exactly on it.
   */
  grow: 1.7,
  /**
   * At the blob's round ends the filter pulls the edge in instead: measured on a blurred pill of
   * this height, the end shows 0.8 px inside the end drawn along its middle and 1.7 px inside at
   * 5 px off it, where a label's letters reach. The labels are split this far inside the ends.
   */
  end: 1.2,
  /**
   * The drop it forms from and draws back into, as a share of the item's height: small enough
   * that the filter hides it (a drop under twice the blur across never reaches the cut), so the
   * blob wells up out of a point and shrinks back into one, with no fade.
   */
  drop: 0.3,
  /** The fixed step the springs are advanced by, seconds, whatever the frame rate. */
  step: 1 / 240,
  /** Close enough to rest, px (and px a second for speed, ×20). */
  rest: 0.02,
} as const

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

interface Spring {
  x: number
  v: number
}

/** Advances a spring toward `to` by `dt` seconds (semi-implicit Euler, mass 1). */
export function springStep(spring: Spring, to: number, config: SpringConfig, dt: number): void {
  spring.v += (-config.stiffness * (spring.x - to) - config.damping * spring.v) * dt
  spring.x += spring.v * dt
}

const inset = (box: Box, by: number): Box => ({ left: box.left + by, top: box.top + by, right: box.right - by, bottom: box.bottom - by })

/** A round drop at the middle of `box`, `share` of its height across. */
function dropAt(box: Box, share: number): Box {
  const cx = (box.left + box.right) / 2
  const cy = (box.top + box.bottom) / 2
  const r = ((box.bottom - box.top) * share) / 2
  return { left: cx - r, top: cy - r, right: cx + r, bottom: cy + r }
}

export class LiquidPill {
  /** Its four edges, CSS px in the layer it is drawn in: left, top, right, bottom. */
  private readonly edges: Spring[] = [0, 0, 0, 0].map((x) => ({ x, v: 0 }))
  private readonly presence: Spring = { x: 0, v: 0 }
  /** Where the edges are going, and whether it is to show there or fade. */
  private goal: Box = { left: 0, top: 0, right: 0, bottom: 0 }
  private showing = false
  /** How far left and right it may be drawn, CSS px in its layer: the inside of the pill. */
  bounds = { left: -Infinity, right: Infinity }
  /** Which way it last set off: 1 to the right, −1 to the left. */
  private heading = 1
  /** Whether anything of it can be seen, so a new aim forms it from a drop rather than sliding in. */
  private visible = false

  /**
   * Sends it to an item's box (CSS px in the layer), or with null lets it go: it draws back into a
   * drop where it is and fades. `jump` puts it there at once (a keyboard move, a resize, reduced
   * motion), though how much of it shows still eases.
   */
  aim(box: Box | null, jump = false): void {
    if (!box) {
      if (this.showing) this.goal = dropAt(this.goal, LIQUID.drop)
      this.showing = false
      if (jump) this.settle()
      return
    }
    const goal = inset(box, LIQUID.grow)
    if (!this.visible) {
      // From nothing: a drop at the middle of the item, which then swells into the pill.
      const drop = dropAt(box, LIQUID.drop)
      this.place(drop)
    } else {
      const from = (this.edges[0]!.x + this.edges[2]!.x) / 2
      const to = (goal.left + goal.right) / 2
      if (Math.abs(to - from) > 0.5) this.heading = to > from ? 1 : -1
    }
    this.goal = goal
    this.showing = true
    this.visible = true
    if (jump) this.place(goal)
  }

  /** Advances it by `dt` seconds; whether it is still moving. */
  tick(dt: number): boolean {
    const goal = [this.goal.left, this.goal.top, this.goal.right, this.goal.bottom]
    let left = Math.min(dt, 1 / 20)
    while (left > 1e-9) {
      const h = Math.min(LIQUID.step, left)
      left -= h
      for (let k = 0; k < 4; k++) {
        // The end it is heading toward leads; the other end, and the top and bottom, trail.
        const leads = (k === 2 && this.heading > 0) || (k === 0 && this.heading < 0)
        springStep(this.edges[k]!, goal[k]!, leads ? LIQUID.lead : LIQUID.trail, h)
      }
      springStep(this.presence, this.showing ? 1 : 0, LIQUID.fade, h)
    }
    const still = (s: Spring, to: number) => Math.abs(s.x - to) < LIQUID.rest && Math.abs(s.v) < LIQUID.rest * 20
    const moving = this.edges.some((s, k) => !still(s, goal[k]!)) || !still(this.presence, this.showing ? 1 : 0)
    if (!moving) this.settle()
    return moving
  }

  /** The box to draw: held inside the bounds, its edges never crossed. */
  get box(): Box {
    const [l, t, r, b] = this.edges.map((s) => s.x) as [number, number, number, number]
    const left = Math.max(l, this.bounds.left)
    const right = Math.min(r, this.bounds.right)
    const cx = (left + right) / 2
    const cy = (t + b) / 2
    return { left: Math.min(left, cx), top: Math.min(t, cy), right: Math.max(right, cx), bottom: Math.max(b, cy) }
  }

  /** How much of it shows, 0 to 1. */
  get opacity(): number {
    return Math.min(1, Math.max(0, this.presence.x))
  }

  /** Whether it is showing on an item (or on its way there). */
  get shown(): boolean {
    return this.showing
  }

  private place(box: Box) {
    const at = [box.left, box.top, box.right, box.bottom]
    this.edges.forEach((s, k) => {
      s.x = at[k]!
      s.v = 0
    })
  }

  private settle() {
    this.place(this.goal)
    this.presence.x = this.showing ? 1 : 0
    this.presence.v = 0
    if (!this.showing) this.visible = false
  }
}
