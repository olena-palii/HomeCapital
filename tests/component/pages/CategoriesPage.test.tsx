import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { CategoryDto, ImportResult } from '@services';
import { CategoriesPage } from '../../../src/pages/CategoriesPage';
import { installFakeApi } from '../fake-api';

/** A stored category with the defaults of the table. */
const category = (id: number, name: string, fields: Partial<CategoryDto> = {}): CategoryDto => ({
  id,
  name,
  mandatory: false,
  regular: false,
  type: 'expenses',
  color: '#2563eb',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `list` answer with these rows as the whole result. */
const listOf = (items: CategoryDto[], total = items.length) => ({ items, total, totalPages: 1, page: 1, size: 10 });

type ListOptions = Parameters<Api['categories']['list']>[0];

/** A `categories.list` that answers with these rows, echoes the page asked for, and records every request. */
const listStub = (items: CategoryDto[], total = items.length) =>
  vi.fn((options?: ListOptions) =>
    Promise.resolve({ ...listOf(items, total), page: options?.page ?? 1, size: options?.size ?? 10 }),
  );

describe('Categories page', () => {
  it('shows the title and the rows categories.list returns', async () => {
    installFakeApi({ categories: { list: () => Promise.resolve(listOf([category(1, 'Food'), category(2, 'Rent')])) } });

    const screen = await render(<CategoriesPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Categories');
    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Food')).toBeVisible();
    await expect.element(table.getByText('Rent')).toBeVisible();
  });

  it('shows Color, Name, Mandatory, Regular, and Type, with the type as stored: expenses, taxes, or commissions', async () => {
    const rows = [
      category(1, 'Bank', { type: 'commissions' }),
      category(2, 'Food', { type: 'expenses' }),
      category(3, 'Vat', { type: 'taxes' }),
    ];
    installFakeApi({ categories: { list: () => Promise.resolve(listOf(rows)) } });

    const screen = await render(<CategoriesPage />);

    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Bank')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Color', 'Name', 'Mandatory', 'Regular', 'Type']);
    await expect.element(table.getByText('commissions', { exact: true })).toBeVisible();
    await expect.element(table.getByText('expenses', { exact: true })).toBeVisible();
    await expect.element(table.getByText('taxes', { exact: true })).toBeVisible();
  });

  it('the Name column is at least 240px wide with short names, so it keeps its width between pages', async () => {
    installFakeApi({ categories: { list: listStub([category(1, 'Tax')]) } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Tax')).toBeVisible();

    const name = table.getByRole('columnheader', { name: 'Name' }).element().getBoundingClientRect();
    expect(name.width).toBeGreaterThanOrEqual(240);
  });

  it('sorts by Name, Mandatory, Regular, and Type, not by Color', async () => {
    installFakeApi({ categories: { list: () => Promise.resolve(listOf([category(1, 'Food')])) } });

    const screen = await render(<CategoriesPage />);

    const table = screen.getByRole('table', { name: 'Categories' });
    for (const header of ['Name', 'Mandatory', 'Regular', 'Type']) {
      await expect.element(table.getByRole('button', { name: header, exact: true })).toBeVisible();
    }
    await expect.element(table.getByRole('columnheader', { name: 'Color' })).toBeVisible();
    await expect.element(table.getByRole('button', { name: 'Color' })).not.toBeInTheDocument();
  });
});

describe('Categories page requests', () => {
  it('first asks for the default filters, no search, Name ascending, page 1 of 10 rows, and shows the arrow on Name', async () => {
    const list = listStub([category(1, 'Food')]);
    installFakeApi({ categories: { list } });

    const screen = await render(<CategoriesPage />);

    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Food')).toBeVisible();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({
      mandatory: 'all',
      regular: 'all',
      type: [],
      search: '',
      sortBy: 'name',
      sortOrder: 'asc',
      page: 1,
      size: 10,
    });
    await expect.element(table.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending');
  });
});

describe('Categories page search and filters', () => {
  it('typing in the search asks for the text after the pause, on page 1', async () => {
    const list = listStub([category(1, 'Food')], 25);
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('Showing 11-20 of 25')).toBeVisible();

    await screen.getByRole('textbox', { name: 'Search' }).fill('foo');

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'foo', page: 1 });
  });

  it('each filter goes into the request, on page 1', async () => {
    const list = listStub([category(1, 'Food')], 25);
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('Showing 11-20 of 25')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
    await screen.getByRole('group', { name: 'Regular' }).getByRole('radio', { name: 'No' }).click();
    const type = screen.getByRole('group', { name: 'Type' });
    await type.getByRole('button', { name: 'Taxes' }).click();
    await type.getByRole('button', { name: 'Commissions' }).click();

    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ mandatory: 'yes', regular: 'no', type: ['taxes', 'commissions'], page: 1 });
  });

  it('while a filter differs from its default, Filters shows it changed and Reset asks with the defaults again', async () => {
    const list = listStub([category(1, 'Food')]);
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Filters' }).click();
    await expect.element(screen.getByRole('button', { name: 'Reset' })).not.toBeInTheDocument();

    await screen.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
    await expect.element(screen.getByRole('button', { name: 'Filters, changed' })).toBeVisible();
    await screen.getByRole('button', { name: 'Reset' }).click();

    await expect.element(screen.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ mandatory: 'all', regular: 'all', type: [] });
  });
});

/** A `categories.list` over 25 categories "Category 1" to "Category 25", cut into the page asked for. */
const pagedStub = () =>
  vi.fn((options?: ListOptions) => {
    const size = options?.size ?? 10;
    const page = options?.page ?? 1;
    const all = Array.from({ length: 25 }, (_, index) => category(index + 1, `Category ${index + 1}`));
    return Promise.resolve({ ...listOf(all.slice((page - 1) * size, page * size), 25), page, size });
  });

describe('Categories page writes', () => {
  it('Add opens "Add Category"; Save creates the category with the typed name, closes, and reloads the rows', async () => {
    const list = listStub([category(1, 'Food')]);
    const create = vi.fn<Api['categories']['create']>(() =>
      Promise.resolve({ ok: true as const, data: category(2, 'Travel') }),
    );
    installFakeApi({ categories: { list, create } });
    const screen = await render(<CategoriesPage />);
    await expect.element(screen.getByText('Food')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Category' });
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Travel');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      color: '#2563eb',
      name: 'Travel',
      type: 'expenses',
      mandatory: false,
      regular: false,
    });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('Add opens with color #2563eb, an empty name with its placeholder, type Expenses, and both flags unticked', async () => {
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]) } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Add' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add Category' });
    await expect.element(dialog.getByText('#2563eb')).toBeVisible();
    const name = dialog.getByRole('textbox', { name: 'Name *' });
    await expect.element(name).toHaveValue('');
    await expect.element(name).toHaveAttribute('placeholder', 'Enter category name');
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Expenses');
    await expect.element(dialog.getByRole('checkbox', { name: 'Mandatory' })).not.toBeChecked();
    await expect.element(dialog.getByRole('checkbox', { name: 'Regular' })).not.toBeChecked();
  });

  it('the Edit button of a row opens "Edit Category" with its values; Save updates it by id with every field', async () => {
    const list = listStub([
      category(1, 'Food'),
      category(7, 'Tax office', { color: '#808080', type: 'taxes', mandatory: true, regular: true }),
    ]);
    const update = vi.fn<Api['categories']['update']>(() =>
      Promise.resolve({ ok: true as const, data: category(7, 'Taxes') }),
    );
    installFakeApi({ categories: { list, update } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Edit' }).nth(1).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Category' });
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Tax office');
    await expect.element(dialog.getByText('#808080')).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Taxes');
    await expect.element(dialog.getByRole('checkbox', { name: 'Mandatory' })).toBeChecked();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Taxes');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(7, {
      color: '#808080',
      name: 'Taxes',
      type: 'taxes',
      mandatory: true,
      regular: true,
    });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('a double-click on a row opens Edit too', async () => {
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]) } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('table', { name: 'Categories' }).getByText('Food').dblClick();

    await expect
      .element(screen.getByRole('dialog', { name: 'Edit Category' }).getByRole('textbox', { name: 'Name *' }))
      .toHaveValue('Food');
  });

  it('a field issue shows under its field, an issue without a field and a failed call in the message box', async () => {
    const create = vi
      .fn<Api['categories']['create']>()
      .mockResolvedValueOnce({ ok: false, issues: [{ field: 'name', message: 'Name is required' }] })
      .mockResolvedValueOnce({ ok: false, issues: [{ message: 'Duplicate entry' }] })
      .mockRejectedValueOnce(new Error('database is locked'));
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]), create } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Category' });
    const save = dialog.getByRole('button', { name: 'Save' });

    await save.click();
    await expect
      .element(dialog.getByRole('textbox', { name: 'Name *' }))
      .toHaveAccessibleDescription('Name is required');

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Food');
    await save.click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Duplicate entry');

    await save.click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('database is locked');
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Food');
  });

  it('Add and Edit keep the selection', async () => {
    const saved = () => Promise.resolve({ ok: true as const, data: category(9, 'Saved') });
    installFakeApi({ categories: { list: pagedStub(), create: saved, update: saved } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();

    await screen.getByRole('button', { name: 'Add' }).click();
    await screen.getByRole('dialog', { name: 'Add Category' }).getByRole('button', { name: 'Save' }).click();
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    await table.getByRole('button', { name: 'Edit' }).nth(1).click();
    await screen.getByRole('dialog', { name: 'Edit Category' }).getByRole('button', { name: 'Save' }).click();
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();

    await expect.element(screen.getByText('1 selected')).toBeVisible();
  });

  it('Update opens Bulk Update; it updates the picked ids with the patch, closes, reloads, and clears the selection', async () => {
    const list = pagedStub();
    const batchUpdate = vi.fn<Api['categories']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 2 } }),
    );
    installFakeApi({ categories: { list, batchUpdate } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await table.getByRole('checkbox', { name: 'Select row' }).nth(0).click();
    await table.getByRole('checkbox', { name: 'Select row' }).nth(2).click();

    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    for (const field of ['Color', 'Type', 'Mandatory', 'Regular']) {
      await expect.element(dialog.getByRole('checkbox', { name: `Update ${field}` })).toBeVisible();
    }
    await expect.element(dialog.getByRole('checkbox', { name: 'Update Name' })).not.toBeInTheDocument();
    await dialog.getByRole('checkbox', { name: 'Update Mandatory' }).click();
    await dialog.getByRole('checkbox', { name: 'Mandatory' }).click();
    const calls = list.mock.calls.length;
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(batchUpdate).toHaveBeenCalledWith([1, 3], { mandatory: true });
    expect(list.mock.calls.length).toBe(calls + 1);
    await expect.element(screen.getByText('2 selected')).not.toBeInTheDocument();
  });

  it('with every matching record selected, Bulk Update sends the filters, search, and sort with the unticked ids', async () => {
    const batchUpdate = vi.fn<Api['categories']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 24 } }),
    );
    const list = pagedStub();
    installFakeApi({ categories: { list, batchUpdate } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await screen.getByRole('textbox', { name: 'Search' }).fill('Category');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'Category' });
    await table.getByRole('checkbox', { name: 'Select all rows' }).click();
    await table.getByRole('checkbox', { name: 'Select row' }).nth(1).click();

    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await expect.element(dialog.getByText('Update 24 selected records')).toBeVisible();
    await dialog.getByRole('checkbox', { name: 'Update Regular' }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(batchUpdate).toHaveBeenCalledWith(
      {
        mandatory: 'all',
        regular: 'all',
        type: [],
        search: 'Category',
        sortBy: 'name',
        sortOrder: 'asc',
        excludeIds: [2],
      },
      { regular: false },
    );
  });

  it('Delete opens Confirm Deletion; it deletes the selection, closes, reloads, and clears the selection', async () => {
    const list = pagedStub();
    const batchDelete = vi.fn<Api['categories']['batchDelete']>(() =>
      Promise.resolve({ ok: true as const, data: { deleted: 2, failed: 0, errors: [] } }),
    );
    installFakeApi({ categories: { list, batchDelete } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await table.getByRole('checkbox', { name: 'Select row' }).nth(0).click();
    await table.getByRole('checkbox', { name: 'Select row' }).nth(1).click();

    await screen.getByRole('button', { name: 'Delete' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect.element(dialog.getByText('2 selected records')).toBeVisible();
    const calls = list.mock.calls.length;
    await dialog.getByRole('button', { name: 'Delete' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(batchDelete).toHaveBeenCalledWith([1, 2]);
    expect(list.mock.calls.length).toBe(calls + 1);
    await expect.element(screen.getByText('2 selected')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('dialog', { name: 'Cannot Delete' })).not.toBeInTheDocument();
  });

  it('when some categories are kept, Cannot Delete names them with the reason after the table reloads', async () => {
    const list = pagedStub();
    const reason = 'Categories with related expenses cannot be deleted.\nPlease delete or reassign the expenses first.';
    const batchDelete = vi.fn<Api['categories']['batchDelete']>(() =>
      Promise.resolve({
        ok: true as const,
        data: {
          deleted: 1,
          failed: 2,
          errors: [
            { row: category(1, 'Category 1'), message: reason },
            { row: category(3, 'Category 3'), message: reason },
          ],
        },
      }),
    );
    installFakeApi({ categories: { list, batchDelete } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    for (const index of [0, 1, 2]) await table.getByRole('checkbox', { name: 'Select row' }).nth(index).click();
    const calls = list.mock.calls.length;

    await screen.getByRole('button', { name: 'Delete' }).click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    const kept = screen.getByRole('dialog', { name: 'Cannot Delete' });
    const heading = kept.getByText('Cannot delete 2 categories:');
    await expect.element(heading).toBeVisible();
    expect(heading.element().parentElement!.textContent).toBe('Cannot delete 2 categories: Category 1, Category 3.');
    await expect.element(kept.getByText(/related expenses/)).toHaveTextContent(reason.replace('\n', ' '), {
      normalizeWhitespace: true,
    });
    expect(list.mock.calls.length).toBe(calls + 1);
    await kept.getByRole('button', { name: 'OK' }).click();
    await expect.element(kept).not.toBeInTheDocument();
  });
});

/** Today's local date as the export file name writes it. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('Categories page export', () => {
  it('Export CSV exports the matching records with the shown columns and saves them as categories-{today}.csv', async () => {
    const exportRows = vi.fn<Api['categories']['export']>(() =>
      Promise.resolve({
        ok: true as const,
        data: [
          ['color', 'name', 'mandatory', 'regular', 'type'],
          ['#2563eb', 'Food', 'No', 'No', 'expenses'],
        ],
      }),
    );
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/categories.csv' } }),
    );
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]), export: exportRows }, files: { saveCsv } });
    const screen = await render(<CategoriesPage />);
    await expect.element(screen.getByText('Food')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(exportRows).toHaveBeenCalledWith(
      { mandatory: 'all', regular: 'all', type: [], search: '', sortBy: 'name', sortOrder: 'asc' },
      ['color', 'name', 'mandatory', 'regular', 'type'],
    );
    expect(saveCsv).toHaveBeenCalledWith(`categories-${today()}.csv`, [
      ['Color', 'Name', 'Mandatory', 'Regular', 'Type'],
      ['#2563eb', 'Food', 'No', 'No', 'expenses'],
    ]);
  });
});

/** An `ImportResult` with these counts and nothing failed or skipped unless given. */
const importResult = (fields: Partial<ImportResult> = {}): ImportResult => ({
  imported: 0,
  updated: 0,
  duplicates: 0,
  duplicateRows: [],
  failed: 0,
  failedRows: [],
  dateFormat: 'YYYY-MM-DD',
  numberFormat: { decimal: '.', group: '' },
  created: {},
  ...fields,
});

/** A CSV file with this text, encoded as UTF-8. */
const csvFile = (text: string, name = 'categories.csv') => new File([text], name, { type: 'text/csv' });

describe('Categories page import', () => {
  it('Import CSV goes through Map, Confirm, and Import and shows how many categories were imported', async () => {
    const importRows = vi.fn<Api['categories']['import']>(() => Promise.resolve(importResult({ imported: 2 })));
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]), import: importRows } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(wizard.getByLabelText('CSV file'), csvFile('Name,Type\nFood,expenses\nVat,taxes\n'));
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(wizard.getByText('Import Successful!')).toBeVisible();
    await expect.element(wizard.getByText('Successfully imported 2 records')).toBeVisible();
    expect(importRows).toHaveBeenCalledWith(
      [
        ['Name', 'Type'],
        ['Food', 'expenses'],
        ['Vat', 'taxes'],
      ],
      { columns: { Name: 'name', Type: 'type' } },
    );
  });

  it('an exported Categories file maps all its columns automatically', async () => {
    const importRows = vi.fn<Api['categories']['import']>(() => Promise.resolve(importResult({ imported: 1 })));
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]), import: importRows } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const exported = '\uFEFFColor,Name,Mandatory,Regular,Type\n#2563eb,Food,No,No,expenses\n';

    await userEvent.upload(wizard.getByLabelText('CSV file'), csvFile(exported));
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.poll(() => importRows.mock.calls.length).toBe(1);
    expect(importRows.mock.lastCall?.[1]).toEqual({
      columns: { Color: 'color', Name: 'name', Mandatory: 'mandatory', Regular: 'regular', Type: 'type' },
    });
  });
});
