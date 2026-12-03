// For tests only: D1's API over Node's built-in SQLite, with this repo's migrations applied, so
// SQL (a migration's backfill, the queries in lib/roles.ts) runs against the real schema instead of
// a mock. Only what the code under test uses: prepare/bind/first/all/run and batch.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

type Param = string | number | null

class Statement {
  readonly sql: string
  private readonly db: DatabaseSync
  private readonly params: Param[]

  constructor(db: DatabaseSync, sql: string, params: Param[] = []) {
    this.db = db
    this.sql = sql
    this.params = params
  }

  bind(...params: unknown[]) {
    return new Statement(
      this.db,
      this.sql,
      params.map((param) => (param === undefined ? null : (param as Param))),
    )
  }

  async first<T>(): Promise<T | null> {
    return ((this.db.prepare(this.sql).get(...this.params) as T | undefined) ?? null) as T | null
  }

  async all<T>(): Promise<{ results: T[]; meta: Record<string, unknown> }> {
    return {
      results: this.db.prepare(this.sql).all(...this.params) as T[],
      meta: {},
    }
  }

  async run(): Promise<{ meta: { changes: number } }> {
    const result = this.db.prepare(this.sql).run(...this.params)
    return { meta: { changes: Number(result.changes) } }
  }

  /** What batch() runs: every statement as a query, the way D1 answers a batch. */
  allSync(): { results: unknown[] } {
    const statement = this.db.prepare(this.sql)
    // A statement that returns no columns (an UPDATE without RETURNING) can't be read with all().
    return statement.columns().length ? { results: statement.all(...this.params) } : (statement.run(...this.params), { results: [] })
  }
}

const MIGRATIONS = join(import.meta.dirname, '..', '..', 'migrations')

/** The migration files in order, optionally only those before a given number (e.g. 26). */
export function migrationFiles(before?: number): string[] {
  return readdirSync(MIGRATIONS)
    .filter((name) => /^\d{4}_.*\.sql$/.test(name))
    .filter((name) => before === undefined || Number(name.slice(0, 4)) < before)
    .sort()
}

export interface TestDb {
  /** Pass as env.DB. */
  d1: D1Database
  /** Run raw SQL: setup rows, or a migration by file name. */
  exec: (sql: string) => void
  migrate: (file: string) => void
  raw: DatabaseSync
}

/** A fresh in-memory database with the migrations applied (all of them, or those before `before`). */
export function testDb(before?: number): TestDb {
  const raw = new DatabaseSync(':memory:')
  raw.exec('PRAGMA foreign_keys = ON')
  const migrate = (file: string) => raw.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
  for (const file of migrationFiles(before)) migrate(file)
  const d1 = {
    prepare: (sql: string) => new Statement(raw, sql),
    batch: async (statements: Statement[]) => {
      raw.exec('BEGIN')
      try {
        const results = statements.map((statement) => statement.allSync())
        raw.exec('COMMIT')
        return results
      } catch (error) {
        raw.exec('ROLLBACK')
        throw error
      }
    },
  } as unknown as D1Database
  return { d1, exec: (sql) => raw.exec(sql), migrate, raw }
}
