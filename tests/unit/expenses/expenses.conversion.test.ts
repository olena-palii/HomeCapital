import { describe, it, expect, vi } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';
import { FakeRatesClient } from '../rates/helpers';
import type { ExpenseServices } from './helpers';

function add(services: ExpenseServices, input: Record<string, unknown> = {}) {
  return unwrap(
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

/** The expense as listed in `currency`: its converted amount and whether the rate was of that very date. */
function converted(services: ExpenseServices, id: number, currency: string) {
  const row = services.expenses.list({ currency, size: 1000 }).items.find((r) => r.id === id);
  return row && { amount: row.amount, exact: row.exact };
}

describe('ExpenseService conversion on create', () => {
  it('converts to every default currency using the direct, then the inverse rate', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    rate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    const e = add(services);
    expect(converted(services, e.id, 'EUR')).toEqual({ amount: 10, exact: true });
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, exact: true });
    expect(converted(services, e.id, 'USD')).toEqual({ amount: 20, exact: true });
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: null, exact: null });
  });

  it("uses yesterday's rate for an expense dated today", () => {
    const services = newExpenseServices();
    rate(services, '2026-03-14', 'EUR', 'UAH', 45);
    const e = add(services, { date: '2026-03-15' });
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, exact: true });
  });

  it('without a rate on the date uses the nearest date and marks exact false', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    rate(services, '2026-03-12', 'UAH', 'EUR', 0.02);
    const e = add(services);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 400, exact: false });
  });

  it('without any rate stores amount null', () => {
    const services = newExpenseServices();
    const e = add(services);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: null, exact: null });
  });
});

describe('ExpenseService conversion on edits', () => {
  it('update of date, original_amount, or original_currency recomputes the converted rows', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    rate(services, '2026-03-11', 'EUR', 'UAH', 46);
    rate(services, '2026-03-11', 'USD', 'UAH', 40);
    const e = add(services);
    unwrap(services.expenses.update(e.id, { date: '2026-03-11' }));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 460, exact: true });
    unwrap(services.expenses.update(e.id, { original_amount: 20 }));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 920, exact: true });
    unwrap(services.expenses.update(e.id, { original_currency: 'USD' }));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 800, exact: true });
  });

  it('batchUpdate of date or original_currency recomputes the converted rows', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-11', 'USD', 'UAH', 40);
    const a = add(services);
    const b = add(services);
    unwrap(services.expenses.batchUpdate([a.id, b.id], { date: '2026-03-11', original_currency: 'USD' }));
    expect(converted(services, a.id, 'UAH')).toEqual({ amount: 400, exact: true });
    expect(converted(services, b.id, 'UAH')).toEqual({ amount: 400, exact: true });
  });
});

describe('ExpenseService conversion on rate changes', () => {
  it("rate create for the expense's date and pair updates the converted amount", () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    const e = add(services);
    rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, exact: true });
  });

  it('rate change for yesterday updates an expense dated today', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-14', 'EUR', 'UAH', 45);
    const e = add(services, { date: '2026-03-15' });
    rate(services, '2026-03-14', 'EUR', 'UAH', 46);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 460, exact: true });
  });

  it('rate create for the reverse pair updates the converted amount', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    const e = add(services);
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.02);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 500, exact: true });
  });

  it('rate create on another date replaces a nearest-date amount with a closer one', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    const e = add(services);
    rate(services, '2026-03-09', 'EUR', 'UAH', 44);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 440, exact: false });
  });

  it('rate create fills an amount that was null', () => {
    const services = newExpenseServices();
    const e = add(services);
    rate(services, '2026-02-01', 'EUR', 'UAH', 42);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 420, exact: false });
  });

  it('rate delete recomputes the affected rows with the nearest rate', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    const exact = rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    const e = add(services);
    unwrap(services.rates.delete(exact.id));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 400, exact: false });
  });

  it('rate batchDelete recomputes the affected rows', () => {
    const services = newExpenseServices();
    const exact = rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    const e = add(services);
    unwrap(services.rates.batchDelete([exact.id]));
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: null, exact: null });
  });

  it('rate import updates converted amounts', () => {
    const services = newExpenseServices();
    const e = add(services);
    services.rates.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2026-03-10', 'EUR', 'UAH', '45'],
    ]);
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, exact: true });
  });

  it('rate sync updates converted amounts', async () => {
    const services = newExpenseServices(
      undefined,
      new FakeRatesClient((from, to) => (from === 'EUR' && to === 'UAH' ? 45 : 1)),
    );
    const e = add(services);
    await services.rates.syncAll();
    expect(converted(services, e.id, 'UAH')).toEqual({ amount: 450, exact: true });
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
    expect(converted(services, a.id, 'PLN')).toEqual({ amount: 43, exact: true });
    expect(converted(services, b.id, 'PLN')).toEqual({ amount: 86, exact: true });
  });

  it('currency removed from defaults keeps its converted rows, and they stay up to date with rate changes', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'CZK', 25);
    const e = add(services);
    const czk = currencyId(services, 'CZK');
    services.currencies.unfavorite(czk);
    rate(services, '2026-03-10', 'EUR', 'CZK', 26);
    services.currencies.favorite(czk);
    expect(converted(services, e.id, 'CZK')).toEqual({ amount: 260, exact: true });
  });

  it('currency becoming default again only adds rows for expenses created meanwhile', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'EUR', 'CZK', 25);
    const before = add(services);
    const czk = currencyId(services, 'CZK');
    services.currencies.unfavorite(czk);
    const meanwhile = add(services, { original_amount: 2 });
    expect(converted(services, meanwhile.id, 'EUR')).toEqual({ amount: 2, exact: true });
    services.currencies.favorite(czk);
    expect(converted(services, before.id, 'CZK')).toEqual({ amount: 250, exact: true });
    expect(converted(services, meanwhile.id, 'CZK')).toEqual({ amount: 50, exact: true });
    expect(services.expenses.list({ currency: 'CZK' }).total).toBe(2);
  });
});

describe('ExpenseService background refinement', () => {
  it('create with an inexact conversion asks rates to fetch the missing range once per currency in the background', async () => {
    const client = new FakeRatesClient((from, to, date) =>
      from === 'PLN' && date === '2026-03-10' && to === 'UAH' ? 10 : undefined,
    );
    const services = newExpenseServices(undefined, client);
    const e = add(services, { original_currency: 'PLN' });
    await vi.waitFor(() => expect(converted(services, e.id, 'UAH')).toEqual({ amount: 100, exact: true }));
    expect(client.calls.filter((c) => c.base === 'PLN')).toEqual([
      { base: 'PLN', quotes: ['EUR', 'USD', 'UAH', 'CZK'], from: '2026-03-10', to: '2026-03-10' },
    ]);
  });
});

describe('ExpenseService conversion of many rows at once', () => {
  it('reads rates by the same rules as a single conversion', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.02); // inverse on the day
    rate(services, '2026-03-01', 'EUR', 'USD', 1.1); // nearest earlier
    rate(services, '2026-03-12', 'EUR', 'USD', 1.3); // nearest later, loses to the earlier one
    rate(services, '2026-03-14', 'EUR', 'CZK', 25); // yesterday, for an expense dated today
    const rows = Array.from({ length: 20 }, () => ['2026-03-10', '10', 'EUR', 'Food']);
    services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ...rows,
      ['2026-03-15', '10', 'EUR', 'Food'],
    ]);
    const [first] = services.expenses.list({ currency: 'UAH', sortBy: 'date', sortOrder: 'asc' }).items;
    const today = services.expenses.list({ currency: 'CZK' }).items[0];
    expect(converted(services, first.id, 'UAH')).toEqual({ amount: 500, exact: true });
    expect(converted(services, first.id, 'USD')).toEqual({ amount: 11, exact: false });
    expect(converted(services, today.id, 'CZK')).toEqual({ amount: 250, exact: true });
    expect(converted(services, first.id, 'CZK')).toEqual({ amount: 250, exact: false });
  });
});
