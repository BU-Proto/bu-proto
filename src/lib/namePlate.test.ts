// npm test: a project's name set on its plate, on one line or split evenly across more.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nameLines } from './namePlate.ts'

test('a name with no space, or asked for on one line, stays on one line', () => {
  assert.deepEqual(nameLines('Supercalifragilistic', 3), ['Supercalifragilistic'])
  assert.deepEqual(nameLines('Hound Around', 1), ['Hound Around'])
})

test('a long name splits between words where its lines come out most even', () => {
  assert.deepEqual(nameLines('Hound Around', 2), ['Hound', 'Around'])
  assert.deepEqual(nameLines('Super Artificial Bros.', 2), ['Super', 'Artificial Bros.'])
  assert.deepEqual(nameLines('Super Artificial Bros. Reloaded: The Hackathon Edition', 3), ['Super Artificial', 'Bros. Reloaded: The', 'Hackathon Edition'])
})

test('a name never takes more lines than it has words', () => {
  assert.deepEqual(nameLines('Tap In', 3), ['Tap', 'In'])
})
