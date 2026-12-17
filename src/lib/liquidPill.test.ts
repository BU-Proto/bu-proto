// The nav's liquid selection: where it goes, how it travels, how it appears and goes.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LIQUID, LiquidPill, springStep, type Box } from './liquidPill.ts'

const item = (left: number, width: number): Box => ({ left, top: 5, right: left + width, bottom: 37 })
/** Runs it at 60 frames a second for `seconds`, calling `each` after every frame. */
function run(pill: LiquidPill, seconds: number, each?: (box: Box) => void) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    pill.tick(1 / 60)
    each?.(pill.box)
  }
}

test('a spring settles on its target: the lead all but never overshoots, the trail gives a little', () => {
  const peak = (config: { stiffness: number; damping: number }) => {
    const s = { x: 0, v: 0 }
    let most = 0
    for (let k = 0; k < 2000; k++) {
      springStep(s, 1, config, 1 / 1000)
      most = Math.max(most, s.x)
    }
    assert.ok(Math.abs(s.x - 1) < 1e-3)
    return most
  }
  const lead = peak(LIQUID.lead)
  const trail = peak(LIQUID.trail)
  assert.ok(lead < 1.01, `lead peaks at ${lead}`)
  assert.ok(trail > 1.01 && trail < 1.05, `trail peaks at ${trail}`)
})

test("it lands exactly on the item, the filter's growth taken off its edges", () => {
  const pill = new LiquidPill()
  pill.aim(item(10, 60))
  run(pill, 1)
  const { left, top, right, bottom } = pill.box
  assert.deepEqual([left, top, right, bottom].map((v) => +v.toFixed(3)), [10 + LIQUID.grow, 5 + LIQUID.grow, 70 - LIQUID.grow, 37 - LIQUID.grow])
  assert.equal(pill.opacity, 1)
})

test('from nothing it forms as a drop in the middle of the item and swells, fading in', () => {
  const pill = new LiquidPill()
  pill.aim(item(100, 80))
  pill.tick(1 / 120)
  const first = pill.box
  const width = first.right - first.left
  assert.ok(width < 32 * LIQUID.drop + 2, `starts ${width} wide`)
  assert.ok(Math.abs((first.left + first.right) / 2 - 140) < 0.5, 'in the middle')
  assert.ok(pill.opacity < 0.2)
  run(pill, 1)
  assert.ok(Math.abs(pill.box.right - pill.box.left - (80 - 2 * LIQUID.grow)) < 0.01)
})

test('travelling, it stretches out, the end ahead leading, and gathers up as it lands', () => {
  const pill = new LiquidPill()
  pill.aim(item(0, 60), true)
  run(pill, 0.5)
  const settled = pill.box.right - pill.box.left
  pill.aim(item(300, 60))
  let widest = 0
  let leadFirst = false
  run(pill, 1, (box) => {
    widest = Math.max(widest, box.right - box.left)
    // The right end, ahead, is further along its way than the left.
    if ((box.right - (60 - LIQUID.grow)) / 300 > (box.left - LIQUID.grow) / 300 + 0.05) leadFirst = true
  })
  assert.ok(leadFirst, 'the end ahead leads')
  assert.ok(widest > settled * 1.3, `stretches to ${widest} from ${settled}`)
  assert.ok(Math.abs(pill.box.right - pill.box.left - settled) < 0.01, 'and gathers back')
  // And the other way, the left end leads.
  pill.aim(item(0, 60))
  let leftLeads = false
  run(pill, 1, (box) => {
    if ((360 - LIQUID.grow - box.left) / 300 > (360 - LIQUID.grow - box.right) / 300 + 0.05) leftLeads = true
  })
  assert.ok(leftLeads)
})

test('let go, it draws back into a drop and fades out, and next time forms afresh', () => {
  const pill = new LiquidPill()
  pill.aim(item(50, 100))
  run(pill, 1)
  pill.aim(null)
  run(pill, 0.12)
  assert.ok(pill.opacity < 1 && pill.opacity > 0)
  run(pill, 1)
  assert.equal(pill.opacity, 0)
  assert.equal(pill.shown, false)
  assert.ok(pill.box.right - pill.box.left < 32, 'a drop')
  pill.aim(item(400, 60))
  pill.tick(1 / 120)
  assert.ok(Math.abs((pill.box.left + pill.box.right) / 2 - 430) < 0.5, 'formed at the new item, not slid over')
})

test('it is drawn only inside the pill, so a give at the end presses against it', () => {
  const pill = new LiquidPill()
  pill.bounds = { left: 5 + LIQUID.grow, right: 365 - LIQUID.grow }
  pill.aim(item(5, 60), true)
  pill.aim(item(305, 60))
  run(pill, 1, (box) => {
    assert.ok(box.right <= 365 - LIQUID.grow + 1e-9, `right ${box.right}`)
    assert.ok(box.left >= 5 + LIQUID.grow - 1e-9, `left ${box.left}`)
  })
})

test('a jump puts it there at once; a long frame never breaks it', () => {
  const pill = new LiquidPill()
  pill.aim(item(20, 40), true)
  assert.equal(+pill.box.left.toFixed(3), 20 + LIQUID.grow)
  pill.aim(item(200, 40))
  pill.tick(5)
  for (const v of Object.values(pill.box)) assert.ok(Number.isFinite(v))
  run(pill, 1)
  assert.ok(Math.abs(pill.box.left - (200 + LIQUID.grow)) < 0.01)
})
