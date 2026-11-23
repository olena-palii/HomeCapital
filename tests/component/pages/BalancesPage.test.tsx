import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { BalancesPage } from '../../../src/pages/BalancesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type BalanceRow = Awaited<ReturnType<Api['balances']['list']>>['items'][number];

/** A stored balance of 2025, in EUR, converted into EUR. */
const balance = (id: number, fields: Partial<BalanceRow> = {}): BalanceRow => ({
  id,
  date: '2025-03-10',
  name: 'Bank A',
  original_amount: 1200,
  original_currency: 'EUR',
  amount: 1200,
  currency: 'EUR',
  rate_match: 'exact',
  cash: false,
  description: 'Savings',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `balances.list` that answers with these rows, a summary of 3 balances in EUR, and records every request. */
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

/** Sets `window.api` with a `balances.list` of one balance, the names Bank A and Wallet, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    currencies: { ...currencyApi, ...stubs.currencies },
    balances: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve([]),
      options: () => Promise.resolve(['Bank A', 'Wallet']),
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
  it('shows "Total Balances" with "N balances" and the columns Date, Name, Amount, Currency, Cash, Description', async () => {
    installApi();

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Balances');
    await expect.element(screen.getByText('Total Balances')).toBeVisible();
    await expect.element(screen.getByText('3 balances', { exact: true })).toBeVisible();
    const table = screen.getByRole('table', { name: 'Balances' });
    await expect.element(table.getByText('Savings')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Date', 'Name', 'Amount', 'Ccy', 'Cash', 'Description']);
  });
});

describe('Balances page filters', () => {
  it("the Names filter lists options('name') and sends the chosen names; Cash sends yes / no", async () => {
    const list = listStub();
    const options = vi.fn<Api['balances']['options']>(() => Promise.resolve(['Bank A', 'Wallet']));
    installApi({ balances: { list, options } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('group', { name: 'Names' }).getByRole('button').click();
    const names = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('menuitemcheckbox', { name: 'Wallet' }).click();
    await userEvent.keyboard('{Escape}');
    await screen.getByRole('group', { name: 'Cash' }).getByRole('radio', { name: 'Yes' }).click();

    expect(options).toHaveBeenCalledWith('name');
    expect(names.filter((name) => name !== 'Select all')).toEqual(['Bank A', 'Wallet']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ name: ['Wallet'], cash: 'yes' });
    await screen.getByRole('group', { name: 'Cash' }).getByRole('radio', { name: 'No' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ cash: 'no' });
  });
});

describe('Balances page Add', () => {
  it('opens with an empty name and Cash unchecked; Save sends both', async () => {
    const create = vi.fn<Api['balances']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ balances: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Balance' });

    const name = dialog.getByRole('combobox', { name: 'Name *' });
    await expect.element(name).toHaveValue('');
    await expect.element(name).toHaveAttribute('placeholder', 'Enter balance name...');
    await expect.element(dialog.getByRole('checkbox', { name: 'Cash' })).not.toBeChecked();
    await name.fill('Wallet');
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('50');
    await dialog.getByRole('checkbox', { name: 'Cash' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      name: 'Wallet',
      original_amount: 50,
      original_currency: 'EUR',
      cash: true,
      description: null,
    });
  });
});

describe('Balances page Name suggestions', () => {
  it("Name suggests the names options('name') gives; a click fills the name", async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const name = screen.getByRole('dialog', { name: 'Add Balance' }).getByRole('combobox', { name: 'Name *' });

    await name.click();
    await expect.element(screen.getByRole('option', { name: 'Wallet' })).toBeVisible();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Bank A', 'Wallet']);
    await screen.getByRole('option', { name: 'Wallet' }).click();
    await expect.element(name).toHaveValue('Wallet');
  });
});

describe('Balances page Bulk Update', () => {
  it('offers Date, Name, Currency, Cash, and Description', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByText('Savings')).toBeVisible();

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual(['Date', 'Name', 'Original Currency', 'Cash', 'Description']);
  });
});
