import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { IncomesPage } from '../../../src/pages/IncomesPage';
import type { IncomesPageProps } from '../../../src/pages/IncomesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type IncomeRow = Awaited<ReturnType<Api['incomes']['list']>>['items'][number];

/** A stored income of 2025, in EUR, converted into EUR. */
const income = (id: number, fields: Partial<IncomeRow> = {}): IncomeRow => ({
  id,
  date: '2025-03-10',
  original_amount: 1500,
  original_currency: 'EUR',
  amount: 1500,
  currency: 'EUR',
  rate_match: 'exact',
  category_id: 1,
  category: 'Salary',
  category_color: '#16a34a',
  category_icon: 'tag',
  tax_rate: null,
  expected_taxes: null,
  description: 'March pay',
  passive: false,
  refund_of_id: null,
  transaction_id: null,
  account_id: null,
  account: null,
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** An `incomes.list` that answers with these rows, a summary in EUR, and records every request. */
const listStub = (items: IncomeRow[] = [income(1)]) =>
  vi.fn<Api['incomes']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: { totalAmount: 1500, currency: 'EUR', unconverted: 0 },
    }),
  );

type IncomeCategoryDto = Awaited<ReturnType<Api['incomeCategories']['list']>>['items'][number];

/** A stored income category. */
const category = (id: number, name: string, fields: Partial<IncomeCategoryDto> = {}): IncomeCategoryDto => ({
  id,
  name,
  color: '#2563eb',
  icon: 'tag' as const,
  passive: false,
  tax_rate: null,
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** The built-in income category without one, always the last choice. */
const unknown = category(0, 'Unknown', { origin: 'preloaded' });

/** An `incomeCategories.choices` that answers with these categories, then Unknown, as the backend does. */
const categoriesStub = (items: IncomeCategoryDto[] = [category(1, 'Salary'), category(2, 'Gifts')]) =>
  vi.fn<Api['incomeCategories']['choices']>(() => Promise.resolve([...items, unknown]));

/** Sets `window.api` with an `incomes.list` of one income, the categories Salary, Gifts, and Unknown, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    incomes: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve([]),
      options: () => Promise.resolve([]),
      ...stubs.incomes,
    },
    incomeCategories: { choices: categoriesStub(), ...stubs.incomeCategories },
    accounts: { choices: () => Promise.resolve([]), ...stubs.accounts },
  });

/** Opens the filter panel. */
const openFilters = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByRole('button', { name: 'Filters' }).click();

/** The page for 2025 in EUR. */
const page = (props: Partial<IncomesPageProps> = {}) => (
  <IncomesPage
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

/** Every currency of the backend, in its order, and the defaults EUR, USD, UAH. */
const currencyApi = {
  list: () =>
    Promise.resolve({
      items: ['EUR', 'UAH', 'USD'].map((code, index) => ({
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
      total: 3,
      totalPages: 1,
      page: 1,
      size: 3,
      defaultCount: 3,
    }),
  defaultCodes: () => Promise.resolve(['EUR', 'USD', 'UAH']),
};

describe('Incomes page', () => {
  it('shows the title, the total "Total Incomes", and the columns Date, Amount, Currency, Category, Passive, Description', async () => {
    installApi();

    const screen = await render(page());

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Incomes');
    await expect.element(screen.getByText('Total Incomes')).toBeVisible();
    const table = screen.getByRole('table', { name: 'Incomes' });
    await expect.element(table.getByText('March pay')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Date', 'Account', 'Amount', 'Ccy', 'Category', 'Passive', 'Description']);
  });
});

describe('Incomes page filters', () => {
  it('the Categories filter lists every income category A→Z and sends the chosen ids as numbers', async () => {
    const list = listStub();
    const categories = categoriesStub([category(3, 'Bonus'), category(1, 'Gifts'), category(2, 'Salary')]);
    installApi({ incomes: { list }, incomeCategories: { choices: categories } });
    const screen = await render(page());
    await openFilters(screen);

    await screen.getByRole('group', { name: 'Categories' }).getByRole('button').click();
    const names = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    await screen.getByRole('menuitemcheckbox', { name: 'Gifts' }).click();

    expect(names.filter((name) => name !== 'Select all')).toEqual(['Bonus', 'Gifts', 'Salary', 'Unknown']);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ category_id: [1] });
  });

  it('the Passive filter goes into the request', async () => {
    const list = listStub();
    installApi({ incomes: { list } });
    const screen = await render(page());
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ passive: 'all' });
    await openFilters(screen);

    await screen.getByRole('group', { name: 'Passive' }).getByRole('radio', { name: 'Yes' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ passive: 'yes', page: 1 });
  });
});

/** Opens Add Income. */
async function openAdd(screen: Awaited<ReturnType<typeof render>>) {
  await screen.getByRole('button', { name: 'Add' }).click();
  return screen.getByRole('dialog', { name: 'Add Income' });
}

describe('Incomes page Add / Edit', () => {
  it('Add opens with no category, and the Category field lists the income categories, then Unknown', async () => {
    installApi({ currencies: currencyApi });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Select category...');
    await dialog.getByRole('combobox', { name: 'Category *' }).click();

    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Salary', 'Gifts', 'Unknown']);
  });

  it('Save sends the category id as a number', async () => {
    const create = vi.fn<Api['incomes']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ currencies: currencyApi, incomes: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('99.5');
    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Gifts' }).click();
    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      date: today(),
      original_amount: 99.5,
      original_currency: 'EUR',
      category_id: 2,
      passive: false,
      description: null,
      account_id: null,
    });
  });

  it('choosing a category fills Passive from it, and Save sends it', async () => {
    const create = vi.fn<Api['incomes']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    const categories = categoriesStub([category(1, 'Salary'), category(3, 'Interest', { passive: true })]);
    installApi({ currencies: currencyApi, incomes: { create }, incomeCategories: { choices: categories } });
    const screen = await render(page());
    const dialog = await openAdd(screen);
    const passive = dialog.getByRole('checkbox', { name: 'Passive' });
    await expect.element(passive).not.toBeChecked();

    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Interest' }).click();
    await expect.element(passive).toBeChecked();
    await dialog.getByRole('combobox', { name: 'Category *' }).click();
    await screen.getByRole('option', { name: 'Salary' }).click();
    await expect.element(passive).not.toBeChecked();
    await passive.click();
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('5');
    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ category_id: 1, passive: true }));
  });
});

describe('Incomes page Bulk Update', () => {
  it('offers Date, Original Currency, Category, Passive, and Description; Category starts with the category the incomes share, else empty', async () => {
    const batchValues = vi
      .fn<Api['incomes']['batchValues']>()
      .mockResolvedValueOnce({ ok: true, data: { category_id: 1, date: null } })
      .mockResolvedValue({ ok: true, data: { category_id: null, date: null } });
    installApi({ currencies: currencyApi, incomes: { batchValues } });
    const screen = await render(page());
    await expect.element(screen.getByText('March pay')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });

    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual(['Date', 'Account', 'Original Currency', 'Category', 'Passive', 'Description']);
    await dialog.getByRole('checkbox', { name: 'Update Category' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Salary');
    await dialog.getByRole('checkbox', { name: 'Update Date' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /Date/ })).toHaveValue('');

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await screen.getByRole('button', { name: 'Update' }).click();
    await dialog.getByRole('checkbox', { name: 'Update Category' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Select category...');
  });
});

describe('Incomes page details', () => {
  it('Income Details show Expected Taxes with the rate in its name and the amount in the original currency, under Category; no such row without a rate', async () => {
    const rows = [
      income(1, {
        original_amount: 1600,
        tax_rate: 6,
        expected_taxes: 96,
        original_currency: 'UAH',
        description: 'Taxed',
      }),
      income(2, { description: 'Free' }),
      income(3, { tax_rate: 0, expected_taxes: 0, description: 'Zero' }),
    ];
    installApi({ incomes: { list: listStub(rows) } });
    const screen = await render(page());
    await browser.viewport(1280, 800);
    const panel = screen.getByRole('complementary', { name: 'Income Details' });
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    const open = (description: string) =>
      screen.getByRole('row').filter({ hasText: description }).getByText('2025-03-10').click();

    await open('Taxed');
    await expect.element(panel).toBeVisible();
    expect(terms()).toEqual([
      ['Account', 'Unknown'],
      ['Date', '2025-03-10'],
      ['Original Amount', '1,600.00 UAH'],
      ['Category', 'Salary'],
      ['Expected Taxes (6%)', '96.00 UAH'],
      ['Passive', 'No'],
      ['Description', 'Taxed'],
    ]);
    await open('Free');
    await expect
      .poll(() => terms().map(([label]) => label))
      .toEqual(['Account', 'Date', 'Original Amount', 'Category', 'Passive', 'Description']);
    await open('Zero');
    await expect.poll(() => terms()[4]).toEqual(['Expected Taxes (0%)', '0.00 EUR']);
    await browser.viewport(414, 896);
  });
});

describe('Incomes page fees', () => {
  it('the details show the fees of the income, asked for in the currency of the header', async () => {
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
              // Withheld before the money reached any account.
              external: true,
            },
          ],
          percent: 0.8,
        },
      }),
    );
    installApi({ fees: { of } });
    const screen = await render(page());

    await screen.getByRole('row').filter({ hasText: 'March pay' }).getByText('2025-03-10').click();

    const fees = screen.getByRole('complementary', { name: 'Income Details' }).getByRole('region', { name: 'Fees' });
    await expect.element(fees.getByRole('heading')).toHaveTextContent('Fees (0.8%)');
    await expect.element(fees.getByRole('listitem')).toHaveTextContent('TaxSocial, External2025-03-1012.00 EUR');
    await expect.element(fees.getByRole('button', { name: 'Commission' })).toBeVisible();
    expect(of.mock.calls[0].slice(0, 1)).toEqual(['incomes']);
    expect(of.mock.calls[0][2]).toBe('EUR');
  });
});

describe('Incomes page details loading', () => {
  it('the details open once the fees and the refunds of the income are loaded', async () => {
    let answerFees: (fees: Awaited<ReturnType<Api['fees']['of']>>) => void = () => {};
    let answerRefunds: (refunds: Awaited<ReturnType<Api['refunds']['of']>>) => void = () => {};
    installApi({
      fees: { of: () => new Promise((resolve) => (answerFees = resolve)) },
      refunds: { of: () => new Promise((resolve) => (answerRefunds = resolve)) },
    });
    const screen = await render(page());

    await screen.getByRole('row').filter({ hasText: 'March pay' }).getByText('2025-03-10').click();
    const panel = screen.getByRole('complementary', { name: 'Income Details' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.elements()).toHaveLength(0);

    answerFees({ ok: true, data: { items: [], percent: null } });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(panel.elements()).toHaveLength(0);

    answerRefunds({ ok: true, data: { original: null, items: [], percent: null } });
    await expect.element(panel).toBeVisible();
    await expect.element(panel.getByRole('region', { name: 'Fees' })).toBeVisible();
  });
});

describe('Incomes page reversal', () => {
  it('names a record with an amount below zero Reversal: the checkbox of Add and the filter', async () => {
    installApi();
    const screen = await render(page());

    await screen.getByRole('button', { name: 'Filters' }).click();
    await expect.element(screen.getByRole('group', { name: 'Reversal' })).toBeVisible();
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Income' });
    await expect.element(dialog.getByRole('checkbox', { name: 'Reversal', exact: true })).not.toBeChecked();
  });

  it('a linked return among the fees of an income has no button that removes it', async () => {
    const item = { date: '2025-03-10', original_currency: 'EUR', type: 'social', description: null };
    const of = vi.fn<Api['fees']['of']>(() =>
      Promise.resolve({
        ok: true,
        data: {
          items: [
            { ...item, kind: 'tax' as const, id: 3, original_amount: 12, follows: false, external: false },
            { ...item, kind: 'tax' as const, id: 4, original_amount: -2, follows: true, external: false },
          ],
          percent: 0.7,
        },
      }),
    );
    installApi({ fees: { of } });
    const screen = await render(page());

    await screen.getByRole('row').filter({ hasText: 'March pay' }).getByText('2025-03-10').click();

    const fees = screen.getByRole('complementary', { name: 'Income Details' }).getByRole('region', { name: 'Fees' });
    await expect.element(fees.getByRole('button', { name: 'Remove Tax 12.00 EUR' })).toBeVisible();
    expect(fees.getByRole('listitem').elements()).toHaveLength(2);
    expect(fees.getByRole('button', { name: /^Remove/ }).elements()).toHaveLength(1);
  });
});

describe('Incomes page and the split of an income', () => {
  it('the details of an income made of a transaction have Split, which opens Split Income and splits a part off it', async () => {
    const split = vi.fn<Api['transactionLinks']['split']>(() =>
      Promise.resolve({ ok: true as const, data: { id: 9 } }),
    );
    installApi({
      incomes: { list: listStub([income(1, { transaction_id: 5 })]) },
      transactionLinks: { of: () => Promise.resolve(null), split },
    });
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Incomes' }).getByText('March pay').click();
    await screen.getByRole('complementary', { name: 'Income Details' }).getByRole('button', { name: 'Split' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Split Income' });
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('');
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('500');
    await dialog.getByRole('button', { name: 'Split' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(split).toHaveBeenCalledWith('incomes', 1, expect.objectContaining({ original_amount: 500, category_id: 1 }));
  });
});
