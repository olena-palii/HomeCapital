import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Api } from '@ipc/contract';
import { DividendsPage } from '../../../src/pages/DividendsPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type DividendRow = Awaited<ReturnType<Api['dividends']['list']>>['items'][number];

/** A stored dividend of 2025, in EUR, converted into EUR. */
const dividend = (id: number, fields: Partial<DividendRow> = {}): DividendRow => ({
  id,
  date: '2025-03-10',
  broker_id: 1,
  broker: 'IBKR',
  stock: 'AAPL',
  original_amount: 12.5,
  original_currency: 'EUR',
  amount: 12.5,
  currency: 'EUR',
  rate_match: 'exact',
  description: 'Q1',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `dividends.list` that answers with these rows, a summary in EUR, and records every request. */
const listStub = (items: DividendRow[] = [dividend(1)]) =>
  vi.fn<Api['dividends']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: { totalAmount: 12.5, currency: 'EUR', unconverted: 0 },
    }),
  );

/** The brokers of Banks & Brokers, A→Z by name, as `institutions.choices(['broker'])` answers them. */
const brokerChoices = vi.fn<Api['institutions']['choices']>(() =>
  Promise.resolve(
    [
      { id: 2, code: 'ABC', name: 'Abc Broker' },
      { id: 1, code: 'IBKR', name: 'Interactive Brokers' },
      { id: 3, code: null, name: 'XTB' },
    ].map((b) => ({ ...b, kind: 'broker' as const, created_at: 0, updated_at: 0, origin: 'preloaded' as const })),
  ),
);

/** An `options` that answers the stocks and the broker ids of the dividends. */
const optionsStub = (stocks: string[] = ['AAPL', 'MSFT'], brokers: string[] = ['3']) =>
  vi.fn<Api['dividends']['options']>((column) => Promise.resolve(column === 'stock' ? stocks : brokers));

/** Sets `window.api` with one dividend, no original currencies, the brokers, the options, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    dividends: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve([]),
      options: optionsStub(),
      ...stubs.dividends,
    },
    institutions: { choices: brokerChoices, ...stubs.institutions },
  });

/** The page for 2025 in EUR. */
const page = () => (
  <DividendsPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }} onWrite={() => {}} />
);

/** Today's local date as `YYYY-MM-DD`. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('Dividends page', () => {
  it('shows "Total Dividends" and the columns Date, Broker, Stock, Amount, Ccy, Description', async () => {
    installApi();

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Dividends');
    await expect.element(screen.getByText('Total Dividends')).toBeVisible();
    const table = screen.getByRole('table', { name: 'Dividends' });
    await expect.element(table.getByText('Q1')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Date', 'Broker', 'Stock', 'Amount', 'Ccy', 'Description']);
  });

  it('the Brokers filter, before Stocks, lists the brokers of the dividends and sends the chosen ids', async () => {
    const list = listStub();
    installApi({ dividends: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    const brokersGroup = screen.getByRole('group', { name: 'Brokers' }).element();
    const stocksGroup = screen.getByRole('group', { name: 'Stocks' }).element();
    expect(brokersGroup.compareDocumentPosition(stocksGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await screen.getByRole('group', { name: 'Brokers' }).getByRole('button').click();
    const brokers = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('menuitemcheckbox', { name: 'XTB' }).click();

    expect(brokers.filter((name) => name !== 'Select all')).toEqual(['XTB']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ broker_id: [3] });
  });

  it('the Stocks filter lists options("stock") and sends the chosen stocks', async () => {
    const list = listStub();
    const options = optionsStub();
    installApi({ dividends: { list, options } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('group', { name: 'Stocks' }).getByRole('button').click();
    const stocks = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('menuitemcheckbox', { name: 'MSFT' }).click();

    expect(options).toHaveBeenCalledWith('stock');
    expect(stocks.filter((name) => name !== 'Select all')).toEqual(['AAPL', 'MSFT']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ stock: ['MSFT'] });
  });
});

describe('Dividends page Add', () => {
  it('opens with IBKR and an empty stock; Broker lists the brokers, used ones first', async () => {
    installApi();
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Add' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add Dividend' });
    await expect.element(dialog.getByRole('combobox', { name: 'Broker *' })).toHaveTextContent('IBKR');
    const stock = dialog.getByRole('combobox', { name: 'Stock *' });
    await expect.element(stock).toHaveValue('');
    await expect.element(stock).toHaveAttribute('placeholder', 'AAPL');
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue(today());
    await dialog.getByRole('combobox', { name: 'Broker *' }).click();
    const options = screen.getByRole('option').elements();
    expect(options.map((option) => option.textContent?.slice(0, 3))).toEqual(['XTB', 'ABC', 'IBK']);
    expect(brokerChoices).toHaveBeenCalledWith(['broker']);
  });

  it('Save sends the broker id, the amount as a number, and an empty description as null', async () => {
    const create = vi.fn<Api['dividends']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ dividends: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Dividend' });

    await dialog.getByRole('combobox', { name: 'Stock *' }).fill('AAPL');
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('11');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      broker_id: 1,
      stock: 'AAPL',
      original_amount: 11,
      original_currency: 'EUR',
      description: null,
    });
  });
});

describe('Dividends page Stock suggestions', () => {
  it('typing in Stock lists the stocks options gives that contain the text; a click fills the stock', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Dividend' });
    const stock = dialog.getByRole('combobox', { name: 'Stock *' });

    await stock.fill('ms');
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['MSFT']);
    await screen.getByRole('option', { name: 'MSFT' }).click();
    await expect.element(stock).toHaveValue('MSFT');
  });
});

describe('Dividends page Bulk Update', () => {
  it('offers Date, Broker, Stock, Original Currency, Description', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByText('Q1')).toBeVisible();

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual(['Date', 'Broker', 'Stock', 'Original Currency', 'Description']);

    // Nothing is known of what the dividends share: the date and the broker start empty.
    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /Date/ })).toHaveValue('');
    await dialog.getByRole('checkbox', { name: 'Update Broker' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Broker *' })).toHaveTextContent('Select broker...');
  });
});
