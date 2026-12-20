import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Api } from '@ipc/contract';
import { StockPricesPage } from '../../../src/pages/StockPricesPage';
import type { StockPricesPageProps } from '../../../src/pages/StockPricesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type PriceRow = Awaited<ReturnType<Api['stockPrices']['list']>>['items'][number];

/** A stored close of 2025: VT closed at 116.3 USD. */
const price = (id: number, fields: Partial<PriceRow> = {}): PriceRow => ({
  id,
  date: '2025-03-10',
  stock_id: 1,
  stock: 'VT',
  close: 116.3,
  currency: 'USD',
  created_at: 0,
  updated_at: 0,
  origin: 'fetched',
  ...fields,
});

/** A `stockPrices.list` that answers with these rows and records every request. */
const listStub = (items: PriceRow[] = [price(1)]) =>
  vi.fn<Api['stockPrices']['list']>(() =>
    Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }),
  );

/** Sets `window.api` with a list of one price, the stocks VT and BNDX with prices, the stocks of Stocks, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    stockPrices: {
      list: listStub(),
      options: () => Promise.resolve(['BNDX', 'VT']),
      syncStatus: () => Promise.resolve({ syncing: false, stocks: [] }),
      ...stubs.stockPrices,
    },
    stocks: {
      choices: () =>
        Promise.resolve(
          ['AAPL', 'BNDX', 'VT'].map((ticker, index) => ({
            id: index + 1,
            ticker,
            asset_class: null,
            currency: null,
            description: null,
            sync_symbol: null,
            status: 'ok' as const,
            created_at: 0,
            updated_at: 0,
            origin: 'manual' as const,
          })),
        ),
      ...stubs.stocks,
    },
  });

/** The page for 2025. */
const page = (props: Partial<StockPricesPageProps> = {}) => (
  <StockPricesPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }} {...props} />
);

describe('Stock Prices page', () => {
  it('shows the columns Date, Stock, Close, Ccy, and Source, with the source by its name, and no total', async () => {
    installApi({
      stockPrices: {
        list: listStub([
          price(1, { origin: 'manual', close: 116.35 }),
          price(2, { origin: 'fetched', date: '2025-03-09' }),
          price(3, { origin: 'imported', date: '2025-03-08', stock: 'BNDX', currency: null, close: 49.16 }),
        ]),
      },
    });

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Stock Prices');
    const table = screen.getByRole('table', { name: 'Stock Prices' });
    await expect.element(table.getByText('BNDX')).toBeVisible();
    expect(
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent),
    ).toEqual(['Date', 'Stock', 'Close', 'Ccy', 'Source']);
    const cells = (text: string) =>
      [...table.getByRole('row').filter({ hasText: text }).element().querySelectorAll('td')]
        .map((cell) => cell.textContent)
        .filter((cell) => cell !== '');
    expect(cells('Entered').slice(1)).toEqual(['VT', '116.35', 'USD', 'Entered']);
    expect(cells('Imported').slice(1)).toEqual(['BNDX', '49.16', 'Imported']);
    expect(cells('Fetched').slice(1)).toEqual(['VT', '116.3', 'USD', 'Fetched']);
    expect(screen.getByText('Total', { exact: false }).elements()).toHaveLength(0);
  });

  it('lists the prices of the year of the header, and of every year for All', async () => {
    const list = listStub();
    installApi({ stockPrices: { list } });

    const screen = await render(page());
    await expect.element(screen.getByRole('table').getByText('VT')).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ date_from: '2025-01-01', date_to: '2025-12-31' });

    await screen.rerender(page({ scope: { year: 'all', currency: 'EUR', currencySymbol: '€', converted: true } }));
    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('date_from');
  });

  it('the Stocks and Source filters send the chosen values', async () => {
    const list = listStub();
    installApi({ stockPrices: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    const source = screen.getByRole('group', { name: 'Source' });
    expect(
      source
        .getByRole('button')
        .elements()
        .map((item) => item.textContent),
    ).toEqual(['Entered', 'Fetched', 'Imported']);
    await source.getByRole('button', { name: 'Fetched' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ origin: ['fetched'] });

    await screen.getByRole('group', { name: 'Stocks' }).getByRole('button').click();
    await screen.getByRole('menuitemcheckbox', { name: 'BNDX' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ stock: ['BNDX'], origin: ['fetched'] });
  });

  it('Add starts with yesterday; Save sends the date, the stock, and the close', async () => {
    const create = vi.fn<Api['stockPrices']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ stockPrices: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Stock Price' });

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;

    await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('vt');
    await dialog.getByRole('textbox', { name: 'Close *' }).fill('116.3');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => create.mock.lastCall?.[0]).toEqual({ date, stock: 'vt', close: 116.3 });
  });

  it('Add starts with the yesterday of the day it opens, after midnight too', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2027, 2, 11, 0, 5));
      installApi();
      const screen = await render(page());
      await screen.getByRole('button', { name: 'Add' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Add Stock Price' });

      await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue('2027-03-10');
    } finally {
      vi.useRealTimers();
    }
  });

  it('the selection bar offers Delete and no Update', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByRole('table').getByText('VT')).toBeVisible();

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();

    await expect.element(screen.getByText('All 1 selected')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Delete' }).first()).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });

  it('the table loads again when prices changed in the background', async () => {
    const list = listStub();
    const api = installApi({ stockPrices: { list } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table').getByText('116.3')).toBeVisible();
    const calls = list.mock.calls.length;

    list.mockImplementation(() =>
      Promise.resolve({ items: [price(1), price(2, { close: 117.5 })], total: 2, totalPages: 1, page: 1, size: 10 }),
    );
    api.emitPricesChanged();

    await expect.element(screen.getByRole('table').getByText('117.5')).toBeVisible();
    expect(list.mock.calls.length).toBe(calls + 1);
  });

  it('Sync prices stands before Add and starts a sync', async () => {
    const sync = vi.fn<Api['stockPrices']['sync']>(() =>
      Promise.resolve({ ok: true as const, data: { inserted: 0, failed: [] } }),
    );
    installApi({ stockPrices: { sync } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table').getByText('VT')).toBeVisible();

    const button = screen.getByRole('button', { name: 'Sync prices' });
    const add = screen.getByRole('button', { name: 'Add' }).element();
    expect(button.element().compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await button.click();

    expect(sync).toHaveBeenCalledTimes(1);
  });
});
