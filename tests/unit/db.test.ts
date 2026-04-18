import { describe, it, expect } from 'vitest'
import { createTestDb } from './helpers/db'

describe('DB setup', () => {
  it('creates accounts table', () => {
    const db = createTestDb()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[]
    expect(tables.map(t => t.name)).toContain('accounts')
  })

  it('creates transactions table', () => {
    const db = createTestDb()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[]
    expect(tables.map(t => t.name)).toContain('transactions')
  })

  it('each test gets an isolated empty DB', () => {
    const db = createTestDb()
    const count = db
      .prepare('SELECT COUNT(*) as n FROM accounts')
      .get() as { n: number }
    expect(count.n).toBe(0)
  })
})
