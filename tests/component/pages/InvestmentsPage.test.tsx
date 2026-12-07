import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { InvestmentsPage } from '../../../src/pages/InvestmentsPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type InvestmentRow = Awaited<ReturnType<Api['investments']['list']>>['items'][number];
type StockDto = Awaited<ReturnType<Api['stocks']['choices']>>[number];

/** A buy of 2025 of 12 VT at 142.62 USD, converted into EUR at 0.5. */
const investment = (id: number, fields: Partial<InvestmentRow> = {}): InvestmentRow => ({
  id,
  date: '2025-03-10',
  broker_id: 1,
  broker: 'IBKR',
  stock_id: 1,
  stock: 'VT',
  operation: 'buy',
  quantity: 12,
  price: 142.62,
  original_amount: 1711.44,
  original_currency: 'USD',
  amount: 855.72,
  currency: 'EUR',
  converted_price: 71.31,
  asset_class: 'equities',
  rate_match: 'exact',
  description: 'Monthly',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  transaction_id: null,
  ...fields,
});

/** An `investments.list` that answers with these rows and the buy and sell totals in EUR, and records every request. */
const listStub = (items: InvestmentRow[] = [investment(1)]) =>
  vi.fn<Api['investments']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: {
        buy: { totalAmount: 855.72, currency: 'EUR', unconverted: 2, count: 12 },
        sell: { totalAmount: 100, currency: 'EUR', unconverted: 0, count: 1 },
      },
    }),
  );

/** The brokers of Banks & Brokers, A→Z by name, as `institutions.choices(['broker'])` answers them. */
const brokerChoices = vi.fn<Api['institutions']['choices']>(() =>
  Promise.resolve(
    [
      { id: 1, code: 'IBKR', name: 'Interactive Brokers' },
      { id: 3, code: null, name: 'XTB' },
    ].map((b) => ({ ...b, kind: 'broker' as const, created_at: 0, updated_at: 0, origin: 'preloaded' as const })),
  ),
);

const stock = (id: number, ticker: string, fields: Partial<StockDto> = {}): StockDto => ({
  id,
  ticker,
  asset_class: null,
  currency: null,
  description: null,
  sync_symbol: null,
  status: 'ok',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** Every stock, A→Z by ticker: VT with an asset class and a trading currency, BNDX with neither. */
const stockChoices = vi.fn<Api['stocks']['choices']>(() =>
  Promise.resolve([stock(2, 'BNDX'), stock(1, 'VT', { asset_class: 'equities', currency: 'USD' })]),
);

/** An `options` that answers the tickers and the broker ids of the investments. */
const optionsStub = () =>
  vi.fn<Api['investments']['options']>((column) => Promise.resolve(column === 'stock' ? ['BNDX', 'VT'] : ['3']));

/** Sets `window.api` with one investment, the brokers, the stocks, the options, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    investments: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve(['EUR', 'USD']),
      options: optionsStub(),
      ...stubs.investments,
    },
    institutions: { choices: brokerChoices, ...stubs.institutions },
    stocks: { choices: stockChoices, ...stubs.stocks },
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
  <InvestmentsPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted }} onWrite={() => {}} />
);

/** Today's local date as `YYYY-MM-DD`. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** The texts of the column headers of the table. */
const headers = (table: ReturnType<Awaited<ReturnType<typeof render>>['getByRole']>) =>
  table
    .getByRole('columnheader')
    .elements()
    .map((header) => header.textContent);

describe('Investments page', () => {
  it('shows the columns of investments without Broker and Asset Class, which Columns adds; Operation and Asset Class are badges with an icon', async () => {
    installApi();

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Investments');
    const table = screen.getByRole('table', { name: 'Investments' });
    await expect.element(table.getByText('Monthly')).toBeVisible();
    expect(headers(table)).toEqual(['Date', 'Stock', 'Operation', 'Quantity', 'Price', 'Amount', 'Ccy', 'Description']);
    const badgeIcon = (label: string) =>
      table.getByText(label, { exact: true }).element().closest('td')?.querySelector('svg');
    expect(badgeIcon('Buy')).not.toBeNull();

    // Broker and Asset Class are shown once ticked in Columns.
    await screen.getByRole('button', { name: 'Default columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Broker' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Asset Class' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(table.getByText('Equities', { exact: true })).toBeVisible();
    expect(headers(table).slice(0, 5)).toEqual(['Date', 'Broker', 'Stock', 'Asset Class', 'Operation']);
    expect(badgeIcon('Equities')).not.toBeNull();
  });

  it('Quantity is as wide as its header, with no room kept for a long number', async () => {
    await browser.viewport(1600, 800);
    installApi();
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Investments' });
    await expect.element(table.getByText('Monthly')).toBeVisible();

    const width = (name: string) => table.getByRole('columnheader', { name }).element().getBoundingClientRect().width;
    // A rate column keeps 14 characters of the numeric font, about 150px with its padding; the header takes less.
    expect(width('Quantity')).toBeLessThan(130);
    await browser.viewport(414, 896);
  });

  it('shows "Total Buy" and "Total Sold", each with its count and its unconverted warning', async () => {
    installApi();

    const screen = await render(page());

    await expect.element(screen.getByText('Total Buy')).toBeVisible();
    await expect.element(screen.getByText('855.72 €')).toBeVisible();
    await expect.element(screen.getByText('12 matching buys', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole('img', { name: /could not be converted/ }))
      .toHaveAccessibleName('2 matching buys could not be converted to EUR and are not included in the total.');
    await expect.element(screen.getByText('Total Sold')).toBeVisible();
    await expect.element(screen.getByText('100.00 €')).toBeVisible();
    await expect.element(screen.getByText('1 matching sale', { exact: true })).toBeVisible();
  });

  it('the table and the details show Price and Amount', async () => {
    installApi();

    const converted = await render(page(true));
    const table = converted.getByRole('table', { name: 'Investments' });
    await expect.element(table.getByText('71.31')).toBeVisible();
    await expect.element(table.getByText('855.72')).toBeVisible();

    await converted.rerender(page(false));

    await expect.element(table.getByText('142.62')).toBeVisible();
    await expect.element(table.getByText('1,711.44')).toBeVisible();
    await expect.element(table.getByText('USD')).toBeVisible();
    expect(headers(table)).toEqual(expect.arrayContaining(['Price', 'Amount']));
  });

  it('the Operation and Brokers filters, in the order of the panel, send the chosen values', async () => {
    const list = listStub();
    installApi({ investments: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    const groups = ['Months', 'Operation', 'Brokers', 'Stocks', 'Original Currency'].map((name) =>
      screen.getByRole('group', { name }).element(),
    );
    for (let i = 1; i < groups.length; i++)
      expect(groups[i - 1].compareDocumentPosition(groups[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await screen.getByRole('group', { name: 'Operation' }).getByRole('radio', { name: 'Sell' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ operation: ['sell'] });

    await screen.getByRole('group', { name: 'Brokers' }).getByRole('combobox').click();
    const brokers = screen
      .getByRole('option')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('option', { name: 'XTB' }).click();
    expect(brokers.filter((name) => name !== 'Select all')).toEqual(['XTB']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ broker_id: [3] });
  });

  it('the Stocks filter lists the stocks of the investments and sends the chosen tickers', async () => {
    const list = listStub();
    installApi({ investments: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('group', { name: 'Stocks' }).getByRole('button').click();
    await screen.getByRole('menuitemcheckbox', { name: 'BNDX' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ stock: ['BNDX'] });
  });
});

describe('Investments page details', () => {
  it('Investment Details list Asset Class after Stock, Price and Amount with their code, and Description last', async () => {
    await browser.viewport(1280, 800);
    installApi();
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Investments' }).getByText('Monthly').click();

    const panel = screen.getByRole('complementary', { name: 'Investment Details' });
    await expect.element(panel).toBeVisible();
    expect(
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
    ).toEqual([
      ['Date', '2025-03-10'],
      ['Broker', 'IBKR'],
      ['Stock', 'VT'],
      ['Asset Class', 'Equities'],
      ['Operation', 'Buy'],
      ['Quantity', '12'],
      ['Price', '142.62 USD'],
      ['Amount', '1,711.44 USD'],
      ['Description', 'Monthly'],
    ]);
    await browser.viewport(414, 896);
  });
});

describe('Investments page Add', () => {
  it('Add has Quantity and Amount, shows the price worked out as they are typed, and sends no price', async () => {
    const create = vi.fn<Api['investments']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ investments: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Investment' });

    await expect.element(dialog.getByRole('combobox', { name: 'Broker *' })).toHaveTextContent('IBKR');
    await expect
      .element(dialog.getByRole('group', { name: 'Operation' }).getByRole('radio', { name: 'Buy' }))
      .toBeChecked();
    expect(dialog.getByRole('textbox', { name: 'Price *' }).elements()).toEqual([]);

    await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('BNDX');
    await dialog.getByRole('group', { name: 'Operation' }).getByRole('radio', { name: 'Sell' }).click();
    await dialog.getByRole('textbox', { name: 'Quantity *' }).fill('7.3');
    await dialog.getByRole('textbox', { name: 'Amount *' }).fill('1000');
    await expect.element(dialog.getByText('1 BNDX = 136.986301 EUR')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Quantity *' }).fill('73');
    await expect.element(dialog.getByText('1 BNDX = 13.69863 EUR')).toBeVisible();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      broker_id: 1,
      stock: 'BNDX',
      operation: 'sell',
      quantity: 73,
      original_amount: 1000,
      original_currency: 'EUR',
      description: null,
    });
    expect(Object.keys(create.mock.calls[0][0])).not.toContain('price');
  });

  it('Edit opens with the amount of the investment', async () => {
    await browser.viewport(1280, 800);
    const update = vi.fn<Api['investments']['update']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ investments: { update } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Investments' }).getByText('Monthly').click();
    await screen
      .getByRole('complementary', { name: 'Investment Details' })
      .getByRole('button', { name: 'Edit' })
      .click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Investment' });

    await expect.element(dialog.getByRole('textbox', { name: 'Quantity *' })).toHaveValue('12');
    await expect.element(dialog.getByRole('textbox', { name: 'Amount *' })).toHaveValue('1711.44');
    await expect.element(dialog.getByText('1 VT = 142.62 USD')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Amount *' }).fill('1700');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(1, expect.objectContaining({ quantity: 12, original_amount: 1700 }));
    expect(Object.keys(update.mock.calls[0][1])).not.toContain('price');
    await browser.viewport(414, 896);
  });

  it('a ticker no stock has shows a warning that Save adds the stock', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Investment' });
    const ticker = dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' });

    await ticker.fill('WEBN.DE');
    await expect.element(dialog.getByText('WEBN.DE is not in Stocks: Save adds it.')).toBeVisible();

    await ticker.fill(' vt ');
    await expect.element(dialog.getByText(/is not in Stocks/)).not.toBeInTheDocument();
  });

  it('picking a stock that has a trading currency sets Original Currency to it', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Investment' });
    const currency = dialog.getByRole('combobox', { name: 'Original Currency *' });
    await expect.element(currency).toHaveTextContent('EUR');

    await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('BNDX');
    await expect.element(currency).toHaveTextContent('EUR');

    await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('vt');
    await expect.element(currency).toHaveTextContent('USD');
  });
});

describe('Investments page Bulk Update', () => {
  it('offers Date, Broker, Operation, Original Currency, Description', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByText('Monthly')).toBeVisible();

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual(['Date', 'Broker', 'Operation', 'Original Currency', 'Description']);
  });
});

describe('Investments page import', () => {
  it('the import wizard requires Broker, Stock, Operation, Quantity, and Amount, and has no Price', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(
      ['Date,Broker,Symbol,Operation,Quantity,Price,Amount,Currency,Description\n2025-03-10,IBKR,VT,Buy,1,2,2,USD,x\n'],
      'investments.csv',
      { type: 'text/csv' },
    );
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);

    const column = (field: string) => wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true });
    await expect.element(column('Stock Ticker Symbol')).toHaveTextContent('Symbol');
    await expect.element(column('Broker Ticker Symbol')).toHaveTextContent('Broker');
    await expect.element(column('Operation')).toHaveTextContent('Operation');
    await expect.element(column('Quantity')).toHaveTextContent('Quantity');
    await expect.element(column('Amount')).toHaveTextContent('Amount');
    await expect.element(column('Original Currency')).toHaveTextContent('Currency');
    expect(column('Price').elements()).toEqual([]);
  });
});

describe('Investments page fees', () => {
  it('the details show the fees of the investment, asked for in the currency of the header', async () => {
    const of = vi.fn<Api['fees']['of']>(() =>
      Promise.resolve({
        ok: true,
        data: {
          items: [
            {
              kind: 'tax',
              id: 3,
              date: '2025-03-10',
              original_amount: 12,
              original_currency: 'EUR',
              type: 'social',
              description: null,
              follows: false,
              external: false,
            },
          ],
          percent: 0.8,
        },
      }),
    );
    installApi({ fees: { of } });
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Investments' }).getByText('Monthly').click();

    const fees = screen
      .getByRole('complementary', { name: 'Investment Details' })
      .getByRole('region', { name: 'Fees' });
    await expect.element(fees.getByRole('heading')).toHaveTextContent('Fees (0.8%)');
    await expect.element(fees.getByRole('listitem')).toHaveTextContent('TaxSocial2025-03-1012.00 EUR');
    await expect.element(fees.getByRole('button', { name: 'Commission' })).toBeVisible();
    expect(of.mock.calls[0].slice(0, 1)).toEqual(['investments']);
    expect(of.mock.calls[0][2]).toBe('EUR');
  });
});

describe('Investments page and the transactions of investments', () => {
  /** No fees of the investment. */
  const noFees = () => Promise.resolve({ ok: true as const, data: { items: [], percent: null } });

  it('the details of a linked investment show the section Transaction', async () => {
    await browser.viewport(1280, 800);
    const of = vi.fn(() =>
      Promise.resolve({
        id: 5,
        status: 'approved' as const,
        bank_description: 'BUY 12 VT',
        bank_counterparty: null,
        bank_original_amount: -1711.44,
        bank_original_currency: 'USD',
      }),
    );
    installApi({
      investments: { list: listStub([investment(1, { transaction_id: 5 })]) },
      transactionLinks: { of },
      fees: { of: noFees },
    });
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Investments' }).getByText('Monthly').click();

    const section = screen
      .getByRole('complementary', { name: 'Investment Details' })
      .getByRole('region', { name: 'Transaction' });
    await expect.element(section.getByText('BUY 12 VT')).toBeVisible();
    await expect.element(section.getByRole('button', { name: 'Open transaction' })).toBeVisible();
    expect(of).toHaveBeenCalledWith('investments', 1, undefined);
    await browser.viewport(414, 896);
  });

  it('Edit of a linked investment disables Date, Currency, Broker, and Operation under the notice', async () => {
    installApi({
      investments: { list: listStub([investment(1, { transaction_id: 5 })]) },
      transactionLinks: { of: () => Promise.resolve(null) },
    });
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Investment' });
    await expect
      .element(
        dialog.getByText('Date, Currency, Broker, and Operation follow the linked transaction.', { exact: true }),
      )
      .toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Broker *' })).toBeDisabled();
    for (const operation of ['Buy', 'Sell'])
      await expect
        .element(dialog.getByRole('group', { name: 'Operation' }).getByRole('radio', { name: operation }))
        .toBeDisabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Quantity *' })).toBeEnabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Amount *' })).toBeEnabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' })).toBeEnabled();
  });

  it('a stock with another trading currency leaves the locked currency of a linked investment as it is', async () => {
    const update = vi.fn<Api['investments']['update']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({
      investments: {
        list: listStub([investment(1, { transaction_id: 5, original_currency: 'EUR', stock: 'BNDX' })]),
        update,
      },
      transactionLinks: { of: () => Promise.resolve(null) },
    });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Investment' });
    const currency = dialog.getByRole('combobox', { name: 'Original Currency *' });
    await expect.element(currency).toHaveTextContent('EUR');

    await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('vt');
    await dialog.getByRole('textbox', { name: 'Amount *' }).click();

    await expect.element(currency).toHaveTextContent('EUR');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall?.[1]).not.toMatchObject({ original_currency: 'USD' });
  });

  it('the filter Linked to a transaction is offered', async () => {
    const list = listStub();
    installApi({ investments: { list } });
    const screen = await render(page());
    await expect.element(screen.getByText('Monthly')).toBeVisible();
    await screen.getByRole('button', { name: 'Filters' }).click();

    const group = screen
      .getByRole('region', { name: 'Filters' })
      .getByRole('group', { name: 'Linked to a transaction' });
    await group.getByRole('radio', { name: 'Yes' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ transaction: true });
  });

  it('Bulk Update reports the linked investments whose locked fields it skipped', async () => {
    const batchUpdate = vi.fn<Api['investments']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 2, locked: 3 } }),
    );
    installApi({ investments: { batchUpdate } });
    const screen = await render(page());
    await expect.element(screen.getByText('Monthly')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    await dialog.getByRole('checkbox', { name: 'Update Description' }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.element(screen.getByText('Skipped the locked fields of 3 linked records')).toBeVisible();
  });
});
