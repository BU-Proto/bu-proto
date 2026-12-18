import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EVENT_KINDS } from '../../shared/constants.ts'
import { KIND_HUE } from './events.ts'

test('every kind of event has a colour', () => {
  for (const kind of EVENT_KINDS) assert.ok(KIND_HUE[kind], kind)
})


