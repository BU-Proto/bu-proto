// npm test: which hackathons the landing shows next, and what their days count to.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Hackathon } from '../../shared/api.ts'
import { isoToday } from './dates.ts'
import { countdownOf, nextHackathons, standingOf } from './nextHackathons.ts'

const inDays = (days: number) => new Date(Date.parse(`${isoToday()}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const listing = (id: number, applyBy: number, starts = applyBy) => ({ id, name: `H${id}`, applyBy: inDays(applyBy), starts: inDays(starts) }) as Hackathon

test('the soonest to apply to come first, and closed ones are left out', () => {
  const shown = nextHackathons([listing(1, 30), listing(2, -1, 40), listing(3, 5, 60), listing(4, 0, 9), listing(5, 12)], 3)
  assert.deepEqual(shown.map((hackathon) => hackathon.id), [4, 3, 5])
})

test('a real deadline is counted to; a start date standing in for one is not called a deadline', () => {
  assert.deepEqual(countdownOf(listing(1, 10, 40)), { to: 'deadline', days: 10 })
  assert.deepEqual(countdownOf(listing(1, 10)), { to: 'start', days: 10 })
  assert.deepEqual(countdownOf(listing(1, 0, 8)), { to: 'deadline', days: 0 })
})

test('a hackathon past its deadline says so, and one under way is never said to start', () => {
  assert.deepEqual(standingOf(listing(1, -2, 40)), { to: 'closed' })
  assert.deepEqual(standingOf(listing(1, -1)), { to: 'now' })
  assert.deepEqual(standingOf(listing(1, 0)), { to: 'start', days: 0 })
  assert.deepEqual(standingOf(listing(1, 10, 40)), { to: 'deadline', days: 10 })
})
