import { describe, it, expect } from 'vitest';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { importInto, setup } from '../unit/transactions/helpers';
import { count, scaled } from './scale';
import { fastest } from './timing';

const HEADER = ['date', 'time', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'];
const STORED = scaled(10_000, 50_000);
const LINKED = scaled(2_000, 10_000);
const IGNORED = scaled(1_000, 5_000);
/** The purchases and refunds the undo test approves, and the transactions of the approval filters. */
const PAIRS = scaled(200, 1_000);
const STREAMING = scaled(400, 2_000);
const SELECTED = scaled(2_000, 10_000);
const DATES = days('2016-01-01', '2026-03-14');
/** The days before them, of the purchases and the refunds the undo test approves. */
const DAYS_BEFORE = days('2015-01-01', '2015-06-30');

/** `STORED` card payments in EUR spread over `DATES`, each with its own id. */
function operations(): string[][] {
  return Array.from({ length: STORED }, (_, n) => {
    const date = DATES[Math.floor((n * DATES.length) / STORED)];
    const time = `${String(n % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}:00`;
    return [date, time, String(-1 - (n % 997) / 10), 'EUR', `Payment ${n % 300}`, `T${n}`];
  });
}

/** Milliseconds `run` takes, with what it answers. */
function timed<T>(run: () => T): { answer: T; elapsed: number } {
  const start = performance.now();
  const answer = run();
  return { answer, elapsed: performance.now() - start };
}

/**
 * 50,000 transactions of one card: 10,000 approved by an expense each, 5,000 ignored, the rest pending (a fifth of them
 * when light). Each test is one request of the page Reconciliation, so each reports its own duration.
 */
describe(`Reconciliation on ${count(STORED)} transactions`, () => {
  const { services, mono, black } = setup();
  const food = unwrap(services.categories.create({ name: 'Food' }));
  let ids: number[] = [];
  const year = { date_from: '2025-01-01', date_to: '2025-12-31' };

  it(`stores ${count(STORED)} transactions`, () => {
    expect(importInto(services, mono.id, black.id, [HEADER, ...operations()]).imported).toBe(STORED);
    ids = services.transactions
      .list({ currency: 'EUR', sortBy: 'id', sortOrder: 'asc', size: STORED })
      .items.map((t) => t.id);
    expect(ids).toHaveLength(STORED);
  });

  it(`makes an expense of each of ${count(LINKED)} transactions`, () => {
    for (const id of ids.slice(0, LINKED)) {
      const defaults = unwrap(services.transactionLinks.defaults(id, 'expenses'));
      unwrap(services.transactionLinks.create(id, 'expenses', { ...defaults, category_id: food.id }));
    }
    expect(services.expenses.list({ size: 1 }).total).toBe(LINKED);
  }, 180_000);

  it(`ignores ${count(IGNORED)} transactions in one request`, () => {
    const { answer, elapsed } = timed(() => unwrap(services.transactions.ignore(ids.slice(LINKED, LINKED + IGNORED))));
    expect(answer).toEqual({ ignored: IGNORED, skipped: 0 });
    expect(elapsed).toBeLessThan(5_000);
  });

  it('counts the tabs of all years', () => {
    const { answer, elapsed } = fastest(() => services.transactions.statusCounts({}));
    expect(answer).toEqual({ pending: STORED - LINKED - IGNORED, approved: LINKED, ignored: IGNORED });
    expect(elapsed).toBeLessThan(1_000);
  });

  it('counts the tabs of one year', () => {
    const { answer, elapsed } = fastest(() => services.transactions.statusCounts(year));
    expect(answer.pending + answer.approved + answer.ignored).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Pending, oldest first', () => {
    const { answer, elapsed } = fastest(() =>
      services.transactions.list({
        currency: 'EUR',
        status: ['pending'],
        sortBy: 'sequence',
        sortOrder: 'asc',
        page: 1,
        size: 50,
      }),
    );
    expect(answer.total).toBe(STORED - LINKED - IGNORED);
    expect(answer.items).toHaveLength(50);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Approved, last changed first', () => {
    const { answer, elapsed } = fastest(() =>
      services.transactions.list({
        currency: 'EUR',
        status: ['approved'],
        sortBy: 'status_at',
        sortOrder: 'desc',
        page: 1,
        size: 50,
      }),
    );
    expect(answer.total).toBe(LINKED);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Ignored of one year, last changed first', () => {
    const { answer, elapsed } = fastest(() =>
      services.transactions.list({
        ...year,
        currency: 'EUR',
        status: ['ignored'],
        sortBy: 'status_at',
        sortOrder: 'desc',
        page: 1,
        size: 50,
      }),
    );
    expect(answer.items.length).toBeLessThanOrEqual(50);
    expect(elapsed).toBeLessThan(1_000);
  });

  it(`lists the first page of the ${count(LINKED)} expenses made of transactions in the default order`, () => {
    const { answer, elapsed } = fastest(() => services.expenses.list({ currency: 'EUR', page: 1, size: 50 }));
    expect(answer.total).toBeGreaterThanOrEqual(LINKED);
    expect(answer.items).toHaveLength(50);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('opens the details of one transaction with its linked records and its history', () => {
    const id = ids[0];
    const { answer, elapsed } = fastest(() => ({
      row: services.transactions.list({ id: [id], currency: 'EUR' }).items[0],
      records: unwrap(services.transactionLinks.records(id)).records,
      history: services.transactionHistory.of(id),
    }));
    expect(answer.row.status).toBe('approved');
    expect(answer.records).toHaveLength(1);
    expect(answer.history.map((entry) => entry.kind)).toEqual(['record', 'import']);
    expect(elapsed).toBeLessThan(500);
  });

  it('makes a record of one pending transaction', () => {
    const id = ids[STORED - 1];
    const { elapsed } = timed(() => {
      const defaults = unwrap(services.transactionLinks.defaults(id, 'expenses'));
      unwrap(services.transactionLinks.create(id, 'expenses', { ...defaults, category_id: food.id }));
    });
    expect(services.transactions.list({ id: [id], currency: 'EUR' }).items[0].status).toBe('approved');
    // Measured near 1,500 ms here, against 10 ms for the same record made right after the 10,000 above: the cause is
    // not found yet.
    expect(elapsed).toBeLessThan(3_000);
  });

  it(`undoes ${count(2 * PAIRS)} approvals of purchases and their refunds in one request`, () => {
    const rows = Array.from({ length: PAIRS }, (_, n) => {
      const day = DAYS_BEFORE[n % DAYS_BEFORE.length];
      const amount = 10 + n / 100;
      return [
        [day, '10:00:00', String(-amount), 'EUR', `Shop ${n}`, `S${n}`],
        [day, '12:00:00', String(amount), 'EUR', `Shop ${n}`, `R${n}`],
      ];
    }).flat();
    expect(importInto(services, mono.id, black.id, [HEADER, ...rows]).imported).toBe(2 * PAIRS);
    unwrap(
      services.rules.create({
        name: 'Shops',
        conditions: [
          { field: 'description', operator: 'contains', values: ['Shop'] },
          { field: 'amount', operator: 'less than', values: [0] },
        ],
        results: [{ action: 'create', table: 'expenses', category_id: food.id }],
        level: 'sure',
      }),
    );
    const range = { date_from: DAYS_BEFORE[0], date_to: DAYS_BEFORE[DAYS_BEFORE.length - 1] };
    const approved = timed(() => unwrap(services.proposals.batchApprove({ ...range, status: ['pending'] })));
    expect(approved.answer.approved).toBe(2 * PAIRS);

    const filter = { approval_id: [approved.answer.approval_id as number], status: ['approved' as const] };
    const counts = fastest(() => services.approvals.undoCounts(filter));
    const undone = timed(() => unwrap(services.approvals.undo(filter)));

    expect(undone.answer).toEqual({ ...counts.answer, status: 'pending' });
    expect(undone.answer).toMatchObject({ undone: 2 * PAIRS, linked: 0, kept: 0 });
    expect(counts.elapsed).toBeLessThan(1_000);
    // Measured near 300 ms.
    expect(undone.elapsed).toBeLessThan(2_000);
  }, 180_000);

  it('lists the first page of Approved by each of the filters Approval and Approval date', () => {
    unwrap(
      services.rules.create({
        name: 'Streaming',
        conditions: [{ field: 'description', operator: 'contains', values: ['Streaming'] }],
        results: [{ action: 'create', table: 'expenses', category_id: food.id }],
        level: 'sure',
        auto_approve: true,
      }),
    );
    const rows = Array.from({ length: STREAMING }, (_, n) => [
      DAYS_BEFORE[n % DAYS_BEFORE.length],
      '09:00:00',
      String(-1 - n / 100),
      'EUR',
      `Streaming ${n}`,
      `A${n}`,
    ]);
    expect(importInto(services, mono.id, black.id, [HEADER, ...rows]).imported).toBe(STREAMING);
    const firstPage = (filter: object) =>
      fastest(() =>
        services.transactions.list({
          ...filter,
          currency: 'EUR',
          status: ['approved'],
          sortBy: 'status_at',
          sortOrder: 'desc',
          page: 1,
          size: 50,
        }),
      );

    const auto = firstPage({ approval_source: ['auto'] });
    const manual = firstPage({ approval_source: ['manual'] });
    const dated = firstPage({ approval_date: { from: '2020-01-01' } });

    expect([auto.answer.total, manual.answer.total, dated.answer.total]).toEqual([
      STREAMING,
      LINKED + 1,
      LINKED + STREAMING + 1,
    ]);
    // Measured at 24, 100, and 85 ms.
    for (const { elapsed } of [auto, manual, dated]) expect(elapsed).toBeLessThan(1_000);
  }, 180_000);

  it(`lists the shared proposals of ${count(SELECTED)} selected transactions`, () => {
    const household = unwrap(services.categories.create({ name: 'Household' }));
    unwrap(
      services.rules.create({
        name: 'Payments',
        conditions: [{ field: 'description', operator: 'contains', values: ['Payment'] }],
        results: [
          { action: 'create', table: 'expenses', category_id: household.id },
          { action: 'create', table: 'expenses', category_id: food.id },
          { action: 'ignore' },
        ],
        level: 'suggestion',
      }),
    );
    // The last days before the one approved above, with a day more than the selection needs.
    const last = DATES.length - 2;
    const filter = {
      status: ['pending' as const],
      date_from: DATES[last - Math.ceil((SELECTED * DATES.length) / STORED)],
      date_to: DATES[last],
    };
    const pending = services.transactions.list({ ...filter, currency: 'EUR', size: STORED }).items.map((t) => t.id);
    const excludeIds = pending.slice(SELECTED);
    const chosen = pending.slice(0, SELECTED);
    expect(chosen).toHaveLength(SELECTED);

    const byIds = fastest(() => services.proposals.shared(chosen));
    const byFilters = fastest(() => services.proposals.shared({ ...filter, excludeIds }));

    expect(byIds.answer.map(({ label }) => label)).toEqual(['Expense · Food', 'Expense · Household', 'Ignore']);
    expect(byFilters.answer).toEqual(byIds.answer);
    // Measured near 50 ms by ids and 120 ms by the filters.
    expect(byIds.elapsed).toBeLessThan(200);
    expect(byFilters.elapsed).toBeLessThan(200);
  }, 180_000);
});
