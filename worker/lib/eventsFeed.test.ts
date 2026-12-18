// npm test: the /api/events.ics feed, against the real schema (lib/testDb.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eventsFeed } from './eventsFeed.ts'
import { testDb } from './testDb.ts'

const PUBLIC = 'published = 1 AND placeholder = 0'
const NOW = new Date('2026-12-06T19:00:00Z')

function seeded() {
  const db = testDb()
  db.exec(`
    INSERT INTO events (id, kind, title, date, time, place, text, placeholder, published, updated_at) VALUES
      (901, 'Build night', 'Proto Build Night', '2027-01-28', '6:00–8:00 PM', 'Spark!, CDS 2nd floor', 'Bring a project.', 0, 1, '2026-12-06 18:45:00'),
      (902, 'Social', 'Draft social', '2027-02-01', '7 PM', 'Somewhere', '', 0, 0, '2026-12-06 18:45:00'),
      (903, 'Panel', 'Sample panel', '2027-02-02', '7 PM', 'Somewhere', '', 1, 1, '2026-12-06 18:45:00'),
      (904, 'Fireside', 'Date only', '2027-02-03', 'TBA', 'Somewhere', '', 0, 1, '2026-12-06 18:45:00');
  `)
  return db
}

test('the feed holds published, non-sample events only', async () => {
  const ics = await eventsFeed(seeded().d1, 'https://proto.boston', PUBLIC, NOW)
  assert.ok(ics.includes('UID:event-901@bu-proto'))
  assert.ok(ics.includes('UID:event-904@bu-proto'))
  assert.ok(!ics.includes('UID:event-902@bu-proto'), 'unpublished stays out')
  assert.ok(!ics.includes('UID:event-903@bu-proto'), 'sample content stays out')
})

test('an event comes out in Boston time with its page, and the feed names itself', async () => {
  const ics = await eventsFeed(seeded().d1, 'https://proto.boston', PUBLIC, NOW)
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'))
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
  assert.ok(ics.includes('X-WR-CALNAME:Proto events'))
  assert.equal(ics.match(/BEGIN:VTIMEZONE/g)?.length, 1, 'one time zone for the whole feed')
  assert.ok(ics.includes('DTSTART;TZID=America/New_York:20270128T180000'))
  assert.ok(ics.includes('DTEND;TZID=America/New_York:20270128T200000'))
  assert.ok(ics.includes('LOCATION:Spark!\\, CDS 2nd floor'))
  assert.ok(ics.includes('URL:https://proto.boston/events/proto-build-night'))
  assert.ok(ics.includes('LAST-MODIFIED:20261206T184500Z'))
  // No clock time: an all-day event.
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270203'))
})

test('an edit keeps the UID, so a subscribed calendar updates the event instead of adding one', async () => {
  const db = seeded()
  const before = await eventsFeed(db.d1, 'https://proto.boston', PUBLIC, NOW)
  db.exec(`UPDATE events SET time = '6:30–8:30 PM', updated_at = '2026-12-07 10:00:00' WHERE id = 901`)
  const after = await eventsFeed(db.d1, 'https://proto.boston', PUBLIC, NOW)
  assert.equal(after.match(/UID:event-901@bu-proto/g)?.length, 1)
  assert.ok(before.includes('T180000') && after.includes('DTSTART;TZID=America/New_York:20270128T183000'))
  assert.ok(after.includes('LAST-MODIFIED:20261207T100000Z'))
})

test('an unpublished or deleted event leaves the feed', async () => {
  const db = seeded()
  db.exec(`UPDATE events SET published = 0 WHERE id = 901; DELETE FROM events WHERE id = 904`)
  const ics = await eventsFeed(db.d1, 'https://proto.boston', PUBLIC, NOW)
  assert.ok(!ics.includes('event-901@') && !ics.includes('event-904@'))
})
