import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { CryptoInvestmentsPage } from '../../../src/pages/CryptoInvestmentsPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type CryptoInvestmentRow = Awaited<ReturnType<Api['cryptoInvestments']['list']>>['items'][number];

/** A buy of 2025 of 0.00123456 BTC at 90,000.12345678 USD, converted into EUR at 0.5. */
const cryptoInvestment = (id: number, fields: Partial<CryptoInvestmentRow> = {}): CryptoInvestmentRow => ({
  id,
  date: '2025-03-10',
  exchange_id: 1,
  exchange: 'Binance',
  asset_id: 1,
  asset: 'BTC',
  operation: 'buy',
  quantity: 0.00123456,
  price: 90000.12345678,
  original_amount: 111.11,
  original_currency: 'USD',
  amount: 55.56,
  currency: 'EUR',
  converted_price: 45000.06,
  rate_match: 'exact',
  description: 'Savings',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  transaction_id: null,
  ...fields,
});

/** A `cryptoInvestments.list` that answers with these rows and the buy and sell totals in EUR. */
const listStub = (items: CryptoInvestmentRow[] = [cryptoInvestment(1)]) =>
  vi.fn<Api['cryptoInvestments']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: {
        buy: { totalAmount: 55.56, currency: 'EUR', unconverted: 0, count: 3 },
        sell: { totalAmount: 20, currency: 'EUR', unconverted: 0, count: 1 },
      },
    }),
  );

/** The crypto exchanges of Banks & Brokers, A→Z by name. */
const exchangeChoices = vi.fn<Api['institutions']['choices']>(() =>
  Promise.resolve(
    [
      { id: 1, code: null, name: 'Binance' },
      { id: 2, code: null, name: 'Kraken' },
    ].map((e) => ({ ...e, kind: 'exchange' as const, created_at: 0, updated_at: 0, origin: 'manual' as const })),
  ),
);

/** Every crypto currency, A→Z by code; SOL has no name. */
const cryptoChoices = vi.fn<Api['cryptoCurrencies']['choices']>(() =>
  Promise.resolve(
    [
      { id: 1, code: 'BTC', name: 'Bitcoin' },
      { id: 3, code: 'SOL', name: null },
      { id: 2, code: 'USDT', name: 'Tether' },
    ].map((c) => ({ ...c, quantity: 0, created_at: 0, updated_at: 0, origin: 'manual' as const })),
  ),
);

/** An `options` that answers the codes and the exchange ids of the crypto investments. */
const optionsStub = () =>
  vi.fn<Api['cryptoInvestments']['options']>((column) => Promise.resolve(column === 'asset' ? ['BTC', 'USDT'] : ['1']));

/** Sets `window.api` with one crypto investment, the exchanges, the crypto currencies, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    cryptoInvestments: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve(['EUR', 'USD']),
      options: optionsStub(),
      ...stubs.cryptoInvestments,
    },
    institutions: { choices: exchangeChoices, ...stubs.institutions },
    cryptoCurrencies: { choices: cryptoChoices, ...stubs.cryptoCurrencies },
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
          defaultCount: 2,
        }),
      defaultCodes: () => Promise.resolve(['EUR', 'USD']),
      ...stubs.currencies,
    },
  });

/** The page for 2025 in EUR, with converted or original amounts. */
const page = (converted = true) => (
  <CryptoInvestmentsPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted }} onWrite={() => {}} />
);

/** The texts of the column headers of the table. */
const headers = (table: ReturnType<Awaited<ReturnType<typeof render>>['getByRole']>) =>
  table
    .getByRole('columnheader')
    .elements()
    .map((header) => header.textContent);

describe('Crypto Investments page', () => {
  it('shows the columns without Exchange, which Columns adds', async () => {
    installApi();
    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Crypto Investments');
    const table = screen.getByRole('table', { name: 'Crypto Investments' });
    await expect.element(table.getByText('Savings')).toBeVisible();
    expect(headers(table)).toEqual(['Date', 'Asset', 'Operation', 'Quantity', 'Price', 'Amount', 'Ccy', 'Description']);

    await screen.getByRole('button', { name: 'Default columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Exchange' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(table.getByText('Binance')).toBeVisible();
    expect(headers(table).slice(0, 3)).toEqual(['Date', 'Exchange', 'Asset']);
  });

  it('the table shows the quantity and the price with 2 decimals, the details with every decimal', async () => {
    await browser.viewport(1280, 800);
    installApi();
    const screen = await render(page(false));
    const table = screen.getByRole('table', { name: 'Crypto Investments' });
    await expect.element(table.getByText('0.00', { exact: true })).toBeVisible();
    await expect.element(table.getByText('90,000.12', { exact: true })).toBeVisible();

    await table.getByText('Savings').click();
    const panel = screen.getByRole('complementary', { name: 'Crypto Investment Details' });
    expect(
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
    ).toEqual([
      ['Date', '2025-03-10'],
      ['Crypto Exchange', 'Binance'],
      ['Asset', 'BTC'],
      ['Operation', 'Buy'],
      ['Quantity', '0.00123456'],
      ['Price', '90,000.12345678 USD'],
      ['Amount', '111.11 USD'],
      ['Description', 'Savings'],
    ]);
    await browser.viewport(414, 896);
  });

  it('shows "Total Buy" and "Total Sold", each with its count', async () => {
    installApi();
    const screen = await render(page());

    await expect.element(screen.getByText('Total Buy')).toBeVisible();
    await expect.element(screen.getByText('55.56 €')).toBeVisible();
    await expect.element(screen.getByText('3 matching buys', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('Total Sold')).toBeVisible();
    await expect.element(screen.getByText('20.00 €')).toBeVisible();
    await expect.element(screen.getByText('1 matching sale', { exact: true })).toBeVisible();
  });

  it('the Assets filter lists the crypto currencies of the crypto investments and sends the chosen codes', async () => {
    const list = listStub();
    installApi({ cryptoInvestments: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('group', { name: 'Assets' }).getByRole('button').click();
    const offered = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    expect(offered.filter((name) => name !== 'Select all')).toEqual(['BTC', 'USDT']);
    await screen.getByRole('menuitemcheckbox', { name: 'USDT' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ asset: ['USDT'] });
  });
});

describe('Crypto Investments page Add', () => {
  it('Add of a crypto investment has Quantity and Amount and shows the price', async () => {
    const create = vi.fn<Api['cryptoInvestments']['create']>(() =>
      Promise.resolve({ ok: true as const, data: {} as never }),
    );
    installApi({ cryptoInvestments: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Crypto Investment' });
    await expect.element(dialog.getByRole('combobox', { name: 'Crypto Exchange *' })).toHaveTextContent('Binance');

    const asset = dialog.getByRole('combobox', { name: 'Asset *' });
    await asset.click();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.getAttribute('aria-label')),
    ).toEqual(['BTC Bitcoin', 'SOL', 'USDT Tether']);
    await screen.getByRole('option', { name: 'USDT Tether' }).click();
    expect(dialog.getByRole('textbox', { name: 'Price *' }).elements()).toEqual([]);
    await dialog.getByRole('textbox', { name: 'Quantity *' }).fill('0.003');
    await dialog.getByRole('textbox', { name: 'Amount *' }).fill('100');
    await expect.element(dialog.getByText('1 USDT = 33,333.33333333 EUR')).toBeVisible();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create.mock.lastCall?.[0]).toMatchObject({
      exchange_id: 1,
      asset: 'USDT',
      operation: 'buy',
      quantity: 0.003,
      original_amount: 100,
      original_currency: 'EUR',
    });
    expect(Object.keys(create.mock.lastCall?.[0] ?? {})).not.toContain('price');
  });
});

describe('Crypto Investments page new crypto currency', () => {
  it('a code no crypto currency has shows a warning that Save adds the crypto currency', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Crypto Investment' });
    const asset = dialog.getByRole('combobox', { name: 'Asset *' });

    await asset.fill('ETH');
    await expect.element(dialog.getByText('ETH is not in Crypto Currencies: Save adds it.')).toBeVisible();

    await asset.fill('usdt');
    await expect.element(dialog.getByText(/is not in Crypto Currencies/)).not.toBeInTheDocument();
  });
});

describe('Crypto Investments page import', () => {
  it.each(['Exchange', 'Crypto Exchange'])(
    'names the exchange Crypto Exchange and maps a column %s to it; a column Asset Type to Asset',
    async (header) => {
      installApi();
      const screen = await render(page());
      await screen.getByRole('button', { name: 'Import CSV' }).click();
      const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
      const file = new File(
        [
          `Date,${header},Asset Type,Operation,Quantity,Amount,Original Currency\n2026-03-10,Binance,USDT,buy,1,1,EUR\n`,
        ],
        'crypto.csv',
        { type: 'text/csv' },
      );
      await userEvent.upload(wizard.getByLabelText('CSV file'), file);

      const column = (field: string) => wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true });
      await expect.element(column('Crypto Exchange')).toHaveTextContent(header);
      await expect.element(column('Asset')).toHaveTextContent('Asset Type');
    },
  );
});

describe('Crypto Investments page and the transactions of crypto investments', () => {
  it('Edit of a linked crypto investment disables Date, Currency, Exchange, and Operation under the notice', async () => {
    installApi({
      cryptoInvestments: { list: listStub([cryptoInvestment(1, { transaction_id: 5 })]) },
      transactionLinks: { of: () => Promise.resolve(null) },
    });
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Crypto Investment' });
    await expect
      .element(
        dialog.getByText('Date, Currency, Exchange, and Operation follow the linked transaction.', { exact: true }),
      )
      .toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Crypto Exchange *' })).toBeDisabled();
    for (const operation of ['Buy', 'Sell'])
      await expect
        .element(dialog.getByRole('group', { name: 'Operation' }).getByRole('radio', { name: operation }))
        .toBeDisabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Quantity *' })).toBeEnabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Amount *' })).toBeEnabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Asset *' })).toBeEnabled();
  });
});
