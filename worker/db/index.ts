import { type AnyColumn, getTableColumns, getTableName, sql } from "drizzle-orm"
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1"
import type { BatchItem } from "drizzle-orm/batch"
import type { SQLiteTable } from "drizzle-orm/sqlite-core"
import init from "../../migrations/0000_init.sql"
import peopleDetails from "../../migrations/0001_people_details.sql"
import dropStocktakes from "../../migrations/0002_drop_stocktakes.sql"

export * from "./schema.ts"
export type Db = DrizzleD1Database & { $client: D1Database }
export type Statement = BatchItem<"sqlite">

let db: Db | undefined
/** One client per isolate. It holds no state from any request, only the binding. */
export const connect = (env: Env): Db => (db ??= drizzle(env.DB))

/**
 * Runs writes in one round trip and one transaction: all of them apply, or none do.
 * Don't batch reads. D1 returns batched rows as objects, so when a join selects two
 * columns with the same name, one overwrites the other. Use `Promise.all` for those.
 */
export async function batch(db: Db, statements: Statement[]): Promise<void> {
  if (statements.length) await db.batch(statements as [Statement, ...Statement[]])
}

/** `column IN (list)` as a single bound parameter, because D1 allows only 100 per statement. */
export const inList = (column: AnyColumn, values: readonly string[]) =>
  sql`${column} in (select value from json_each(${JSON.stringify(values)}))`

/**
 * Inserts any number of rows with one statement and one bound parameter, by
 * passing them as JSON. An ordinary multi-row insert would run into D1's limit
 * of 100 parameters after a handful of rows.
 * Every row must have the same keys; columns that are left out get their database default.
 */
export function insertMany<T extends SQLiteTable>(db: Db, table: T, rows: T["$inferInsert"][], onConflict = ""): Statement[] {
  if (!rows.length) return []
  const columns = Object.entries(getTableColumns(table)).filter(([key]) => key in rows[0]!)
  const values = rows.map((row) =>
    columns.map(([key, column]) => {
      const value = (row as Record<string, unknown>)[key]
      return value == null ? null : column.mapToDriverValue(value)
    }))
  const names = sql.join(columns.map(([, column]) => sql.identifier(column.name)), sql`, `)
  const picks = sql.join(columns.map((_, i) => sql.raw(`value ->> ${i}`)), sql`, `)
  // `where true` keeps SQLite from reading ON CONFLICT as part of a join.
  const insert = db.run(sql`insert into ${sql.identifier(getTableName(table))} (${names}) select ${picks} from json_each(${JSON.stringify(values)}) where true ${sql.raw(onConflict)}`)
  // Drizzle's D1 batch binds parameters on `stmt`, but leaves it off raw statements like this one.
  return [Object.assign(insert, { stmt: db.$client.prepare(insert.getQuery().sql) })]
}

/** Append new migrations here, in order. Never edit one that has shipped. */
const MIGRATIONS: [name: string, sql: string][] = [["0000_init", init], ["0001_people_details", peopleDetails], ["0002_drop_stocktakes", dropStocktakes]]

/** Only ever flips to true, so sharing it between requests in an isolate is safe. */
let migrated = false

/**
 * Brings the database up to date on the first request after a deploy, which means
 * a plain `wrangler deploy` is a complete release. Each migration runs in one
 * transaction that begins by claiming its name, so if two isolates race, the
 * loser rolls back untouched.
 */
export async function ensureMigrated(env: Env): Promise<void> {
  if (migrated) return
  await env.DB.prepare("create table if not exists _migrations (name text primary key, applied_at integer not null)").run()
  const { results } = await env.DB.prepare("select name from _migrations").all<{ name: string }>()
  const applied = new Set(results.map((r) => r.name))
  for (const [name, source] of MIGRATIONS) {
    if (applied.has(name)) continue
    const statements = source.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)
    try {
      await env.DB.batch([
        env.DB.prepare("insert into _migrations (name, applied_at) values (?, ?)").bind(name, Date.now()),
        ...statements.map((s) => env.DB.prepare(s)),
      ])
      console.log(JSON.stringify({ message: "migration applied", name }))
    } catch (error) {
      const row = await env.DB.prepare("select 1 from _migrations where name = ?").bind(name).first()
      if (!row) throw error
    }
  }
  migrated = true
}
