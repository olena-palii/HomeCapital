import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { BalancesPage } from '../../../src/pages/BalancesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type BalanceRow = Awaited<ReturnType<Api['balances']['list']>>['items'][number];

type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];

/** A stored balance of 2025 in the Monobank account Black, in EUR, converted into EUR. */
const balance = (id: number, fields: Partial<BalanceRow> = {}): BalanceRow => ({
  id,
  date: '2025-03-10',
  account_id: 1,
  account: 'Monobank - Black',
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  account_name: 'Black',
  account_type: 'account',
  last_four: null,
  account_currency: null,
  account_status: 'active',
  original_amount: 1200,
  original_currency: 'EUR',
  amount: 1200,
  currency: 'EUR',
  rate_match: 'exact',
  description: 'Savings',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `balances.list` that answers with these rows, a summary of 3 accounts in EUR, and records every request. */
const listStub = (items: BalanceRow[] = [balance(1)]) =>
  vi.fn<Api['balances']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: { totalAmount: 1700, currency: 'EUR', unconverted: 0, count: 3 },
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
  label: `${institution[1]} - ${name}${fields.last_four ? ` •• ${fields.last_four}` : ''}`,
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
const IBKR: [number, string, 'broker'] = [2, 'Interactive Brokers', 'broker'];

/** Every account: active ones first, Cash first among them, then the closed one. */
const accountChoices = () =>
  Promise.resolve([
    account(5, [0, 'Cash', 'cash'], 'Wallet'),
    account(4, IBKR, 'Main', { currency: 'USD' }),
    account(1, MONO, 'Black'),
    account(2, MONO, 'White', { type: 'card', last_four: '1234', currency: 'EUR' }),
    account(3, MONO, 'Old', { type: 'card', status: 'closed' }),
  ]);

/** Every currency of the backend: EUR and USD, both default. */
const currencyApi = {
  list: () =>
    Promise.resolve({
      items: ['EUR', 'USD'].map((code, index) => ({
        id: index + 1,
        code,
        name: code,
        symbol: code,
        default: true,
        priority: null,
        created_at: 0,
        updated_at: 0,
        origin: 'preloaded' as const,
      })),
      total: 2,
      totalPages: 1,
      page: 1,
      size: 2,
      defaultCount: 2,
    }),
  defaultCodes: () => Promise.resolve(['EUR', 'USD']),
};

/** Sets `window.api` with one balance, balances in every account but Old, every account, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    currencies: { ...currencyApi, ...stubs.currencies },
    accounts: { choices: accountChoices, ...stubs.accounts },
    balances: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve([]),
      options: () => Promise.resolve(['1', '2', '4', '5']),
      ...stubs.balances,
    },
  });

/** The page for 2025 in EUR. */
const page = () => (
  <BalancesPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }} onWrite={() => {}} />
);

/** Today's local date as `YYYY-MM-DD`. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('Balances page', () => {
  it('the Account column shows the institution with its kind icon, the account name, a card mark, and the number', async () => {
    installApi({
      balances: {
        list: listStub([
          balance(1, {
            account_name: 'White',
            account_type: 'card',
            last_four: '1234',
            account_currency: 'UAH',
            description: 'On card',
          }),
          balance(2, {
            institution_id: 0,
            institution_name: 'Cash',
            institution_kind: 'cash',
            account_name: 'Wallet',
            description: 'In hand',
          }),
        ]),
      },
    });

    const screen = await render(page());

    await expect.element(screen.getByText('3 accounts', { exact: true })).toBeVisible();
    const table = screen.getByRole('table', { name: 'Balances' });
    expect(
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent),
    ).toEqual(['Date', 'Account', 'Amount', 'Ccy', 'Description']);
    const card = table.getByRole('row').filter({ hasText: 'On card' });
    await expect.element(card.getByRole('img', { name: 'Bank' })).toBeVisible();
    await expect.element(card.getByText('Monobank')).toBeVisible();
    await expect.element(card.getByText('White')).toBeVisible();
    await expect.element(card.getByText('•• 1234')).toBeVisible();
    await expect.element(card.getByRole('img', { name: 'Card' })).toBeVisible();
    // The currency of the account stands between its name and its number; a multi-currency account has none.
    expect(card.getByRole('cell').nth(2).element().textContent).toBe('Monobank-WhiteUAH•• 1234');
    const cash = table.getByRole('row').filter({ hasText: 'In hand' });
    await expect.element(cash.getByRole('img', { name: 'Cash' })).toBeVisible();
    await expect.element(cash.getByText('Wallet')).toBeVisible();
    expect(cash.getByRole('img', { name: 'Card' }).query()).toBeNull();
    expect(cash.element().textContent).not.toContain('••');
    expect(cash.getByRole('cell').nth(2).element().textContent).toBe('Cash-Wallet');
    // The name of an account stays on one line of the table.
    const wrapOf = (row: typeof card) =>
      getComputedStyle(row.getByText('Monobank').or(row.getByText('Cash')).element().parentElement!.parentElement!)
        .flexWrap;
    expect([wrapOf(card), wrapOf(cash)]).toEqual(['nowrap', 'nowrap']);
  });
});

describe('Balances page details', () => {
  it('Balance Details names the institution and the account on their own rows', async () => {
    installApi({
      balances: {
        list: listStub([
          balance(1, { account_name: 'White', account_type: 'card', last_four: '1234', account_currency: 'UAH' }),
        ]),
      },
    });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Balances' }).getByText('White').click();

    const panel = screen.getByRole('complementary', { name: 'Balance Details' });
    await expect.element(panel.getByText('Institution')).toBeVisible();
    const rows = [...panel.element().querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]);
    expect(rows.slice(0, 3)).toEqual([
      ['Date', '2025-03-10'],
      ['Institution', 'Monobank'],
      // As a tooltip writes the value: its parts with spaces between them.
      ['Account', 'White UAH •• 1234'],
    ]);
    const term = (name: string) => panel.getByText(name, { exact: true }).element().nextElementSibling as HTMLElement;
    expect(term('Institution').querySelector('[aria-label="Bank"]')).not.toBeNull();
    expect(term('Account').querySelector('[aria-label="Card"]')).not.toBeNull();
  });
});

describe('Balances page filters', () => {
  it('the Accounts filter offers the accounts of the chosen institutions and account types', async () => {
    const list = listStub();
    installApi({ balances: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    /** The options of the open list, without Select all. */
    const offered = () =>
      screen
        .getByRole('option')
        .elements()
        .map((item) => item.getAttribute('aria-label') ?? item.textContent)
        .slice(1);

    // Every account of the balances; the unused Old is not offered.
    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Cash - Wallet' })).toBeVisible();
    expect(offered()).toEqual([
      'Cash - Wallet',
      'Interactive Brokers - Main USD',
      'Monobank - Black',
      'Monobank - White EUR •• 1234',
    ]);
    await screen.getByRole('option', { name: 'Monobank - Black' }).click();
    await screen.getByRole('option', { name: 'Interactive Brokers - Main USD' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [4, 1] });

    // An institution keeps only its accounts, chosen ones included.
    await panel.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Monobank' })).toBeVisible();
    expect(offered()).toEqual(['Cash', 'Interactive Brokers', 'Monobank']);
    await screen.getByRole('option', { name: 'Monobank' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [1], account_id: [1] });

    // A type narrows them further.
    await panel.getByRole('group', { name: 'Account Type' }).getByRole('button', { name: 'Card' }).click();
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ institution_id: [1], account_type: ['card'], account_id: [] });
    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Monobank - White EUR •• 1234' })).toBeVisible();
    expect(offered()).toEqual(['Monobank - White EUR •• 1234']);
  });

  it('the Institutions and Accounts filters find an option by a part of its name', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    const offered = () =>
      screen
        .getByRole('option')
        .elements()
        .map((item) => item.getAttribute('aria-label') ?? item.textContent);

    await panel.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await screen.getByRole('textbox', { name: 'Search institution...' }).fill('mono');
    await expect.element(screen.getByRole('option', { name: 'Cash' })).not.toBeInTheDocument();
    expect(offered()).toEqual(['Monobank']);
    await userEvent.keyboard('{Escape}');

    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await screen.getByRole('textbox', { name: 'Search account...' }).fill('1234');
    await expect.element(screen.getByRole('option', { name: 'Cash - Wallet' })).not.toBeInTheDocument();
    expect(offered()).toEqual(['Monobank - White EUR •• 1234']);
  });

  it('the Institutions filter lists Cash first, then the institutions A to Z, one with only closed accounts among them', async () => {
    const accounts = async () => [
      ...(await accountChoices()),
      account(6, [3, 'Alpha Bank', 'bank'], 'Gone', { status: 'closed' }),
    ];
    installApi({ accounts: { choices: accounts }, balances: { options: () => Promise.resolve(['1', '4', '5', '6']) } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });

    await panel.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Monobank' })).toBeVisible();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((item) => item.getAttribute('aria-label') ?? item.textContent)
        .slice(1),
    ).toEqual(['Cash', 'Alpha Bank', 'Interactive Brokers', 'Monobank']);
  });
});

describe('Balances page Add', () => {
  it('choosing an account with a currency sets and locks Original Currency, and a multi-currency account leaves it open', async () => {
    const create = vi.fn<Api['balances']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ balances: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Balance' });
    const accountField = dialog.getByRole('combobox', { name: 'Account *' });
    const currency = dialog.getByRole('combobox', { name: 'Original Currency *' });

    // No account yet; active accounts first, the closed one last.
    await expect.element(accountField).toHaveTextContent('Select account...');
    await expect.element(currency).toBeEnabled();
    await accountField.click();
    const first = screen.getByRole('option').first();
    await expect.element(first).toHaveAccessibleName('Cash - Wallet');
    // The list shows an account as the table does: the kind icon, and a card icon before the name of a card.
    await expect.element(first.getByRole('img', { name: 'Cash' })).toBeVisible();
    const white = screen.getByRole('option', { name: 'Monobank - White EUR •• 1234' });
    await expect.element(white.getByRole('img', { name: 'Card' })).toBeVisible();
    expect(first.getByRole('img', { name: 'Card' }).elements()).toHaveLength(0);
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.getAttribute('aria-label')),
    ).toEqual([
      'Cash - Wallet',
      'Interactive Brokers - Main USD',
      'Monobank - Black',
      'Monobank - White EUR •• 1234',
      // A closed account is named Closed after its label.
      'Monobank - Old Closed',
    ]);

    await screen.getByRole('option', { name: 'Interactive Brokers - Main USD' }).click();
    await expect.element(currency).toHaveTextContent('USD');
    await expect.element(currency).toBeDisabled();

    await accountField.click();
    await screen.getByRole('option', { name: 'Monobank - Black' }).click();
    await expect.element(currency).toBeEnabled();
    await expect.element(currency).toHaveTextContent('USD');

    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('50');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      account_id: 1,
      original_amount: 50,
      original_currency: 'USD',
      description: null,
    });
  });
});

describe('Balances page Edit and Bulk Update', () => {
  const set = { field: 'account_id', message: 'USD Original Currency must be set' };
  const wrong = { field: 'original_currency', message: 'USD Account is selected' };

  it('in Edit an account with a currency leaves Original Currency as it is and open, and a change of either field clears the errors of both', async () => {
    const update = vi.fn<Api['balances']['update']>(() =>
      Promise.resolve({ ok: false as const, issues: [set, wrong] }),
    );
    installApi({ balances: { update } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Balance' });
    const accountField = dialog.getByRole('combobox', { name: 'Account *' });
    const currency = dialog.getByRole('combobox', { name: 'Original Currency *' });

    await accountField.click();
    await screen.getByRole('option', { name: 'Interactive Brokers - Main USD' }).click();
    await expect.element(currency).toHaveTextContent('EUR');
    await expect.element(currency).toBeEnabled();

    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByText(set.message)).toBeVisible();
    await expect.element(dialog.getByText(wrong.message)).toBeVisible();
    expect(update.mock.lastCall?.[1]).toMatchObject({ account_id: 4, original_currency: 'EUR' });

    await accountField.click();
    await screen.getByRole('option', { name: 'Monobank - Black' }).click();
    await expect.poll(() => dialog.getByText(wrong.message).elements()).toHaveLength(0);
    expect(dialog.getByText(set.message).elements()).toHaveLength(0);

    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByText(set.message)).toBeVisible();
    await currency.click();
    await screen.getByRole('option', { name: /USD/ }).first().click();
    await expect.poll(() => dialog.getByText(set.message).elements()).toHaveLength(0);
    expect(dialog.getByText(wrong.message).elements()).toHaveLength(0);
  });

  it('in Bulk Update an account with a currency leaves Original Currency open, and a change of the account clears the errors of both', async () => {
    const batchUpdate = vi.fn<Api['balances']['batchUpdate']>(() =>
      Promise.resolve({ ok: false as const, issues: [set, wrong] }),
    );
    installApi({ balances: { batchUpdate } });
    const screen = await render(page());
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    await dialog.getByRole('checkbox', { name: 'Update Account' }).click();
    const accountField = dialog.getByRole('combobox', { name: 'Account *' });
    await accountField.click();
    await screen.getByRole('option', { name: 'Interactive Brokers - Main USD' }).click();
    await dialog.getByRole('checkbox', { name: 'Update Original Currency' }).click();
    const currency = dialog.getByRole('combobox', { name: 'Original Currency *' });
    await expect.element(currency).toBeEnabled();
    await currency.click();
    await screen.getByRole('option', { name: /EUR/ }).first().click();

    await dialog.getByRole('button', { name: 'Update' }).click();
    await expect.element(dialog.getByText(set.message)).toBeVisible();
    await expect.element(dialog.getByText(wrong.message)).toBeVisible();
    expect(batchUpdate.mock.lastCall?.[1]).toEqual({ account_id: 4, original_currency: 'EUR' });

    await accountField.click();
    await screen.getByRole('option', { name: 'Monobank - Black' }).click();
    await expect.poll(() => dialog.getByText(wrong.message).elements()).toHaveLength(0);
    expect(dialog.getByText(set.message).elements()).toHaveLength(0);
  });
});

describe('Balances page Bulk Update starts', () => {
  it('Account and Original Currency start with what the selected balances share, and empty when they differ', async () => {
    const batchValues = vi
      .fn<Api['balances']['batchValues']>()
      .mockResolvedValueOnce({
        ok: true,
        data: { date: null, account_id: 4, original_currency: 'USD', description: null },
      })
      .mockResolvedValue({
        ok: true,
        data: { date: null, account_id: null, original_currency: null, description: null },
      });
    installApi({ balances: { batchValues } });
    const screen = await render(page());
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    for (const [accountStart, currencyStart] of [
      ['Interactive Brokers - Main USD', 'USD'],
      ['Select account...', 'Select currency...'],
    ]) {
      await screen.getByRole('button', { name: 'Update' }).click();
      await dialog.getByRole('checkbox', { name: 'Update Account' }).click();
      await dialog.getByRole('checkbox', { name: 'Update Original Currency' }).click();
      await expect.element(dialog.getByRole('combobox', { name: 'Account *' })).toHaveTextContent(accountStart);
      await expect
        .element(dialog.getByRole('combobox', { name: 'Original Currency *' }))
        .toHaveTextContent(currencyStart);
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    }
  });
});

describe('Balances page export and import', () => {
  it('the Account column exports the institution, type, name, and last four digits of the account', async () => {
    const exported = vi.fn<Api['balances']['export']>(() => Promise.resolve({ ok: true as const, data: [[]] }));
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/balances.csv' } }),
    );
    installApi({ balances: { export: exported }, files: { saveCsv } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Balances' }).getByText('Savings')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect
      .poll(() => exported.mock.lastCall?.[1])
      .toEqual(['date', 'institution', 'account_type', 'account', 'last_four', 'amount', 'currency', 'description']);
    await expect
      .poll(() => saveCsv.mock.lastCall?.[1][0])
      .toEqual([
        'Date',
        'Institution',
        'Account Type',
        'Account Name',
        'Last Four Digits',
        'Converted Amount',
        'Converted Currency',
        'Description',
      ]);
  });

  it('a file names the parts of an account by the exported headers, and the last four digits also as Number', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(
      [
        'Date,Institution,Account Type,Account Name,Number,Original Amount,Original Currency\n2026-03-10,Monobank,card,Black,2234,10,UAH\n',
      ],
      'balances.csv',
      { type: 'text/csv' },
    );
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);

    const column = (field: string) => wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true });
    await expect.element(column('Institution')).toHaveTextContent('Institution');
    await expect.element(column('Account Name')).toHaveTextContent('Account Name');
    await expect.element(column('Account Type')).toHaveTextContent('Account Type');
    await expect.element(column('Last Four Digits')).toHaveTextContent('Number');
    // Any part that names one account is enough, so no part of the account is required.
    await expect.element(wizard.getByText('Account Name *', { exact: true })).not.toBeInTheDocument();
  });

  it('a file with no part of an account mapped asks for at least one account field', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(
      ['Date,Original Amount,Original Currency,Bank\n2026-03-10,10,UAH,Monobank\n'],
      'balances.csv',
      {
        type: 'text/csv',
      },
    );
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);

    const message = 'Please map at least one account field: Institution, Account Type, Account Name, Last Four Digits';
    await expect.element(wizard.getByText(message)).toBeVisible();
    await wizard.getByRole('combobox', { name: 'Column for Institution', exact: true }).click();
    await screen.getByRole('option', { name: 'Bank' }).click();
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
    await expect.element(wizard.getByText(message)).not.toBeInTheDocument();
  });

  it('a value set by hand offers the institutions and the account names of the accounts, and the type and digits as their fields', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(['Date,Amount,Currency\n2026-03-10,10,UAH\n'], 'balances.csv', { type: 'text/csv' });
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);
    const setValue = async (field: string) => {
      await wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }).click();
      await screen.getByRole('option', { name: 'Set a value' }).click();
      return wizard.getByRole('group', { name: `Value for ${field}` });
    };
    const optionNames = () =>
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent);

    const institution = await setValue('Institution');
    await institution.getByRole('combobox', { name: 'Institution' }).click();
    expect(optionNames()).toEqual(['Cash', 'Interactive Brokers', 'Monobank']);
    await screen.getByRole('option', { name: 'Monobank' }).click();

    // The names of the accounts of the institution set by hand; any other name can be typed.
    const account = await setValue('Account Name');
    await account.getByRole('combobox', { name: 'Account Name' }).click();
    expect(optionNames()).toEqual(['Black', 'Old', 'White']);
    await screen.getByRole('option', { name: 'White' }).click();

    const type = await setValue('Account Type');
    await expect.element(type.getByRole('radio', { name: 'Account' })).toBeChecked();
    await type.getByRole('radio', { name: 'Card' }).click();
    const digits = await setValue('Last Four Digits');
    await digits.getByRole('textbox', { name: 'Last Four Digits' }).fill('12a345');

    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    const table = wizard.getByRole('table').element();
    expect([...table.querySelectorAll('tbody td')].map((cell) => cell.textContent)).toEqual([
      '2026-03-10',
      '10',
      'UAH',
      'Monobank',
      'Card',
      'White',
      '1234',
    ]);
  });
});

describe('Balances page: crypto accounts', () => {
  it('offers no crypto account in the dialog, and no Crypto in the Account Type filter', async () => {
    const accounts = async () => [
      ...(await accountChoices()),
      account(7, [3, 'Binance', 'exchange'], 'Euro'),
      account(8, [3, 'Binance', 'exchange'], 'Spot', { type: 'crypto' }),
    ];
    installApi({ accounts: { choices: accounts } });
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Balance' });
    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await expect.element(screen.getByRole('option', { name: 'Binance - Euro' })).toBeVisible();
    await expect.element(screen.getByRole('option', { name: 'Binance - Spot' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await screen.getByRole('button', { name: 'Filters' }).click();
    const types = screen.getByRole('region', { name: 'Filters' }).getByRole('group', { name: 'Account Type' });
    expect(
      types
        .getByRole('button')
        .elements()
        .map((button) => button.textContent),
    ).toEqual(['Account', 'Card']);
  });
});
