import assert from 'node:assert/strict'
import { test } from 'node:test'
import { winInput } from '../../shared/api.ts'

const base = {
  project: 'Pantry Pal',
  blurb: '',
  event: 'HackMIT',
  date: '',
  placement: '1st overall',
  track: '',
  team: [],
  photo: '',
  gallery: [],
  description: '',
  stack: [],
  github: '',
  devpost: '',
  funding: '',
  nextSteps: '',
  position: 0,
  placeholder: false,
  published: true,
}

test('a win without a kind is a hackathon win', () => {
  assert.equal(winInput.parse(base).kind, 'Hackathon')
})

test('a win keeps the kind it was given', () => {
  assert.equal(winInput.parse({ ...base, kind: 'Launch' }).kind, 'Launch')
})

test('a win of an unknown kind is refused', () => {
  assert.equal(winInput.safeParse(base).success, true)
  assert.throws(() => winInput.parse({ ...base, kind: 'Bake sale' }))
})
