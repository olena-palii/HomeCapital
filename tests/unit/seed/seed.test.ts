import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { CategoryService } from '@services'
import { loadSeeds } from '@db/seed/seed'
import { memoryDb, DrizzleRepository, categories } from '@db'
import { unwrap } from '../helpers'
import { newRateService } from '../rates/helpers'

function newCategories() {
  return new CategoryService(new DrizzleRepository(memoryDb(), categories))
}

describe('ImportService.seed', () => {
  it('seed inserts rows with origin preloaded', () => {
    const service = newCategories()
    const res = service.seed([['name'], ['Groceries'], ['Bills']])
    expect(res).toMatchObject({ imported: 2, failed: 0 })
    expect(service.list().items.map((c) => c.origin)).toEqual(['preloaded', 'preloaded'])
  })

  it('seed never overwrites existing rows', () => {
    const service = newCategories()
    unwrap(service.create({ name: 'Groceries', color: '#000000' }))
    const res = service.seed([['name', 'color'], ['Groceries', '#ffffff']])
    expect(res).toMatchObject({ imported: 0, updated: 0, duplicates: 1 })
    expect(service.list().items).toEqual([expect.objectContaining({ color: '#000000', origin: 'manual' })])

    const rates = newRateService()
    unwrap(rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }))
    rates.seed([['date', 'from_currency', 'to_currency', 'rate'], ['2026-03-10', 'USD', 'UAH', '99']])
    expect(rates.list().items).toEqual([expect.objectContaining({ rate: 41, origin: 'manual' })])
  })
})

describe('seedNewDatabase', () => {
  it('seedNewDatabase skips a failed seed and continues with the next file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-seed-'))
    fs.writeFileSync(path.join(dir, 'rates.csv'), 'date,from_currency,to_currency,rate\n2025-12-31,USD,UAH,42.3\n')
    const rates = newRateService()
    const results = loadSeeds({ categories: newCategories(), rates }, dir)
    expect(results.categories).toBeUndefined()
    expect(results.rates).toMatchObject({ imported: 1 })
  })
})

describe('Seeding scope', () => {
  it('memoryDb stays empty without seedNewDatabase', () => {
    expect(newCategories().list().total).toBe(0)
    expect(newRateService().list().total).toBe(0)
  })
})
