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
  original_amount: 12.5,
  original_currency: 'EUR',
  amount: 12.5,
  currency: 'EUR',
  rate_match: 'exact',
  description: 'Q1',
  refund_of_id: null,
  transaction_id: null,
  account_id: null,
  account: null,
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

type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];

/** An account of a broker, as `accounts.choices` answers it. */
const account = (id: number, institution_id: number, institution_name: string, name: string): AccountChoice => ({
  identifiers: [],
  id,
  institution_id,
  institution_name,
  institution_kind: 'broker',
  name,
  label: `${institution_name} - ${name}`,
  currency: null,
  type: 'account',
  last_four: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
});

/** The account Main of Interactive Brokers and the account Trade of XTB. */
const accountChoices = () =>
  Promise.resolve([account(21, 1, 'Interactive Brokers', 'Main'), account(22, 3, 'XTB', 'Trade')]);

/** An `options` that answers the stocks and the broker ids of the dividends. */
const optionsStub = (stocks: string[] = ['AAPL', 'MSFT'], brokers: string[] = ['3']) =>
  vi.fn<Api['dividends']['options']>((column) =>
    // No dividend has an account.
    Promise.resolve(column === 'stock' ? stocks : column === 'account_id' ? [] : brokers),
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
      sync_symbol: null,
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
    accounts: { choices: () => Promise.resolve([]), ...stubs.accounts },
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
  it('shows "Total Dividends" and the columns Date, Stock, Amount, Ccy, Description; Broker is hidden until asked for', async () => {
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
    expect(headers).toEqual(['Date', 'Account', 'Stock', 'Amount', 'Ccy', 'Description']);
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

  it('choosing a broker keeps only the chosen accounts of it', async () => {
    const list = listStub();
    const options = vi.fn<Api['dividends']['options']>((column) =>
      Promise.resolve(column === 'stock' ? ['AAPL'] : column === 'account_id' ? ['21', '22'] : ['1', '3']),
    );
    installApi({ accounts: { choices: accountChoices }, dividends: { list, options } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Interactive Brokers - Main' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [21] });
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('group', { name: 'Brokers' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'XTB' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ broker_id: [3], account_id: [] });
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
    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      broker_id: 1,
      stock: 'AAPL',
      original_amount: 11,
      original_currency: 'EUR',
      description: null,
      account_id: null,
    });
  });

  it('the form starts with Broker, then Account; Account offers Unknown and the accounts of the picked broker, and another broker empties it', async () => {
    const create = vi.fn<Api['dividends']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ accounts: { choices: accountChoices }, dividends: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Dividend' });
    const broker = dialog.getByRole('combobox', { name: 'Broker *' });
    const accountField = dialog.getByRole('combobox', { name: 'Account *' });
    const offered = async () => {
      await accountField.click();
      return screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent);
    };

    const labels = [...dialog.element().querySelectorAll('label')].map((label) => label.textContent);
    expect(labels.slice(0, 3)).toEqual(['Broker *', 'Account *', 'Date *']);
    await expect.element(accountField).toHaveTextContent('Select account...');
    // The dialog opens with IBKR: its account, after Unknown.
    expect(await offered()).toEqual(['Unknown', 'Interactive Brokers - Main']);
    await screen.getByRole('option', { name: 'Interactive Brokers - Main' }).click();
    await expect.element(accountField).toHaveTextContent('Interactive Brokers - Main');

    await broker.click();
    await screen.getByRole('option', { name: 'XTB' }).click();
    // Another broker: the account is chosen again.
    await expect.element(accountField).toHaveTextContent('Select account...');
    expect(await offered()).toEqual(['Unknown', 'XTB - Trade']);
    await screen.getByRole('option', { name: 'XTB - Trade' }).click();

    await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('AAPL');
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('11');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ broker_id: 3, account_id: 22 });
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
  it('offers Date, Broker, Stock Ticker Symbol, Original Currency, Description', async () => {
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
    expect(offered).toEqual(['Date', 'Broker', 'Account', 'Stock Ticker Symbol', 'Original Currency', 'Description']);

    // Nothing is known of what the dividends share: the date and the broker start empty.
    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /Date/ })).toHaveValue('');
    await dialog.getByRole('checkbox', { name: 'Update Broker' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Broker *' })).toHaveTextContent('Select broker...');
  });

  it('Account offers the accounts of the broker the dividends share, and of the broker the update sets', async () => {
    const batchValues = vi
      .fn<Api['dividends']['batchValues']>()
      .mockResolvedValue({ ok: true, data: { broker_id: 1, stock_id: null, stock: null } });
    const batchUpdate = vi.fn<Api['dividends']['batchUpdate']>().mockResolvedValue({ ok: true, data: { updated: 1 } });
    installApi({ accounts: { choices: accountChoices }, dividends: { batchValues, batchUpdate } });
    const screen = await render(page());
    await expect.element(screen.getByText('Q1')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    const accountField = dialog.getByRole('combobox', { name: 'Account *' });
    const offered = async () => {
      await accountField.click();
      return screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent);
    };

    await dialog.getByRole('checkbox', { name: 'Update Account' }).click();
    expect(await offered()).toEqual(['Unknown', 'Interactive Brokers - Main']);
    await screen.getByRole('option', { name: 'Unknown' }).click();
    await dialog.getByRole('checkbox', { name: 'Update Broker' }).click();
    await dialog.getByRole('combobox', { name: 'Broker *' }).click();
    await screen.getByRole('option', { name: 'XTB' }).click();
    expect(await offered()).toEqual(['Unknown', 'XTB - Trade']);
    await screen.getByRole('option', { name: 'XTB - Trade' }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.poll(() => batchUpdate.mock.calls[0]?.[1]).toEqual({ broker_id: 3, account_id: 22 });
  });
});

describe('Dividends page without an income category', () => {
  it('the dialog, the details, and the filters have no income category and no expected taxes', async () => {
    installApi();
    await browser.viewport(1280, 800);
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Dividends' }).getByRole('row').nth(1).getByRole('cell').nth(1).click();
    const panel = screen.getByRole('complementary', { name: 'Dividend Details' });
    await expect.element(panel).toBeVisible();
    const names = [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(names).toEqual(['Broker', 'Account', 'Date', 'Stock', 'Original Amount', 'Description']);

    await screen.getByRole('button', { name: 'Filters' }).click();
    expect(screen.getByRole('group', { name: 'Income Categories' }).elements()).toHaveLength(0);

    await panel.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Dividend' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.getByText('Income Category').elements()).toHaveLength(0);
    await browser.viewport(414, 896);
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

describe('Dividends page fees', () => {
  it('the details show the fees of the dividend, asked for in the currency of the header', async () => {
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

    await screen.getByRole('table', { name: 'Dividends' }).getByRole('row').nth(1).getByRole('cell').nth(1).click();

    const fees = screen.getByRole('complementary', { name: 'Dividend Details' }).getByRole('region', { name: 'Fees' });
    await expect.element(fees.getByRole('heading')).toHaveTextContent('Fees (0.8%)');
    await expect.element(fees.getByRole('listitem')).toHaveTextContent('TaxSocial2025-03-1012.00 EUR');
    await expect.element(fees.getByRole('button', { name: 'Commission' })).toBeVisible();
    expect(of.mock.calls[0].slice(0, 1)).toEqual(['dividends']);
    expect(of.mock.calls[0][2]).toBe('EUR');
  });
});

describe('Dividends page reversal', () => {
  it('names a record with an amount below zero Reversal: the checkbox of Add and the filter', async () => {
    installApi();
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Filters' }).click();
    await expect.element(screen.getByRole('group', { name: 'Reversal' })).toBeVisible();
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Dividend' });
    await expect.element(dialog.getByRole('checkbox', { name: 'Reversal', exact: true })).not.toBeChecked();
  });
});
