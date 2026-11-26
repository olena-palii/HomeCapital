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
  original_currency: 'EUR',
  amount: 12.5,
  currency: 'EUR',
  rate_match: 'exact',
  country: 'DE',
  type: 'social',
  year: null,
  description: 'Contribution',
  tax_year: 2025,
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
      options: () => Promise.resolve(['DE', 'UA']),
      ...stubs.taxes,
    },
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
  it('shows "Total Taxes" and the columns Date, Year, Amount, Currency, Country, Type, Description; Type shows its label', async () => {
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
    expect(headers).toEqual(['Date', 'Year', 'Amount', 'Ccy', 'Country', 'Type', 'Description']);
  });

  it('Type shows a badge with the icon of the type; "Unknown" has no icon', async () => {
    const types = ['tax', 'social', 'medical', 'military', 'unknown'] as const;
    installApi({ taxes: { list: listStub(types.map((type, index) => tax(index + 1, { type }))) } });

    const screen = await render(page());

    const table = screen.getByRole('table', { name: 'Taxes' });
    await expect.element(table.getByText('Unknown', { exact: true })).toBeVisible();
    const iconOf = (label: string) => {
      const badge = table.getByText(label, { exact: true }).element().closest('[data-badge]')!;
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
});

/** Opens Add Tax. */
async function openAdd(screen: Screen) {
  await screen.getByRole('button', { name: 'Add' }).click();
  return screen.getByRole('dialog', { name: 'Add Tax' });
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
  it('offers Date, Year, Original Currency, Country, Type, and Description', async () => {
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
    expect(offered).toEqual(['Date', 'Year', 'Original Currency', 'Country', 'Type', 'Description']);

    // Nothing is known of what the taxes share: the date and the type start empty.
    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /Date/ })).toHaveValue('');
    await dialog.getByRole('checkbox', { name: 'Update Type' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Select type...');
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
    expect(terms()).toEqual([
      ['Date', '2025-03-10'],
      ['Year', '2024'],
      ['Original Amount', '12.50'],
      ['Original Currency', 'EUR'],
      ['Country', 'DE'],
      ['Type', 'Social'],
      ['Description', 'Set'],
    ]);
    await screen.getByRole('table', { name: 'Taxes' }).getByText('Unset', { exact: true }).click();
    await expect.poll(() => terms()[1]).toEqual(['Year', '2025']);
    await browser.viewport(414, 896);
  });
});
