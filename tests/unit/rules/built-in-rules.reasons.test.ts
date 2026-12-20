import { describe, expect, it } from 'vitest';
import { BUILT_IN_FIRST, neighborGroup, reaches, rowLine, targetsOf, touches } from '@services/built-in-rules';
import type { BuiltInKind, BuiltInRule, BuiltInTransaction, OwnAccounts, RateOf } from '@services/built-in-rules';
import { rulesSetup } from './helpers';

let nextId = 0;

function tx(values: Partial<BuiltInTransaction> = {}): BuiltInTransaction {
  return {
    id: ++nextId,
    date: '2026-03-03',
    time: null,
    utc_datetime: null,
    original_amount: -100,
    original_currency: 'EUR',
    account_id: 1,
    bank_description: null,
    bank_counterparty: null,
    bank_counterparty_account: null,
    bank_original_amount: null,
    bank_original_currency: null,
    bank_counterparty_amount: null,
    bank_counterparty_currency: null,
    bank_commission_amount: null,
    bank_commission_currency: null,
    bank_asset: null,
    bank_quantity: null,
    rows: [],
    ...values,
  };
}

function ruleOf(kind: BuiltInKind, values: Partial<BuiltInRule> = {}): BuiltInRule {
  const { exact_days, close_days, close_percent } = BUILT_IN_FIRST[kind];
  return { kind, exact_days, close_days, close_percent, conditioned: false, ...values };
}

const noRate: RateOf = () => null;

const ownInstitutions: OwnAccounts = { named: () => null, cash: () => false, institution: (accountId) => accountId };

describe('built-in rules reasons', () => {
  it('a new database has the values of BUILT_IN_FIRST: the migration that adds the built-in rules must write the same values Remove All Data gives back', () => {
    const { services } = rulesSetup();
    const stored = services.rules
      .list({ size: 100 })
      .items.filter((rule) => rule.kind !== null)
      .map((rule) => [
        rule.kind,
        {
          enabled: rule.enabled,
          auto_approve: rule.auto_approve,
          priority: rule.priority,
          exact_days: rule.exact_days,
          close_days: rule.close_days,
          close_percent: rule.close_percent,
        },
      ]);

    expect(Object.fromEntries(stored)).toEqual(BUILT_IN_FIRST);
  });

  it('without a condition Commission of transaction finds no close fee outside the row: any small payment next to a large one would be proposed as its fee', () => {
    const operation = tx({ original_amount: -1000 });
    const smallPayment = tx({ original_amount: -5 });

    const found = (conditioned: boolean) =>
      targetsOf(ruleOf('commission', { conditioned }), smallPayment, [operation], noRate, ownInstitutions).map(
        (target) => target.target,
      );

    expect(found(false)).toEqual([]);
    expect(found(true)).toEqual([operation.id]);
  });

  it('a transfer inside one institution is looked for within 1 day: money moved inside one institution arrives within a day, so a later one is another operation', () => {
    const sent = tx({ account_id: 1, original_amount: -100 });
    const twoDaysLater = (account_id: number) => tx({ account_id, date: '2026-03-05', original_amount: 100 });
    const oneInstitution: OwnAccounts = { ...ownInstitutions, institution: () => 7 };
    const sameInstitution = twoDaysLater(2);
    const otherInstitution = twoDaysLater(3);

    expect(targetsOf(ruleOf('transfer'), sent, [sameInstitution], noRate, oneInstitution)).toEqual([]);
    expect(
      targetsOf(ruleOf('transfer'), sent, [otherInstitution], noRate, ownInstitutions).map((target) => target.target),
    ).toEqual([otherInstitution.id]);
  });

  it('the line of a row leaves out a difference too small to read at two decimals of a percent', () => {
    const row = [{ statement_id: 1, import_id: 1, row: 1 }];
    const sent = tx({ account_id: 1, original_amount: -1_000_000, rows: row });

    expect(rowLine(sent, tx({ account_id: 2, original_amount: 999_999.99, rows: row }), noRate)).toBe(
      'Same row of the statement',
    );
    expect(rowLine(sent, tx({ account_id: 2, original_amount: 990_000, rows: row }), noRate)).toBe(
      'Same row of the statement, amount differs by 1%',
    );
  });

  it('two transactions of one neighbor group touch the same transactions: neighborGroup follows what touches compares, so the two change together', () => {
    const cases: { kind: BuiltInKind; group: BuiltInTransaction[]; seekers: BuiltInTransaction[] }[] = [
      {
        kind: 'transfer',
        group: [tx({ account_id: 2, original_amount: 40 }), tx({ account_id: 3, original_amount: 70 })],
        seekers: [tx({ original_amount: -100 }), tx({ original_amount: 25 })],
      },
      {
        kind: 'refund',
        group: [
          tx({ original_amount: -40, bank_description: 'Shop' }),
          tx({ original_amount: -70, bank_description: 'Cafe' }),
        ],
        seekers: [tx({ original_amount: 30 }), tx({ account_id: 2, original_amount: 30 })],
      },
      {
        kind: 'commission',
        group: [tx({ original_amount: -40 }), tx({ original_amount: 70 })],
        seekers: [tx({ original_amount: -1 }), tx({ account_id: 2, original_amount: -1 })],
      },
      {
        kind: 'tax',
        group: [tx({ original_amount: 40, bank_asset: 'VWCE' }), tx({ original_amount: 70, bank_asset: 'VWCE' })],
        seekers: [
          tx({ original_amount: -1, bank_asset: 'VWCE' }),
          tx({ original_amount: -1, bank_asset: 'IWDA' }),
          tx({ account_id: 2, original_amount: -1, bank_asset: 'VWCE' }),
        ],
      },
    ];

    for (const { kind, group, seekers } of cases) {
      const rule = ruleOf(kind);
      const [first, second] = group;
      expect(reaches(rule, first) && reaches(rule, second)).toBe(true);
      expect(neighborGroup(rule, first)).toBe(neighborGroup(rule, second));
      for (const seeker of seekers) expect(touches(rule, seeker, first)).toBe(touches(rule, seeker, second));
    }
  });
});
