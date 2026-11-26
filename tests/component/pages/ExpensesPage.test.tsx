import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { ExpensesPage } from '../../../src/pages/ExpensesPage';
import type { ExpensesPageProps } from '../../../src/pages/ExpensesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';
import { shown } from '../wait';

type ExpenseRow = Awaited<ReturnType<Api['expenses']['list']>>['items'][number];

/** A stored expense of 2025, in EUR, converted into EUR. */
const expense = (id: number, fields: Partial<ExpenseRow> = {}): ExpenseRow => ({
  id,
  date: '2025-03-10',
  original_amount: 12.5,
  original_currency: 'EUR',
  amount: 12.5,
  currency: 'EUR',
  rate_match: 'exact',
  category_id: 1,
  category: 'Food',
  category_color: '#16a34a',
  mandatory: false,
  regular: false,
  subscription: false,
  description: 'Lunch',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** An `expenses.list` that answers with these rows, a summary in EUR, and records every request. */
const listStub = (items: ExpenseRow[] = [expense(1)]) =>
  vi.fn<Api['expenses']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: { totalAmount: 12.5, currency: 'EUR', unconverted: 0 },
    }),
  );

type CategoryDto = Awaited<ReturnType<Api['categories']['list']>>['items'][number];

/** A stored category of expenses. */
const category = (id: number, name: string, fields: Partial<CategoryDto> = {}): CategoryDto => ({
  id,
  name,
  mandatory: false,
  regular: false,
  color: '#2563eb',
  target: 'expenses',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** The built-in category of expenses without one, always the last choice. */
const unknown = category(0, 'Unknown', { origin: 'preloaded' });

/** A `categories.choices` that answers with these categories, then Unknown, as the backend does. */
const categoriesStub = (items: CategoryDto[] = [category(1, 'Food'), category(2, 'Rent')]) =>
  vi.fn<Api['categories']['choices']>(() => Promise.resolve([...items, unknown]));

/**
 * Sets `window.api` with an `expenses.list` of one expense, the categories Food, Rent, and Unknown, no original currencies,
 * and these stubs.
 */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    expenses: { list: listStub(), originalCurrencies: () => Promise.resolve([]), ...stubs.expenses },
    categories: { choices: categoriesStub(), ...stubs.categories },
  });

/** Opens the filter panel. */
const openFilters = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByRole('button', { name: 'Filters' }).click();

/** The page for 2025 in EUR. */
const page = (props: Partial<ExpensesPageProps> = {}) => (
  <ExpensesPage
    scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }}
    onWrite={() => {}}
    {...props}
  />
);

describe('Expenses page', () => {
  it('shows the title, the total "Total Expenses", and the columns of 5.1 but the original ones, Currency headed Ccy', async () => {
    installApi();

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Expenses');
    await expect.element(screen.getByText('Total Expenses')).toBeVisible();
    const table = screen.getByRole('table', { name: 'Expenses' });
    await expect.element(table.getByText('Lunch')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual([
      'Date',
      'Amount',
      'Ccy',
      'Category',
      'Mandatory',
      'Regular',
      'Subscription',
      'Description',
    ]);
  });
});

describe('Expenses page columns', () => {
  it('the Category column is at least 160px wide', async () => {
    installApi({ expenses: { list: listStub([expense(1, { category: 'Tax' })]) } });

    const screen = await render(page());

    await expect.element(screen.getByText('Tax')).toBeVisible();
    const category = screen.getByRole('columnheader', { name: 'Category' }).element().getBoundingClientRect();
    expect(category.width).toBeGreaterThanOrEqual(160);
  });
});

describe('Expenses page amount columns', () => {
  it('the table has Amount and Ccy and no Original columns; Columns lists Amount and Currency', async () => {
    installApi();
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Expenses' });
    await expect.element(table.getByText('Lunch')).toBeVisible();

    await screen.getByRole('button', { name: 'All columns' }).click();
    const options = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((option) => option.textContent);

    expect(options).toEqual([
      'Select all',
      'Date',
      'Amount',
      'Currency',
      'Category',
      'Mandatory',
      'Regular',
      'Subscription',
      'Description',
    ]);
  });
});

describe('Expenses page unconverted', () => {
  it('an unconverted expense shows empty Amount and Ccy cells, and its amount and currency with original amounts', async () => {
    const row = expense(1, { original_amount: 300, original_currency: 'UAH', amount: null, currency: 'EUR' });
    installApi({ expenses: { list: listStub([row]) } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Expenses' });
    await expect.element(table.getByText('Lunch')).toBeVisible();
    const cells = () =>
      table
        .getByRole('row')
        .nth(1)
        .getByRole('cell')
        .elements()
        .map((cell) => cell.textContent);
    // The checkbox, then Date, Amount, and Ccy.
    expect(cells().slice(1, 4)).toEqual(['2025-03-10', '', '']);

    await screen.rerender(page({ scope: { year: 2025, currency: 'EUR', currencySymbol: '€', converted: false } }));

    await expect.element(table.getByText('300.00')).toBeVisible();
    expect(cells().slice(1, 4)).toEqual(['2025-03-10', '300.00', 'UAH']);
  });
});

describe('Expenses page requests', () => {
  it('first asks for the selected year as date_from / date_to, no filters, Date descending, page 1 of 10', async () => {
    const list = listStub();
    installApi({ expenses: { list } });

    const screen = await render(page());

    await expect.element(screen.getByText('Lunch')).toBeVisible();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({
      date_from: '2025-01-01',
      date_to: '2025-12-31',
      currency: 'EUR',
      category_id: [],
      mandatory: 'all',
      regular: 'all',
      subscription: 'all',
      original_currency: [],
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
    installApi({ expenses: { list } });

    const screen = await render(
      page({ scope: { year: 'all', currency: 'EUR', currencySymbol: '€', converted: true } }),
    );

    await expect.element(screen.getByText('Lunch')).toBeVisible();
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('date_from');
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('date_to');
  });

  it('clicking Category sorts by category_id', async () => {
    const list = listStub();
    installApi({ expenses: { list } });
    const screen = await render(page());
    const category = screen.getByRole('columnheader', { name: 'Category' });

    await category.getByRole('button', { name: 'Category' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'category_id', sortOrder: 'asc' });
    await expect.element(category).toHaveAttribute('aria-sort', 'ascending');
  });
});

describe('Expenses page filters', () => {
  it("the Months filter of a selected year sends that month's date range", async () => {
    const list = listStub();
    installApi({ expenses: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('combobox', { name: 'Months' }).click();
    await screen.getByRole('option', { name: 'February' }).click();

    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ date_from: '2025-02-01', date_to: '2025-02-28', page: 1 });
  });

  it('the Months filter is hidden with All, and switching to All resets it', async () => {
    const list = listStub();
    installApi({ expenses: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('combobox', { name: 'Months' }).click();
    await screen.getByRole('option', { name: 'February' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ date_from: '2025-02-01' });

    await screen.rerender(page({ scope: { year: 'all', currency: 'EUR', currencySymbol: '€', converted: true } }));
    await expect.element(screen.getByRole('combobox', { name: 'Months' })).not.toBeInTheDocument();
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('date_from');

    await screen.rerender(page({ scope: { year: 2024, currency: 'EUR', currencySymbol: '€', converted: true } }));
    await expect.element(screen.getByRole('combobox', { name: 'Months' })).toHaveTextContent('All');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ date_from: '2024-01-01', date_to: '2024-12-31' });
  });

  it('the Categories filter lists the categories A→Z, then Unknown, and sends the chosen ids as numbers', async () => {
    const list = listStub();
    const categories = categoriesStub([category(3, 'Bank'), category(1, 'Food'), category(2, 'Rent')]);
    installApi({ expenses: { list }, categories: { choices: categories } });
    const screen = await render(page());
    await openFilters(screen);

    await screen.getByRole('group', { name: 'Categories' }).getByRole('button').click();
    const names = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('menuitemcheckbox', { name: 'Unknown' }).click();

    expect(names.filter((name) => name !== 'Select all')).toEqual(['Bank', 'Food', 'Rent', 'Unknown']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ category_id: [0] });
  });

  it('Mandatory and Regular filters send yes / no', async () => {
    const list = listStub();
    installApi({ expenses: { list } });
    const screen = await render(page());
    await openFilters(screen);

    await screen.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
    await screen.getByRole('group', { name: 'Regular' }).getByRole('radio', { name: 'No' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ mandatory: 'yes', regular: 'no' });
  });

  it('the Original Currency filter lists the original currencies of every expense and sends the chosen ones', async () => {
    const list = listStub();
    installApi({ expenses: { list, originalCurrencies: () => Promise.resolve(['EUR', 'UAH', 'PLN']) } });
    const screen = await render(page());
    await openFilters(screen);
    const group = screen.getByRole('group', { name: 'Original Currency' });
    await expect.element(group.getByRole('button', { name: 'PLN' })).toBeVisible();

    const names = group
      .getByRole('button')
      .elements()
      .map((option) => option.textContent);
    await group.getByRole('button', { name: 'UAH' }).click();
    await group.getByRole('button', { name: 'PLN' }).click();

    expect(names).toEqual(['EUR', 'UAH', 'PLN']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ original_currency: ['UAH', 'PLN'] });
  });

  it('without any original currency the Original Currency filter is not shown', async () => {
    installApi();
    const screen = await render(page());
    await openFilters(screen);

    await expect.element(screen.getByRole('group', { name: 'Regular' })).toBeVisible();
    await expect.element(screen.getByRole('group', { name: 'Original Currency' })).not.toBeInTheDocument();
  });

  it('initialFilters sends the filtered query on first load, opens the filter panel, shows changed, and Reset restores defaults', async () => {
    const list = listStub();
    installApi({ expenses: { list } });

    const screen = await render(page({ initialFilters: { category_id: ['1'], month: '3' } }));

    await expect.element(screen.getByText('Lunch')).toBeVisible();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({
      date_from: '2025-03-01',
      date_to: '2025-03-31',
      currency: 'EUR',
      category_id: [1],
      mandatory: 'all',
      regular: 'all',
      subscription: 'all',
      original_currency: [],
      search: '',
      sortBy: 'date',
      sortOrder: 'desc',
      page: 1,
      size: 10,
    });
    const filtersButton = screen.getByRole('button', { name: 'Filters, changed' });
    await expect.element(filtersButton).toHaveAttribute('aria-expanded', 'true');
    await expect.element(screen.getByRole('region', { name: 'Filters' })).toBeVisible();
    await expect.element(screen.getByRole('combobox', { name: 'Months' })).toHaveTextContent('March');

    await screen.getByRole('button', { name: 'Reset' }).click();

    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({
        date_from: '2025-01-01',
        date_to: '2025-12-31',
        category_id: [],
        mandatory: 'all',
        regular: 'all',
        original_currency: [],
      });
    await expect.element(screen.getByRole('combobox', { name: 'Months' })).toHaveTextContent('All');
    await expect.element(screen.getByRole('button', { name: 'Filters' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Filters, changed' }).elements()).toHaveLength(0);
  });
});

/** Today's local date as `YYYY-MM-DD`. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** The names of the currencies of the fake backend. */
const names: Record<string, string> = {
  AUD: 'Australian Dollar',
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
      items: ['AUD', 'CZK', 'EUR', 'PLN', 'UAH', 'USD'].map((code, index) => ({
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
      total: 6,
      totalPages: 1,
      page: 1,
      size: 6,
      defaultCount: 3,
    }),
  defaultCodes: () => Promise.resolve(['EUR', 'USD', 'UAH']),
};

/** Opens Add Expense. */
async function openAdd(screen: Awaited<ReturnType<typeof render>>) {
  await screen.getByRole('button', { name: 'Add' }).click();
  return screen.getByRole('dialog', { name: 'Add Expense' });
}

describe('Expenses page Add / Edit', () => {
  it('Add opens with today, an empty amount, EUR, no category, both flags unchecked, and an empty description', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page());

    const dialog = await openAdd(screen);

    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue(today());
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('');
    await expect
      .element(dialog.getByRole('textbox', { name: 'Original Amount *' }))
      .toHaveAttribute('placeholder', '0.00');
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toHaveTextContent('EUR');
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Select category...');
    await expect.element(dialog.getByRole('checkbox', { name: 'Mandatory' })).not.toBeChecked();
    await expect.element(dialog.getByRole('checkbox', { name: 'Regular' })).not.toBeChecked();
    const description = dialog.getByRole('textbox', { name: 'Description' });
    await expect.element(description).toHaveValue('');
    await expect.element(description).toHaveAttribute('placeholder', 'Enter description...');
  });

  it('Add shows Original Amount and Original Currency in one row, and Mandatory, Regular, and Subscription in one row; every other field alone', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const top = (element: Element) => Math.round(element.getBoundingClientRect().top);

    const tops = [
      dialog.getByRole('textbox', { name: 'Date *' }),
      dialog.getByRole('textbox', { name: 'Original Amount *' }),
      dialog.getByRole('combobox', { name: 'Original Currency *' }),
      dialog.getByRole('combobox', { name: 'Category *' }),
      dialog.getByRole('checkbox', { name: 'Mandatory' }),
      dialog.getByRole('checkbox', { name: 'Regular' }),
      dialog.getByRole('checkbox', { name: 'Subscription' }),
      dialog.getByRole('textbox', { name: 'Description' }),
    ].map((locator) => top(locator.element()));

    const [date, amount, currency, category, mandatory, regular, subscription, description] = tops;
    expect(currency).toBe(amount);
    expect(regular).toBe(mandatory);
    expect(subscription).toBe(mandatory);
    // Each row below the one before.
    const rows = [date, amount, category, mandatory, description];
    rows.slice(1).forEach((rowTop, index) => expect(rowTop).toBeGreaterThan(rows[index]));
  });

  it('the Original Currency field lists every currency with its name, the default ones first in default order, then A→Z', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('combobox', { name: 'Original Currency *' }).click();

    await expect.element(screen.getByRole('option', { name: /PLN/ })).toBeVisible();
    const shown = screen
      .getByRole('option')
      .elements()
      .map((option) => [...option.children].map((part) => part.textContent));
    expect(shown).toEqual([
      ['EUR', 'Euro'],
      ['USD', 'US Dollar'],
      ['UAH', 'Ukrainian Hryvnia'],
      ['AUD', 'Australian Dollar'],
      ['CZK', 'Czech Koruna'],
      ['PLN', 'Polish Zloty'],
    ]);
  });

  it('searching "zloty" in Original Currency finds PLN, and the field then shows PLN only', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const field = dialog.getByRole('combobox', { name: 'Original Currency *' });
    await field.click();

    await screen.getByRole('textbox', { name: 'Search currency...' }).fill('zloty');
    await screen.getByRole('option', { name: /PLN/ }).click();

    await expect.element(field).toHaveTextContent('PLN');
    expect(field.element().textContent).not.toContain('Zloty');
  });

  it('the Category field lists the categories, then Unknown last', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('combobox', { name: 'Category *' }).click();

    await expect.element(screen.getByRole('option', { name: 'Unknown' })).toBeVisible();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Food', 'Rent', 'Unknown']);
  });

  it('choosing a category copies its Mandatory and Regular into the checkboxes, which can still be changed', async () => {
    const categories = categoriesStub([category(1, 'Food'), category(2, 'Rent', { mandatory: true, regular: true })]);
    installApi({ currencies: currencyApi, categories: { choices: categories } });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const mandatory = dialog.getByRole('checkbox', { name: 'Mandatory' });
    const regular = dialog.getByRole('checkbox', { name: 'Regular' });

    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Rent' }).click();
    await expect.element(mandatory).toBeChecked();
    await expect.element(regular).toBeChecked();
    await regular.click();
    await expect.element(regular).not.toBeChecked();

    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Food' }).click();
    await expect.element(mandatory).not.toBeChecked();
    await expect.element(regular).not.toBeChecked();
  });

  it('Save sends the amount and the category id as numbers and an empty description as null', async () => {
    const create = vi.fn<Api['expenses']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ currencies: currencyApi, expenses: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('12.5');
    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Rent' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      original_amount: 12.5,
      original_currency: 'EUR',
      category_id: 2,
      mandatory: false,
      regular: false,
      subscription: false,
      description: null,
    });
  });

  it('an amount that is not a number, such as a lone ".", is sent as typed, not as NaN', async () => {
    const create = vi.fn<Api['expenses']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ currencies: currencyApi, expenses: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('.');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ original_amount: '.' });
  });

  it('a save error of a field shows under that field', async () => {
    const create = vi.fn<Api['expenses']['create']>(() =>
      Promise.resolve({
        ok: false as const,
        issues: [{ field: 'original_amount', message: 'Original amount is required' }],
      }),
    );
    installApi({ currencies: currencyApi, expenses: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect
      .element(dialog.getByRole('textbox', { name: 'Original Amount *' }))
      .toHaveAccessibleDescription('Original amount is required');
  });

  it("Edit opens with the row's values: the amount as text, the category chosen, the description", async () => {
    const row = expense(7, {
      date: '2025-04-02',
      original_amount: 1250.5,
      original_currency: 'UAH',
      category_id: 2,
      category: 'Rent',
      mandatory: true,
      description: null,
    });
    installApi({ currencies: currencyApi, expenses: { list: listStub([row]) } });
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue('2025-04-02');
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('1250.5');
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toHaveTextContent('UAH');
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Rent');
    await expect.element(dialog.getByRole('checkbox', { name: 'Mandatory' })).toBeChecked();
    await expect.element(dialog.getByRole('checkbox', { name: 'Regular' })).not.toBeChecked();
    await expect.element(dialog.getByRole('textbox', { name: 'Description' })).toHaveValue('');
  });
});

/** Selects the first row and opens Bulk Update. */
async function openBulk(screen: Awaited<ReturnType<typeof render>>) {
  await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
  await screen.getByRole('button', { name: 'Update' }).click();
  return screen.getByRole('dialog', { name: 'Bulk Update' });
}

describe('Expenses page Bulk Update', () => {
  it('offers Date, Original Currency, Category, Mandatory, Regular, and Description', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();

    const dialog = await openBulk(screen);

    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual([
      'Date',
      'Original Currency',
      'Category',
      'Mandatory',
      'Regular',
      'Subscription',
      'Description',
    ]);
  });

  it('Date, Original Currency, and Category start with what the selected expenses share and empty when they differ; Mandatory and Regular keep their defaults when they differ', async () => {
    const batchValues = vi
      .fn<Api['expenses']['batchValues']>()
      .mockResolvedValueOnce({
        ok: true,
        data: {
          date: '2025-03-10',
          original_currency: 'USD',
          category_id: 1,
          mandatory: true,
          regular: null,
          description: null,
        },
      })
      .mockResolvedValue({
        ok: true,
        data: {
          date: null,
          original_currency: null,
          category_id: null,
          mandatory: null,
          regular: null,
          description: null,
        },
      });
    installApi({ currencies: currencyApi, expenses: { batchValues } });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();

    /** Opens Bulk Update, ticks every field, and reads the starts. */
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    const starts = async () => {
      await screen.getByRole('button', { name: 'Update' }).click();
      for (const name of ['Date', 'Original Currency', 'Category', 'Mandatory', 'Regular'])
        await dialog.getByRole('checkbox', { name: `Update ${name}` }).click();
      const read = [
        (dialog.getByRole('textbox', { name: /Date/ }).element() as HTMLInputElement).value,
        dialog.getByRole('combobox', { name: 'Original Currency *' }).element().textContent,
        dialog.getByRole('combobox', { name: 'Category *' }).element().textContent,
        dialog.getByRole('checkbox', { name: 'Mandatory', exact: true }).element().getAttribute('aria-checked'),
        dialog.getByRole('checkbox', { name: 'Regular', exact: true }).element().getAttribute('aria-checked'),
      ];
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      return read;
    };

    expect(await starts()).toEqual(['2025-03-10', 'USD', 'Food', 'true', 'false']);
    // The one expense of the table is every expense of the year: the selection is the query of the table.
    expect(batchValues.mock.lastCall?.[0]).toMatchObject({ date_from: '2025-01-01', date_to: '2025-12-31' });
    expect(await starts()).toEqual(['', 'Select currency...', 'Select category...', 'false', 'false']);
  });

  it('Bulk Update of Category leaves Mandatory and Regular as they are', async () => {
    const batchUpdate = vi.fn<Api['expenses']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 1, moved: { taxes: 0, commissions: 0 } } }),
    );
    const categories = categoriesStub([category(1, 'Food'), category(2, 'Rent', { mandatory: true, regular: true })]);
    installApi({ currencies: currencyApi, categories: { choices: categories }, expenses: { batchUpdate } });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();
    const dialog = await openBulk(screen);
    await dialog.getByRole('checkbox', { name: 'Update Mandatory' }).click();
    await dialog.getByRole('checkbox', { name: 'Update Category' }).click();

    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Rent' }).click();

    await expect.element(dialog.getByRole('checkbox', { name: 'Mandatory' })).not.toBeChecked();
    await dialog.getByRole('button', { name: 'Update' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(batchUpdate.mock.lastCall?.[1]).not.toHaveProperty('regular');
    expect(batchUpdate.mock.lastCall?.[1]).toHaveProperty('mandatory', false);
  });

  it('Bulk Update sends the category id as a number', async () => {
    const batchUpdate = vi.fn<Api['expenses']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 1, moved: { taxes: 0, commissions: 0 } } }),
    );
    installApi({ currencies: currencyApi, expenses: { batchUpdate } });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();
    const dialog = await openBulk(screen);

    await dialog.getByRole('checkbox', { name: 'Update Category' }).click();
    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Food' }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(batchUpdate.mock.lastCall?.[1]).toEqual({ category_id: 1 });
  });
});

describe('Expenses page categories of another table', () => {
  /** Food keeps its expenses; Taxes keeps them as taxes. */
  const targets = () => categoriesStub([category(1, 'Food'), category(3, 'Taxes', { target: 'taxes' })]);

  it('saving with a category of another target asks "This expense will be moved to Taxes." and saves only on confirm', async () => {
    const create = vi.fn<Api['expenses']['create']>(() =>
      Promise.resolve({ ok: true as const, data: { moved: { table: 'taxes' as const, id: 5 } } }),
    );
    installApi({ currencies: currencyApi, categories: { choices: targets() }, expenses: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('120');
    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Taxes' }).click();

    await dialog.getByRole('button', { name: 'Save' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Move to Taxes?' });
    await expect
      .element(confirm.getByText('This expense will be moved to Taxes and removed from Expenses.'))
      .toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(confirm).not.toBeInTheDocument();
    await expect.element(dialog).toBeVisible();
    expect(create).not.toHaveBeenCalled();

    await dialog.getByRole('button', { name: 'Save' }).click();
    await screen.getByRole('dialog', { name: 'Move to Taxes?' }).getByRole('button', { name: 'Move' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledOnce();
  });

  it('Bulk Update with such a category asks the same with the number of expenses', async () => {
    const batchUpdate = vi.fn<Api['expenses']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 0, moved: { taxes: 2, commissions: 0 } } }),
    );
    const list = listStub([expense(1), expense(2, { description: 'Dinner' })]);
    installApi({ currencies: currencyApi, categories: { choices: targets() }, expenses: { list, batchUpdate } });
    const screen = await render(page());
    await expect.element(screen.getByText('Dinner')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('checkbox', { name: 'Select row' }).last().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await dialog.getByRole('checkbox', { name: 'Update Category' }).click();
    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Taxes' }).click();

    await dialog.getByRole('button', { name: 'Update' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Move to Taxes?' });
    await expect
      .element(confirm.getByText('2 expenses will be moved to Taxes and removed from Expenses.'))
      .toBeVisible();
    expect(batchUpdate).not.toHaveBeenCalled();
    await confirm.getByRole('button', { name: 'Move' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(batchUpdate.mock.lastCall?.[1]).toEqual({ category_id: 3 });
  });
});

/** Opens the import wizard with this CSV text, on the Map step. */
async function openWizard(screen: Awaited<ReturnType<typeof render>>, text: string) {
  await screen.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
  await userEvent.upload(wizard.getByLabelText('CSV file'), new File([text], 'expenses.csv', { type: 'text/csv' }));
  return wizard;
}

describe('Expenses page import', () => {
  it('the import wizard maps Amount/Currency aliases to Original Amount/Currency, makes Category optional, and skips Converted columns', async () => {
    installApi();
    const screen = await render(page());

    const wizard = await openWizard(
      screen,
      'Date,Amount,Currency,Converted Amount,Converted Currency,Category\n2025-03-10,12.50,USD,11.00,EUR,Food\n',
    );

    const column = (field: string) => wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true });
    await expect.element(column('Date')).toHaveTextContent('Date');
    await expect.element(column('Original Amount')).toHaveTextContent('Amount');
    await expect.element(column('Original Amount')).not.toHaveTextContent('Converted');
    await expect.element(column('Original Currency')).toHaveTextContent('Currency');
    await expect.element(column('Original Currency')).not.toHaveTextContent('Converted');
    await expect.element(wizard.getByText('Not imported: Converted Amount, Converted Currency')).toBeVisible();
    await expect.element(column('Category')).toHaveTextContent('Category');
    await expect.element(wizard.getByText('Original Currency *', { exact: true })).toBeVisible();
    await expect.element(wizard.getByText('Category *', { exact: true })).not.toBeInTheDocument();
  });

  it('the import wizard maps a CCY column to Original Currency', async () => {
    installApi();
    const screen = await render(page());

    const wizard = await openWizard(screen, 'Date,Amount,CCY\n2025-03-10,12.50,USD\n');

    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Original Currency' }))
      .toHaveTextContent('CCY');
  });

  it('a value set by hand takes the field of the Add dialog: the currency, a category by its name, a flag as Yes or No', async () => {
    installApi();
    const screen = await render(page());
    const wizard = await openWizard(screen, 'Date,Amount\n2025-03-10,12.50\n');
    const setValue = async (field: string) => {
      await wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }).click();
      await screen.getByRole('option', { name: 'Set a value' }).click();
      return wizard.getByRole('group', { name: `Value for ${field}` });
    };

    // Original Currency starts with the currency of a new expense, so it is mapped at once.
    await expect.element(wizard.getByText('Please map all required fields: Original Currency')).toBeVisible();
    await setValue('Original Currency');
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
    const category = await setValue('Category');
    await category.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Rent' }).click();
    const mandatory = await setValue('Mandatory');
    await expect.element(mandatory.getByRole('checkbox', { name: 'Mandatory' })).not.toBeChecked();

    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    const table = wizard.getByRole('table').element();
    expect([...table.querySelectorAll('th')].map((cell) => cell.textContent)).toEqual([
      'Date',
      'Original Amount',
      'Original Currency',
      'Category',
      'Mandatory',
    ]);
    expect([...table.querySelectorAll('tbody td')].map((cell) => cell.textContent)).toEqual([
      '2025-03-10',
      '12.50',
      'EUR',
      'Rent',
      'No',
    ]);
  });

  it('after an import the categories and the original currencies load again', async () => {
    const categories = categoriesStub();
    const originalCurrencies = vi.fn<Api['expenses']['originalCurrencies']>(() => Promise.resolve(['EUR']));
    const run = vi.fn<Api['expenses']['import']>(() =>
      Promise.resolve({
        imported: 1,
        updated: 0,
        duplicates: 0,
        duplicateRows: [],
        failed: 0,
        failedRows: [],
        dateFormat: 'YYYY-MM-DD',
        numberFormat: { decimal: '.', group: '' },
        created: {},
        moved: { taxes: 0, commissions: 0 },
      }),
    );
    installApi({ categories: { choices: categories }, expenses: { originalCurrencies, import: run } });
    const screen = await render(page());
    await expect.poll(() => [categories.mock.calls.length, originalCurrencies.mock.calls.length]).toEqual([1, 1]);

    const wizard = await openWizard(screen, 'Date,Amount,Currency,Category\n2025-03-10,12.50,PLN,Travel\n');
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    await expect.poll(() => [categories.mock.calls.length, originalCurrencies.mock.calls.length]).toEqual([2, 2]);
  });

  it('Amount "Only negative" on Filter imports the rows of money spent only, without the minus', async () => {
    const run = vi.fn<Api['expenses']['import']>(() =>
      Promise.resolve({
        imported: 1,
        updated: 0,
        duplicates: 0,
        duplicateRows: [],
        failed: 0,
        failedRows: [],
        dateFormat: 'YYYY-MM-DD',
        numberFormat: { decimal: '.', group: '' },
        created: {},
        moved: { taxes: 0, commissions: 0 },
      }),
    );
    installApi({ expenses: { import: run } });
    const screen = await render(page());

    const wizard = await openWizard(screen, 'Date,Amount,Currency\n2025-03-10,-12.50,PLN\n2025-03-11,900,PLN\n');
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('combobox', { name: 'Amount' }).click();
    await screen.getByRole('option', { name: 'Only negative' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    expect(run.mock.lastCall?.[0]).toEqual([
      ['Date', 'Amount', 'Currency'],
      ['2025-03-10', '12.50', 'PLN'],
    ]);
  });
});

describe('Expenses page export', () => {
  it('Export CSV saves expenses-{year}-{today}.csv with the shown columns', async () => {
    const exportRows = vi.fn<Api['expenses']['export']>((_selection, columns) =>
      Promise.resolve({ ok: true as const, data: [columns.map(String)] }),
    );
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/expenses.csv' } }),
    );
    installApi({ expenses: { export: exportRows }, files: { saveCsv } });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.lastCall?.[0]).toBe(`expenses-2025-${today()}.csv`);
    expect(exportRows.mock.lastCall?.[1]).toEqual([
      'date',
      'amount',
      'currency',
      'category',
      'mandatory',
      'regular',
      'subscription',
      'description',
    ]);
  });
  it('Export heads Converted Amount and Converted Currency, or with original amounts Original Amount and Original Currency', async () => {
    const exportRows = vi.fn<Api['expenses']['export']>((_selection, columns) =>
      Promise.resolve({ ok: true as const, data: [columns.map(String)] }),
    );
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/expenses.csv' } }),
    );
    installApi({ expenses: { export: exportRows }, files: { saveCsv } });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();
    const amountHeaders = () => saveCsv.mock.lastCall?.[1][0].slice(1, 3);

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(amountHeaders).toEqual(['Converted Amount', 'Converted Currency']);
    await screen.rerender(page({ scope: { year: 2025, currency: 'EUR', currencySymbol: '€', converted: false } }));
    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(amountHeaders).toEqual(['Original Amount', 'Original Currency']);
    expect(exportRows.mock.lastCall?.[1].slice(1, 3)).toEqual(['original_amount', 'original_currency']);
  });
});

describe('Expenses page delete', () => {
  it('Cannot Delete names a kept expense by its date, original amount, and original currency', async () => {
    const kept = expense(1, { date: '2025-03-10', original_amount: 1250.5, original_currency: 'UAH' });
    const batchDelete = vi.fn<Api['expenses']['batchDelete']>(() =>
      Promise.resolve({ ok: true as const, data: { deleted: 0, failed: 1, errors: [{ row: kept, message: 'Kept' }] } }),
    );
    installApi({ expenses: { batchDelete } });
    const screen = await render(page());
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();

    await screen.getByRole('button', { name: 'Delete' }).first().click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    await expect
      .element(
        screen.getByRole('dialog', { name: 'Cannot Delete' }).getByText('2025-03-10 1,250.50 UAH', { exact: false }),
      )
      .toBeVisible();
  });
});

describe('Expenses page details', () => {
  it('a click on a row opens Expense Details with the values in the order of the dialog, full names, the original amount, and no Related Records', async () => {
    const stored = expense(1, {
      mandatory: true,
      subscription: true,
      description: null,
      original_amount: 500,
      original_currency: 'UAH',
    });
    installApi({ expenses: { list: listStub([stored]) } });
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Expenses' }).getByText('Food').click();

    const panel = screen.getByRole('complementary', { name: 'Expense Details' });
    const terms = [...panel.element().querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]);
    expect(terms).toEqual([
      ['Date', '2025-03-10'],
      ['Original Amount', '500.00'],
      ['Original Currency', 'UAH'],
      ['Category', 'Food'],
      ['Mandatory', 'Yes'],
      ['Regular', 'No'],
      ['Subscription', 'Yes'],
      ['Description', '\u2014'],
    ]);
    expect(panel.getByRole('region', { name: 'Related Records' }).elements()).toHaveLength(0);
  });
});
