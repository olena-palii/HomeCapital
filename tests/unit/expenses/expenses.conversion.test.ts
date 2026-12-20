import { describe, it, expect, vi } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId, stored } from './helpers';
import { FakeRatesClient, SYNC_NOW } from '../rates/helpers';
import type { ExpenseServices } from './helpers';

function add(services: ExpenseServices, input: Record<string, unknown> = {}) {
  return stored(
    services.expenses.create({
      date: '2026-03-10',
      original_amount: 10,
      original_currency: 'EUR',
      category_id: categoryId(services, `Cat ${Math.random()}`),
      ...input,
    }),
  );
}

function rate(services: ExpenseServices, date: string, from: string, to: string, value: number) {
  return unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
}

function converted(services: ExpenseServices, id: number, currency: string) {
  const row = services.expenses.list({ currency, size: 1000 }).items.find((r) => r.id === id);
  return row && { amount: row.amount, rate_match: row.rate_match };
}

describe('ExpenseService conversion on create', () => {
  it('converts to every default currency using the direct, then the inverse rate', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    rate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    const e = add(services);
    expect(converted(services, e.id, 'EUR')).toEqual({ amount: 10, rate_match: 'exact' });
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, rate_match: 'exact' });
    expect(converted(services, e.id, 'USD')).toEqual({ amount: 20, rate_match: 'exact' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: null, rate_match: 'missing' });
  });

  it("uses yesterday's rate for an expense dated today", () => {
    const services = newExpenseServices();
    rate(services, '2026-03-14', 'EUR', 'UAH', 45);
    const e = add(services, { date: '2026-03-15' });
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, rate_match: 'exact' });
  });

  it('without a rate on the date uses the nearest date and marks the rate match nearest', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    rate(services, '2026-03-12', 'UAH', 'EUR', 0.02);
    const e = add(services);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 400, rate_match: 'nearest' });
  });

  it('converts an expense of 0 to 0 in every default currency', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    rate(services, '2026-03-10', 'EUR', 'USD', 1.1);
    rate(services, '2026-03-10', 'EUR', 'CZK', 25);
    const e = add(services, { original_amount: 0 });
    for (const currency of ['EUR', 'UAH', 'USD', 'CZK']) {
      expect(converted(services, e.id, currency)).toEqual({ amount: 0, rate_match: 'exact' });
    }
  });

  it('without any rate stores amount null', () => {
    const services = newExpenseServices();
    const e = add(services);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: null, rate_match: 'missing' });
  });
});

describe('ExpenseService conversion on edits', () => {
  it('update of date, original_amount, or original_currency recomputes the converted rows', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    rate(services, '2026-03-11', 'EUR', 'UAH', 46);
    rate(services, '2026-03-11', 'USD', 'UAH', 40);
    const e = add(services);
    stored(services.expenses.update(e.id, { date: '2026-03-11' }));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 460, rate_match: 'exact' });
    stored(services.expenses.update(e.id, { original_amount: 20 }));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 920, rate_match: 'exact' });
    stored(services.expenses.update(e.id, { original_currency: 'USD' }));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 800, rate_match: 'exact' });
  });

  it('batchUpdate of date or original_currency recomputes the converted rows', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-11', 'USD', 'UAH', 40);
    const a = add(services);
    const b = add(services);
    unwrap(services.expenses.batchUpdate([a.id, b.id], { date: '2026-03-11', original_currency: 'USD' }));
    expect(converted(services, a.id, 'UAH')).toEqual({ amount: 400, rate_match: 'exact' });
    expect(converted(services, b.id, 'UAH')).toEqual({ amount: 400, rate_match: 'exact' });
  });
});

describe('ExpenseService conversion on rate changes', () => {
  it("rate create for the expense's date and pair updates the converted amount", () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    const e = add(services);
    rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, rate_match: 'exact' });
  });

  it('rate change for yesterday updates an expense dated today', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-14', 'EUR', 'UAH', 45);
    const e = add(services, { date: '2026-03-15' });
    rate(services, '2026-03-14', 'EUR', 'UAH', 46);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 460, rate_match: 'exact' });
  });

  it('rate create for the reverse pair updates the converted amount', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    const e = add(services);
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.02);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 500, rate_match: 'exact' });
  });

  it('rate create on another date replaces a nearest-date amount with a closer one', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    const e = add(services);
    rate(services, '2026-03-09', 'EUR', 'UAH', 44);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 440, rate_match: 'nearest' });
  });

  it('rate create fills an amount that was null', () => {
    const services = newExpenseServices();
    const e = add(services);
    rate(services, '2026-02-01', 'EUR', 'UAH', 42);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 420, rate_match: 'nearest' });
  });

  it('rate delete recomputes the affected rows with the nearest rate', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    const exact = rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    const e = add(services);
    unwrap(services.rates.delete(exact.id));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 400, rate_match: 'nearest' });
  });

  it('rate batchDelete recomputes the affected rows', () => {
    const services = newExpenseServices();
    const exact = rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    const e = add(services);
    unwrap(services.rates.batchDelete([exact.id]));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: null, rate_match: 'missing' });
  });

  it('rate import updates converted amounts', () => {
    const services = newExpenseServices();
    const e = add(services);
    services.rates.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2026-03-10', 'EUR', 'UAH', '45'],
    ]);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, rate_match: 'exact' });
  });

  it('rate sync updates converted amounts', async () => {
    const services = newExpenseServices(
      () => SYNC_NOW,
      new FakeRatesClient((from, to) => (from === 'EUR' && to === 'UAH' ? 45 : 1)),
    );
    const e = add(services, { date: '2021-01-05' });
    await services.rates.syncAll();
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, rate_match: 'exact' });
  });
});

function currencyId(services: ExpenseServices, code: string): number {
  return services.currencies.list({ search: code, size: 1000 }).items.find((c) => c.code === code)!.id;
}

describe('ExpenseService conversion on default currency changes', () => {
  it('currency becoming default adds converted rows for every expense', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'PLN', 4.3);
    const a = add(services);
    const b = add(services, { original_amount: 20 });
    services.currencies.favorite(currencyId(services, 'PLN'));
    expect(converted(services, a.id, 'PLN')).toEqual({ amount: 43, rate_match: 'exact' });
    expect(converted(services, b.id, 'PLN')).toEqual({ amount: 86, rate_match: 'exact' });
  });

  it('currency removed from defaults keeps its converted rows, and they stay up to date with rate changes', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'CZK', 25);
    const e = add(services);
    const czk = currencyId(services, 'CZK');
    services.currencies.unfavorite(czk);
    rate(services, '2026-03-10', 'EUR', 'CZK', 26);
    services.currencies.favorite(czk);
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 260, rate_match: 'exact' });
  });

  it('currency becoming default again only adds rows for expenses created meanwhile', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'CZK', 25);
    const before = add(services);
    const czk = currencyId(services, 'CZK');
    services.currencies.unfavorite(czk);
    const meanwhile = add(services, { original_amount: 2 });
    expect(converted(services, meanwhile.id, 'EUR')).toEqual({ amount: 2, rate_match: 'exact' });
    services.currencies.favorite(czk);
    expect(converted(services, before.id, 'CZK')).toEqual({ amount: 250, rate_match: 'exact' });
    expect(converted(services, meanwhile.id, 'CZK')).toEqual({ amount: 50, rate_match: 'exact' });
    expect(services.expenses.list({ currency: 'CZK' }).total).toBe(2);
  });
});

describe('ExpenseService background refinement', () => {
  it('create with an inexact conversion asks rates to fetch the missing day once per pair in the background', async () => {
    const client = new FakeRatesClient((from, to, date) =>
      from === 'PLN' && date === '2026-03-10' && to === 'UAH' ? 10 : undefined,
    );
    const services = newExpenseServices(undefined, client);
    const e = add(services, { original_currency: 'PLN' });
    await vi.waitFor(() => expect(converted(services, e.id, 'UAH')).toEqual({ amount: 100, rate_match: 'exact' }));
    expect(client.calls.filter((c) => c.base === 'PLN')).toEqual(
      ['EUR', 'USD', 'UAH', 'CZK'].map((to) => ({ base: 'PLN', quotes: [to], from: '2026-03-10', to: '2026-03-10' })),
    );
  });
});

describe('ExpenseService cross rates on rate changes', () => {
  it('a rate of a step pair turns a missing amount into a cross amount', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    const e = add(services, { original_currency: 'UAH' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: null, rate_match: 'missing' });
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 20, rate_match: 'cross' });
  });

  it('a changed step rate updates the cross amount', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    const step = rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    const e = add(services, { original_currency: 'UAH' });
    unwrap(services.rates.update(step.id, { rate: 8 }));
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 40, rate_match: 'cross' });
  });

  it('the direct rate turns a cross amount into an exact one', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    const e = add(services, { original_currency: 'UAH' });
    rate(services, '2026-03-10', 'CZK', 'UAH', 0.25);
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 40, rate_match: 'exact' });
  });

  it('deleting a step rate converts through the next candidate, or leaves the amount missing', () => {
    const services = newExpenseServices();
    const eurStep = rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    const usdStep = rate(services, '2026-03-10', 'UAH', 'USD', 0.25);
    rate(services, '2026-03-10', 'USD', 'CZK', 16);
    const e = add(services, { original_currency: 'UAH' });
    unwrap(services.rates.delete(eurStep.id));
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 40, rate_match: 'cross' });
    unwrap(services.rates.delete(usdStep.id));
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: null, rate_match: 'missing' });
  });
});

describe('ExpenseService cross rates on default currency changes', () => {
  it('a currency that becomes default can be a step: a missing amount becomes cross', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'PLN', 0.125);
    rate(services, '2026-03-10', 'PLN', 'CZK', 8);
    const e = add(services, { original_currency: 'UAH' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: null, rate_match: 'missing' });
    services.currencies.favorite(currencyId(services, 'PLN'));
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 10, rate_match: 'cross' });
  });

  it('a currency that stops being default is no longer a step', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    rate(services, '2026-03-10', 'UAH', 'USD', 0.25);
    rate(services, '2026-03-10', 'USD', 'CZK', 16);
    const e = add(services, { original_currency: 'UAH' });
    services.currencies.unfavorite(currencyId(services, 'EUR'));
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 40, rate_match: 'cross' });
    services.currencies.unfavorite(currencyId(services, 'USD'));
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: null, rate_match: 'missing' });
  });

  it('moving a default currency changes which step comes first', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    rate(services, '2026-03-10', 'UAH', 'USD', 0.25);
    rate(services, '2026-03-10', 'USD', 'CZK', 16);
    const e = add(services, { original_currency: 'UAH' });
    services.currencies.moveUp(currencyId(services, 'USD'));
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 40, rate_match: 'cross' });
    services.currencies.moveDown(currencyId(services, 'USD'));
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 20, rate_match: 'cross' });
  });
});

describe('ExpenseService background refinement of cross rates', () => {
  it('a cross-rate amount gets the direct rate in the background', async () => {
    const client = new FakeRatesClient((from, to) => (from === 'UAH' && to === 'CZK' ? 3 : undefined));
    const services = newExpenseServices(undefined, client);
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    const e = add(services, { original_currency: 'UAH' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 20, rate_match: 'cross' });
    await vi.waitFor(() => expect(converted(services, e.id, 'CZK')).toEqual({ amount: 30, rate_match: 'exact' }));
  });
});

describe('ExpenseService conversion of many rows at once', () => {
  it('reads rates by the same rules as a single conversion', () => {
    const services = newExpenseServices();
    const ratesByRule: Record<string, [string, string, string, number]> = {
      inverseOnTheDay: ['2026-03-10', 'UAH', 'EUR', 0.02],
      nearestEarlier: ['2026-03-01', 'EUR', 'USD', 1.1],
      nearestLaterThatLosesToTheEarlier: ['2026-03-12', 'EUR', 'USD', 1.3],
      yesterdayForAnExpenseDatedToday: ['2026-03-14', 'EUR', 'CZK', 25],
    };
    for (const byRule of Object.values(ratesByRule)) rate(services, ...byRule);
    const rows = Array.from({ length: 20 }, () => ['2026-03-10', '10', 'EUR', 'Food']);
    services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ...rows,
      ['2026-03-15', '10', 'EUR', 'Food'],
    ]);
    const [first] = services.expenses.list({ currency: 'UAH', sortBy: 'date', sortOrder: 'asc' }).items;
    const today = services.expenses.list({ currency: 'CZK' }).items[0];
    expect(converted(services, first.id, 'UAH')).toEqual({ amount: 500, rate_match: 'exact' });
    expect(converted(services, first.id, 'USD')).toEqual({ amount: 11, rate_match: 'nearest' });
    expect(converted(services, today.id, 'CZK')).toEqual({ amount: 250, rate_match: 'exact' });
    expect(converted(services, first.id, 'CZK')).toEqual({ amount: 250, rate_match: 'nearest' });
  });
});

describe('ExpenseService conversion through a cross rate', () => {
  it('converts a pair without any rate through another default currency and marks it cross', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    const e = add(services, { original_currency: 'UAH' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 20, rate_match: 'cross' });
  });

  it('takes a step from the inverse rate and from the rate of the closest date', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'UAH', 2);
    rate(services, '2026-03-01', 'EUR', 'CZK', 4);
    const e = add(services, { original_currency: 'UAH' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 20, rate_match: 'cross' });
  });

  it('uses the first default currency in default order that has both steps', () => {
    const services = newExpenseServices();
    const eurHasOnlyTheFirstStep = ['2026-03-10', 'UAH', 'EUR', 0.5] as const;
    rate(services, ...eurHasOnlyTheFirstStep);
    rate(services, '2026-03-10', 'UAH', 'USD', 0.25);
    rate(services, '2026-03-10', 'USD', 'CZK', 16);
    const viaUsd = add(services, { original_currency: 'UAH' });
    expect(converted(services, viaUsd.id, 'CZK')).toEqual({ amount: 40, rate_match: 'cross' });
  });

  it('prefers an earlier default currency when several have both steps', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    rate(services, '2026-03-10', 'UAH', 'USD', 0.25);
    rate(services, '2026-03-10', 'USD', 'CZK', 16);
    const e = add(services, { original_currency: 'UAH' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 20, rate_match: 'cross' });
  });

  it('uses a rate of the pair on another date as nearest instead of a cross rate', () => {
    const services = newExpenseServices();
    rate(services, '2020-01-01', 'CZK', 'UAH', 1);
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    const e = add(services, { original_currency: 'UAH' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 10, rate_match: 'nearest' });
  });

  it('leaves the amount missing when no default currency has both steps', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'USD', 'CZK', 16);
    const e = add(services, { original_currency: 'UAH' });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: null, rate_match: 'missing' });
  });

  it('converts many rows at once through a cross rate the same way', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'UAH', 2);
    rate(services, '2026-03-01', 'EUR', 'CZK', 4);
    const rows = Array.from({ length: 20 }, () => ['2026-03-10', '10', 'UAH', 'Food']);
    services.expenses.import([['date', 'original_amount', 'original_currency', 'category'], ...rows]);
    const amounts = services.expenses.list({ currency: 'CZK', size: 100 }).items.map((r) => [r.amount, r.rate_match]);
    expect(amounts).toEqual(Array.from({ length: 20 }, () => [20, 'cross']));
  });
});
