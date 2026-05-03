import { describe, it, expect, beforeEach } from 'vitest'
import { CurrencyService } from '@services'
import type { CurrencyDto } from '@services'
import { memoryDb, DrizzleRepository, currencies } from '@db'

function row(service: CurrencyService, code: string): CurrencyDto {
  const found = service.list({ size: 1000 }).items.find((c) => c.code === code)
  if (!found) throw new Error(`expected currency ${code} not found`)
  return found
}

describe('CurrencyService.favorite', () => {
  let service: CurrencyService
  beforeEach(() => {
    service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies))
  })

  it('sets default=true and priority = max(priority) + 1 on a non-default currency', () => {
    const before = row(service, 'GBP')
    expect(before.default).toBe(false)
    expect(before.priority).toBeNull()

    const result = service.favorite(before.id)
    expect(result.ok).toBe(true)

    const after = row(service, 'GBP')
    expect(after.default).toBe(true)
    expect(after.priority).toBe(5)
  })

  it('sets default=true and priority = 1 when no defaults currently exist', () => {
    // drain all seeded defaults so we start from a clean no-default state
    for (const code of ['EUR', 'USD', 'UAH', 'CZK']) {
      service.unfavorite(row(service, code).id)
    }
    expect(service.list({ default: 'yes' }).total).toBe(0)

    const target = row(service, 'GBP')
    const result = service.favorite(target.id)
    expect(result.ok).toBe(true)

    const after = row(service, 'GBP')
    expect(after.default).toBe(true)
    expect(after.priority).toBe(1)
  })

  it('returns ok with no priority change when currency is already default', () => {
    const eur = row(service, 'EUR')
    expect(eur.default).toBe(true)
    expect(eur.priority).toBe(1)

    const result = service.favorite(eur.id)
    expect(result.ok).toBe(true)

    const after = row(service, 'EUR')
    expect(after.priority).toBe(1)
    expect(service.list({ default: 'yes' }).total).toBe(4)
  })

  it('returns errorNotFound issue when id does not exist', () => {
    const result = service.favorite(99999)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.issues[0].message).toMatch(/not found/i)
      expect(result.issues[0].message).toMatch(/99999/)
    }
  })
})

describe('CurrencyService.unfavorite', () => {
  let service: CurrencyService
  beforeEach(() => {
    service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies))
  })

  it('sets default=false and priority=null on a default currency', () => {
    const before = row(service, 'CZK')
    expect(before.default).toBe(true)
    expect(before.priority).toBe(4)

    const result = service.unfavorite(before.id)
    expect(result.ok).toBe(true)

    const after = row(service, 'CZK')
    expect(after.default).toBe(false)
    expect(after.priority).toBeNull()
  })

  it('renumbers remaining defaults to stay dense 1..N-1 when removing a middle default', () => {
    // seed defaults: EUR=1, USD=2, UAH=3, CZK=4. Remove USD; survivors should be EUR=1, UAH=2, CZK=3.
    const usd = row(service, 'USD')
    const result = service.unfavorite(usd.id)
    expect(result.ok).toBe(true)

    const defaults = service.list({ default: 'yes' }).items
    expect(defaults.map((c) => ({ code: c.code, priority: c.priority }))).toEqual([
      { code: 'EUR', priority: 1 },
      { code: 'UAH', priority: 2 },
      { code: 'CZK', priority: 3 },
    ])
  })

  it('leaves zero defaults and no renumber to do when unfavoriting the last remaining default', () => {
    // remove three of four defaults so only EUR remains as default
    service.unfavorite(row(service, 'CZK').id)
    service.unfavorite(row(service, 'UAH').id)
    service.unfavorite(row(service, 'USD').id)
    expect(service.list({ default: 'yes' }).total).toBe(1)

    const eur = row(service, 'EUR')
    const result = service.unfavorite(eur.id)
    expect(result.ok).toBe(true)
    expect(service.list({ default: 'yes' }).total).toBe(0)
  })

  it('returns ok with no change when currency is not a default', () => {
    const gbp = row(service, 'GBP')
    expect(gbp.default).toBe(false)

    const result = service.unfavorite(gbp.id)
    expect(result.ok).toBe(true)

    const after = row(service, 'GBP')
    expect(after.default).toBe(false)
    expect(after.priority).toBeNull()
    expect(service.list({ default: 'yes' }).total).toBe(4)
  })

  it('returns errorNotFound issue when id does not exist', () => {
    const result = service.unfavorite(99999)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.issues[0].message).toMatch(/not found/i)
      expect(result.issues[0].message).toMatch(/99999/)
    }
  })
})
