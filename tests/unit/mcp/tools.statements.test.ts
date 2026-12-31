import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { StatementFormat } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank } from '../statement-formats/helpers';
import { importArguments, readStatement, statementFile } from '../../../electron/mcp/statement-file';
import { dataOf, messageOf, setupTools } from './helpers';

const FILE = path.resolve('tests/fixtures/statements/rows-above-header.csv');

function setup(access: Parameters<typeof setupTools>[0] = {}) {
  const tools = setupTools(access);
  const { services } = tools;
  const north = addBank(services, 'Northbank');
  const current = addAccount(services, {
    institution_id: north.id,
    name: 'Current',
    account_number: '26201111',
    currency: 'EUR',
  });
  const english: StatementFormat = {
    name: 'English',
    institution_id: north.id,
    account: String(current.id),
    header: ['Date', 'Description', 'Amount'],
    steps: [
      {
        name: 'Cards',
        filters: [],
        columns: { Date: 'date', Description: 'bank_description', Amount: 'original_amount' },
        fixed: {},
        sign: 'as-is',
      },
    ],
  };
  return { ...tools, north, current, english };
}

function importForReal(services: ReturnType<typeof setup>['services']) {
  const read = unwrap(readStatement(unwrap(statementFile({ file_path: FILE })), services.statementFormats.all()));
  unwrap(services.transactions.importStatement(...importArguments(read, {}, {})));
}

const transactionCount = (services: ReturnType<typeof setup>['services']) => services.transactions.list().total;

type WithoutTransactions = { account: string | null; period: { from: string; to: string } | null } | null;

const ONLY_HEADER = 'Date,Description,Amount\n';
const ONLY_HEADER_WITH_ACCOUNT = 'Date,Description,Amount,Account\n';
const ONLY_TOTALS = 'Date,Description,Amount\n,Total,0.00\n';
const JANUARY = { period_from: '2026-01-01', period_to: '2026-01-31' };

const withoutTotals = (format: StatementFormat): StatementFormat => ({
  ...format,
  steps: format.steps.map((step) => ({
    ...step,
    filters: [{ column: 'Description', condition: 'not-one-of', values: ['Total'] }],
  })),
});

const accountByColumn = (format: StatementFormat): StatementFormat => ({
  ...format,
  account: undefined,
  header: [...format.header, 'Account'],
  steps: format.steps.map((step) => ({ ...step, columns: { ...step.columns, Account: 'account_number' } })),
});

const accountsBySteps = (format: StatementFormat, accounts: number[]): StatementFormat => ({
  ...format,
  account: undefined,
  steps: accounts.map((id, index) => ({
    ...format.steps[0],
    name: `Step ${index + 1}`,
    fixed: { account_id: String(id) },
  })),
});

type Preview = {
  format: string;
  without_transactions: WithoutTransactions;
  period: { from: string; to: string } | null;
  steps: { name: string; rows: number; first_rows: Record<string, string>[] }[];
  untaken: { rows: number };
};

describe('McpTools: the statement file of a preview', () => {
  it('a preview with neither file_path nor file_text, or with both, answers which to give', async () => {
    const { tools } = setup();

    for (const tool of ['preview_statement_format', 'preview_statement_import'] as const) {
      expect(await messageOf(tools.call(tool, {}))).toBe(
        'Give the statement as file_path or as file_text, one of them',
      );
      expect(await messageOf(tools.call(tool, { file_path: FILE, file_text: 'a' }))).toBe(
        'Give the statement as file_path or as file_text, one of them',
      );
    }
  });
});

describe('McpTools: a format with a calculated amount', () => {
  it('previews its amounts and imports a formats file that has it', async () => {
    const { tools, services, english } = setup({ formats: 'write' });
    const calculated = { original_amount: { multiply: ['Quantity', 'Price'] } };
    const trades = {
      name: 'Trades',
      institution: 'Northbank',
      account: 'Current 26••••1111',
      header: ['Date', 'Quantity', 'Price'],
      steps: [{ name: 'Trades', filters: [], columns: { Date: 'date' }, fixed: {}, sign: 'invert', calculated }],
    };
    const file = {
      file_text: 'Date,Quantity,Price\n2026-03-05,50,10\n2026-03-06,-2,1.5\n2026-03-07,,3\n',
      format_json: JSON.stringify(trades),
    };

    const preview = (await dataOf(tools.call('preview_statement_format', file))) as { steps: unknown[] };
    expect(preview.steps[0]).toMatchObject({
      rows: 3,
      calculated: { original_amount: { multiply: ['Quantity', 'Price'], sign: 'invert' } },
      first_calculated: [{ original_amount: -500 }, { original_amount: 3 }, { original_amount: null }],
    });

    const outcome = JSON.stringify(await dataOf(tools.call('preview_statement_import', file)));
    expect(outcome).toContain('Amount cannot be calculated: Quantity is blank');

    unwrap(services.statementFormats.create(english));
    await dataOf(tools.call('import_statement_formats', { formats_json: JSON.stringify({ formats: [trades] }) }));
    expect(services.statementFormats.all().map((each) => each.steps[0].calculated)).toEqual([calculated]);
    expect(services.versions.list('statement_formats')).not.toEqual([]);
  });
});

describe('McpTools: preview_statement_format', () => {
  it('answers the steps, rows per step, untaken rows, first rows, and period, and writes nothing', async () => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(english));

    const preview = (await dataOf(tools.call('preview_statement_format', { file_path: FILE }))) as Preview;

    expect(preview.format).toBe('English');
    expect(preview.period).toEqual({ from: '2026-03-05', to: '2026-03-07' });
    expect(preview.steps).toEqual([
      expect.objectContaining({
        name: 'Cards',
        rows: 2,
        first_rows: [
          { Date: '05.03.2026', Description: 'Coffee House', Amount: '-4.50' },
          { Date: '07.03.2026', Description: 'Book Shop', Amount: '-12.00' },
        ],
      }),
    ]);
    expect(preview.untaken.rows).toBe(0);
    expect(preview.without_transactions).toBeNull();
    expect(transactionCount(services)).toBe(0);
  });

  it.each([
    ['only a header', ONLY_HEADER, 0],
    ['no row a step takes', ONLY_TOTALS, 1],
  ])('a file with %s answers that it has no transactions, and the account it would cover', async (_, text, untaken) => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(withoutTotals(english)));

    const preview = (await dataOf(tools.call('preview_statement_format', { file_text: text }))) as Preview;

    expect(preview).toMatchObject({ format: 'English', period: null, untaken: { rows: untaken } });
    expect(preview.steps).toEqual([expect.objectContaining({ name: 'Cards', rows: 0, first_rows: [] })]);
    expect(preview.without_transactions).toEqual({
      account: expect.stringContaining('Current') as string,
      period: null,
    });
  });

  it('a file without transactions whose format names no account answers no account', async () => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(accountByColumn(english)));

    const preview = (await dataOf(
      tools.call('preview_statement_format', { file_text: ONLY_HEADER_WITH_ACCOUNT }),
    )) as Preview;

    expect(preview.without_transactions).toEqual({ account: null, period: null });
  });

  it('a given format JSON is used without saving it', async () => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(english));
    const [exported] = (JSON.parse(services.statementFormats.toFile()) as { formats: Record<string, unknown>[] })
      .formats;
    unwrap(services.statementFormats.batchDelete({}));
    const asFile = { ...exported, name: 'Tried' };

    const preview = (await dataOf(
      tools.call('preview_statement_format', { file_path: FILE, format_json: JSON.stringify(asFile) }),
    )) as Preview;

    expect(preview.format).toBe('Tried');
    expect(services.statementFormats.all()).toEqual([]);
  });

  it('a format JSON that is not an object answers a clean issue', async () => {
    const { tools } = setup();

    for (const given of ['null', '7', '"text"'])
      expect(await messageOf(tools.call('preview_statement_format', { file_path: FILE, format_json: given }))).toBe(
        'format_json holds one format',
      );
  });

  it('needs Read of Statement Formats', async () => {
    expect(
      await messageOf(setup({ formats: 'off' }).tools.call('preview_statement_format', { file_path: FILE })),
    ).toMatch(/Statement Formats needs Read/);
  });
});

type ImportPreview = {
  without_transactions: WithoutTransactions;
  imported: number;
  duplicates: number;
  failed: number;
  failed_rows: string[][];
  auto_approved: { approved: number; ignored: number } | null;
  transactions: { total: number; listed: { description: string; account: string; proposal: unknown }[] };
};

describe('McpTools: preview_statement_import', () => {
  it('answers what the real import would do, and the data and rates stay as they were', async () => {
    const { tools, services, english, client } = setup();
    unwrap(services.statementFormats.create(english));

    const preview = (await dataOf(tools.call('preview_statement_import', { file_path: FILE }))) as ImportPreview;

    expect(preview).toMatchObject({ imported: 2, duplicates: 0, failed: 0 });
    expect(preview.transactions.listed.map((row) => row.description)).toEqual(['Coffee House', 'Book Shop']);
    expect(transactionCount(services)).toBe(0);
    expect(services.statementImports.list({}).total).toBe(0);
    expect(client.calls).toEqual([]);
  });

  it('answers the duplicates and the failed rows with their reasons', async () => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(english));
    importForReal(services);
    const text = 'Date,Description,Amount\n05.03.2026,Coffee House,-4.50\n08.03.2026,Broken,not a number\n';

    const preview = (await dataOf(
      tools.call('preview_statement_import', { file_text: text, format_name: 'English' }),
    )) as ImportPreview;

    expect(preview).toMatchObject({ imported: 0, duplicates: 1, failed: 1 });
    expect(preview.failed_rows[1][preview.failed_rows[1].length - 1]).toBeTruthy();
    expect(transactionCount(services)).toBe(2);
  });

  it('answers the proposals and the auto approvals of the new transactions', async () => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(english));
    unwrap(
      services.rules.create({
        name: 'Coffee',
        conditions: [{ field: 'amount', operator: 'equals', values: [-4.5] }],
        results: [{ action: 'ignore' }],
        level: 'sure',
        auto_approve: true,
      }),
    );

    const preview = (await dataOf(tools.call('preview_statement_import', { file_path: FILE }))) as ImportPreview;

    expect(preview.auto_approved?.ignored).toBe(1);
    expect(services.transactions.list().total).toBe(0);
  });

  it.each([
    ['only a header', ONLY_HEADER],
    ['no row a step takes', ONLY_TOTALS],
  ])('a file with %s answers the account and the period it would cover, and stores nothing', async (_, text) => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(withoutTotals(english)));

    const preview = (await dataOf(
      tools.call('preview_statement_import', { file_text: text, ...JANUARY }),
    )) as ImportPreview;

    expect(preview).toMatchObject({ imported: 0, duplicates: 0, failed: 0, transactions: { total: 0 } });
    expect(preview.without_transactions).toEqual({
      account: expect.stringContaining('Current') as string,
      period: { from: '2026-01-01', to: '2026-01-31' },
    });
    expect(services.statementImports.list({}).total).toBe(0);
  });

  it('a file without transactions needs both ends of the period', async () => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(english));

    for (const period of [{}, { period_from: '2026-01-01' }, { period_to: '2026-01-31' }])
      expect(await messageOf(tools.call('preview_statement_import', { file_text: ONLY_HEADER, ...period }))).toContain(
        'Statement From and Statement To are required for a statement without transactions',
      );
  });

  it('a file without transactions whose format names no account needs account_id', async () => {
    const { tools, services, english, current } = setup();
    unwrap(services.statementFormats.create(accountByColumn(english)));
    const file = { file_text: ONLY_HEADER_WITH_ACCOUNT, ...JANUARY };

    expect(await messageOf(tools.call('preview_statement_import', file))).toContain('Account is required');
    const preview = (await dataOf(
      tools.call('preview_statement_import', { ...file, account_id: current.id }),
    )) as ImportPreview;
    expect(preview.without_transactions?.account).toContain('Current');
  });

  it('a file without transactions takes the account of the steps when they set only one', async () => {
    const { tools, services, english, north, current } = setup();
    const savings = addAccount(services, { institution_id: north.id, name: 'Savings', currency: 'EUR' });
    const file = { file_text: ONLY_HEADER, ...JANUARY };
    unwrap(services.statementFormats.create({ ...accountsBySteps(english, [savings.id, savings.id]), name: 'One' }));
    unwrap(services.statementFormats.create({ ...accountsBySteps(english, [savings.id, current.id]), name: 'Two' }));

    const one = (await dataOf(
      tools.call('preview_statement_import', { ...file, format_name: 'One' }),
    )) as ImportPreview;

    expect(one.without_transactions?.account).toContain('Savings');
    expect(await messageOf(tools.call('preview_statement_import', { ...file, format_name: 'Two' }))).toContain(
      'Account is required',
    );
  });

  it('a given account_id goes before the account of the format, and must be of its institution', async () => {
    const { tools, services, english, north } = setup();
    const savings = addAccount(services, { institution_id: north.id, name: 'Savings', currency: 'EUR' });
    const south = addAccount(services, {
      institution_id: addBank(services, 'Southbank').id,
      name: 'Abroad',
      currency: 'EUR',
    });
    unwrap(services.statementFormats.create(english));

    const preview = (await dataOf(
      tools.call('preview_statement_import', { file_path: FILE, account_id: savings.id }),
    )) as ImportPreview;

    expect(preview.without_transactions).toBeNull();
    expect(preview.transactions.listed.map((row) => row.account)).toEqual([
      expect.stringContaining('Savings'),
      expect.stringContaining('Savings'),
    ]);
    expect(
      await messageOf(tools.call('preview_statement_import', { file_path: FILE, account_id: south.id })),
    ).toContain('Account is not of the institution');
  });

  it('a file whose rows all fail is not a statement without transactions', async () => {
    const { tools, services, english } = setup();
    unwrap(services.statementFormats.create(english));
    const text = 'Date,Description,Amount\n08.03.2026,Broken,not a number\n';

    const preview = (await dataOf(tools.call('preview_statement_import', { file_text: text }))) as ImportPreview;

    expect(preview).toMatchObject({ failed: 1, without_transactions: null });
  });

  it('needs Read of Statement Formats and of Other Data Tables', async () => {
    expect(
      await messageOf(setup({ tables: 'off' }).tools.call('preview_statement_import', { file_path: FILE })),
    ).toMatch(/Other Data Tables needs Read/);
  });
});
