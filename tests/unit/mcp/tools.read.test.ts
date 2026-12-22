import { describe, expect, it } from 'vitest';
import { unwrap } from '../helpers';
import { dataOf, messageOf, setupTools } from './helpers';

describe('McpTools: status and switches', () => {
  it('get_status tells the open database, the version, and what each switch allows', async () => {
    const { tools } = setupTools({ formats: 'read', reports: 'off' }, true);

    expect(await dataOf(tools.call('get_status', {}))).toEqual({
      open: true,
      database: 'demo',
      version: '1.2.0',
      access: {
        'Classification Rules': 'write',
        'Statement Formats': 'read',
        'Expenses & Incomes': 'read',
        'Other Data Tables': 'read',
        Reports: 'off',
      },
    });
  });

  it('a tool whose switch is off answers the error that names the switch', async () => {
    const { tools } = setupTools({ tables: 'off' });

    expect(await messageOf(tools.call('read_table', { table: 'transactions' }))).toBe(
      'Turned off in HomeCapital: Settings > Claude MCP > Other Data Tables needs Read. Ask the user to allow it there.',
    );
  });

  it('arguments that do not fit the tool answer an error naming the argument', async () => {
    const { tools } = setupTools();

    expect(await messageOf(tools.call('read_table', { table: 'expenses', size: 500 }))).toMatch(/^size: /);
    expect(await messageOf(tools.call('read_table', { table: 'secrets' }))).toMatch(/^table: /);
  });

  it('an unknown tool answers that HomeCapital has no such tool', async () => {
    expect(await messageOf(setupTools().tools.call('delete_everything', {}))).toBe(
      'HomeCapital has no tool delete_everything',
    );
  });
});

describe('McpTools: tables', () => {
  it('expenses and incomes are read by their own switch, and the other tables by theirs', async () => {
    const keysOf = async (access: Parameters<typeof setupTools>[0]) =>
      ((await dataOf(setupTools(access).tools.call('list_tables', {}))) as { tables: { key: string }[] }).tables.map(
        (table) => table.key,
      );

    expect(await keysOf({ records: 'read', tables: 'off' })).toEqual(['expenses', 'incomes']);
    const others = await keysOf({ records: 'off', tables: 'read' });
    expect(others).toContain('transactions');
    expect(others).not.toContain('expenses');
    expect(others).not.toContain('incomes');
    for (const table of ['expenses', 'incomes'])
      expect(await messageOf(setupTools({ records: 'off' }).tools.call('read_table', { table }))).toBe(
        'Turned off in HomeCapital: Settings > Claude MCP > Expenses & Incomes needs Read. Ask the user to allow it there.',
      );
    expect(
      await dataOf(setupTools({ records: 'read', tables: 'off' }).tools.call('read_table', { table: 'expenses' })),
    ).toMatchObject({ total: 0 });
  });

  it('list_tables lists the readable tables with their columns, and none while both switches are off', async () => {
    const listed = (await dataOf(setupTools().tools.call('list_tables', {}))) as {
      tables: { key: string; columns?: string[] }[];
    };
    const expenses = listed.tables.find((table) => table.key === 'expenses');

    expect(expenses?.columns).toContain('date');
    expect(listed.tables.map((table) => table.key)).toContain('transactions');
    expect(
      (
        (await dataOf(setupTools({ records: 'off', tables: 'off' }).tools.call('list_tables', {}))) as {
          tables: unknown[];
        }
      ).tables,
    ).toEqual([]);
  });

  it('list_tables gives the columns a search of each table looks in', async () => {
    const listed = (await dataOf(setupTools().tools.call('list_tables', {}))) as {
      tables: { key: string; search?: string[] }[];
    };
    const searchOf = (key: string) => listed.tables.find((table) => table.key === key)?.search;

    expect(searchOf('expenses')).toEqual(['date', 'original_amount', 'description']);
    expect(searchOf('categories')).toEqual(['name']);
  });

  it('list_tables gives the note on amounts and a sign note on the tables with amounts', async () => {
    const listed = (await dataOf(setupTools().tools.call('list_tables', {}))) as {
      amounts: string;
      tables: { key: string; sign?: string }[];
    };
    const signOf = (key: string) => listed.tables.find((table) => table.key === key)?.sign;

    expect(listed.amounts).toMatch(/original_currency/);
    expect(signOf('transactions')).toMatch(/Bank sign/);
    expect(signOf('expenses')).toMatch(/refund/);
    expect(signOf('transfers')).toBe('Never <0.');
    expect(signOf('balances')).toMatch(/owed/);
    expect(signOf('categories')).toBeUndefined();
  });

  it('read_table answers one page with search, sort, and the total', async () => {
    const { tools, services } = setupTools();
    for (const name of ['Gym', 'Travel', 'Taxi', 'Toys']) unwrap(services.categories.create({ name }));

    const page = (await dataOf(
      tools.call('read_table', { table: 'categories', search: 'T', sort: 'name', order: 'desc', size: 2 }),
    )) as { total: number; pages: number; rows: { name: string }[] };

    expect(page.total).toBe(3);
    expect(page.pages).toBe(2);
    expect(page.rows.map((row) => row.name)).toEqual(['Travel', 'Toys']);
  });

  it('read_table with from and to keeps the rows of the period', async () => {
    const { tools, services } = setupTools();
    const food = unwrap(services.categories.create({ name: 'Food' }));
    for (const date of ['2026-01-31', '2026-02-10', '2026-03-01'])
      unwrap(services.expenses.create({ date, original_amount: 5, original_currency: 'EUR', category_id: food.id }));

    const page = (await dataOf(
      tools.call('read_table', { table: 'expenses', from: '2026-02-01', to: '2026-02-28' }),
    )) as { rows: { date: string }[] };

    expect(page.rows.map((row) => row.date)).toEqual(['2026-02-10']);
  });

  it('read_table with an unknown sort column answers the columns it can sort by', async () => {
    expect(await messageOf(setupTools().tools.call('read_table', { table: 'categories', sort: 'secret' }))).toMatch(
      /secret/,
    );
  });
});

describe('McpTools: reports', () => {
  it('get_report answers the summary each report page gives for the period and currency', async () => {
    const { tools, services } = setupTools();
    const food = unwrap(services.categories.create({ name: 'Food' }));
    unwrap(
      services.expenses.create({
        date: '2026-02-10',
        original_amount: 40,
        original_currency: 'EUR',
        category_id: food.id,
      }),
    );
    const options = { from: '2026-01-01', to: '2026-12-31', currency: 'EUR' };

    const expenses = await dataOf(tools.call('get_report', { report: 'expenses', ...options }));

    expect(expenses).toEqual(unwrap(services.expenseReports.summary(options)));
    for (const report of ['incomes', 'taxes_fees', 'investments', 'cash_flow', 'capital', 'debts'])
      expect((await tools.call('get_report', { report, ...options })).ok).toBe(true);
  });

  it('get_report answers the error of the report for a currency that is not a default one', async () => {
    const answer = await setupTools().tools.call('get_report', {
      report: 'expenses',
      from: '2026-01-01',
      to: '2026-12-31',
      currency: 'XYZ',
    });

    expect(answer.ok).toBe(false);
  });
});

describe('McpTools: exports', () => {
  it('export_rules and export_statement_formats answer the files Export writes', async () => {
    const { tools, services } = setupTools();

    expect(await dataOf(tools.call('export_rules', {}))).toEqual(JSON.parse(services.rules.toFile()));
    expect(await dataOf(tools.call('export_statement_formats', {}))).toEqual(
      JSON.parse(services.statementFormats.toFile()),
    );
  });

  it('exports need Read of their own row', async () => {
    const { tools } = setupTools({ rules: 'off', formats: 'off' });

    expect(await messageOf(tools.call('export_rules', {}))).toMatch(/Classification Rules needs Read/);
    expect(await messageOf(tools.call('export_statement_formats', {}))).toMatch(/Statement Formats needs Read/);
  });
});
