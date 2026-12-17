// npm test: the photographs on the landing's posters. Nights side by side never share one, a night
// keeps its own from week to week, its own picture always wins, and every stock one is credited.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILD_NIGHT_COVERS } from '../content/covers.ts'
import { nightPhotos } from './nightCovers.ts'

const night = (id: number, over: { kind?: 'Build night' | 'Workshop' | 'Social' | 'Pitch night'; photo?: string } = {}) =>
  ({ id, kind: 'Build night', title: `Build Night #${id}`, photo: null, ...over }) as const

test('a run of build nights each get a photo of their own, credited', () => {
  const photos = nightPhotos([night(10), night(11), night(12)])
  assert.equal(new Set(photos.map(({ src }) => src)).size, 3)
  for (const { alt, credit } of photos) assert.ok(alt && credit?.author && credit.license && credit.source.startsWith('https://commons.wikimedia.org/wiki/File:'))
})

test('a night keeps its photo as the ones before it pass', () => {
  const [, second] = nightPhotos([night(10), night(11), night(12)])
  const [first] = nightPhotos([night(11), night(12), night(13)])
  assert.equal(first!.src, second!.src)
})

test('nights whose numbers or kinds would give them one photo still get two', () => {
  const same = nightPhotos([night(1), night(1 + BUILD_NIGHT_COVERS.length)])
  assert.notEqual(same[0]!.src, same[1]!.src)
  const kinds = nightPhotos([night(1, { kind: 'Workshop' }), night(2, { kind: 'Social' }), night(3, { kind: 'Pitch night' })])
  assert.equal(new Set(kinds.map(({ src }) => src)).size, 3)
})

test('a night’s own picture wins, is read through the site, and needs no credit', () => {
  const [own] = nightPhotos([night(1, { photo: 'https://images.lumacdn.com/uploads/a/b.png' })])
  assert.equal(own!.src, 'https://images.lumacdn.com/uploads/a/b.png')
  assert.ok(own!.readable.startsWith('/api/picture?src='))
  assert.equal(own!.credit, null)
})

test('no copy is asked for wider than Commons has', () => {
  for (const { src, srcSet } of nightPhotos(BUILD_NIGHT_COVERS.map((_, id) => night(id)))) {
    const largest = Number(src.match(/\/(\d+)px-/)![1])
    for (const [, width] of srcSet!.matchAll(/ (\d+)w/g)) assert.ok(Number(width) <= largest)
  }
})
