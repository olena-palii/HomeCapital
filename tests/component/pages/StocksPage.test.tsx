import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { StocksPage } from '../../../src/pages/StocksPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';

type StockRow = Awaited<ReturnType<Api['stocks']['list']>>['items'][number];

/** A stored stock VT without an asset class and a currency, as the list answers it. */
const stock = (id: number, fields: Partial<StockRow> = {}): StockRow => ({
  id,
  ticker: 'VT',
  asset_class: null,
  currency: null,
  description: null,
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `stocks.list` that answers with these rows and records every request. */
const listStub = (items: StockRow[]) =>
  vi.fn<Api['stocks']['list']>(() => Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }));

/** Every currency of the backend: EUR and USD. */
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

/** The fake API of the page: these `stocks` methods, EUR and USD. */
const installApi = (methods: Partial<Api['stocks']>) =>
  installFakeApi({ currencies: currencyApi, stocks: { list: listStub([stock(1)]), ...methods } });

describe('Stocks page', () => {
  it('shows the columns Ticker, Asset Class, Ccy, Description, with the asset class as a badge and empty when not set', async () => {
    installApi({
      list: listStub([
        stock(1, { asset_class: 'reit', currency: 'USD', ticker: 'VNQ', description: 'Real estate ETF' }),
        stock(2, { ticker: 'BNDX' }),
      ]),
    });

    const screen = await render(<StocksPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Stocks');
    const table = screen.getByRole('table', { name: 'Stocks' });
    await expect.element(table.getByText('BNDX')).toBeVisible();
    expect(
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent),
    ).toEqual(['Ticker', 'Asset Class', 'Ccy', 'Description']);
    const cells = (ticker: string) =>
      [...table.getByRole('row').filter({ hasText: ticker }).element().querySelectorAll('td')]
        .map((cell) => cell.textContent)
        .filter((text) => text !== '');
    expect(cells('VNQ')).toEqual(['VNQ', 'REIT', 'USD', 'Real estate ETF']);
    expect(cells('BNDX')).toEqual(['BNDX']);
    // The asset class has its icon before its name.
    expect(table.getByText('REIT').element().closest('[data-badge]')!.querySelector('svg')).not.toBeNull();
  });

  it('the Asset Class filter sends the chosen classes', async () => {
    const list = listStub([stock(1)]);
    installApi({ list });
    const screen = await render(<StocksPage />);
    await screen.getByRole('button', { name: 'Filters' }).click();

    const group = screen.getByRole('group', { name: 'Asset Class' });
    expect(
      group
        .getByRole('button')
        .elements()
        .map((item) => item.textContent),
    ).toEqual(['Bonds', 'REIT', 'Commodities', 'Equities']);
    await group.getByRole('button', { name: 'Bonds' }).click();
    await group.getByRole('button', { name: 'Equities' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ asset_class: ['bonds', 'equities'] });
  });
});

describe('Stocks page Add', () => {
  it('has Ticker, Asset Class with None chosen and a hint for every class, Trading Currency with None chosen, and Description; Save sends them', async () => {
    const create = vi.fn<Api['stocks']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ create });
    const screen = await render(<StocksPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Stock' });

    const assetClass = dialog.getByRole('combobox', { name: 'Asset Class' });
    const currency = dialog.getByRole('combobox', { name: 'Trading Currency' });
    await expect.element(assetClass).toHaveTextContent('None');
    await expect.element(currency).toHaveTextContent('None');
    await dialog.getByRole('textbox', { name: 'Ticker *' }).fill('vt');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => create.mock.lastCall?.[0])
      .toEqual({ ticker: 'vt', asset_class: null, currency: null, description: null });

    await screen.getByRole('button', { name: 'Add' }).click();
    await dialog.getByRole('textbox', { name: 'Ticker *' }).fill('BNDX');
    await assetClass.click();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual([
      'None',
      'BondsFixed income',
      'REITReal estate',
      'CommoditiesGold, oil, metals',
      'EquitiesShares of companies',
    ]);
    const optionIcons = ['Bonds', 'REIT', 'Commodities', 'Equities'].map(
      (name) => screen.getByRole('option', { name, exact: true }).element().querySelector('svg')?.innerHTML,
    );
    // Each class has an icon of its own; None has none.
    expect(new Set(optionIcons.filter(Boolean)).size).toBe(4);
    expect(screen.getByRole('option', { name: 'None' }).element().querySelector('svg')).toBeNull();
    await screen.getByRole('option', { name: 'Bonds', exact: true }).click();
    await dialog.getByRole('textbox', { name: 'Description' }).fill('World bonds');
    await currency.click();
    await screen.getByRole('option', { name: /^USD/ }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => create.mock.lastCall?.[0])
      .toEqual({ ticker: 'BNDX', asset_class: 'bonds', currency: 'USD', description: 'World bonds' });
  });
});

describe('Stocks page Bulk Update', () => {
  it('offers Asset Class only and sends the chosen class', async () => {
    const batchUpdate = vi.fn<Api['stocks']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 1 } }),
    );
    const batchValues = vi.fn<Api['stocks']['batchValues']>(() =>
      Promise.resolve({ ok: true as const, data: { asset_class: null } }),
    );
    installApi({ batchUpdate, batchValues });
    const screen = await render(<StocksPage />);
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    expect(
      dialog
        .getByRole('checkbox', { name: /^Update / })
        .elements()
        .map((box) => box.getAttribute('aria-label')),
    ).toEqual(['Update Asset Class']);
    await dialog.getByRole('checkbox', { name: 'Update Asset Class' }).click();
    await dialog.getByRole('combobox', { name: 'Asset Class' }).click();
    await screen.getByRole('option', { name: 'Equities', exact: true }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.poll(() => batchUpdate.mock.lastCall?.[1]).toEqual({ asset_class: 'equities' });
  });
});

describe('Stocks page details', () => {
  it('Stock Details names the currency Trading Currency, lists the related dividends, and their link asks for Dividends of the stock', async () => {
    const relations = vi.fn(() => Promise.resolve([{ table: 'dividends', count: 4, currencies: ['USD'] }]));
    installApi({
      list: listStub([stock(7, { asset_class: 'equities', currency: 'USD', description: 'World' })]),
      relations,
    });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <StocksPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Stocks' }).getByText('VT').click();
    const panel = screen.getByRole('complementary', { name: 'Stock Details' });
    await expect.element(panel.getByRole('button', { name: '4 dividends (USD)' })).toBeVisible();
    expect([...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Ticker',
      'Asset Class',
      'Trading Currency',
      'Description',
    ]);
    await panel.getByRole('button', { name: '4 dividends (USD)' }).click();

    expect(relations).toHaveBeenCalledWith(7);
    expect(open.mock.calls).toEqual([[{ page: 'data/dividends', filters: { stock: ['VT'] } }]]);
  });
});

describe('Stocks page related investments', () => {
  it('Stock Details list the related investments, and their link asks for Investments of the stock', async () => {
    const relations = vi.fn(() => Promise.resolve([{ table: 'investments', count: 3, currencies: ['USD'] }]));
    installApi({ list: listStub([stock(7)]), relations });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <StocksPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Stocks' }).getByText('VT').click();
    const panel = screen.getByRole('complementary', { name: 'Stock Details' });
    await panel.getByRole('button', { name: '3 investments (USD)' }).click();

    expect(open.mock.calls).toEqual([[{ page: 'data/investments', filters: { stock: ['VT'] } }]]);
  });
});

describe('Stocks page import', () => {
  it.each(['Trading Currency', 'Currency', 'Ccy', 'Quote Currency', 'Listing Currency', 'Price Currency'])(
    'a column named %s is mapped to Trading Currency; Symbol to Ticker',
    async (header) => {
      installApi({});
      const screen = await render(<StocksPage />);
      await screen.getByRole('button', { name: 'Import CSV' }).click();
      const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
      const file = new File([`Symbol,Asset Class,${header},Description\nVT,equities,USD,World\n`], 'stocks.csv', {
        type: 'text/csv',
      });
      await userEvent.upload(wizard.getByLabelText('CSV file'), file);

      const column = (field: string) => wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true });
      await expect.element(column('Trading Currency')).toHaveTextContent(header);
      await expect.element(column('Ticker')).toHaveTextContent('Symbol');
      await expect.element(column('Asset Class')).toHaveTextContent('Asset Class');
      await expect.element(column('Description')).toHaveTextContent('Description');
      await expect.element(wizard.getByText('Ticker *', { exact: true })).toBeVisible();
    },
  );
});
