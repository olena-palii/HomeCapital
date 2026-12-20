import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { CommissionsPage } from '../../../src/pages/CommissionsPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type CommissionRow = Awaited<ReturnType<Api['commissions']['list']>>['items'][number];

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

const account = (id: number, fields: Partial<AccountChoice>): AccountChoice => ({
  id,
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  name: 'Black',
  label: 'Monobank - Black',
  currency: null,
  account_number: null,
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

const monobankBlackAndIbkrMain = () =>
  Promise.resolve([
    account(11, { account_number: '26201234', label: 'Monobank - Black 26••••1234' }),
    account(12, {
      institution_id: 2,
      institution_name: 'Interactive Brokers',
      institution_kind: 'broker',
      name: 'Main',
      label: 'Interactive Brokers - Main',
    }),
  ]);

const recordingList = (items: CommissionRow[] = [commission(1)]) =>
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

const currencyNames: Record<string, string> = { EUR: 'Euro', UAH: 'Ukrainian Hryvnia', USD: 'US Dollar' };

const threeDefaultCurrencies = {
  list: () =>
    Promise.resolve({
      items: ['EUR', 'UAH', 'USD'].map((code, index) => ({
        id: index + 1,
        code,
        name: currencyNames[code],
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

const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    currencies: threeDefaultCurrencies,
    ...stubs,
    institutions: { choices: institutionChoices, ...stubs.institutions },
    accounts: { choices: () => Promise.resolve([]), ...stubs.accounts },
    commissions: {
      list: recordingList(),
      originalCurrencies: () => Promise.resolve([]),
      options: () => Promise.resolve([]),
      ...stubs.commissions,
    },
  });

const page = () => (
  <CommissionsPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }} onWrite={() => {}} />
);

const widenForDetailsPanel = () => browser.viewport(1280, 800);

const todayLocal = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('Commissions page', () => {
  it('shows "Total Commissions" and the columns Date, Account, Amount, Ccy, Type, Investment, Withheld, Institution, Description', async () => {
    installApi({ commissions: { list: recordingList([commission(1, { type: 'broker', investment: true })]) } });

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
        list: recordingList(
          types.map((type, index) => commission(index + 1, { type, investment: type === 'broker', withheld: false })),
        ),
      },
    });

    const screen = await render(page());

    const table = screen.getByRole('table', { name: 'Commissions' });
    await expect.element(table.getByText('Withdrawal').first()).toBeVisible();
    const iconOfTypeBadgeAfterUnknownAccount = (label: string) => {
      const badge = table.getByText(label, { exact: true }).last().element().closest('[data-badge]')!;
      expect(badge.querySelector('[data-dot]')).toBeNull();
      return badge.querySelector('svg')?.innerHTML ?? null;
    };
    const icons = ['ATM', 'Banking', 'Broker'].map(iconOfTypeBadgeAfterUnknownAccount);
    const eachTypeHasItsOwnIcon = icons.every(Boolean) && new Set(icons).size === 3;
    expect(eachTypeHasItsOwnIcon).toBe(true);
    expect(iconOfTypeBadgeAfterUnknownAccount('Unknown')).toBeNull();
    await expect.element(table.getByRole('cell').getByRole('img', { name: 'Yes' })).toBeVisible();
  });

  it('Withheld is a flag column, the details name it Withholding Commission, and its filter sends withheld', async () => {
    const list = recordingList([commission(1, { investment: true, withheld: false, description: 'Custody' })]);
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
    installApi({ commissions: { list: recordingList(rows) } });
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
    const list = recordingList();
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
    const list = recordingList();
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
  it('keeps one Institutions filter, which for a commission with an account is the one of the account, and adds Accounts, with Unknown and External among the accounts', async () => {
    const list = recordingList();
    installApi({
      accounts: { choices: monobankBlackAndIbkrMain },
      commissions: {
        list,
        options: (column: string) => Promise.resolve(column === 'account_id' ? ['11', '12'] : ['1']),
      },
    });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    expect(screen.getByRole('group', { name: 'Institutions' }).elements()).toHaveLength(1);
    expect(screen.getByRole('group', { name: 'Account Type' }).query()).toBeNull();
    await screen.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Unknown' })).toBeVisible();
    const optionsAfterSelectAll = screen
      .getByRole('option')
      .elements()
      .map((item) => item.getAttribute('aria-label') ?? item.textContent)
      .slice(1);
    expect(optionsAfterSelectAll).toEqual([
      'Unknown',
      'External',
      'Monobank - Black 26••••1234',
      'Interactive Brokers - Main',
    ]);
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

  it('choosing an institution keeps only the chosen accounts of it, and Unknown', async () => {
    const list = recordingList();
    installApi({
      accounts: { choices: monobankBlackAndIbkrMain },
      commissions: {
        list,
        options: (column: string) => Promise.resolve(column === 'account_id' ? ['11', '12'] : ['1', '2']),
      },
    });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Monobank - Black 26••••1234' }).click();
    await screen.getByRole('option', { name: 'Unknown' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [null, 11] });
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Interactive Brokers' }).click();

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
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue(todayLocal());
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
    installApi({ accounts: { choices: monobankBlackAndIbkrMain }, commissions: { create } });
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
    await pick('Monobank - Black 26••••1234');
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
    installApi({ commissions: { list: recordingList(rows) } });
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
    installApi({ commissions: { list: recordingList([row]), update } });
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

  it('Edit of a linked Broker commission: another type, or an account of no broker, keeps Investment checked, and Save sends it; ticking Withholding Commission off and on in the same edit leaves the flag', async () => {
    const row = commission(1, {
      type: 'broker',
      investment: true,
      investment_id: 7,
      institution_id: 2,
      account_id: 12,
      description: 'On investment',
    });
    const update = vi.fn<Api['commissions']['update']>(() => Promise.resolve({ ok: true as const, data: row }));
    installApi({
      accounts: { choices: monobankBlackAndIbkrMain },
      commissions: { list: recordingList([row]), update },
    });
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
        await screen.getByRole('option', { name: 'Monobank - Black 26••••1234' }).click();
        await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Unknown');
      }
      await expect.element(investment).toBeChecked();
      await expect.element(investment).toBeDisabled();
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
    installApi({ accounts: { choices: monobankBlackAndIbkrMain }, commissions: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    const type = dialog.getByRole('combobox', { name: 'Type' });
    const accountField = dialog.getByRole('combobox', { name: 'Account *' });
    const offeredTypesClosingOnUnknown = async () => {
      await type.click();
      const offered = screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent);
      await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
      return offered;
    };
    const pick = async (name: string) => {
      await accountField.click();
      await screen.getByRole('option', { name }).click();
    };

    expect(dialog.getByRole('combobox', { name: 'Institution' }).elements()).toHaveLength(0);
    const everyType = ['ATM', 'Banking', 'Broker', 'Unknown'];
    expect(await offeredTypesClosingOnUnknown()).toEqual(everyType);
    await pick('Monobank - Black 26••••1234');
    expect(await offeredTypesClosingOnUnknown()).toEqual(['ATM', 'Banking', 'Unknown']);
    await pick('Unknown');
    expect(await offeredTypesClosingOnUnknown()).toEqual(everyType);
    await pick('Interactive Brokers - Main');
    await type.click();
    await screen.getByRole('option', { name: 'Broker' }).click();
    const investment = dialog.getByRole('checkbox', { name: 'Investment' });
    await expect.element(investment).toBeChecked();
    const cardOfBank = 'Monobank - Black 26••••1234';
    await pick(cardOfBank);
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
    installApi({ commissions: { list: recordingList(rows) } });
    const screen = await render(page());
    const panel = screen.getByRole('complementary', { name: 'Commission Details' });
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);

    await widenForDetailsPanel();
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
    const dateOfRowBesidePanel = screen.getByRole('row').filter({ hasText: 'No one' }).getByText('2025-03-10');
    await dateOfRowBesidePanel.click();
    await expect.poll(() => terms()[6]).toEqual(['Institution', '\u2014']);
    await browser.viewport(414, 896);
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
  const openDetails = async (description: string) => {
    const screen = await render(page());
    await widenForDetailsPanel();
    await screen.getByRole('table', { name: 'Commissions' }).getByText(description, { exact: true }).click();
    return { screen, panel: screen.getByRole('complementary', { name: 'Commission Details' }) };
  };

  it('a commission that is not a withholding commission has no Linked or Unlinked and no For section', async () => {
    installApi({ commissions: { list: recordingList([commission(3, { withheld: false, description: 'Custody' })]) } });
    const { panel } = await openDetails('Custody');

    await expect.element(panel.getByRole('button', { name: 'Edit' })).toBeVisible();
    expect(panel.getByText(/^(Linked|Unlinked)$/).elements()).toHaveLength(0);
    expect(panel.getByRole('region', { name: 'Commission For' }).elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('the For column is hidden until ticked; the details show Linked and the record as a card in Commission For', async () => {
    installApi({ commissions: { list: recordingList([linked()]) } });
    const { screen, panel } = await openDetails('Linked one');

    expect(screen.getByRole('columnheader', { name: 'For' }).elements()).toHaveLength(0);
    await expect.element(panel.getByText('Linked', { exact: true })).toBeVisible();
    await expect
      .element(panel.getByRole('region', { name: 'Commission For' }).getByRole('listitem'))
      .toHaveTextContent('TransferBlack -> Wise100.00 EUR2025-03-102,500.00 CZK2025-03-12');
    const valueTerms = [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(valueTerms).not.toContain('For');
    await browser.viewport(414, 896);
  });

  it('a commission without a record shows Unlinked and No linked transaction; Link opens the chooser on Transfers for an ATM commission, with the commission on top, links the chosen record, and loads the rows again', async () => {
    const list = recordingList([free()]);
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
    await expect.element(chooser.getByRole('radio', { name: 'Transfers' })).toBeChecked();
    await expect
      .element(chooser.getByRole('list', { name: 'This fee' }).getByRole('listitem'))
      .toHaveTextContent('2.50 EURATM2025-03-10This commissionFree one');
    expect(records).toHaveBeenCalledWith('commissions', 2, 'transfers', '');
    await chooser.getByRole('radio', { name: 'Incomes' }).click();
    await chooser.getByRole('listitem').filter({ hasText: 'Salary' }).getByRole('button', { name: 'Link' }).click();

    await expect.poll(() => link.mock.calls).toEqual([['commissions', [2], 'incomes', 4]]);
    await expect.poll(() => chooser.query()).toBeNull();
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
        commissions: { list: recordingList([commission(2, { type, description: 'Free one' })]) },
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
    installApi({ commissions: { list: recordingList([free()]) }, fees: { records } });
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
    await expect.element(cards.getByText('Black -> Wise')).toBeVisible();
    await expect.element(cards.getByRole('button', { name: 'Link' })).toBeDisabled();

    answer([]);
    await expect.element(chooser.getByText('No matching records')).toBeVisible();
    await browser.viewport(414, 896);
  });

  it('the button of the card asks first, and Unlink unlinks the commission; Cancel keeps the record', async () => {
    const unlink = vi.fn<Api['fees']['unlink']>(() => Promise.resolve({ ok: true, data: 1 }));
    installApi({ commissions: { list: recordingList([linked()]) }, fees: { unlink } });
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
    installApi({ commissions: { list: recordingList([linked()]) }, fees: { unlink } });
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
    installApi({ commissions: { list: recordingList([linked()]) } });
    const { screen, panel } = await openDetails('Linked one');

    await panel.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Commission' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.getByText('For', { exact: true }).elements()).toHaveLength(0);
    expect(dialog.getByText(/Black -> Wise/).elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('the Link Status filter sends the commissions with a record, or without one', async () => {
    const list = recordingList();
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
        list: recordingList([
          commission(1, { crypto_investment_id: 9, record: onCrypto, description: 'Exchange fee' }),
        ]),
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
    installApi({ commissions: { list: recordingList([free()]) }, fees: { records } });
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
    installApi({
      accounts: { choices: monobankBlackAndIbkrMain },
      commissions: { list: recordingList([refund]), update },
    });
    const screen = await render(page());
    await expect.element(screen.getByText('Back')).toBeVisible();
    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Commission' });
    const type = dialog.getByRole('combobox', { name: 'Type' });
    await expect.element(type).toBeDisabled();

    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Monobank - Black 26••••1234' }).click();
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
    const list = recordingList([commission(1, { external: true, description: 'Intermediary bank' })]);
    installApi({ accounts: { choices: monobankBlackAndIbkrMain }, commissions: { create, list } });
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
