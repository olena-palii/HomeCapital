import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createServices } from '@services';
import type { RuleInput } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { addAccount, addBank, unwrap } from './helpers';

/**
 * Services whose save dialog answers a file in a new folder, with Monobank and its account Black 26••••1234, the
 * category Groceries, and the income category Salary; `saved` reads what was written there.
 */
function withFile() {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'rules-')), 'rules.json');
  const services = createServices(
    memoryDb(),
    new FakeRatesClient(() => undefined),
    () => NOW,
    () => Promise.resolve(file),
  );
  const mono = addBank(services, 'Monobank');
  const black = addAccount(services, { institution_id: mono.id, name: 'Black', account_number: '26201234' });
  const groceries = unwrap(services.categories.create({ name: 'Groceries' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  return { services, mono, black, groceries, salary, saved: () => readFileSync(file, 'utf8') };
}

type Services = ReturnType<typeof withFile>['services'];

/** A rule of Ignore with one condition. */
const ignoreRule = (name: string, values: Partial<RuleInput> = {}): RuleInput => ({
  name,
  conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
  results: [{ action: 'ignore' }],
  level: 'sure',
  ...values,
});

/** The stored rules without their system columns, by name. */
function storedRules(services: Services) {
  return services.rules.list({ kind: ['custom'], size: 100 }).items.map((rule) => ({
    name: rule.name,
    enabled: rule.enabled,
    conditions: rule.conditions,
    result: rule.result,
    level: rule.level,
  }));
}

/** The rules of the user of a written rules file: those without a kind. */
const ownRules = (text: string) => (JSON.parse(text) as { kind?: string }[]).filter((rule) => rule.kind === undefined);

/** The text of a rules file of these rules. */
const fileOf = (rules: unknown[]) => JSON.stringify(rules);

describe('RuleService: rules as a file', () => {
  it('exportFile writes all the rules as a JSON list with their names, naming institutions, accounts, and categories', async () => {
    const { services, mono, black, groceries, salary, saved } = withFile();
    unwrap(
      services.rules.create({
        name: 'Silpo groceries',
        conditions: [
          { field: 'description', operator: 'contains', values: ['SILPO'] },
          { field: 'institution', operator: 'is one of', values: [mono.id] },
          { field: 'account', operator: 'is not one of', values: [black.id] },
        ],
        results: [{ action: 'create', table: 'expenses', category_id: groceries.id }],
        level: 'sure',
      }),
    );
    unwrap(
      services.rules.create({
        name: 'Monthly salary',
        enabled: false,
        conditions: [{ field: 'description', operator: 'contains', values: ['salary'] }],
        results: [{ action: 'create', table: 'incomes', income_category_id: salary.id }],
      }),
    );
    unwrap(services.rules.create(ignoreRule('Zero amount')));

    expect(unwrap(await services.rules.exportFile())).toMatchObject({ saved: true });

    expect(ownRules(saved())).toEqual([
      {
        name: 'Monthly salary',
        enabled: false,
        conditions: [{ field: 'description', operator: 'contains', values: ['salary'] }],
        results: [{ action: 'create', table: 'incomes', income_category: 'Salary' }],
        level: 'suggestion',
        priority: 0,
        auto_approve: false,
      },
      {
        name: 'Silpo groceries',
        enabled: true,
        conditions: [
          { field: 'description', operator: 'contains', values: ['SILPO'] },
          { field: 'institution', operator: 'is one of', values: ['Monobank'] },
          {
            field: 'account',
            operator: 'is not one of',
            values: [{ institution: 'Monobank', account: 'Black', account_number: '26201234' }],
          },
        ],
        results: [{ action: 'create', table: 'expenses', category: 'Groceries' }],
        level: 'sure',
        priority: 0,
        auto_approve: false,
      },
      {
        name: 'Zero amount',
        enabled: true,
        conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
        results: [{ action: 'ignore' }],
        level: 'sure',
        priority: 0,
        auto_approve: false,
      },
    ]);
  });

  it('exportFile writes the results of a rule as a list, also of one result, and importFile reads them back', async () => {
    const source = withFile();
    unwrap(
      source.services.rules.create(
        ignoreRule('Online store', {
          results: [
            { action: 'create', table: 'expenses', category_id: source.groceries.id },
            { action: 'ignore' },
            { action: 'create', table: 'incomes', income_category_id: source.salary.id },
          ],
        }),
      ),
    );
    unwrap(await source.services.rules.exportFile());

    expect(ownRules(source.saved())).toEqual([
      {
        name: 'Online store',
        enabled: true,
        conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
        results: [
          { action: 'create', table: 'expenses', category: 'Groceries' },
          { action: 'ignore' },
          { action: 'create', table: 'incomes', income_category: 'Salary' },
        ],
        level: 'suggestion',
        priority: 0,
        auto_approve: false,
      },
    ]);
    const target = withFile();
    expect(unwrap(target.services.rules.importFile(source.saved()))).toMatchObject({ imported: 1, failed: [] });
    expect(target.services.rules.list({ kind: ['custom'] }).items[0]).toMatchObject({
      result: '3 options',
      level: 'choice',
      results: [{ label: 'Expense · Groceries' }, { label: 'Ignore' }, { label: 'Income · Salary' }],
    });
    expect(unwrap(target.services.rules.importFile(source.saved()))).toMatchObject({ duplicates: 8, existing: [] });
  });

  it('exportFile writes the priority of every rule, and importFile reads a rule without it as 0', async () => {
    const source = withFile();
    unwrap(source.services.rules.create(ignoreRule('Zero amount', { priority: 100 })));
    unwrap(source.services.rules.create(ignoreRule('Card check')));
    unwrap(await source.services.rules.exportFile());

    expect(
      (ownRules(source.saved()) as { name: string; priority: number }[]).map(({ name, priority }) => [name, priority]),
    ).toEqual([
      ['Card check', 0],
      ['Zero amount', 100],
    ]);
    const target = withFile();
    unwrap(
      target.services.rules.importFile(
        fileOf([ignoreRule('Without priority'), ignoreRule('General', { priority: -10 })]),
      ),
    );
    expect(
      target.services.rules.list({ kind: ['custom'] }).items.map(({ name, priority }) => [name, priority]),
    ).toEqual([
      ['General', -10],
      ['Without priority', 0],
    ]);
  });

  it('a rule of the file that differs from the stored one only in priority is different', () => {
    const { services } = withFile();
    unwrap(services.rules.create(ignoreRule('Zero amount')));

    expect(unwrap(services.rules.importFile(fileOf([ignoreRule('Zero amount', { priority: 100 })])))).toMatchObject({
      duplicates: 0,
      existing: ['Zero amount'],
    });
    expect(unwrap(services.rules.importFile(fileOf([ignoreRule('Zero amount', { priority: 0 })])))).toMatchObject({
      duplicates: 1,
      existing: [],
    });
  });

  it('a rules file writes and reads the auto approval of a rule of the user and of a built-in rule, and a rule without it has it off', async () => {
    const source = withFile();
    const ofKind = (services: Services, kind: string) =>
      services.rules.list({ kind: ['builtin'] }).items.find((rule) => rule.kind === kind);
    const transfer = ofKind(source.services, 'transfer')?.id ?? 0;
    unwrap(source.services.rules.update(transfer, { auto_approve: true }));
    unwrap(source.services.rules.create(ignoreRule('Zero amount', { auto_approve: true })));
    unwrap(source.services.rules.create(ignoreRule('Card check')));
    unwrap(await source.services.rules.exportFile());

    const target = withFile();
    unwrap(target.services.rules.importFile(source.saved(), { replace: true }));

    const approving = (services: Services) =>
      services.rules
        .list({ size: 100 })
        .items.filter((rule) => rule.auto_approve)
        .map((rule) => rule.name);
    expect(approving(target.services)).toEqual(['Opposite side of transfer', 'Zero amount']);
    expect(unwrap(target.services.rules.importFile(source.saved()))).toMatchObject({ duplicates: 9, existing: [] });

    // A file written before the rules had it.
    const before = (JSON.parse(source.saved()) as Record<string, unknown>[]).map((rule) => ({
      ...rule,
      auto_approve: undefined,
    }));
    unwrap(target.services.rules.importFile(fileOf(before), { replace: true }));
    expect(approving(target.services)).toEqual([]);
  });

  it('a rule of the file that differs from the stored one only in auto approval is different, of the user and built-in', async () => {
    const { services, saved } = withFile();
    unwrap(services.rules.create(ignoreRule('Zero amount')));
    unwrap(await services.rules.exportFile());
    const changed = (JSON.parse(saved()) as { name: string }[])
      .filter(({ name }) => name === 'Zero amount' || name === 'Refund of operation')
      .map((rule) => ({ ...rule, auto_approve: true }));

    expect(unwrap(services.rules.importFile(fileOf(changed)))).toMatchObject({
      duplicates: 0,
      existing: ['Refund of operation', 'Zero amount'],
    });
  });

  it('importFile stores the rules of a file that exportFile wrote', async () => {
    const source = withFile();
    unwrap(
      source.services.rules.create({
        name: 'Silpo at Monobank',
        conditions: [
          { field: 'institution', operator: 'is one of', values: [source.mono.id] },
          { field: 'account', operator: 'is one of', values: [source.black.id] },
        ],
        results: [{ action: 'create', table: 'expenses', category_id: source.groceries.id }],
        level: 'sure',
      }),
    );
    unwrap(
      source.services.rules.create(
        ignoreRule('Tax', { results: [{ action: 'create', table: 'taxes', tax_type: 'military' }] }),
      ),
    );
    unwrap(await source.services.rules.exportFile());
    const target = withFile();

    expect(unwrap(target.services.rules.importFile(source.saved()))).toEqual({
      imported: 2,
      replaced: 0,
      duplicates: 7,
      failed: [],
      existing: [],
    });
    expect(storedRules(target.services)).toEqual([
      {
        name: 'Silpo at Monobank',
        enabled: true,
        conditions: [
          { field: 'institution', operator: 'is one of', values: [target.mono.id] },
          { field: 'account', operator: 'is one of', values: [target.black.id] },
        ],
        result: 'Expense · Groceries',
        level: 'sure',
      },
      {
        name: 'Tax',
        enabled: true,
        conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
        result: 'Tax · military, unknown',
        level: 'sure',
      },
    ]);
  });

  it('a rule of the file that fails is reported with its place and its reason, and the others are stored', () => {
    const { services } = withFile();

    const result = unwrap(
      services.rules.importFile(
        fileOf([
          ignoreRule('Zero amount'),
          { ...ignoreRule('No conditions'), conditions: [] },
          ignoreRule('Card check'),
          ignoreRule('Zero amount'),
        ]),
      ),
    );

    expect(result).toMatchObject({
      imported: 2,
      failed: [
        { place: 2, name: 'No conditions', message: 'A rule needs a condition' },
        { place: 4, name: 'Zero amount', message: 'Rule "Zero amount" is in the file twice' },
      ],
    });
    expect(storedRules(services).map((rule) => rule.name)).toEqual(['Card check', 'Zero amount']);
  });

  it('a rule that names an unknown institution, account, or category fails with the name', () => {
    const { services } = withFile();

    const result = unwrap(
      services.rules.importFile(
        fileOf([
          ignoreRule('Bank', { conditions: [{ field: 'institution', operator: 'is one of', values: ['Privat'] }] }),
          ignoreRule('Account', {
            conditions: [
              {
                field: 'account',
                operator: 'is one of',
                values: [{ institution: 'Monobank', account: 'White', account_number: '' }],
              } as never,
            ],
          }),
          { ...ignoreRule('Category'), results: [{ action: 'create', table: 'expenses', category: 'Pets' }] },
          { ...ignoreRule('Income'), results: [{ action: 'create', table: 'incomes', income_category: 'Bonus' }] },
        ]),
      ),
    );

    expect(result.failed).toEqual([
      { place: 1, name: 'Bank', message: 'Institution "Privat" is not found' },
      { place: 2, name: 'Account', message: "Couldn't find the account by institution=Monobank, name=White" },
      { place: 3, name: 'Category', message: 'Category "Pets" is not found' },
      { place: 4, name: 'Income', message: 'Income category "Bonus" is not found' },
    ]);
    expect(storedRules(services)).toEqual([]);
  });

  it('a rule with a stored name that is equal to it is counted as a duplicate, and a file imported twice adds nothing', () => {
    const { services } = withFile();
    const file = fileOf([ignoreRule('Zero amount'), ignoreRule('Card check', { enabled: true })]);

    unwrap(services.rules.importFile(file));
    const again = unwrap(services.rules.importFile(file));

    expect(again).toEqual({ imported: 0, replaced: 0, duplicates: 2, failed: [], existing: [] });
    const reordered = JSON.stringify([
      {
        level: 'sure',
        results: [{ action: 'ignore' }],
        conditions: [{ values: [0], operator: 'equals', field: 'amount' }],
        name: 'Zero amount',
      },
    ]);
    expect(unwrap(services.rules.importFile(reordered))).toMatchObject({ duplicates: 1, existing: [] });
    expect(storedRules(services)).toHaveLength(2);
  });

  it('a rule with a stored name that differs is answered in existing and nothing is stored, and with replace it replaces the stored rule', () => {
    const { services } = withFile();
    unwrap(services.rules.create(ignoreRule('Zero amount')));
    const file = fileOf([ignoreRule(' zero AMOUNT', { level: 'suggestion' }), ignoreRule('Card check')]);

    expect(unwrap(services.rules.importFile(file))).toEqual({
      imported: 0,
      replaced: 0,
      duplicates: 0,
      failed: [],
      existing: ['zero AMOUNT'],
    });
    expect(storedRules(services).map((rule) => rule.name)).toEqual(['Zero amount']);

    expect(unwrap(services.rules.importFile(file, { replace: true }))).toEqual({
      imported: 1,
      replaced: 1,
      duplicates: 0,
      failed: [],
      existing: [],
    });
    expect(storedRules(services).map(({ name, level }) => [name, level])).toEqual([
      ['Card check', 'sure'],
      ['zero AMOUNT', 'suggestion'],
    ]);
  });

  it('replace gives a rule the defaults of the values its file leaves out, so the same file imports again as a duplicate', () => {
    const { services } = withFile();
    unwrap(services.rules.create(ignoreRule('Zero amount', { enabled: false, priority: 50 })));
    const file = fileOf([
      {
        name: 'Zero amount',
        conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
        results: [{ action: 'ignore' }],
      },
    ]);

    unwrap(services.rules.importFile(file, { replace: true }));

    expect(
      services.rules
        .list({ kind: ['custom'], size: 100 })
        .items.map(({ enabled, level, priority }) => ({ enabled, level, priority })),
    ).toEqual([{ enabled: true, level: 'suggestion', priority: 0 }]);
    expect(unwrap(services.rules.importFile(file))).toMatchObject({ replaced: 0, duplicates: 1, existing: [] });
  });

  it('importNew stores the rules whose names are not stored and leaves the stored ones', () => {
    const { services } = withFile();
    unwrap(services.rules.create(ignoreRule('Zero amount')));

    const result = unwrap(
      services.rules.importNew(fileOf([ignoreRule('Zero amount', { level: 'suggestion' }), ignoreRule('Card check')])),
    );

    expect(result).toMatchObject({ imported: 1, replaced: 0, existing: ['Zero amount'] });
    expect(storedRules(services).map(({ name, level }) => [name, level])).toEqual([
      ['Card check', 'sure'],
      ['Zero amount', 'sure'],
    ]);
  });

  it('a text that is not a JSON list of rules is rejected, and nothing is stored', () => {
    const { services } = withFile();
    const rejected = { ok: false, issues: [{ message: 'The file is not a file of rules' }] };

    expect(services.rules.importFile('not json')).toEqual(rejected);
    expect(services.rules.importFile('{"rules": []}')).toEqual(rejected);
    expect(services.rules.importFile(fileOf([ignoreRule('Zero amount'), 'Card check']))).toEqual(rejected);
    expect(storedRules(services)).toEqual([]);
  });

  it('a rules file writes and reads a result Transfer with its type', async () => {
    const { services, saved } = withFile();
    unwrap(
      services.rules.create(
        ignoreRule('Cash', { results: [{ action: 'create', table: 'transfers', transfer_type: 'atm' }] }),
      ),
    );

    unwrap(await services.rules.exportFile());
    const written = JSON.parse(saved()) as { name: string; results: unknown[] }[];
    const target = withFile().services;
    const imported = unwrap(target.rules.importFile(saved()));

    expect(written.find((rule) => rule.name === 'Cash')?.results).toEqual([
      { action: 'create', table: 'transfers', transfer_type: 'atm' },
    ]);
    expect(imported).toMatchObject({ imported: 1, failed: [] });
    expect(target.rules.list({ kind: ['custom'] }).items[0]).toMatchObject({
      result: 'Transfer · ATM',
      results: [{ table: 'transfers', transfer_type: 'atm' }],
    });
  });

  it('a rules file keeps a rule with a trade result', async () => {
    const { services, saved } = withFile();
    unwrap(
      services.rules.create(
        ignoreRule('Trades', {
          results: [
            { action: 'create', table: 'investments' },
            { action: 'create', table: 'crypto_investments' },
          ],
        }),
      ),
    );

    unwrap(await services.rules.exportFile());
    const target = withFile().services;
    const imported = unwrap(target.rules.importFile(saved()));

    expect(ownRules(saved())).toMatchObject([
      {
        results: [
          { action: 'create', table: 'investments' },
          { action: 'create', table: 'crypto_investments' },
        ],
      },
    ]);
    expect(imported).toMatchObject({ imported: 1, failed: [] });
    expect(target.rules.list({ kind: ['custom'] }).items[0].results.map((result) => result.label)).toEqual([
      'Investment',
      'Crypto Investment',
    ]);
  });

  it('exportFile writes the built-in rules with their kind, enabled, priority, limits, and conditions, and no results', async () => {
    const { services, mono, saved } = withFile();
    const refund = services.rules.list({ kind: ['builtin'] }).items.find((rule) => rule.kind === 'refund');
    unwrap(
      services.rules.update(refund?.id ?? 0, {
        enabled: false,
        conditions: [{ field: 'institution', operator: 'is one of', values: [mono.id] }],
      }),
    );
    unwrap(services.rules.create(ignoreRule('Zero amount')));

    unwrap(await services.rules.exportFile());

    expect(JSON.parse(saved())).toEqual([
      {
        name: 'Opposite side of transfer',
        kind: 'transfer',
        enabled: true,
        priority: 80,
        auto_approve: false,
        exact_days: 2,
        close_days: 10,
        close_percent: 3,
        conditions: [],
      },
      {
        name: 'Opposite side of cash transfer',
        kind: 'cash',
        enabled: true,
        priority: 80,
        auto_approve: false,
        exact_days: 2,
        close_days: 10,
        close_percent: 3,
        conditions: [],
      },
      {
        name: 'Refund of operation',
        kind: 'refund',
        enabled: false,
        priority: 70,
        auto_approve: false,
        exact_days: 30,
        close_days: 90,
        conditions: [{ field: 'institution', operator: 'is one of', values: ['Monobank'] }],
      },
      {
        name: 'Commission of transaction',
        kind: 'commission',
        enabled: true,
        priority: 80,
        auto_approve: false,
        close_days: 0,
        close_percent: 10,
        conditions: [],
      },
      {
        name: 'Tax withheld of income',
        kind: 'tax',
        enabled: true,
        priority: 80,
        auto_approve: false,
        exact_days: 0,
        close_days: 3,
        conditions: [],
      },
      { name: 'Vacations', kind: 'vacation', enabled: true, categories: [], periods: [], conditions: [] },
      {
        name: 'Debt repayment',
        kind: 'debt',
        enabled: true,
        priority: -1,
        auto_approve: false,
        close_percent: 5,
        conditions: [],
      },
      {
        name: 'Zero amount',
        enabled: true,
        conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
        results: [{ action: 'ignore' }],
        level: 'sure',
        priority: 0,
        auto_approve: false,
      },
    ]);
  });

  it('a file exported and imported back stores nothing: its built-in rules are duplicates', async () => {
    const { services, mono, saved } = withFile();
    const transfer = services.rules.list({ kind: ['builtin'] }).items[0];
    unwrap(
      services.rules.update(transfer.id, {
        priority: 70,
        close_percent: 5,
        conditions: [{ field: 'institution', operator: 'is one of', values: [mono.id] }],
      }),
    );
    unwrap(services.rules.create(ignoreRule('Zero amount')));
    unwrap(await services.rules.exportFile());
    const before = services.rules.list({ size: 100 }).items;

    expect(unwrap(services.rules.importFile(saved()))).toEqual({
      imported: 0,
      replaced: 0,
      duplicates: 8,
      failed: [],
      existing: [],
    });
    expect(services.rules.list({ size: 100 }).items).toEqual(before);
  });

  it('a built-in rule of a file that differs from the stored one is named in the question with the stored names, and nothing is stored without Replace', () => {
    const { services } = withFile();
    unwrap(services.rules.create(ignoreRule('Zero amount')));
    const before = services.rules.list({ size: 100 }).items;
    const file = fileOf([
      {
        name: 'Refund of operation',
        kind: 'refund',
        enabled: false,
        priority: 80,
        exact_days: 30,
        close_days: 90,
        conditions: [],
      },
      ignoreRule('Zero amount', { priority: 5 }),
      ignoreRule('New rule'),
    ]);

    expect(unwrap(services.rules.importFile(file))).toEqual({
      imported: 0,
      replaced: 0,
      duplicates: 0,
      failed: [],
      existing: ['Refund of operation', 'Zero amount'],
    });
    expect(services.rules.list({ size: 100 }).items).toEqual(before);
  });

  it('Replace writes the enabled, priority, limits, and conditions of the built-in rule of the file, and gives the proposals again', () => {
    const { services, mono, black } = withFile();
    const savings = addAccount(services, { institution_id: mono.id, name: 'Savings', account_number: '26209999' });
    const header = ['date', 'original_amount', 'original_currency', 'bank_description'];
    for (const [account, amount] of [
      [black.id, '-100'],
      [savings.id, '100'],
    ] as const)
      unwrap(
        services.transactions.importStatement(
          [
            {
              name: 'Transactions',
              rows: [header, ['2026-03-03', amount, 'EUR', `Move ${amount}`]],
              columns: Object.fromEntries(header.map((key) => [key, key])),
            },
          ],
          { institution_id: mono.id, account_id: account, file_name: 'statement.csv' },
        ),
      );
    const level = () => services.transactions.list({ size: 10 }).items.map((row) => row.proposal?.level);
    expect(level()).toEqual(['sure', 'sure']);
    const file = fileOf([
      {
        name: 'Opposite side of transfer',
        kind: 'transfer',
        enabled: false,
        priority: 70,
        exact_days: 1,
        close_days: 4,
        close_percent: 2,
        conditions: [{ field: 'institution', operator: 'is one of', values: ['Monobank'] }],
      },
    ]);

    expect(unwrap(services.rules.importFile(file, { replace: true }))).toMatchObject({ replaced: 1, failed: [] });
    expect(services.rules.list({ kind: ['builtin'] }).items[0]).toMatchObject({
      name: 'Opposite side of transfer',
      kind: 'transfer',
      enabled: false,
      priority: 70,
      exact_days: 1,
      close_days: 4,
      close_percent: 2,
      conditions: [{ field: 'institution', operator: 'is one of', values: [mono.id] }],
      result: 'Transfer to it',
      results: [],
    });
    expect(level()).toEqual(['unmatched', 'unmatched']);
  });

  it('a file without a built-in rule leaves the stored ones as they are', () => {
    const { services } = withFile();
    const tax = services.rules.list({ kind: ['builtin'] }).items.find((rule) => rule.kind === 'tax');
    unwrap(services.rules.update(tax?.id ?? 0, { enabled: false, priority: 10 }));
    const before = services.rules.list({ kind: ['builtin'] }).items;

    expect(unwrap(services.rules.importFile(fileOf([ignoreRule('Zero amount')]), { replace: true }))).toMatchObject({
      imported: 1,
    });
    expect(services.rules.list({ kind: ['builtin'] }).items).toEqual(before);
  });

  it('a built-in rule of a file with an unknown kind, a kind twice, another name, a result, or a level fails with its place, and the other rules are stored', () => {
    const { services } = withFile();
    const tax = { name: 'Tax withheld of income', kind: 'tax', enabled: true, priority: 80, conditions: [] };
    const file = fileOf([
      { ...tax, name: 'Fees', kind: 'fee' },
      tax,
      { ...tax, priority: 50 },
      {
        name: 'Withheld tax',
        kind: 'refund',
        enabled: true,
        priority: 80,
        exact_days: 30,
        close_days: 90,
        conditions: [],
      },
      { name: 'Commission of transaction', kind: 'commission', results: [{ action: 'ignore' }], conditions: [] },
      { name: 'Opposite side of transfer', kind: 'transfer', level: 'sure', conditions: [] },
      ignoreRule('Zero amount'),
    ]);

    expect(unwrap(services.rules.importFile(file))).toEqual({
      imported: 1,
      replaced: 0,
      duplicates: 1,
      failed: [
        { place: 1, name: 'Fees', message: 'Rule kind "fee" is not known' },
        { place: 3, name: 'Tax withheld of income', message: 'Rule "Tax withheld of income" is in the file twice' },
        { place: 4, name: 'Withheld tax', message: 'A built-in rule keeps its name and its result' },
        { place: 5, name: 'Commission of transaction', message: 'A built-in rule keeps its name and its result' },
        { place: 6, name: 'Opposite side of transfer', message: 'A built-in rule keeps its name and its result' },
      ],
      existing: [],
    });
    expect(storedRules(services).map((rule) => rule.name)).toEqual(['Zero amount']);
  });

  it('a limit of a built-in rule of a file that update refuses fails with its place and its message', () => {
    const { services } = withFile();
    const refund = { name: 'Refund of operation', kind: 'refund', enabled: true, priority: 80, conditions: [] };
    const file = fileOf([
      ignoreRule('Zero amount'),
      { ...refund, exact_days: 40, close_days: 20 },
      { name: 'Opposite side of transfer', kind: 'transfer', close_percent: 150, conditions: [] },
    ]);

    expect(unwrap(services.rules.importFile(file, { replace: true })).failed).toEqual([
      { place: 2, name: 'Refund of operation', message: 'Close days cannot be below exact days' },
      { place: 3, name: 'Opposite side of transfer', message: 'Close percent must be a whole number from 0 to 100' },
    ]);
    expect(services.rules.list({ kind: ['builtin'] }).items.map((rule) => rule.close_days)).toEqual([
      10,
      10,
      90,
      0,
      3,
      null,
      null,
    ]);
  });

  describe('Vacations', () => {
    const july = { date_from: '2027-07-01', date_to: '2027-07-14' };
    const winter = { date_from: '2026-12-24', date_to: '2026-12-31' };
    const conditions = [{ field: 'description', operator: 'does not contain', values: ['rent'] }];
    /** Vacations as the services store it. */
    const vacations = (services: Services) => {
      const rule = services.rules.list({ kind: ['builtin'] }).items.find((each) => each.kind === 'vacation');
      if (!rule) throw new Error('No rule Vacations');
      return rule;
    };
    /** `withFile` with the categories Vacation and Household, and Vacations set with both periods. */
    function withVacations() {
      const base = withFile();
      const vacation = unwrap(base.services.categories.create({ name: 'Vacation' }));
      const household = unwrap(base.services.categories.create({ name: 'Household' }));
      unwrap(
        base.services.rules.update(vacations(base.services).id, {
          category_id: vacation.id,
          category_ids: [base.groceries.id, household.id],
          periods: [winter, july],
          conditions,
        }),
      );
      return { ...base, vacation, household };
    }

    it('a rules file writes Vacations with its category and categories by name, its periods, and its conditions, and reads them back', async () => {
      const source = withVacations();
      unwrap(await source.services.rules.exportFile());
      const written = (JSON.parse(source.saved()) as { kind?: string }[]).find((rule) => rule.kind === 'vacation');
      const target = withFile();
      // The categories of the target have other ids than those of the source.
      const household = unwrap(target.services.categories.create({ name: 'Household' }));
      const vacation = unwrap(target.services.categories.create({ name: 'Vacation' }));

      expect(written).toEqual({
        name: 'Vacations',
        kind: 'vacation',
        enabled: true,
        category: 'Vacation',
        categories: ['Groceries', 'Household'],
        periods: [july, winter],
        conditions,
      });
      expect(unwrap(target.services.rules.importFile(source.saved(), { replace: true }))).toMatchObject({
        replaced: 1,
        failed: [],
      });
      expect(vacations(target.services)).toMatchObject({
        enabled: true,
        result: 'Expense · Vacation',
        results: [{ category_id: vacation.id }],
        vacation_category_ids: [target.groceries.id, household.id].sort((a, b) => a - b),
        periods: [july, winter],
        conditions,
      });
      expect(unwrap(target.services.rules.importFile(source.saved()))).toMatchObject({
        replaced: 0,
        duplicates: 7,
        existing: [],
      });
    });

    it('a rules file with a category of Vacations the database does not have fails the rule with its place', () => {
      const { services } = withFile();
      const rule = { name: 'Vacations', kind: 'vacation', enabled: true, periods: [july], conditions: [] };
      const file = fileOf([ignoreRule('Zero amount'), { ...rule, category: 'Trips', categories: ['Groceries'] }]);
      const other = fileOf([{ ...rule, categories: ['Groceries', 'Fuel'] }]);

      expect(unwrap(services.rules.importFile(file, { replace: true }))).toMatchObject({
        imported: 1,
        failed: [{ place: 2, name: 'Vacations', message: 'Category "Trips" is not found' }],
      });
      expect(unwrap(services.rules.importFile(other, { replace: true })).failed).toEqual([
        { place: 1, name: 'Vacations', message: 'Category "Fuel" is not found' },
      ]);
      expect(vacations(services)).toMatchObject({ results: [], vacation_category_ids: [], periods: [] });
    });

    it('a rules file without Vacations leaves the stored one as it is', () => {
      const { services } = withVacations();
      const before = vacations(services);

      unwrap(services.rules.importFile(fileOf([ignoreRule('Zero amount')]), { replace: true }));

      expect(vacations(services)).toEqual(before);
    });
  });
});
