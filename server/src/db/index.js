import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../config.js'

const here = path.dirname(fileURLToPath(import.meta.url))

let db = null

/** Deschide (o singură dată) conexiunea la SQLite și aplică schema. */
export function getDb() {
  if (db) return db

  if (config.databaseFile !== ':memory:') {
    fs.mkdirSync(path.dirname(config.databaseFile), { recursive: true })
  }

  db = new DatabaseSync(config.databaseFile)
  db.exec(fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'))
  return db
}

/** Rulează mai multe operații într-o singură tranzacție. */
export function transaction(fn) {
  const database = getDb()
  database.exec('BEGIN')
  try {
    const result = fn(database)
    database.exec('COMMIT')
    return result
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

/** Închide conexiunea (folosit în teste). */
export function closeDb() {
  if (db) {
    db.close()
    db = null
  }
}
