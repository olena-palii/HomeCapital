import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { StocksPage } from '../../../src/pages/StocksPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';
import { shownTooltip } from '../tooltip';
import { shown } from '../wait';

type StockRow = Awaited<ReturnType<Api['stocks']['list']>>['items'][number];

/** A stored stock VT without an asset class and a currency, as the list answers it. */
const stock = (id: number, fields: Partial<StockRow> = {}): StockRow => ({
  id,
  ticker: 'VT',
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

type PriceSync = Awaited<ReturnType<Api['stockPrices']['syncStatus']>>;

/** A `stockPrices.syncStatus` that answers with these stocks; no download runs unless a stock is syncing. */
const syncStub = (stocks: PriceSync['stocks'] = []) =>
  vi.fn<Api['stockPrices']['syncStatus']>(() =>
    Promise.resolve({ syncing: stocks.some((entry) => entry.syncing), stocks }),
  );

/** The fake API of the page: these `stocks` and `stockPrices` methods, EUR and USD; no stock has a price status. */
const installApi = (methods: Partial<Api['stocks']>, prices: Partial<Api['stockPrices']> = {}) =>
  installFakeApi({
    currencies: currencyApi,
    stocks: { list: listStub([stock(1)]), ...methods },
    stockPrices: { syncStatus: syncStub(), ...prices },
  });

describe('Stocks page', () => {
  it('shows the columns Ticker, Asset Class, Ccy, Status, Description, with the asset class as a badge and empty when not set', async () => {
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
    ).toEqual(['Ticker', 'Asset Class', 'Ccy', 'Status', 'Description']);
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
    await dialog.getByRole('textbox', { name: 'Ticker Symbol *' }).fill('vt');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => create.mock.lastCall?.[0])
      .toEqual({ ticker: 'vt', sync_symbol: null, asset_class: null, currency: null, description: null });

    await screen.getByRole('button', { name: 'Add' }).click();
    await dialog.getByRole('textbox', { name: 'Ticker Symbol *' }).fill('BNDX');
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
      .toEqual({
        ticker: 'BNDX',
        sync_symbol: null,
        asset_class: 'bonds',
        currency: 'USD',
        description: 'World bonds',
      });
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
      'Ticker Symbol',
      'Sync Symbol',
      'Asset Class',
      'Trading Currency',
      'Description',
    ]);
    await panel.getByRole('button', { name: '4 dividends (USD)' }).click();

    expect(relations).toHaveBeenCalledWith(7);
    expect(open.mock.calls).toEqual([[{ page: 'data/dividends', filters: { stock: ['VT'] } }]]);
  });
});

describe('Stocks page sync symbol', () => {
  it('is a hidden column of the table, and shown in Stock Details after the ticker', async () => {
    installApi({
      list: listStub([stock(7, { ticker: 'WEBN', sync_symbol: 'WEBN.DE' })]),
      relations: vi.fn(() => Promise.resolve([])),
    });
    const screen = await render(<StocksPage />);
    const table = screen.getByRole('table', { name: 'Stocks' });
    await expect.element(table.getByText('WEBN', { exact: true })).toBeVisible();

    expect(
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent),
    ).not.toContain('Sync Symbol');
    await table.getByText('WEBN', { exact: true }).click();
    const panel = screen.getByRole('complementary', { name: 'Stock Details' });
    await expect.element(panel.getByText('WEBN.DE')).toBeVisible();
    const terms = [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(terms.slice(0, 2)).toEqual(['Ticker Symbol', 'Sync Symbol']);
  });
});

describe('Stocks page Edit sync symbol', () => {
  it('Sync Symbol stands after Ticker Symbol with its info, and Save sends it', async () => {
    const update = vi.fn<Api['stocks']['update']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ list: listStub([stock(7, { ticker: 'WEBN' })]), update });
    const screen = await render(<StocksPage />);
    await screen.getByRole('button', { name: 'Edit' }).first().click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Stock' });

    const labels = [...dialog.element().querySelectorAll('label')].map((label) => label.textContent);
    expect(labels.slice(0, 2)).toEqual(['Ticker Symbol *', 'Sync Symbol']);
    const field = dialog.getByRole('textbox', { name: 'Sync Symbol' });
    await expect
      .element(field)
      .toHaveAccessibleDescription(
        'The symbol Yahoo Finance knows the stock by, such as VWRA.L for VWRA on the London Stock Exchange. Leave empty to use the ticker.',
      );
    await field.fill('WEBN.DE');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => update.mock.lastCall).toEqual([7, expect.objectContaining({ sync_symbol: 'WEBN.DE' })]);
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
      await expect.element(column('Ticker Symbol')).toHaveTextContent('Symbol');
      await expect.element(column('Asset Class')).toHaveTextContent('Asset Class');
      await expect.element(column('Description')).toHaveTextContent('Description');
      await expect.element(wizard.getByText('Ticker Symbol *', { exact: true })).toBeVisible();
    },
  );
});

describe('Stocks page price status', () => {
  const rows = [
    stock(1, { ticker: 'VT' }),
    stock(2, { ticker: 'BNDX' }),
    stock(3, { ticker: 'IAU' }),
    stock(4, { ticker: 'NOPE' }),
    stock(5, { ticker: 'AAPL' }),
  ];
  const statuses: PriceSync['stocks'] = [
    { id: 1, status: 'synced', syncing: false },
    { id: 2, status: 'outdated', syncing: false },
    { id: 3, status: 'missing', syncing: false },
    { id: 4, status: 'unverified', syncing: false },
    { id: 5, status: null, syncing: false },
  ];
  const statusOf = (table: ReturnType<Awaited<ReturnType<typeof render>>['getByRole']>, ticker: string) =>
    table.getByRole('row').filter({ hasText: ticker }).element().querySelectorAll('td')[4].textContent;

  it('shows Synced, Outdated, Missing, and Unverified, each with its tooltip, and nothing for a stock without investments', async () => {
    installApi({ list: listStub(rows) }, { syncStatus: syncStub(statuses) });
    const screen = await render(<StocksPage />);
    const table = screen.getByRole('table', { name: 'Stocks' });
    await expect.element(table.getByText('AAPL')).toBeVisible();

    expect(['VT', 'BNDX', 'IAU', 'NOPE', 'AAPL'].map((ticker) => statusOf(table, ticker))).toEqual([
      'Synced',
      'Outdated',
      'Missing',
      'Unverified',
      '',
    ]);
    const tooltips: Record<string, string> = {
      Synced: 'All prices are up to date.',
      Outdated: 'Some prices are not up to date.',
      Missing: 'No prices, or none for the first investments.Sync, set the sync symbol, or add prices by hand.',
      Unverified:
        'Yahoo Finance does not know this ticker.Set the sync symbol, change the ticker, or add prices by hand.',
    };
    for (const [label, text] of Object.entries(tooltips)) {
      await userEvent.hover(table.getByText(label, { exact: true }));
      await expect.element(await shownTooltip(screen)).toHaveTextContent(text);
      await userEvent.unhover(table.getByText(label, { exact: true }));
    }
  });

  it('an exported file has no Status column', async () => {
    const exported = vi.fn<Api['stocks']['export']>(() => Promise.resolve({ ok: true as const, data: [[]] }));
    installFakeApi({
      currencies: currencyApi,
      stocks: { list: listStub(rows), export: exported },
      stockPrices: { syncStatus: syncStub(statuses) },
      files: { saveCsv: () => Promise.resolve({ ok: true as const, data: { saved: true, path: 'x' } as never }) },
    });
    const screen = await render(<StocksPage />);
    await expect.element(screen.getByRole('table').getByText('AAPL')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => exported.mock.lastCall?.[1]).toEqual(['ticker', 'asset_class', 'currency', 'description']);
  });

  it('a stock being downloaded shows "Syncing...", and the statuses load again when a download starts or ends', async () => {
    const syncStatus = syncStub(statuses);
    const api = installApi({ list: listStub(rows) }, { syncStatus });
    const screen = await render(<StocksPage />);
    const table = screen.getByRole('table', { name: 'Stocks' });
    await expect.element(table.getByText('Outdated', { exact: true })).toBeVisible();

    syncStatus.mockImplementation(() =>
      Promise.resolve({
        syncing: true,
        stocks: statuses.map((entry) => (entry.id === 2 ? { ...entry, syncing: true } : entry)),
      }),
    );
    api.emitPriceSyncChanged();

    await expect.element(table.getByText('Syncing...', { exact: true })).toBeVisible();
    expect(statusOf(table, 'BNDX')).toBe('Syncing...');

    syncStatus.mockImplementation(() =>
      Promise.resolve({
        syncing: false,
        stocks: statuses.map((entry) => (entry.id === 2 ? { ...entry, status: 'synced' as const } : entry)),
      }),
    );
    api.emitPriceSyncChanged();

    await expect.poll(() => statusOf(table, 'BNDX')).toBe('Synced');
  });
});

describe('Sync prices', () => {
  it('stands before Add, starts a sync on a click, and is a disabled turning "Syncing..." while it runs', async () => {
    let finish!: () => void;
    const sync = vi.fn<Api['stockPrices']['sync']>(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ ok: true, data: { inserted: 0, failed: [] } });
        }),
    );
    installApi({}, { sync });
    const screen = await render(<StocksPage />);
    await expect.element(screen.getByRole('table').getByText('VT')).toBeVisible();

    const button = screen.getByRole('button', { name: 'Sync prices' });
    await expect.element(button).toBeEnabled();
    const add = screen.getByRole('button', { name: 'Add' }).element();
    expect(button.element().compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await button.click();

    expect(sync).toHaveBeenCalledTimes(1);
    const syncing = screen.getByRole('button', { name: 'Syncing...' });
    await expect.element(syncing).toBeDisabled();

    finish();
    await expect.element(await shown(screen.getByRole('button', { name: 'Sync prices' }))).toBeEnabled();
  });

  it('reads "Syncing..." while a sync started in the background runs', async () => {
    const syncStatus = syncStub([{ id: 1, status: 'missing', syncing: true }]);
    const api = installApi({}, { syncStatus });
    const screen = await render(<StocksPage />);

    await expect.element(screen.getByRole('button', { name: 'Syncing...' })).toBeDisabled();

    syncStatus.mockImplementation(() =>
      Promise.resolve({ syncing: false, stocks: [{ id: 1, status: 'synced', syncing: false }] }),
    );
    api.emitPriceSyncChanged();

    await expect.element(await shown(screen.getByRole('button', { name: 'Sync prices' }))).toBeEnabled();
  });
});

describe('Stocks page Resync', () => {
  /** Stock Details of the stock ICOM with the id 7, and the page. */
  const openDetails = async (fields: Partial<StockRow> = {}, prices: Partial<Api['stockPrices']> = {}) => {
    const list = listStub([stock(7, { ticker: 'ICOM', ...fields })]);
    installApi({ list, relations: vi.fn(() => Promise.resolve([])) }, prices);
    const screen = await render(<StocksPage />);
    await screen.getByRole('table', { name: 'Stocks' }).getByText('ICOM').click();
    return { screen, list, panel: screen.getByRole('complementary', { name: 'Stock Details' }) };
  };

  it('Stock Details has Resync between Edit and Delete; it opens Resync Prices with the text naming the ticker', async () => {
    const { screen, panel } = await openDetails();

    await expect.element(panel.getByRole('button', { name: 'Resync' })).toBeVisible();
    const buttons = [...panel.element().querySelectorAll('button')].map((button) => button.textContent);
    expect(buttons.filter((name) => ['Edit', 'Resync', 'Delete'].includes(name))).toEqual(['Edit', 'Resync', 'Delete']);
    expect(panel.getByRole('button', { name: 'Resync' }).element().querySelector('.lucide-refresh-cw')).not.toBeNull();

    await panel.getByRole('button', { name: 'Resync' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Resync Prices' });
    await expect
      .element(dialog.getByText(/All stored prices of/))
      .toHaveTextContent(
        'All stored prices of ICOM for all years will be deleted, including entered and imported ones, and downloaded again from Yahoo Finance. This action cannot be undone.',
      );
    expect(dialog.getByText('ICOM', { exact: true }).element().tagName).toBe('STRONG');
    expect(dialog.element().querySelectorAll('p')).toHaveLength(1);
  });

  it('Resync Prices of an unverified stock says that nothing will be downloaded', async () => {
    const { screen, panel } = await openDetails({ status: 'unverified' });

    await panel.getByRole('button', { name: 'Resync' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Resync Prices' });

    await expect
      .element(
        dialog.getByText('Yahoo Finance does not know this stock, so no prices will be downloaded after the deletion.'),
      )
      .toBeVisible();
    expect(dialog.element().querySelectorAll('p')).toHaveLength(2);
  });

  it('confirming calls stockPrices.resync with the id of the stock, closes the dialog, and loads the table again', async () => {
    const resync = vi.fn<Api['stockPrices']['resync']>(() => Promise.resolve({ ok: true as const }));
    const { screen, panel, list } = await openDetails({}, { resync });
    await panel.getByRole('button', { name: 'Resync' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Resync Prices' });
    const loads = list.mock.calls.length;

    await dialog.getByRole('button', { name: 'Resync' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(resync.mock.calls).toEqual([[7]]);
    await vi.waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(loads));
  });

  it('a refused resync is shown in the dialog', async () => {
    const resync = vi.fn<Api['stockPrices']['resync']>(() =>
      Promise.resolve({ ok: false as const, issues: [{ message: 'No network connection' }] }),
    );
    const { screen, panel } = await openDetails({}, { resync });
    await panel.getByRole('button', { name: 'Resync' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Resync Prices' });

    await dialog.getByRole('button', { name: 'Resync' }).click();

    await expect.element(dialog.getByRole('alert')).toHaveTextContent('No network connection');
  });

  it('after Resync the status turns and shows the result when the download ends, with Stock Details still open', async () => {
    const entry = { id: 7, status: 'synced' as const, syncing: false };
    const syncStatus = syncStub([entry]);
    const resync = vi.fn<Api['stockPrices']['resync']>(() => {
      syncStatus.mockImplementation(() =>
        Promise.resolve({ syncing: true, stocks: [{ ...entry, status: 'missing' as const, syncing: true }] }),
      );
      return Promise.resolve({ ok: true as const });
    });
    const list = listStub([stock(7, { ticker: 'ICOM' })]);
    const api = installApi({ list, relations: vi.fn(() => Promise.resolve([])) }, { resync, syncStatus });
    const screen = await render(<StocksPage />);
    const table = screen.getByRole('table', { name: 'Stocks' });
    await table.getByText('ICOM').click();
    const panel = screen.getByRole('complementary', { name: 'Stock Details' });
    await panel.getByRole('button', { name: 'Resync' }).click();
    await screen.getByRole('dialog', { name: 'Resync Prices' }).getByRole('button', { name: 'Resync' }).click();
    await expect.element(table.getByText('Syncing...', { exact: true })).toBeVisible();

    syncStatus.mockImplementation(() => Promise.resolve({ syncing: false, stocks: [entry] }));
    api.emitPriceSyncChanged();

    await expect.element(table.getByText('Synced', { exact: true })).toBeVisible();
    await expect.element(panel.getByText('Synced', { exact: true })).toBeVisible();
  });
});
