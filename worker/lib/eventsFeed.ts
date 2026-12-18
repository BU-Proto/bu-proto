// The feed of every public event, /api/events.ics: what a calendar subscribes to so Proto's events
// show up there and stay current. Built from the same rows as /events, by shared/calendar.ts.

import { eventsToIcs } from '../../shared/calendar.ts'
import { slugOf } from '../../shared/slug.ts'

interface EventRow {
  id: number
  title: string
  date: string
  time: string
  place: string
  text: string
  updated_at: string
}

/**
 * The feed's text. `where` picks the public rows (lib/content.ts's PUBLIC_ROWS: published, and not
 * sample content); `origin` is the site's, for each event's page link.
 */
export async function eventsFeed(db: D1Database, origin: string, where: string, now = new Date()): Promise<string> {
  const { results } = await db
    .prepare(`SELECT id, title, date, time, place, text, updated_at FROM events WHERE ${where} ORDER BY date, id`)
    .all<EventRow>()
  const events = results.map((row) => ({ ...row, updatedAt: row.updated_at }))
  return eventsToIcs(events, (event) => `${origin}/events/${slugOf(event.title)}`, now)
}
