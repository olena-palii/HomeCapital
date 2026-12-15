import { describe, expect, it } from 'vitest';
import type { RuleCondition, RuleInput, RuleResultInput } from '@services';
import { builtInSetup, unwrap } from '../proposals/helpers';
import type { FileRow } from '../proposals/helpers';

/**
 * `builtInSetup` with `one`, which imports one transaction of Monobank on Black and answers its id, and `addRule`,
 * which stores a rule of the user: by default `Taxi`, Description contains one of `bolt`, Expense of Groceries.
 */
function fromRecordSetup() {
  const base = builtInSetup();
  const { services, mono, groceries } = base;
  const one = (row: FileRow) => {
    base.file(mono, [row]);
    return Math.max(...services.transactions.list({ size: 1000 }).items.map((each) => each.id));
  };
  const addRule = (values: Partial<RuleInput> = {}) =>
    unwrap(
      services.rules.create({
        name: 'Taxi',
        conditions: [{ field: 'description', operator: 'contains one of', values: ['bolt'] }],
        results: [{ action: 'create', table: 'expenses', category_id: groceries.id }],
        ...values,
      }),
    );
  return { ...base, one, addRule };
}

/** The fields of the rows of `conditionDraft` with what each says. */
const rowsOf = (drafts: { field: string; operator: string; values: string[]; primary: boolean }[]) =>
  drafts.map(({ field, operator, values, primary }) => [field, operator, values, primary]);

describe('RuleService.conditionDraft', () => {
  it('conditionDraft gives a row per field of the transaction with a value: Description, Counterparty, Bank Category, Transaction Type, and Institution first in this order, the others after, each with its operator and value', () => {
    const { services, one, mono, black } = fromRecordSetup();
    const id = one({
      bank_description: 'UBER *TRIP PRAGUE',
      original_amount: -12.5,
      bank_counterparty: 'Uber BV',
      bank_category: '4121',
      bank_transaction_type: 'CARD_PAYMENT',
      bank_reference: 'R-77',
    });

    expect(rowsOf(services.rules.conditionDraft(id))).toEqual([
      ['description', 'contains', ['UBER *TRIP PRAGUE'], true],
      ['counterparty', 'contains', ['Uber BV'], true],
      ['bank_category', 'is one of', ['4121'], true],
      ['transaction_type', 'is one of', ['CARD_PAYMENT'], true],
      ['institution', 'is one of', [String(mono.id)], true],
      ['reference', 'is one of', ['R-77'], false],
      ['amount', 'equals', ['-12.5'], false],
      ['account', 'is one of', [String(black.id)], false],
      ['currency', 'is one of', ['EUR'], false],
      ['date', 'between', ['2026-03-03', '2026-03-03'], false],
    ]);
  });

  it('conditionDraft checks Description, or Counterparty when the transaction has no description', () => {
    const { services, one } = fromRecordSetup();
    const described = one({ bank_description: 'UBER *TRIP', bank_counterparty: 'Uber BV' });
    const plain = one({ bank_description: '', bank_counterparty: 'Bolt OU', bank_reference: 'R-1' });

    const checked = (id: number) =>
      services.rules
        .conditionDraft(id)
        .filter((row) => row.checked)
        .map((row) => row.field);
    expect(checked(described)).toEqual(['description']);
    expect(checked(plain)).toEqual(['counterparty']);
  });
});

describe('RuleService.similar', () => {
  /** The checked rows of a transaction as `similar` takes them, Description by default. */
  const checkedOf = (rows: { field: string; operator: string; values: string[] }[], fields: string[]) =>
    rows
      .filter((row) => fields.includes(row.field))
      .map((row) => ({ ...row, values: row.field === 'institution' ? row.values.map(Number) : row.values }))
      .map(({ field, operator, values }) => ({ field, operator, values }) as RuleCondition);

  it('similar lists the rules of the user with the same result whose condition of each checked field takes the value, the one-value operators too, and whose other conditions fit the transaction', () => {
    const { services, one, addRule, groceries, mono } = fromRecordSetup();
    const id = one({ bank_description: 'UBER *TRIP', bank_counterparty: 'Uber BV', original_amount: -12.5 });
    const result: RuleResultInput = { action: 'create', table: 'expenses', category_id: groceries.id };
    addRule({ name: 'Taxi' });
    addRule({ name: 'Rides', conditions: [{ field: 'description', operator: 'contains', values: ['liftago'] }] });
    addRule({
      name: 'Cars',
      conditions: [
        { field: 'counterparty', operator: 'is', values: ['uber bv'] },
        { field: 'description', operator: 'starts with one of', values: ['taxi'] },
        { field: 'amount', operator: 'less than', values: [0] },
        { field: 'institution', operator: 'is one of', values: [mono.id] },
      ],
    });

    const rows = services.rules.conditionDraft(id);
    const names = (fields: string[]) =>
      services.rules.similar(id, checkedOf(rows, fields), result).map((rule) => rule.name);
    expect(names(['description'])).toEqual(['Cars', 'Rides', 'Taxi']);
    expect(names(['description', 'counterparty'])).toEqual(['Cars']);
  });

  it('similar leaves out a rule of another result, one without a condition of a checked field, one whose other condition does not fit, and every built-in rule', () => {
    const { services, one, addRule, groceries, subscriptions } = fromRecordSetup();
    const id = one({ bank_description: 'UBER *TRIP', original_amount: -12.5 });
    const result: RuleResultInput = { action: 'create', table: 'expenses', category_id: groceries.id };
    addRule({ name: 'Taxi' });
    addRule({
      name: 'Other result',
      results: [{ action: 'create', table: 'expenses', category_id: subscriptions.id }],
    });
    addRule({ name: 'Two results', results: [result, { action: 'ignore' }] });
    addRule({
      name: 'No description',
      conditions: [{ field: 'counterparty', operator: 'contains', values: ['bolt'] }],
    });
    addRule({ name: 'Negative', conditions: [{ field: 'description', operator: 'does not contain', values: ['x'] }] });
    addRule({
      name: 'Income only',
      conditions: [
        { field: 'description', operator: 'contains', values: ['bolt'] },
        { field: 'amount', operator: 'greater than', values: [0] },
      ],
    });

    const rows = services.rules.conditionDraft(id);
    expect(services.rules.similar(id, checkedOf(rows, ['description']), result).map((rule) => rule.name)).toEqual([
      'Taxi',
    ]);
    expect(services.rules.similar(id, checkedOf(rows, ['amount']), result)).toEqual([]);
    // A value the transaction must not hold is never added to a condition it must hold.
    const negative = checkedOf(rows, ['description']).map((row) => ({ ...row, operator: 'does not contain' as const }));
    expect(services.rules.similar(id, negative, result)).toEqual([]);
  });

  it('similar of an ignored transaction lists the rules of the user with Ignore', () => {
    const { services, one, addRule } = fromRecordSetup();
    const id = one({ bank_description: 'CARD CHECK', original_amount: -1 });
    unwrap(services.transactions.ignore([id]));
    addRule({ name: 'Checks', results: [{ action: 'ignore' }] });
    addRule({ name: 'Taxi' });

    const rows = services.rules.conditionDraft(id);
    expect(
      services.rules.similar(id, checkedOf(rows, ['description']), { action: 'ignore' }).map((rule) => rule.name),
    ).toEqual(['Checks']);
  });
});
