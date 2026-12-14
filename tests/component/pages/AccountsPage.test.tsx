import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { AccountGaps } from '@services';
import { AccountsPage } from '../../../src/pages/AccountsPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';
import type { PageFilters } from '../../../src/pages/data/relations';
import { shownTooltip } from '../tooltip';

type AccountRow = Awaited<ReturnType<Api['accounts']['list']>>['items'][number];

/** A stored multi-currency account Black of Monobank, as the list answers it. */
const account = (id: number, fields: Partial<AccountRow> = {}): AccountRow => ({
  id,
  institution_id: 1,
  institution: 'Monobank',
  institution_name: 'Monobank',
  institution_kind: 'bank',
  name: 'Black',
  currency: null,
  account_number: null,
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  start_balances: [],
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

/** A `balanceChecks.gaps` that answers with these gaps and records every request. */
const gapsStub = (gaps: AccountGaps[] = []) => vi.fn<Api['balanceChecks']['gaps']>(() => Promise.resolve(gaps));

/** The fake API of the page: these `accounts` methods, Cash and Monobank, EUR and USD, and these gaps. */
const installApi = (methods: Partial<Api['accounts']>, gaps = gapsStub()) =>
  installFakeApi({
    currencies: currencyApi,
    institutions: { choices: institutionChoices },
    accounts: { list: listStub([account(1)]), ...methods },
    cards: { cardsOf: () => Promise.resolve([]) },
    balanceChecks: { gaps },
  });

describe('Accounts page', () => {
  it('the table shows Number shortened, and Account Number and IBAN hidden until ticked', async () => {
    installApi({
      list: listStub([
        account(1, { name: 'Main', account_number: '4711223344/2010', currency: 'CZK' }),
        account(2, { name: 'UAH', iban: 'UA44 1234 5600 0000 0012 3456 0005', status: 'closed' }),
        account(3, { name: 'Plain' }),
      ]),
    });

    const screen = await render(<AccountsPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Accounts');
    const table = screen.getByRole('table', { name: 'Accounts' });
    await expect.element(table.getByText('Main')).toBeVisible();
    const headers = () =>
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent);
    expect(headers()).toEqual(['Institution', 'Name', 'Number', 'Currency', 'Status']);
    const main = table.getByRole('row').filter({ hasText: 'Main' });
    await expect.element(main.getByRole('img', { name: 'Bank' })).toBeVisible();
    await expect.element(main.getByText('47••••3344')).toBeVisible();
    await expect.element(main.getByText('CZK')).toBeVisible();
    await expect.element(main.getByText('Active')).toBeVisible();
    const uah = table.getByRole('row').filter({ hasText: 'UAH' });
    await expect.element(uah.getByText('UA44••••0005')).toBeVisible();
    await expect.element(uah.getByText('Closed')).toBeVisible();
    expect(table.getByRole('row').filter({ hasText: 'Plain' }).element().textContent).not.toContain('••');

    await screen.getByRole('button', { name: 'Default columns' }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Account Number' }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'IBAN' }).click();
    await userEvent.keyboard('{Escape}');
    await expect
      .poll(headers)
      .toEqual(['Institution', 'Name', 'Number', 'Account Number', 'IBAN', 'Currency', 'Status']);
    expect(main.element().textContent).toContain('4711223344/2010');
    // A long IBAN is cut with "..." as any long text, whole in its tooltip.
    expect(uah.element().textContent).toContain('UA44 1234 5600 0000 0012 3456 ...');
  });
});

describe('Accounts page Add', () => {
  it('Add and Edit have Account Number and IBAN, not shown for Cash, and show the service message under the field', async () => {
    const create = vi.fn<Api['accounts']['create']>((input) =>
      Promise.resolve(
        (input as { iban?: string }).iban === 'nonsense'
          ? {
              ok: false as const,
              issues: [{ field: 'iban', message: 'IBAN must be 2 letters, 2 digits, and 11 to 30 letters or digits' }],
            }
          : { ok: true as const, data: {} as never },
      ),
    );
    installApi({ create });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Account' });

    await expect.element(dialog.getByRole('combobox', { name: 'Currency *' })).toHaveTextContent('Multi-currency');
    await expect.element(dialog.getByRole('radio', { name: 'Active' })).toBeChecked();
    expect(dialog.getByRole('group', { name: 'Type' }).query()).toBeNull();
    expect(dialog.getByRole('textbox', { name: 'Last Four Digits' }).query()).toBeNull();
    const number = dialog.getByRole('textbox', { name: 'Account Number' });
    const iban = dialog.getByRole('textbox', { name: 'IBAN' });
    await expect.element(number).toHaveAttribute('placeholder', 'Enter account number');
    await expect.element(iban).toHaveAttribute('placeholder', 'Enter IBAN');
    // Each number has a row of its own: an IBAN is long.
    expect(iban.element().getBoundingClientRect().top).toBeGreaterThan(number.element().getBoundingClientRect().bottom);

    await dialog.getByRole('combobox', { name: 'Institution *' }).click();
    await screen.getByRole('option', { name: 'Monobank' }).click();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Main');
    await number.fill('4711223344/2010');
    await iban.fill('nonsense');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .element(dialog.getByText('IBAN must be 2 letters, 2 digits, and 11 to 30 letters or digits'))
      .toBeVisible();
    await iban.fill('CZ65 0800 0000 1920 0014 5399');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(create.mock.lastCall?.[0]).toEqual({
      institution_id: 1,
      name: 'Main',
      currency: null,
      account_number: '4711223344/2010',
      iban: 'CZ65 0800 0000 1920 0014 5399',
      status: 'active',
      start_balances: [],
    });

    await screen.getByRole('button', { name: 'Add' }).click();
    const cash = screen.getByRole('dialog', { name: 'Add Account' });
    await cash.getByRole('combobox', { name: 'Institution *' }).click();
    await screen.getByRole('option', { name: 'Cash' }).click();
    await expect.element(cash.getByRole('textbox', { name: 'Account Number' })).not.toBeInTheDocument();
    expect(cash.getByRole('textbox', { name: 'IBAN' }).query()).toBeNull();
  });

  it('Edit starts with the numbers of the account', async () => {
    const update = vi.fn<Api['accounts']['update']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({
      list: listStub([account(1, { account_number: '4711223344/2010', iban: 'CZ6508000000192000145399' })]),
      update,
    });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('table', { name: 'Accounts' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Account' });
    await expect.element(dialog.getByRole('textbox', { name: 'Account Number' })).toHaveValue('4711223344/2010');
    await expect.element(dialog.getByRole('textbox', { name: 'IBAN' })).toHaveValue('CZ6508000000192000145399');
    await dialog.getByRole('textbox', { name: 'Account Number' }).fill('');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall?.[1]).toMatchObject({ account_number: '', iban: 'CZ6508000000192000145399' });
  });
});

describe('Accounts page filters and Bulk Update', () => {
  it('the filters are Institution and Status, and Bulk Update offers no numbers', async () => {
    const list = listStub([account(1)]);
    const batchValues = vi.fn<Api['accounts']['batchValues']>(() =>
      Promise.resolve({ ok: true, data: { institution_id: 1, name: 'Black', currency: null, status: 'active' } }),
    );
    installApi({ list, batchValues });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    await expect.element(panel.getByRole('group', { name: 'Institutions' })).toBeVisible();
    await expect.element(panel.getByRole('group', { name: 'Status' })).toBeVisible();
    expect(panel.getByRole('group', { name: 'Account Type' }).query()).toBeNull();
    await panel.getByRole('button', { name: 'Closed' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ status: ['closed'] });
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('type');
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual(['Institution', 'Name', 'Currency', 'Status']);
  });
});

describe('Accounts page Bulk Update of the name', () => {
  it('Name starts with the name the accounts share, and is saved', async () => {
    const batchValues = vi.fn<Api['accounts']['batchValues']>(() =>
      Promise.resolve({ ok: true, data: { institution_id: 1, name: 'Чорна', currency: null } }),
    );
    const batchUpdate = vi.fn<Api['accounts']['batchUpdate']>(() =>
      Promise.resolve({ ok: true, data: { updated: 1 } }),
    );
    installApi({ batchValues, batchUpdate });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await dialog.getByRole('checkbox', { name: 'Update Name' }).click();
    const name = dialog.getByRole('textbox', { name: 'Name *' });
    await expect.element(name).toHaveValue('Чорна');
    await name.fill('Black');
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.poll(() => batchUpdate.mock.calls[0]?.[1]).toEqual({ name: 'Black' });
  });
});

describe('Accounts page Related Records', () => {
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
      list: listStub([account(4, { account_number: '4711223344/2010', iban: 'CZ6508000000192000145399' })]),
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
      'Name',
      'Currency',
      'Status',
      'Account Number',
      'IBAN',
    ]);
    await expect.element(panel.getByText('Black')).toBeVisible();
    await expect.element(panel.getByText('4711223344/2010')).toBeVisible();
    await expect.element(panel.getByText('CZ6508000000192000145399')).toBeVisible();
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

  it('Account Details of an account of Cash has no numbers, as its dialog', async () => {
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

  it('Account Details shows a long dash for an account without an account number', async () => {
    installApi({ list: listStub([account(6)]), relations: () => Promise.resolve([]) });
    const screen = await render(<AccountsPage />);

    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    await expect.element(panel.getByText('No relations')).toBeVisible();
    const value = panel.getByText('Account Number', { exact: true }).element().nextElementSibling!;
    expect(value.textContent).toBe('\u2014');
  });

  it('Account Details lists the cards of the account, active first, and a card opens Cards filtered by the account', async () => {
    const card = (id: number, fields: Record<string, unknown>) => ({
      id,
      account_id: 4,
      name: 'Black',
      currency: 'UAH',
      last_four: '0727',
      status: 'active' as const,
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
      ...fields,
    });
    const cardsOf = vi.fn(() =>
      Promise.resolve([
        card(2, {}),
        card(3, { name: 'White', currency: null, last_four: '0833' }),
        card(1, { last_four: '0411', status: 'closed' }),
      ]),
    );
    installFakeApi({
      currencies: currencyApi,
      institutions: { choices: institutionChoices },
      balanceChecks: { gaps: gapsStub() },
      accounts: { list: listStub([account(4)]), relations: () => Promise.resolve([]) },
      cards: { cardsOf },
    });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <AccountsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    const cards = panel.getByRole('region', { name: 'Cards' });
    await expect.element(cards.getByRole('heading', { name: 'Cards' })).toBeVisible();
    expect(
      cards
        .getByRole('button')
        .elements()
        .map((button) => button.textContent),
    ).toEqual(['Black UAH •• 0727Active', 'White •• 0833Active', 'Black UAH •• 0411Closed']);
    expect(cardsOf).toHaveBeenCalledWith(4);
    await cards.getByRole('button', { name: /0411/ }).click();
    expect(open).toHaveBeenCalledWith({ page: 'data/cards', filters: { account_id: ['4'] } });
  });

  it('Account Details of an account without cards has no Cards section', async () => {
    installFakeApi({
      currencies: currencyApi,
      institutions: { choices: institutionChoices },
      balanceChecks: { gaps: gapsStub() },
      accounts: { list: listStub([account(4)]), relations: () => Promise.resolve([]) },
      cards: { cardsOf: () => Promise.resolve([]) },
    });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    await expect.element(panel.getByText('No relations')).toBeVisible();
    expect(panel.getByRole('region', { name: 'Cards' }).query()).toBeNull();
  });
});

describe('Accounts page Start Balances', () => {
  const saved = () => Promise.resolve({ ok: true as const, data: {} as never });
  const EUR = { date: '2023-06-01', amount: 1200, currency: 'EUR' };
  const USD = { date: '2023-09-14', amount: -300.5, currency: 'USD' };

  /** Opens Add and fills the institution and the name. */
  async function openAdd(screen: Awaited<ReturnType<typeof render>>) {
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Account' });
    await dialog.getByRole('combobox', { name: 'Institution *' }).click();
    await screen.getByRole('option', { name: 'Monobank' }).click();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Main');
    return dialog;
  }

  it('Add has the block Start Balances with No start balances, and Add Start Balance adds a row', async () => {
    installApi({});
    const screen = await render(<AccountsPage />);
    const dialog = await openAdd(screen);
    const block = dialog.getByRole('region', { name: 'Start Balances' });

    await expect.element(block.getByText('No start balances')).toBeVisible();
    await block.getByRole('button', { name: 'Add Start Balance' }).click();
    const row = block.getByRole('group', { name: 'Start balance 1' });
    await expect.element(row.getByRole('textbox', { name: 'Date *' })).toBeVisible();
    await expect.element(row.getByRole('textbox', { name: 'Amount *' })).toBeVisible();
    await expect.element(row.getByRole('combobox', { name: 'Currency *' })).toBeVisible();
    expect(block.getByText('No start balances').query()).toBeNull();
    await row.getByRole('button', { name: 'Remove start balance 1' }).click();
    await expect.element(block.getByText('No start balances')).toBeVisible();
  });

  it('Add sends the filled rows with the account and leaves out a blank row', async () => {
    const create = vi.fn<Api['accounts']['create']>(saved);
    installApi({ create });
    const screen = await render(<AccountsPage />);
    const dialog = await openAdd(screen);
    const block = dialog.getByRole('region', { name: 'Start Balances' });
    const add = block.getByRole('button', { name: 'Add Start Balance' });
    await add.click();
    await add.click();
    await add.click();
    const first = block.getByRole('group', { name: 'Start balance 1' });
    await first.getByRole('textbox', { name: 'Date *' }).fill('2023-06-01');
    await first.getByRole('textbox', { name: 'Amount *' }).fill('1200');
    await first.getByRole('combobox', { name: 'Currency *' }).click();
    await screen.getByRole('option', { name: 'EUR EUR' }).click();
    // The second row stays blank; the third is below zero.
    const third = block.getByRole('group', { name: 'Start balance 3' });
    await third.getByRole('textbox', { name: 'Date *' }).fill('2023-09-14');
    await third.getByRole('textbox', { name: 'Amount *' }).fill('-300,5');
    await third.getByRole('combobox', { name: 'Currency *' }).click();
    await screen.getByRole('option', { name: 'USD USD' }).click();

    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create.mock.lastCall?.[0]).toMatchObject({ name: 'Main', currency: null, start_balances: [EUR, USD] });
  });

  it('on an account with a currency the row has that currency disabled, and Add Start Balance is disabled after one row', async () => {
    const create = vi.fn<Api['accounts']['create']>(saved);
    installApi({ create });
    const screen = await render(<AccountsPage />);
    const dialog = await openAdd(screen);
    await dialog.getByRole('combobox', { name: 'Currency *' }).first().click();
    await screen.getByRole('option', { name: 'USD USD' }).click();
    const block = dialog.getByRole('region', { name: 'Start Balances' });
    const add = block.getByRole('button', { name: 'Add Start Balance' });
    await add.click();

    const row = block.getByRole('group', { name: 'Start balance 1' });
    await expect.element(row.getByRole('combobox', { name: 'Currency *' })).toHaveTextContent('USD');
    await expect.element(row.getByRole('combobox', { name: 'Currency *' })).toBeDisabled();
    await expect.element(add).toBeDisabled();
    await row.getByRole('textbox', { name: 'Date *' }).fill('2024-01-01');
    await row.getByRole('textbox', { name: 'Amount *' }).fill('10');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create.mock.lastCall?.[0]).toMatchObject({
      currency: 'USD',
      start_balances: [{ date: '2024-01-01', amount: 10, currency: 'USD' }],
    });
  });

  it('Edit shows the stored start balances, and a removed row is not sent', async () => {
    const update = vi.fn<Api['accounts']['update']>(saved);
    installApi({ list: listStub([account(1, { start_balances: [EUR, USD] })]), update });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('table', { name: 'Accounts' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Account' });
    const block = dialog.getByRole('region', { name: 'Start Balances' });
    const first = block.getByRole('group', { name: 'Start balance 1' });
    await expect.element(first.getByRole('textbox', { name: 'Date *' })).toHaveValue('2023-06-01');
    await expect.element(first.getByRole('textbox', { name: 'Amount *' })).toHaveValue('1200');
    await expect.element(first.getByRole('combobox', { name: 'Currency *' })).toHaveTextContent('EUR');
    const second = block.getByRole('group', { name: 'Start balance 2' });
    await expect.element(second.getByRole('textbox', { name: 'Amount *' })).toHaveValue('-300.5');

    await first.getByRole('button', { name: 'Remove start balance 1' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall?.[1]).toMatchObject({ start_balances: [USD] });
  });

  it('an issue of a row is shown under its field', async () => {
    const update = vi.fn<Api['accounts']['update']>(() =>
      Promise.resolve({
        ok: false as const,
        issues: [{ field: 'start_balances.1.currency', message: 'Duplicate currency: EUR' }],
      }),
    );
    installApi({ list: listStub([account(1, { start_balances: [EUR, USD] })]), update });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('table', { name: 'Accounts' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Account' });
    await dialog.getByRole('button', { name: 'Save' }).click();

    const second = dialog.getByRole('group', { name: 'Start balance 2' });
    await expect.element(second.getByText('Duplicate currency: EUR')).toBeVisible();
    // Said under the field only, not at the top of the dialog.
    expect(dialog.getByText('Duplicate currency: EUR').elements()).toHaveLength(1);
    await second.getByRole('textbox', { name: 'Amount *' }).fill('5');
    await expect.element(dialog.getByText('Duplicate currency: EUR')).not.toBeInTheDocument();
  });

  it('a change of the currency of the account clears the issues of the rows', async () => {
    const update = vi.fn<Api['accounts']['update']>(() =>
      Promise.resolve({
        ok: false as const,
        issues: [{ field: 'start_balances.1.currency', message: 'Duplicate currency: EUR' }],
      }),
    );
    installApi({ list: listStub([account(1, { start_balances: [EUR, USD] })]), update });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('table', { name: 'Accounts' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Account' });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByText('Duplicate currency: EUR')).toBeVisible();

    await dialog.getByRole('combobox', { name: 'Currency *' }).first().click();
    await screen.getByRole('option', { name: 'USD USD' }).click();
    await expect.element(dialog.getByText('Duplicate currency: EUR')).not.toBeInTheDocument();
  });

  it('Account Details lists the start balances', async () => {
    installApi({
      list: listStub([account(1, { start_balances: [EUR, USD] })]),
      relations: () => Promise.resolve([]),
    });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    const section = panel.getByRole('region', { name: 'Start Balances' });
    await expect.element(section).toBeVisible();
    expect(
      section
        .getByRole('listitem')
        .elements()
        .map((item) => item.textContent),
    ).toEqual(['2023-06-011,200.00 EUR', '2023-09-14-300.50 USD']);
  });

  it('Account Details of an account without start balances has no such section', async () => {
    installApi({ relations: () => Promise.resolve([]) });
    const screen = await render(<AccountsPage />);
    await screen.getByRole('table', { name: 'Accounts' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Account Details' });
    await expect.element(panel.getByText('Monobank')).toBeVisible();
    expect(panel.getByRole('region', { name: 'Start Balances' }).query()).toBeNull();
  });

  it('the export offers Start Date, Start Amount, and Start Currency', async () => {
    const exported = vi.fn<Api['accounts']['export']>(() => Promise.resolve({ ok: true as const, data: [[]] }));
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/x.csv' } }),
    );
    installFakeApi({
      currencies: currencyApi,
      institutions: { choices: institutionChoices },
      accounts: { list: listStub([account(1, { start_balances: [EUR] })]), export: exported },
      cards: { cardsOf: () => Promise.resolve([]) },
      balanceChecks: { gaps: gapsStub() },
      files: { saveCsv },
    });
    const screen = await render(<AccountsPage />);
    const table = screen.getByRole('table', { name: 'Accounts' });
    await expect.element(table.getByText('Black')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => exported.mock.lastCall?.[1]).not.toContain('start_date');

    await screen.getByRole('button', { name: 'Default columns' }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Start Balances' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(table.getByText('1,200.00 EUR')).toBeVisible();
    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect
      .poll(() => saveCsv.mock.lastCall?.[1]?.[0].slice(-3))
      .toEqual(['Start Date', 'Start Amount', 'Start Currency']);
    expect(exported.mock.lastCall?.[1].slice(-3)).toEqual(['start_date', 'start_amount', 'start_currency']);
  });
});

describe('Accounts page coverage warning', () => {
  const YEAR = { from: '2026-01-01', to: '2026-12-31' };
  const mark = 'Not covered by statements';
  const april = { from: '2026-04-01', to: '2026-04-30' };

  it('an account with a gap has the icon after its name, and an account without one has none', async () => {
    const gaps = gapsStub([{ account_id: 1, gaps: [april], in_balance_check: true }]);
    installApi({ list: listStub([account(1), account(2, { name: 'White' })]) }, gaps);
    const screen = await render(<AccountsPage period={YEAR} />);
    const rows = screen.getByRole('table', { name: 'Accounts' }).getByRole('row');
    await expect.element(rows.filter({ hasText: 'Black' }).getByRole('button', { name: mark })).toBeVisible();
    expect(rows.filter({ hasText: 'White' }).getByRole('button', { name: mark }).query()).toBeNull();
    expect(gaps).toHaveBeenLastCalledWith(YEAR);
  });

  it('the tooltip lists the first three gaps without the year and how many more; with all years the dates have the year', async () => {
    const months = ['02', '04', '06', '08', '10'].map((m) => ({ from: `2026-${m}-01`, to: `2026-${m}-20` }));
    installApi({}, gapsStub([{ account_id: 1, gaps: months, in_balance_check: true }]));
    const screen = await render(<AccountsPage period={YEAR} />);
    const icon = screen.getByRole('button', { name: mark });
    await icon.hover();
    const lines = async () =>
      [...(await shownTooltip(screen)).element().querySelectorAll('.block')].map((line) => line.textContent);
    await expect
      .poll(lines)
      .toEqual(['Not covered by statements:', '1 Feb - 20 Feb', '1 Apr - 20 Apr', '1 Jun - 20 Jun', 'and 2 more']);

    await screen.rerender(<AccountsPage />);
    await expect.poll(async () => (await lines())[1]).toBe('1 Feb 2026 - 20 Feb 2026');
  });

  it('a click on the icon asks for Balance Check of the account with the year kept, and does not open Account Details', async () => {
    installApi({}, gapsStub([{ account_id: 1, gaps: [april], in_balance_check: true }]));
    const open = vi.fn<(target: PageFilters) => void>();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <AccountsPage period={YEAR} />
      </PageLinksContext>,
    );
    await screen.getByRole('button', { name: mark }).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/balances', filters: { account_id: ['1'] }, keepYear: true }]]);
    expect(screen.getByRole('complementary').query()).toBeNull();
  });

  it('the icon of an account without a row in Balance Check is not a button', async () => {
    installApi({}, gapsStub([{ account_id: 1, gaps: [april], in_balance_check: false }]));
    const screen = await render(<AccountsPage period={YEAR} />);
    await expect.element(screen.getByRole('img', { name: mark })).toBeVisible();
    expect(screen.getByRole('button', { name: mark }).query()).toBeNull();
  });

  it('another year loads the gaps again and keeps the page of rows and the selection', async () => {
    const gaps = gapsStub();
    const list = vi.fn<Api['accounts']['list']>((options) => {
      const page = options?.page ?? 1;
      const items = page === 1 ? Array.from({ length: 10 }, (_, i) => account(i + 1)) : [account(11, { name: 'Last' })];
      return Promise.resolve({ items, total: 11, totalPages: 2, page, size: 10 });
    });
    installApi({ list }, gaps);
    const screen = await render(<AccountsPage period={YEAR} />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    const table = screen.getByRole('table', { name: 'Accounts' });
    await expect.element(table.getByText('Last')).toBeVisible();
    await table.getByRole('checkbox', { name: 'Select row' }).click();

    const before = { from: '2025-01-01', to: '2025-12-31' };
    await screen.rerender(<AccountsPage period={before} />);
    await expect.poll(() => gaps.mock.lastCall).toEqual([before]);
    await expect.poll(() => list.mock.lastCall?.[0]?.page).toBe(2);
    await expect.element(table.getByText('Last')).toBeVisible();
    await expect.element(table.getByRole('checkbox', { name: 'Select row' })).toBeChecked();
  });

  it('a write on the page loads the gaps again', async () => {
    const gaps = gapsStub();
    installApi(
      { batchDelete: () => Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }) },
      gaps,
    );
    const screen = await render(<AccountsPage period={YEAR} />);
    await screen.getByRole('table', { name: 'Accounts' }).getByRole('button', { name: 'Delete' }).click();
    const loads = gaps.mock.calls.length;
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
    await expect.poll(() => gaps.mock.calls.length).toBe(loads + 1);
  });
});
