// npm test: the about page says when the next build night, fireside and demo night are from the
// events themselves: the soonest one coming up that anyone can come to, a fireside counted whether
// it's filed as one or as a panel named one, and nothing for the parts that aren't nights.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ProtoEvent } from '../../shared/api.ts'
import { nextFor, nextLine } from './aboutNext.ts'
import { isoToday } from './dates.ts'

const DAY_MS = 86_400_000

/** The ISO day `days` from today: 0 today, negative for one that's gone by. */
const inDays = (days: number) => new Date(Date.parse(`${isoToday()}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)

const ids = { next: 1 }

/** An event as the site is handed it, with only what's looked at here filled in. */
const night = (kind: ProtoEvent['kind'], date: string, more: Partial<ProtoEvent> = {}): ProtoEvent =>
  ({ id: ids.next++, kind, title: kind, date, time: '6:00–8:00 PM', inviteOnly: false, placeholder: false, published: true, ...more }) as unknown as ProtoEvent

test('with no events there is no next one', () => {
  assert.equal(nextFor('Build nights', []), undefined)
  assert.equal(nextFor('Firesides', []), undefined)
  assert.equal(nextFor('Demo night', []), undefined)
})

test('a night that has gone by is not the next one', () => {
  const events = [night('Build night', inDays(-1)), night('Build night', inDays(-30)), night('Demo night', inDays(-7))]
  assert.equal(nextFor('Build nights', events), undefined)
  assert.equal(nextFor('Demo night', events), undefined)
})

test('a night today is still the next one', () => {
  const tonight = night('Build night', inDays(0))
  assert.equal(nextFor('Build nights', [night('Build night', inDays(7)), tonight]), tonight)
})

test('an invite-only night is skipped for the next one anyone can come to', () => {
  const closed = night('Fireside', inDays(2), { inviteOnly: true })
  const open = night('Fireside', inDays(9))
  assert.equal(nextFor('Firesides', [closed, open]), open)
  assert.equal(nextFor('Firesides', [closed]), undefined)
})

test('a sample night is skipped: its date is made up', () => {
  const sample = night('Demo night', inDays(3), { placeholder: true })
  const real = night('Demo night', inDays(40))
  assert.equal(nextFor('Demo night', [sample, real]), real)
  assert.equal(nextFor('Demo night', [sample]), undefined)
})

test('a fireside filed as a panel with "Fireside" in its title counts', () => {
  const filedAsPanel = night('Panel', inDays(5), { title: 'Proto x Bessemer: Fireside with Kent Bennett @ Boston University' })
  assert.equal(nextFor('Firesides', [filedAsPanel]), filedAsPanel)

  // Sooner than one filed as a fireside, it's still the next.
  const filedAsFireside = night('Fireside', inDays(12))
  assert.equal(nextFor('Firesides', [filedAsFireside, filedAsPanel]), filedAsPanel)
  assert.equal(nextFor('Firesides', [filedAsFireside]), filedAsFireside)
})

test('a panel that is not a fireside, and a fireside-titled night of another kind, do not count', () => {
  const panel = night('Panel', inDays(4), { title: 'From side project to startup' })
  const workshop = night('Workshop', inDays(4), { title: 'Fireside-style workshop' })
  assert.equal(nextFor('Firesides', [panel, workshop]), undefined)
})

test('it picks the soonest, whatever order they come in', () => {
  const third = night('Build night', inDays(21))
  const first = night('Build night', inDays(7))
  const second = night('Build night', inDays(14))
  const gone = night('Build night', inDays(-7))
  assert.equal(nextFor('Build nights', [third, gone, first, second]), first)
})

test('of two on the same day it picks the one that starts first', () => {
  const evening = night('Build night', inDays(7), { time: '7:00–9:00 PM' })
  const noon = night('Build night', inDays(7), { time: '12:00–1:00 PM' })
  assert.equal(nextFor('Build nights', [evening, noon]), noon)
})

test('each program finds only its own kind of night', () => {
  const build = night('Build night', inDays(1))
  const fireside = night('Fireside', inDays(2))
  const demo = night('Demo night', inDays(3))
  const others = [night('Workshop', inDays(1)), night('Social', inDays(1)), night('Hack night', inDays(1)), night('Pitch night', inDays(1))]
  const events = [...others, demo, fireside, build]
  assert.equal(nextFor('Build nights', events), build)
  assert.equal(nextFor('Firesides', events), fireside)
  assert.equal(nextFor('Demo night', events), demo)
})

test('a name is matched whatever its case or plural, and a part that is not a night has none', () => {
  const build = night('Build night', inDays(1))
  const demo = night('Demo night', inDays(3))
  const events = [build, demo]
  assert.equal(nextFor('Build night', events), build)
  assert.equal(nextFor(' build nights ', events), build)
  assert.equal(nextFor('Demo nights', events), demo)
  for (const name of ['Founders Circle', 'Playbooks', 'Compete', 'Around BU and Boston', '']) assert.equal(nextFor(name, events), undefined)
})

// The names as content/about.ts has them (PROGRAMS). Not imported: that file's own imports have no
// extensions, which the tests' type check (tsconfig.node.json) doesn't take.
test('the about page’s own parts: build nights, firesides and demo night find theirs, the rest none', () => {
  const build = night('Build night', inDays(1))
  const fireside = night('Panel', inDays(2), { title: 'Fireside with a founder' })
  const demo = night('Demo night', inDays(3))
  const names = ['Build nights', 'Firesides', 'Demo night', 'Founders Circle', 'Playbooks', 'Compete', 'Around BU and Boston']
  assert.deepEqual(
    names.map((name) => nextFor(name, [demo, fireside, build])),
    [build, fireside, demo, undefined, undefined, undefined, undefined],
  )
})

test('the line says the day and the time', () => {
  assert.equal(nextLine(night('Build night', '2099-01-21')), 'Next up: Wednesday, January 21 · 6:00–8:00 PM')
  assert.equal(nextLine(night('Demo night', '2099-04-02', { time: '6:00–9:00 PM' })), 'Next up: Thursday, April 2 · 6:00–9:00 PM')
})

test('the line leaves the time off for a night without one', () => {
  assert.equal(nextLine(night('Build night', '2099-01-21', { time: ' ' })), 'Next up: Wednesday, January 21')
})

test('today and tomorrow are said as that', () => {
  assert.equal(nextLine(night('Build night', inDays(0))), 'Next up: Today · 6:00–8:00 PM')
  assert.equal(nextLine(night('Build night', inDays(1))), 'Next up: Tomorrow · 6:00–8:00 PM')
  assert.match(nextLine(night('Build night', inDays(2))), /^Next up: \w+day, \w+ \d{1,2} · 6:00–8:00 PM$/)
})
