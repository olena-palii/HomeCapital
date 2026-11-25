import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { RatesPage } from '../../../src/pages/RatesPage';
import type { RatesPageProps } from '../../../src/pages/RatesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type RateRow = Awaited<ReturnType<Api['rates']['list']>>['items'][number];

/** A stored rate of 2025: 1 USD is 41.5 UAH. */
const rate = (id: number, fields: Partial<RateRow> = {}): RateRow => ({
  id,
  date: '2025-03-10',
  from_currency: 'USD',
  to_currency: 'UAH',
  rate: 41.5,
  created_at: 0,
  updated_at: 0,
  origin: 'fetched',
  ...fields,
});

/** A `rates.list` that answers with these rows and records every request. */
const listStub = (items: RateRow[] = [rate(1)]) =>
  vi.fn<Api['rates']['list']>(() => Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }));

/** Sets `window.api` with a `rates.list` of one rate, no currencies with stored rates, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    rates: { list: listStub(), currencies: () => Promise.resolve([]), ...stubs.rates },
  });

/** The page for 2025. */
const page = (props: Partial<RatesPageProps> = {}) => (
  <RatesPage
    scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }}
    defaultCodes={['EUR', 'USD', 'UAH']}
    onWrite={() => {}}
    syncing={false}
    {...props}
  />
);

describe('Rates page columns', () => {
  it('the columns are Date, From, To, Rate, and Source, every one sortable; Source names the origin', async () => {
    installApi({
      rates: {
        list: listStub([
          rate(1, { origin: 'manual', rate: 41.25 }),
          rate(2, { origin: 'fetched', date: '2025-03-09' }),
          rate(3, { origin: 'imported', date: '2025-03-08' }),
          rate(4, { origin: 'preloaded', date: '2025-03-07' }),
        ]),
      },
    });

    const screen = await render(page());

    const table = screen.getByRole('table', { name: 'Rates' });
    await expect.element(table.getByText('41.25')).toBeVisible();
    const headers = table.getByRole('columnheader').elements();
    expect(headers.map((header) => header.textContent)).toEqual(['Date', 'From', 'To', 'Rate', 'Source']);
    expect(headers.every((header) => header.querySelector('button'))).toBe(true);
    expect(
      ['Entered', 'Fetched', 'Imported', 'Preloaded'].map((name) => table.getByText(name).elements().length),
    ).toEqual([1, 1, 1, 1]);
  });
});

describe('Rates page requests', () => {
  it('first asks for the selected year as date_from / date_to, no currencies or sources, Date descending, page 1 of 10', async () => {
    const list = listStub();
    installApi({ rates: { list } });

    const screen = await render(page());

    await expect.element(screen.getByText('41.5')).toBeVisible();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({
      date_from: '2025-01-01',
      date_to: '2025-12-31',
      from_currency: [],
      to_currency: [],
      origin: [],
      search: '',
      sortBy: 'date',
      sortOrder: 'desc',
      page: 1,
      size: 10,
    });
    await expect.element(screen.getByRole('columnheader', { name: 'Date' })).toHaveAttribute('aria-sort', 'descending');
  });

  it('with All, the request has no date range', async () => {
    const list = listStub();
    installApi({ rates: { list } });

    const screen = await render(
      page({ scope: { year: 'all', currency: 'EUR', currencySymbol: '€', converted: true } }),
    );

    await expect.element(screen.getByText('41.5')).toBeVisible();
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('date_from');
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('date_to');
  });
});

/** Opens the filter panel. */
const openFilters = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByRole('button', { name: 'Filters' }).click();

describe('Rates page filters', () => {
  it('From and To list the currencies with stored rates in their order, send the chosen ones, and Reset clears them', async () => {
    const list = listStub();
    installApi({ currencies: currencyApi, rates: { list, currencies: () => Promise.resolve(['EUR', 'USD', 'PLN']) } });
    const screen = await render(page());
    await openFilters(screen);
    const codes = () =>
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent?.slice(0, 3))
        .filter((code) => code !== 'Sel');

    await screen.getByRole('combobox', { name: 'From' }).click();
    await expect.element(screen.getByRole('option', { name: /PLN/ })).toHaveTextContent('PLNPolish Zloty');
    expect(codes()).toEqual(['EUR', 'USD', 'PLN']);
    await screen.getByRole('option', { name: /USD/ }).click();
    await userEvent.keyboard('{Escape}');
    await screen.getByRole('combobox', { name: 'To' }).click();
    await expect.element(screen.getByRole('option', { name: /PLN/ })).toBeVisible();
    expect(codes()).toEqual(['EUR', 'USD', 'PLN']);
    await screen.getByRole('option', { name: /EUR/ }).click();
    await screen.getByRole('option', { name: /PLN/ }).click();
    await userEvent.keyboard('{Escape}');
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ from_currency: ['USD'], to_currency: ['EUR', 'PLN'], page: 1 });

    await screen.getByRole('button', { name: 'Reset' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ from_currency: [], to_currency: [] });
  });

  it('the Source filter offers Entered, Fetched, Imported, and Preloaded, sends the chosen sources, and Reset clears them', async () => {
    const list = listStub();
    installApi({ rates: { list } });
    const screen = await render(page());
    await openFilters(screen);
    const source = screen.getByRole('group', { name: 'Source' });
    await expect.element(source.getByRole('button', { name: 'Preloaded' })).toBeVisible();
    expect(
      source
        .getByRole('button')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Entered', 'Fetched', 'Imported', 'Preloaded']);

    await source.getByRole('button', { name: 'Entered' }).click();
    await source.getByRole('button', { name: 'Imported' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ origin: ['manual', 'imported'], page: 1 });

    await screen.getByRole('button', { name: 'Reset' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ origin: [] });
  });

  it('without any stored rate the From and To filters are not shown', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByText('41.5')).toBeVisible();

    await openFilters(screen);

    await expect.element(screen.getByRole('combobox', { name: 'From' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('combobox', { name: 'To' })).not.toBeInTheDocument();
  });
});

/** Yesterday's local date as `YYYY-MM-DD`. */
const yesterday = () => {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

/** The names of the currencies of the fake backend. */
const names: Record<string, string> = {
  CZK: 'Czech Koruna',
  EUR: 'Euro',
  PLN: 'Polish Zloty',
  UAH: 'Ukrainian Hryvnia',
  USD: 'US Dollar',
};

/** Every currency of the backend, in its order, and the defaults EUR, USD, UAH. */
const currencyApi = {
  list: () =>
    Promise.resolve({
      items: ['CZK', 'EUR', 'PLN', 'UAH', 'USD'].map((code, index) => ({
        id: index + 1,
        code,
        name: names[code],
        symbol: code,
        default: ['EUR', 'USD', 'UAH'].includes(code),
        priority: null,
        created_at: 0,
        updated_at: 0,
        origin: 'preloaded' as const,
      })),
      total: 5,
      totalPages: 1,
      page: 1,
      size: 5,
      defaultCount: 3,
    }),
  defaultCodes: () => Promise.resolve(['EUR', 'USD', 'UAH']),
};

/** Opens Add Rate. */
async function openAdd(screen: Awaited<ReturnType<typeof render>>) {
  await screen.getByRole('button', { name: 'Add' }).click();
  return screen.getByRole('dialog', { name: 'Add Rate' });
}

describe('Rates page Add / Edit', () => {
  it('Add opens with yesterday, the first two default currencies in one row, and an empty rate', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page({ defaultCodes: ['EUR', 'USD', 'UAH'] }));

    const dialog = await openAdd(screen);

    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue(yesterday());
    await expect.element(dialog.getByRole('combobox', { name: 'From *' })).toHaveTextContent('EUR');
    await expect.element(dialog.getByRole('combobox', { name: 'To *' })).toHaveTextContent('USD');
    const rateField = dialog.getByRole('textbox', { name: 'Rate *' });
    await expect.element(rateField).toHaveValue('');
    await expect.element(rateField).toHaveAttribute('placeholder', '0.00');
    const top = (locator: { element: () => Element }) => Math.round(locator.element().getBoundingClientRect().top);
    const [date, from, to, value] = [
      dialog.getByRole('textbox', { name: 'Date *' }),
      dialog.getByRole('combobox', { name: 'From *' }),
      dialog.getByRole('combobox', { name: 'To *' }),
      rateField,
    ].map(top);
    expect(to).toBe(from);
    expect([date < from, from < value]).toEqual([true, true]);
  });

  it('with one default currency, To starts empty', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page({ defaultCodes: ['EUR'] }));

    const dialog = await openAdd(screen);

    await expect.element(dialog.getByRole('combobox', { name: 'From *' })).toHaveTextContent('EUR');
    const to = dialog.getByRole('combobox', { name: 'To *' }).element().textContent ?? '';
    expect(['EUR', 'USD', 'UAH'].filter((code) => to.includes(code))).toEqual([]);
  });

  it('Save sends the rate as a number, then loads the rows and the currencies again and tells of the write', async () => {
    const create = vi.fn<Api['rates']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    const list = listStub();
    const currencies = vi.fn<Api['rates']['currencies']>(() => Promise.resolve([]));
    const onWrite = vi.fn();
    installApi({ currencies: currencyApi, rates: { list, create, currencies } });
    const screen = await render(page({ onWrite }));
    await expect.element(screen.getByText('41.5')).toBeVisible();
    const before = [list.mock.calls.length, currencies.mock.calls.length];
    const dialog = await openAdd(screen);

    await dialog.getByRole('textbox', { name: 'Rate *' }).fill('41.25');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ date: yesterday(), from_currency: 'EUR', to_currency: 'USD', rate: 41.25 });
    await expect.poll(() => [list.mock.calls.length, currencies.mock.calls.length]).toEqual(before.map((n) => n + 1));
    expect(onWrite).toHaveBeenCalledTimes(1);
  });

  it('an empty rate goes as null, and the backend\'s "Rate is required" shows under Rate', async () => {
    const create = vi.fn<Api['rates']['create']>(() =>
      Promise.resolve({ ok: false as const, issues: [{ field: 'rate', message: 'Rate is required' }] }),
    );
    installApi({ currencies: currencyApi, rates: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect
      .element(dialog.getByRole('textbox', { name: 'Rate *' }))
      .toHaveAccessibleDescription('Rate is required');
    expect(create.mock.lastCall?.[0]).toMatchObject({ rate: null });
  });

  it('the same-currency error shows under To, and "Duplicate entry" of an edit in the message box', async () => {
    const create = vi.fn<Api['rates']['create']>(() =>
      Promise.resolve({
        ok: false as const,
        issues: [{ field: 'to_currency', message: 'Cannot convert EUR to EUR: currencies must differ' }],
      }),
    );
    const update = vi.fn<Api['rates']['update']>(() =>
      Promise.resolve({ ok: false as const, issues: [{ message: 'Duplicate entry' }] }),
    );
    installApi({ currencies: currencyApi, rates: { create, update } });
    const screen = await render(page());
    const add = await openAdd(screen);
    await add.getByRole('button', { name: 'Save' }).click();
    await expect
      .element(add.getByRole('combobox', { name: 'To *' }))
      .toHaveAccessibleDescription('Cannot convert EUR to EUR: currencies must differ');
    await add.getByRole('button', { name: 'Cancel' }).click();

    await screen.getByRole('table', { name: 'Rates' }).getByRole('button', { name: 'Edit' }).click();
    const edit = screen.getByRole('dialog', { name: 'Edit Rate' });
    await edit.getByRole('button', { name: 'Save' }).click();

    await expect.element(edit.getByRole('alert')).toHaveTextContent('Duplicate entry');
  });

  it("Edit opens with the row's values and sends them to rates.update with the row's id", async () => {
    const update = vi.fn<Api['rates']['update']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ currencies: currencyApi, rates: { list: listStub([rate(7, { rate: 0.0241 })]), update } });
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Rates' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Rate' });
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue('2025-03-10');
    await expect.element(dialog.getByRole('combobox', { name: 'From *' })).toHaveTextContent('USD');
    await expect.element(dialog.getByRole('combobox', { name: 'To *' })).toHaveTextContent('UAH');
    await expect.element(dialog.getByRole('textbox', { name: 'Rate *' })).toHaveValue('0.0241');
    await dialog.getByRole('textbox', { name: 'Rate *' }).fill('0.025');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(7, {
      date: '2025-03-10',
      from_currency: 'USD',
      to_currency: 'UAH',
      rate: 0.025,
    });
  });
});

describe('Rates page selection', () => {
  it('selecting rows shows the selection bar with Delete and without Update', async () => {
    installApi({ rates: { list: listStub([rate(1), rate(2, { date: '2025-03-09' })]) } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Rates' });

    await table.getByRole('checkbox', { name: 'Select row' }).first().click();

    await expect.element(screen.getByText('1 selected')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Delete' }).first()).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });
});

/** Today's local date as `YYYY-MM-DD`. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('Rates page export', () => {
  const exportStub = () =>
    vi.fn<Api['rates']['export']>((_selection, columns) =>
      Promise.resolve({ ok: true as const, data: [columns.map(String)] }),
    );
  const saveStub = () =>
    vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/rates.csv' } }),
    );

  it('Export CSV saves rates-{year}-{today}.csv with the shown columns, headed as the table', async () => {
    const exportRows = exportStub();
    const saveCsv = saveStub();
    installApi({ rates: { export: exportRows }, files: { saveCsv } });
    const screen = await render(page());
    await expect.element(screen.getByText('41.5')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.lastCall?.[0]).toBe(`rates-2025-${today()}.csv`);
    expect(exportRows.mock.lastCall?.[1]).toEqual(['date', 'from_currency', 'to_currency', 'rate', 'origin']);
    expect(saveCsv.mock.lastCall?.[1]).toEqual([['Date', 'From', 'To', 'Rate', 'Source']]);
  });
});

/** Opens the import wizard with this CSV text, on the Map step. */
async function openWizard(screen: Awaited<ReturnType<typeof render>>, text: string) {
  await screen.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
  await userEvent.upload(wizard.getByLabelText('CSV file'), new File([text], 'rates.csv', { type: 'text/csv' }));
  return wizard;
}

describe('Rates page import', () => {
  it('the import wizard maps Date, Base/Quote aliases, and Rate as required fields and skips Source', async () => {
    installApi();
    const screen = await render(page());

    const wizard = await openWizard(screen, 'Date,Base,Quote,Rate,Source\n2025-03-10,USD,UAH,41.5,Fetched\n');

    const column = (field: string) => wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true });
    await expect.element(column('Date')).toHaveTextContent('Date');
    await expect.element(column('From')).toHaveTextContent('Base');
    await expect.element(column('To')).toHaveTextContent('Quote');
    await expect.element(column('Rate')).toHaveTextContent('Rate');
    await expect.element(wizard.getByText('Not imported: Source')).toBeVisible();
  });
});

describe('Rates page refresh pill', () => {
  it("a data-changed event sent by the page's own Add leaves no pill once the rows load again", async () => {
    const list = listStub();
    // The backend sends data-changed while it writes, before it answers the call.
    let emit = () => {};
    const create = vi.fn<Api['rates']['create']>(() => {
      emit();
      return Promise.resolve({ ok: true as const, data: {} as never });
    });
    const api = installApi({ currencies: currencyApi, rates: { list, create } });
    emit = () => api.emitDataChanged();
    const screen = await render(page());
    await expect.element(screen.getByText('41.5')).toBeVisible();
    const calls = list.mock.calls.length;
    const dialog = await openAdd(screen);
    await dialog.getByRole('textbox', { name: 'Rate *' }).fill('41.25');

    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
  });
});

describe('Rates page background changes', () => {
  it('rates written in the background load the table again, without a refresh pill', async () => {
    const list = listStub();
    const api = installApi({ rates: { list } });
    const screen = await render(page());
    await expect.element(screen.getByText('41.5')).toBeVisible();
    const calls = list.mock.calls.length;

    list.mockImplementation(() =>
      Promise.resolve({ items: [rate(1), rate(2, { rate: 42.75 })], total: 2, totalPages: 1, page: 1, size: 10 }),
    );
    api.emitDataChanged();

    await expect.element(screen.getByText('42.75')).toBeVisible();
    expect(list.mock.calls.length).toBe(calls + 1);
    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
  });

  it('the table waits while the details panel is open, and loads again once it is closed', async () => {
    const list = listStub();
    const api = installApi({ rates: { list } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Rates' }).getByText('41.5').click();
    const panel = screen.getByRole('complementary', { name: 'Rate Details' });
    await expect.element(panel).toBeVisible();
    const calls = list.mock.calls.length;

    api.emitDataChanged();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(list.mock.calls.length).toBe(calls);
    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();

    await userEvent.keyboard('{Escape}');

    await expect.element(panel).not.toBeInTheDocument();
    await expect.poll(() => list.mock.calls.length).toBe(calls + 1);
  });

  it('the table waits while a dialog is open', async () => {
    const list = listStub();
    const api = installApi({ currencies: currencyApi, rates: { list } });
    const screen = await render(page());
    await expect.element(screen.getByText('41.5')).toBeVisible();
    const calls = list.mock.calls.length;
    const dialog = await openAdd(screen);

    api.emitDataChanged();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(list.mock.calls.length).toBe(calls);

    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await expect.poll(() => list.mock.calls.length).toBe(calls + 1);
  });
});

describe('Rates page Sync rates', () => {
  it('stands before Add, starts a sync on a click, and reads "Syncing..." while rates are downloaded', async () => {
    const syncAll = vi.fn<Api['rates']['syncAll']>(() =>
      Promise.resolve({ ok: true as const, data: { inserted: 0, failed: [] } }),
    );
    installApi({ rates: { syncAll } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Rates' })).toBeVisible();

    const button = screen.getByRole('button', { name: 'Sync rates' });
    const add = screen.getByRole('button', { name: 'Add' }).element();
    expect(button.element().compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await button.click();
    expect(syncAll).toHaveBeenCalledTimes(1);

    await screen.rerender(page({ syncing: true }));
    await expect.element(screen.getByRole('button', { name: 'Syncing...' })).toBeDisabled();
  });
});
