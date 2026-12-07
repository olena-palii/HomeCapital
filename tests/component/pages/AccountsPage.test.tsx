import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { AccountsPage } from '../../../src/pages/AccountsPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';

type AccountRow = Awaited<ReturnType<Api['accounts']['list']>>['items'][number];

/** A stored multi-currency account Black of Monobank, as the list answers it. */
const account = (id: number, fields: Partial<AccountRow> = {}): AccountRow => ({
  id,
  institution_id: 1,
  identifiers: [],
  institution: 'Monobank',
  institution_name: 'Monobank',
  institution_kind: 'bank',
  name: 'Black',
  currency: null,
  type: 'account',
  last_four: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** An `accounts.list` that answers with these rows and records every request. */
const listStub = (items: AccountRow[]) =>
  vi.fn<Api['accounts']['list']>(() =>
    Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }),
  );

/** Every institution, as `institutions.choices()` answers: Cash first, then A→Z. */
const institutionChoices = () =>
  Promise.resolve(
    [
      { id: 0, code: null, name: 'Cash', kind: 'cash' as const },
      { id: 1, code: null, name: 'Monobank', kind: 'bank' as const },
      { id: 2, code: null, name: 'Binance', kind: 'exchange' as const },
    ].map((i) => ({ ...i, created_at: 0, updated_at: 0, origin: 'preloaded' as const })),
  );

/** Every currency of the backend: EUR and USD. */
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

/** The fake API of the page: these `accounts` methods, Cash and Monobank, EUR and USD. */
const installApi = (methods: Partial<Api['accounts']>) =>
  installFakeApi({
    currencies: currencyApi,
    institutions: { choices: institutionChoices },
    accounts: { list: listStub([account(1)]), ...methods },
  });

describe('Accounts page', () => {
  it('the form of an account takes its identifiers', async () => {
    const update = vi.fn<Api['accounts']['update']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({
      list: listStub([account(1, { last_four: '1234', identifiers: ['1234', 'UA21 3223', 'E-Money'] })]),
      update,
    });
    const screen = await render(<AccountsPage />);
    const table = screen.getByRole('table', { name: 'Accounts' });
    await table.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Account' });
    // The last four digits have their own field: the others are listed here.
    const identifiers = dialog.getByRole('textbox', { name: 'Identifiers' });
    await expect.element(identifiers).toHaveValue('UA21 3223; E-Money');
    await identifiers.fill('UA21 3223; E-Money; Wallet');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall?.[1]).toMatchObject({
      last_four: '1234',
      identifiers: ['UA21 3223', 'E-Money', 'Wallet'],
    });
  });

  it('the table marks a card by its icon, shows the number as "•• 1234" and the status as Active or Closed, and hides Type', async () => {
    installApi({
      list: listStub([
        account(1, { name: 'White', type: 'card', last_four: '1234', currency: 'EUR' }),
        account(2, { name: 'Old', status: 'closed' }),
      ]),
    });

    const screen = await render(<AccountsPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Accounts');
    const table = screen.getByRole('table', { name: 'Accounts' });
    await expect.element(table.getByText('White')).toBeVisible();
    expect(
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent),
    ).toEqual(['Institution', 'Name', 'Number', 'Currency', 'Status']);
    const card = table.getByRole('row').filter({ hasText: 'White' });
    await expect.element(card.getByRole('img', { name: 'Bank' })).toBeVisible();
    await expect.element(card.getByRole('img', { name: 'Card' })).toBeVisible();
    await expect.element(card.getByText('•• 1234')).toBeVisible();
    await expect.element(card.getByText('EUR')).toBeVisible();
    await expect.element(card.getByText('Active')).toBeVisible();
    const old = table.getByRole('row').filter({ hasText: 'Old' });
    expect(old.getByRole('img', { name: 'Card' }).query()).toBeNull();
    await expect.element(old.getByText('Multi-currency')).toBeVisible();
    await expect.element(old.getByText('Closed')).toBeVisible();
    expect(old.element().textContent).not.toContain('••');
  });
});

describe('Accounts page Add', () => {
  it('opens with Multi-currency, Account, and Active chosen, takes four digits only, and saves the chosen values', async () => {
    const create = vi.fn<Api['accounts']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ create });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Account' });

    const currency = dialog.getByRole('combobox', { name: 'Currency *' });
    await expect.element(currency).toHaveTextContent('Multi-currency');
    await expect.element(dialog.getByRole('radio', { name: 'Account' })).toBeChecked();
    await expect.element(dialog.getByRole('radio', { name: 'Active' })).toBeChecked();
    await currency.click();
    await expect.element(screen.getByRole('option').first()).toHaveTextContent('Multi-currency');
    await screen.getByRole('option', { name: /^USD/ }).click();

    await dialog.getByRole('combobox', { name: 'Institution *' }).click();
    await screen.getByRole('option', { name: 'Monobank' }).click();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Black');
    await dialog.getByRole('radio', { name: 'Card' }).click();
    // Only digits are taken, four at most.
    const lastFour = dialog.getByRole('textbox', { name: 'Last Four Digits' });
    await lastFour.fill('12a-3456');
    await expect.element(lastFour).toHaveValue('1234');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      institution_id: 1,
      name: 'Black',
      currency: 'USD',
      type: 'card',
      last_four: '1234',
      status: 'active',
      identifiers: [],
    });
  });

  it('Type stands after Institution and before Name, and offers Account and Card', async () => {
    const create = vi.fn<Api['accounts']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ create });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Account' });
    const types = () =>
      dialog
        .getByRole('group', { name: 'Type' })
        .getByRole('radio')
        .elements()
        .map((radio) => radio.textContent);
    const before = (first: Element, second: Element) =>
      Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const type = dialog.getByRole('group', { name: 'Type' }).element();
    expect(before(dialog.getByRole('combobox', { name: 'Institution *' }).element(), type)).toBe(true);
    expect(before(type, dialog.getByRole('textbox', { name: 'Name *' }).element())).toBe(true);

    // A bank has accounts and cards.
    await dialog.getByRole('combobox', { name: 'Institution *' }).click();
    await screen.getByRole('option', { name: 'Monobank' }).click();
    expect(types()).toEqual(['Account', 'Card']);
    const currency = dialog.getByRole('combobox', { name: 'Currency *' });
    await currency.click();
    await screen.getByRole('option', { name: /^USD/ }).click();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Main');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      institution_id: 1,
      name: 'Main',
      currency: 'USD',
      type: 'account',
      last_four: null,
      status: 'active',
      identifiers: [],
    });
  });

  it('shows no Type and Last Four Digits for Cash', async () => {
    const create = vi.fn<Api['accounts']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ create });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Account' });
    await expect.element(dialog.getByRole('textbox', { name: 'Last Four Digits' })).toBeVisible();

    await dialog.getByRole('combobox', { name: 'Institution *' }).click();
    await screen.getByRole('option', { name: 'Cash' }).click();

    await expect.element(dialog.getByRole('textbox', { name: 'Last Four Digits' })).not.toBeInTheDocument();
    expect(dialog.getByRole('radio', { name: 'Card' }).query()).toBeNull();
    await expect.element(dialog.getByRole('radio', { name: 'Active' })).toBeChecked();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Wallet');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      institution_id: 0,
      name: 'Wallet',
      currency: null,
      type: 'account',
      last_four: null,
      status: 'active',
      identifiers: [],
    });
  });
});

describe('Accounts page Bulk Update', () => {
  it('Institution and Currency start with what the selected accounts share; Institution is empty and Type and Status keep their defaults when they differ', async () => {
    const batchValues = vi
      .fn<Api['accounts']['batchValues']>()
      .mockResolvedValueOnce({
        ok: true,
        data: { institution_id: 1, type: 'card', currency: 'USD', status: 'closed' },
      })
      .mockResolvedValue({ ok: true, data: { institution_id: null, type: null, currency: null, status: null } });
    installApi({ batchValues });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    const pressed = (name: string) =>
      dialog.getByRole('radio', { name, exact: true }).element().getAttribute('aria-checked');

    await screen.getByRole('button', { name: 'Update' }).click();
    for (const name of ['Institution', 'Type', 'Currency', 'Status'])
      await dialog.getByRole('checkbox', { name: `Update ${name}` }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Institution *' })).toHaveTextContent('Monobank');
    await expect.element(dialog.getByRole('combobox', { name: 'Currency *' })).toHaveTextContent('USD');
    expect([pressed('Card'), pressed('Closed')]).toEqual(['true', 'true']);
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await screen.getByRole('button', { name: 'Update' }).click();
    for (const name of ['Institution', 'Type', 'Currency', 'Status'])
      await dialog.getByRole('checkbox', { name: `Update ${name}` }).click();
    await expect
      .element(dialog.getByRole('combobox', { name: 'Institution *' }))
      .toHaveTextContent('Select institution...');
    await expect.element(dialog.getByRole('combobox', { name: 'Currency *' })).toHaveTextContent('Multi-currency');
    expect([pressed('Account'), pressed('Active')]).toEqual(['true', 'true']);
  });
});

describe('Accounts page Bulk Update of the name', () => {
  it('Name is offered after Institution, starts with the name the accounts share, and is saved', async () => {
    const batchValues = vi.fn<Api['accounts']['batchValues']>(() =>
      Promise.resolve({ ok: true, data: { institution_id: 1, name: 'Чорна', type: 'card', currency: null } }),
    );
    const batchUpdate = vi.fn<Api['accounts']['batchUpdate']>(() =>
      Promise.resolve({ ok: true, data: { updated: 1 } }),
    );
    installApi({ batchValues, batchUpdate });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual(['Institution', 'Name', 'Type', 'Currency', 'Status']);
    await dialog.getByRole('checkbox', { name: 'Update Name' }).click();
    const name = dialog.getByRole('textbox', { name: 'Name *' });
    await expect.element(name).toHaveValue('Чорна');
    await name.fill('Black');
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.poll(() => batchUpdate.mock.calls[0]?.[1]).toEqual({ name: 'Black' });
  });
});

describe('Accounts page Bulk Update of Cash', () => {
  it('while every selected account is of Cash, Type shows Account chosen and cannot be changed', async () => {
    const batchValues = vi.fn<Api['accounts']['batchValues']>(() =>
      Promise.resolve({ ok: true, data: { institution_id: 0, type: 'account', currency: null, status: 'active' } }),
    );
    installApi({ batchValues });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    await dialog.getByRole('checkbox', { name: 'Update Type' }).click();

    const options = dialog.getByRole('radio');
    await expect.element(options.first()).toBeVisible();
    expect(options.elements().map((option) => option.textContent)).toEqual(['Account', 'Card']);
    expect(options.elements().map((option) => option.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(options.elements().map((option) => (option as HTMLButtonElement).disabled)).toEqual([true, true]);
  });
});

describe('Accounts page import', () => {
  it('a file exported from the page is mapped back: Number is the last four digits', async () => {
    installApi({});
    const screen = await render(<AccountsPage />);
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(
      ['Institution,Type,Name,Number,Currency,Status\nMonobank,card,Black,2234,UAH,active\n'],
      'accounts.csv',
      { type: 'text/csv' },
    );
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);

    const column = (field: string) => wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true });
    await expect.element(column('Last Four Digits')).toHaveTextContent('Number');
    await expect.element(column('Institution')).toHaveTextContent('Institution');
    await expect.element(column('Type')).toHaveTextContent('Type');
    await expect.element(column('Name')).toHaveTextContent('Name');
    await expect.element(column('Currency')).toHaveTextContent('Currency');
    await expect.element(column('Status')).toHaveTextContent('Status');
    await expect.element(wizard.getByText('Institution *', { exact: true })).toBeVisible();
    await expect.element(wizard.getByText('Name *', { exact: true })).toBeVisible();
  });

  it('a file with the column Identifiers imports them, as Export CSV writes them', async () => {
    installApi({});
    const screen = await render(<AccountsPage />);
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(['Institution,Name,Identifiers\nMonobank,Black,1234; E-Money\n'], 'accounts.csv', {
      type: 'text/csv',
    });
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);
    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Identifiers', exact: true }))
      .toHaveTextContent('Identifiers');
  });

  it('Related Records list the records of the five tables, and each link asks for its page filtered by the account', async () => {
    const tables = ['expenses', 'incomes', 'taxes', 'commissions', 'dividends'];
    const relations = () =>
      Promise.resolve(tables.map((table, index) => ({ table, count: index + 2, currencies: ['EUR'] })));
    installApi({ list: listStub([account(4)]), relations });
    const open = vi.fn<(target: { page: string; filters: Record<string, unknown> }) => void>();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <AccountsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    const names = ['2 expenses (EUR)', '3 incomes (EUR)', '4 taxes (EUR)', '5 commissions (EUR)', '6 dividends (EUR)'];
    for (const name of names) await panel.getByRole('button', { name }).click();
    expect(open.mock.calls.map(([target]) => target)).toEqual(
      tables.map((table) => ({ page: `data/${table}`, filters: { account_id: ['4'] } })),
    );
  });

  it('the details of an account link to its statements', async () => {
    const relations = () => Promise.resolve([{ table: 'statement_imports', count: 2, currencies: [] }]);
    installApi({ list: listStub([account(4)]), relations });
    const open = vi.fn<(target: { page: string; filters: Record<string, unknown> }) => void>();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <AccountsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    await panel.getByRole('button', { name: '2 statements' }).click();
    expect(open).toHaveBeenCalledWith({ page: 'data/statements', filters: { account_id: ['4'] } });
  });

  it('a click on a row opens Account Details with every column, and its balances link asks for Balances of the account', async () => {
    const relations = vi.fn(() => Promise.resolve([{ table: 'balances', count: 13, currencies: ['UAH', 'USD'] }]));
    installApi({
      list: listStub([account(4, { type: 'card', last_four: '1234', identifiers: ['1234', 'E-Money'] })]),
      relations,
    });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <AccountsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    await expect.element(panel.getByRole('button', { name: '13 balances (UAH, USD)' })).toBeVisible();
    expect([...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Institution',
      'Type',
      'Name',
      'Currency',
      'Status',
      'Last Four Digits',
      'Identifiers',
    ]);
    await expect.element(panel.getByText('1234; E-Money')).toBeVisible();
    // Type is a grey badge with the icon of the type.
    const type = panel.getByText('Type', { exact: true }).element().nextElementSibling!;
    expect([type.textContent, Boolean(type.querySelector('[data-badge] svg'))]).toEqual(['Card', true]);
    await panel.getByRole('button', { name: '13 balances (UAH, USD)' }).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/balances', filters: { account_id: ['4'] } }]]);
  });

  it('the transfers link of Account Details asks for Transfers of the account', async () => {
    const relations = () => Promise.resolve([{ table: 'transfers', count: 2, currencies: ['EUR'] }]);
    installApi({ list: listStub([account(4)]), relations });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <AccountsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    await panel.getByRole('button', { name: '2 transfers (EUR)' }).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/transfers', filters: { account_id: ['4'] } }]]);
  });

  it('Account Details of an account of Cash has no Type and no Last Four Digits, as its dialog', async () => {
    const wallet = account(5, {
      institution_id: 0,
      institution: 'Cash',
      institution_name: 'Cash',
      institution_kind: 'cash',
      name: 'Wallet',
    });
    installApi({ list: listStub([wallet]), relations: () => Promise.resolve([]) });
    const screen = await render(<AccountsPage />);

    await screen.getByRole('table', { name: 'Accounts' }).getByText('Wallet').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    await expect.element(panel.getByText('No relations')).toBeVisible();
    expect([...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Institution',
      'Name',
      'Currency',
      'Status',
    ]);
  });

  it('Account Details shows a long dash for an account without last four digits', async () => {
    installApi({ list: listStub([account(6)]), relations: () => Promise.resolve([]) });
    const screen = await render(<AccountsPage />);

    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    await expect.element(panel.getByText('No relations')).toBeVisible();
    const value = panel.getByText('Last Four Digits', { exact: true }).element().nextElementSibling!;
    expect(value.textContent).toBe('\u2014');
  });
});
