import { describe, it, expect } from 'vitest';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { importInto, setup } from '../unit/transactions/helpers';

const HEADER = ['date', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'];
const STORED = 10_000;
const IMPORTED = 1_000;
const RULES = 300;
const SHOPS = 400;
const DATES = days('2025-01-01', '2026-03-14');

/** `count` card payments in EUR from `first` on, spread over `DATES`, each at one of `SHOPS` shops. */
function operations(first: number, count: number): string[][] {
  return Array.from({ length: count }, (_, at) => {
    const n = first + at;
    const date = DATES[Math.floor((at * DATES.length) / count)];
    return [date, String(-1 - (n % 997) / 10), 'EUR', `SHOP ${n % SHOPS} CARD PAYMENT`, `T${n}`];
  });
}

/**
 * A rules file of `RULES` rules: one per shop, description contains its name, an expense of Food, every tenth Sure;
 * every twentieth, from the tenth on, offers three results to choose from instead (Food, Household, Ignore); every
 * twentieth is instead a rule of Ignore of the payments below `-50` at the shop of the rule before it, so the large
 * payments of that shop have several matches; every fortieth of those, from the thirty-ninth on, has priority 10
 * instead and covers the rule of the shop. Every fiftieth rule, from the twenty-fifth on, has priority -10.
 */
function rulesFile(): string {
  return JSON.stringify(
    Array.from({ length: RULES }, (_, n) =>
      n % 20 === 19
        ? {
            name: `Large at shop ${n}`,
            conditions: [
              { field: 'description', operator: 'contains', values: [`SHOP ${n - 1} CARD`] },
              { field: 'amount', operator: 'less than', values: [-50] },
            ],
            results: [{ action: 'ignore' }],
            priority: n % 40 === 39 ? 10 : 0,
          }
        : {
            name: `Shop ${n}`,
            conditions: [{ field: 'description', operator: 'contains', values: [`SHOP ${n} CARD`] }],
            results:
              n % 20 === 9
                ? [
                    { action: 'create', table: 'expenses', category: 'Food' },
                    { action: 'create', table: 'expenses', category: 'Household' },
                    { action: 'ignore' },
                  ]
                : [{ action: 'create', table: 'expenses', category: 'Food' }],
            level: n % 10 === 0 ? 'sure' : 'suggestion',
            priority: n % 50 === 25 ? -10 : 0,
          },
    ),
  );
}

/** Milliseconds `run` takes, with what it answers. */
function timed<T>(run: () => T): { answer: T; elapsed: number } {
  const start = performance.now();
  const answer = run();
  return { answer, elapsed: performance.now() - start };
}

/**
 * 10,000 pending transactions of one card at 400 shops, and a rules file of 300 rules. Each test is one request,
 * so each reports its own duration.
 */
describe('Classification rules on 10,000 transactions', () => {
  const { services, mono, black } = setup();
  unwrap(services.categories.create({ name: 'Food' }));
  unwrap(services.categories.create({ name: 'Household' }));

  it('stores 10,000 transactions', () => {
    expect(importInto(services, mono.id, black.id, [HEADER, ...operations(0, STORED)]).imported).toBe(STORED);
  }, 120_000);

  it('imports a file of 300 rules', () => {
    const { answer, elapsed } = timed(() => unwrap(services.rules.importFile(rulesFile())));
    expect(answer).toMatchObject({ imported: RULES, failed: [] });
    expect(elapsed).toBeLessThan(5_000);
  }, 600_000);

  it('lists the rules, most pending first', () => {
    const { answer, elapsed } = timed(() => services.rules.list({ sortBy: 'pending', sortOrder: 'desc', size: 50 }));
    expect(answer.total).toBe(RULES);
    expect(answer.items[0].pending).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Pending with the proposals', () => {
    const { answer, elapsed } = timed(() =>
      services.transactions.list({
        currency: 'EUR',
        status: ['pending'],
        sortBy: 'date',
        sortOrder: 'asc',
        page: 1,
        size: 50,
      }),
    );
    expect(answer.total).toBe(STORED);
    expect(answer.items.every((item) => item.proposal !== null)).toBe(true);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Pending with a Choice', () => {
    const { answer, elapsed } = timed(() =>
      services.transactions.list({ currency: 'EUR', status: ['pending'], level: ['choice'], page: 1, size: 50 }),
    );
    expect(answer.total).toBeGreaterThan(0);
    expect(answer.items[0].proposal).toMatchObject({ label: '3 options', level: 'choice' });
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Pending with an Ignore among its options', () => {
    const { answer, elapsed } = timed(() =>
      services.transactions.list({ currency: 'EUR', status: ['pending'], proposal: ['ignore'], page: 1, size: 50 }),
    );
    expect(answer.total).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Pending with Several matches', () => {
    const { answer, elapsed } = timed(() =>
      services.transactions.list({ currency: 'EUR', status: ['pending'], level: ['conflict'], page: 1, size: 50 }),
    );
    expect(answer.total).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('imports a statement of 1,000 rows against 300 rules', () => {
    const { answer, elapsed } = timed(() =>
      importInto(services, mono.id, black.id, [HEADER, ...operations(STORED, IMPORTED)]),
    );
    expect(answer.imported).toBe(IMPORTED);
    expect(elapsed).toBeLessThan(3_000);
  }, 120_000);

  it('imports a statement of 10 rows against 300 rules', () => {
    const { answer, elapsed } = timed(() =>
      importInto(services, mono.id, black.id, [HEADER, ...operations(STORED + IMPORTED, 10)]),
    );
    expect(answer.imported).toBe(10);
    expect(elapsed).toBeLessThan(2_000);
  }, 120_000);

  let added = 0;

  it('adds one rule', () => {
    const food = services.categories.choices().find((category) => category.name === 'Food')?.id;
    const { answer, elapsed } = timed(() =>
      unwrap(
        services.rules.create({
          name: 'Shop 7 small',
          conditions: [
            { field: 'description', operator: 'contains', values: ['SHOP 7 CARD'] },
            { field: 'amount', operator: 'greater than', values: [-20] },
          ],
          results: [{ action: 'create', table: 'expenses', category_id: food }],
          level: 'sure',
        }),
      ),
    );
    added = answer.id;
    expect(services.rules.get(added)?.pending).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('changes one rule', () => {
    const { elapsed } = timed(() => unwrap(services.rules.update(added, { results: [{ action: 'ignore' }] })));
    expect(services.rules.get(added)?.conflicts).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('approves the Sure proposals of a selection of 500 transactions', () => {
    const ids = services.transactions
      .list({ currency: 'EUR', status: ['pending'], level: ['sure'], size: 500 })
      .items.map((item) => item.id);
    const { answer, elapsed } = timed(() => unwrap(services.proposals.batchApprove(ids)));
    expect(answer).toMatchObject({ left: 0, failed: 0 });
    expect(answer.approved + answer.ignored).toBe(ids.length);
    expect(elapsed).toBeLessThan(10_000);
  }, 600_000);

  it('replaces the 240 rules of the file whose level changed, over the candidates of every rule', () => {
    const changed = rulesFile().replace(/"suggestion"/g, '"sure"');
    const { answer, elapsed } = timed(() => unwrap(services.rules.importFile(changed, { replace: true })));
    expect(answer).toMatchObject({ imported: 0, replaced: 240, failed: [] });
    expect(elapsed).toBeLessThan(5_000);
  }, 600_000);
});
