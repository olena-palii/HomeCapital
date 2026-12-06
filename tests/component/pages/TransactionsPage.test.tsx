import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { StatementImportResult } from '@services';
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
  account_id: 1,
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  account_name: 'Black',
  account_type: 'card',
  last_four: '1234',
  account_currency: 'EUR',
  account_status: 'active',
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
  type: 'account',
  last_four: null,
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
    account(1, MONO, 'Black', { type: 'card', last_four: '1234', currency: 'EUR' }),
    account(2, MONO, 'White', { last_four: '5678' }),
    account(3, PRIVAT, 'Gold'),
  ]);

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

const IBKR: [number, string, 'broker'] = [3, 'IBKR', 'broker'];
const BINANCE: [number, string, 'exchange'] = [4, 'Binance', 'exchange'];

/** The institutions of every kind: two banks, a broker, and a crypto exchange with two accounts. */
const everyKind = (): ApiStubs => ({
  institutions: {
    choices: () => Promise.resolve([MONO, PRIVAT, IBKR, BINANCE].map((each) => institution(each))),
  },
  accounts: {
    choices: () =>
      Promise.resolve([
        account(1, MONO, 'Black', { type: 'card', last_four: '1234', currency: 'EUR' }),
        account(5, IBKR, 'Margin'),
        account(6, BINANCE, 'Spot'),
        account(7, BINANCE, 'Fiat'),
      ]),
  },
});

/** The names of the fields of a section of Map, in order. */
const sectionFields = (wizard: ReturnType<Awaited<ReturnType<typeof render>>['getByRole']>, name: string) =>
  [...wizard.getByRole('region', { name }).element().querySelectorAll('li > div > span:first-child')].map((span) =>
    span.textContent?.replace(/ \*$/, ''),
  );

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
  accountsCreated: 0,
  statement_import_id: 1,
  ...counts,
});

/** Sets `window.api` with one transaction, the accounts and institutions, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    currencies: { defaultCodes: () => Promise.resolve(['EUR']), ...stubs.currencies },
    accounts: { choices: accountChoices, ...stubs.accounts },
    institutions: { choices: () => Promise.resolve([institution(MONO), institution(PRIVAT)]), ...stubs.institutions },
    transactions: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve(['EUR']),
      options: (column: string) => Promise.resolve(column === 'bank_status' ? ['Done', 'Pending'] : ['1']),
      relations: () => Promise.resolve([]),
      history: () => Promise.resolve([]),
      ...stubs.transactions,
    },
    statementImports: { choices: () => Promise.resolve([]), ...stubs.statementImports },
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

/** Opens the import wizard on Map with the statement file. */
async function openImport(screen: Awaited<ReturnType<typeof render>>) {
  await screen.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
  await userEvent.upload(wizard.getByLabelText('CSV file'), statementFile());
  return wizard;
}

/** Sets a value by hand for a field of the wizard and returns the group of its control. */
async function setValue(wizard: ReturnType<Awaited<ReturnType<typeof render>>['getByRole']>, field: string) {
  await wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }).click();
  await browser.getByRole('option', { name: 'Set a value' }).click();
  return wizard.getByRole('group', { name: `Value for ${field}` });
}

/** Sets the institution Monobank and its account Black on Map. */
async function setMonobankBlack(wizard: ReturnType<Awaited<ReturnType<typeof render>>['getByRole']>) {
  const institutionValue = await setValue(wizard, 'Institution');
  await institutionValue.getByRole('combobox', { name: 'Institution' }).click();
  await browser.getByRole('option', { name: 'Monobank' }).click();
  const accountValue = await setValue(wizard, 'Account');
  await accountValue.getByRole('combobox', { name: 'Account' }).click();
  await browser.getByRole('option', { name: /Black/ }).click();
}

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
    for (const name of ['Status', 'Bank Category', 'Balance After', 'Bank Original Amount', 'Asset', 'Direction'])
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
        'Status',
        'Bank Category',
      ]);
    await expect.element(table.getByText('Done')).toBeVisible();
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
    await expect.poll(headers).toEqual([...defaults, 'Status']);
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

  it('the filters are Institutions, Account Type, Accounts, Flow, Original Amount, Original Currency, and Status', async () => {
    const list = listStub();
    installApi({ transactions: { list } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    await expect.element(panel.getByRole('group', { name: 'Status' })).toBeVisible();
    const titles = [
      ...panel.element().querySelectorAll('[role="group"][aria-labelledby] > div > span:first-child'),
    ].map((span) => span.textContent);
    expect(titles).toEqual([
      'Institutions',
      'Account Type',
      'Accounts',
      'Flow',
      'Original Amount',
      'Original Currency',
      'Status',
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

  it('the Flow and Status filters send flow and bank_status; Status offers the stored statuses', async () => {
    const list = listStub();
    installApi({ transactions: { list } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Transactions' }).getByText('Coffee')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    await panel.getByRole('group', { name: 'Flow' }).getByRole('button', { name: 'Money Out' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ flow: ['out'] });
    await panel.getByRole('group', { name: 'Status' }).getByRole('combobox').click();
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
        history: () =>
          Promise.resolve([
            {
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

  it('the history of a transaction stays until the history of the next one opened loads', async () => {
    const entry = (file_name: string) => ({
      statement_import_id: 1,
      file_name,
      imported_at: 0,
      operation: 'created' as const,
      changes: [],
    });
    let answerTea: (entries: ReturnType<typeof entry>[]) => void = () => {};
    installApi({
      transactions: {
        list: listStub([transaction(1), transaction(2, { bank_description: 'Tea' })]),
        history: (id: number) =>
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
      expect.arrayContaining(['Date', 'Time', 'Institution', 'Account', 'Description', 'Status', 'Counterparty']),
    );
    expect(labels).not.toContain('Transaction ID');
    expect(labels).not.toContain('Asset');
    expect(labels).not.toContain('Balance After');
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
      'Status',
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

describe('Transactions page import', () => {
  it('asks for the institution set by hand, then offers its accounts or a column of numbers, and needs one of them', async () => {
    installApi();
    const screen = await render(page());
    const wizard = await openImport(screen);

    await wizard.getByRole('combobox', { name: 'Column for Institution', exact: true }).click();
    expect(optionNames()).toEqual(['Do not import', 'Set a value']);
    await browser.getByRole('option', { name: 'Do not import' }).click();
    await expect.element(wizard.getByText('Please map account through Account or Account Number')).toBeVisible();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await expect.element(wizard.getByText('Map transaction fields to CSV columns')).toBeVisible();

    const institutionValue = await setValue(wizard, 'Institution');
    await institutionValue.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Monobank' }).click();
    const accountValue = await setValue(wizard, 'Account');
    await accountValue.getByRole('combobox', { name: 'Account' }).click();
    expect(optionNames().map((name) => name?.replace(/\s+/g, ' '))).toEqual([
      expect.stringContaining('Black'),
      expect.stringContaining('White'),
    ]);
    await browser.getByRole('option', { name: /Black/ }).click();
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();

    await wizard.getByRole('combobox', { name: 'Column for Account Number', exact: true }).click();
    expect(optionNames()).toEqual(expect.arrayContaining(['Date', 'Amount', 'Description']));
    await userEvent.keyboard('{Escape}');
  });

  it('fills the period from statementDates and imports with the institution, the account, the file name, and the period', async () => {
    const statementDates = vi.fn<Api['transactions']['statementDates']>(() =>
      Promise.resolve({ dateFormat: 'YYYY-MM-DD', from: '2025-03-01', to: '2025-03-04' }),
    );
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({ ok: true as const, data: importResult({ imported: 2, updated: 1 }) }),
    );
    installApi({ transactions: { list: listStub(), statementDates, importStatement } });
    const screen = await render(page());
    const wizard = await openImport(screen);
    await setMonobankBlack(wizard);
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();

    await expect.element(wizard.getByRole('textbox', { name: 'Statement From' })).toHaveValue('2025-03-01');
    await expect.element(wizard.getByRole('textbox', { name: 'Statement To' })).toHaveValue('2025-03-04');
    expect(statementDates.mock.lastCall?.[0][0]).toEqual(['Date', 'Amount', 'Description']);
    await wizard.getByRole('textbox', { name: 'Statement From' }).fill('2025-03-01');
    await wizard.getByRole('textbox', { name: 'Statement To' }).fill('2025-03-31');
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    const [rows, options] = importStatement.mock.lastCall ?? [];
    expect(rows?.[0]).toEqual(['Date', 'Amount', 'Description']);
    expect(options).toMatchObject({
      institution_id: 1,
      account_id: 1,
      file_name: 'march.csv',
      period: { from: '2025-03-01', to: '2025-03-31' },
      columns: { Date: 'date', Amount: 'original_amount', Description: 'bank_description' },
    });
    await expect.element(wizard.getByText('1 record updated')).toBeVisible();
  });

  it('unknown account numbers ask to create accounts, naming five of them and the count of the rest', async () => {
    const values = ['**** 1111', '**** 2222', '**** 3333', '**** 4444', '**** 5555', '**** 6666', '**** 7777'];
    const importStatement = vi.fn<Api['transactions']['importStatement']>((_rows, options) =>
      Promise.resolve({
        ok: true as const,
        data:
          options.unknownAccounts === 'create'
            ? importResult({ imported: 7, accountsCreated: 7 })
            : importResult({ unknownAccounts: { column: 'Card', values } }),
      }),
    );
    installApi({
      transactions: {
        list: listStub(),
        statementDates: () => Promise.resolve(null),
        importStatement,
      },
    });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(
      wizard.getByLabelText('CSV file'),
      new File(['Date,Card,Amount\n2025-03-01,**** 1111,-5\n'], 'cards.csv', { type: 'text/csv' }),
    );
    const institutionValue = await setValue(wizard, 'Institution');
    await institutionValue.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Monobank' }).click();
    await wizard.getByRole('combobox', { name: 'Column for Account Number', exact: true }).click();
    await browser.getByRole('option', { name: 'Card' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('7 account numbers match no account'))).toBeVisible();
    await expect
      .element(wizard.getByText('Card: **** 1111, **** 2222, **** 3333, **** 4444, **** 5555, ... and 2 more'))
      .toBeVisible();
    await wizard.getByRole('button', { name: 'Create accounts' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    await expect.element(wizard.getByText('7 accounts created')).toBeVisible();
    expect(importStatement.mock.lastCall?.[1]).toMatchObject({ unknownAccounts: 'create', institution_id: 1 });
  });

  it('maps no file column to the institution or the account, so a file with Account and Institution sends the ids picked by hand', async () => {
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({ ok: true as const, data: importResult({ imported: 1 }) }),
    );
    installApi({ transactions: { list: listStub(), statementDates: () => Promise.resolve(null), importStatement } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(
      wizard.getByLabelText('CSV file'),
      new File(['Date,Amount,Institution,Account\n2025-03-01,-5,Monobank,Black\n'], 'export.csv', {
        type: 'text/csv',
      }),
    );

    await expect.element(wizard.getByText('Not imported: Institution, Account')).toBeVisible();
    await expect.element(wizard.getByText('Please map account through Account or Account Number')).toBeVisible();
    await setMonobankBlack(wizard);
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    const options = importStatement.mock.lastCall?.[1];
    expect(options).toMatchObject({ institution_id: 1, account_id: 1 });
    expect(Object.values(options?.columns ?? {})).not.toContain('institution_id');
    expect(Object.values(options?.columns ?? {})).not.toContain('account_id');
  });

  it('the Confirm preview leaves out the institution and the account set by hand, and shows an account number column', async () => {
    installApi({ transactions: { list: listStub(), statementDates: () => Promise.resolve(null) } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(
      wizard.getByLabelText('CSV file'),
      new File(['Date,Amount,Card\n2025-03-01,-5,**** 1234\n'], 'cards.csv', { type: 'text/csv' }),
    );
    await setMonobankBlack(wizard);
    await wizard.getByRole('combobox', { name: 'Column for Account Number', exact: true }).click();
    await browser.getByRole('option', { name: 'Card' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();

    const table = wizard.getByRole('table');
    await expect.element(table).toBeVisible();
    const headers = [...table.element().querySelectorAll('th')].map((cell) => cell.textContent);
    expect(headers).not.toContain('Institution');
    expect(headers).not.toContain('Account');
    expect(headers).toContain('Account Number');
    expect([...table.element().querySelectorAll('tbody td')].map((cell) => cell.textContent)).toContain('**** 1234');
  });

  it('another institution clears the account picked before, so the account of another institution is never sent', async () => {
    const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
      Promise.resolve({ ok: true as const, data: importResult({ imported: 2 }) }),
    );
    installApi({ transactions: { list: listStub(), statementDates: () => Promise.resolve(null), importStatement } });
    const screen = await render(page());
    const wizard = await openImport(screen);
    await setMonobankBlack(wizard);

    const institutionValue = wizard.getByRole('group', { name: 'Value for Institution' });
    await institutionValue.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Privatbank' }).click();

    await expect.element(wizard.getByText('Please map account through Account or Account Number')).toBeVisible();
    const accountValue = wizard.getByRole('group', { name: 'Value for Account' });
    await accountValue.getByRole('combobox', { name: 'Account' }).click();
    await browser.getByRole('option', { name: /Gold/ }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();
    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    expect(importStatement.mock.lastCall?.[1]).toMatchObject({ institution_id: 2, account_id: 3 });
  });
  it('Map names Time "Time (if separate)" and takes a column named Time for it', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(
      wizard.getByLabelText('CSV file'),
      new File(['Date,Time,Amount\n2025-03-01,09:15,-5\n'], 'times.csv', { type: 'text/csv' }),
    );

    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Time (if separate)', exact: true }))
      .toHaveTextContent('Time');
  });

  it.each([
    ['MCC', 'Bank Category'],
    ['Balance', 'Balance After'],
    ['Variabilní symbol', 'Variable Symbol'],
    ['VS', 'Variable Symbol'],
    ['Konstantní symbol', 'Constant Symbol'],
    ['KS', 'Constant Symbol'],
    ['Specifický symbol', 'Specific Symbol'],
    ['SS', 'Specific Symbol'],
    ['Charges', 'Commission Type'],
    ['Charge Bearer', 'Commission Type'],
  ])('Map takes a column named %s for %s', async (column, field) => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(
      wizard.getByLabelText('CSV file'),
      new File([`Date,Amount,${column}\n2025-03-01,-5,5411\n`], 'synonym.csv', { type: 'text/csv' }),
    );

    await expect
      .element(wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }))
      .toHaveTextContent(column);
  });

  it.each(['Asset', 'Stock Ticker Symbol', 'Ticker', 'Symbol', 'Asset Type'])(
    'Map takes a column named %s for Asset',
    async (column) => {
      installApi();
      const screen = await render(page());
      await screen.getByRole('button', { name: 'Import CSV' }).click();
      const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
      await userEvent.upload(
        wizard.getByLabelText('CSV file'),
        new File([`Date,Amount,${column}\n2025-03-01,-5,USDT\n`], 'trades.csv', { type: 'text/csv' }),
      );

      await expect
        .element(wizard.getByRole('combobox', { name: 'Column for Asset', exact: true }))
        .toHaveTextContent(column);
    },
  );

  it('Map offers Bank, Broker, and Crypto, opens on Bank, and shows every field in Account, Main, or Other, each in the order of the table', async () => {
    installApi();
    const screen = await render(page());
    const wizard = await openImport(screen);

    const modes = wizard.getByRole('group', { name: 'Mode' });
    await expect.element(modes.getByRole('radio', { name: 'Bank' })).toBeChecked();
    expect(sectionFields(wizard, 'Account')).toEqual(['Institution', 'Account', 'Account Number']);
    expect(sectionFields(wizard, 'Main')).toEqual(['Date', 'Time (if separate)', 'Amount', 'Currency', 'Description']);
    expect(sectionFields(wizard, 'Other')).toEqual([
      'Transaction Type',
      'Direction',
      'Asset',
      'Quantity',
      'Price',
      'Bank Original Amount',
      'Bank Original Currency',
      'Exchange Rate',
      'Balance After',
      'Transaction ID',
      'Variable Symbol',
      'Constant Symbol',
      'Specific Symbol',
      'Reference',
      'Status',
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

    for (const mode of ['Broker', 'Crypto']) {
      await modes.getByRole('radio', { name: mode }).click();
      expect(sectionFields(wizard, 'Account')).toEqual(['Institution', 'Account', 'Account Number']);
      expect(sectionFields(wizard, 'Main')).toEqual([
        'Date',
        'Time (if separate)',
        'Direction',
        'Asset',
        'Quantity',
        'Price',
        'Amount',
        'Currency',
        'Description',
      ]);
      expect(sectionFields(wizard, 'Other')).toEqual([
        'Transaction Type',
        'Bank Original Amount',
        'Bank Original Currency',
        'Exchange Rate',
        'Balance After',
        'Transaction ID',
        'Variable Symbol',
        'Constant Symbol',
        'Specific Symbol',
        'Reference',
        'Status',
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
    }
  });

  it('each mode offers the institutions of its kind, and every account of the institution', async () => {
    installApi(everyKind());
    const screen = await render(page());
    const wizard = await openImport(screen);
    const modes = wizard.getByRole('group', { name: 'Mode' });
    const institutionValue = await setValue(wizard, 'Institution');
    const institutions = async () => {
      await institutionValue.getByRole('combobox', { name: 'Institution' }).click();
      const names = optionNames();
      await userEvent.keyboard('{Escape}');
      return names;
    };

    expect(await institutions()).toEqual(['Monobank', 'Privatbank']);
    await modes.getByRole('radio', { name: 'Broker' }).click();
    expect(await institutions()).toEqual(['IBKR']);
    await modes.getByRole('radio', { name: 'Crypto' }).click();
    expect(await institutions()).toEqual(['Binance']);

    await institutionValue.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Binance' }).click();
    const accountValue = await setValue(wizard, 'Account');
    await accountValue.getByRole('combobox', { name: 'Account' }).click();
    expect(optionNames().map((name) => name?.replace(/\s+/g, ' '))).toEqual([
      expect.stringContaining('Spot'),
      expect.stringContaining('Fiat'),
    ]);
    await userEvent.keyboard('{Escape}');
  });

  it.each(['Currency', 'Bank Original Currency', 'Counterparty Currency'])(
    'Set a value of %s picks a currency from a dropdown of every currency, and imports its code',
    async (field) => {
      const importStatement = vi.fn<Api['transactions']['importStatement']>(() =>
        Promise.resolve({ ok: true as const, data: importResult({ imported: 2 }) }),
      );
      installApi({
        currencies: {
          // Only the code and the name are read.
          list: () =>
            Promise.resolve({
              items: [
                { code: 'EUR', name: 'Euro' },
                { code: 'USD', name: 'US Dollar' },
              ] as never,
              total: 2,
              totalPages: 1,
              page: 1,
              size: 2,
              defaultCount: 1,
            }),
        },
        transactions: { list: listStub(), statementDates: () => Promise.resolve(null), importStatement },
      });
      const screen = await render(page());
      const wizard = await openImport(screen);
      await setMonobankBlack(wizard);

      const value = await setValue(wizard, field);
      await value.getByRole('combobox', { name: field }).click();
      expect(optionNames().map((name) => name?.replace(/\s+/g, ' '))).toEqual([
        expect.stringContaining('EUR'),
        expect.stringContaining('USD'),
      ]);
      await browser.getByRole('option', { name: /USD/ }).click();
      await wizard.getByRole('button', { name: 'Next' }).click();
      await wizard.getByRole('button', { name: 'Next' }).click();
      await wizard.getByRole('button', { name: 'Import' }).click();

      await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
      expect(importStatement.mock.lastCall?.[0].slice(1).every((row) => row.includes('USD'))).toBe(true);
    },
  );

  it('another mode clears an institution of another kind, so it is never sent', async () => {
    installApi(everyKind());
    const screen = await render(page());
    const wizard = await openImport(screen);
    const institutionValue = await setValue(wizard, 'Institution');
    await institutionValue.getByRole('combobox', { name: 'Institution' }).click();
    await browser.getByRole('option', { name: 'Monobank' }).click();
    await expect.element(wizard.getByText('Please map all required fields: Institution')).not.toBeInTheDocument();

    await wizard.getByRole('group', { name: 'Mode' }).getByRole('radio', { name: 'Broker' }).click();

    await expect
      .element(institutionValue.getByRole('combobox', { name: 'Institution' }))
      .toHaveTextContent('Select institution...');
    await expect.element(wizard.getByText('Please map all required fields: Institution')).toBeVisible();
  });
});
