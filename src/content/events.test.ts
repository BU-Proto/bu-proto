import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EVENT_KINDS } from '../../shared/constants.ts'
import { KIND_GROUP, KIND_HUE } from './events.ts'
import { groupInvite } from './site.ts'

test('every kind of event has a colour', () => {
  for (const kind of EVENT_KINDS) assert.ok(KIND_HUE[kind], kind)
})

test('group nights belong to a group, the rest to everyone', () => {
  assert.equal(KIND_GROUP['Hack night'], 'Engineering')
  assert.equal(KIND_GROUP['Why hackathons'], 'Engineering')
  assert.equal(KIND_GROUP['Prep night'], 'Engineering')
  assert.equal(KIND_GROUP['Pitch night'], 'Business')
  assert.equal(KIND_GROUP['Build night'], undefined)
})

test('a group night says everyone is welcome', () => {
  assert.equal(groupInvite('Engineering'), 'Engineering group, everyone welcome')
  assert.equal(groupInvite('Business'), 'Business group, everyone welcome')
})
