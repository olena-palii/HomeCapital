import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newRateService, FakeRatesClient, SYNC_NOW } from './helpers';

describe('RateService create and update', () => {
  it('create stores a rate with origin manual', () => {
    const service = newRateService();
    const created = unwrap(
      service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41.5 }),
    );
    expect(service.get(created.id)).toMatchObject({
      date: '2026-03-10',
      from_currency: 'USD',
      to_currency: 'UAH',
      rate: 41.5,
      origin: 'manual',
    });
  });

  it('create rejects an unknown currency code', () => {
    const service = newRateService();
    const res = service.create({ date: '2026-03-10', from_currency: 'XYZ', to_currency: 'UAH', rate: 1 });
    expect(res).toEqual({ ok: false, issues: [{ field: 'from_currency', message: 'Unsupported currency: XYZ' }] });
    expect(service.list().total).toBe(0);
  });

  it('create reports only the format error for a malformed currency code', () => {
    const service = newRateService();
    const res = service.create({ date: '2026-03-10', from_currency: 'ab1', to_currency: 'UAH', rate: 1 });
    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'from_currency', message: 'Invalid from_currency: AB1. Expected format: USD' }],
    });
  });

  it('create rejects the same currency on both sides', () => {
    const service = newRateService();
    const res = service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'USD', rate: 1 });
    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'to_currency', message: 'Cannot convert USD to USD: currencies must differ' }],
    });
  });

  it('create rejects a rate of zero or below', () => {
    const service = newRateService();
    const results = [0, -1].map((rate) =>
      service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate }),
    );
    const issue = { ok: false, issues: [{ field: 'rate', message: 'Rate must be greater than 0' }] };
    expect(results).toEqual([issue, issue]);
  });

  it('create rejects a malformed date and a future date', () => {
    const service = newRateService();
    const [malformed, impossible, future] = ['10.03.2026', '2026-02-30', '2026-03-16'].map((date) =>
      service.create({ date, from_currency: 'USD', to_currency: 'UAH', rate: 1 }),
    );
    expect(malformed).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Invalid date: 10.03.2026. Expected format: YYYY-MM-DD' }],
    });
    expect(impossible).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Invalid date: 2026-02-30. Expected format: YYYY-MM-DD' }],
    });
    expect(future).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Date cannot be in the future: 2026-03-16' }],
    });
  });

  it('create on an existing date and pair overwrites the rate', () => {
    const service = newRateService();
    const first = unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    const second = unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 42 }));
    expect(second).toMatchObject({ id: first.id, rate: 42 });
    expect(service.list().total).toBe(1);
  });

  it('update changes the rate and sets origin manual', () => {
    const service = newRateService();
    service.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2026-03-10', 'USD', 'UAH', '41'],
    ]);
    const id = service.list().items[0].id;
    const updated = unwrap(service.update(id, { rate: 42 }));
    expect(updated).toMatchObject({ rate: 42, origin: 'manual' });
  });

  it('update rejects a future date and keeps the stored rate', () => {
    const service = newRateService();
    const created = unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    expect(service.update(created.id, { date: '2026-03-16' })).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Date cannot be in the future: 2026-03-16' }],
    });
    expect(service.get(created.id)?.date).toBe('2026-03-10');
  });

  it('update rejects changing one currency to match the other and keeps the stored rate', () => {
    const service = newRateService();
    const created = unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    expect(service.update(created.id, { to_currency: 'USD' })).toEqual({
      ok: false,
      issues: [{ field: 'to_currency', message: 'Cannot convert USD to USD: currencies must differ' }],
    });
    expect(service.get(created.id)?.to_currency).toBe('UAH');
  });
});

describe('RateService batchUpdate and delete', () => {
  it('batchUpdate returns a not-supported issue and changes nothing', () => {
    const service = newRateService();
    const created = unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    const res = service.batchUpdate([created.id], { rate: 50 });
    expect(res).toEqual({ ok: false, issues: [{ message: 'Batch update is not supported' }] });
    expect(service.get(created.id)?.rate).toBe(41);
  });

  it('delete removes a rate of any origin', () => {
    const service = newRateService();
    unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    service.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2026-03-11', 'USD', 'UAH', '42'],
    ]);
    const ids = service.list().items.map((r) => r.id);
    const deleted = ids.map((id) => unwrap(service.delete(id)).deleted);
    expect(deleted).toEqual([1, 1]);
    expect(service.list().total).toBe(0);
  });
});

describe('RateService delete of fetched and preloaded rates', () => {
  const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];

  it('delete removes a preloaded rate', () => {
    const service = newRateService();
    service.seed([HEADER, ['2026-03-10', 'USD', 'UAH', '41']]);
    expect(unwrap(service.delete(service.list().items[0].id))).toEqual({ deleted: 1 });
    expect(service.list().total).toBe(0);
  });

  it('a deleted fetched rate comes back on the next sync', async () => {
    const service = newRateService(() => SYNC_NOW, new FakeRatesClient(() => 1.5));
    await service.syncAll();
    const day = { from_currency: ['EUR'], to_currency: ['USD'], date_from: '2021-01-05', date_to: '2021-01-05' };
    expect(unwrap(service.delete(service.list(day).items[0].id))).toEqual({ deleted: 1 });
    expect(service.list(day).total).toBe(0);
    await service.syncAll();
    expect(service.list(day).items.map((r) => [r.rate, r.origin])).toEqual([[1.5, 'fetched']]);
  });
});

describe('RateService.batchDelete', () => {
  const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];

  function seeded() {
    const service = newRateService();
    service.import([
      HEADER,
      ['2026-03-09', 'EUR', 'USD', '1.1'],
      ['2026-03-10', 'EUR', 'USD', '1.2'],
      ['2026-03-10', 'USD', 'UAH', '41'],
    ]);
    return service;
  }

  const keys = (service: ReturnType<typeof newRateService>) =>
    service.list().items.map((r) => `${r.date} ${r.from_currency}-${r.to_currency}`);

  it('batchDelete removes the rates with the given ids and reports how many were deleted', () => {
    const service = seeded();
    const ids = service.list({ from_currency: ['EUR'] }).items.map((r) => r.id);
    expect(unwrap(service.batchDelete(ids))).toEqual({ deleted: 2, failed: 0, errors: [] });
    expect(keys(service)).toEqual(['2026-03-10 USD-UAH']);
  });

  it('batchDelete removes every rate matching a filter except the excluded ids', () => {
    const service = seeded();
    const keep = service.list({ date_from: '2026-03-09', date_to: '2026-03-09' }).items[0].id;
    expect(unwrap(service.batchDelete({ from_currency: ['EUR'], excludeIds: [keep] }))).toEqual({
      deleted: 1,
      failed: 0,
      errors: [],
    });
    expect(keys(service)).toEqual(['2026-03-10 USD-UAH', '2026-03-09 EUR-USD']);
  });
});
