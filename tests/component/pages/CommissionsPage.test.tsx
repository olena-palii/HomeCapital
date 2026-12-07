import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { CommissionsPage } from '../../../src/pages/CommissionsPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type CommissionRow = Awaited<ReturnType<Api['commissions']['list']>>['items'][number];

/** A stored commission of 2025, in EUR, converted into EUR. */
const commission = (id: number, fields: Partial<CommissionRow> = {}): CommissionRow => ({
  id,
  date: '2025-03-10',
  original_amount: 2.5,
  original_currency: 'EUR',
  amount: 2.5,
  currency: 'EUR',
  rate_match: 'exact',
  type: 'atm',
  income_id: null,
  transfer_id: null,
  investment_id: null,
  crypto_investment_id: null,
  dividend_id: null,
  record: null,
  investment: false,
  withheld: true,
  institution_id: null,
  institution: null,
  description: 'Withdrawal',
  refund_of_id: null,
  transaction_id: null,
  account_id: null,
  external: false,
  account: null,
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** Cash and the banks and brokers of Banks & Brokers, as `institutions.choices` answers them. */
const institutionChoices = vi.fn<Api['institutions']['choices']>(() =>
  Promise.resolve(
    [
      { id: 9, code: null, name: 'Cash', kind: 'cash' as const },
      { id: 2, code: 'IBKR', name: 'Interactive Brokers', kind: 'broker' as const },
      { id: 1, code: null, name: 'Monobank', kind: 'bank' as const },
    ].map((row) => ({ ...row, created_at: 0, updated_at: 0, origin: 'preloaded' as const })),
  ),
);

type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];

/** An account as `accounts.choices` answers it: by default an active multi-currency account. */
const account = (id: number, fields: Partial<AccountChoice>): AccountChoice => ({
  id,
  institution_id: 1,
  identifiers: [],
  institution_name: 'Monobank',
  institution_kind: 'bank',
  name: 'Black',
  label: 'Monobank - Black',
  currency: null,
  type: 'account',
  last_four: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** The card Black of the bank Monobank and the account Main of the broker Interactive Brokers. */
const accountChoices = () =>
  Promise.resolve([
    account(11, { type: 'card', last_four: '1234', label: 'Monobank - Black •• 1234' }),
    account(12, {
      institution_id: 2,
      institution_name: 'Interactive Brokers',
      institution_kind: 'broker',
      name: 'Main',
      label: 'Interactive Brokers - Main',
    }),
  ]);

/** A `commissions.list` that answers with these rows and a summary in EUR, recording every request. */
const listStub = (items: CommissionRow[] = [commission(1)]) =>
  vi.fn<Api['commissions']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: { totalAmount: 2.5, currency: 'EUR', unconverted: 0 },
    }),
  );

/** The names of the currencies of the fake backend. */
const names: Record<string, string> = { EUR: 'Euro', UAH: 'Ukrainian Hryvnia', USD: 'US Dollar' };

/** Every currency of the backend; the defaults are EUR, USD, UAH. */
const currencyApi = {
  list: () =>
    Promise.resolve({
      items: ['EUR', 'UAH', 'USD'].map((code, index) => ({
        id: index + 1,
        code,
        name: names[code],
        symbol: code,
        default: true,
        priority: null,
        created_at: 0,
        updated_at: 0,
        origin: 'preloaded' as const,
      })),
      total: 3,
      totalPages: 1,
      page: 1,
      size: 1000,
      defaultCount: 3,
    }),
};

/** Sets `window.api` with a `commissions.list` of one commission, no original currencies, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    currencies: currencyApi,
    ...stubs,
    institutions: { choices: institutionChoices, ...stubs.institutions },
    accounts: { choices: () => Promise.resolve([]), ...stubs.accounts },
    commissions: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve([]),
      options: () => Promise.resolve([]),
      ...stubs.commissions,
    },
  });

/** The page for 2025 in EUR. */
const page = () => (
  <CommissionsPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }} onWrite={() => {}} />
);

/** Today's local date as `YYYY-MM-DD`. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('Commissions page', () => {
  it('shows "Total Commissions" and the columns Date, Account, Amount, Ccy, Type, Investment, Withheld, Institution, Description', async () => {
    installApi({ commissions: { list: listStub([commission(1, { type: 'broker', investment: true })]) } });

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Commissions');
    await expect.element(screen.getByText('Total Commissions')).toBeVisible();
    const table = screen.getByRole('table', { name: 'Commissions' });
    await expect.element(table.getByText('Withdrawal')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual([
      'Date',
      'Account',
      'Amount',
      'Ccy',
      'Type',
      'Investment',
      'Withheld',
      'Institution',
      'Description',
    ]);
  });

  it('Type shows a badge with the icon of the type, "Unknown" without an icon; Investment shows as a flag column', async () => {
    const types = ['atm', 'banking', 'broker', 'unknown'] as const;
    installApi({
      commissions: {
        list: listStub(
          types.map((type, index) => commission(index + 1, { type, investment: type === 'broker', withheld: false })),
        ),
      },
    });

    const screen = await render(page());

    const table = screen.getByRole('table', { name: 'Commissions' });
    await expect.element(table.getByText('Withdrawal').first()).toBeVisible();
    // Unknown is also the account of every commission here: the badge of the type is the last of them.
    const iconOf = (label: string) => {
      const badge = table.getByText(label, { exact: true }).last().element().closest('[data-badge]')!;
      expect(badge.querySelector('[data-dot]')).toBeNull();
      return badge.querySelector('svg')?.innerHTML ?? null;
    };
    const icons = ['ATM', 'Banking', 'Broker'].map(iconOf);
    // Each type has an icon of its own.
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(3);
    expect(iconOf('Unknown')).toBeNull();
    await expect.element(table.getByRole('cell').getByRole('img', { name: 'Yes' })).toBeVisible();
  });

  it('Withheld is a flag column, the details name it Withholding Commission, and its filter sends withheld', async () => {
    const list = listStub([commission(1, { investment: true, withheld: false, description: 'Custody' })]);
    installApi({ commissions: { list } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Commissions' });

    await expect.element(table.getByRole('columnheader', { name: 'Withheld' })).toBeVisible();
    await expect.element(table.getByRole('cell').getByRole('img', { name: 'No' })).toBeVisible();
    await screen.getByRole('button', { name: 'Filters' }).click();
    const group = screen.getByRole('group', { name: 'Withheld' });
    await group.getByRole('radio', { name: 'No' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ withheld: 'no' });
    await group.getByRole('radio', { name: 'All' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ withheld: 'all' });
    await userEvent.keyboard('{Escape}');

    await browser.viewport(1280, 800);
    await table.getByText('Custody', { exact: true }).click();
    const panel = screen.getByRole('complementary', { name: 'Commission Details' });
    await expect.element(panel.getByText('Withholding Commission', { exact: true })).toBeVisible();
    await browser.viewport(414, 896);
  });

  it('Institution shows the kind icon and the name of the institution, and nothing without one', async () => {
    const rows = [
      commission(1, {
        type: 'broker',
        institution_id: 2,
        institution: 'IBKR',
        institution_name: 'Interactive Brokers',
        institution_kind: 'broker',
        description: 'Trade',
      }),
      commission(2, {
        institution_id: 1,
        institution: 'Monobank',
        institution_name: 'Monobank',
        institution_kind: 'bank',
        description: 'Cash out',
      }),
      commission(3, { description: 'No one' }),
    ];
    installApi({ commissions: { list: listStub(rows) } });
    const screen = await render(page());
    const row = (text: string) => screen.getByRole('row').filter({ hasText: text });
    await expect.element(row('Trade').getByText('Interactive Brokers')).toBeVisible();
    await expect.element(row('Trade').getByRole('img', { name: 'Broker' })).toBeVisible();
    await expect.element(row('Cash out').getByRole('img', { name: 'Bank' })).toBeVisible();
    expect(
      row('No one')
        .getByRole('img', { name: /Bank|Broker/ })
        .elements(),
    ).toHaveLength(0);
  });

  it('the Types dropdown offers ATM, Banking, Broker, Unknown and sends the chosen types', async () => {
    const list = listStub();
    installApi({ commissions: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    const group = screen.getByRole('group', { name: 'Types' });
    await expect.element(group.getByRole('button')).toHaveTextContent('All types');
    await group.getByRole('button').click();
    const labels = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent)
      .filter((name) => name !== 'Select all');
    expect(labels).toEqual(['ATM', 'Banking', 'Broker', 'Unknown']);
    await screen.getByRole('menuitemcheckbox', { name: 'ATM' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Banking' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ type: ['atm', 'banking'] });
  });
  it('the Institutions filter, before Types, lists the institutions of the commissions with their kind icons and sends the chosen ids', async () => {
    const list = listStub();
    const options = vi.fn<Api['commissions']['options']>(() => Promise.resolve(['2']));
    installApi({ commissions: { list, options } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    const institutions = screen.getByRole('group', { name: 'Institutions' });
    const type = screen.getByRole('group', { name: 'Types' }).element();
    expect(institutions.element().compareDocumentPosition(type) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await institutions.getByRole('combobox').click();
    const offered = screen
      .getByRole('option')
      .elements()
      .map((item) => item.textContent);
    expect(offered.filter((name) => name !== 'Select all')).toEqual(['Interactive Brokers']);
    expect(options).toHaveBeenCalledWith('institution_id');
    const ibkr = screen.getByRole('option', { name: 'Interactive Brokers' });
    expect(ibkr.element().querySelector('svg')).not.toBeNull();
    await ibkr.click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [2] });
  });
});

describe('Commissions page account filters', () => {
  it('keeps its Institutions filter and adds Account Type and Accounts, with Unknown and External among the accounts', async () => {
    const list = listStub();
    installApi({
      accounts: { choices: accountChoices },
      commissions: {
        list,
        options: (column: string) => Promise.resolve(column === 'account_id' ? ['11', '12'] : ['1']),
      },
    });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    // One Institutions filter: the institution of a commission with an account is the one of the account.
    expect(screen.getByRole('group', { name: 'Institutions' }).elements()).toHaveLength(1);
    await screen.getByRole('group', { name: 'Account Type' }).getByRole('button', { name: 'Card' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_type: ['card'], account_id: [] });
    await screen.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Unknown' })).toBeVisible();
    // The accounts of the chosen type, after Select all, Unknown, and External.
    const offered = screen
      .getByRole('option')
      .elements()
      .map((item) => item.getAttribute('aria-label') ?? item.textContent)
      .slice(1);
    expect(offered).toEqual(['Unknown', 'External', 'Monobank - Black •• 1234']);
    await screen.getByRole('option', { name: 'Unknown' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [null], institution_id: [] });
  });
});

describe('Commissions page filters of the account', () => {
  it('the Institutions filter lists Cash for a commission on an account of Cash', async () => {
    installApi({ commissions: { options: () => Promise.resolve(['9', '1']) } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    const offered = screen
      .getByRole('option')
      .elements()
      .map((item) => item.textContent);
    expect(offered.filter((name) => name !== 'Select all')).toEqual(['Cash', 'Monobank']);
  });

  it('choosing an institution keeps only the chosen accounts of it', async () => {
    const list = listStub();
    installApi({
      accounts: { choices: accountChoices },
      commissions: {
        list,
        options: (column: string) => Promise.resolve(column === 'account_id' ? ['11', '12'] : ['1', '2']),
      },
    });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Monobank - Black •• 1234' }).click();
    await screen.getByRole('option', { name: 'Unknown' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [null, 11] });
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Interactive Brokers' }).click();

    // The card of Monobank is not offered any more; Unknown stays.
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [2], account_id: [null] });
  });
});

describe('Commissions page Add / Bulk Update', () => {
  it('Add opens with Unknown as the type and Investment unchecked', async () => {
    installApi();
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Add' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Unknown');
    await expect.element(dialog.getByRole('checkbox', { name: 'Investment' })).not.toBeChecked();
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue(today());
  });

  it('Add has Withholding Commission after Investment, checked, and Save sends it', async () => {
    const create = vi.fn<Api['commissions']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ commissions: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    const box = dialog.getByRole('checkbox', { name: 'Withholding Commission' });

    await expect.element(box).toBeChecked();
    const boxes = dialog.getByRole('checkbox').elements();
    const investment = dialog.getByRole('checkbox', { name: 'Investment' }).element();
    expect(boxes.indexOf(box.element())).toBe(boxes.indexOf(investment) + 1);
    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown' }).click();
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('3');
    await box.click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ withheld: false });
  });

  it('picking External checks Withholding Commission and disables it; picking an account enables it and leaves it checked', async () => {
    const create = vi.fn<Api['commissions']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ accounts: { choices: accountChoices }, commissions: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    const box = dialog.getByRole('checkbox', { name: 'Withholding Commission' });
    const pick = async (name: string) => {
      await dialog.getByRole('combobox', { name: 'Account *' }).click();
      await screen.getByRole('option', { name }).click();
    };

    await box.click();
    await expect.element(box).not.toBeChecked();
    await pick('External');
    await expect.element(box).toBeChecked();
    await expect.element(box).toBeDisabled();
    await pick('Monobank - Black •• 1234');
    await expect.element(box).toBeChecked();
    await expect.element(box).toBeEnabled();
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('3');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => create.mock.lastCall?.[0])
      .toMatchObject({ account_id: 11, external: false, withheld: true });
  });

  it('Add with type Broker checks Investment and disables it', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    const investment = dialog.getByRole('checkbox', { name: 'Investment' });

    await dialog.getByRole('combobox', { name: 'Type' }).click();
    await screen.getByRole('option', { name: 'Broker' }).click();

    await expect.element(investment).toBeChecked();
    await expect.element(investment).toBeDisabled();
  });

  it('Edit of a commission linked to a dividend or an investment checks Investment and disables it; of another, leaves it enabled', async () => {
    const rows = [
      commission(1, { type: 'banking', dividend_id: 5, description: 'On dividend' }),
      commission(2, { investment_id: 7, description: 'On investment' }),
      commission(3, { income_id: 9, description: 'On income' }),
    ];
    installApi({ commissions: { list: listStub(rows) } });
    const screen = await render(page());
    await expect.element(screen.getByText('On dividend')).toBeVisible();

    for (const [index, linked] of [true, true, false].entries()) {
      await screen.getByRole('button', { name: 'Edit' }).nth(index).click();
      const dialog = screen.getByRole('dialog', { name: 'Edit Commission' });
      const investment = dialog.getByRole('checkbox', { name: 'Investment' });
      if (linked) {
        await expect.element(investment).toBeChecked();
        await expect.element(investment).toBeDisabled();
      } else {
        await expect.element(investment).not.toBeChecked();
        await expect.element(investment).toBeEnabled();
      }
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect.element(dialog).not.toBeInTheDocument();
    }
  });

  it('Edit of a linked commission: unchecking Withholding Commission, which unlinks it, enables Investment, and Save sends it unchecked', async () => {
    const row = commission(1, { type: 'banking', investment: true, dividend_id: 5, description: 'On dividend' });
    const update = vi.fn<Api['commissions']['update']>(() => Promise.resolve({ ok: true as const, data: row }));
    installApi({ commissions: { list: listStub([row]), update } });
    const screen = await render(page());
    await expect.element(screen.getByText('On dividend')).toBeVisible();
    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Commission' });
    const investment = dialog.getByRole('checkbox', { name: 'Investment' });

    await dialog.getByRole('checkbox', { name: 'Withholding Commission' }).click();
    await expect.element(investment).toBeEnabled();
    await expect.element(investment).toBeChecked();
    await investment.click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => update.mock.lastCall?.[1]).toMatchObject({ withheld: false, investment: false });
  });

  it('Edit of a linked Broker commission: another type, or an account of no broker, keeps Investment checked, and Save sends it', async () => {
    const row = commission(1, {
      type: 'broker',
      investment: true,
      investment_id: 7,
      institution_id: 2,
      account_id: 12,
      description: 'On investment',
    });
    const update = vi.fn<Api['commissions']['update']>(() => Promise.resolve({ ok: true as const, data: row }));
    installApi({ accounts: { choices: accountChoices }, commissions: { list: listStub([row]), update } });
    const screen = await render(page());
    await expect.element(screen.getByText('On investment')).toBeVisible();

    for (const change of ['type', 'account'] as const) {
      await screen.getByRole('button', { name: 'Edit' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Edit Commission' });
      const investment = dialog.getByRole('checkbox', { name: 'Investment' });
      if (change === 'type') {
        await dialog.getByRole('combobox', { name: 'Type' }).click();
        await screen.getByRole('option', { name: 'Banking' }).click();
      } else {
        await dialog.getByRole('combobox', { name: 'Account *' }).click();
        await screen.getByRole('option', { name: 'Monobank - Black •• 1234' }).click();
        await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Unknown');
      }
      await expect.element(investment).toBeChecked();
      await expect.element(investment).toBeDisabled();
      // Unlinking it in the same edit leaves the flag it shows, which may then be changed.
      await dialog.getByRole('checkbox', { name: 'Withholding Commission' }).click();
      await expect.element(investment).toBeChecked();
      await dialog.getByRole('checkbox', { name: 'Withholding Commission' }).click();
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect.poll(() => update.mock.calls.length).toBe(change === 'type' ? 1 : 2);
      expect(update.mock.lastCall?.[1]).toMatchObject({ investment: true });
      await expect.element(dialog).not.toBeInTheDocument();
    }
  });

  it('the form has no Institution field; Broker is offered for an account of a broker and for no account, and another account on a Broker commission sets Unknown', async () => {
    const create = vi.fn<Api['commissions']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ accounts: { choices: accountChoices }, commissions: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    const type = dialog.getByRole('combobox', { name: 'Type' });
    const accountField = dialog.getByRole('combobox', { name: 'Account *' });
    const types = async () => {
      await type.click();
      const offered = screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent);
      // Closes the list on the type the commission has.
      await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
      return offered;
    };
    const pick = async (name: string) => {
      await accountField.click();
      await screen.getByRole('option', { name }).click();
    };

    expect(dialog.getByRole('combobox', { name: 'Institution' }).elements()).toHaveLength(0);
    // No account yet: every type.
    expect(await types()).toEqual(['ATM', 'Banking', 'Broker', 'Unknown']);
    await pick('Monobank - Black •• 1234');
    expect(await types()).toEqual(['ATM', 'Banking', 'Unknown']);
    await pick('Unknown');
    expect(await types()).toEqual(['ATM', 'Banking', 'Broker', 'Unknown']);
    await pick('Interactive Brokers - Main');
    await type.click();
    await screen.getByRole('option', { name: 'Broker' }).click();
    const investment = dialog.getByRole('checkbox', { name: 'Investment' });
    await expect.element(investment).toBeChecked();
    // A card of a bank takes no Broker commission: the type goes back to Unknown, and it is no investment.
    await pick('Monobank - Black •• 1234');
    await expect.element(type).toHaveTextContent('Unknown');
    await expect.element(investment).not.toBeChecked();

    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('3');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => create.mock.lastCall?.[0])
      .toMatchObject({ account_id: 11, type: 'unknown', investment: false });
    expect(create.mock.lastCall?.[0]).not.toHaveProperty('institution_id');
  });

  it('Bulk Update offers Date, Account, Original Currency, Type, Investment, Withholding Commission, and Description, and no Institution; Type starts with the type the commissions share, else empty', async () => {
    const batchValues = vi
      .fn<Api['commissions']['batchValues']>()
      .mockResolvedValueOnce({ ok: true, data: { type: 'unknown', date: null } })
      .mockResolvedValue({ ok: true, data: { type: null, date: null } });
    installApi({ commissions: { batchValues } });
    const screen = await render(page());
    await expect.element(screen.getByText('Withdrawal')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();

    await screen.getByRole('button', { name: 'Update' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual([
      'Date',
      'Account',
      'Original Currency',
      'Type',
      'Investment',
      'Withholding Commission',
      'Description',
    ]);
    await dialog.getByRole('checkbox', { name: 'Update Type' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Unknown');
    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /Date/ })).toHaveValue('');

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await screen.getByRole('button', { name: 'Update' }).click();
    await dialog.getByRole('checkbox', { name: 'Update Type' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Select type...');
  });

  it('Bulk Update: Investment starts with what the commissions share, and unchecked when they differ', async () => {
    const batchValues = vi
      .fn<Api['commissions']['batchValues']>()
      .mockResolvedValueOnce({ ok: true, data: { type: 'atm', investment: true } })
      .mockResolvedValue({ ok: true, data: { type: 'atm', investment: null } });
    installApi({ commissions: { batchValues } });
    const screen = await render(page());
    await expect.element(screen.getByText('Withdrawal')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    await screen.getByRole('button', { name: 'Update' }).click();
    await dialog.getByRole('checkbox', { name: 'Update Investment' }).click();
    await expect.element(dialog.getByRole('checkbox', { name: 'Investment', exact: true })).toBeChecked();
    await expect.element(dialog.getByRole('checkbox', { name: 'Investment', exact: true })).toBeEnabled();

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await screen.getByRole('button', { name: 'Update' }).click();
    await dialog.getByRole('checkbox', { name: 'Update Investment' }).click();
    await expect.element(dialog.getByRole('checkbox', { name: 'Investment', exact: true })).not.toBeChecked();
  });

  it('Bulk Update: choosing the type Broker shows Investment checked and disabled', async () => {
    const batchValues = vi
      .fn<Api['commissions']['batchValues']>()
      .mockResolvedValue({ ok: true, data: { type: null, investment: false } });
    installApi({ commissions: { batchValues } });
    const screen = await render(page());
    await expect.element(screen.getByText('Withdrawal')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await dialog.getByRole('checkbox', { name: 'Update Investment' }).click();
    const investment = dialog.getByRole('checkbox', { name: 'Investment', exact: true });
    await expect.element(investment).not.toBeChecked();

    await dialog.getByRole('checkbox', { name: 'Update Type' }).click();
    await dialog.getByRole('combobox', { name: 'Type' }).click();
    await screen.getByRole('option', { name: 'Broker' }).click();

    await expect.element(investment).toBeChecked();
    await expect.element(investment).toBeDisabled();
  });

  it('Bulk Update of commissions that are all Broker shows Investment checked and disabled', async () => {
    const batchValues = vi
      .fn<Api['commissions']['batchValues']>()
      .mockResolvedValue({ ok: true, data: { type: 'broker', investment: true } });
    installApi({ commissions: { batchValues } });
    const screen = await render(page());
    await expect.element(screen.getByText('Withdrawal')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await dialog.getByRole('checkbox', { name: 'Update Investment' }).click();
    const investment = dialog.getByRole('checkbox', { name: 'Investment', exact: true });
    await expect.element(investment).toBeChecked();
    await expect.element(investment).toBeDisabled();
  });
});

describe('Commissions page details', () => {
  it('a click on a row opens Commission Details with Type, Investment, Withholding Commission, and Institution; no institution is a dash', async () => {
    const rows = [
      commission(1, {
        type: 'broker',
        investment: true,
        institution_id: 2,
        institution: 'IBKR',
        institution_name: 'Interactive Brokers',
        institution_kind: 'broker',
        description: 'Trade',
      }),
      commission(2, { description: 'No one' }),
    ];
    installApi({ commissions: { list: listStub(rows) } });
    const screen = await render(page());
    const panel = screen.getByRole('complementary', { name: 'Commission Details' });
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);

    // Wide enough for the panel to leave the table in reach.
    await browser.viewport(1280, 800);
    await screen.getByRole('table', { name: 'Commissions' }).getByText('Trade', { exact: true }).click();
    await expect.element(panel).toBeVisible();
    expect(terms()).toEqual([
      ['Account', 'Unknown'],
      ['Date', '2025-03-10'],
      ['Original Amount', '2.50 EUR'],
      ['Type', 'Broker'],
      ['Investment', 'Yes'],
      ['Withholding Commission', 'Yes'],
      ['Institution', 'Interactive Brokers'],
      ['Description', 'Trade'],
    ]);
    await expect.element(panel.getByRole('img', { name: 'Broker' })).toBeVisible();
    // The description is under the panel: the date of the row is in reach.
    await screen.getByRole('row').filter({ hasText: 'No one' }).getByText('2025-03-10').click();
    await expect.poll(() => terms()[6]).toEqual(['Institution', '\u2014']);
    await browser.viewport(414, 896);
  });

  it('import: with the type set by hand to Broker the preview reads Investment Yes and Type Broker', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(['Date,Amount,Currency\n2025-03-10,2.50,EUR\n'], 'commissions.csv', { type: 'text/csv' });
    await browser.getByLabelText('CSV file').upload(file);
    const setValue = async (field: string) => {
      await wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }).click();
      await screen.getByRole('option', { name: 'Set a value' }).click();
      return wizard.getByRole('group', { name: `Value for ${field}` });
    };
    const investment = await setValue('Investment');
    const type = await setValue('Type');
    await type.getByRole('combobox', { name: 'Type' }).click();
    await screen.getByRole('option', { name: 'Broker' }).click();
    await expect.element(investment.getByRole('checkbox', { name: 'Investment' })).toBeChecked();

    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();

    const table = wizard.getByRole('table').element();
    const headers = [...table.querySelectorAll('th')].map((cell) => cell.textContent);
    const cells = [...table.querySelectorAll('tbody td')].map((cell) => cell.textContent);
    expect(cells[headers.indexOf('Investment')]).toBe('Yes');
    // A type set by hand reads as in the table, not as its code.
    expect(cells[headers.indexOf('Type')]).toBe('Broker');
  });
});

describe('Commissions page record of a commission', () => {
  const record = {
    table: 'transfers' as const,
    id: 7,
    label: 'Black -> Wise',
    parts: [
      { date: '2025-03-10', amount: 100, currency: 'EUR' },
      { date: '2025-03-12', amount: 2500, currency: 'CZK' },
    ],
  };
  const linked = () => commission(1, { transfer_id: 7, record, description: 'Linked one' });
  const free = () => commission(2, { description: 'Free one' });
  /** Opens the details of a row by its description. */
  const openDetails = async (description: string) => {
    const screen = await render(page());
    await browser.viewport(1280, 800);
    await screen.getByRole('table', { name: 'Commissions' }).getByText(description, { exact: true }).click();
    return { screen, panel: screen.getByRole('complementary', { name: 'Commission Details' }) };
  };

  it('a commission that is not a withholding commission has no Linked or Unlinked and no For section', async () => {
    installApi({ commissions: { list: listStub([commission(3, { withheld: false, description: 'Custody' })]) } });
    const { panel } = await openDetails('Custody');

    await expect.element(panel.getByRole('button', { name: 'Edit' })).toBeVisible();
    expect(panel.getByText(/^(Linked|Unlinked)$/).elements()).toHaveLength(0);
    expect(panel.getByRole('region', { name: 'Commission For' }).elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('the For column is hidden until ticked; the details show Linked and the record as a card in Commission For', async () => {
    installApi({ commissions: { list: listStub([linked()]) } });
    const { screen, panel } = await openDetails('Linked one');

    expect(screen.getByRole('columnheader', { name: 'For' }).elements()).toHaveLength(0);
    await expect.element(panel.getByText('Linked', { exact: true })).toBeVisible();
    await expect
      .element(panel.getByRole('region', { name: 'Commission For' }).getByRole('listitem'))
      .toHaveTextContent('TransferBlack -> Wise100.00 EUR2025-03-102,500.00 CZK2025-03-12');
    // The record is in its section, not among the values.
    expect([...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent)).not.toContain('For');
    await browser.viewport(414, 896);
  });

  it('a commission without a record shows Unlinked and No linked transaction; Link opens the chooser and links the chosen record', async () => {
    const list = listStub([free()]);
    const records = vi.fn<Api['fees']['records']>((_kind, _id, table) =>
      Promise.resolve({
        ok: true,
        data:
          table === 'incomes'
            ? [
                {
                  table: 'incomes',
                  id: 4,
                  label: 'Salary',
                  parts: [{ date: '2025-03-10', amount: 1500, currency: 'EUR' }],
                },
              ]
            : [record],
      }),
    );
    const link = vi.fn<Api['fees']['link']>(() => Promise.resolve({ ok: true, data: 1 }));
    installApi({ commissions: { list }, fees: { records, link } });
    const { screen, panel } = await openDetails('Free one');
    const section = panel.getByRole('region', { name: 'Commission For' });

    await expect.element(panel.getByText('Unlinked', { exact: true })).toBeVisible();
    await expect.element(section.getByText('No linked transaction')).toBeVisible();
    const loads = list.mock.calls.length;
    await section.getByRole('button', { name: 'Link', exact: true }).click();
    const chooser = screen.getByRole('dialog', { name: 'Link Transaction' });
    // An ATM commission is paid for a transfer: the chooser opens on Transfers, with the commission as a card on top.
    await expect.element(chooser.getByRole('radio', { name: 'Transfers' })).toBeChecked();
    await expect
      .element(chooser.getByRole('list', { name: 'This fee' }).getByRole('listitem'))
      .toHaveTextContent('2.50 EURATM2025-03-10This commissionFree one');
    expect(records).toHaveBeenCalledWith('commissions', 2, 'transfers', '');
    await chooser.getByRole('radio', { name: 'Incomes' }).click();
    await chooser.getByRole('listitem').filter({ hasText: 'Salary' }).getByRole('button', { name: 'Link' }).click();

    await expect.poll(() => link.mock.calls).toEqual([['commissions', [2], 'incomes', 4]]);
    await expect.poll(() => chooser.query()).toBeNull();
    // The rows load again, so the panel shows the record.
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(loads);
    await browser.viewport(414, 896);
  });

  it('the chooser opens on Investments for a Broker commission, and on Transfers for Banking and Unknown', async () => {
    for (const [type, table] of [
      ['broker', 'Investments'],
      ['banking', 'Transfers'],
      ['unknown', 'Transfers'],
    ] as const) {
      const records = vi.fn<Api['fees']['records']>(() => Promise.resolve({ ok: true, data: [] }));
      installApi({
        commissions: { list: listStub([commission(2, { type, description: 'Free one' })]) },
        fees: { records },
      });
      const { screen, panel } = await openDetails('Free one');

      await panel
        .getByRole('region', { name: 'Commission For' })
        .getByRole('button', { name: 'Link', exact: true })
        .click();

      const chooser = screen.getByRole('dialog', { name: 'Link Transaction' });
      await expect.element(chooser.getByRole('radio', { name: table })).toBeChecked();
      expect(records.mock.calls[0][2]).toBe(table.toLowerCase());
      await screen.unmount();
    }
    await browser.viewport(414, 896);
  });

  it('another table keeps the records shown, with Link disabled, until its own arrive: the dialog does not jump', async () => {
    let answer: (records: (typeof record)[]) => void = () => {};
    const records = vi.fn<Api['fees']['records']>((_kind, _id, table) =>
      table === 'transfers'
        ? Promise.resolve({ ok: true, data: [record] })
        : new Promise((resolve) => {
            answer = (data) => resolve({ ok: true, data });
          }),
    );
    installApi({ commissions: { list: listStub([free()]) }, fees: { records } });
    const { screen, panel } = await openDetails('Free one');
    await panel
      .getByRole('region', { name: 'Commission For' })
      .getByRole('button', { name: 'Link', exact: true })
      .click();
    const chooser = screen.getByRole('dialog', { name: 'Link Transaction' });
    const cards = chooser.getByRole('list', { name: 'Matching records' }).getByRole('listitem');
    await expect.element(cards.getByText('Black -> Wise')).toBeVisible();

    await chooser.getByRole('radio', { name: 'Incomes' }).click();
    await expect.poll(() => records.mock.lastCall?.[2]).toBe('incomes');
    // The transfers stay until the incomes arrive, and are not linked meanwhile.
    await expect.element(cards.getByText('Black -> Wise')).toBeVisible();
    await expect.element(cards.getByRole('button', { name: 'Link' })).toBeDisabled();

    answer([]);
    await expect.element(chooser.getByText('No matching records')).toBeVisible();
    await browser.viewport(414, 896);
  });

  it('the button of the card asks first, and Unlink unlinks the commission; Cancel keeps the record', async () => {
    const unlink = vi.fn<Api['fees']['unlink']>(() => Promise.resolve({ ok: true, data: 1 }));
    installApi({ commissions: { list: listStub([linked()]) }, fees: { unlink } });
    const { screen, panel } = await openDetails('Linked one');
    const section = panel.getByRole('region', { name: 'Commission For' });

    await section.getByRole('button', { name: 'Unlink transaction' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Unlink Transaction' });
    await expect
      .element(confirm.getByText(/Unlink this/))
      .toHaveTextContent(
        'Unlink this commission from Transfer Black -> Wise? Both stay, and the commission is linked to nothing.',
      );
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    expect(unlink).not.toHaveBeenCalled();

    await section.getByRole('button', { name: 'Unlink transaction' }).click();
    await screen.getByRole('dialog', { name: 'Unlink Transaction' }).getByRole('button', { name: 'Unlink' }).click();

    await expect.poll(() => unlink.mock.calls).toEqual([['commissions', [1]]]);
    await browser.viewport(414, 896);
  });

  it('a failed unlink shows why, and the next Unlink Transaction opens without that message', async () => {
    const unlink = vi.fn<Api['fees']['unlink']>(() =>
      Promise.resolve({ ok: false, issues: [{ message: 'Not found id=1' }] }),
    );
    installApi({ commissions: { list: listStub([linked()]) }, fees: { unlink } });
    const { screen, panel } = await openDetails('Linked one');
    const section = panel.getByRole('region', { name: 'Commission For' });

    await section.getByRole('button', { name: 'Unlink transaction' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Unlink Transaction' });
    await confirm.getByRole('button', { name: 'Unlink' }).click();
    await expect.element(confirm.getByText('Not found id=1')).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();

    await section.getByRole('button', { name: 'Unlink transaction' }).click();
    await expect.element(confirm.getByText(/Unlink this/)).toBeVisible();
    expect(confirm.getByText('Not found id=1').elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('Add and Edit have no For', async () => {
    installApi({ commissions: { list: listStub([linked()]) } });
    const { screen, panel } = await openDetails('Linked one');

    await panel.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Commission' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.getByText('For', { exact: true }).elements()).toHaveLength(0);
    expect(dialog.getByText(/Black -> Wise/).elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('the Link Status filter sends the commissions with a record, or without one', async () => {
    const list = listStub();
    installApi({ commissions: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const group = screen.getByRole('group', { name: 'Link Status' });

    await group.getByRole('radio', { name: 'Linked', exact: true }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ linked: true });
    await group.getByRole('radio', { name: 'Unlinked' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ linked: false });
    await group.getByRole('radio', { name: 'All' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]?.linked).toBeUndefined();
  });
  it('For names a crypto investment by its asset and operation', async () => {
    const onCrypto = {
      table: 'crypto_investments' as const,
      id: 9,
      label: 'USDT Buy',
      parts: [{ date: '2025-03-10', amount: 100, currency: 'EUR' }],
    };
    installApi({
      commissions: {
        list: listStub([commission(1, { crypto_investment_id: 9, record: onCrypto, description: 'Exchange fee' })]),
      },
    });
    const { panel } = await openDetails('Exchange fee');
    const forSection = panel.getByRole('region', { name: 'Commission For' });
    await expect.element(forSection.getByText('USDT Buy')).toBeVisible();
    expect(forSection.element().textContent).toContain('Crypto InvestmentUSDT Buy');
    await browser.viewport(414, 896);
  });

  it('the chooser offers Crypto Investments after Investments', async () => {
    const records = vi.fn<Api['fees']['records']>(() => Promise.resolve({ ok: true, data: [] }));
    installApi({ commissions: { list: listStub([free()]) }, fees: { records } });
    const { screen, panel } = await openDetails('Free one');
    await panel
      .getByRole('region', { name: 'Commission For' })
      .getByRole('button', { name: 'Link', exact: true })
      .click();
    const tabs = screen
      .getByRole('dialog', { name: 'Link Transaction' })
      .getByRole('radio')
      .elements()
      .map((tab) => tab.textContent);
    expect(tabs).toEqual(['Incomes', 'Transfers', 'Investments', 'Crypto Investments', 'Dividends']);
    await browser.viewport(414, 896);
  });
});

describe('Commissions page refund', () => {
  it('names a record with an amount below zero Refund: the checkbox of Add and the filter', async () => {
    installApi();
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Filters' }).click();
    await expect.element(screen.getByRole('group', { name: 'Refund' })).toBeVisible();
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    await expect.element(dialog.getByRole('checkbox', { name: 'Refund', exact: true })).not.toBeChecked();
  });

  it('Edit of a linked refund of a Broker commission keeps Broker on another account, and shows why it is not saved under Account', async () => {
    const update = vi.fn<Api['commissions']['update']>(() =>
      Promise.resolve({
        ok: false as const,
        issues: [{ field: 'account_id', message: 'Institution must be a broker' }],
      }),
    );
    const refund = commission(2, {
      original_amount: -2.5,
      amount: -2.5,
      type: 'broker',
      investment: true,
      institution_id: 2,
      account_id: 12,
      refund_of_id: 1,
      description: 'Back',
    });
    installApi({ accounts: { choices: accountChoices }, commissions: { list: listStub([refund]), update } });
    const screen = await render(page());
    await expect.element(screen.getByText('Back')).toBeVisible();
    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Commission' });
    const type = dialog.getByRole('combobox', { name: 'Type' });
    await expect.element(type).toBeDisabled();

    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Monobank - Black •• 1234' }).click();
    await expect.element(type).toHaveTextContent('Broker');
    await expect.element(dialog.getByRole('checkbox', { name: 'Investment' })).toBeChecked();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => update.mock.lastCall?.[1]).toMatchObject({ account_id: 11, type: 'broker' });
    await expect
      .element(dialog.getByRole('combobox', { name: 'Account *' }))
      .toHaveAccessibleDescription('Institution must be a broker');
  });
});

describe('Commissions page External', () => {
  it('External is in the Account list, the column, and the filter; with External every type is offered, Broker among them', async () => {
    const create = vi.fn<Api['commissions']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    const list = listStub([commission(1, { external: true, description: 'Intermediary bank' })]);
    installApi({ accounts: { choices: accountChoices }, commissions: { create, list } });
    const screen = await render(page());
    await browser.viewport(1280, 800);
    const row = screen.getByRole('table', { name: 'Commissions' }).getByRole('row');
    await expect.element(row.filter({ hasText: 'Intermediary bank' }).getByText('External')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'External' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: ['external'] });
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'External' }).click();
    await dialog.getByRole('combobox', { name: 'Type' }).click();
    const types = screen
      .getByRole('option')
      .elements()
      .map((option) => option.textContent);
    expect(types).toEqual(['ATM', 'Banking', 'Broker', 'Unknown']);
    await screen.getByRole('option', { name: 'Banking' }).click();
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('20');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => create.mock.lastCall?.[0])
      .toMatchObject({ account_id: null, external: true, type: 'banking' });
    await browser.viewport(414, 896);
  });
});
