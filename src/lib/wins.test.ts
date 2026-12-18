// npm test: the win tally counts a hackathon only from hackathon wins.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Win } from '../../shared/api.ts'
import { tallyWins, wallRows } from './wins.ts'

const win = (kind: Win['kind'], event: string): Win =>
  ({ kind, event, placement: '2nd Place', placeholder: false, team: [{ name: 'Ada' }] }) as unknown as Win

test('a launch is a win but not a hackathon', () => {
  const tally = tallyWins([win('Hackathon', 'HackMIT'), win('Launch', 'Product Hunt')])
  assert.equal(tally.wins, 2)
  assert.equal(tally.hackathons, 1)
})

test('the same hackathon counts once', () => {
  const tally = tallyWins([win('Hackathon', 'HackMIT'), win('Hackathon', ' hackmit ')])
  assert.equal(tally.hackathons, 1)
})

test('the wall keeps every win in order and leaves none alone in a row', () => {
  for (let count = 0; count <= 40; count++) {
    const wins = Array.from({ length: count }, (_, index) => index)
    const rows = wallRows(wins)
    assert.deepEqual(rows.flat(), wins)
    if (count > 1) assert.ok(rows.every((row) => row.length >= 2 && row.length <= 4), `${count} wins`)
  }
})

test('a builder whose name is spelled two ways on one account counts once', () => {
  const href = 'https://devpost.com/ada'
  const team = (...people: { name: string; href: string | null }[]) => ({ ...win('Hackathon', 'HackMIT'), team: people }) as unknown as Win
  const tally = tallyWins([
    team({ name: 'Ada Lovelace', href }, { name: 'Grace', href: null }),
    team({ name: 'Ada King-Lovelace', href: `${href}/` }, { name: 'grace ', href: null }),
  ])
  assert.equal(tally.builders, 2)
})
