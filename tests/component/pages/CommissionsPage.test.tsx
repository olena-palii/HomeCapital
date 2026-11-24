import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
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
  description: 'Withdrawal',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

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
    commissions: { list: listStub(), originalCurrencies: () => Promise.resolve([]), ...stubs.commissions },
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
  it('shows "Total Commissions" and the columns Date, Amount, Ccy, Type, Description; Type shows its label', async () => {
    installApi({ commissions: { list: listStub([commission(1, { type: 'atm' })]) } });

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Commissions');
    await expect.element(screen.getByText('Total Commissions')).toBeVisible();
    const table = screen.getByRole('table', { name: 'Commissions' });
    await expect.element(table.getByText('Withdrawal')).toBeVisible();
    await expect.element(table.getByRole('cell', { name: 'ATM', exact: true })).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Date', 'Amount', 'Ccy', 'Type', 'Description']);
  });

  it('the Type filter offers ATM, Investment, Banking, Other and sends the chosen types', async () => {
    const list = listStub();
    installApi({ commissions: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    const group = screen.getByRole('group', { name: 'Type' });
    const labels = group
      .getByRole('button')
      .elements()
      .map((button) => button.textContent);
    expect(labels).toEqual(['ATM', 'Investment', 'Banking', 'Other']);
    await group.getByRole('button', { name: 'ATM' }).click();
    await group.getByRole('button', { name: 'Banking' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ type: ['atm', 'banking'] });
  });
});

describe('Commissions page Add / Bulk Update', () => {
  it('Add opens with Other as the type', async () => {
    installApi();
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Add' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Other');
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue(today());
  });

  it('Bulk Update offers Date, Original Currency, Type, and Description; Type starts with the type the commissions share, else empty', async () => {
    const batchValues = vi
      .fn<Api['commissions']['batchValues']>()
      .mockResolvedValueOnce({ ok: true, data: { type: 'other', date: null } })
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
    expect(offered).toEqual(['Date', 'Original Currency', 'Type', 'Description']);
    await dialog.getByRole('checkbox', { name: 'Update Type' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Other');
    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /Date/ })).toHaveValue('');

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await screen.getByRole('button', { name: 'Update' }).click();
    await dialog.getByRole('checkbox', { name: 'Update Type' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Select type...');
  });
});
