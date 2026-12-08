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
  return services.rules.list({ size: 100 }).items.map((rule) => ({
    name: rule.name,
    enabled: rule.enabled,
    conditions: rule.conditions,
    result: rule.result,
    level: rule.level,
  }));
}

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

    expect(JSON.parse(saved())).toEqual([
      {
        name: 'Monthly salary',
        enabled: false,
        conditions: [{ field: 'description', operator: 'contains', values: ['salary'] }],
        results: [{ action: 'create', table: 'incomes', income_category: 'Salary' }],
        level: 'suggestion',
        priority: 0,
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
      },
      {
        name: 'Zero amount',
        enabled: true,
        conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
        results: [{ action: 'ignore' }],
        level: 'sure',
        priority: 0,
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

    expect(JSON.parse(source.saved())).toEqual([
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
      },
    ]);
    const target = withFile();
    expect(unwrap(target.services.rules.importFile(source.saved()))).toMatchObject({ imported: 1, failed: [] });
    expect(target.services.rules.list({}).items[0]).toMatchObject({
      result: '3 options',
      level: 'choice',
      results: [{ label: 'Expense · Groceries' }, { label: 'Ignore' }, { label: 'Income · Salary' }],
    });
    expect(unwrap(target.services.rules.importFile(source.saved()))).toMatchObject({ duplicates: 1, existing: [] });
  });

  it('exportFile writes the priority of every rule, and importFile reads a rule without it as 0', async () => {
    const source = withFile();
    unwrap(source.services.rules.create(ignoreRule('Zero amount', { priority: 100 })));
    unwrap(source.services.rules.create(ignoreRule('Card check')));
    unwrap(await source.services.rules.exportFile());

    expect(
      (JSON.parse(source.saved()) as { name: string; priority: number }[]).map(({ name, priority }) => [
        name,
        priority,
      ]),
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
    expect(target.services.rules.list({}).items.map(({ name, priority }) => [name, priority])).toEqual([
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
      duplicates: 0,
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
      services.rules.list({ size: 100 }).items.map(({ enabled, level, priority }) => ({ enabled, level, priority })),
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
});
