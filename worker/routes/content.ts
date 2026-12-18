import { Hono, type Context } from 'hono'
import { CONTENT_INPUTS, type ResourceSpec, type Rsvp } from '../../shared/api'
import { NAME_FIELDS, slugOf, type NamedResource } from '../../shared/slug'
import { adminSelect, inputToColumns, PUBLIC_ROWS, rowToItem, specFor, type DbRow, type Item } from '../lib/content'
import { eventsFeed } from '../lib/eventsFeed'
import { ApiError, idParam, readBody } from '../lib/http'
import type { AppEnv } from '../types'
import { guardRoleChange } from './team'

// Content the portal edits (events, hackathons, wins, roles), driven by RESOURCE_SPECS, plus the
// admin view of event RSVPs. Who holds a role is routes/team.ts.

const app = new Hono<AppEnv>()

const KIND_NAMES: Record<NamedResource, string> = { events: 'event', wins: 'win', roles: 'role' }

/**
 * Validate a content body against its schema, plus the rules a single field can't express. `id`
 * is the row being edited, if it's an edit.
 */
async function readContent(c: Context<AppEnv>, spec: ResourceSpec, id?: number): Promise<Item> {
  const input = (await readBody(c, CONTENT_INPUTS[spec.resource])) as Item
  if (spec.resource === 'hackathons' && String(input.ends) < String(input.starts)) {
    throw new ApiError(400, 'Check the highlighted fields.', { ends: 'Ends before it starts' })
  }
  if (spec.resource in NAME_FIELDS) await assertOwnName(c, spec.resource as NamedResource, input, id)
  // Only a board role's areas count (shared/access.ts); keep the others from carrying stale ones.
  if (spec.resource === 'roles' && input.tier !== 'board') input.areas = []
  return input
}

/**
 * Event, win and role pages live at their name (/events/spring-demo-night), so no two of one kind
 * may come out the same in a URL, drafts included, or one would hide the other once published.
 */
async function assertOwnName(c: Context<AppEnv>, resource: NamedResource, input: Item, id?: number) {
  const field = NAME_FIELDS[resource]
  const slug = slugOf(String(input[field] ?? ''))
  if (!slug) throw new ApiError(400, 'Check the highlighted fields.', { [field]: 'Needs at least one letter or number' })
  const { results } = await c.env.DB.prepare(`SELECT id, ${field} AS name FROM ${resource} WHERE id IS NOT ?`)
    .bind(id ?? null)
    .all<{ id: number; name: string }>()
  const taken = results.find((row) => slugOf(row.name) === slug)
  if (taken) {
    throw new ApiError(409, 'Check the highlighted fields.', {
      [field]: `Another ${KIND_NAMES[resource]} is called “${taken.name}”. The name is its web address, so give this one its own.`,
    })
  }
}

// Every public event as one iCalendar feed, for calendars to subscribe to. Same rows as /events.
app.get('/api/events.ics', async (c) => {
  const body = await eventsFeed(c.env.DB, new URL(c.req.url).origin, PUBLIC_ROWS)
  return c.body(body, 200, {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="proto-events.ics"',
    'Cache-Control': 'public, max-age=300',
  })
})

// Public site: published rows only. no-store so an edit in the portal shows up on the next load.
app.get('/api/content/:resource', async (c) => {
  const spec = specFor(c.req.param('resource'))
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM ${spec.table} WHERE ${PUBLIC_ROWS} ORDER BY ${spec.orderBy}`,
  ).all<DbRow>()
  c.header('Cache-Control', 'no-store')
  return c.json({ items: results.map((row) => rowToItem(spec, row)) })
})

// One published row, for detail pages like /wins/:id.
app.get('/api/content/:resource/:id', async (c) => {
  const spec = specFor(c.req.param('resource'))
  const row = await c.env.DB.prepare(`SELECT * FROM ${spec.table} WHERE id = ? AND ${PUBLIC_ROWS}`)
    .bind(idParam(c))
    .first<DbRow>()
  if (!row) throw new ApiError(404, 'Not found.')
  c.header('Cache-Control', 'no-store')
  return c.json({ item: rowToItem(spec, row) })
})

app.get('/api/admin/content/:resource', async (c) => {
  const spec = specFor(c.req.param('resource'))
  const { results } = await c.env.DB.prepare(`SELECT ${adminSelect(spec)} FROM ${spec.table} ORDER BY ${spec.orderBy}`).all<DbRow>()
  return c.json({ items: results.map((row) => rowToItem(spec, row)) })
})

app.post('/api/admin/content/:resource', async (c) => {
  const spec = specFor(c.req.param('resource'))
  const { columns, values } = inputToColumns(spec, await readContent(c, spec))
  const row = await c.env.DB.prepare(
    `INSERT INTO ${spec.table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
     RETURNING ${adminSelect(spec)}`,
  )
    .bind(...values)
    .first<DbRow>()
  if (!row) throw new ApiError(500, 'Could not save that.')
  return c.json({ item: rowToItem(spec, row) }, 201)
})

app.put('/api/admin/content/:resource/:id', async (c) => {
  const spec = specFor(c.req.param('resource'))
  const id = idParam(c)
  const input = await readContent(c, spec, id)
  if (spec.resource === 'roles') await guardRoleChange(c, id, { tier: String(input.tier) })
  const { columns, values } = inputToColumns(spec, input)
  const row = await c.env.DB.prepare(
    `UPDATE ${spec.table} SET ${columns.map((column) => `${column} = ?`).join(', ')}, updated_at = datetime('now')
     WHERE id = ? RETURNING ${adminSelect(spec)}`,
  )
    .bind(...values, id)
    .first<DbRow>()
  if (!row) throw new ApiError(404, 'Not found.')
  return c.json({ item: rowToItem(spec, row) })
})

app.delete('/api/admin/content/:resource/:id', async (c) => {
  const spec = specFor(c.req.param('resource'))
  const id = idParam(c)
  if (spec.resource === 'roles') await guardRoleChange(c, id, null)
  const { meta } = await c.env.DB.prepare(`DELETE FROM ${spec.table} WHERE id = ?`).bind(id).run()
  if (!meta.changes) throw new ApiError(404, 'Not found.')
  return c.body(null, 204)
})

app.get('/api/admin/events/:id/rsvps', async (c) => {
  const id = idParam(c)
  const event = await c.env.DB.prepare('SELECT 1 FROM events WHERE id = ?').bind(id).first()
  if (!event) throw new ApiError(404, 'Not found.')
  const { results } = await c.env.DB.prepare(
    'SELECT id, event_id, name, email, created_at FROM rsvps WHERE event_id = ? ORDER BY created_at ASC, id ASC',
  )
    .bind(id)
    .all<{ id: number; event_id: number; name: string; email: string; created_at: string }>()
  const items: Rsvp[] = results.map((row) => ({
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
  }))
  return c.json({ items })
})

app.delete('/api/admin/rsvps/:id', async (c) => {
  const { meta } = await c.env.DB.prepare('DELETE FROM rsvps WHERE id = ?').bind(idParam(c)).run()
  if (!meta.changes) throw new ApiError(404, 'Not found.')
  return c.body(null, 204)
})

export default app
