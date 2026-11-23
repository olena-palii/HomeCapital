import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { BalancesPage } from '../../../src/pages/BalancesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type BalanceRow = Awaited<ReturnType<Api['balances']['list']>>['items'][number];

/** A stored balance of 2025 at Monobank, in EUR, converted into EUR. */
const balance = (id: number, fields: Partial<BalanceRow> = {}): BalanceRow => ({
  id,
  date: '2025-03-10',
  institution_id: 1,
  institution: 'Monobank',
  institution_name: 'Monobank',
  institution_kind: 'bank',
  account_type: null,
  last_four: null,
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

/** Every institution, as `institutions.choices()` answers: Cash first, then A→Z. */
const institutionChoices = () =>
  Promise.resolve(
    [
      { id: 0, code: null, name: 'Cash', kind: 'cash' as const },
      { id: 2, code: 'IBKR', name: 'Interactive Brokers', kind: 'broker' as const },
      { id: 1, code: null, name: 'Monobank', kind: 'bank' as const },
      { id: 3, code: null, name: 'Revolut', kind: 'bank' as const },
    ].map((i) => ({ ...i, created_at: 0, updated_at: 0, origin: 'preloaded' as const })),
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

/** Sets `window.api` with one balance, balances at Monobank and IBKR, every institution, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    currencies: { ...currencyApi, ...stubs.currencies },
    institutions: { choices: institutionChoices, ...stubs.institutions },
    balances: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve([]),
      options: () => Promise.resolve(['2', '1']),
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
  it('the Institution column shows the institution with its kind icon, then "•• 1234" when the last four are set', async () => {
    installApi({
      balances: {
        list: listStub([
          balance(1, { account_type: 'card', last_four: '1234', description: 'Card' }),
          balance(2, { institution_id: 0, institution_name: 'Cash', institution_kind: 'cash', description: 'Wallet' }),
        ]),
      },
    });

    const screen = await render(page());

    await expect.element(screen.getByText('3 accounts', { exact: true })).toBeVisible();
    const table = screen.getByRole('table', { name: 'Balances' });
    const card = table.getByRole('row').filter({ hasText: 'Card' });
    await expect.element(card.getByRole('img', { name: 'Bank' })).toBeVisible();
    await expect.element(card.getByText('Monobank')).toBeVisible();
    await expect.element(card.getByText('•• 1234')).toBeVisible();
    await expect.element(card.getByRole('img', { name: 'Card' })).toBeVisible();
    const cash = table.getByRole('row').filter({ hasText: 'Wallet' });
    await expect.element(cash.getByRole('img', { name: 'Cash' })).toBeVisible();
    expect(cash.element().textContent).not.toContain('••');
  });
});

describe('Balances page filters', () => {
  it('the Institutions filter lists Cash and the institutions of the balances, and sends their ids', async () => {
    const list = listStub();
    installApi({ balances: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    expect(screen.getByRole('group', { name: 'Names' }).query()).toBeNull();
    expect(screen.getByRole('group', { name: 'Cash' }).query()).toBeNull();
    await screen.getByRole('group', { name: 'Institutions' }).getByRole('button').click();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Monobank' })).toBeVisible();
    const names = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('menuitemcheckbox', { name: 'Cash' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Monobank' }).click();
    await userEvent.keyboard('{Escape}');

    expect(names).toEqual(['Select all', 'Cash', 'Interactive Brokers', 'Monobank']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [0, 1] });
  });
});

describe('Balances page Add', () => {
  it('opens with Cash; the Institution field lists Cash first and marks it; Save sends the institution id', async () => {
    const create = vi.fn<Api['balances']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ balances: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Balance' });

    const institution = dialog.getByRole('combobox', { name: 'Institution *' });
    await expect.element(institution).toHaveTextContent('Cash');
    await institution.click();
    const options = screen.getByRole('option');
    await expect.element(options.first()).toHaveTextContent('Cash');
    expect(options.elements().map((option) => option.textContent)).toEqual([
      'Cash',
      'Interactive Brokers',
      'Monobank',
      'Revolut',
    ]);
    // Revolut under the pointer shows the highlight, surface-muted; Cash keeps that color without it.
    await userEvent.hover(options.nth(3));
    const muted = getComputedStyle(options.nth(3).element()).backgroundColor;
    expect(getComputedStyle(options.first().element()).backgroundColor).toBe(muted);
    await screen.getByRole('option', { name: 'Monobank' }).click();
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('50');
    await dialog.getByRole('textbox', { name: 'Last Four Digits' }).fill('1234');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      institution_id: 1,
      original_amount: 50,
      original_currency: 'EUR',
      account_type: null,
      last_four: '1234',
      description: null,
    });
  });
});
