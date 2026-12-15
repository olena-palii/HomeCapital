import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent, page as browser } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { TaxesPage } from '../../../src/pages/TaxesPage';
import type { TaxesPageProps } from '../../../src/pages/TaxesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type TaxRow = Awaited<ReturnType<Api['taxes']['list']>>['items'][number];

/** A stored tax of 2025, in EUR, converted into EUR. */
const tax = (id: number, fields: Partial<TaxRow> = {}): TaxRow => ({
  id,
  date: '2025-03-10',
  original_amount: 12.5,
  income_id: null,
  transfer_id: null,
  investment_id: null,
  crypto_investment_id: null,
  dividend_id: null,
  record: null,
  withheld: false,
  original_currency: 'EUR',
  amount: 12.5,
  currency: 'EUR',
  rate_match: 'exact',
  country: 'DE',
  type: 'social',
  base: 'unknown',
  year: null,
  description: 'Contribution',
  tax_year: 2025,
  refund_of_id: null,
  transaction_id: null,
  account_id: null,
  external: false,
  account: null,
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `taxes.list` that answers with these rows, a summary in EUR, and records every request. */
const listStub = (items: TaxRow[] = [tax(1)]) =>
  vi.fn<Api['taxes']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: { totalAmount: 12.5, currency: 'EUR', unconverted: 0 },
    }),
  );

/** The countries of the fake catalog. */
const countryNames: Record<string, string> = {
  DE: 'Germany',
  PL: 'Poland',
  UA: 'Ukraine',
  US: 'United States',
};

/** `countries.list` of the whole catalog. */
const countriesApi: ApiStubs['countries'] = {
  list: () =>
    Promise.resolve({
      items: Object.entries(countryNames).map(([code, name], index) => ({
        id: index + 1,
        code,
        name,
        created_at: 0,
        updated_at: 0,
        origin: 'preloaded' as const,
      })),
      total: 4,
      totalPages: 1,
      page: 1,
      size: 4,
    } as Awaited<ReturnType<Api['countries']['list']>>),
};

/** The names of the currencies of the fake backend. */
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

/**
 * Sets `window.api` with a `taxes.list` of one tax, used countries UA and DE, no original currencies, the catalog, and
 * these stubs.
 */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    taxes: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve([]),
      // The countries of the taxes; no tax has an account.
      options: (column: string) => Promise.resolve(column === 'country' ? ['DE', 'UA'] : []),
      ...stubs.taxes,
    },
    accounts: { choices: () => Promise.resolve([]), ...stubs.accounts },
    countries: { ...countriesApi, ...stubs.countries },
    currencies: { ...currencyApi, ...stubs.currencies },
  });

type Screen = Awaited<ReturnType<typeof render>>;

/** The page for 2025 in EUR. */
const page = (props: Partial<TaxesPageProps> = {}) => (
  <TaxesPage
    scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }}
    onWrite={() => {}}
    {...props}
  />
);

/** Today's local date as `YYYY-MM-DD`. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('Taxes page', () => {
  it('shows "Total Taxes" and the columns Date, Year, Amount, Currency, Country, Type, Base, Description; Type shows its label', async () => {
    installApi();

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Taxes');
    await expect.element(screen.getByText('Total Taxes')).toBeVisible();
    const table = screen.getByRole('table', { name: 'Taxes' });
    await expect.element(table.getByText('Contribution')).toBeVisible();
    await expect.element(table.getByText('Social', { exact: true })).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual([
      ...['Date', 'Year', 'Account', 'Amount', 'Ccy', 'Country', 'Type', 'Base', 'Withheld', 'Description'],
    ]);
  });

  it('Type shows a badge with the icon of the type; "Unknown" has no icon', async () => {
    const types = ['tax', 'social', 'medical', 'military', 'unknown'] as const;
    installApi({
      taxes: { list: listStub(types.map((type, index) => tax(index + 1, { type, base: 'incomes' }))) },
    });

    const screen = await render(page());

    const table = screen.getByRole('table', { name: 'Taxes' });
    // Unknown is also the account of every tax here: the badge of the type is the last of them.
    await expect.element(table.getByText('Unknown', { exact: true }).last()).toBeVisible();
    const iconOf = (label: string) => {
      const badge = table.getByText(label, { exact: true }).last().element().closest('[data-badge]')!;
      expect(badge.querySelector('[data-dot]')).toBeNull();
      return badge.querySelector('svg')?.innerHTML ?? null;
    };
    const icons = ['Tax', 'Social', 'Medical', 'Military'].map(iconOf);
    // Each type has an icon of its own.
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(4);
    expect(iconOf('Unknown')).toBeNull();
  });
});

describe('Taxes page Year column', () => {
  it('shows the tax year; a year that is not set shows muted', async () => {
    installApi({
      taxes: {
        list: listStub([
          tax(1, { year: 2024, tax_year: 2024, description: 'Set' }),
          tax(2, { year: null, tax_year: 2025, description: 'Unset' }),
        ]),
      },
    });

    const screen = await render(
      <>
        {page()}
        <span className="text-text-faint">faint</span>
      </>,
    );

    const table = screen.getByRole('table', { name: 'Taxes' });
    await expect.element(table.getByText('2024')).toBeVisible();
    const color = (element: Element) => getComputedStyle(element).color;
    const faint = color(screen.getByText('faint', { exact: true }).element());
    expect(color(table.getByText('2024').element())).not.toBe(faint);
    expect(color(table.getByText('2025', { exact: true }).element())).toBe(faint);
  });
});

describe('Taxes page filters', () => {
  it('the filter panel switches the year between Date paid and Tax year, and sends yearBy', async () => {
    const list = listStub();
    installApi({ taxes: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    const yearBy = screen.getByRole('group', { name: 'Year by' });
    const buttons = yearBy.getByRole('radio').elements();
    expect(buttons.map((button) => button.textContent)).toEqual(['Date paid', 'Tax year']);
    await expect.element(yearBy.getByRole('radio', { name: 'Date paid' })).toBeChecked();
    expect(list.mock.lastCall?.[0]).toMatchObject({ yearBy: 'date' });
    await yearBy.getByRole('radio', { name: 'Tax year' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ yearBy: 'tax_year' });
  });

  it('with All years Year by is not shown, and a chosen Tax year goes back to Date paid', async () => {
    const list = listStub();
    installApi({ taxes: { list } });
    const scope = { year: 2025 as const, currency: 'EUR', currencySymbol: '€', converted: true };
    const screen = await render(page({ scope }));
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Year by' }).getByRole('radio', { name: 'Tax year' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ yearBy: 'tax_year' });

    await screen.rerender(page({ scope: { ...scope, year: 'all' } }));

    await expect.element(screen.getByRole('group', { name: 'Year by' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('group', { name: 'Countries' })).toBeVisible();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ yearBy: 'date' });
  });

  it('the Countries filter lists the used countries with their names; the Types dropdown offers the five types', async () => {
    const list = listStub();
    installApi({ taxes: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('group', { name: 'Countries' }).getByRole('button').click();
    const items = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('menuitemcheckbox', { name: /UA/ }).click();

    expect(items.filter((name) => name !== 'Select all')).toEqual(['DE Germany', 'UA Ukraine']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ country: ['UA'] });
    await userEvent.keyboard('{Escape}');
    const types = screen.getByRole('group', { name: 'Types' }).getByRole('button');
    await expect.element(types).toHaveTextContent('All types');
    await types.click();
    expect(
      screen
        .getByRole('menuitemcheckbox')
        .elements()
        .map((item) => item.textContent)
        .filter((name) => name !== 'Select all'),
    ).toEqual(['Tax', 'Social', 'Medical', 'Military', 'Unknown']);
    // A type has its icon in the list; Unknown has none.
    const optionIcon = (name: string) =>
      screen.getByRole('menuitemcheckbox', { name }).element().querySelector('svg.text-text-muted');
    expect([Boolean(optionIcon('Medical')), Boolean(optionIcon('Unknown'))]).toEqual([true, false]);
    await screen.getByRole('menuitemcheckbox', { name: 'Medical' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ type: ['medical'] });
  });

  it('the table has the column Base after Type, and the filter Base', async () => {
    const list = listStub([tax(1, { base: 'dividends' })]);
    installApi({ taxes: { list } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Taxes' });
    await expect.element(table.getByText('Dividends', { exact: true })).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers.slice(headers.indexOf('Type'), headers.indexOf('Type') + 2)).toEqual(['Type', 'Base']);

    await screen.getByRole('button', { name: 'Filters' }).click();
    const bases = screen.getByRole('group', { name: 'Bases' }).getByRole('button');
    await expect.element(bases).toHaveTextContent('All bases');
    await bases.click();
    expect(
      screen
        .getByRole('menuitemcheckbox')
        .elements()
        .map((item) => item.textContent)
        .filter((name) => name !== 'Select all'),
    ).toEqual(['Incomes', 'Investments', 'Dividends', 'Unknown']);
    await screen.getByRole('menuitemcheckbox', { name: 'Investments' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ base: ['investments'] });
  });
});

/** Opens Add Tax. */
/** Opens Add with the account Unknown chosen: the form asks for the account to be chosen by hand. */
async function openAdd(screen: Screen) {
  await screen.getByRole('button', { name: 'Add' }).click();
  const dialog = screen.getByRole('dialog', { name: 'Add Tax' });
  await dialog.getByRole('combobox', { name: 'Account *' }).click();
  await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
  return dialog;
}

describe('Taxes page Add / Edit', () => {
  it('Add opens with no country and Unknown; the Country field lists "No country", then the used countries, then the others', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();

    const dialog = await openAdd(screen);

    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue(today());
    const country = dialog.getByRole('combobox', { name: 'Country' });
    await expect.element(country).toHaveTextContent('No country');
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Unknown');
    await country.click();
    await expect.element(screen.getByRole('option', { name: /PL/ })).toBeVisible();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => [...option.children].map((part) => part.textContent).join(' ') || option.textContent),
    ).toEqual(['No country', 'DE Germany', 'UA Ukraine', 'PL Poland', 'US United States']);
  });

  it('the Country field shows the chosen country as its code with its name', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();

    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Tax' });

    await expect.element(dialog.getByRole('combobox', { name: 'Country' })).toHaveTextContent('DE Germany');
  });

  it('an empty country goes to the backend as null', async () => {
    const create = vi.fn<Api['taxes']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ taxes: { create } });
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();
    const dialog = await openAdd(screen);

    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('5');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ country: null, type: 'unknown' });
  });
});

describe('Taxes page Year field', () => {
  it('Add has an optional Year field; Save sends it as a number, empty as null', async () => {
    const create = vi.fn<Api['taxes']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ taxes: { create } });
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();
    const blank = await openAdd(screen);
    await blank.getByRole('textbox', { name: 'Original Amount *' }).fill('5');
    await blank.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ year: null });

    const dialog = await openAdd(screen);
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('5');
    await dialog.getByRole('textbox', { name: 'Year' }).fill('2024');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ year: 2024 });
  });
});

describe('Taxes page Bulk Update', () => {
  it('offers Date, Year, Original Currency, Country, Type, Base, and Description', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual([
      'Date',
      'Year',
      'Account',
      'Original Currency',
      'Country',
      'Type',
      'Base',
      'Withholding Tax',
      'Description',
    ]);

    // Nothing is known of what the taxes share: the date and the type start empty.
    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /Date/ })).toHaveValue('');
    await dialog.getByRole('checkbox', { name: 'Update Type' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Select type...');
  });

  it('Bulk Update offers Base and reports the returns and the linked taxes it skipped, each on its own line', async () => {
    const answers = [
      { updated: 1, following: 1, fromRecord: 3 },
      { updated: 0, fromRecord: 1 },
    ];
    let calls = 0;
    const batchUpdate = vi.fn<Api['taxes']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: answers[calls++] }),
    );
    installApi({ taxes: { batchUpdate } });
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();
    const updateBase = async () => {
      await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
      await screen.getByRole('button', { name: 'Update' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
      await dialog.getByRole('checkbox', { name: 'Update Base' }).click();
      const base = dialog.getByRole('combobox', { name: 'Base' });
      await expect.element(base).toHaveTextContent('Select base...');
      await base.click();
      await screen.getByRole('option', { name: 'Incomes' }).click();
      await dialog.getByRole('button', { name: 'Update' }).click();
      return screen.getByRole('dialog', { name: 'Updated' });
    };

    const both = await updateBase();
    await expect.poll(() => batchUpdate.mock.lastCall?.[1]).toEqual({ base: 'incomes' });
    await expect
      .element(both.getByText('1 return follows its linked tax: the values it shares with it were not changed.'))
      .toBeVisible();
    await expect.element(both.getByText('3 taxes take their base from a linked record.')).toBeVisible();
    await both.getByRole('button', { name: 'OK' }).click();

    const linked = await updateBase();
    await expect.element(linked.getByText('1 tax takes its base from a linked record.')).toBeVisible();
    expect(linked.getByText(/return/).elements()).toHaveLength(0);
  });

  it('a click on a row opens Tax Details with Year after Date: the year of the tax, or the year of its date', async () => {
    installApi({
      taxes: {
        list: listStub([
          tax(1, { year: 2024, tax_year: 2024, description: 'Set' }),
          tax(2, { year: null, tax_year: 2025, description: 'Unset' }),
        ]),
      },
    });
    const screen = await render(page());
    const panel = screen.getByRole('complementary', { name: 'Tax Details' });
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);

    // Wide enough for the panel to leave the table in reach.
    await browser.viewport(1280, 800);
    await screen.getByRole('table', { name: 'Taxes' }).getByText('Set', { exact: true }).click();
    await expect.element(panel).toBeVisible();
    // The country is the code with its name from the catalog; the table keeps the code.
    await expect.poll(() => terms()[4]).toEqual(['Country', 'DE Germany']);
    await expect
      .element(screen.getByRole('table', { name: 'Taxes' }).getByText('DE', { exact: true }).first())
      .toBeVisible();
    expect(terms()).toEqual([
      ['Account', 'Unknown'],
      ['Date', '2025-03-10'],
      ['Year', '2024'],
      ['Original Amount', '12.50 EUR'],
      ['Country', 'DE Germany'],
      ['Type', 'Social'],
      ['Base', 'Unknown'],
      ['Withholding Tax', 'No'],
      ['Description', 'Set'],
    ]);
    // The description is under the panel: the date of the row is in reach.
    await screen.getByRole('row').filter({ hasText: 'Unset' }).getByText('2025-03-10').click();
    await expect.poll(() => terms()[2]).toEqual(['Year', '2025']);
    await browser.viewport(414, 896);
  });
});

describe('Taxes page country in the details', () => {
  it('a country never shows under the name of the country of the tax opened before, also when the catalog fails', async () => {
    const whole = countriesApi.list as NonNullable<ApiStubs['countries']>['list'] & (() => Promise<unknown>);
    let calls = 0;
    // The catalog answers the page and the first details, then fails.
    const list = (() => (++calls <= 2 ? whole({}) : Promise.reject(new Error('offline')))) as typeof whole;
    installApi({
      countries: { list },
      taxes: { list: listStub([tax(1, { description: 'German' }), tax(2, { country: 'PL', description: 'Polish' })]) },
    });
    const screen = await render(page());
    await browser.viewport(1280, 800);
    const panel = screen.getByRole('complementary', { name: 'Tax Details' });
    const country = () =>
      [...panel.element().querySelectorAll('dt')].find((dt) => dt.textContent === 'Country')?.nextElementSibling
        ?.textContent;

    await screen.getByRole('row').filter({ hasText: 'German' }).getByText('2025-03-10').click();
    await expect.poll(country).toBe('DE Germany');
    await screen.getByRole('row').filter({ hasText: 'Polish' }).getByText('2025-03-10').click();
    await expect.poll(country).toBe('PL');
    await browser.viewport(414, 896);
  });
});

describe('Taxes page record of a tax', () => {
  const record = {
    table: 'transfers' as const,
    id: 7,
    label: 'Black -> Wise',
    parts: [
      { date: '2025-03-10', amount: 100, currency: 'EUR' },
      { date: '2025-03-12', amount: 2500, currency: 'CZK' },
    ],
  };
  const linked = () => tax(1, { withheld: true, transfer_id: 7, record, description: 'Linked one' });
  const free = () => tax(2, { withheld: true, description: 'Free one' });
  /** Opens the details of a row by its description. */
  const openDetails = async (description: string) => {
    const screen = await render(page());
    await browser.viewport(1280, 800);
    await screen.getByRole('table', { name: 'Taxes' }).getByText(description, { exact: true }).click();
    return { screen, panel: screen.getByRole('complementary', { name: 'Tax Details' }) };
  };

  it('a linked return shows the record of its tax in Tax For without Link and without the button that unlinks, and its tax in Return For', async () => {
    const back = tax(4, {
      withheld: true,
      original_amount: -5,
      amount: -5,
      transfer_id: 7,
      record,
      refund_of_id: 1,
      description: 'Return one',
    });
    const paid = { id: 1, date: '2025-03-10', original_amount: 12.5, original_currency: 'EUR', description: null };
    installApi({
      taxes: { list: listStub([back]) },
      refunds: {
        of: () =>
          Promise.resolve({
            ok: true as const,
            data: { original: { ...paid, label: 'social' }, items: [], percent: null },
          }),
      },
    });
    const { panel } = await openDetails('Return one');

    await expect.element(panel.getByText('Linked', { exact: true })).toBeVisible();
    const charged = panel.getByRole('region', { name: 'Tax For' });
    await expect.element(charged.getByRole('listitem')).toBeVisible();
    expect(charged.getByRole('button').elements()).toHaveLength(0);
    const given = panel.getByRole('region', { name: 'Return For' });
    await expect.element(given.getByRole('listitem')).toHaveTextContent('Social12.50 EUR2025-03-10');
    await expect.element(given.getByRole('button', { name: 'Unlink transaction' })).toBeVisible();
    // What the return gives back comes first.
    const names = [...panel.element().querySelectorAll('section')].map((section) => section.getAttribute('aria-label'));
    expect(names).toEqual(['Return For', 'Tax For']);
    await browser.viewport(414, 896);
  });

  it('a return without a record has no Tax For, empty or not: it takes the record of the tax it is linked to', async () => {
    const back = tax(4, { withheld: true, original_amount: -5, amount: -5, description: 'Return one' });
    installApi({ taxes: { list: listStub([back]) } });
    const { panel } = await openDetails('Return one');

    await expect
      .element(panel.getByRole('region', { name: 'Return For' }).getByText('No linked transaction'))
      .toBeVisible();
    expect(panel.getByRole('region', { name: 'Tax For' }).elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('the For column is hidden until ticked; the details show Linked and the record as a card in Tax For', async () => {
    installApi({ taxes: { list: listStub([linked()]) } });
    const { screen, panel } = await openDetails('Linked one');

    expect(screen.getByRole('columnheader', { name: 'For' }).elements()).toHaveLength(0);
    await expect.element(panel.getByText('Linked', { exact: true })).toBeVisible();
    await expect
      .element(panel.getByRole('region', { name: 'Tax For' }).getByRole('listitem'))
      .toHaveTextContent('TransferBlack -> Wise100.00 EUR2025-03-102,500.00 CZK2025-03-12');
    // The record is in its section, not among the values.
    expect([...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent)).not.toContain('For');
    await browser.viewport(414, 896);
  });

  it('a tax without a record shows Unlinked and No linked transaction; Link opens the chooser and links the chosen record', async () => {
    const list = listStub([free()]);
    const records = vi.fn<Api['fees']['records']>((_kind, _id, table) =>
      Promise.resolve({
        ok: true,
        data:
          table === 'incomes'
            ? [
                {
                  table: 'incomes',
                  id: 4,
                  label: 'Salary',
                  parts: [{ date: '2025-03-10', amount: 1500, currency: 'EUR' }],
                },
              ]
            : [record],
      }),
    );
    const link = vi.fn<Api['fees']['link']>(() => Promise.resolve({ ok: true, data: 1 }));
    installApi({ taxes: { list }, fees: { records, link } });
    const { screen, panel } = await openDetails('Free one');
    const section = panel.getByRole('region', { name: 'Tax For' });

    await expect.element(panel.getByText('Unlinked', { exact: true })).toBeVisible();
    await expect.element(section.getByText('No linked transaction')).toBeVisible();
    const loads = list.mock.calls.length;
    await section.getByRole('button', { name: 'Link', exact: true }).click();
    const chooser = screen.getByRole('dialog', { name: 'Link Transaction' });
    // A tax is taken from an income: the chooser opens on Incomes, with the tax as a card on top.
    await expect.element(chooser.getByRole('radio', { name: 'Incomes' })).toBeChecked();
    await expect.element(chooser.getByRole('list', { name: 'This fee' }).getByText('This tax')).toBeVisible();
    expect(records).toHaveBeenCalledWith('taxes', 2, 'incomes', '');
    await chooser.getByRole('listitem').filter({ hasText: 'Salary' }).getByRole('button', { name: 'Link' }).click();

    await expect.poll(() => link.mock.calls).toEqual([['taxes', [2], 'incomes', 4]]);
    await expect.poll(() => chooser.query()).toBeNull();
    // The rows load again, so the panel shows the record.
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(loads);
    await browser.viewport(414, 896);
  });

  it('the button of the card asks first, and Unlink unlinks the tax; Cancel keeps the record', async () => {
    const unlink = vi.fn<Api['fees']['unlink']>(() => Promise.resolve({ ok: true, data: 1 }));
    installApi({ taxes: { list: listStub([linked()]) }, fees: { unlink } });
    const { screen, panel } = await openDetails('Linked one');
    const section = panel.getByRole('region', { name: 'Tax For' });

    await section.getByRole('button', { name: 'Unlink transaction' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Unlink Transaction' });
    await expect
      .element(confirm.getByText(/Unlink this/))
      .toHaveTextContent('Unlink this tax from Transfer Black -> Wise? Both stay, and the tax is linked to nothing.');
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    expect(unlink).not.toHaveBeenCalled();

    await section.getByRole('button', { name: 'Unlink transaction' }).click();
    await screen.getByRole('dialog', { name: 'Unlink Transaction' }).getByRole('button', { name: 'Unlink' }).click();

    await expect.poll(() => unlink.mock.calls).toEqual([['taxes', [1]]]);
    await browser.viewport(414, 896);
  });

  it('Add and Edit have no For', async () => {
    installApi({ taxes: { list: listStub([linked()]) } });
    const { screen, panel } = await openDetails('Linked one');

    await panel.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Tax' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.getByText('For', { exact: true }).elements()).toHaveLength(0);
    expect(dialog.getByText(/Black -> Wise/).elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('the Link Status filter sends the taxes with a record, or without one', async () => {
    const list = listStub();
    installApi({ taxes: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const group = screen.getByRole('group', { name: 'Link Status' });

    await group.getByRole('radio', { name: 'Linked', exact: true }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ linked: true });
    await group.getByRole('radio', { name: 'Unlinked' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ linked: false });
    await group.getByRole('radio', { name: 'All' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]?.linked).toBeUndefined();
  });

  it('a tax that is not a withholding tax has no Linked or Unlinked and no For section', async () => {
    installApi({ taxes: { list: listStub([tax(3, { description: 'Advance' })]) } });
    const { panel } = await openDetails('Advance');

    await expect.element(panel.getByRole('button', { name: 'Edit' })).toBeVisible();
    expect(panel.getByText(/^(Linked|Unlinked)$/).elements()).toHaveLength(0);
    expect(panel.getByRole('region', { name: 'Tax For' }).elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('Add has Withholding Tax after Type, unchecked, and Save sends it', async () => {
    const create = vi.fn<Api['taxes']['create']>(() => Promise.resolve({ ok: true, data: tax(9) }));
    installApi({ taxes: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const box = dialog.getByRole('checkbox', { name: 'Withholding Tax' });

    await expect.element(box).not.toBeChecked();
    await dialog.getByRole('textbox', { name: /Amount/ }).fill('5');
    await box.click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ withheld: true });
  });

  it('Add has the field Base after Type and sends it', async () => {
    const create = vi.fn<Api['taxes']['create']>(() => Promise.resolve({ ok: true, data: tax(9) }));
    installApi({ taxes: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const base = dialog.getByRole('combobox', { name: 'Base' });

    await expect.element(base).toHaveTextContent('Unknown');
    const boxes = dialog.getByRole('combobox').elements();
    const type = dialog.getByRole('combobox', { name: 'Type' }).element();
    expect(boxes[boxes.indexOf(type) + 1]).toBe(base.element());
    await dialog.getByRole('textbox', { name: /Amount/ }).fill('5');
    await base.click();
    await screen.getByRole('option', { name: 'Investments' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ base: 'investments' });
  });

  it('Add shows Type and Base in one row, below Country', async () => {
    installApi();
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const top = (name: string) =>
      Math.round(dialog.getByRole('combobox', { name }).element().getBoundingClientRect().top);

    expect(top('Base')).toBe(top('Type'));
    expect(top('Type')).toBeGreaterThan(top('Country'));
  });

  it('the Base dropdown shows the icon of each base before its name; Unknown has none', async () => {
    installApi();
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('combobox', { name: 'Base' }).click();
    const iconOf = (name: string) =>
      screen.getByRole('option', { name }).element().querySelector('svg')?.getAttribute('class') ?? '';

    expect(iconOf('Incomes')).toContain('lucide-wallet');
    expect(iconOf('Investments')).toContain('lucide-trending-up');
    expect(iconOf('Dividends')).toContain('lucide-circle-dollar-sign');
    expect(iconOf('Unknown')).not.toContain('lucide');
  });

  it('Edit of a tax linked to a record shows its base disabled', async () => {
    const linked = tax(4, { withheld: true, income_id: 7, base: 'incomes', description: 'Salary' });
    installApi({
      taxes: { list: listStub([linked, tax(5, { withheld: true, transfer_id: 8, description: 'Moved' })]) },
    });
    const screen = await render(page());
    await expect.element(screen.getByText('Salary', { exact: true })).toBeVisible();
    const edit = (description: string) =>
      screen.getByRole('row').filter({ hasText: description }).getByRole('button', { name: 'Edit' }).click();

    await edit('Salary');
    const dialog = screen.getByRole('dialog', { name: 'Edit Tax' });
    const base = dialog.getByRole('combobox', { name: 'Base' });
    await expect.element(base).toHaveTextContent('Incomes');
    await expect.element(base).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // A tax linked to a transfer keeps its own base.
    await edit('Moved');
    await expect
      .element(screen.getByRole('dialog', { name: 'Edit Tax' }).getByRole('combobox', { name: 'Base' }))
      .toBeEnabled();
  });
});

describe('Taxes page return', () => {
  /** A return of 80 EUR. */
  const back = (fields: Partial<TaxRow> = {}) =>
    tax(5, { original_amount: -80, amount: -80, description: 'Refund', ...fields });

  it('Add with Return ticked sends the amount with a minus, and without it as typed', async () => {
    const create = vi.fn<Api['taxes']['create']>(() => Promise.resolve({ ok: true, data: tax(9) }));
    installApi({ taxes: { create } });
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();

    const plain = await openAdd(screen);
    await expect.element(plain.getByRole('checkbox', { name: 'Return' })).not.toBeChecked();
    // A minus is not typed: the field keeps the digits.
    await plain.getByRole('textbox', { name: 'Original Amount *' }).fill('-120');
    await expect.element(plain.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('120');
    await plain.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ original_amount: 120 });
    expect(create.mock.lastCall?.[0]).not.toHaveProperty('refund');

    const dialog = await openAdd(screen);
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('120');
    await dialog.getByRole('checkbox', { name: 'Return' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ original_amount: -120 });
  });

  it('Edit of a return shows the amount without the minus and Return ticked; unticked, it sends the amount without it', async () => {
    const update = vi.fn<Api['taxes']['update']>(() => Promise.resolve({ ok: true, data: tax(5) }));
    installApi({ taxes: { list: listStub([back()]), update } });
    const screen = await render(page());
    await expect.element(screen.getByText('Refund')).toBeVisible();

    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Tax' });
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('80');
    const box = dialog.getByRole('checkbox', { name: 'Return' });
    await expect.element(box).toBeChecked();
    await box.click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => update.mock.lastCall?.[1]).toMatchObject({ original_amount: 80 });
  });

  it('Edit of a tax return shows the base of its original disabled', async () => {
    installApi({ taxes: { list: listStub([back({ refund_of_id: 1, base: 'dividends' })]) } });
    const screen = await render(page());
    await expect.element(screen.getByText('Refund')).toBeVisible();

    await screen.getByRole('button', { name: 'Edit' }).click();
    const base = screen.getByRole('dialog', { name: 'Edit Tax' }).getByRole('combobox', { name: 'Base' });

    await expect.element(base).toHaveTextContent('Dividends');
    await expect.element(base).toBeDisabled();
  });

  it('Bulk Update has no Return field', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await expect.element(dialog.getByRole('checkbox', { name: 'Update Date' })).toBeVisible();
    expect(dialog.getByRole('checkbox', { name: /^Return$|Update Return/ }).elements()).toHaveLength(0);
  });

  it('the table shows the converted and the original amount of a return with a minus', async () => {
    installApi({ taxes: { list: listStub([back({ original_amount: -100, original_currency: 'USD' })]) } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Taxes' });
    await expect.element(table.getByText('-80.00')).toBeVisible();

    await screen.rerender(page({ scope: { year: 2025, currency: 'EUR', currencySymbol: '€', converted: false } }));
    await expect.element(table.getByText('-100.00')).toBeVisible();
  });

  it('the details of a return show Return Amount without the minus, with its currency; a payment shows Original Amount', async () => {
    installApi({ taxes: { list: listStub([back(), tax(6, { description: 'Paid' })]) } });
    const screen = await render(page());
    const panel = screen.getByRole('complementary', { name: 'Tax Details' });
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    await browser.viewport(1280, 800);

    await screen.getByRole('table', { name: 'Taxes' }).getByText('Refund', { exact: true }).click();
    await expect.element(panel).toBeVisible();
    expect(terms()[3]).toEqual(['Return Amount', '80.00 EUR']);
    expect(terms().map(([name]) => name)).not.toContain('Return Currency');

    await screen.getByRole('row').filter({ hasText: 'Paid' }).getByText('2025-03-10').click();
    await expect.poll(() => terms()[3]).toEqual(['Original Amount', '12.50 EUR']);
    await browser.viewport(414, 896);
  });

  it('the Return filter offers All, Yes, and No, and lists by refund', async () => {
    const list = listStub();
    installApi({ taxes: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const group = screen.getByRole('group', { name: 'Return' });

    expect(
      group
        .getByRole('radio')
        .elements()
        .map((radio) => radio.textContent),
    ).toEqual(['All', 'Yes', 'No']);
    await group.getByRole('radio', { name: 'Yes' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ refund: true });
    await group.getByRole('radio', { name: 'No' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ refund: false });
    await group.getByRole('radio', { name: 'All' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]?.refund).toBeUndefined();
  });
});

type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];

/** The card Black of Monobank, ending in 1234, as `accounts.choices` answers it. */
const black: AccountChoice = {
  id: 11,
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  name: 'Black',
  label: 'Monobank - Black 26••••1234',
  currency: null,
  account_number: '26201234',
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
};

const accountsApi = { choices: () => Promise.resolve([black]) };

describe('Taxes page External', () => {
  it('the Account list has Unknown, External, then the accounts; Add with External sends it without an account; Edit of an External tax shows External', async () => {
    const create = vi.fn<Api['taxes']['create']>(() => Promise.resolve({ ok: true, data: tax(9) }));
    const list = listStub([tax(1, { external: true, withheld: true })]);
    installApi({ taxes: { create, list }, accounts: accountsApi });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Tax' });

    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    const offered = screen
      .getByRole('option')
      .elements()
      .map((option) => option.getAttribute('aria-label') ?? option.textContent);
    expect(offered).toEqual(['Unknown', 'External', 'Monobank - Black 26••••1234']);
    await screen.getByRole('option', { name: 'External' }).click();
    await dialog.getByRole('textbox', { name: /Amount/ }).fill('5');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ account_id: null, external: true });

    await screen.getByRole('table', { name: 'Taxes' }).getByText('Contribution').click();
    await screen.getByRole('complementary', { name: 'Tax Details' }).getByRole('button', { name: 'Edit' }).click();
    await expect
      .element(screen.getByRole('dialog', { name: 'Edit Tax' }).getByRole('combobox', { name: 'Account *' }))
      .toHaveTextContent('External');
  });

  it('picking External checks Withholding Tax and disables it; picking an account enables it and leaves it checked', async () => {
    const create = vi.fn<Api['taxes']['create']>(() => Promise.resolve({ ok: true, data: tax(9) }));
    installApi({ taxes: { create }, accounts: accountsApi });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const box = dialog.getByRole('checkbox', { name: 'Withholding Tax' });
    const pick = async (name: string) => {
      await dialog.getByRole('combobox', { name: 'Account *' }).click();
      await screen.getByRole('option', { name }).click();
    };

    await expect.element(box).not.toBeChecked();
    await pick('External');
    await expect.element(box).toBeChecked();
    await expect.element(box).toBeDisabled();
    await pick('Monobank - Black 26••••1234');
    await expect.element(box).toBeChecked();
    await expect.element(box).toBeEnabled();
    await dialog.getByRole('textbox', { name: /Amount/ }).fill('5');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => create.mock.lastCall?.[0])
      .toMatchObject({ account_id: 11, external: false, withheld: true });
  });

  it('the Account column and the details show External for an External tax and Unknown for one without an account', async () => {
    const list = listStub([
      tax(1, { external: true, withheld: true, description: 'Payroll' }),
      tax(2, { description: 'Loose' }),
    ]);
    installApi({ taxes: { list } });
    const screen = await render(page());
    await browser.viewport(1280, 800);
    const table = screen.getByRole('table', { name: 'Taxes' });
    const row = (description: string) => table.getByRole('row').filter({ hasText: description });

    await expect.element(row('Payroll').getByText('External')).toBeVisible();
    await expect.element(row('Loose').getByText('Unknown', { exact: true }).first()).toBeVisible();
    expect(row('Loose').getByText('External').elements()).toHaveLength(0);
    await table.getByText('Payroll').click();
    const panel = screen.getByRole('complementary', { name: 'Tax Details' });
    const first = panel.element().querySelector('dt')!;
    expect([first.textContent, first.nextElementSibling?.textContent]).toEqual(['Account', 'External']);
    await browser.viewport(414, 896);
  });

  it('the Account filter offers Unknown and External before the accounts and sends External; a change of Institutions keeps both', async () => {
    const list = listStub();
    installApi({
      taxes: { list, options: (column: string) => Promise.resolve(column === 'account_id' ? ['11'] : []) },
      accounts: accountsApi,
    });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });

    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'External' })).toBeVisible();
    const offered = screen
      .getByRole('option')
      .elements()
      .map((item) => item.getAttribute('aria-label') ?? item.textContent)
      .slice(1);
    expect(offered).toEqual(['Unknown', 'External', 'Monobank - Black 26••••1234']);
    await screen.getByRole('option', { name: 'Unknown' }).click();
    await screen.getByRole('option', { name: 'External' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [null, 'external'] });
    await userEvent.keyboard('{Escape}');

    expect(panel.getByRole('group', { name: 'Account Type' }).query()).toBeNull();
    await panel.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Monobank' }).click();
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ institution_id: [1], account_id: [null, 'external'] });
  });

  it('Bulk Update opens with External when every selected tax is External, and with no account for Unknown and External; it sets External, and Withholding Tax is checked and disabled while the account is External', async () => {
    const batchValues = vi
      .fn<Api['taxes']['batchValues']>()
      .mockResolvedValueOnce({ ok: true as const, data: { account_id: null, external: true, withheld: true } })
      .mockResolvedValue({ ok: true as const, data: { account_id: null, external: null, withheld: null } });
    const batchUpdate = vi.fn<Api['taxes']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 1 } }),
    );
    installApi({ taxes: { batchValues, batchUpdate }, accounts: accountsApi });
    const screen = await render(page());
    await expect.element(screen.getByText('Contribution')).toBeVisible();
    const open = async () => {
      await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
      await screen.getByRole('button', { name: 'Update' }).click();
      return screen.getByRole('dialog', { name: 'Bulk Update' });
    };

    const shared = await open();
    await shared.getByRole('checkbox', { name: 'Update Withholding Tax' }).click();
    const box = shared.getByRole('checkbox', { name: 'Withholding Tax', exact: true });
    await expect.element(box).toBeChecked();
    await expect.element(box).toBeDisabled();
    await shared.getByRole('checkbox', { name: 'Update Account' }).click();
    await expect.element(shared.getByRole('combobox', { name: 'Account *' })).toHaveTextContent('External');
    await shared.getByRole('button', { name: 'Cancel' }).click();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();

    const mixed = await open();
    await mixed.getByRole('checkbox', { name: 'Update Account' }).click();
    const field = mixed.getByRole('combobox', { name: 'Account *' });
    await expect.element(field).toHaveTextContent('Select account...');
    await field.click();
    await screen.getByRole('option', { name: 'External' }).click();
    await mixed.getByRole('button', { name: 'Update' }).click();
    await expect.poll(() => batchUpdate.mock.lastCall?.[1]).toEqual({ account_id: null, external: true });
  });

  it('Return For names an External tax of an unknown type External, not Unknown', async () => {
    const back = tax(4, { original_amount: -5, amount: -5, refund_of_id: 1, description: 'Return one' });
    const paid = { id: 1, date: '2025-03-10', original_amount: 12.5, original_currency: 'EUR', description: null };
    installApi({
      taxes: { list: listStub([back]) },
      refunds: {
        of: () =>
          Promise.resolve({
            ok: true as const,
            data: { original: { ...paid, label: 'unknown', external: true as const }, items: [], percent: null },
          }),
      },
    });
    const screen = await render(page());
    await browser.viewport(1280, 800);
    await screen.getByRole('table', { name: 'Taxes' }).getByText('Return one', { exact: true }).click();
    const panel = screen.getByRole('complementary', { name: 'Tax Details' });

    const given = panel.getByRole('region', { name: 'Return For' });
    await expect.element(given.getByRole('listitem')).toHaveTextContent('External12.50 EUR2025-03-10');
    await browser.viewport(414, 896);
  });
});

describe('Taxes page and the split of a tax', () => {
  it('the details of a tax made of a transaction have Split, which opens Split Tax with its type and splits a part off it', async () => {
    const split = vi.fn<Api['transactionLinks']['split']>(() =>
      Promise.resolve({ ok: true as const, data: { id: 9 } }),
    );
    installApi({
      taxes: { list: listStub([tax(1, { transaction_id: 5 })]) },
      transactionLinks: { of: () => Promise.resolve(null), split },
    });
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Taxes' }).getByText('Contribution').click();
    await screen.getByRole('complementary', { name: 'Tax Details' }).getByRole('button', { name: 'Split' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Split Tax' });
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('');
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('2');
    await dialog.getByRole('button', { name: 'Split' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(split).toHaveBeenCalledWith('taxes', 1, expect.objectContaining({ original_amount: 2, type: 'social' }));
  });
});
