import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId, stored } from './helpers';
import { linksSetup } from '../transaction-links/helpers';
import type { ExpenseServices } from './helpers';

const USD_30_WORTH_15_EUR = { original_amount: 30, original_currency: 'USD' };

function add(services: ExpenseServices, input: Record<string, unknown>) {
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

describe('ExpenseService.list without conversion', () => {
  it('gives the columns with a value in at least one expense the filters match, as every service does', () => {
    const services = newExpenseServices();
    add(services, { description: 'Lunch' });
    add(services, { original_currency: 'USD' });
    expect(services.expenses.filledColumns({})).toContain('description');
    expect(services.expenses.filledColumns({ original_currency: ['USD'] })).not.toContain('description');
    expect(services.expenses.filledColumns({ search: 'Lunch' })).toContain('description');
  });

  it('adds the category name next to category_id', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    add(services, { category_id: food });
    expect(services.expenses.list({}).items[0]).toMatchObject({ category_id: food, category: 'Food' });
    expect(services.expenses.list({ currency: 'UAH' }).items[0]).toMatchObject({ category_id: food, category: 'Food' });
  });

  it('adds the category color next to its name; an expense of Unknown has none', () => {
    const services = newExpenseServices();
    const food = unwrap(services.categories.create({ name: 'Food', color: '#16a34a' })).id;
    add(services, { category_id: food, date: '2026-03-11' });
    add(services, { category_id: 0, date: '2026-03-10' });
    const rows = services.expenses.list({ currency: 'EUR' }).items;
    expect(rows.map(({ category, category_color }) => ({ category, category_color }))).toEqual([
      { category: 'Food', category_color: '#16a34a' },
      { category: 'Unknown', category_color: null },
    ]);
  });

  it('adds the category icon next to its name; an expense of Unknown has none', () => {
    const services = newExpenseServices();
    const food = unwrap(services.categories.create({ name: 'Food', icon: 'pizza' })).id;
    add(services, { category_id: food, date: '2026-03-11' });
    add(services, { category_id: 0, date: '2026-03-10' });
    const rows = services.expenses.list({ currency: 'EUR' }).items;
    expect(rows.map(({ category, category_icon }) => ({ category, category_icon }))).toEqual([
      { category: 'Food', category_icon: 'pizza' },
      { category: 'Unknown', category_icon: null },
    ]);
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
    const usdWorth15Eur = add(services, { original_amount: 30, original_currency: 'USD' });
    const eurOf20 = add(services, { original_amount: 20, original_currency: 'EUR' });
    const czkWithoutARate = add(services, { original_amount: 1, original_currency: 'CZK' });
    const asc = services.expenses.list({ currency: 'EUR', sortBy: 'amount', sortOrder: 'asc' });
    expect(asc.items.map((r) => r.id)).toEqual([usdWorth15Eur.id, eurOf20.id, czkWithoutARate.id]);
    const desc = services.expenses.list({ currency: 'EUR', sortBy: 'amount', sortOrder: 'desc' });
    expect(desc.items.map((r) => r.id)).toEqual([eurOf20.id, usdWorth15Eur.id, czkWithoutARate.id]);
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

describe('ExpenseService.list amount_range', () => {
  function amounts(services: ExpenseServices, amount_range: { from?: number; to?: number }) {
    return services.expenses
      .list({ currency: 'EUR', amount_range })
      .items.map((r) => r.original_amount)
      .sort((a, b) => a - b);
  }

  it('keeps the expenses whose original amount is between from and to, both included', () => {
    const services = newExpenseServices();
    for (const original_amount of [5, 10, 15, 20, 25]) add(services, { original_amount });
    expect(amounts(services, { from: 10, to: 20 })).toEqual([10, 15, 20]);
  });

  it('with only from, or only to, limits on that side only', () => {
    const services = newExpenseServices();
    for (const original_amount of [5, 10, 15]) add(services, { original_amount });
    expect(amounts(services, { from: 10 })).toEqual([10, 15]);
    expect(amounts(services, { to: 10 })).toEqual([5, 10]);
  });

  it('with from greater than to keeps no expense', () => {
    const services = newExpenseServices();
    for (const original_amount of [5, 10, 15]) add(services, { original_amount });
    expect(amounts(services, { from: 15, to: 5 })).toEqual([]);
  });

  it('compares the original amount, not the converted one', () => {
    const services = newExpenseServices();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    add(services, USD_30_WORTH_15_EUR);
    expect(amounts(services, { from: 20, to: 40 })).toEqual([30]);
    expect(amounts(services, { from: 10, to: 20 })).toEqual([]);
  });
});

describe('ExpenseService.list search', () => {
  const ids = (page: { items: { id: number }[] }) => page.items.map((r) => r.id);

  it('matches the original amount as stored', () => {
    const services = newExpenseServices();
    const fraction = add(services, { original_amount: 1234.5 });
    const whole = add(services, { original_amount: 100 });
    add(services, { original_amount: 7 });
    expect(ids(services.expenses.list({ search: '1234.5' }))).toEqual([fraction.id]);
    expect(ids(services.expenses.list({ search: '100' }))).toEqual([whole.id]);
  });

  it('matches part of the date', () => {
    const services = newExpenseServices();
    const early = add(services, { date: '2025-03-01' });
    const late = add(services, { date: '2025-03-31' });
    add(services, { date: '2025-04-03' });
    expect(ids(services.expenses.list({ search: '2025-03' }))).toEqual([late.id, early.id]);
  });

  it('matches the description case-insensitively in Cyrillic', () => {
    const services = newExpenseServices();
    const coffee = add(services, { description: 'КАВА з собою' });
    add(services, { description: 'Таксі' });
    expect(ids(services.expenses.list({ search: 'кава' }))).toEqual([coffee.id]);
  });

  it('does not match the original currency or the currency', () => {
    const services = newExpenseServices();
    add(services, { original_currency: 'CZK' });
    expect(services.expenses.list({ search: 'czk' }).total).toBe(0);
    expect(services.expenses.list({ currency: 'EUR', search: 'czk' }).total).toBe(0);
    expect(services.expenses.list({ currency: 'EUR', search: 'eur' }).total).toBe(0);
  });

  it('does not match the converted amount', () => {
    const services = newExpenseServices();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    add(services, USD_30_WORTH_15_EUR);
    expect(services.expenses.list({ currency: 'EUR', search: '15' }).total).toBe(0);
    expect(services.expenses.list({ search: '15' }).total).toBe(0);
  });

  it('does not match the Mandatory and Regular flags', () => {
    const services = newExpenseServices();
    add(services, { date: '2026-03-05', original_amount: 2, mandatory: true, regular: true });
    expect(services.expenses.list({ search: '1' }).total).toBe(0);
    expect(services.expenses.list({ currency: 'EUR', search: '1' }).total).toBe(0);
  });
});

describe('ExpenseService.list alphanumeric order', () => {
  const ALPHANUMERIC = [
    '10 кг',
    'apple',
    'Food',
    'Zoo',
    'гора',
    'ґанок',
    'ель',
    'єнот',
    'исток',
    'іній',
    'Їжа',
    'Яблуко',
  ];
  const descriptions = (page: { items: { description: string | null }[] }) => page.items.map((r) => r.description);

  function addInByteOrder(services: ExpenseServices) {
    for (const description of [...ALPHANUMERIC].sort()) add(services, { description });
  }

  it('sorts by description ascending, in a default currency and without one', () => {
    const services = newExpenseServices();
    addInByteOrder(services);
    expect(descriptions(services.expenses.list({ sortBy: 'description', sortOrder: 'asc' }))).toEqual(ALPHANUMERIC);
    expect(descriptions(services.expenses.list({ currency: 'EUR', sortBy: 'description', sortOrder: 'asc' }))).toEqual(
      ALPHANUMERIC,
    );
  });

  it('sorts by description descending in the reverse order', () => {
    const services = newExpenseServices();
    addInByteOrder(services);
    expect(descriptions(services.expenses.list({ sortBy: 'description', sortOrder: 'desc' }))).toEqual(
      [...ALPHANUMERIC].reverse(),
    );
  });

  it('keeps the default order, newest first, for descriptions equal but for case', () => {
    const services = newExpenseServices();
    const older = add(services, { date: '2026-03-01', description: 'КАВА' });
    const newer = add(services, { date: '2026-03-05', description: 'кава' });
    const page = services.expenses.list({ sortBy: 'description', sortOrder: 'asc' });
    expect(page.items.map((r) => r.id)).toEqual([newer.id, older.id]);
  });

  it('sorts a Latin letter with a diacritic next to its base letter', () => {
    const services = newExpenseServices();
    for (const description of ['Food', 'éclair', 'eclair']) add(services, { description });
    expect(descriptions(services.expenses.list({ sortBy: 'description' }))).toEqual(['eclair', 'éclair', 'Food']);
  });

  it('sorts numbers inside the description by value', () => {
    const services = newExpenseServices();
    for (const description of ['Кава 10', '100 кг', 'Кава 2', '9 кг', '10 кг', 'кава']) add(services, { description });
    expect(descriptions(services.expenses.list({ sortBy: 'description' }))).toEqual([
      '9 кг',
      '10 кг',
      '100 кг',
      'кава',
      'Кава 2',
      'Кава 10',
    ]);
  });

  it('sorts other Cyrillic letters among the Cyrillic letters', () => {
    const services = newExpenseServices();
    for (const description of ['Яблуко', 'Эскимо', 'єнот', 'ёлка', 'ель', 'apple']) add(services, { description });
    expect(descriptions(services.expenses.list({ sortBy: 'description' }))).toEqual([
      'apple',
      'ель',
      'ёлка',
      'єнот',
      'Эскимо',
      'Яблуко',
    ]);
  });
});

describe('ExpenseService.list sort by category', () => {
  it('orders expenses by category id, not by the category name, in a default currency and without one', () => {
    const services = newExpenseServices();
    const zeta = categoryId(services, 'Zeta');
    const alpha = categoryId(services, 'Alpha');
    const inAlpha = add(services, { category_id: alpha });
    const inZeta = add(services, { category_id: zeta });
    const ids = (currency?: string) =>
      services.expenses.list({ currency, sortBy: 'category_id', sortOrder: 'asc' }).items.map((r) => r.id);
    expect(ids()).toEqual([inZeta.id, inAlpha.id]);
    expect(ids('EUR')).toEqual([inZeta.id, inAlpha.id]);
  });
});

describe('ExpenseService.list unknown sort column', () => {
  const SORTABLE =
    'id, created_at, updated_at, origin, date, original_amount, original_currency, category_id, mandatory, regular, ' +
    'subscription, account_id, description, transaction_id, refund_of_id, currency, amount, rate_match';

  it('throws an error naming the column and listing the sortable columns', () => {
    const services = newExpenseServices();
    expect(() => services.expenses.list({ sortBy: 'foo' as never })).toThrow(
      `Cannot sort by "foo". Sortable columns: ${SORTABLE}`,
    );
    expect(() => services.expenses.list({ currency: 'EUR', sortBy: 'foo' as never })).toThrow(
      `Cannot sort by "foo". Sortable columns: ${SORTABLE}`,
    );
  });

  it('sorts by every column of a listed row except the labels and the category color and icon, in a default currency and without one', () => {
    const services = newExpenseServices();
    add(services, { description: 'Lunch' });
    const columns = Object.keys(services.expenses.list({ currency: 'EUR' }).items[0]).filter(
      (c) => c !== 'category' && c !== 'category_color' && c !== 'category_icon' && c !== 'account',
    );
    expect(columns).toContain('amount');
    for (const sortBy of columns) {
      expect(() => services.expenses.list({ currency: 'EUR', sortBy: sortBy as never })).not.toThrow();
      expect(() => services.expenses.list({ sortBy: sortBy as never })).not.toThrow();
    }
  });

  it('throws the same error for the category label', () => {
    const services = newExpenseServices();
    expect(() => services.expenses.list({ sortBy: 'category' as never })).toThrow(
      `Cannot sort by "category". Sortable columns: ${SORTABLE}`,
    );
  });
});

describe('ExpenseService.list by its transaction', () => {
  it('the filter Linked to a transaction keeps the records with one, or without one', () => {
    const { services, food, link } = linksSetup();
    const linked = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    const typed = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 5,
        original_currency: 'EUR',
        category_id: food.id,
      }),
    );
    const ids = (transaction: boolean) => services.expenses.list({ transaction }).items.map((item) => item.id);

    expect(ids(true)).toEqual([linked.id]);
    expect(ids(false)).toEqual([typed.id]);
    expect(services.expenses.list({ transaction: true, currency: 'EUR' }).items.map((item) => item.id)).toEqual([
      linked.id,
    ]);
  });
});

describe('ExpenseService.list in the order of the transactions', () => {
  it('expenses of one date are listed by the sequence of their transactions, those typed by hand after them, by default', () => {
    const { services, food, link } = linksSetup();
    link('Purchase', 'expenses', { original_amount: 100, category_id: food.id, description: 'purchase' });
    unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 5,
        original_currency: 'EUR',
        category_id: food.id,
        description: 'typed',
      }),
    );
    link('Groceries', 'expenses', { original_amount: 45, category_id: food.id, description: 'groceries' });
    const described = (options = {}) => services.expenses.list(options).items.map((item) => item.description);

    const groceriesNewestAsTheFirstRowOfAStatementWrittenNewestFirst = described({ currency: 'EUR' });
    expect(groceriesNewestAsTheFirstRowOfAStatementWrittenNewestFirst).toEqual(['groceries', 'purchase', 'typed']);
  });
});
