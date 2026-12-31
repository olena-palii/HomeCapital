import { describe, expect, it } from 'vitest';
import { ruleFields, ruleOperators, ruleTables } from '@db';
import { STATEMENT_FIELDS } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank } from '../statement-formats/helpers';
import { dataOf, messageOf, setupTools } from './helpers';

type Guide = { keys: Record<string, string> } & Record<string, unknown>;

function keysOf(value: unknown, skip: (key: string) => boolean = () => false): Set<string> {
  const found = new Set<string>();
  const walk = (each: unknown) => {
    if (Array.isArray(each)) return each.forEach(walk);
    if (each === null || typeof each !== 'object') return;
    for (const [key, inner] of Object.entries(each)) {
      found.add(key);
      if (!skip(key)) walk(inner);
    }
  };
  walk(value);
  return found;
}

function withEveryRuleKey() {
  const setup = setupTools();
  const { services } = setup;
  const north = addBank(services, 'Northbank');
  addAccount(services, { institution_id: north.id, name: 'Current', account_number: '26201111', currency: 'EUR' });
  unwrap(services.categories.create({ name: 'Groceries' }));
  unwrap(services.categories.create({ name: 'Vacation' }));
  unwrap(services.incomeCategories.create({ name: 'Salary' }));
  const file = [
    {
      name: 'Everything',
      conditions: [
        { field: 'institution', operator: 'is one of', values: ['Northbank'] },
        {
          field: 'account',
          operator: 'is one of',
          values: [{ institution: 'Northbank', account: 'Current', account_number: '26201111' }],
        },
      ],
      results: [
        { action: 'create', table: 'expenses', category: 'Groceries' },
        { action: 'create', table: 'incomes', income_category: 'Salary' },
        { action: 'create', table: 'taxes', tax_type: 'tax', tax_base: 'incomes' },
        { action: 'create', table: 'commissions', commission_type: 'atm' },
        { action: 'create', table: 'transfers', transfer_type: 'atm' },
        { action: 'create', table: 'debts', debt_direction: 'lent', debt_deadline_days: 30 },
        { action: 'ignore' },
      ],
      level: 'suggestion',
      priority: 5,
    },
    {
      name: 'Vacations',
      kind: 'vacation',
      enabled: true,
      category: 'Vacation',
      categories: ['Groceries'],
      periods: [{ date_from: '2027-07-01', date_to: '2027-07-14' }],
      conditions: [],
    },
  ];
  const imported = unwrap(services.rules.importFile(JSON.stringify(file), { replace: true }));
  expect(imported.failed).toEqual([]);
  return setup;
}

function withEveryFormatKey() {
  const setup = setupTools();
  const { services } = setup;
  const north = addBank(services, 'Northbank');
  const current = addAccount(services, {
    institution_id: north.id,
    name: 'Current',
    account_number: '26201111',
    currency: 'EUR',
  });
  const black = unwrap(
    services.cards.create({ account_id: current.id, name: 'Black', last_four: '0727', currency: 'EUR' }),
  );
  unwrap(
    services.statementFormats.create({
      name: 'Everything',
      institution_id: north.id,
      account: String(current.id),
      card: String(black.id),
      header: ['Date', 'Amount', 'Fee', 'Type'],
      steps: [
        {
          name: 'Cards',
          filters: [
            { column: 'Type', condition: 'one-of', values: ['Card'] },
            { column: 'Type', condition: 'not-contains', text: 'Fee' },
          ],
          columns: { Date: 'date', Amount: 'original_amount', Fee: 'bank_commission_amount' },
          fixed: { account_id: String(current.id), original_currency: 'EUR' },
          sign: 'invert',
          amount_includes_commission: true,
          commission_paid_by: 'other-side',
        },
        {
          name: 'Trades',
          filters: [],
          columns: { Date: 'date' },
          fixed: {},
          sign: 'invert',
          calculated: { original_amount: { multiply: ['Amount', 'Fee'], divide: ['Fee'] } },
        },
      ],
      time_zone: 'Europe/Prague',
      row_order: 'newest-first',
    }),
  );
  return setup;
}

describe('McpTools: describe_rules_file', () => {
  it('describes every key an exported rules file has, built-in rules and Vacations included', async () => {
    const { tools } = withEveryRuleKey();
    const exported = await dataOf(tools.call('export_rules', {}));

    const guide = (await dataOf(tools.call('describe_rules_file', {}))) as Guide;

    const missing = [...keysOf(exported)].filter((key) => !(key in guide.keys));
    expect(missing).toEqual([]);
  });

  it('names every field of a condition, every operator, and every table of a result', async () => {
    const guide = (await dataOf(setupTools().tools.call('describe_rules_file', {}))) as {
      condition_fields: Record<string, unknown>;
      operators: Record<string, unknown>;
      result_tables: Record<string, unknown>;
    };

    expect(Object.keys(guide.condition_fields).sort()).toEqual([...ruleFields].sort());
    expect(Object.keys(guide.operators).sort()).toEqual([...ruleOperators].sort());
    expect(Object.keys(guide.result_tables).sort()).toEqual([...ruleTables].sort());
  });

  it('needs Read of Classification Rules', async () => {
    expect(await messageOf(setupTools({ rules: 'off' }).tools.call('describe_rules_file', {}))).toMatch(
      /Classification Rules needs Read/,
    );
  });
});

describe('McpTools: describe_statement_formats_file', () => {
  it('describes every key an exported formats file has, and every field a step sets or maps', async () => {
    const { tools } = withEveryFormatKey();
    const exported = await dataOf(tools.call('export_statement_formats', {}));
    const steps = (
      exported as { formats: { steps: { columns: Record<string, string>; fixed: Record<string, string> }[] }[] }
    ).formats.flatMap((format) => format.steps);

    const guide = (await dataOf(tools.call('describe_statement_formats_file', {}))) as Guide & {
      step_fields: Record<string, string>;
    };

    const byFile = (key: string) => key === 'columns' || key === 'fixed';
    const described = (key: string) => key in guide.keys || key in guide.step_fields;
    expect([...keysOf(exported, byFile)].filter((key) => !described(key))).toEqual([]);
    const fields = steps.flatMap((step) => [...Object.values(step.columns), ...Object.keys(step.fixed)]);
    expect(fields.filter((field) => !(field in guide.step_fields))).toEqual([]);
  });

  it('names every field of a transaction a step can set or map', async () => {
    const guide = (await dataOf(setupTools().tools.call('describe_statement_formats_file', {}))) as {
      step_fields: Record<string, string>;
    };

    expect(Object.keys(guide.step_fields).sort()).toEqual([...STATEMENT_FIELDS].sort());
  });

  it('needs Read of Statement Formats', async () => {
    expect(await messageOf(setupTools({ formats: 'off' }).tools.call('describe_statement_formats_file', {}))).toMatch(
      /Statement Formats needs Read/,
    );
  });
});
