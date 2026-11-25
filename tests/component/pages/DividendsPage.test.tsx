import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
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
  stock_id: 1,
  stock: 'AAPL',
  category_id: 0,
  category: 'Unknown',
  category_color: null,
  tax_rate: null,
  expected_taxes: null,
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

/** The income categories A→Z, then the built-in Unknown, as `incomeCategories.choices` answers them. */
const categoryChoices = vi.fn<Api['incomeCategories']['choices']>(() =>
  Promise.resolve(
    [
      { id: 4, name: 'Dividends', color: '#84d35e' },
      { id: 0, name: 'Unknown', color: '#d1d5db' },
    ].map((c) => ({ ...c, created_at: 0, updated_at: 0, origin: 'manual' as const })),
  ),
);

/** Every stock of Stocks A→Z, as `stocks.choices` answers them; no dividend names VT. */
const stockChoices = vi.fn<Api['stocks']['choices']>(() =>
  Promise.resolve(
    ['AAPL', 'MSFT', 'VT'].map((ticker, index) => ({
      id: index + 1,
      ticker,
      asset_class: null,
      currency: null,
      description: null,
      status: 'ok' as const,
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
    })),
  ),
);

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
    stocks: { choices: stockChoices, ...stubs.stocks },
    incomeCategories: { choices: categoryChoices, ...stubs.incomeCategories },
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
  it('shows "Total Dividends" and the columns Date, Stock, Amount, Ccy, Category, Description; Broker is hidden until asked for', async () => {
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
    expect(headers).toEqual(['Date', 'Stock', 'Amount', 'Ccy', 'Category', 'Description']);
  });

  it('the Brokers filter, before Stocks, lists the brokers of the dividends and sends the chosen ids', async () => {
    const list = listStub();
    installApi({ dividends: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    const brokersGroup = screen.getByRole('group', { name: 'Brokers' }).element();
    const stocksGroup = screen.getByRole('group', { name: 'Stocks' }).element();
    expect(brokersGroup.compareDocumentPosition(stocksGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await screen.getByRole('group', { name: 'Brokers' }).getByRole('combobox').click();
    const brokers = screen
      .getByRole('option')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('option', { name: 'XTB' }).click();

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
    const stock = dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' });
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

    await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('AAPL');
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('11');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      broker_id: 1,
      stock: 'AAPL',
      original_amount: 11,
      original_currency: 'EUR',
      // No income category chosen: the built-in Unknown.
      category_id: 0,
      description: null,
    });
  });
});

describe('Dividends page Stock suggestions', () => {
  it('typing in Stock lists the stocks of Stocks that contain the text, also one no dividend names; a click fills the stock', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Dividend' });
    const stock = dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' });

    await stock.fill('ms');
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['MSFT']);
    await stock.fill('v');
    await screen.getByRole('option', { name: 'VT' }).click();
    await expect.element(stock).toHaveValue('VT');
  });
});

describe('Dividends page Bulk Update', () => {
  it('offers Date, Broker, Stock Ticker Symbol, Original Currency, Income Category, Description', async () => {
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
    expect(offered).toEqual([
      'Date',
      'Broker',
      'Stock Ticker Symbol',
      'Original Currency',
      'Income Category',
      'Description',
    ]);

    // Nothing is known of what the dividends share: the date and the broker start empty.
    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /Date/ })).toHaveValue('');
    await dialog.getByRole('checkbox', { name: 'Update Broker' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Broker *' })).toHaveTextContent('Select broker...');
  });
});

describe('Dividends page income category', () => {
  it('Add has Income Category before Description, not required, with Unknown chosen; Save sends the chosen category', async () => {
    const create = vi.fn<Api['dividends']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ dividends: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Dividend' });

    const labels = [...dialog.element().querySelectorAll('label')].map((label) => label.textContent);
    expect(labels.slice(-2)).toEqual(['Income Category', 'Description']);
    const category = dialog.getByRole('combobox', { name: 'Income Category' });
    await expect.element(category).toHaveTextContent('Unknown');
    await category.click();
    await screen.getByRole('option', { name: 'Dividends' }).click();
    await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('AAPL');
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('11');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ category_id: 4 });
  });

  it('Dividend Details show Income Category and Expected Taxes before Description; no Expected Taxes without a rate', async () => {
    const rows = [
      dividend(1, {
        category_id: 4,
        category: 'Dividends',
        category_color: '#84d35e',
        original_amount: 200,
        original_currency: 'USD',
        tax_rate: 19,
        expected_taxes: 38,
        description: 'Taxed',
      }),
      dividend(2, { description: 'Free' }),
    ];
    installApi({ dividends: { list: listStub(rows) } });
    await browser.viewport(1280, 800);
    const screen = await render(page());
    const panel = screen.getByRole('complementary', { name: 'Dividend Details' });
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    const open = (description: string) =>
      screen.getByRole('row').filter({ hasText: description }).getByText('2025-03-10').click();

    await open('Taxed');
    await expect
      .poll(() => terms().slice(-3))
      .toEqual([
        ['Income Category', 'Dividends'],
        ['Expected Taxes (19%)', '38.00 USD'],
        ['Description', 'Taxed'],
      ]);
    await open('Free');
    await expect
      .poll(() => terms().slice(-2))
      .toEqual([
        ['Income Category', 'Unknown'],
        ['Description', 'Free'],
      ]);
    await browser.viewport(414, 896);
  });

  it('the Income Categories filter, after Stocks, sends the chosen category ids', async () => {
    const list = listStub();
    installApi({ dividends: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    const stocks = panel.getByRole('group', { name: 'Stocks' }).element();
    const categories = panel.getByRole('group', { name: 'Income Categories' }).element();
    expect(stocks.compareDocumentPosition(categories) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await panel.getByRole('group', { name: 'Income Categories' }).getByRole('button').click();
    await screen.getByRole('menuitemcheckbox', { name: 'Dividends' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ category_id: [4] });
  });

  it('the import wizard names the category Income Category, optional, and maps it from a Category column', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const text = 'Date,Broker,Stock,Amount,Currency,Category\n2025-03-10,IBKR,AAPL,3.20,USD,Dividends\n';
    await userEvent.upload(wizard.getByLabelText('CSV file'), new File([text], 'd.csv', { type: 'text/csv' }));

    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Income Category' }))
      .toHaveTextContent('Category');
    await expect.element(wizard.getByText('Income Category', { exact: true })).toBeVisible();
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
  });
});

describe('Dividends page import', () => {
  it('the import wizard names the stock Stock Ticker Symbol and maps it from a Stock, Symbol, or Ticker column', async () => {
    for (const header of ['Stock', 'Symbol', 'Ticker']) {
      installApi();
      const screen = await render(page());
      await screen.getByRole('button', { name: 'Import CSV' }).click();
      const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
      const text = `Date,Broker,${header},Amount,Currency\n2025-03-10,IBKR,AAPL,3.20,USD\n`;
      await userEvent.upload(
        wizard.getByLabelText('CSV file'),
        new File([text], 'dividends.csv', { type: 'text/csv' }),
      );

      await expect
        .element(wizard.getByRole('combobox', { name: 'Column for Stock Ticker Symbol' }))
        .toHaveTextContent(header);
      await expect.element(wizard.getByText('Stock Ticker Symbol *', { exact: true })).toBeVisible();
      // The broker is named by what the file holds of it; a column Broker is still mapped.
      await expect
        .element(wizard.getByRole('combobox', { name: 'Column for Broker Ticker Symbol' }))
        .toHaveTextContent('Broker');
      await screen.unmount();
    }
  });
});
