// npm test: the win tally counts a hackathon only from hackathon wins.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Win } from '../../shared/api.ts'
import { tallyWins } from './wins.ts'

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
