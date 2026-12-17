// npm test: the journey's record. The pulsar map is cut out from the Sun a week at a time, resting
// between weeks, and is whole when Build's weeks are done; the cover's drawings all lie on the
// record, clear of its rim and of the middle round its hub; and the ring goes round the record
// inside the art.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DRAWING, DRAWINGS, engrave, MIDDLE_BOX, PULSAR_LINES } from './goldenRecord.ts'
import { BUILD_END, BUILD_START, LAYOUT, pulsarCut } from './journeyScene.ts'

test('the pulsar map is cut only once Build has begun, never goes back, and is whole at the end of Build', () => {
  for (let line = 0; line < PULSAR_LINES; line++) {
    assert.equal(pulsarCut(BUILD_START, line), 0, `line ${line} is cut before Build's first week`)
    let last = 0
    for (let t = BUILD_START; t <= BUILD_END + 0.5; t += 0.01) {
      const cut = pulsarCut(t, line)
      assert.ok(cut >= last - 1e-9, `line ${line} cut to ${cut} at ${t.toFixed(2)} s, under ${last} before it`)
      last = cut
    }
    assert.equal(pulsarCut(BUILD_END, line), 1, `line ${line} isn't whole at the end of Build`)
  }
})

test('the pulsar map rests between weeks: for a while in each, no line is being cut', () => {
  const cutting = (t: number) => Array.from({ length: PULSAR_LINES }, (_, line) => pulsarCut(t, line)).some((cut) => cut > 0 && cut < 1)
  let resting = 0
  for (let t = BUILD_START; t < BUILD_END; t += 0.01) if (!cutting(t)) resting += 0.01
  assert.ok(resting > 0.5, `it rests for only ${resting.toFixed(2)} s over Build`)
  // The line to the galaxy's middle comes first, then the pulsars in their weeks.
  assert.ok(pulsarCut(BUILD_START + 0.3, 0) > pulsarCut(BUILD_START + 0.3, PULSAR_LINES - 1))
})

test('every drawing lies on the record, clear of its rim and of the middle kept round its hub', () => {
  const lines = engrave(0.004)
  const seen = new Set<number>()
  for (let k = 0; k < lines.count; k++) {
    const u = lines.u[k]!
    const v = lines.v[k]!
    seen.add(lines.drawing[k]!)
    assert.ok(Math.hypot(u, v) < 0.95, `a line at (${u.toFixed(2)}, ${v.toFixed(2)}) runs into the rim`)
    assert.ok(Math.abs(u) > MIDDLE_BOX || Math.abs(v) > MIDDLE_BOX, `a line at (${u.toFixed(2)}, ${v.toFixed(2)}) is in the middle kept clear`)
    assert.ok(lines.through[k]! >= 0 && lines.through[k]! <= 1 + 1e-6)
  }
  assert.equal(seen.size, DRAWINGS, 'a drawing has no lines')
  assert.equal(DRAWINGS - DRAWING.firstPulsar, PULSAR_LINES)
  assert.equal(PULSAR_LINES, 15, 'the map is fourteen pulsars and the line to the galaxy')
})

test('each drawing is cut from its start to its end', () => {
  const lines = engrave(0.004)
  const most = new Float64Array(DRAWINGS)
  const least = new Float64Array(DRAWINGS).fill(1)
  for (let k = 0; k < lines.count; k++) {
    const drawing = lines.drawing[k]!
    most[drawing] = Math.max(most[drawing]!, lines.through[k]!)
    least[drawing] = Math.min(least[drawing]!, lines.through[k]!)
  }
  for (let drawing = 0; drawing < DRAWINGS; drawing++) {
    assert.ok(least[drawing]! < 0.01 && most[drawing]! > 0.99, `drawing ${drawing} runs from ${least[drawing]} to ${most[drawing]}`)
  }
  // Finer cuts have more points: the scene cuts them for the record's size on the screen.
  assert.ok(engrave(0.002).count > lines.count * 1.8)
})

test('the ring goes round the record, and both fit the art', () => {
  assert.ok(LAYOUT.ring > 1)
  assert.ok(LAYOUT.disc * LAYOUT.ring * 2 <= 0.9)
  // The Earth's edge passes under the record's middle, so its light shows through the record's foot.
  assert.ok(LAYOUT.limb > -LAYOUT.discRise && LAYOUT.limb < LAYOUT.disc - LAYOUT.discRise)
})
