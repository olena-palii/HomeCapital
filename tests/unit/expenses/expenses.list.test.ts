import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';
import type { ExpenseServices } from './helpers';

function add(services: ExpenseServices, input: Record<string, unknown>) {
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

describe('ExpenseService.list without conversion', () => {
  it('adds the category name next to category_id', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    add(services, { category_id: food });
    expect(services.expenses.list({}).items[0]).toMatchObject({ category_id: food, category: 'Food' });
    expect(services.expenses.list({ currency: 'UAH' }).items[0]).toMatchObject({ category_id: food, category: 'Food' });
  });

  it('returns rows without converted columns when no currency is given', () => {
    const services = newExpenseServices();
    add(services, {});
    const [row] = services.expenses.list({}).items;
    expect(row).not.toHaveProperty('amount');
    expect(row).not.toHaveProperty('currency');
  });

  it('treats a non-default currency like none, and falls back to the default sort for amount', () => {
    const services = newExpenseServices();
    const older = add(services, { date: '2026-03-01' });
    const newer = add(services, { date: '2026-03-05' });
    const page = services.expenses.list({ currency: 'PLN', sortBy: 'amount', sortOrder: 'asc' });
    expect(page.items.map((r) => r.id)).toEqual([newer.id, older.id]);
    expect(page.items[0]).not.toHaveProperty('amount');
  });
});

describe('ExpenseService.list with conversion', () => {
  it('sorts by date descending, then id descending, by default', () => {
    const services = newExpenseServices();
    const a = add(services, { date: '2026-03-01' });
    const b = add(services, { date: '2026-03-05' });
    const c = add(services, { date: '2026-03-05' });
    expect(services.expenses.list({ currency: 'EUR' }).items.map((r) => r.id)).toEqual([c.id, b.id, a.id]);
  });

  it('sorts by converted amount, with rows without a rate last', () => {
    const services = newExpenseServices();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    const usd = add(services, { original_amount: 30, original_currency: 'USD' }); // 15 EUR
    const eur = add(services, { original_amount: 20, original_currency: 'EUR' }); // 20 EUR
    const czk = add(services, { original_amount: 1, original_currency: 'CZK' }); // no rate
    const asc = services.expenses.list({ currency: 'EUR', sortBy: 'amount', sortOrder: 'asc' });
    expect(asc.items.map((r) => r.id)).toEqual([usd.id, eur.id, czk.id]);
    const desc = services.expenses.list({ currency: 'EUR', sortBy: 'amount', sortOrder: 'desc' });
    expect(desc.items.map((r) => r.id)).toEqual([eur.id, usd.id, czk.id]);
  });

  it('filters by date range, original_currency, category_id, mandatory, and regular', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const match = add(services, { date: '2026-03-05', original_currency: 'USD', category_id: food, mandatory: true });
    add(services, { date: '2026-02-01', original_currency: 'USD', category_id: food, mandatory: true });
    add(services, { date: '2026-03-05', original_currency: 'EUR', category_id: food, mandatory: true });
    add(services, { date: '2026-03-05', original_currency: 'USD', mandatory: true });
    add(services, { date: '2026-03-05', original_currency: 'USD', category_id: food, mandatory: false });
    add(services, { date: '2026-03-05', original_currency: 'USD', category_id: food, mandatory: true, regular: true });
    const page = services.expenses.list({
      currency: 'EUR',
      date_from: '2026-03-01',
      date_to: '2026-03-10',
      original_currency: ['usd'],
      category_id: [food],
      mandatory: 'yes',
      regular: 'no',
    });
    expect(page.items.map((r) => r.id)).toEqual([match.id]);
  });

  it('searches description partially and case-insensitively', () => {
    const services = newExpenseServices();
    const latte = add(services, { description: 'Morning LATTE' });
    add(services, { description: 'Taxi' });
    add(services, {});
    expect(services.expenses.list({ currency: 'EUR', search: 'latt' }).items.map((r) => r.id)).toEqual([latte.id]);
  });

  it('paginates with totals', () => {
    const services = newExpenseServices();
    for (let i = 1; i <= 5; i++) add(services, { date: `2026-03-0${i}` });
    const page = services.expenses.list({ currency: 'EUR', page: 2, size: 2 });
    expect(page).toMatchObject({ total: 5, totalPages: 3, page: 2, size: 2 });
    expect(page.items.map((r) => r.date)).toEqual(['2026-03-03', '2026-03-02']);
  });
});
