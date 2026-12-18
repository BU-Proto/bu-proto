// Fills the local database (the one `npm run dev` serves) with the content the live site shows:
// every published event, hackathon, win and role at proto.boston, read from its public API, so a
// page in development reads as the real one. The sample rows the local database is seeded with
// (placeholder = 1) are unpublished rather than deleted, so they stop showing and can come back:
//
//   UPDATE events SET published = 1 WHERE placeholder = 1   (and the same for the other tables)
//
// Only what the public API serves is read, so nothing private (applications, members, email) is
// pulled. Rows keep their live id, so a link to /wins/<id> is the same here as there; a local row
// with the same id is replaced. Pictures stay where the live rows point (Devpost, Luma, the site).
//
//   node scripts/pull-live-content.ts             fills .wrangler/state, the dev server's default
//   PROTO_STATE_DIR=… node scripts/…              fills the state a dev server started with it uses
//   SITE=https://… node scripts/…                 reads another deployment instead of proto.boston

import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CONTENT_RESOURCES, RESOURCE_SPECS, type FieldSpec } from '../shared/api.ts'

const SITE = (process.env.SITE ?? 'https://proto.boston').replace(/\/$/, '')

/** A value as its column holds it (as worker/lib/content.ts's toColumn has it). */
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

/** A value written into SQL. */
function literal(value: unknown): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL'
  return `'${String(value).replaceAll("'", "''")}'`
}

const statements: string[] = []
const counts: string[] = []
for (const resource of CONTENT_RESOURCES) {
  const spec = RESOURCE_SPECS[resource]
  const response = await fetch(`${SITE}/api/content/${resource}`, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`${SITE}/api/content/${resource}: ${response.status}`)
  const { items } = (await response.json()) as { items: Record<string, unknown>[] }
  statements.push(`UPDATE ${spec.table} SET published = 0 WHERE placeholder = 1;`)
  const columns = ['id', ...spec.fields.map((field) => field.column), 'created_at', 'updated_at']
  for (const item of items) {
    const values = [item.id, ...spec.fields.map((field) => toColumn(field, item[field.key])), item.createdAt, item.updatedAt]
    statements.push(`INSERT OR REPLACE INTO ${spec.table} (${columns.join(', ')}) VALUES (${values.map(literal).join(', ')});`)
  }
  counts.push(`${items.length} ${spec.label.toLowerCase()}`)
}

const dir = mkdtempSync(join(tmpdir(), 'proto-pull-'))
const file = join(dir, 'live-content.sql')
writeFileSync(file, statements.join('\n') + '\n')
const persist = process.env.PROTO_STATE_DIR ? ['--persist-to', process.env.PROTO_STATE_DIR] : []
try {
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'bu-proto', '--local', ...persist, `--file=${file}`], { stdio: 'inherit' })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(`Pulled from ${SITE}: ${counts.join(', ')}. The local sample rows are unpublished.`)
