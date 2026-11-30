import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

/**
 * Standing copy rules, checked over every content file and the static page in index.html:
 * no "CS" (a group named after a major tells everyone else it isn't for them), Proto is never
 * a club, grants are a hackathon travel fund (never "microgrants"), Founders Circle is held
 * back, and joining takes any email.
 */
const RULES: [RegExp, string][] = [
  [/\bCS\b/, 'say Engineering, not CS'],
  [/\bclub\b/i, 'Proto is never a club'],
  [/microgrant/i, 'grants are a hackathon travel fund, not microgrants'],
  [/founders circle/i, 'Founders Circle is held back'],
  [/@bu\.edu address/, 'joining takes any email'],
]

const root = fileURLToPath(new URL('../..', import.meta.url))
const contentDir = fileURLToPath(new URL('.', import.meta.url))
const contentFiles = (readdirSync(contentDir, { recursive: true }) as string[])
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
  .map((file) => join(contentDir, file))
const files = [...contentFiles, join(root, 'index.html')]

test('the guard reads the content files and index.html', () => {
  assert.ok(contentFiles.length > 10)
  assert.ok(files.some((file) => file.endsWith('index.html')))
})

for (const [pattern, rule] of RULES) {
  test(`copy: ${rule}`, () => {
    const hits = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) => (pattern.test(line) ? [`${relative(root, file)}:${i + 1}: ${line.trim()}`] : [])),
    )
    assert.deepEqual(hits, [])
  })
}
