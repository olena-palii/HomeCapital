import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { StatementImportResult, UndoApprovalCounts } from '@services';
import { TransactionsPage } from '../../../src/pages/TransactionsPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';
import { shown } from '../wait';
import { PageLinksContext } from '../../../src/pages/data/relations';

type TransactionRow = Awaited<ReturnType<Api['transactions']['list']>>['items'][number];
type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];
type InstitutionChoice = Awaited<ReturnType<Api['institutions']['choices']>>[number];

/** A stored transaction of 2025 on the Monobank card Black, 12.50 EUR out, converted into EUR. */
const transaction = (id: number, fields: Partial<TransactionRow> = {}): TransactionRow => ({
  id,
  date: '2025-03-10',
  time: null,
  utc_datetime: null,
  statement_position: null,
  sequence: 1,
  account_id: 1,
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  account_name: 'Black',
  account_number: '26201234',
  iban: null,
  account_currency: 'EUR',
  account_status: 'active',
  ignored_at: null,
  records: 0,
  linked_amount: 0,
  status: 'pending',
  review: null,
  status_at: null,
  original_amount: -12.5,
  original_currency: 'EUR',
  amount: -12.5,
  currency: 'EUR',
  rate_match: 'exact',
  bank_description: 'Coffee',
  bank_transaction_id: null,
  bank_variable_symbol: null,
  bank_constant_symbol: null,
  bank_specific_symbol: null,
  bank_reference: null,
  bank_status: null,
  bank_direction: null,
  bank_transaction_type: null,
  bank_counterparty: null,
  bank_counterparty_account: null,
  bank_original_amount: null,
  bank_original_currency: null,
  bank_exchange_rate: null,
  bank_balance_after: null,
  bank_category: null,
  bank_commission_amount: null,
  bank_commission_currency: null,
  bank_commission_description: null,
  bank_commission_type: null,
  bank_counterparty_amount: null,
  bank_counterparty_currency: null,
  bank_external_commission: null,
  bank_asset: null,
  bank_quantity: null,
  bank_price: null,
  created_at: 0,
  updated_at: 0,
  origin: 'imported',
  proposal: null,
  approval_source: null,
  approval_edited: false,
  ...fields,
});

/** A part of the summary in EUR. */
const part = (totalAmount: number) => ({ totalAmount, currency: 'EUR', unconverted: 0 });

/** A `transactions.list` that answers with these rows and a summary of money in and out, and records each request. */
const listStub = (items: TransactionRow[] = [transaction(1)]) =>
  vi.fn<Api['transactions']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: { in: part(100), out: part(40) },
    }),
  );

/** An account as `accounts.choices()` answers it. */
const account = (
  id: number,
  institution: [number, string, AccountChoice['institution_kind']],
  name: string,
  fields: Partial<AccountChoice> = {},
): AccountChoice => ({
  id,
  institution_id: institution[0],
  institution_name: institution[1],
  institution_kind: institution[2],
  name,
  label: `${institution[1]} - ${name}`,
  currency: null,
  account_number: null,
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

const MONO: [number, string, 'bank'] = [1, 'Monobank', 'bank'];
const PRIVAT: [number, string, 'bank'] = [2, 'Privatbank', 'bank'];

const accountChoices = () =>
  Promise.resolve([
    account(1, MONO, 'Black', { account_number: '26201234', currency: 'EUR' }),
    account(2, MONO, 'White', { account_number: '26205678' }),
    account(3, PRIVAT, 'Gold'),
  ]);

/** The cards of Monobank as `cards.choices()` answers them: active ones first, of Black and of White. */
const cardChoices = () =>
  Promise.resolve(
    [
      { id: 1, account_id: 1, name: 'Black', currency: 'EUR', last_four: '0727', status: 'active' as const },
      { id: 2, account_id: 2, name: 'Visa', currency: null, last_four: '4410', status: 'active' as const },
      { id: 3, account_id: 1, name: 'Black', currency: 'EUR', last_four: '0411', status: 'closed' as const },
      { id: 4, account_id: 3, name: 'Gold', currency: null, last_four: '7777', status: 'active' as const },
    ].map((card) => ({
      ...card,
      institution_id: card.account_id === 3 ? 2 : 1,
      label: [card.name, card.currency ?? '', `•• ${card.last_four}`].filter(Boolean).join(' '),
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
    })),
  );

/** An institution as `institutions.choices()` answers it. */
const institution = ([id, name, kind]: [number, string, InstitutionChoice['kind']]): InstitutionChoice => ({
  id,
  name,
  kind,
  code: null,
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
});

/** A statement import result with these counts. */
const importResult = (counts: Partial<StatementImportResult> = {}): StatementImportResult => ({
  imported: 0,
  updated: 0,
  duplicates: 0,
  duplicateRows: [],
  failed: 0,
  failedRows: [],
  dateFormat: 'YYYY-MM-DD',
  numberFormat: { decimal: '.', group: '' },
  created: {},
  changed: 0,
  changedRows: [],
  statement_import_id: 1,
  auto_approved: null,
  reviewed: 0,
  steps: [],
  ...counts,
});

/** Sets `window.api` with one transaction, the accounts and institutions, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    currencies: { defaultCodes: () => Promise.resolve(['EUR']), ...stubs.currencies },
    accounts: { choices: accountChoices, ...stubs.accounts },
    cards: { choices: cardChoices, ...stubs.cards },
    institutions: { choices: () => Promise.resolve([institution(MONO), institution(PRIVAT)]), ...stubs.institutions },
    transactions: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve(['EUR']),
      options: (column: string) => Promise.resolve(column === 'bank_status' ? ['Done', 'Pending'] : ['1']),
      relations: () => Promise.resolve([]),
      ...stubs.transactions,
    },
    transactionHistory: { of: () => Promise.resolve([]), ...stubs.transactionHistory },
    statementImports: { choices: () => Promise.resolve([]), ...stubs.statementImports },
    demo: { state: () => Promise.resolve({ open: false, welcome: false }), ...stubs.demo },
    timeZones: {
      choices: () =>
        Promise.resolve([
          { name: 'UTC', country: null, region: null, city: 'UTC', offsets: ['+00:00'] },
          { name: 'Europe/Kyiv', country: 'Ukraine', region: 'Europe', city: 'Kyiv', offsets: ['+02:00', '+03:00'] },
        ]),
      local: () => Promise.resolve('Europe/Kyiv'),
      ...stubs.timeZones,
    },
  });

/** The page for 2025 in EUR. */
const page = () => (
  <TransactionsPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }} onWrite={() => {}} />
);

/** The names of the options of an open dropdown. */
const optionNames = () =>
  browser
    .getByRole('option')
    .elements()
    .map((option) => option.textContent);

/** A statement file of two operations of the card Black. */
const statementFile = () =>
  new File(['Date,Amount,Description\n2025-03-01,-5,Tea\n2025-03-04,20,Refund\n'], 'march.csv', {
    type: 'text/csv',
  });

describe('Transactions page', () => {
  it('has no Add, no edit column, and no Update; offers Import CSV, Export CSV, and Delete of the selected', async () => {
    installApi();
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    await expect.element(table.getByText('Coffee')).toBeVisible();

    await expect.element(screen.getByRole('button', { name: 'Add' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Import CSV' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Export CSV' })).toBeVisible();
    await expect.element(table.getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    await table.getByRole('checkbox').last().click();
    await expect.element(screen.getByRole('button', { name: 'Delete' }).first()).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });

  it('shows Date, Account, the signed Amount, Currency, and Description; ticked columns take their place', async () => {
    installApi({ transactions: { list: listStub([transaction(1, { bank_status: 'Done' })]) } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    await expect.element(table.getByText('Coffee')).toBeVisible();
    const headers = () =>
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent)
        .filter(Boolean);

    expect(headers()).toEqual(['Date', 'Account', 'Amount', 'Currency', 'Description']);
    expect(table.getByRole('row').nth(1).element().textContent).toContain('-12.50');

    await screen.getByRole('button', { name: 'Default columns' }).click();
    for (const name of ['Bank Status', 'Bank Category', 'Balance After', 'Bank Original Amount', 'Asset', 'Direction'])
      await browser.getByRole('menuitemcheckbox', { name, exact: true }).click();
    await userEvent.keyboard('{Escape}');
    await expect
      .poll(headers)
      .toEqual([
        'Date',
        'Account',
        'Direction',
        'Asset',
        'Amount',
        'Currency',
        'Bank Original Amount',
        'Balance After',
        'Description',
        'Bank Status',
        'Bank Category',
      ]);
    await expect.element(table.getByText('Done')).toBeVisible();
  });

  it('the table of transactions has no Bank Date and Bank Time columns', async () => {
    const filledColumns = vi.fn<Api['transactions']['filledColumns']>(() =>
      Promise.resolve(['time', 'bank_description']),
    );
    installApi({
      transactions: { list: listStub([transaction(1, { time: '00:30:00' })]), filledColumns },
    });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    await expect.element(table.getByText('Coffee')).toBeVisible();
    const headers = () =>
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent)
        .filter(Boolean);
    await screen.getByRole('button', { name: 'Default columns' }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Columns with data' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(headers).toEqual(['Date', 'Time', 'Account', 'Amount', 'Currency', 'Description']);
  });

  it('Columns with data shows the default columns and those with a value in a matching transaction, and names the trigger so', async () => {
    const filledColumns = vi.fn<Api['transactions']['filledColumns']>((query) =>
      Promise.resolve(
        query?.search === 'none'
          ? ['bank_description']
          : query?.search
            ? ['bank_description', 'bank_category']
            : ['bank_description', 'bank_status'],
      ),
    );
    installApi({ transactions: { list: listStub(), filledColumns } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    await expect.element(table.getByText('Coffee')).toBeVisible();
    const headers = () =>
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent)
        .filter(Boolean);
    const defaults = ['Date', 'Account', 'Amount', 'Currency', 'Description'];

    await screen.getByRole('button', { name: 'Default columns' }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Columns with data' }).click();
    await expect.element(browser.getByRole('menuitemcheckbox', { name: 'Columns with data' })).toBeChecked();
    await userEvent.keyboard('{Escape}');
    await expect.poll(headers).toEqual([...defaults, 'Bank Status']);
    expect(filledColumns.mock.lastCall?.[0]).toMatchObject({ date_from: '2025-01-01', date_to: '2025-12-31' });

    await screen.getByRole('textbox', { name: 'Search' }).fill('tea');
    await expect.poll(headers).toEqual([...defaults, 'Bank Category']);

    // With no other column filled the columns are the default ones, and the trigger still names the mode.
    await screen.getByRole('textbox', { name: 'Search' }).fill('none');
    await expect.poll(headers).toEqual(defaults);
    await expect.element(screen.getByRole('button', { name: 'Columns with data' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Reset to default columns' })).toBeVisible();
    await screen.getByRole('textbox', { name: 'Search' }).fill('tea');
    await expect.poll(headers).toEqual([...defaults, 'Bank Category']);

    await screen.getByRole('button', { name: 'Columns with data' }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Time', exact: true }).click();
    await expect.element(browser.getByRole('menuitemcheckbox', { name: 'Columns with data' })).not.toBeChecked();
    await userEvent.keyboard('{Escape}');
    await expect.element(screen.getByRole('button', { name: '7 selected' })).toBeVisible();
    await screen.getByRole('button', { name: 'Reset to default columns' }).click();
    await expect.poll(headers).toEqual(defaults);
    await expect.element(screen.getByRole('button', { name: 'Default columns' })).toBeVisible();
  });

  it('Amount and Currency show the amount converted to the header currency, or the amount as entered with original amounts', async () => {
    installApi({
      transactions: {
        list: listStub([
          transaction(1, { original_amount: -12.5, original_currency: 'UAH', amount: -0.3, currency: 'EUR' }),
        ]),
      },
    });
    const scope = { year: 2025, currency: 'EUR', currencySymbol: '€', converted: true } as const;
    const screen = await render(<TransactionsPage scope={scope} onWrite={() => {}} />);
    const row = () => screen.getByRole('table', { name: 'Transactions' }).getByRole('row').nth(1);
    await expect.poll(() => row().element().textContent).toContain('-0.30');
    expect(row().element().textContent).toContain('EUR');
    expect(row().element().textContent).not.toContain('UAH');

    await screen.rerender(<TransactionsPage scope={{ ...scope, converted: false }} onWrite={() => {}} />);

    await expect.poll(() => row().element().textContent).toContain('-12.50');
    expect(row().element().textContent).toContain('UAH');
  });

  it('the filters are Status, Institutions, Accounts, Flow, Original Amount, Original Currency, and Bank Status', async () => {
    const list = listStub();
    installApi({ transactions: { list } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    await expect.element(panel.getByRole('group', { name: 'Bank Status' })).toBeVisible();
    const titles = [
      ...panel.element().querySelectorAll('[role="group"][aria-labelledby] > div > span:first-child'),
    ].map((span) => span.textContent);
    expect(titles).toEqual([
      'Status',
      'Institutions',
      'Accounts',
      'Flow',
      'Original Amount',
      'Original Currency',
      'Bank Status',
    ]);

    const amount = panel.getByRole('group', { name: 'Original Amount' });
    await amount.getByRole('textbox').first().fill('5');
    await amount.getByRole('textbox').last().fill('10');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ amount_range: { from: 5, to: 10 } });
  });

  /** Opens the filters of the page whose transactions have these original currencies; their Original Currency group. */
  const currencyGroup = async (codes: string[]) => {
    installApi({ transactions: { list: listStub(), originalCurrencies: () => Promise.resolve(codes) } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee')).toBeVisible();
    await screen.getByRole('button', { name: 'Filters' }).click();
    return screen.getByRole('region', { name: 'Filters' }).getByRole('group', { name: 'Original Currency' });
  };

  it('Original Currency is buttons for up to 4 currencies', async () => {
    const group = await currencyGroup(['EUR', 'USD', 'UAH', 'CZK']);

    await expect.element(group.getByRole('button', { name: 'CZK' })).toBeVisible();
    await expect.element(group.getByRole('button', { name: 'Any currency' })).not.toBeInTheDocument();
  });

  it('Original Currency is a dropdown for 5 currencies or more', async () => {
    const group = await currencyGroup(['EUR', 'USD', 'UAH', 'CZK', 'PLN']);

    await expect.element(group.getByRole('button', { name: 'Any currency' })).toBeVisible();
    await expect.element(group.getByRole('button', { name: 'CZK' })).not.toBeInTheDocument();
  });

  it('the Flow and Bank Status filters send flow and bank_status; Bank Status offers the stored statuses', async () => {
    const list = listStub();
    installApi({ transactions: { list } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    await panel.getByRole('group', { name: 'Flow' }).getByRole('button', { name: 'Money Out' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ flow: ['out'], withProposals: false });
    await panel.getByRole('group', { name: 'Bank Status' }).getByRole('combobox').click();
    await expect.element(browser.getByRole('option', { name: 'Pending' })).toBeVisible();
    expect(optionNames()).toEqual(expect.arrayContaining(['Done', 'Pending']));
    await browser.getByRole('option', { name: 'Pending' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ flow: ['out'], bank_status: ['Pending'] });
  });

  it('the filter Statement lists the imports newest first with the date and the time on the right', async () => {
    const list = listStub();
    const april = new Date(2025, 3, 2, 9, 15).getTime() / 1000;
    const march = new Date(2025, 2, 31, 18, 40).getTime() / 1000;
    installApi({
      transactions: { list },
      statementImports: {
        choices: () =>
          Promise.resolve([
            { id: 2, file_name: 'april.csv', imported_at: april },
            { id: 1, file_name: 'march.csv', imported_at: march },
          ]),
      },
    });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen
      .getByRole('region', { name: 'Filters' })
      .getByRole('group', { name: 'Statement' })
      .getByRole('combobox')
      .click();
    expect(optionNames().slice(1)).toEqual(['april.csv2025-04-0209:15', 'march.csv2025-03-3118:40']);
    await browser.getByRole('option', { name: /march\.csv/ }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ statement_import_id: [1] });
  });

  it('the filter Operation is shown only with a statement chosen', async () => {
    const list = listStub();
    installApi({
      transactions: { list },
      statementImports: {
        choices: () =>
          Promise.resolve([
            { id: 1, file_name: 'march.csv', imported_at: new Date(2026, 2, 31, 18, 40).getTime() / 1000 },
          ]),
      },
    });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee')).toBeVisible();
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    await expect.element(panel.getByRole('group', { name: 'Statement' })).toBeVisible();
    expect(panel.getByRole('group', { name: 'Operation' }).elements()).toHaveLength(0);

    await panel.getByRole('group', { name: 'Statement' }).getByRole('combobox').click();
    const option = browser.getByRole('option', { name: /march\.csv/ });
    const [date, time] = ['2026-03-31', '18:40'].map((text) =>
      option.getByText(text).element().getBoundingClientRect(),
    );
    expect(time.top).toBeGreaterThanOrEqual(date.bottom - 1);
    await option.click();
    await userEvent.keyboard('{Escape}');
    const operation = panel.getByRole('group', { name: 'Operation' });
    await operation.getByRole('button', { name: 'Changed' }).click();
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ statement_import_id: [1], operation: ['changed'] });
  });

  it('the details of a transaction show its history and the link to its statements', async () => {
    const imported = new Date(2025, 3, 2, 9, 15).getTime() / 1000;
    installApi({
      transactions: {
        relations: () => Promise.resolve([{ table: 'statement_imports', count: 2, currencies: [] }]),
      },
      transactionHistory: {
        of: () =>
          Promise.resolve([
            {
              kind: 'import' as const,
              at: imported,
              statement_import_id: 2,
              file_name: 'april.csv',
              imported_at: imported,
              operation: 'changed' as const,
              changes: [
                { field: 'original_amount' as const, before: -10, after: -12.5 },
                { field: 'bank_category' as const, before: null, after: '5411' },
              ],
            },
            {
              kind: 'import' as const,
              at: imported,
              statement_import_id: 1,
              file_name: 'march.csv',
              imported_at: imported,
              operation: 'created' as const,
              changes: [],
            },
          ]),
      },
    });
    const open = vi.fn();
    const screen = await render(<PageLinksContext value={{ open }}>{page()}</PageLinksContext>);
    await screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee').click();
    const panel = screen.getByRole('complementary', { name: 'Transaction Details' });

    const history = panel.getByRole('region', { name: 'History' });
    await expect.element(history.getByText('april.csv')).toBeVisible();
    expect(history.getByText('Changed').elements()).toHaveLength(1);
    expect(history.getByText('Created').elements()).toHaveLength(1);
    await expect.element(history.getByText('Amount: -10.00 => -12.50')).toBeVisible();
    await expect.element(history.getByText('Bank Category => 5411')).toBeVisible();
    await panel.getByRole('button', { name: '2 statements' }).click();
    expect(open).toHaveBeenCalledWith({ page: 'data/statements', filters: { transaction_id: ['1'] } });
  });

  it('the history names a record by its kind and label, with Created, Manual or Automatic, and its rules, and with its amount only when there are several', async () => {
    const at = new Date(2026, 11, 14, 18, 10).getTime() / 1000;
    const record = (id: number, label: string, original_amount: number) => ({
      table: 'expenses' as const,
      id,
      label,
      original_amount,
    });
    const created = (
      id: number,
      label: string,
      original_amount: number,
      source: 'manual' | 'auto',
      rules: string[],
    ) => ({
      kind: 'record' as const,
      at,
      operation: 'created' as const,
      record: record(id, label, original_amount),
      source,
      rules,
    });
    const of = vi.fn((id: number) =>
      Promise.resolve(
        id === 1
          ? [
              { ...created(1, 'Groceries', 40, 'manual', []), operation: 'edited' as const, source: null },
              created(1, 'Groceries', 40, 'auto', ['Groceries', 'SILPO']),
            ]
          : [created(2, 'Pharmacy', 20, 'manual', []), created(3, 'Groceries', 30, 'auto', ['Groceries'])],
      ),
    );
    installApi({
      transactions: { list: listStub([transaction(1), transaction(2, { bank_description: 'Tea' })]) },
      transactionHistory: { of },
    });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    const history = screen.getByRole('complementary', { name: 'Transaction Details' }).getByRole('region', {
      name: 'History',
    });
    const parts = () =>
      history
        .getByRole('listitem')
        .elements()
        .map((item) => [...item.querySelectorAll('[data-part]')].map((part) => part.textContent));

    await table.getByText('Coffee').click();
    await expect.element(history.getByText('Edited')).toBeVisible();
    expect(parts()).toEqual([
      ['Expense · Groceries', '2026-12-14 18:10', 'Edited'],
      ['Expense · Groceries', '2026-12-14 18:10', 'Created · Automatic · Rules: Groceries, SILPO'],
    ]);

    await userEvent.keyboard('{ArrowDown}');
    await expect.element(history.getByText('Expense · Pharmacy · 20.00')).toBeVisible();
    expect(parts()).toEqual([
      ['Expense · Pharmacy · 20.00', '2026-12-14 18:10', 'Created · Manual'],
      ['Expense · Groceries · 30.00', '2026-12-14 18:10', 'Created · Automatic · Rule: Groceries'],
    ]);
    expect(of).toHaveBeenCalledWith(2);
  });

  it('the history of a transaction stays until the history of the next one opened loads', async () => {
    const entry = (file_name: string) => ({
      kind: 'import' as const,
      at: 0,
      statement_import_id: 1,
      file_name,
      imported_at: 0,
      operation: 'created' as const,
      changes: [],
    });
    let answerTea: (entries: ReturnType<typeof entry>[]) => void = () => {};
    installApi({
      transactions: { list: listStub([transaction(1), transaction(2, { bank_description: 'Tea' })]) },
      transactionHistory: {
        of: (id: number) =>
          id === 1
            ? Promise.resolve([entry('march.csv')])
            : new Promise((resolve) => {
                answerTea = resolve;
              }),
      },
    });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    await table.getByText('Coffee').click();
    const history = screen.getByRole('complementary', { name: 'Transaction Details' }).getByRole('region', {
      name: 'History',
    });
    await expect.element(history.getByText('march.csv')).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await expect.element(history.getByText('march.csv')).toBeVisible();
    answerTea([entry('april.csv')]);
    await expect.element(history.getByText('april.csv')).toBeVisible();
    expect(history.getByText('march.csv').elements()).toHaveLength(0);
  });

  it('the totals show Money In and Money Out of the summary, and no Net', async () => {
    installApi();
    const screen = await render(page());

    await expect.element(screen.getByText('Money In', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('Money Out', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('Net', { exact: true })).not.toBeInTheDocument();
    const card = (title: string) =>
      screen.getByText(title, { exact: true }).element().closest('section, article, div[class*="min-w-80"]')
        ?.textContent ?? '';
    expect(card('Money In')).toContain('100.00');
    expect(card('Money Out')).toContain('40.00');
  });

  it('each total card shows the count of its own part of the summary', async () => {
    const count = (totalAmount: number, n: number) => ({ ...part(totalAmount), count: n });
    installApi({
      transactions: {
        list: () =>
          Promise.resolve({
            items: [transaction(1)],
            total: 1,
            totalPages: 1,
            page: 1,
            size: 10,
            summary: { in: count(100, 2), out: count(40, 3) },
          }),
      },
    });
    const screen = await render(page());

    await expect.element(screen.getByText('Money In', { exact: true })).toBeVisible();
    const card = (title: string) =>
      screen.getByText(title, { exact: true }).element().closest('section, article, div[class*="min-w-80"]')
        ?.textContent ?? '';
    expect(card('Money In')).toContain('2 records');
    expect(card('Money Out')).toContain('3 records');
  });

  it('the details panel lists only the fields that have a value', async () => {
    installApi({
      transactions: {
        list: listStub([transaction(1, { time: '09:15:00', bank_status: 'Done', bank_counterparty: 'Cafe' })]),
      },
    });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee').click();

    const panel = screen.getByRole('complementary', { name: 'Transaction Details' });
    await expect.element(panel.getByText('Institution')).toBeVisible();
    const labels = [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(labels).toEqual(
      expect.arrayContaining(['Date', 'Time', 'Institution', 'Account', 'Description', 'Bank Status', 'Counterparty']),
    );
    expect(labels).not.toContain('Transaction ID');
    expect(labels).not.toContain('Asset');
    expect(labels).not.toContain('Balance After');
  });

  it('the details list UTC Date Time only for a transaction with a time', async () => {
    installApi({
      transactions: {
        list: listStub([
          transaction(1, { time: '00:30:00', date: '2025-03-11', utc_datetime: '2025-03-10T23:30:00Z' }),
          transaction(2, { bank_description: 'Tea', date: '2025-03-10', time: '09:15:00' }),
        ]),
      },
    });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    const panel = screen.getByRole('complementary', { name: 'Transaction Details' });
    const details = () =>
      Object.fromEntries(
        [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
      );

    await table.getByText('Coffee').click();
    await expect.element(panel.getByText('Institution')).toBeVisible();
    expect(details()).toMatchObject({ Time: '00:30:00', 'UTC Date Time': '2025-03-10 23:30:00' });
    await userEvent.keyboard('{Escape}');

    await table.getByText('Tea').click();
    await expect.element(panel.getByText('Institution')).toBeVisible();
    expect(Object.keys(details())).toContain('Time');
    expect(Object.keys(details())).not.toContain('UTC Date Time');
  });

  it('a commission without its own currency shows the currency of the transaction', async () => {
    installApi({
      transactions: {
        list: listStub([
          transaction(1, { original_currency: 'UAH', bank_commission_amount: 5 }),
          transaction(2, { bank_description: 'Tea', original_currency: 'UAH' }),
        ]),
      },
    });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    const panel = screen.getByRole('complementary', { name: 'Transaction Details' });
    await table.getByText('Tea').click();
    await expect.element(panel.getByText('Institution')).toBeVisible();
    await expect.element(panel.getByText('Commission Currency')).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await table.getByText('Coffee').click();
    await expect.element(panel.getByText('Commission Currency')).toBeVisible();
    const labels = [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(panel.element().querySelectorAll('dd')[labels.indexOf('Commission Currency')].textContent).toBe('UAH');
  });

  it('the details panel lists the fields in the order of the columns, with the amount as entered only', async () => {
    installApi({
      transactions: {
        list: listStub([
          transaction(1, {
            time: '09:15:00',
            amount: -0.5,
            bank_transaction_id: 'T-1',
            bank_variable_symbol: '2026001',
            bank_constant_symbol: '0308',
            bank_specific_symbol: '77',
            bank_reference: 'R-1',
            bank_status: 'Done',
            bank_direction: 'Debit',
            bank_transaction_type: 'Payment',
            bank_counterparty: 'Cafe',
            bank_counterparty_account: 'CZ01',
            bank_original_amount: -12.5,
            bank_original_currency: 'EUR',
            bank_exchange_rate: 1,
            bank_balance_after: 100,
            bank_category: 'Food',
            bank_commission_amount: 0.2,
            bank_commission_currency: 'EUR',
            bank_commission_description: 'Card fee',
            bank_commission_type: 'SHA',
            bank_counterparty_amount: 12.5,
            bank_counterparty_currency: 'EUR',
            bank_external_commission: '0,10 EUR',
            bank_asset: 'VT',
            bank_quantity: 1,
            bank_price: 12.5,
          }),
        ]),
      },
    });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee').click();

    const panel = screen.getByRole('complementary', { name: 'Transaction Details' });
    await expect.element(panel.getByText('Institution')).toBeVisible();
    expect([...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Date',
      'Time',
      'Institution',
      'Account',
      'Transaction Type',
      'Direction',
      'Asset',
      'Quantity',
      'Price',
      'Amount',
      'Currency',
      'Bank Original Amount',
      'Bank Original Currency',
      'Exchange Rate',
      'Balance After',
      'Description',
      'Transaction ID',
      'Variable Symbol',
      'Constant Symbol',
      'Specific Symbol',
      'Reference',
      'Bank Status',
      'Bank Category',
      'Commission Amount',
      'Commission Currency',
      'Commission Type',
      'Commission Description',
      'Counterparty Amount',
      'Counterparty Currency',
      'Counterparty',
      'Counterparty Account',
      'External Commission',
    ]);
    // The amount converted to the header currency is not shown.
    await expect.element(panel.getByText('-0.50')).not.toBeInTheDocument();
  });
});

describe('Transactions page and the records of a transaction', () => {
  it('Transactions has the filter Status, and no column Status', async () => {
    const list = listStub([transaction(1, { status: 'approved', records: 1, linked_amount: -12.5 })]);
    installApi({ transactions: { list } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    await expect.element(table.getByText('Coffee')).toBeVisible();

    expect(table.getByRole('columnheader', { name: 'Status', exact: true }).elements()).toHaveLength(0);
    expect(table.getByText('Approved').elements()).toHaveLength(0);
    await screen.getByRole('button', { name: 'Default columns' }).click();
    expect(browser.getByRole('menuitemcheckbox', { name: 'Status', exact: true }).elements()).toHaveLength(0);
    await userEvent.keyboard('{Escape}');
    await screen.getByRole('button', { name: 'Filters' }).click();
    const status = screen.getByRole('region', { name: 'Filters' }).getByRole('group', { name: 'Status', exact: true });
    await status.getByRole('button', { name: 'Pending' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ status: ['pending'] });
  });

  it('Export CSV writes the columns shown, which have no Status', async () => {
    const exportRows = vi.fn((_selection: object, columns: string[]) =>
      Promise.resolve({ ok: true as const, data: [columns.map(String)] }),
    );
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/transactions.csv' } }),
    );
    installApi({ transactions: { export: exportRows }, files: { saveCsv } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(exportRows.mock.lastCall?.[1]).not.toContain('status');
  });

  it('the details show the status of the transaction next to their title, not among the values', async () => {
    installApi({ transactions: { list: listStub([transaction(1, { status: 'approved' })]) } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee').click();

    const panel = screen.getByRole('complementary', { name: 'Transaction Details' });
    const title = panel.getByRole('heading', { name: 'Transaction Details' });
    await expect.element(title).toBeVisible();
    expect(title.element().parentElement?.textContent).toContain('Approved');
    const terms = [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(terms).not.toContain('Status');
    expect(terms).toContain('Description');
  });

  it('the details of a transaction list Linked Records read only, each opening its record on its page', async () => {
    const open = vi.fn();
    installApi({
      transactionLinks: {
        records: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              status: 'approved' as const,
              amount: -12.5,
              currency: 'EUR',
              linked: -12.5,
              remainder: 0,
              records: [
                {
                  table: 'expenses' as const,
                  id: 7,
                  original_amount: 12.5,
                  adds: -12.5,
                  created_at: 0,
                  updated_at: null,
                  description: null,
                  label: 'Food',
                  splittable: true,
                },
              ],
            },
          }),
      },
    });
    const screen = await render(<PageLinksContext value={{ open }}>{page()}</PageLinksContext>);
    await screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee').click();

    const records = screen
      .getByRole('complementary', { name: 'Transaction Details' })
      .getByRole('region', { name: 'Linked Records' });
    await expect.element(records.getByText('Food')).toBeVisible();
    await expect.element(records.getByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    await expect.element(records.getByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    await records.getByRole('button', { name: /Food/ }).click();
    expect(open).toHaveBeenCalledWith({ page: 'data/expenses', filters: { transaction_id: ['1'] }, details: 7 });
  });

  it('deleting transactions with records warns with the counts per table', async () => {
    const relations = vi.fn(() =>
      Promise.resolve([
        { table: 'commissions', count: 2, currencies: [] },
        { table: 'expenses', count: 12, currencies: [] },
        { table: 'transfer_sides', count: 1, currencies: [] },
        { table: 'statement_imports', count: 1, currencies: [] },
      ]),
    );
    installApi({ transactions: { relations } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    await expect.element(table.getByText('Coffee')).toBeVisible();

    await table.getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();

    await expect
      .element(
        screen
          .getByRole('dialog', { name: 'Confirm Deletion' })
          .getByText('Also deletes 2 commissions, 12 expenses, and 1 side of a transfer.'),
      )
      .toBeVisible();
  });
});

describe('Transactions page and trades', () => {
  it('the details of a transaction list a linked investment read only', async () => {
    const open = vi.fn();
    installApi({
      transactionLinks: {
        records: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              status: 'approved' as const,
              amount: -1000,
              currency: 'USD',
              linked: -1000,
              remainder: 0,
              records: [
                {
                  table: 'investments' as const,
                  id: 7,
                  original_amount: 1000,
                  adds: -1000,
                  created_at: 0,
                  updated_at: null,
                  description: null,
                  label: 'ACME',
                  splittable: false,
                },
              ],
            },
          }),
      },
    });
    const screen = await render(<PageLinksContext value={{ open }}>{page()}</PageLinksContext>);
    await screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee').click();

    const records = screen
      .getByRole('complementary', { name: 'Transaction Details' })
      .getByRole('region', { name: 'Linked Records' });
    await expect.element(records.getByText('ACME')).toBeVisible();
    await expect.element(records.getByText('Investment', { exact: true })).toBeVisible();
    await expect.element(records.getByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    await expect.element(records.getByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    await records.getByRole('button', { name: /ACME/ }).click();
    expect(open).toHaveBeenCalledWith({ page: 'data/investments', filters: { transaction_id: ['1'] }, details: 7 });
  });

  it('deleting transactions with investments warns with their count', async () => {
    const relations = vi.fn(() =>
      Promise.resolve([
        { table: 'crypto_investments', count: 1, currencies: [] },
        { table: 'investments', count: 2, currencies: [] },
        { table: 'statement_imports', count: 1, currencies: [] },
      ]),
    );
    installApi({ transactions: { relations } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transactions' });
    await expect.element(table.getByText('Coffee')).toBeVisible();

    await table.getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();

    await expect
      .element(
        screen
          .getByRole('dialog', { name: 'Confirm Deletion' })
          .getByText('Also deletes 1 crypto investment and 2 investments.'),
      )
      .toBeVisible();
  });
});

describe('Transactions page import', () => {
  type StoredFormat = Awaited<ReturnType<Api['statementFormats']['all']>>[number];

  /** The format of the card Black of Monobank: every row is a transaction. */
  const cardFormat: StoredFormat = {
    id: 10,
    name: 'Monobank card',
    institution_id: 1,
    account: '1',
    header: ['Date', 'Amount', 'Description'],
    steps: [
      {
        name: 'Cards',
        filters: [],
        columns: { Date: 'date', Amount: 'original_amount', Description: 'bank_description' },
        fixed: {},
        sign: 'as-is',
      },
    ],
    time_zone: 'UTC',
    row_order: 'auto',
    last_used_at: null,
  };

  /** A file no format fits. */
  const otherFile = () =>
    new File(['When,Sum,Note\n2025-03-01,-5,Tea\n'], 'other.csv', {
      type: 'text/csv',
    });

  /** Opens the statement wizard with a file: it shows Format. */
  async function openWizard(screen: Awaited<ReturnType<typeof render>>, file = statementFile()) {
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import Statement' });
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);
    await expect.element(wizard.getByRole('combobox', { name: 'Format' })).toBeVisible();
    return wizard;
  }

  /** Goes from Format through Steps to Preview and imports. */
  async function importFrom(wizard: Awaited<ReturnType<typeof openWizard>>) {
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();
  }

  it('while the demo is open, the first step of the wizard says the import goes into the demo data', async () => {
    installApi({
      statementFormats: { all: () => Promise.resolve([]) },
      demo: { state: () => Promise.resolve({ open: true, welcome: false }) },
    });
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Import CSV' }).click();

    const wizard = screen.getByRole('dialog', { name: 'Import Statement' });
    await expect.element(wizard.getByText('This goes into the demo data, which Remove Demo deletes.')).toBeVisible();
  });

  it('Import opens the wizard of statements, and a file a stored format fits opens with that format found', async () => {
    installApi({ statementFormats: { all: () => Promise.resolve([cardFormat]) } });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await expect.element(wizard.getByRole('combobox', { name: 'Format' })).toHaveTextContent('Monobank card');
    await expect.element(wizard.getByText('found', { exact: true })).toBeVisible();
    await expect.element(wizard.getByText('Monobank', { exact: true })).toBeVisible();
  });

  it('Commission Amount is the commission of a step whose amount includes it, Preview shows the amounts of the service, and the import sends the flag', async () => {
    const statementAmounts = vi.fn<Api['transactions']['statementAmounts']>(() => Promise.resolve([-1000]));
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({ ok: true, data: importResult({ imported: 1 }) }),
    );
    const feeFormat: StoredFormat = {
      ...cardFormat,
      header: ['Date', 'Amount', 'Commission'],
      steps: [
        {
          ...cardFormat.steps[0],
          columns: { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' },
          amount_includes_commission: true,
        },
      ],
    };
    installApi({
      statementFormats: { all: () => Promise.resolve([feeFormat]) },
      transactions: { list: listStub(), importStatement, statementAmounts },
    });
    const screen = await render(page());
    const file = new File(['Date,Amount,Commission\n2025-03-01,-1010,10\n'], 'march.csv', { type: 'text/csv' });
    const wizard = await openWizard(screen, file);
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Edit' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await expect.element(wizard.getByRole('checkbox', { name: 'Amount includes commission' })).toBeChecked();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await expect.element(wizard.getByRole('cell', { name: '-1000', exact: true })).toBeVisible();
    expect(statementAmounts.mock.lastCall?.[0]).toMatchObject({ name: 'Cards', amount_includes_commission: true });
    await wizard.getByRole('button', { name: 'Done' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => importStatement.mock.calls.length).toBe(1);
    const [steps] = importStatement.mock.lastCall ?? [];
    expect(steps?.[0].amount_includes_commission).toBe(true);
  });

  it('the import sends the steps with the institution, the account of the file, the period, the format, and the rows of the file', async () => {
    const statementDates = vi.fn<Api['transactions']['statementDates']>(() =>
      Promise.resolve({ dateFormat: 'YYYY-MM-DD', from: '2025-03-01', to: '2025-03-04' }),
    );
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({
        ok: true,
        data: importResult({
          imported: 2,
          steps: [{ name: 'Cards', imported: 2, updated: 0, changed: 0, duplicates: 0, failed: 0 }],
        }),
      }),
    );
    installApi({
      statementFormats: { all: () => Promise.resolve([cardFormat]) },
      transactions: { list: listStub(), statementDates, importStatement },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await expect.element(wizard.getByRole('textbox', { name: 'Statement From' })).toHaveValue('2025-03-01');
    await wizard.getByRole('textbox', { name: 'Statement To' }).fill('2025-03-31');
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    const [steps, options] = importStatement.mock.lastCall ?? [];
    expect(steps).toEqual([
      {
        name: 'Cards',
        rows: [
          ['Date', 'Amount', 'Description'],
          ['2025-03-01', '-5', 'Tea'],
          ['2025-03-04', '20', 'Refund'],
        ],
        columns: { Date: 'date', Amount: 'original_amount', Description: 'bank_description' },
        positions: [1, 2],
      },
    ]);
    expect(options).toEqual({
      institution_id: 1,
      account_id: 1,
      file_name: 'march.csv',
      period: { from: '2025-03-01', to: '2025-03-31' },
      format_id: 10,
      time_zone: 'UTC',
      row_order: 'auto',
      file_rows: [
        ['Date', 'Amount', 'Description'],
        ['2025-03-01', '-5', 'Tea'],
        ['2025-03-04', '20', 'Refund'],
      ],
    });
  });

  it('the import sends the chosen time zone', async () => {
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({ ok: true, data: importResult({ imported: 2 }) }),
    );
    installApi({
      statementFormats: { all: () => Promise.resolve([cardFormat]) },
      transactions: {
        list: listStub(),
        statementDates: () => Promise.resolve({ dateFormat: 'YYYY-MM-DD', from: '2025-03-01', to: '2025-03-04' }),
        importStatement,
      },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await wizard.getByRole('combobox', { name: 'Time zone' }).click();
    await browser.getByRole('option').filter({ hasText: 'Kyiv' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    expect(importStatement.mock.lastCall?.[1]).toMatchObject({ time_zone: 'Europe/Kyiv' });
  });

  it('the import of a statement passes the row order of the wizard as row_order', async () => {
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({ ok: true, data: importResult({ imported: 2 }) }),
    );
    installApi({
      statementFormats: { all: () => Promise.resolve([{ ...cardFormat, row_order: 'newest-first' }]) },
      transactions: {
        list: listStub(),
        statementDates: () => Promise.resolve({ dateFormat: 'YYYY-MM-DD', from: '2025-03-01', to: '2025-03-04' }),
        importStatement,
      },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    expect(importStatement.mock.lastCall?.[1]).toMatchObject({ row_order: 'newest-first' });
    const [steps] = importStatement.mock.lastCall ?? [];
    expect(steps?.[0]?.positions).toBeInstanceOf(Array);
  });

  it('a step whose account no longer exists opens with its account empty, to be chosen again', async () => {
    const gone = {
      ...cardFormat,
      steps: [{ ...cardFormat.steps[0], fixed: { account_id: '99', original_currency: 'EUR' } }],
    };
    installApi({
      statementFormats: { all: () => Promise.resolve([gone]) },
      // The currency set by hand stays: its control lists the currencies.
      currencies: {
        list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 0, defaultCount: 0 }),
      },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('table', { name: 'Steps' }).getByRole('button', { name: 'Edit' }).click();
    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Account', exact: true }))
      .toHaveTextContent('Do not import');
    await expect.element(wizard.getByRole('group', { name: 'Value for Currency' })).toBeVisible();
  });

  it('a format with a card opens with its card, and the import sends it', async () => {
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({ ok: true, data: importResult({ imported: 2 }) }),
    );
    installApi({
      statementFormats: { all: () => Promise.resolve([{ ...cardFormat, card: '3' }]) },
      transactions: { list: listStub(), statementDates: () => Promise.resolve(null), importStatement },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await expect
      .poll(() => wizard.getByRole('combobox', { name: 'Card' }).element().textContent)
      .toBe('Black EUR •• 0411');
    await importFrom(wizard);
    await expect.poll(() => importStatement.mock.lastCall?.[1]).toMatchObject({ account_id: 1, card_id: 3 });
  });

  it('Save format on Result stores the card picked on Format', async () => {
    const create = vi.fn<Api['statementFormats']['create']>((format) =>
      Promise.resolve({
        ok: true,
        data: { ...format, id: 11, time_zone: 'UTC', row_order: 'auto', last_used_at: null },
      }),
    );
    installApi({
      statementFormats: { all: () => Promise.resolve([{ ...cardFormat, account: undefined }]), create },
      transactions: {
        list: listStub(),
        statementDates: () => Promise.resolve(null),
        importStatement: () =>
          Promise.resolve({
            ok: true,
            data: importResult({
              imported: 2,
              steps: [{ name: 'Cards', imported: 2, updated: 0, changed: 0, duplicates: 0, failed: 0 }],
            }),
          }),
      },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await wizard.getByRole('combobox', { name: 'Card' }).click();
    await browser.getByRole('option', { name: 'Visa •• 4410' }).click();
    await importFrom(wizard);
    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    await wizard.getByRole('button', { name: 'Save as new' }).click();
    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ account: '2', card: '2' });
  });

  describe('what the rules with auto approval did', () => {
    const counts: UndoApprovalCounts = {
      undone: 16,
      restored: 2,
      linked: 0,
      edited: 0,
      recategorized: 0,
      replaced: 0,
      kept: 0,
      manual: 0,
      records: [{ table: 'expenses', count: 14, currencies: [] }],
    };
    const all = { approved: 14, ignored: 2, failed: 1, approval_id: 5 };

    /** Imports a statement whose automatic approvals the backend answers so, and waits for Result. */
    async function importedWith(
      auto_approved: StatementImportResult['auto_approved'],
      approvals: ApiStubs['approvals'] = {},
      more: Partial<StatementImportResult> = {},
    ) {
      const list = listStub();
      installApi({
        statementFormats: { all: () => Promise.resolve([cardFormat]) },
        transactions: {
          list,
          statementDates: () => Promise.resolve(null),
          importStatement: () =>
            Promise.resolve({ ok: true, data: importResult({ imported: 120, auto_approved, ...more }) }),
        },
        approvals: { undoCounts: () => Promise.resolve(counts), ...approvals },
      });
      const screen = await render(page());
      const wizard = await openWizard(screen);
      await importFrom(wizard);
      await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
      /** The lines of the result. */
      const lines = () =>
        [...wizard.getByRole('status').element().querySelectorAll('p')].slice(1).map((line) => line.textContent);
      return { screen, wizard, lines, list };
    }

    it('the result of an import says how many approved transactions moved to Pending, changed by the bank, and nothing when none did', async () => {
      const many = await importedWith(null, {}, { reviewed: 12 });
      expect(many.lines()).toEqual([
        'Successfully imported 120 records',
        '12 approved transactions moved to Pending: changed by the bank',
      ]);
      await many.screen.unmount();

      const one = await importedWith(null, {}, { reviewed: 1 });
      expect(one.lines()).toContain('1 approved transaction moved to Pending: changed by the bank');
      await one.screen.unmount();

      const none = await importedWith(null, {}, { reviewed: 0 });
      expect(none.lines()).toEqual(['Successfully imported 120 records']);
    });

    it('the result names the records approved, ignored, and not approved automatically, each only above 0, and none of them when nothing was', async () => {
      const every = await importedWith(all);
      expect(every.lines()).toEqual([
        'Successfully imported 120 records',
        '14 records approved automatically',
        '2 records ignored automatically',
        '1 record could not be approved automatically',
      ]);
      await every.screen.unmount();

      const some = await importedWith({ approved: 1, ignored: 0, failed: 0, approval_id: 5 });
      expect(some.lines()).toEqual(['Successfully imported 120 records', '1 record approved automatically']);
      await some.screen.unmount();

      const none = await importedWith(null);
      expect(none.lines()).toEqual(['Successfully imported 120 records']);
      await expect.element(none.wizard.getByRole('button', { name: 'Undo Approvals' })).not.toBeInTheDocument();
    });

    it('Undo Approvals asks with what it does, undoes the approval of the import, and the result says 16 approvals undone', async () => {
      const undoCounts = vi.fn<Api['approvals']['undoCounts']>(() => Promise.resolve(counts));
      const undo = vi.fn<Api['approvals']['undo']>(() =>
        Promise.resolve({ ok: true, data: { ...counts, status: 'pending' } }),
      );
      const { screen, wizard, lines, list } = await importedWith(all, { undoCounts, undo });
      const loads = list.mock.calls.length;

      await wizard.getByRole('button', { name: 'Undo Approvals' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Undo 16 approvals?' });
      await expect.element(dialog.getByText('Deletes 14 expenses.')).toBeVisible();
      await expect.element(dialog.getByText('Restores 2 ignored transactions.')).toBeVisible();
      expect(undo).not.toHaveBeenCalled();
      await dialog.getByRole('button', { name: 'Undo' }).click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(undoCounts).toHaveBeenCalledWith({ approval_id: [5] });
      expect(undo).toHaveBeenCalledWith({ approval_id: [5] });
      expect(lines()).toEqual(['Successfully imported 120 records', '16 approvals undone']);
      await expect.element(wizard.getByRole('button', { name: 'Undo Approvals' })).not.toBeInTheDocument();
      // The table behind the wizard shows the transactions as they are now.
      await expect.poll(() => list.mock.calls.length).toBeGreaterThan(loads);
    });

    it('a refused undo keeps its dialog open with the reason, and Cancel undoes nothing', async () => {
      const undo = vi.fn<Api['approvals']['undo']>(() =>
        Promise.resolve({ ok: false, issues: [{ message: 'The expense cannot be deleted' }] }),
      );
      const { screen, wizard, lines } = await importedWith(all, { undo });

      await wizard.getByRole('button', { name: 'Undo Approvals' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Undo 16 approvals?' });
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect.element(dialog).not.toBeInTheDocument();
      expect(undo).not.toHaveBeenCalled();

      await wizard.getByRole('button', { name: 'Undo Approvals' }).click();
      await dialog.getByRole('button', { name: 'Undo' }).click();
      await expect.element(dialog.getByText('The expense cannot be deleted')).toBeVisible();

      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect.element(dialog).not.toBeInTheDocument();
      expect(lines()).toContain('14 records approved automatically');
    });

    it('the result has no Undo Approvals when every approval was refused', async () => {
      const { wizard, lines } = await importedWith({ approved: 0, ignored: 0, failed: 2, approval_id: null });

      expect(lines()).toEqual(['Successfully imported 120 records', '2 records could not be approved automatically']);
      await expect.element(wizard.getByRole('button', { name: 'Undo Approvals' })).not.toBeInTheDocument();
    });
  });

  it('Format has Account and Card side by side, without the institution in their options', async () => {
    installApi({ statementFormats: { all: () => Promise.resolve([]) }, cards: { choices: cardChoices } });
    const screen = await render(page());
    const wizard = await openWizard(screen, otherFile());
    await wizard.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Monobank' }).click();
    const account = wizard.getByRole('combobox', { name: 'Account' });
    const card = wizard.getByRole('combobox', { name: 'Card' });
    // One row: the two fields stand at the same height, Account first.
    expect(account.element().getBoundingClientRect().top).toBe(card.element().getBoundingClientRect().top);
    expect(account.element().getBoundingClientRect().left).toBeLessThan(card.element().getBoundingClientRect().left);
    await account.click();
    expect(optionNames().map((name) => name?.replace(/\s+/g, ' '))).toEqual([
      'From the rows',
      'Black EUR 26••••1234',
      'White 26••••5678',
    ]);
    await userEvent.keyboard('{Escape}');
    await card.click();
    expect(optionNames()).toEqual(['No card', 'Black EUR •• 0727', 'Visa •• 4410', 'Black EUR •• 0411Closed']);
  });

  it('Map offers Card Number in the section Account', async () => {
    installApi({ statementFormats: { all: () => Promise.resolve([]) }, cards: { choices: cardChoices } });
    const screen = await render(page());
    const wizard = await openWizard(screen, otherFile());
    await wizard.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Monobank' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Add step' }).click();
    const section = wizard.getByRole('region', { name: 'Account' });
    await expect.element(section).toBeVisible();
    const fields = [...section.element().querySelectorAll('li > div:first-child > span:first-child')].map((span) =>
      span.textContent?.replace(/ \*$/, ''),
    );
    expect(fields).toEqual(['Account', 'Account Number', 'Card Number']);
  });

  const CASH: [number, string, 'cash'] = [0, 'Cash', 'cash'];
  const XTB: [number, string, 'broker'] = [3, 'XTB', 'broker'];
  const BINANCE: [number, string, 'exchange'] = [4, 'Binance', 'exchange'];

  /** The accounts as the service sorts them: Cash first, then by the institution. */
  const everyAccount = () =>
    Promise.resolve([
      account(7, CASH, 'Wallet'),
      account(9, BINANCE, 'Main'),
      account(1, MONO, 'Black', { account_number: '26201234', currency: 'EUR' }),
      account(2, MONO, 'White', { account_number: '26205678' }),
      account(3, PRIVAT, 'Gold'),
      account(8, XTB, 'Trading'),
    ]);

  /** The card format with two steps more: one that sets an own account, and one that sets an account of Binance. */
  const bothSides: StoredFormat = {
    ...cardFormat,
    steps: [
      cardFormat.steps[0],
      { ...cardFormat.steps[0], name: 'Savings', fixed: { account_id: '2' } },
      { ...cardFormat.steps[0], name: 'P2P to exchange', fixed: { account_id: '9' }, sign: 'invert' },
    ],
  };

  /** Opens the wizard with the accounts of every kind of institution, and a format of these steps found. */
  async function openWithSides(stubs: ApiStubs = {}) {
    installApi({
      accounts: { choices: everyAccount },
      institutions: {
        choices: () => Promise.resolve([CASH, BINANCE, MONO, PRIVAT, XTB].map((each) => institution(each))),
      },
      statementFormats: { all: () => Promise.resolve([bothSides]) },
      ...stubs,
    });
    const screen = await render(page());
    return openWizard(screen);
  }

  /** The row of a step in the list of steps. */
  const stepRow = (wizard: Awaited<ReturnType<typeof openWizard>>, name: string) =>
    wizard.getByRole('table', { name: 'Steps' }).getByRole('row').filter({ hasText: name });

  it('Set a value of Account in a step lists the accounts of the institution first, then those of Cash and of the crypto exchanges, and none of another bank or broker', async () => {
    const wizard = await openWithSides();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await stepRow(wizard, 'P2P to exchange').getByRole('button', { name: 'Edit' }).click();
    const chooser = wizard.getByRole('group', { name: 'Value for Account' }).getByRole('combobox');
    await expect.element(chooser).toHaveTextContent('Binance - Main');
    await chooser.click();
    expect(optionNames().map((name) => name?.replace(/\s+/g, ' '))).toEqual([
      'Monobank - Black EUR 26••••1234',
      'Monobank - White 26••••5678',
      'Cash - Wallet',
      'Binance - Main',
    ]);
  });

  it('Account of the file lists only the accounts of the institution', async () => {
    const wizard = await openWithSides({ statementFormats: { all: () => Promise.resolve([cardFormat]) } });
    await wizard.getByRole('combobox', { name: 'Account' }).click();
    expect(optionNames().map((name) => name?.replace(/\s+/g, ' '))).toEqual([
      'From the rows',
      'Black EUR 26••••1234',
      'White 26••••5678',
    ]);
  });

  it('another institution on Format keeps an account of Cash or of an exchange set by a step, and empties one of the institution left', async () => {
    const wizard = await openWithSides({ statementFormats: { all: () => Promise.resolve([]) } });
    const pick = async (chooser: Locator, option: string) => {
      await chooser.click();
      await browser.getByRole('option', { name: option }).click();
    };
    const value = wizard.getByRole('group', { name: 'Value for Account' }).getByRole('combobox');
    const addStep = async (name: string, option: string) => {
      await wizard.getByRole('button', { name: 'Add step' }).click();
      await wizard.getByRole('textbox', { name: 'Step name' }).fill(name);
      await pick(wizard.getByRole('combobox', { name: 'Column for Account', exact: true }), 'Set a value');
      await pick(value, option);
      await wizard.getByRole('button', { name: 'Next' }).click();
      await wizard.getByRole('button', { name: 'Next' }).click();
      await wizard.getByRole('button', { name: 'Done' }).click();
    };
    await pick(wizard.getByRole('combobox', { name: 'Institution' }), 'Monobank');
    await wizard.getByRole('button', { name: 'Next' }).click();
    await addStep('Savings', 'Monobank - White 26••••5678');
    await addStep('P2P to exchange', 'Binance - Main');
    await wizard.getByRole('button', { name: 'Back' }).click();
    await pick(wizard.getByRole('combobox', { name: 'Institution' }), 'Privatbank');
    await wizard.getByRole('button', { name: 'Next' }).click();

    await stepRow(wizard, 'P2P to exchange').getByRole('button', { name: 'Edit' }).click();
    await expect.element(value).toHaveTextContent('Binance - Main');
    await wizard.getByRole('button', { name: 'Back' }).click();
    await stepRow(wizard, 'Savings').getByRole('button', { name: 'Edit' }).click();
    await expect.element(value).toHaveTextContent('Select account...');
  });

  it('a commission of a step on Cash or an exchange starts as paid by the other side, one of an own account by this account, and the service gets it', async () => {
    const statementAmounts = vi.fn<Api['transactions']['statementAmounts']>(() => Promise.resolve([1000]));
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({ ok: true, data: importResult({ imported: 1 }) }),
    );
    const columns = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };
    const format: StoredFormat = {
      ...bothSides,
      header: Object.keys(columns),
      steps: bothSides.steps.map((step) => ({ ...step, columns })),
    };
    installApi({
      accounts: { choices: everyAccount },
      institutions: { choices: () => Promise.resolve([CASH, BINANCE, MONO].map((each) => institution(each))) },
      statementFormats: { all: () => Promise.resolve([format]) },
      transactions: { list: listStub(), importStatement, statementAmounts },
    });
    const screen = await render(page());
    const file = new File(['Date,Amount,Commission\n2025-03-01,-1010,10\n'], 'march.csv', { type: 'text/csv' });
    const wizard = await openWizard(screen, file);
    const next = () => wizard.getByRole('button', { name: 'Next' }).click();
    await next();
    for (const [name, payer] of [
      ['Savings', 'This account'],
      ['P2P to exchange', 'The other side'],
    ]) {
      await stepRow(wizard, name).getByRole('button', { name: 'Edit' }).click();
      await next();
      await wizard.getByRole('checkbox', { name: 'Amount includes commission' }).click();
      await expect.element(wizard.getByRole('radio', { name: payer })).toBeChecked();
      await next();
      await wizard.getByRole('button', { name: 'Done' }).click();
    }
    expect(statementAmounts.mock.lastCall?.[0]).toMatchObject({ commission_paid_by: 'other-side' });
    await next();
    await wizard.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => importStatement.mock.calls.length).toBe(1);
    const [steps] = importStatement.mock.lastCall ?? [];
    expect(steps?.map((step) => [step.amount_includes_commission, step.commission_paid_by])).toEqual([
      [undefined, undefined],
      [true, undefined],
      [true, 'other-side'],
    ]);
  });

  it('the list of steps names an account of another institution with its institution', async () => {
    const wizard = await openWithSides();
    await wizard.getByRole('button', { name: 'Next' }).click();
    const named = (step: string, account: string) =>
      expect.element(stepRow(wizard, step).getByText(account, { exact: true })).toBeVisible();
    await named('P2P to exchange', 'Binance - Main');
    await named('Savings', 'White 26••••5678');
  });

  it('a picked card sets Account to its account, and another account or From the rows clears the card', async () => {
    installApi({ statementFormats: { all: () => Promise.resolve([]) } });
    const screen = await render(page());
    const wizard = await openWizard(screen, otherFile());
    await wizard.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Monobank' }).click();
    const account = wizard.getByRole('combobox', { name: 'Account' });
    const card = wizard.getByRole('combobox', { name: 'Card' });

    await card.click();
    await browser.getByRole('option', { name: 'Visa •• 4410' }).click();
    await expect.poll(() => account.element().textContent).toBe('White 26••••5678');
    await expect.poll(() => card.element().textContent).toBe('Visa •• 4410');
    // With an account chosen, Card lists its cards.
    await card.click();
    expect(optionNames()).toEqual(['No card', 'Visa •• 4410']);
    await userEvent.keyboard('{Escape}');

    await account.click();
    await browser.getByRole('option', { name: /Black/ }).click();
    await expect.poll(() => card.element().textContent).toBe('Select card...');
    await card.click();
    await browser.getByRole('option', { name: 'Black EUR •• 0727' }).click();
    await account.click();
    await browser.getByRole('option', { name: 'From the rows' }).click();
    await expect.poll(() => card.element().textContent).toBe('Select card...');

    await card.click();
    await browser.getByRole('option', { name: /0411/ }).click();
    await expect.poll(() => account.element().textContent).toBe('Black EUR 26••••1234');
  });

  it('No card clears the card and keeps the account, and another institution shows no card', async () => {
    installApi({ statementFormats: { all: () => Promise.resolve([]) } });
    const screen = await render(page());
    const wizard = await openWizard(screen, otherFile());
    await wizard.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Monobank' }).click();
    const account = wizard.getByRole('combobox', { name: 'Account' });
    const card = wizard.getByRole('combobox', { name: 'Card' });

    await card.click();
    await browser.getByRole('option', { name: 'Visa •• 4410' }).click();
    await card.click();
    expect(optionNames()).toEqual(['No card', 'Visa •• 4410']);
    await browser.getByRole('option', { name: 'No card' }).click();
    await expect.poll(() => card.element().textContent).toBe('Select card...');
    await expect.poll(() => account.element().textContent).toBe('White 26••••5678');

    await card.click();
    await browser.getByRole('option', { name: 'Visa •• 4410' }).click();
    await wizard.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Privatbank' }).click();
    await expect.poll(() => card.element().hasAttribute('data-placeholder')).toBe(true);
    await expect.poll(() => card.element().textContent).toBe('Select card...');
  });

  it('Save format on Result stores the format, and the next file finds it', async () => {
    const stored: StoredFormat[] = [];
    const create = vi.fn<Api['statementFormats']['create']>((format) => {
      const saved = {
        ...format,
        id: 11,
        time_zone: format.time_zone ?? 'UTC',
        row_order: format.row_order ?? 'auto',
        last_used_at: null,
      };
      stored.push(saved);
      return Promise.resolve({ ok: true, data: saved });
    });
    installApi({
      statementFormats: { all: () => Promise.resolve([...stored]), create },
      transactions: {
        list: listStub(),
        statementDates: () => Promise.resolve(null),
        importStatement: () =>
          Promise.resolve({
            ok: true,
            data: importResult({
              imported: 1,
              steps: [{ name: 'Transactions', imported: 1, updated: 0, changed: 0, duplicates: 0, failed: 0 }],
            }),
          }),
      },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen, otherFile());
    await wizard.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Monobank' }).click();
    await wizard.getByRole('combobox', { name: 'Account' }).click();
    await browser.getByRole('option', { name: /Black/ }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Add step' }).click();
    for (const [field, column] of [
      ['Date', 'When'],
      ['Amount', 'Sum'],
    ]) {
      await wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }).click();
      await browser.getByRole('option', { name: column, exact: true }).click();
    }
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Done' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();
    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    await wizard.getByRole('textbox', { name: 'Format name' }).fill('Monobank other');
    await wizard.getByRole('button', { name: 'Save format' }).click();
    await expect.element(wizard.getByText('Format "Monobank other" saved')).toBeVisible();
    expect(create.mock.lastCall?.[0]).toMatchObject({
      name: 'Monobank other',
      institution_id: 1,
      account: '1',
      header: ['When', 'Sum', 'Note'],
      steps: [{ name: 'Transactions', columns: { When: 'date', Sum: 'original_amount' } }],
    });
    await wizard.getByRole('button', { name: 'Close' }).last().click();

    const again = await openWizard(screen, otherFile());
    await expect.element(again.getByRole('combobox', { name: 'Format' })).toHaveTextContent('Monobank other');
  });

  it('Update on Result replaces the applied format', async () => {
    const update = vi.fn<Api['statementFormats']['update']>((id, format) =>
      Promise.resolve({
        ok: true,
        data: {
          ...format,
          id,
          time_zone: format.time_zone ?? 'UTC',
          row_order: format.row_order ?? 'auto',
          last_used_at: 1,
        },
      }),
    );
    installApi({
      statementFormats: { all: () => Promise.resolve([cardFormat]), update },
      transactions: {
        list: listStub(),
        statementDates: () => Promise.resolve(null),
        importStatement: () =>
          Promise.resolve({
            ok: true,
            data: importResult({
              imported: 2,
              steps: [{ name: 'Cards', imported: 2, updated: 0, changed: 0, duplicates: 0, failed: 0 }],
            }),
          }),
      },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await wizard.getByRole('combobox', { name: 'Account' }).click();
    await browser.getByRole('option', { name: /White/ }).click();
    await importFrom(wizard);
    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    await wizard.getByRole('button', { name: 'Update' }).click();
    await expect.element(wizard.getByText('Format "Monobank card" updated')).toBeVisible();
    expect(update.mock.lastCall).toEqual([10, expect.objectContaining({ name: 'Monobank card', account: '2' })]);
  });

  it('Save format on Result stores the time zone, and Update replaces it', async () => {
    const create = vi.fn<Api['statementFormats']['create']>((format) =>
      Promise.resolve({
        ok: true,
        data: {
          ...format,
          id: 11,
          time_zone: format.time_zone ?? 'UTC',
          row_order: format.row_order ?? 'auto',
          last_used_at: null,
        },
      }),
    );
    const update = vi.fn<Api['statementFormats']['update']>((id, format) =>
      Promise.resolve({
        ok: true,
        data: {
          ...format,
          id,
          time_zone: format.time_zone ?? 'UTC',
          row_order: format.row_order ?? 'auto',
          last_used_at: 1,
        },
      }),
    );
    installApi({
      statementFormats: { all: () => Promise.resolve([cardFormat]), create, update },
      transactions: {
        list: listStub(),
        statementDates: () => Promise.resolve(null),
        importStatement: () =>
          Promise.resolve({
            ok: true,
            data: importResult({
              imported: 2,
              steps: [{ name: 'Cards', imported: 2, updated: 0, changed: 0, duplicates: 0, failed: 0 }],
            }),
          }),
      },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    // Only the zone of the format applied changes: Update and Save as new are offered.
    const changeZone = async (dialog: typeof wizard) => {
      await dialog.getByRole('combobox', { name: 'Time zone' }).click();
      await browser.getByRole('option').filter({ hasText: 'Kyiv' }).click();
      await importFrom(dialog);
      await expect.element(await shown(dialog.getByText('Import Successful!'))).toBeVisible();
    };
    await changeZone(wizard);
    await wizard.getByRole('button', { name: 'Update' }).click();
    await expect.element(wizard.getByText('Format "Monobank card" updated')).toBeVisible();
    expect(update.mock.lastCall).toEqual([10, expect.objectContaining({ time_zone: 'Europe/Kyiv' })]);
    await wizard.getByRole('button', { name: 'Close' }).last().click();

    const again = await openWizard(screen);
    await changeZone(again);
    await again.getByRole('button', { name: 'Save as new' }).click();
    await expect.element(again.getByText(/saved$/)).toBeVisible();
    expect(create.mock.lastCall?.[0]).toMatchObject({ time_zone: 'Europe/Kyiv' });
  });

  it('the question about unknown account numbers is gone, and Result has no accounts created', async () => {
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({
        ok: true,
        data: importResult({
          imported: 1,
          failed: 1,
          failedRows: [
            ['Card', 'Error'],
            ['**** 7777', 'Card "**** 7777" not found'],
          ],
          steps: [{ name: 'Cards', imported: 1, updated: 0, changed: 0, duplicates: 0, failed: 1 }],
        }),
      }),
    );
    installApi({
      statementFormats: { all: () => Promise.resolve([{ ...cardFormat, account: undefined }]) },
      transactions: { list: listStub(), statementDates: () => Promise.resolve(null), importStatement },
    });
    const screen = await render(page());
    const wizard = await openWizard(screen);
    await wizard.getByRole('combobox', { name: 'Account' }).click();
    await browser.getByRole('option', { name: /Black/ }).click();
    await importFrom(wizard);
    await expect.element(await shown(wizard.getByText('Import Completed with Errors!'))).toBeVisible();
    expect(importStatement).toHaveBeenCalledTimes(1);
    expect(importStatement.mock.lastCall?.[1]).not.toHaveProperty('unknownAccounts');
    expect(wizard.getByText(/match no account/).elements()).toHaveLength(0);
    expect(wizard.getByText(/accounts? created/).elements()).toHaveLength(0);
  });
});
