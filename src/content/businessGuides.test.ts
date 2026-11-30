import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUSINESS_GUIDES } from './businessGuides.ts'
import { COMPETITIONS } from './competitions.ts'

test('every guide has a unique, url-safe slug', () => {
  const slugs = BUSINESS_GUIDES.map((guide) => guide.slug)
  assert.equal(new Set(slugs).size, slugs.length)
  for (const slug of slugs) assert.match(slug, /^[a-z0-9-]+$/)
})

test('every competition has a name and an https link', () => {
  assert.ok(COMPETITIONS.length > 0)
  for (const item of COMPETITIONS) {
    assert.ok(item.name)
    assert.ok(item.href.startsWith('https://'), item.name)
  }
})
