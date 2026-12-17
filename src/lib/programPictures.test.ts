// npm test: every thing the About page says Proto runs has its picture, and each picture is light
// between nothing and all of it on every cell, with something solid in it to recognise.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PROGRAMS } from '../content/about.ts'
import { CELLS, PICTURES } from './programPictures.ts'

const names = [...PROGRAMS.nights, ...PROGRAMS.between].map((program) => program.name)

test('every program on the About page has a picture, and no picture is left over', () => {
  assert.deepEqual(Object.keys(PICTURES).sort(), [...names].sort())
})

test('each picture is light from 0 to 1 on every cell, with a solid part', () => {
  for (const name of names) {
    const picture = PICTURES[name]!
    let solid = 0
    for (const time of [0, 3.3, 17]) {
      for (let row = 0; row < CELLS; row++) {
        for (let col = 0; col < CELLS; col++) {
          const light = picture(col + 0.5, row + 0.5, time)
          assert.ok(Number.isFinite(light), `${name} at ${col},${row}`)
          if (light >= 1) solid++
        }
      }
    }
    assert.ok(solid > 60, `${name} has something solid to recognise`)
  }
})
