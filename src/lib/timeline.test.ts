// npm test: the events page's timeline puts events in the right part and month, shows a weekly run
// as a run, gives each event the right word of state, and lights the line exactly as far as it's read.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daysBetween, isFireside, isRepeat, litCount, readLine, splitTimeline, timelineTag, type TimelineEvent } from './timeline.ts'

const TODAY = '2027-01-20'

const event = (id: number, date: string, more: Partial<TimelineEvent> = {}): TimelineEvent => ({
  id,
  kind: 'Build night',
  title: `Build Night #${id}`,
  date,
  text: 'Open to everyone, with food.',
  photo: null,
  gallery: [],
  inviteOnly: false,
  ...more,
})

test('days between two ISO days, either way', () => {
  assert.equal(daysBetween(TODAY, TODAY), 0)
  assert.equal(daysBetween(TODAY, '2027-01-21'), 1)
  assert.equal(daysBetween(TODAY, '2027-01-13'), -7)
  assert.equal(daysBetween('2027-02-27', '2027-03-01'), 2)
})

test('what is coming runs soonest first, what is over newest first, each in months', () => {
  const events = [
    event(5, '2027-02-04'),
    event(1, '2026-11-17'),
    event(3, '2027-01-28'),
    event(2, '2026-11-20'),
    event(4, TODAY),
    event(6, '2026-10-02'),
  ]
  const { upcoming, past, next } = splitTimeline(events, TODAY)
  assert.deepEqual(
    upcoming.map((month) => [month.month, month.events.map((one) => one.id)]),
    [
      ['2027-01-01', [4, 3]],
      ['2027-02-01', [5]],
    ],
  )
  assert.deepEqual(
    past.map((month) => [month.month, month.events.map((one) => one.id)]),
    [
      ['2026-11-01', [2, 1]],
      ['2026-10-01', [6]],
    ],
  )
  // Tonight's event is still coming, and it's the next one.
  assert.equal(next?.id, 4)
})

test('many events on one day keep the order they were added in', () => {
  const { upcoming } = splitTimeline([event(9, '2027-01-28'), event(7, '2027-01-28'), event(8, '2027-01-28')], TODAY)
  assert.deepEqual(upcoming[0]?.events.map((one) => one.id), [7, 8, 9])
})

test('no events, or none to come, leave the parts empty', () => {
  assert.deepEqual(splitTimeline([], TODAY), { upcoming: [], past: [], next: null })
  const onlyPast = splitTimeline([event(1, '2026-11-17')], TODAY)
  assert.equal(onlyPast.upcoming.length, 0)
  assert.equal(onlyPast.next, null)
})

test('a night like the one before it is a repeat, unless it has photos or says something new', () => {
  const first = event(1, '2027-01-21')
  assert.equal(isRepeat(first, undefined), false)
  assert.equal(isRepeat(event(2, '2027-01-28'), first), true)
  assert.equal(isRepeat(event(2, '2027-01-28', { text: 'Demo prep this week.' }), first), false)
  assert.equal(isRepeat(event(2, '2027-01-28', { photo: '/photo.jpg' }), first), false)
  assert.equal(isRepeat(event(2, '2027-01-28', { gallery: ['/one.jpg'] }), first), false)
  assert.equal(isRepeat(event(2, '2027-01-28', { kind: 'Workshop' }), first), false)
  // Two of a kind with no words at all are a run too.
  assert.equal(isRepeat(event(2, '2027-01-28', { text: undefined }), event(1, '2027-01-21', { text: '' })), true)
})

test('each event gets the one word of state that matters most', () => {
  const nextId = 3
  assert.equal(timelineTag(event(1, TODAY), TODAY, 1), 'today')
  assert.equal(timelineTag(event(3, '2027-01-25'), TODAY, nextId), 'next')
  assert.equal(timelineTag(event(4, '2027-01-24', { inviteOnly: true }), TODAY, nextId), 'inviteOnly')
  assert.equal(timelineTag(event(5, '2027-01-26'), TODAY, nextId), 'thisWeek')
  assert.equal(timelineTag(event(6, '2027-01-27'), TODAY, nextId), null)
  assert.equal(timelineTag(event(7, '2026-11-17'), TODAY, nextId), null)
  assert.equal(timelineTag(event(8, '2026-11-17', { gallery: ['/one.jpg'] }), TODAY, nextId), 'photos')
})

test('firesides are firesides by kind, or panels named so', () => {
  assert.equal(isFireside({ kind: 'Fireside', title: 'Kent Bennett' }), true)
  assert.equal(isFireside({ kind: 'Panel', title: 'Fireside with Eric Silver' }), true)
  assert.equal(isFireside({ kind: 'Panel', title: 'Founders panel' }), false)
})

test('the read line holds mid-page and slides to the foot of the screen over the last stretch', () => {
  assert.equal(readLine(0.55, 5000, 900, 0.6), 0.55)
  assert.equal(readLine(0.55, 540, 900, 0.6), 0.55)
  const half = readLine(0.55, 270, 900, 0.6)
  assert.ok(half > 0.55 && half < 0.96, String(half))
  assert.equal(readLine(0.55, 0, 900, 0.6), 0.96)
  // It moves on steadily as the end comes, never back.
  let last = 0
  for (let left = 600; left >= 0; left -= 10) {
    const at = readLine(0.55, left, 900, 0.6)
    assert.ok(at >= last)
    last = at
  }
})

test('the marks lit are exactly those the line has reached, scrolling either way', () => {
  const offsets = [10, 120, 240, 600, 610]
  assert.equal(litCount(offsets, 0), 0)
  assert.equal(litCount(offsets, 10), 1)
  assert.equal(litCount(offsets, 605), 4)
  assert.equal(litCount(offsets, 9999), 5)
  // From any earlier count, up or down, it lands on the same answer.
  for (const from of [0, 2, 5]) {
    assert.equal(litCount(offsets, 239, from), 2)
    assert.equal(litCount(offsets, 240, from), 3)
  }
  assert.equal(litCount([], 100, 3), 0)
})
