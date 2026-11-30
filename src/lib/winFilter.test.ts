// npm test: the wins page's ?kind= filter keeps the right kinds and falls back to every win.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WIN_KINDS } from '../../shared/constants.ts'
import { filterWins } from './winFilter.ts'

const wins = WIN_KINDS.map((kind) => ({ kind }))

test('hackathons keeps only hackathon prizes', () => {
  assert.deepEqual(filterWins(wins, 'hackathons').map((win) => win.kind), ['Hackathon'])
})

test('startups keeps the other four kinds', () => {
  assert.deepEqual(
    filterWins(wins, 'startups').map((win) => win.kind),
    ['Pitch competition', 'Launch', 'First customers', 'Funding'],
  )
})

test('no filter, an old group link or nonsense shows every win', () => {
  for (const param of [null, 'cs', 'nonsense']) assert.equal(filterWins(wins, param).length, wins.length)
})
