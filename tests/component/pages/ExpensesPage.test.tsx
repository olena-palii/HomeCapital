import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent, page as browser } from 'vitest/browser';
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
  category_icon: 'shopping-cart',
  mandatory: false,
  regular: false,
  subscription: false,
  description: 'Lunch',
  refund_of_id: null,
  transaction_id: null,
  account_id: null,
  account: null,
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
  icon: 'tag' as const,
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
    expenses: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve([]),
      options: () => Promise.resolve([]),
      ...stubs.expenses,
    },
    categories: { choices: categoriesStub(), ...stubs.categories },
    accounts: { choices: () => Promise.resolve([]), ...stubs.accounts },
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
      'Account',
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

describe('Expenses page category badge', () => {
  it('the Category badge shows the icon of the category', async () => {
    installApi({ expenses: { list: listStub([expense(1, { category: 'Food', category_icon: 'pizza' })]) } });

    const screen = await render(page());

    const badge = screen.getByText('Food').element().closest('[data-badge]')!;
    expect(badge.querySelector('svg.lucide-pizza')).not.toBeNull();
  });
});

describe('Expenses page amount columns', () => {
  it('the table has Amount and Ccy and no Original columns; Columns lists Amount and Currency', async () => {
    installApi();
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Expenses' });
    await expect.element(table.getByText('Lunch')).toBeVisible();

    await screen.getByRole('button', { name: 'Default columns' }).click();
    const options = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((option) => option.textContent);

    expect(options).toEqual([
      'Select all',
      'Date',
      'Account',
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
    // The checkbox, then Date, Account, Amount, and Ccy.
    expect(cells().slice(1, 5)).toEqual(['2025-03-10', 'Unknown', '', '']);

    await screen.rerender(page({ scope: { year: 2025, currency: 'EUR', currencySymbol: '€', converted: false } }));

    await expect.element(table.getByText('300.00')).toBeVisible();
    expect(cells().slice(1, 5)).toEqual(['2025-03-10', 'Unknown', '300.00', 'UAH']);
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
      institution_id: [],
      account_id: [],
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

  it('the Original Amount filter stands before Original Currency, sends amount_range, shows changed, and Reset empties it', async () => {
    const list = listStub();
    installApi({ expenses: { list, originalCurrencies: () => Promise.resolve(['EUR']) } });
    const screen = await render(page());
    await openFilters(screen);
    await expect.element(screen.getByRole('group', { name: 'Original Currency' })).toBeVisible();

    const titles = screen
      .getByRole('group')
      .elements()
      .map((group) => group.getAttribute('aria-labelledby'))
      .map((id) => (id ? document.getElementById(id)?.textContent : null));
    expect(titles.indexOf('Original Amount') + 1).toBe(titles.indexOf('Original Currency'));
    const group = screen.getByRole('group', { name: 'Original Amount' });
    await group.getByRole('textbox', { name: 'Original Amount from' }).fill('10');
    await group.getByRole('textbox', { name: 'Original Amount to' }).fill('20.5');

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ amount_range: { from: 10, to: 20.5 } });
    await expect.element(screen.getByRole('button', { name: 'Filters, changed' })).toBeVisible();
    await screen.getByRole('button', { name: 'Reset' }).click();
    await expect.element(group.getByRole('textbox', { name: 'Original Amount from' })).toHaveValue('');
    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('amount_range');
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
      institution_id: [],
      account_id: [],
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
    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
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
      account_id: null,
    });
  });

  it('an amount that is not a number, such as a lone ".", is sent as typed, not as NaN', async () => {
    const create = vi.fn<Api['expenses']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ currencies: currencyApi, expenses: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('.');
    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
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

    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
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
      'Account',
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
      Promise.resolve({ ok: true as const, data: { updated: 1 } }),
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
      Promise.resolve({ ok: true as const, data: { updated: 1 } }),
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

describe('Expenses page categories named after another table', () => {
  it('saves an expense of the category Taxes without asking to move it', async () => {
    const create = vi.fn<Api['expenses']['create']>(() => Promise.resolve({ ok: true as const, data: expense(5) }));
    const choices = categoriesStub([category(1, 'Food'), category(3, 'Taxes')]);
    installApi({ currencies: currencyApi, categories: { choices }, expenses: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('120');
    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Taxes' }).click();

    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create.mock.lastCall?.[0]).toMatchObject({ category_id: 3, original_amount: 120 });
    expect(screen.getByRole('dialog').elements()).toHaveLength(0);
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
      'institution',
      'account',
      'account_number',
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
    // After Date and the four columns of the account.
    const amountHeaders = () => saveCsv.mock.lastCall?.[1][0].slice(4, 6);

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(amountHeaders).toEqual(['Converted Amount', 'Converted Currency']);
    await screen.rerender(page({ scope: { year: 2025, currency: 'EUR', currencySymbol: '€', converted: false } }));
    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(amountHeaders).toEqual(['Original Amount', 'Original Currency']);
    expect(exportRows.mock.lastCall?.[1].slice(4, 6)).toEqual(['original_amount', 'original_currency']);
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
      ['Account', 'Unknown'],
      ['Date', '2025-03-10'],
      ['Original Amount', '500.00 UAH'],
      ['Category', 'Food'],
      ['Mandatory', 'Yes'],
      ['Regular', 'No'],
      ['Subscription', 'Yes'],
      ['Description', '\u2014'],
    ]);
    expect(panel.getByRole('region', { name: 'Related Records' }).elements()).toHaveLength(0);
  });
});

describe('Expenses page refund', () => {
  it('names a record with an amount below zero Refund: the checkbox of Add and the filter', async () => {
    installApi();
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Filters' }).click();
    await expect.element(screen.getByRole('group', { name: 'Refund' })).toBeVisible();
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Expense' });
    await expect.element(dialog.getByRole('checkbox', { name: 'Refund', exact: true })).not.toBeChecked();
  });
});

describe('Expenses page original of a refund', () => {
  const bought = expense(1, { original_amount: 200, amount: 200, description: 'Jacket' });
  const linked = expense(2, { original_amount: -50, amount: -50, description: 'Back', refund_of_id: 1 });
  const free = expense(3, { original_amount: -20, amount: -20, description: 'Loose' });
  const original = {
    id: 1,
    date: '2025-03-10',
    original_amount: 200,
    original_currency: 'EUR',
    description: 'Jacket',
    label: 'Food',
  };
  type Refunds = Api['refunds'];
  const ofStub = () =>
    vi.fn<Refunds['of']>((_table, id) =>
      Promise.resolve({
        ok: true as const,
        data:
          id === 1
            ? {
                original: null,
                items: [{ ...original, id: 2, original_amount: -50, description: 'Back' }],
                percent: 25,
              }
            : { original: id === 2 ? original : null, items: [], percent: null },
      }),
    );
  /** Opens the details of the row with this description. */
  const openDetails = async (stubs: ApiStubs, description: string) => {
    installApi({ ...stubs, expenses: { list: listStub([bought, linked, free]), ...stubs.expenses } });
    const screen = await render(page());
    await browser.viewport(1280, 800);
    await screen.getByRole('row').filter({ hasText: description }).getByText('2025-03-10').click();
    return { screen, panel: screen.getByRole('complementary', { name: 'Expense Details' }) };
  };

  it('a linked refund shows Linked and its expense as a card in Refund For; the button asks first and unlinks', async () => {
    const unlink = vi.fn<Refunds['unlink']>(() => Promise.resolve({ ok: true as const, data: 1 }));
    const { screen, panel } = await openDetails({ refunds: { of: ofStub(), unlink } }, 'Back');

    await expect.element(panel.getByText('Linked', { exact: true })).toBeVisible();
    const section = panel.getByRole('region', { name: 'Refund For' });
    await expect.element(section.getByRole('listitem')).toHaveTextContent('Food200.00 EUR2025-03-10Jacket');
    await section.getByRole('button', { name: 'Unlink transaction' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Unlink Transaction' });
    await expect.element(confirm.getByText('Expense Food 200.00 EUR')).toBeVisible();
    expect(unlink).not.toHaveBeenCalled();
    await confirm.getByRole('button', { name: 'Unlink' }).click();

    await expect.poll(() => unlink.mock.lastCall).toEqual(['expenses', [2]]);
    await browser.viewport(414, 896);
  });

  it('a refund without an expense shows Unlinked and No linked transaction; Link opens the chooser with a search and links the chosen expense', async () => {
    const candidates = vi.fn<Refunds['candidates']>(() =>
      Promise.resolve({ ok: true as const, data: [{ ...original, remainder: 150 }] }),
    );
    const link = vi.fn<Refunds['link']>(() => Promise.resolve({ ok: true as const, data: undefined }));
    const { screen, panel } = await openDetails({ refunds: { of: ofStub(), candidates, link } }, 'Loose');

    await expect.element(panel.getByText('Unlinked', { exact: true })).toBeVisible();
    const section = panel.getByRole('region', { name: 'Refund For' });
    await expect.element(section.getByText('No linked transaction')).toBeVisible();
    await section.getByRole('button', { name: 'Link', exact: true }).click();

    const chooser = screen.getByRole('dialog', { name: 'Link Transaction' });
    await expect.element(chooser.getByRole('list', { name: 'This refund' }).getByText('This refund')).toBeVisible();
    await expect.element(chooser.getByRole('textbox', { name: 'Search' })).toBeVisible();
    expect(chooser.getByRole('radiogroup').elements()).toHaveLength(0);
    expect(candidates.mock.calls[0].slice(0, 2)).toEqual(['expenses', 3]);
    // A candidate shows its description under its values.
    await expect.element(chooser.getByRole('list', { name: 'Matching records' }).getByText('Jacket')).toBeVisible();
    await chooser.getByRole('list', { name: 'Matching records' }).getByRole('button', { name: 'Link' }).click();

    await expect.poll(() => link.mock.lastCall).toEqual(['expenses', 3, 1]);
    await browser.viewport(414, 896);
  });

  it('an expense with refunds shows Total Refunded and Net Amount under its amount; one without refunds has neither', async () => {
    const withRefunds = { ...bought, refunded: 50 };
    installApi({ refunds: { of: ofStub() }, expenses: { list: listStub([withRefunds, free]) } });
    const screen = await render(page());
    await browser.viewport(1280, 800);
    const panel = screen.getByRole('complementary', { name: 'Expense Details' });
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);

    await screen.getByRole('row').filter({ hasText: 'Jacket' }).getByText('2025-03-10').click();
    await expect.element(panel).toBeVisible();
    expect(terms().slice(2, 5)).toEqual([
      ['Original Amount', '200.00 EUR'],
      ['Total Refunded', '50.00 EUR'],
      ['Net Amount', '150.00 EUR'],
    ]);

    await screen.getByRole('row').filter({ hasText: 'Loose' }).getByText('2025-03-10').click();
    await expect.poll(() => terms()[2]).toEqual(['Refund Amount', '20.00 EUR']);
    expect(terms().map(([name]) => name)).not.toContain('Net Amount');
    await browser.viewport(414, 896);
  });

  it('an expense with refunds lists them in Refunds with the percent given back and no button that adds; one without has no section and no badge', async () => {
    const { panel } = await openDetails({ refunds: { of: ofStub() } }, 'Jacket');

    const section = panel.getByRole('region', { name: 'Refunds' });
    await expect.element(section.getByRole('heading')).toHaveTextContent('Refunds (25.0%)');
    await expect.element(section.getByRole('listitem')).toHaveTextContent('Refund2025-03-1050.00 EUR');
    await expect.element(section.getByRole('button', { name: 'Remove Refund 50.00 EUR' })).toBeVisible();
    expect(section.getByRole('button', { name: 'Link' }).elements()).toHaveLength(0);
    expect(panel.getByRole('region', { name: 'Refund For' }).elements()).toHaveLength(0);
    expect(panel.getByText(/^(Linked|Unlinked)$/).elements()).toHaveLength(0);
    await browser.viewport(414, 896);
  });

  it('Edit of a linked refund shows the mirrored fields disabled with the hint; a refund without an expense has them enabled', async () => {
    installApi({ expenses: { list: listStub([linked, free]) } });
    const screen = await render(page());
    await expect.element(screen.getByText('Back')).toBeVisible();

    await screen.getByRole('row').filter({ hasText: 'Back' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toBeDisabled();
    await expect.element(dialog.getByText('Follows the linked expense')).toBeVisible();
    for (const name of ['Mandatory', 'Regular', 'Subscription'])
      await expect.element(dialog.getByRole('checkbox', { name })).toBeDisabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await screen.getByRole('row').filter({ hasText: 'Loose' }).getByRole('button', { name: 'Edit' }).click();
    const other = screen.getByRole('dialog', { name: 'Edit Expense' });
    await expect.element(other.getByRole('combobox', { name: 'Category *' })).toBeEnabled();
    expect(other.getByText('Follows the linked expense').elements()).toHaveLength(0);
  });

  it('unticking Refund in Edit of a linked refund frees the mirrored fields: saved, it is no refund and follows nothing', async () => {
    installApi({ expenses: { list: listStub([linked]) } });
    const screen = await render(page());
    await expect.element(screen.getByText('Back')).toBeVisible();
    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    const category = dialog.getByRole('combobox', { name: 'Category *' });
    await expect.element(category).toBeDisabled();

    await dialog.getByRole('checkbox', { name: 'Refund', exact: true }).click();
    await expect.element(category).toBeEnabled();
    await expect.element(dialog.getByRole('checkbox', { name: 'Mandatory' })).toBeEnabled();
    expect(dialog.getByText('Follows the linked expense').elements()).toHaveLength(0);

    await dialog.getByRole('checkbox', { name: 'Refund', exact: true }).click();
    await expect.element(category).toBeDisabled();
  });

  it('Bulk Update says how many refunds follow their linked expense', async () => {
    const batchUpdate = vi.fn<Api['expenses']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 3, following: 2 } }),
    );
    installApi({ expenses: { list: listStub([bought, linked, free]), batchUpdate } });
    const screen = await render(page());
    await expect.element(screen.getByText('Jacket')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await dialog.getByRole('checkbox', { name: 'Update Mandatory' }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    const said = screen.getByRole('dialog', { name: 'Updated' });
    await expect
      .element(said.getByText('2 refunds follow their linked expense: the values they share with it were not changed.'))
      .toBeVisible();
  });

  it('the Link Status filter sends the refunds with an expense, or without one', async () => {
    const list = listStub();
    installApi({ expenses: { list } });
    const screen = await render(page());
    await openFilters(screen);
    const group = screen.getByRole('group', { name: 'Link Status' });

    await group.getByRole('radio', { name: 'Linked', exact: true }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ linked: true });
    await group.getByRole('radio', { name: 'Unlinked' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ linked: false });
    await group.getByRole('radio', { name: 'All' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('linked');
  });
});

type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];

/** An account as `accounts.choices` answers it: by default the active card Black of Monobank, ending in 1234. */
const account = (id: number, fields: Partial<AccountChoice> = {}): AccountChoice => ({
  id,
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
  ...fields,
});

/** The accounts as the backend orders them: the active ones, then the closed one. */
const accountChoices = () =>
  Promise.resolve([
    account(11),
    account(12, {
      institution_id: 2,
      institution_name: 'Revolut',
      name: 'Euro',
      label: 'Revolut - Euro',
      currency: 'EUR',
      account_number: null,
      iban: null,
    }),
    account(13, { name: 'Old', label: 'Monobank - Old', account_number: null, status: 'closed' }),
  ]);

/** An expense on the card Black of Monobank, as `expenses.list` answers it. */
const onBlack = (id: number, fields: Partial<ExpenseRow> = {}) =>
  expense(id, {
    account_id: 11,
    account: 'Monobank - Black •• 1234',
    institution_id: 1,
    institution_name: 'Monobank',
    institution_kind: 'bank',
    account_name: 'Black',
    account_number: '26201234',
    iban: null,
    account_currency: null,
    account_status: 'active',
    ...fields,
  });

describe('Expenses page account', () => {
  it('Add does not save an expense while no account is chosen: Account is required; Unknown is a choice', async () => {
    const create = vi.fn<Api['expenses']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ currencies: currencyApi, expenses: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('12.5');
    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Rent' }).click();

    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByText('Account is required')).toBeVisible();
    expect(create).not.toHaveBeenCalled();

    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => create.mock.lastCall?.[0]).toMatchObject({ account_id: null });
  });

  it('Account is the first field: Add opens it empty, Edit of an expense without an account shows Unknown; the list has Unknown, the active accounts, the closed ones, and no crypto account', async () => {
    installApi({ currencies: currencyApi, accounts: { choices: accountChoices } });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const field = dialog.getByRole('combobox', { name: 'Account *' });

    const labels = [...dialog.element().querySelectorAll('label')].map((label) => label.textContent);
    expect(labels.slice(0, 2)).toEqual(['Account *', 'Date *']);
    await expect.element(field).toHaveTextContent('Select account...');
    await field.click();
    const offered = screen
      .getByRole('option')
      .elements()
      .map((option) => option.getAttribute('aria-label') ?? option.textContent);
    expect(offered).toEqual(['Unknown', 'Monobank - Black 26••••1234', 'Revolut - Euro EUR', 'Monobank - Old Closed']);
    await screen.getByRole('option', { name: 'Unknown' }).click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await screen.getByRole('table', { name: 'Expenses' }).getByText('Lunch').click();
    await screen.getByRole('complementary', { name: 'Expense Details' }).getByRole('button', { name: 'Edit' }).click();
    await expect
      .element(screen.getByRole('dialog', { name: 'Edit Expense' }).getByRole('combobox', { name: 'Account *' }))
      .toHaveTextContent('Unknown');
  });

  it('the Account column shows the account, or Unknown, and sorts by the account; the details list it', async () => {
    const list = listStub([onBlack(1, { description: 'Carded' }), expense(2, { description: 'Loose' })]);
    installApi({ expenses: { list }, accounts: { choices: accountChoices } });
    const screen = await render(page());
    await browser.viewport(1280, 800);
    const table = screen.getByRole('table', { name: 'Expenses' });
    const accountOf = (description: string) =>
      table.getByRole('row').filter({ hasText: description }).getByRole('cell').nth(2);

    await expect.poll(() => accountOf('Carded').element().textContent).toMatch(/Monobank.*Black.*1234/);
    await expect.element(accountOf('Loose')).toHaveTextContent('Unknown');
    const header = screen.getByRole('columnheader', { name: 'Account' });
    await header.getByRole('button', { name: 'Account' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'account_id', sortOrder: 'asc' });

    await table.getByText('Carded').click();
    const panel = screen.getByRole('complementary', { name: 'Expense Details' });
    const first = panel.element().querySelector('dt')!;
    expect(first.textContent).toBe('Account');
    expect(first.nextElementSibling?.textContent).toMatch(/Monobank.*Black.*1234/);
    await browser.viewport(414, 896);
  });

  it('the pages of records and Balances have no Account Type filter, and their import sets the account by Institution, Account Name, and Account Number', async () => {
    const list = listStub();
    installApi({
      expenses: { list, options: () => Promise.resolve(['11', '12']) },
      accounts: { choices: accountChoices },
    });
    const screen = await render(page());
    await openFilters(screen);
    const panel = screen.getByRole('region', { name: 'Filters' });

    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Unknown' })).toBeVisible();
    // Unknown, then the accounts of the expenses: not the unused Old.
    const offered = screen
      .getByRole('option')
      .elements()
      .map((item) => item.getAttribute('aria-label') ?? item.textContent)
      .slice(1);
    expect(offered).toEqual(['Unknown', 'Monobank - Black 26••••1234', 'Revolut - Euro EUR']);
    await screen.getByRole('option', { name: 'Unknown' }).click();
    await screen.getByRole('option', { name: 'Revolut - Euro EUR' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [null, 12] });
    await userEvent.keyboard('{Escape}');

    expect(panel.getByRole('group', { name: 'Account Type' }).query()).toBeNull();
    await panel.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Revolut' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [2], account_id: [null, 12] });
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('account_type');
    await userEvent.keyboard('{Escape}');

    const wizard = await openWizard(
      screen,
      'Date,Institution,Account Name,Account Number,Amount,Currency\n2025-03-10,Monobank,Black,26201234,12.5,EUR\n',
    );
    const column = (field: string) => wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true });
    for (const field of ['Institution', 'Account Name', 'Account Number'])
      await expect.element(column(field)).toHaveTextContent(field);
    expect(wizard.getByRole('combobox', { name: 'Column for Account Type' }).query()).toBeNull();
    expect(wizard.getByRole('combobox', { name: 'Column for Last Four Digits' }).query()).toBeNull();
  });

  it('Bulk Update sets an account, or Unknown to clear it; after an update that skipped expenses an alert says how many were not changed for their currency', async () => {
    const batchUpdate = vi
      .fn<Api['expenses']['batchUpdate']>()
      .mockResolvedValueOnce({ ok: true as const, data: { updated: 1, otherCurrency: 2 } })
      .mockResolvedValue({ ok: true as const, data: { updated: 1 } });
    installApi({ expenses: { batchUpdate }, accounts: { choices: accountChoices } });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();
    const update = async (name: string) => {
      await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
      await screen.getByRole('button', { name: 'Update' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
      await dialog.getByRole('checkbox', { name: 'Update Account' }).click();
      await dialog.getByRole('combobox', { name: 'Account *' }).click();
      await screen.getByRole('option', { name }).click();
      await dialog.getByRole('button', { name: 'Update' }).click();
    };

    await update('Revolut - Euro EUR');
    await expect.poll(() => batchUpdate.mock.lastCall?.[1]).toEqual({ account_id: 12 });
    const said = screen.getByRole('dialog', { name: 'Cannot Update' });
    await expect
      .element(said.getByText('Cannot update 2 expenses: the currency is not the currency of the account.'))
      .toBeVisible();
    await said.getByRole('button', { name: 'OK' }).click();

    await update('Unknown');
    await expect.poll(() => batchUpdate.mock.lastCall?.[1]).toEqual({ account_id: null });
    expect(screen.getByRole('dialog', { name: 'Cannot Update' }).elements()).toHaveLength(0);
  });
});

describe('Expenses page and the transactions of expenses', () => {
  it('the details of a linked expense show the section Transaction', async () => {
    const of = vi.fn(() =>
      Promise.resolve({
        id: 5,
        status: 'approved' as const,
        bank_description: 'Card payment',
        bank_counterparty: 'Grocery Store',
        bank_original_amount: 45,
        bank_original_currency: 'EUR',
      }),
    );
    installApi({ expenses: { list: listStub([expense(1, { transaction_id: 5 })]) }, transactionLinks: { of } });
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Expenses' }).getByText('Lunch').click();

    const section = screen
      .getByRole('complementary', { name: 'Expense Details' })
      .getByRole('region', { name: 'Transaction' });
    await expect.element(section.getByText('Card payment')).toBeVisible();
    await expect.element(section.getByText('45.00 EUR')).toBeVisible();
    await expect.element(section.getByRole('button', { name: 'Open transaction' })).toBeVisible();
    expect(of).toHaveBeenCalledWith('expenses', 1, undefined);
  });

  it('Edit of a linked expense disables the three locked fields under the notice, and the amount is enabled', async () => {
    installApi({
      currencies: currencyApi,
      expenses: { list: listStub([expense(1, { transaction_id: 5, account_id: 1 })]) },
      transactionLinks: { of: () => Promise.resolve(null) },
    });
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    await expect
      .element(dialog.getByText('Account, Date, and Currency follow the linked transaction.', { exact: true }))
      .toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toBeDisabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toBeEnabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Account *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toBeEnabled();
  });

  it('Bulk Update reports the linked records whose locked fields it skipped', async () => {
    const batchUpdate = vi.fn<Api['expenses']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 2, locked: 3 } }),
    );
    installApi({ currencies: currencyApi, expenses: { batchUpdate } });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();
    const dialog = await openBulk(screen);

    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.element(screen.getByText('Skipped the locked fields of 3 linked records')).toBeVisible();
  });

  it('the filter Linked to a transaction is offered', async () => {
    const list = listStub();
    installApi({ expenses: { list } });
    const screen = await render(page());
    await expect.element(screen.getByText('Lunch')).toBeVisible();

    await openFilters(screen);
    const group = screen
      .getByRole('region', { name: 'Filters' })
      .getByRole('group', { name: 'Linked to a transaction' });
    await group.getByRole('radio', { name: 'Yes' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ transaction: true });
  });
});
