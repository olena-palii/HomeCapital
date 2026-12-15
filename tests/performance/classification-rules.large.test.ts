import { describe, it, expect } from 'vitest';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { importInto, setup } from '../unit/transactions/helpers';
import { count, scaled } from './scale';
import { fastest } from './timing';

const HEADER = ['date', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'];
const STORED = scaled(1_000, 10_000);
const IMPORTED = scaled(100, 1_000);
const RULES = 300;
/** The transactions of a selection the tests approve. */
const SELECTION = scaled(50, 500);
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

/**
 * Stores the rates of every day of the data, as a sync stores them: a record is converted without a search.
 * @param services - the services.
 */
function storeRates(services: ReturnType<typeof setup>['services']): void {
  const pairs = [
    ['EUR', 'USD'],
    ['EUR', 'UAH'],
    ['EUR', 'CZK'],
    ['USD', 'EUR'],
    ['USD', 'UAH'],
    ['USD', 'CZK'],
  ];
  services.rates.import([
    ['date', 'from_currency', 'to_currency', 'rate'],
    ...DATES.flatMap((date) => pairs.map(([from, to]) => [date, from, to, '1.1'])),
  ]);
}

/** Milliseconds `run` takes, with what it answers. */
function timed<T>(run: () => T): { answer: T; elapsed: number } {
  const start = performance.now();
  const answer = run();
  return { answer, elapsed: performance.now() - start };
}

/**
 * 10,000 pending transactions of one card at 400 shops (1,000 when light), and a rules file of 300 rules. Each test
 * is one request, so each reports its own duration.
 */
describe(`Classification rules on ${count(STORED)} transactions`, () => {
  const { services, mono, black } = setup();
  unwrap(services.categories.create({ name: 'Food' }));
  unwrap(services.categories.create({ name: 'Household' }));

  it(`stores ${count(STORED)} transactions`, () => {
    expect(importInto(services, mono.id, black.id, [HEADER, ...operations(0, STORED)]).imported).toBe(STORED);
  }, 120_000);

  it('imports a file of 300 rules', () => {
    const { answer, elapsed } = timed(() => unwrap(services.rules.importFile(rulesFile())));
    expect(answer).toMatchObject({ imported: RULES, failed: [] });
    expect(elapsed).toBeLessThan(5_000);
  }, 600_000);

  it('lists the rules, most pending first', () => {
    const { answer, elapsed } = fastest(() =>
      services.rules.list({ kind: ['custom'], sortBy: 'pending', sortOrder: 'desc', size: 50 }),
    );
    expect(answer.total).toBe(RULES);
    expect(answer.items[0].pending).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Pending with the proposals', () => {
    const { answer, elapsed } = fastest(() =>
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
    const { answer, elapsed } = fastest(() =>
      services.transactions.list({ currency: 'EUR', status: ['pending'], level: ['choice'], page: 1, size: 50 }),
    );
    expect(answer.total).toBeGreaterThan(0);
    expect(answer.items[0].proposal).toMatchObject({ label: '3 options', level: 'choice' });
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Pending with an Ignore among its options', () => {
    const { answer, elapsed } = fastest(() =>
      services.transactions.list({ currency: 'EUR', status: ['pending'], proposal: ['ignore'], page: 1, size: 50 }),
    );
    expect(answer.total).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('lists the first page of Pending with Several matches', () => {
    const { answer, elapsed } = fastest(() =>
      services.transactions.list({ currency: 'EUR', status: ['pending'], level: ['conflict'], page: 1, size: 50 }),
    );
    expect(answer.total).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1_000);
  });

  it(`imports a statement of ${count(IMPORTED)} rows against 300 rules`, () => {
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

  it(`approves the Sure proposals of a selection of ${count(SELECTION)} transactions`, () => {
    const ids = services.transactions
      .list({ currency: 'EUR', status: ['pending'], level: ['sure'], size: SELECTION })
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

/**
 * 10,000 pending transactions with 300 rules of the user and the five built-in rules enabled: 8,000 card payments,
 * 500 transfers from Black to Savings, each side its own transaction, and 500 trades of XTB, each with its fee of the
 * same row of the statement (a tenth of each when light). A rule of the user makes every trade one side of a
 * transfer, Sure.
 */
describe(`Built-in rules on ${count(STORED)} transactions`, () => {
  const { services, mono, black } = setup();
  unwrap(services.categories.create({ name: 'Food' }));
  unwrap(services.categories.create({ name: 'Household' }));
  const savings = unwrap(
    services.accounts.create({ institution_id: mono.id, name: 'Savings', currency: 'EUR', account_number: '26209999' }),
  );
  const xtb = unwrap(services.institutions.create({ name: 'XTB', kind: 'broker', code: 'XTB' }));
  const trading = unwrap(services.accounts.create({ institution_id: xtb.id, name: 'Trading', currency: 'USD' }));
  const PAIRS = scaled(50, 500);
  const TRADES = scaled(50, 500);
  const transfers = Array.from({ length: PAIRS }, (_, n) => ({
    date: DATES[Math.floor((n * DATES.length) / PAIRS)],
    amount: String(100 + n),
  }));

  it(`stores ${count(STORED)} transactions with ${count(2 * PAIRS)} sides of transfers and ${count(TRADES)} fees of the same row as their operation`, () => {
    storeRates(services);
    importInto(services, mono.id, black.id, [HEADER, ...operations(0, STORED - 2 * PAIRS - 2 * TRADES)]);
    importInto(services, mono.id, black.id, [
      HEADER,
      ...transfers.map(({ date, amount }, n) => [date, `-${amount}`, 'EUR', `TO SAVINGS ${n}`, `S${n}`]),
    ]);
    importInto(services, mono.id, savings.id, [
      HEADER,
      ...transfers.map(({ date, amount }, n) => [date, amount, 'EUR', `FROM BLACK ${n}`, `R${n}`]),
    ]);
    const header = ['Date', 'Amount', 'Fee', 'Commission', 'Text', 'Fee text'];
    const rows = Array.from({ length: TRADES }, (_, n) => [
      DATES[Math.floor((n * DATES.length) / TRADES)],
      String(-1000 - n),
      '-2',
      '2',
      `TRADE ${n}`,
      `TRADE FEE ${n}`,
    ]);
    unwrap(
      services.transactions.importStatement(
        [
          {
            name: 'Trades',
            rows: [header, ...rows],
            columns: {
              Date: 'date',
              Amount: 'original_amount',
              Commission: 'bank_commission_amount',
              Text: 'bank_description',
            },
          },
          {
            name: 'Fees',
            rows: [header, ...rows],
            columns: { Date: 'date', Fee: 'original_amount', 'Fee text': 'bank_description' },
          },
        ],
        { institution_id: xtb.id, account_id: trading.id, file_name: 'trades.csv' },
      ),
    );
    unwrap(services.rules.importFile(rulesFile()));
    unwrap(
      services.rules.create({
        name: 'Trades',
        conditions: [{ field: 'description', operator: 'starts with', values: ['TRADE '] }],
        results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }],
        level: 'sure',
      }),
    );
    expect(services.transactions.list({ size: 1 }).total).toBe(STORED);
    expect(services.rules.list({ kind: ['builtin'] }).items.every((rule) => rule.enabled)).toBe(true);
  }, 600_000);

  it(`a statement import of ${count(IMPORTED)} transactions stays within the limit it has without built-in rules, plus a half`, () => {
    const { answer, elapsed } = timed(() =>
      importInto(services, mono.id, black.id, [HEADER, ...operations(STORED, IMPORTED)]),
    );
    expect(answer.imported).toBe(IMPORTED);
    expect(elapsed).toBeLessThan(3_000 * 1.5);
  }, 120_000);

  it('the list of Pending and the list of rules stay within their limits', () => {
    const pending = fastest(() =>
      services.transactions.list({ currency: 'EUR', status: ['pending'], sortBy: 'date', sortOrder: 'asc', size: 50 }),
    );
    const rules = fastest(() => services.rules.list({ sortBy: 'pending', sortOrder: 'desc', size: 50 }));
    expect(pending.answer.items).toHaveLength(50);
    expect(rules.answer.items[0].pending).toBeGreaterThan(0);
    expect(pending.elapsed).toBeLessThan(1_000);
    expect(rules.elapsed).toBeLessThan(1_000);
  });

  it('a list of rules reads stored options, and a change of a rule works out those of its transactions alone', () => {
    const [rule] = services.rules.list({ kind: ['custom'], size: 1 }).items;
    const list = fastest(() => services.rules.list({ sortBy: 'pending', sortOrder: 'desc', size: 50 })).elapsed;
    const search = fastest(() => services.rules.list({ search: 'Shop 1', size: 50 })).elapsed;
    const level = fastest(() =>
      services.transactions.list({ currency: 'EUR', status: ['pending'], level: ['sure'], size: 50, summary: false }),
    ).elapsed;
    const change = fastest(() => {
      unwrap(services.rules.update(rule.id, { priority: rule.priority === 0 ? 1 : 0 }));
      return services.rules.list({ sortBy: 'pending', sortOrder: 'desc', size: 50 });
    }).elapsed;
    expect(list).toBeLessThan(40);
    expect(search).toBeLessThan(40);
    expect(level).toBeLessThan(80);
    expect(change).toBeLessThan(180);
  }, 120_000);

  it('Approve of one transfer proposal takes under 200 ms', () => {
    const [out] = services.transactions.list({ search: 'TO SAVINGS 7', size: 1 }).items;
    expect(unwrap(services.proposals.of(out.id))).toMatchObject({ level: 'sure' });
    const { answer, elapsed } = timed(() => unwrap(services.proposals.approve(out.id)));
    expect(answer).toMatchObject({ status: 'approved', approved: 2 });
    expect(elapsed).toBeLessThan(200);
  });

  it(`batchApprove of ${count(TRADES)} pending operations with their ${count(TRADES)} fees takes under 5 s`, () => {
    const ids = services.transactions
      .list({ search: 'TRADE', status: ['pending'], size: 2 * TRADES })
      .items.map((item) => item.id);
    expect(ids).toHaveLength(2 * TRADES);
    const { answer, elapsed } = timed(() => unwrap(services.proposals.batchApprove(ids)));
    expect(answer).toMatchObject({ approved: 2 * TRADES, ignored: 0, left: 0, failed: 0 });
    expect(elapsed).toBeLessThan(5_000);
  }, 600_000);

  it('a changed limit of a built-in rule takes under 2 s', () => {
    const [transfer] = services.rules.list({ kind: ['builtin'] }).items;
    const { elapsed } = timed(() => unwrap(services.rules.update(transfer.id, { exact_days: 3 })));
    expect(elapsed).toBeLessThan(2_000);
  }, 120_000);

  it(`a statement import that approves ${count(IMPORTED)} transactions stays within its limit`, () => {
    const [food] = services.categories.choices();
    unwrap(
      services.rules.create({
        name: 'Streaming',
        conditions: [{ field: 'description', operator: 'contains', values: ['STREAM'] }],
        results: [{ action: 'create', table: 'expenses', category_id: food.id }],
        level: 'sure',
        auto_approve: true,
      }),
    );
    const rows = operations(0, IMPORTED).map(([date, amount, currency], n) => [
      date,
      amount,
      currency,
      'STREAM',
      `STREAM${n}`,
    ]);

    const { answer, elapsed } = timed(() => importInto(services, mono.id, black.id, [HEADER, ...rows]));

    expect(answer).toMatchObject({ imported: IMPORTED, auto_approved: { approved: IMPORTED, failed: 0 } });
    expect(elapsed).toBeLessThan(4_500);
  }, 120_000);

  /** A rule of the payments of one text, or of every one, with auto approval, as its dialog saves it. */
  const approving = (text: string, food = services.categories.choices()[0]) => ({
    name: `Rule ${text}`,
    conditions: [
      text === ''
        ? { field: 'amount' as const, operator: 'less than' as const, values: [0] }
        : { field: 'description' as const, operator: 'contains' as const, values: [text] },
    ],
    results: [{ action: 'create' as const, table: 'expenses' as const, category_id: food.id }],
    level: 'sure' as const,
    auto_approve: true,
    priority: 100,
  });

  it('the save of a rule that fits most of the transactions answers how many it approves in under 2 s', () => {
    const { answer, elapsed } = timed(() => unwrap(services.proposals.saveRule(null, approving(''))));
    expect(answer).toMatchObject({ saved: false });
    expect(answer.saved ? 0 : answer.approves).toBeGreaterThan(0.9 * STORED);
    expect(elapsed).toBeLessThan(2_000);
  }, 120_000);

  it(`a confirmed save of a rule that approves ${count(SELECTION)} transactions takes under 3 s`, () => {
    const rows = operations(0, SELECTION).map(([date, amount, currency], n) => [
      date,
      amount,
      currency,
      'CINEMA',
      `CIN${n}`,
    ]);
    importInto(services, mono.id, black.id, [HEADER, ...rows]);

    const { answer, elapsed } = timed(() =>
      unwrap(services.proposals.saveRule(null, approving('CINEMA'), { confirmed: true })),
    );
    expect(answer).toMatchObject({ saved: true, auto_approved: { approved: SELECTION, failed: 0 } });
    expect(elapsed).toBeLessThan(3_000);
  }, 120_000);
});

/**
 * 37,000 transactions of three cards over ten years (a tenth of them when light). Of every 50 rows of a card 5 are sides of transfers with the other
 * cards, 4 are incomes, 1 is a refund, and the rest are purchases.
 */
describe('The delete of a large statement import with proposals', () => {
  const { services, mono, black } = setup();
  const PER_CARD = scaled([1_300, 1_200, 1_200], [13_000, 12_000, 12_000]);
  const STORED_CARDS = PER_CARD[0] + PER_CARD[1] + PER_CARD[2];
  const LONG = days('2016-01-01', '2026-03-14');
  const card = (number: string) =>
    unwrap(services.accounts.create({ institution_id: mono.id, name: number, currency: 'EUR', account_number: number }))
      .id;
  const cards = [black.id, card('26207777'), card('26208888')];
  const imports: number[] = [];

  /** The rows of card `at`: a transfer to the next card and one from the card before it in every 20. */
  function rowsOf(at: number): string[][] {
    return Array.from({ length: PER_CARD[at] }, (_, n) => {
      const ten = Math.floor(n / 10);
      const date = LONG[Math.floor((ten * 10 * LONG.length) / PER_CARD[0])];
      const row = (amount: number, text: string) => [date, String(amount), 'EUR', text, `C${at}-${n}`];
      const moved = (from: number) => 10 * (1 + ((ten * 7 + from * 17) % 50));
      if (n % 20 === 0) return row(-moved(at), 'Own transfer');
      if (n % 20 === 5) return row(moved((at + 2) % 3), 'Own transfer');
      if (n % 50 === 2) return row(1 + (n % 200), `Shop ${n % 300}`);
      if (n % 12 === 7) return row(500 + (n % 2000), `Income ${n % 20}`);
      return row(-1 - ((n * 37) % 20_000) / 100, `Shop ${n % 300}`);
    });
  }

  it(`stores ${count(STORED_CARDS)} transactions of three imports`, () => {
    for (const [at, id] of cards.entries()) {
      const result = importInto(services, mono.id, id, [HEADER, ...rowsOf(at)]);
      expect(result.imported).toBe(PER_CARD[at]);
      imports.push(result.statement_import_id as number);
    }
  }, 120_000);

  it(`the delete of an import of ${count(PER_CARD[1])} transactions among ${count(STORED_CARDS)} with their proposals takes under 6 s`, () => {
    const { answer, elapsed } = timed(() => unwrap(services.statementImports.batchDelete([imports[1]])));
    expect(answer.deleted).toBe(1);
    expect(services.transactions.list({ size: 1 }).total).toBe(PER_CARD[0] + PER_CARD[2]);
    expect(elapsed).toBeLessThan(6_000);
  }, 120_000);
});

/** 10,000 card payments, each approved as an expense of Food, 1,000 of them within the days of one vacation (a tenth
 * of them when light). */
describe(`Reviews of Vacations on ${count(STORED)} approved transactions`, () => {
  const { services, mono, black } = setup();
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const vacation = unwrap(services.categories.create({ name: 'Vacation' }));
  const REVIEWS = scaled(100, 1_000);
  /** The vacation: the first 14 days. */
  const VACATION = 14;
  const pending = { status: ['pending' as const] };

  it(`stores and approves ${count(STORED)} transactions`, () => {
    storeRates(services);
    unwrap(
      services.rules.create({
        name: 'Payments',
        conditions: [{ field: 'description', operator: 'contains', values: ['PAYMENT'] }],
        results: [{ action: 'create', table: 'expenses', category_id: food.id }],
        level: 'sure',
        auto_approve: true,
      }),
    );
    const rows = operations(0, STORED).map(([, ...rest], n) => [
      DATES[n < REVIEWS ? n % VACATION : VACATION + (n % (DATES.length - VACATION))],
      ...rest,
    ]);
    expect(importInto(services, mono.id, black.id, [HEADER, ...rows])).toMatchObject({
      imported: STORED,
      auto_approved: { approved: STORED },
    });
  }, 180_000);

  it(`the save of Vacations that opens ${count(REVIEWS)} reviews`, () => {
    const rule = services.rules.list({ kind: ['builtin'] }).items.find((each) => each.kind === 'vacation');
    const { answer, elapsed } = timed(() =>
      unwrap(
        services.proposals.saveRule(
          rule?.id ?? 0,
          {
            category_id: vacation.id,
            category_ids: [food.id],
            periods: [{ date_from: DATES[0], date_to: DATES[VACATION - 1] }],
          },
          { confirmed: true },
        ),
      ),
    );
    expect(answer).toMatchObject({ saved: true, reviews: REVIEWS });
    expect(services.transactions.statusCounts({})).toMatchObject({ pending: REVIEWS, approved: STORED - REVIEWS });
    // Measured near 75 ms.
    expect(elapsed).toBeLessThan(500);
  }, 120_000);

  it(`Approve of a shared proposal of ${count(REVIEWS)} reviews`, () => {
    const shared = fastest(() => services.proposals.shared(pending));
    const key = shared.answer.find(({ label }) => label === 'Expense · Vacation')?.key;
    const { answer, elapsed } = timed(() => unwrap(services.proposals.batchApprove(pending, key)));
    expect(answer).toMatchObject({ approved: REVIEWS, left: 0, failed: 0 });
    // Measured near 30 ms and 1,900 ms.
    expect(shared.elapsed).toBeLessThan(200);
    expect(elapsed).toBeLessThan(5_000);
  }, 120_000);
});

/**
 * 10,000 approved transactions, and an import of 2,000 of them again with other descriptions: half of them now fit a
 * rule of another result and get a review of the bank, half of them still fit their own rule (a tenth of them when
 * light).
 */
describe(`Reviews of the bank on ${count(STORED)} approved transactions`, () => {
  const { services, mono, black } = setup();
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const transport = unwrap(services.categories.create({ name: 'Transport' }));
  const CHANGED = scaled(200, 2_000);
  const pending = { status: ['pending' as const] };

  it(`stores and approves ${count(STORED)} transactions`, () => {
    storeRates(services);
    for (const [name, text, category] of [
      ['Payments', 'PAYMENT', food.id],
      ['Taxi', 'TAXI', transport.id],
    ] as const)
      unwrap(
        services.rules.create({
          name,
          conditions: [{ field: 'description', operator: 'contains', values: [text] }],
          results: [{ action: 'create', table: 'expenses', category_id: category }],
          level: 'sure',
          auto_approve: name === 'Payments',
        }),
      );
    expect(importInto(services, mono.id, black.id, [HEADER, ...operations(0, STORED)])).toMatchObject({
      imported: STORED,
      auto_approved: { approved: STORED },
    });
  }, 180_000);

  it(`an import that changes the descriptions of ${count(CHANGED)} approved transactions, half of which get a review`, () => {
    const rows = operations(0, CHANGED).map(([date, amount, currency, description, id], n) => [
      date,
      amount,
      currency,
      n % 2 === 0 ? `TAXI RIDE ${n}` : `${description} AGAIN`,
      id,
    ]);
    const { answer, elapsed } = timed(() => importInto(services, mono.id, black.id, [HEADER, ...rows]));
    expect(answer).toMatchObject({ imported: 0, changed: CHANGED, reviewed: CHANGED / 2 });
    expect(services.transactions.statusCounts({})).toMatchObject({ pending: CHANGED / 2 });
    // Measured near 2,200 ms.
    expect(elapsed).toBeLessThan(5_000);
  }, 120_000);

  it(`Approve of a shared proposal of ${count(CHANGED / 2)} reviews of the bank`, () => {
    const shared = fastest(() => services.proposals.shared(pending));
    const key = shared.answer.find(({ label }) => label === 'Expense · Transport')?.key;
    const { answer, elapsed } = timed(() => unwrap(services.proposals.batchApprove(pending, key)));
    expect(answer).toMatchObject({ approved: CHANGED / 2, left: 0, failed: 0 });
    expect(services.transactions.statusCounts({})).toMatchObject({ pending: 0 });
    // Measured near 30 ms and 2,100 ms.
    expect(shared.elapsed).toBeLessThan(200);
    expect(elapsed).toBeLessThan(5_000);
  }, 120_000);
});
