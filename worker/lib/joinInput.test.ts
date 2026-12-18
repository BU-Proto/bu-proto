// npm test: who can join, and that board and role forms stay BU-only.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardInterestInput, fundInterestInput, joinInput } from '../../shared/api.ts'

const base = { name: 'Ada Lovelace', email: 'ada@gmail.com', year: 'Not a student', track: 'Start' }

test('anyone can join with any email, and the school is optional', () => {
  const parsed = joinInput.parse({ ...base, field: 'Design' })
  assert.equal(parsed.school, '')
  assert.equal(parsed.building, '')
  assert.equal(parsed.field, 'Design')
})

test('a field is required', () => {
  assert.throws(() => joinInput.parse(base))
})

test('the fund list takes any email', () => {
  const parsed = fundInterestInput.parse({
    name: 'Ada Lovelace',
    email: 'ada@gmail.com',
    year: 'Other',
    target: 'HackMIT',
    spend: 'Bus tickets',
    amount: 'Not sure yet',
  })
  assert.equal(parsed.email, 'ada@gmail.com')
})

test('a board seat still needs a BU email', () => {
  assert.throws(() => boardInterestInput.parse({ name: 'Ada Lovelace', email: 'ada@gmail.com', role: 'Not sure yet', note: '' }))
})
