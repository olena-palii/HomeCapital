import { describe, it, expect } from 'vitest'
import type { RateService } from '@services'
import { newRateService, days, SYNC_NOW } from './helpers'

/** Seeds one row per day for each `FROM-TO` pair over the given dates. */
function seedPairs(service: RateService, pairs: string[], dates: string[]) {
  const rows = pairs.flatMap((p) => {
    const [from, to] = p.split('-')
    return dates.map((d) => [d, from, to, '1'])
  })
  service.seed([['date', 'from_currency', 'to_currency', 'rate'], ...rows])
}

const EUR_PAIRS = ['EUR-USD', 'EUR-UAH', 'EUR-CZK']

function status(service: RateService, code: string) {
  return service.syncStatus().find((s) => s.code === code)
}

describe('RateService.syncStatus', () => {
  it('syncStatus lists every default currency and no others', () => {
    const service = newRateService(() => SYNC_NOW)
    expect(service.syncStatus().map((s) => s.code)).toEqual(['EUR', 'USD', 'UAH', 'CZK'])
  })

  it('syncStatus is null when one pair has no rates', () => {
    const service = newRateService(() => SYNC_NOW)
    seedPairs(service, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'))
    expect(status(service, 'EUR')?.lastSyncDate).toBeNull()
  })

  it('syncStatus is null when one pair has a hole', () => {
    const service = newRateService(() => SYNC_NOW)
    seedPairs(service, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'))
    seedPairs(service, ['EUR-CZK'], days('2021-01-01', '2021-01-10').filter((d) => d !== '2021-01-05'))
    expect(status(service, 'EUR')?.lastSyncDate).toBeNull()
  })

  it('syncStatus is null when one pair starts after the start date', () => {
    const service = newRateService(() => SYNC_NOW)
    seedPairs(service, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'))
    seedPairs(service, ['EUR-CZK'], days('2021-01-02', '2021-01-10'))
    expect(status(service, 'EUR')?.lastSyncDate).toBeNull()
  })

  it('syncStatus reports the earliest latest date when all pairs are complete', () => {
    const service = newRateService(() => SYNC_NOW)
    seedPairs(service, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'))
    seedPairs(service, ['EUR-CZK'], days('2021-01-01', '2021-01-08'))
    expect(status(service, 'EUR')?.lastSyncDate).toBe('2021-01-08')
  })

  it('syncStatus reports synced only when lastSyncDate is yesterday for all pairs', () => {
    const complete = newRateService(() => SYNC_NOW)
    seedPairs(complete, EUR_PAIRS, days('2021-01-01', '2021-01-10'))
    expect(status(complete, 'EUR')).toEqual({ code: 'EUR', lastSyncDate: '2021-01-10', synced: true })

    const oneShort = newRateService(() => SYNC_NOW)
    seedPairs(oneShort, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'))
    seedPairs(oneShort, ['EUR-CZK'], days('2021-01-01', '2021-01-09'))
    expect(status(oneShort, 'EUR')).toEqual({ code: 'EUR', lastSyncDate: '2021-01-09', synced: false })
  })

  it('syncStatus follows the clock on every call', () => {
    let now = SYNC_NOW
    const service = newRateService(() => now)
    seedPairs(service, EUR_PAIRS, days('2021-01-01', '2021-01-10'))
    expect(status(service, 'EUR')?.synced).toBe(true)
    now = new Date(2021, 0, 12, 12, 0, 0)
    expect(status(service, 'EUR')?.synced).toBe(false)
  })
})
