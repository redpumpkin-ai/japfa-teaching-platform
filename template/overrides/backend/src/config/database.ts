// Provided (course platform): the workshop repo uses Node's built-in `node:sqlite`, which is not
// available inside the browser runtime this course runs in. This file keeps the same
// `DatabaseSync`-style API (exec / prepare().all|get|run / close) on top of sql.js — the real
// SQLite engine compiled to WebAssembly — and stores the database in the same file
// (data/stockflow.sqlite). Participant code in queries/ and services/ is unchanged.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createRequire } from 'node:module'
import type { DatabaseSync as NodeDatabaseSync } from 'node:sqlite'
import { env } from './env.js'

type SqlValue = string | number | bigint | Uint8Array | null
type SqlJsStatement = {
  bind(values: SqlValue[]): boolean
  step(): boolean
  getAsObject(): Record<string, SqlValue>
  free(): boolean
}
type SqlJsDatabase = {
  exec(sql: string): unknown
  prepare(sql: string): SqlJsStatement
  getRowsModified(): number
  export(): Uint8Array
  close(): void
}
type SqlJsStatic = { Database: new (data?: Uint8Array) => SqlJsDatabase }

const require = createRequire(import.meta.url)
const initSqlJs = require('sql.js') as (config?: object) => Promise<SqlJsStatic>
const SQL = await initSqlJs()

const CONNECTION_PRAGMAS = 'PRAGMA foreign_keys = ON;'
const toParams = (params: unknown[]): SqlValue[] =>
  params.map((value) =>
    value === undefined ? null : typeof value === 'boolean' ? Number(value) : (value as SqlValue),
  )

class StatementSync {
  constructor(
    private owner: DatabaseSync,
    private sql: string,
  ) {}

  all(...params: unknown[]): Record<string, SqlValue>[] {
    return this.owner.withStatement(this.sql, params, (stmt) => {
      const rows: Record<string, SqlValue>[] = []
      while (stmt.step()) rows.push(stmt.getAsObject())
      return rows
    })
  }

  get(...params: unknown[]): Record<string, SqlValue> | undefined {
    return this.owner.withStatement(this.sql, params, (stmt) =>
      stmt.step() ? stmt.getAsObject() : undefined,
    )
  }

  run(...params: unknown[]): { changes: number; lastInsertRowid: number } {
    const result = this.owner.withStatement(this.sql, params, (stmt) => {
      while (stmt.step()) {
        /* drain */
      }
      return this.owner.lastChange()
    })
    this.owner.persist()
    return result
  }
}

export class DatabaseSync {
  private db: SqlJsDatabase
  private loadedMtime = 0
  private inTransaction = false

  constructor(private path: string) {
    this.db = this.load()
  }

  private load(): SqlJsDatabase {
    const db = existsSync(this.path)
      ? new SQL.Database(readFileSync(this.path))
      : new SQL.Database()
    this.loadedMtime = existsSync(this.path) ? statSync(this.path).mtimeMs : 0
    db.exec(CONNECTION_PRAGMAS)
    return db
  }

  // Another process (API server, test runner, setup script) may have written the file.
  private refresh() {
    if (this.inTransaction || !existsSync(this.path)) return
    const mtime = statSync(this.path).mtimeMs
    if (mtime !== this.loadedMtime) {
      this.db.close()
      this.db = this.load()
    }
  }

  withStatement<T>(sql: string, params: unknown[], use: (stmt: SqlJsStatement) => T): T {
    this.refresh()
    const stmt = this.db.prepare(sql)
    try {
      if (params.length) stmt.bind(toParams(params))
      return use(stmt)
    } finally {
      stmt.free()
    }
  }

  lastChange() {
    const changes = this.db.getRowsModified()
    const row = this.db.prepare('SELECT last_insert_rowid() AS id')
    row.step()
    const lastInsertRowid = Number(row.getAsObject().id)
    row.free()
    return { changes, lastInsertRowid }
  }

  exec(sql: string): void {
    const command = sql.trim().toUpperCase()
    if (command.startsWith('BEGIN')) {
      this.refresh()
      this.inTransaction = true
      this.db.exec(sql.replace(/IMMEDIATE|EXCLUSIVE/i, ''))
      return
    }
    // WAL and busy_timeout are file-locking settings with no meaning for an in-memory engine.
    if (command.startsWith('PRAGMA') && /journal_mode|busy_timeout/i.test(sql)) {
      this.db.exec(CONNECTION_PRAGMAS)
      return
    }
    this.refresh()
    this.db.exec(sql)
    if (command.startsWith('COMMIT') || command.startsWith('ROLLBACK')) this.inTransaction = false
    this.persist()
  }

  prepare(sql: string): StatementSync {
    return new StatementSync(this, sql)
  }

  persist() {
    if (this.inTransaction) return
    mkdirSync(dirname(this.path), { recursive: true })
    writeFileSync(this.path, this.db.export())
    this.loadedMtime = statSync(this.path).mtimeMs
    // sql.js reopens the connection inside export(), which resets connection pragmas.
    this.db.exec(CONNECTION_PRAGMAS)
  }

  close() {
    this.db.close()
  }
}

let instance: DatabaseSync | undefined
// Typed as node:sqlite's DatabaseSync so the repo's query helpers typecheck unchanged.
export function getDatabase(path = env.databasePath): NodeDatabaseSync {
  if (!instance) {
    mkdirSync(dirname(path), { recursive: true })
    instance = new DatabaseSync(path)
    instance.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
  }
  return instance as unknown as NodeDatabaseSync
}
export function closeDatabase() {
  instance?.close()
  instance = undefined
}
