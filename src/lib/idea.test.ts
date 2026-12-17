import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitIdea, IDEA_MAX, ideaAsThing, ideaFrom, ideaState, linesOf, tidyIdea } from './idea.ts'

/** Every letter half an em wide. */
const measure = (text: string) => text.length * 0.5

test('an idea is one line, no longer than it may be', () => {
  assert.equal(tidyIdea('  a chair\n that  folds '), 'a chair that folds ')
  assert.equal(tidyIdea('x'.repeat(200)).length, IDEA_MAX)
  // Cut between characters, never through one.
  assert.equal(tidyIdea('🌱'.repeat(80)), '🌱'.repeat(IDEA_MAX))
})

test('it reads after "Come build"', () => {
  assert.equal(ideaAsThing('I want to build an app for my dorm.'), 'an app for my dorm')
  assert.equal(ideaAsThing('make a chair'), 'a chair')
  assert.equal(ideaAsThing('I’d like to make a lamp'), 'a lamp')
  assert.equal(ideaAsThing('a build tool'), 'a build tool')
  assert.equal(ideaAsThing('build'), 'build')
})

test('it travels as link state, and only a string comes back out', () => {
  assert.deepEqual(ideaState(' a lamp '), { idea: 'a lamp' })
  assert.equal(ideaState('  '), undefined)
  assert.equal(ideaFrom({ idea: 'a lamp' }), 'a lamp')
  for (const state of [null, undefined, 'a lamp', {}, { idea: 4 }]) assert.equal(ideaFrom(state), '')
})

test('words break into lines as a browser breaks them', () => {
  assert.equal(linesOf([4, 4], 1, 9), 1)
  assert.equal(linesOf([4, 4], 1, 8.9), 2)
  assert.equal(linesOf([25], 1, 10), 3)
})

test('an idea is as large as its room allows, and never taller than its rows', () => {
  assert.equal(fitIdea('a chair', measure, 13, 1.45), 1)
  const long = 'a map of every free piano in the city that says if it is busy'.slice(0, IDEA_MAX)
  for (const [room, rows] of [
    [13, 1.45],
    [10, 2.2],
  ] as const) {
    const scale = fitIdea(long, measure, room, rows)
    const lines = linesOf(long.trim().split(' ').map(measure), 0.5, room / scale)
    assert.ok(scale < 1 && scale >= 0.5, `${scale}`)
    assert.ok(lines * scale <= rows, `${lines} lines at ${scale}`)
  }
})
