import { AsyncLocalStorage } from 'node:async_hooks'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'
import { COLUMNS, SCHEMA, SCHEMA_EXTRA } from './schema.js'

/**
 * Stratul de acces la date.
 *
 * Aceleași interogări rulează pe două motoare, ambele SQLite:
 *   - local și în teste: modulul nativ `node:sqlite`, fără nicio dependență;
 *   - în producție fără disc (Vercel): Turso prin HTTP, cu clientul pur JS.
 *
 * Interfața este asincronă în ambele cazuri, pentru că accesul prin HTTP nu
 * poate fi sincron.
 */

/** Tranzacția activă pe firul curent de execuție, dacă există. */
const activeTx = new AsyncLocalStorage()

let driver = null

/* ---------------------------------------------------------------
   Driver: node:sqlite (fișier local sau memorie)
--------------------------------------------------------------- */
async function createLocalDriver() {
  const { DatabaseSync } = await import('node:sqlite')

  if (config.databaseFile !== ':memory:') {
    fs.mkdirSync(path.dirname(config.databaseFile), { recursive: true })
  }

  const db = new DatabaseSync(config.databaseFile)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(SCHEMA)
  db.exec(SCHEMA_EXTRA)

  const execute = (sql, params = []) => {
    const statement = db.prepare(sql)
    if (statement.all) {
      // `all` funcționează și pentru scriere: întoarce o listă goală.
      const isRead = /^\s*(select|with|pragma)/i.test(sql)
      if (isRead) return { rows: statement.all(...params), changes: 0 }
    }
    const info = statement.run(...params)
    return { rows: [], changes: Number(info.changes ?? 0) }
  }

  return {
    execute: async (sql, params) => execute(sql, params),
    begin: async () => {
      db.exec('BEGIN')
      return {
        execute: async (sql, params) => execute(sql, params),
        commit: async () => db.exec('COMMIT'),
        rollback: async () => db.exec('ROLLBACK')
      }
    },
    close: async () => db.close()
  }
}

/* ---------------------------------------------------------------
   Driver: Turso / libSQL prin HTTP
--------------------------------------------------------------- */
async function createRemoteDriver() {
  const { createClient } = await import('@libsql/client/web')

  const client = createClient({
    url: config.turso.url,
    authToken: config.turso.token
  })

  // Schema se aplică o singură dată; `IF NOT EXISTS` o face idempotentă.
  await client.executeMultiple(SCHEMA)
  await client.executeMultiple(SCHEMA_EXTRA)

  const toResult = (result) => ({
    rows: result.rows.map((row) => ({ ...row })),
    changes: Number(result.rowsAffected ?? 0)
  })

  return {
    execute: async (sql, args = []) => toResult(await client.execute({ sql, args })),
    begin: async () => {
      const transaction = await client.transaction('write')
      return {
        execute: async (sql, args = []) => toResult(await transaction.execute({ sql, args })),
        commit: () => transaction.commit(),
        rollback: () => transaction.rollback()
      }
    },
    close: async () => client.close()
  }
}

/**
 * Adaugă coloanele apărute după crearea bazei.
 *
 * SQLite nu are `ADD COLUMN IF NOT EXISTS`, deci întrebăm întâi ce coloane
 * există deja. Rulează la fiecare pornire, dar este ieftin și idempotent.
 */
async function migrate(handle) {
  const known = new Map()

  for (const { table, column, definition } of COLUMNS) {
    if (!known.has(table)) {
      const { rows } = await handle.execute(`PRAGMA table_info(${table})`)
      known.set(table, new Set(rows.map((row) => row.name)))
    }

    if (known.get(table).has(column)) continue

    await handle.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
    known.get(table).add(column)
  }
}

/** Deschide conexiunea o singură dată și aplică schema. */
export async function initDb() {
  if (!driver) {
    driver = config.turso.url ? await createRemoteDriver() : await createLocalDriver()
    await migrate(driver)
  }
  return driver
}

const target = async () => activeTx.getStore() ?? (await initDb())

/* ---------------------------------------------------------------
   API folosit de servicii
--------------------------------------------------------------- */

/** Toate rândurile unei interogări. */
export async function all(sql, params = []) {
  const { rows } = await (await target()).execute(sql, params)
  return rows
}

/** Primul rând sau `null`. */
export async function get(sql, params = []) {
  const rows = await all(sql, params)
  return rows[0] ?? null
}

/** Instrucțiune de scriere; întoarce numărul de rânduri afectate. */
export async function run(sql, params = []) {
  const { changes } = await (await target()).execute(sql, params)
  return { changes }
}

/**
 * Rulează mai multe operații într-o singură tranzacție.
 * Apelurile `all` / `get` / `run` din interior o folosesc automat.
 */
export async function transaction(fn) {
  if (activeTx.getStore()) return fn()

  const handle = await (await initDb()).begin()

  try {
    const result = await activeTx.run(handle, fn)
    await handle.commit()
    return result
  } catch (error) {
    await handle.rollback().catch(() => {})
    throw error
  }
}

/** Închide conexiunea (folosit în teste). */
export async function closeDb() {
  if (driver) {
    await driver.close()
    driver = null
  }
}
