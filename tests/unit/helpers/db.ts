import { createDb, applySchema } from '@db'
import type Database from 'better-sqlite3'

export function createTestDb(): Database.Database {
  const db = createDb(':memory:')
  applySchema(db)
  return db
}
