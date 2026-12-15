import { describe, it, expect } from 'vitest';
import type { ExpenseField } from '@services';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { importInto, setup } from '../unit/transactions/helpers';
import { count, scaled } from './scale';

const HEADER = ['date', 'time', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'];
const STATEMENTS = 20;
const PER_STATEMENT = scaled(1_000, 10_000);
const STORED = STATEMENTS * PER_STATEMENT;
const LINKED = scaled(200, 2_000);
const DATES = days('2016-01-01', '2025-12-31');

/** The dates statement `index` covers: one twentieth of `DATES`, in order. */
function periodOf(index: number): { from: string; to: string } {
  const size = Math.floor(DATES.length / STATEMENTS);
  const dates = DATES.slice(index * size, index === STATEMENTS - 1 ? DATES.length : (index + 1) * size);
  return { from: dates[0], to: dates[dates.length - 1] };
}

/** `count` card payments spread over the period of statement `index`, oldest first, with ids `<prefix><n>`. */
function statementRows(index: number, count: number, prefix: string): string[][] {
  const period = periodOf(index);
  const dates = DATES.filter((date) => date >= period.from && date <= period.to);
  return Array.from({ length: count }, (_, n) => {
    const date = dates[Math.floor((n * dates.length) / count)];
    const time = `${String(n % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}:00`;
    return [date, time, String(-1 - (n % 997) / 10), 'EUR', `Payment ${n % 300}`, `${prefix}${n}`];
  });
}

/** Milliseconds `run` takes, with what it answers. */
function timed<T>(run: () => T): { answer: T; elapsed: number } {
  const start = performance.now();
  const answer = run();
  return { answer, elapsed: performance.now() - start };
}

/**
 * The order of transactions, on 200,000 transactions of one card in 20 statements of half a year each, 2,000 of them
 * approved by an expense (a tenth of them when light). Each read test is one request of a page that shows transactions or records made of them in
 * their order; each write test is a change that moves transactions in that order.
 */
describe(`The order of ${count(STORED)} transactions`, () => {
  const { services, mono, black } = setup();
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const imports: number[] = [];
  let statementIds: number[] = [];
  /** A transaction approved by an expense, whose details the page opens. */
  let detailsId = 0;

  it(`stores ${count(STORED)} transactions in ${STATEMENTS} statements`, () => {
    for (let index = 0; index < STATEMENTS; index++) {
      const result = importInto(
        services,
        mono.id,
        black.id,
        [HEADER, ...statementRows(index, PER_STATEMENT, `T${index}-`)],
        {
          period: periodOf(index),
        },
      );
      expect(result.imported).toBe(PER_STATEMENT);
      imports.push(result.statement_import_id as number);
    }
    statementIds = imports.map((id) => services.statementImports.get(id)?.statements[0].id as number);
  }, 300_000);

  it(`makes an expense of each of ${count(LINKED)} transactions`, () => {
    const ids = services.transactions
      .list({ currency: 'EUR', sortBy: 'id', sortOrder: 'asc', size: LINKED })
      .items.map((t) => t.id);
    detailsId = ids[0];
    for (const id of ids) {
      const defaults = unwrap(services.transactionLinks.defaults(id, 'expenses'));
      unwrap(services.transactionLinks.create(id, 'expenses', { ...defaults, category_id: food.id }));
    }
    expect(services.expenses.list({ size: 1 }).total).toBe(LINKED);
  }, 300_000);

  it('lists the first page of all transactions, newest first', () => {
    const { answer, elapsed } = timed(() => services.transactions.list({ currency: 'EUR', page: 1, size: 50 }));
    expect(answer.total).toBe(STORED);
    expect(answer.items[0].date).toBe(periodOf(STATEMENTS - 1).to);
    expect(elapsed).toBeLessThan(3_000);
  });

  it('lists the first page of the transactions of one year, newest first', () => {
    const { answer, elapsed } = timed(() =>
      services.transactions.list({
        currency: 'EUR',
        date_from: '2020-01-01',
        date_to: '2020-12-31',
        page: 1,
        size: 50,
      }),
    );
    expect(answer.items).toHaveLength(50);
    expect(elapsed).toBeLessThan(3_000);
  });

  it('lists the first page of Pending, oldest first', () => {
    const { answer, elapsed } = timed(() =>
      services.transactions.list({
        currency: 'EUR',
        status: ['pending'],
        sortBy: 'sequence',
        sortOrder: 'asc',
        page: 1,
        size: 50,
      }),
    );
    expect(answer.total).toBe(STORED - LINKED);
    expect(elapsed).toBeLessThan(3_000);
  });

  it('counts the tabs of all years', () => {
    const { answer, elapsed } = timed(() => services.transactions.statusCounts({}));
    expect(answer).toEqual({ pending: STORED - LINKED, approved: LINKED, ignored: 0 });
    expect(elapsed).toBeLessThan(3_000);
  });

  it('opens the details of one transaction', () => {
    // As the page Reconciliation asks for a transaction that is not on its page.
    const { answer, elapsed } = timed(() =>
      services.transactions.list({ id: [detailsId], currency: 'EUR', summary: false }),
    );
    expect(answer.items).toHaveLength(1);
    expect(elapsed).toBeLessThan(3_000);
  });

  it(`lists the first page of the ${count(LINKED)} expenses made of transactions in the default order`, () => {
    const { answer, elapsed } = timed(() => services.expenses.list({ currency: 'EUR', page: 1, size: 50 }));
    expect(answer.total).toBe(LINKED);
    expect(answer.items).toHaveLength(50);
    expect(elapsed).toBeLessThan(3_000);
  });

  it(`exports the ${count(LINKED)} expenses made of transactions in the default order`, () => {
    const columns = ['date', 'category', 'original_amount', 'original_currency', 'amount', 'currency', 'description'];
    const { answer, elapsed } = timed(() =>
      unwrap(services.expenses.export({ currency: 'EUR' }, columns as ExpenseField[])),
    );
    expect(answer).toHaveLength(LINKED + 1);
    expect(elapsed).toBeLessThan(5_000);
  });

  let middle = 0;
  it(`imports a statement of ${count(PER_STATEMENT)} rows into the middle of the history`, () => {
    const index = STATEMENTS / 2;
    const { answer, elapsed } = timed(() =>
      importInto(services, mono.id, black.id, [HEADER, ...statementRows(index, PER_STATEMENT, 'M')], {
        period: periodOf(index),
      }),
    );
    expect(answer.imported).toBe(PER_STATEMENT);
    middle = answer.statement_import_id as number;
    expect(elapsed).toBeLessThan(60_000);
  }, 120_000);

  it('widens the period of the oldest statement', () => {
    const { to } = periodOf(0);
    const { elapsed } = timed(() =>
      unwrap(services.statementImports.updatePeriod(statementIds[0], { from: '2015-12-01', to })),
    );
    expect(elapsed).toBeLessThan(30_000);
  }, 60_000);

  it('undoes the import in the middle of the history', () => {
    const { answer, elapsed } = timed(() => unwrap(services.statementImports.batchDelete([middle])));
    expect(answer.deleted).toBe(1);
    expect(elapsed).toBeLessThan(30_000);
  }, 60_000);

  it('lists the first page of all transactions, newest first, after the changes', () => {
    const { answer, elapsed } = timed(() => services.transactions.list({ currency: 'EUR', page: 1, size: 50 }));
    expect(answer.total).toBe(STORED);
    expect(elapsed).toBeLessThan(3_000);
  });
});
