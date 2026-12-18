import { CONTENT_RESOURCES, RESOURCE_SPECS, type ContentResource, type FieldSpec, type ResourceSpec } from '../../shared/api'
import { ApiError } from './http'

// Content tables are described once, in RESOURCE_SPECS; everything here reads them so the four
// resources share one code path. Table and column names only ever come from the spec.

export type DbRow = Record<string, unknown>
export type Item = Record<string, unknown>

/**
 * Which rows the public site may see. Sample rows (placeholder = 1) stay visible under `vite dev`,
 * where they fill the pages while there's no real content; import.meta.env.DEV is false in builds,
 * so the deployed site serves only real, published rows.
 */
export const PUBLIC_ROWS = import.meta.env.DEV ? 'published = 1' : 'published = 1 AND placeholder = 0'

/** The spec for a :resource param, or 404. */
export function specFor(resource: string): ResourceSpec {
  if (!(CONTENT_RESOURCES as readonly string[]).includes(resource)) throw new ApiError(404, 'Not found.')
  return RESOURCE_SPECS[resource as ContentResource]
}

/**
 * What to select (and RETURN) for admin views. Events carry their RSVP count and roles their
 * application count, so the portal can show them without a request per row.
 */
export function adminSelect(spec: ResourceSpec): string {
  if (spec.resource === 'events') return `*, (SELECT COUNT(*) FROM rsvps WHERE rsvps.event_id = ${spec.table}.id) AS rsvp_count`
  // Who sent a win in (from Discord, say), under a name only admin views select, so it never
  // reaches the public site through SELECT *.
  if (spec.resource === 'wins') return '*, submitted_by AS sent_in_by'
  if (spec.resource === 'roles') {
    return `*, (SELECT COUNT(*) FROM role_applications WHERE role_applications.role_id = ${spec.table}.id) AS application_count,
      (SELECT COUNT(*) FROM role_holders WHERE role_holders.role_id = ${spec.table}.id) AS holder_count`
  }
  return '*'
}

function fromColumn(field: FieldSpec, value: unknown): unknown {
  switch (field.type) {
    case 'boolean':
      return value === 1 || value === true
    case 'number':
      return Number(value)
    case 'list':
    case 'links':
    case 'people':
    case 'images':
      return parseList(value)
    case 'checks':
      return parseChecks(field, value)
    default:
      return value ?? null
  }
}

/** "partnerships,fund" → the options it names, in the options' order, ignoring anything unknown. */
function parseChecks(field: FieldSpec, value: unknown): string[] {
  const picked = new Set(String(value ?? '').split(',').map((part) => part.trim()))
  return (field.options ?? []).filter((option) => picked.has(option))
}

// A hand-edited row with bad JSON shouldn't take the whole list down.
function parseList(value: unknown): unknown[] {
  try {
    const parsed: unknown = JSON.parse(String(value))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function toColumn(field: FieldSpec, value: unknown): string | number | null {
  switch (field.type) {
    case 'boolean':
      return value ? 1 : 0
    case 'list':
    case 'links':
    case 'people':
    case 'images':
      return JSON.stringify(value ?? [])
    case 'checks':
      return Array.isArray(value) ? [...new Set(value.map(String))].join(',') : ''
    default:
      return (value as string | number | null | undefined) ?? null
  }
}

/** A D1 row as the API object: field keys, plus id/createdAt/updatedAt (and rsvpCount, applicationCount, holderCount or sentInBy when selected). */
export function rowToItem(spec: ResourceSpec, row: DbRow): Item {
  const item: Item = { id: row.id }
  for (const field of spec.fields) item[field.key] = fromColumn(field, row[field.column])
  item.createdAt = row.created_at
  item.updatedAt = row.updated_at
  if ('rsvp_count' in row) item.rsvpCount = Number(row.rsvp_count)
  if ('application_count' in row) item.applicationCount = Number(row.application_count)
  if ('holder_count' in row) item.holderCount = Number(row.holder_count)
  if ('sent_in_by' in row) item.sentInBy = String(row.sent_in_by ?? '')
  return item
}

/** Columns and bound values for a validated input, in spec order. */
export function inputToColumns(spec: ResourceSpec, input: Item): { columns: string[]; values: (string | number | null)[] } {
  return {
    columns: spec.fields.map((field) => field.column),
    values: spec.fields.map((field) => toColumn(field, input[field.key])),
  }
}
