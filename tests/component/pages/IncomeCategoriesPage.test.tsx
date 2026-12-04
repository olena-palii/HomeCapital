import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { IncomeCategoryDto } from '@services';
import { IncomeCategoriesPage } from '../../../src/pages/IncomeCategoriesPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';

/** A listed income category: with its tax rate of the year asked for. */
type IncomeCategoryRow = IncomeCategoryDto & { tax_rate: number | null };

/** A listed income category with the defaults of the table. */
const incomeCategory = (id: number, name: string, fields: Partial<IncomeCategoryRow> = {}): IncomeCategoryRow => ({
  id,
  name,
  color: '#2563eb',
  icon: 'tag',
  passive: false,
  tax_rate: null,
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `list` answer with these rows as the whole result. */
const listOf = (items: IncomeCategoryRow[]) => ({ items, total: items.length, totalPages: 1, page: 1, size: 10 });

/** An `incomeCategories.list` that answers with these rows and records every request. */
const listStub = (items: IncomeCategoryRow[]) =>
  vi.fn<Api['incomeCategories']['list']>(() => Promise.resolve(listOf(items)));

describe('Income Categories page', () => {
  it('Tax % shows the rate of the header year as a column; Add has Color, Name, and Passive, and no Tax %', async () => {
    const list = listStub([
      incomeCategory(1, 'Bonus', { tax_rate: 12.5 }),
      incomeCategory(2, 'Gift'),
      incomeCategory(4, 'Rent', { tax_rate: 19.125 }),
      incomeCategory(5, 'Work', { tax_rate: 6 }),
    ]);
    installFakeApi({ incomeCategories: { randomColor: () => Promise.resolve('#c2410c'), list } });
    const scope = { currency: 'EUR', currencySymbol: '€', converted: true };
    const screen = await render(<IncomeCategoriesPage scope={{ ...scope, year: 2025 }} />);
    const table = screen.getByRole('table', { name: 'Income Categories' });
    await expect.element(table.getByText('12.5%')).toBeVisible();
    // As entered, up to 3 decimals, like the Expected Taxes of an income.
    await expect.element(table.getByText('19.125%')).toBeVisible();
    await expect.element(table.getByText('6%', { exact: true })).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ year: 2025 });
    // Tax % is not a column to sort by: a rate is of a year.
    await expect.element(table.getByRole('button', { name: /Tax %/ })).not.toBeInTheDocument();

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Income Category' });
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toBeVisible();
    await expect.element(dialog.getByRole('checkbox', { name: 'Passive' })).not.toBeChecked();
    await expect.element(dialog.getByRole('textbox', { name: 'Tax %' })).not.toBeInTheDocument();
    await screen.unmount();

    // With All years the list is asked for no year, and answers the latest rates.
    await render(<IncomeCategoriesPage scope={{ ...scope, year: 'all' }} />);
    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('year');
  });

  it('shows the title and the columns Color, Icon, Name, Passive, and Tax %, sorted by Name A to Z, with no total', async () => {
    const list = listStub([incomeCategory(1, 'Bonus'), incomeCategory(2, 'Salary')]);
    installFakeApi({ incomeCategories: { randomColor: () => Promise.resolve('#c2410c'), list } });

    const screen = await render(<IncomeCategoriesPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Income Categories');
    const table = screen.getByRole('table', { name: 'Income Categories' });
    await expect.element(table.getByText('Bonus')).toBeVisible();
    await expect.element(table.getByText('Salary')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Color', 'Icon', 'Name', 'Passive', 'Tax %']);
    expect(list.mock.calls[0]?.[0]).toMatchObject({ sortBy: 'name', sortOrder: 'asc', passive: 'all' });
    await expect.element(screen.getByText(/^Total/)).not.toBeInTheDocument();
  });

  it('Add opens with a color from randomColor, an empty name, and Passive unticked; Save sends them', async () => {
    const create = vi.fn<Api['incomeCategories']['create']>(() =>
      Promise.resolve({ ok: true as const, data: incomeCategory(2, 'Salary') }),
    );
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        list: listStub([incomeCategory(1, 'Bonus')]),
        create,
      },
    });
    const screen = await render(<IncomeCategoriesPage />);
    await expect.element(screen.getByText('Bonus')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Income Category' });
    await expect.element(dialog.getByRole('textbox', { name: 'Color' })).toHaveValue('#c2410c');
    const name = dialog.getByRole('textbox', { name: 'Name *' });
    await expect.element(name).toHaveValue('');
    await name.fill('Salary');
    await dialog.getByRole('checkbox', { name: 'Passive' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ color: '#c2410c', icon: 'tag', name: 'Salary', passive: true });
  });

  it('Add / Edit picks an icon in the Icon field and saves it', async () => {
    const update = vi.fn<Api['incomeCategories']['update']>(() =>
      Promise.resolve({ ok: true as const, data: incomeCategory(3, 'Salary', { icon: 'briefcase' }) }),
    );
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        list: listStub([incomeCategory(3, 'Salary')]),
        update,
      },
    });
    const screen = await render(<IncomeCategoriesPage />);

    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Income Category' });
    await dialog.getByRole('button', { name: 'Icon' }).click();
    await screen.getByRole('group', { name: 'Icon' }).getByRole('button', { name: 'Briefcase' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(3, expect.objectContaining({ icon: 'briefcase' }));
  });

  it('the Name column shows the income category as a badge with its icon', async () => {
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        list: listStub([incomeCategory(1, 'Salary', { icon: 'briefcase' })]),
      },
    });
    const screen = await render(<IncomeCategoriesPage />);

    await expect.element(screen.getByText('Salary')).toBeVisible();
    const badge = screen.getByText('Salary').element().closest('[data-badge]');
    expect(badge?.querySelector('svg.lucide-briefcase')).not.toBeNull();
  });

  it('Bulk Update offers Color, Icon, and Passive', async () => {
    installFakeApi({
      incomeCategories: { randomColor: () => Promise.resolve('#c2410c'), list: listStub([incomeCategory(1, 'Bonus')]) },
    });
    const screen = await render(<IncomeCategoriesPage />);

    await screen
      .getByRole('table', { name: 'Income Categories' })
      .getByRole('checkbox', { name: 'Select row' })
      .click();
    await screen.getByRole('button', { name: 'Update' }).click();

    const bulk = screen.getByRole('dialog', { name: 'Bulk Update' });
    await expect.element(bulk.getByRole('checkbox', { name: 'Update Color' })).toBeVisible();
    await expect.element(bulk.getByRole('checkbox', { name: 'Update Icon' })).toBeVisible();
    await expect.element(bulk.getByRole('checkbox', { name: 'Update Passive' })).toBeVisible();
    expect(bulk.getByRole('checkbox', { name: /^Update / }).elements()).toHaveLength(3);
  });

  it('the Passive filter goes into the request', async () => {
    const list = listStub([incomeCategory(1, 'Interest', { passive: true })]);
    installFakeApi({ incomeCategories: { randomColor: () => Promise.resolve('#c2410c'), list } });
    const screen = await render(<IncomeCategoriesPage />);

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Passive' }).getByRole('radio', { name: 'Yes' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ passive: 'yes', page: 1 });
  });

  it('Cannot Delete names the kept income category and the reason', async () => {
    const reason = 'Categories with related incomes cannot be deleted.\nPlease delete or reassign the incomes first.';
    const batchDelete = vi.fn<Api['incomeCategories']['batchDelete']>(() =>
      Promise.resolve({
        ok: true as const,
        data: { deleted: 0, failed: 1, errors: [{ row: incomeCategory(1, 'Salary'), message: reason }] },
      }),
    );
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        list: listStub([incomeCategory(1, 'Salary')]),
        batchDelete,
      },
    });
    const screen = await render(<IncomeCategoriesPage />);

    await screen
      .getByRole('table', { name: 'Income Categories' })
      .getByRole('checkbox', { name: 'Select row' })
      .click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    const kept = screen.getByRole('dialog', { name: 'Cannot Delete' });
    const heading = kept.getByText('Cannot delete 1 income category:');
    await expect.element(heading).toBeVisible();
    expect(heading.element().parentElement!.textContent).toBe('Cannot delete 1 income category: Salary.');
    await expect.element(kept.getByText(/related incomes/)).toHaveTextContent(reason.replace('\n', ' '), {
      normalizeWhitespace: true,
    });
  });

  it('a click on a row opens Category Details, whose link asks for the Incomes of the category', async () => {
    const relations = vi.fn(() => Promise.resolve([{ table: 'incomes', count: 2, currencies: ['EUR', 'USD'] }]));
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        relations,
        list: listStub([incomeCategory(3, 'Salary')]),
      },
    });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <IncomeCategoriesPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Income Categories' }).getByText('Salary').click();
    const panel = screen.getByRole('complementary', { name: 'Category Details' });
    await panel.getByRole('button', { name: '2 incomes (EUR, USD)' }).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/incomes', filters: { category_id: ['3'] } }]]);
  });

  it('Category Details show Tax %, and a dash without one', async () => {
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        relations: () => Promise.resolve([]),
        taxes: () => Promise.resolve([]),
        list: listStub([incomeCategory(1, 'Bonus', { tax_rate: 12.5 }), incomeCategory(2, 'Gift')]),
      },
    });
    const screen = await render(<IncomeCategoriesPage />);
    const panel = screen.getByRole('complementary', { name: 'Category Details' });
    const rate = () => panel.getByText('Tax %', { exact: true }).element().nextElementSibling?.textContent;
    // Wide enough for the panel to leave the table in reach.
    await browser.viewport(1280, 800);
    await screen.getByRole('table', { name: 'Income Categories' }).getByText('Bonus').click();
    await expect.poll(rate).toBe('12.5%');
    await screen.getByRole('table', { name: 'Income Categories' }).getByText('Gift').click();
    await expect.poll(rate).toBe('\u2014');
    await browser.viewport(414, 896);
  });

  it('Category Details list the taxes by year under Related Records, or "No taxes"', async () => {
    const taxes = vi.fn<Api['incomeCategories']['taxes']>((id) =>
      Promise.resolve(
        id === 1
          ? [
              { year: 2024, tax_rate: 18 },
              { year: 2025, tax_rate: 19.5 },
            ]
          : [],
      ),
    );
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        relations: () => Promise.resolve([]),
        taxes,
        list: listStub([incomeCategory(1, 'Bonus', { tax_rate: 19.5 }), incomeCategory(2, 'Gift')]),
      },
    });
    await browser.viewport(1280, 800);
    const screen = await render(<IncomeCategoriesPage />);
    const table = screen.getByRole('table', { name: 'Income Categories' });
    const panel = screen.getByRole('complementary', { name: 'Category Details' });
    const section = panel.getByRole('region', { name: 'Taxes' });
    const lines = () =>
      [...section.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);

    await table.getByText('Bonus').click();
    await expect.poll(lines).toEqual([
      ['2024', '18%'],
      ['2025', '19.5%'],
    ]);
    // After Related Records.
    const sections = [...panel.element().querySelectorAll('section')].map((s) => s.getAttribute('aria-label'));
    expect(sections).toEqual(['Related Records', 'Taxes']);

    await table.getByText('Gift').click();
    await expect.element(section.getByText('No taxes')).toBeVisible();
    await browser.viewport(414, 896);
  });

  it('the Taxes button of Category Details opens Category Taxes: a line per year, Add Year, and Save replaces the taxes', async () => {
    const stored = [{ year: 2024, tax_rate: 18 }];
    const setTaxes = vi.fn<Api['incomeCategories']['setTaxes']>((_, taxes) => {
      stored.splice(0, stored.length, ...(taxes as typeof stored).map((tax) => ({ ...tax, year: Number(tax.year) })));
      return Promise.resolve({ ok: true as const, data: stored });
    });
    const list = listStub([incomeCategory(1, 'Bonus', { tax_rate: 18 })]);
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        relations: () => Promise.resolve([]),
        taxes: () => Promise.resolve([...stored]),
        setTaxes,
        list,
      },
    });
    await browser.viewport(1280, 800);
    const screen = await render(<IncomeCategoriesPage />);
    await screen.getByRole('table', { name: 'Income Categories' }).getByText('Bonus').click();
    const panel = screen.getByRole('complementary', { name: 'Category Details' });
    const buttons = () =>
      [...panel.element().querySelectorAll('div > button')].map((button) => button.textContent).filter(Boolean);
    await expect.poll(buttons).toEqual(['Edit', 'Taxes', 'Delete']);

    await panel.getByRole('button', { name: 'Taxes' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Category Taxes' });
    await expect.element(dialog.getByRole('textbox', { name: 'Year *' })).toHaveValue('2024');
    await expect.element(dialog.getByRole('textbox', { name: 'Tax % *' })).toHaveValue('18');
    await dialog.getByRole('button', { name: 'Add Year' }).click();
    // The year takes digits only, four at most.
    await dialog.getByRole('textbox', { name: 'Year *' }).nth(1).fill('2025x7');
    await dialog.getByRole('textbox', { name: 'Tax % *' }).nth(1).fill('19.5');
    const calls = list.mock.calls.length;
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(setTaxes.mock.lastCall).toEqual([
      1,
      [
        { year: '2024', tax_rate: 18 },
        { year: '2025', tax_rate: 19.5 },
      ],
    ]);
    // The rows load again, as the rate of the header year may have changed, and so do the lines of the panel.
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
    await expect.element(panel.getByRole('region', { name: 'Taxes' }).getByText('19.5%')).toBeVisible();
    await browser.viewport(414, 896);
  });

  it('Category Taxes shows an issue under the field of its line, removes a line, and leaves a blank line out', async () => {
    const setTaxes = vi
      .fn<Api['incomeCategories']['setTaxes']>()
      .mockResolvedValueOnce({
        ok: false,
        issues: [{ field: 'taxes.1.tax_rate', message: 'Tax % must be from 0 to 100' }],
      })
      .mockResolvedValue({ ok: true, data: [] });
    installFakeApi({
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        relations: () => Promise.resolve([]),
        taxes: () =>
          Promise.resolve([
            { year: 2024, tax_rate: 18 },
            { year: 2025, tax_rate: 19.5 },
          ]),
        setTaxes,
        list: listStub([incomeCategory(1, 'Bonus', { tax_rate: 19.5 })]),
      },
    });
    await browser.viewport(1280, 800);
    const screen = await render(<IncomeCategoriesPage />);
    await screen.getByRole('table', { name: 'Income Categories' }).getByText('Bonus').click();
    await screen
      .getByRole('complementary', { name: 'Category Details' })
      .getByRole('button', { name: 'Taxes' })
      .click();
    const dialog = screen.getByRole('dialog', { name: 'Category Taxes' });
    const rate = dialog.getByRole('textbox', { name: 'Tax % *' });

    await rate.nth(1).fill('120');
    await dialog.getByRole('button', { name: 'Add Year' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByText('Tax % must be from 0 to 100')).toBeVisible();
    await expect.element(rate.nth(1)).toHaveAttribute('aria-invalid', 'true');
    await expect.element(rate.first()).not.toHaveAttribute('aria-invalid');
    // The blank third line is not sent.
    expect(setTaxes.mock.lastCall?.[1]).toHaveLength(2);

    await dialog.getByRole('button', { name: 'Remove line 2' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(setTaxes.mock.lastCall?.[1]).toEqual([{ year: '2024', tax_rate: 18 }]);
    await browser.viewport(414, 896);
  });

  it('the import wizard reads Name, Color, Icon, Passive, Year, and Tax %, and a file has a row per year of a category', async () => {
    const exported = vi.fn<Api['incomeCategories']['export']>(() => Promise.resolve({ ok: true, data: [[]] }));
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/x.csv' } }),
    );
    installFakeApi({
      files: { saveCsv },
      incomeCategories: {
        randomColor: () => Promise.resolve('#c2410c'),
        list: listStub([incomeCategory(1, 'Bonus')]),
        export: exported,
      },
    });
    const scope = { year: 2025, currency: 'EUR', currencySymbol: '€', converted: true } as const;
    const screen = await render(<IncomeCategoriesPage scope={scope} />);
    await expect.element(screen.getByText('Bonus')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect
      .poll(() => exported.mock.lastCall?.[1])
      .toEqual(['color', 'icon', 'name', 'passive', 'year', 'tax_rate']);
    await expect
      .poll(() => saveCsv.mock.lastCall?.[1]?.[0])
      .toEqual(['Color', 'Icon', 'Name', 'Passive', 'Year', 'Tax %']);
    // The file holds the rates of every year: its name has no year.
    expect(saveCsv.mock.lastCall?.[0]).toMatch(/^income-categories-\d{4}-\d{2}-\d{2}\.csv$/);

    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(['Color,Icon,Name,Passive,Year,Tax %\n#2563eb,briefcase,Salary,no,2025,19.5\n'], 'c.csv', {
      type: 'text/csv',
    });
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);
    for (const field of ['Name', 'Color', 'Icon', 'Passive', 'Year', 'Tax %'])
      await expect.element(wizard.getByRole('combobox', { name: `Column for ${field}` })).toHaveTextContent(field);
  });
});
