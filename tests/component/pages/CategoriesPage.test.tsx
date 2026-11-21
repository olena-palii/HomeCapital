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

  it('clicking Name asks for descending, then for no sort, and the arrow follows', async () => {
    const list = listStub([category(1, 'Food')]);
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    const name = table.getByRole('columnheader', { name: 'Name' });

    await table.getByRole('button', { name: 'Name' }).click();
    await expect.element(name).toHaveAttribute('aria-sort', 'descending');
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'name', sortOrder: 'desc' }));

    await table.getByRole('button', { name: 'Name' }).click();
    await expect.element(name).not.toHaveAttribute('aria-sort');
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('sortBy');
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('sortOrder');
  });

  it('a sort change keeps the current page', async () => {
    const list = listStub([category(1, 'Food')], 25);
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ page: 2 });
    await screen.getByRole('table', { name: 'Categories' }).getByRole('button', { name: 'Name' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortOrder: 'desc', page: 2 });
  });

  it('hiding the sorted column keeps the sort, and its arrow is back when it is shown again', async () => {
    const list = listStub([category(1, 'Food')]);
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Food')).toBeVisible();

    await screen.getByRole('button', { name: 'All columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Name' }).click();
    await expect
      .element(table.getByRole('columnheader', { name: 'Name', includeHidden: true }))
      .not.toBeInTheDocument();
    expect(list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'name', sortOrder: 'asc' });

    await screen.getByRole('menuitemcheckbox', { name: 'Name' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(table.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending');
  });
});

describe('Categories page pagination', () => {
  it('shows the range and the page count of the total, and Next asks for page 2', async () => {
    const list = listStub([category(1, 'Food')], 25);
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);

    await expect.element(screen.getByText('Showing 1-10 of 25')).toBeVisible();
    await expect.element(screen.getByText('1 / 3')).toBeVisible();
    await screen.getByRole('button', { name: 'Next page' }).click();

    await expect.element(screen.getByText('Showing 11-20 of 25')).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ page: 2, size: 10 });
  });

  it('changing rows per page asks for page 1 with the new size', async () => {
    const list = listStub([category(1, 'Food')], 25);
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('Showing 11-20 of 25')).toBeVisible();

    await screen.getByRole('combobox', { name: 'Rows per page' }).click();
    await screen.getByRole('option', { name: '20' }).click();

    await expect.element(screen.getByText('Showing 1-20 of 25')).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ page: 1, size: 20 });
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

describe('Categories page selection', () => {
  it('rows ticked on two pages count together, and Clear selection brings the toolbar back', async () => {
    installFakeApi({ categories: { list: pagedStub() } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });

    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(table.getByText('Category 11', { exact: true })).toBeVisible();
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();

    await expect.element(screen.getByText('2 selected')).toBeVisible();
    await screen.getByRole('button', { name: 'Clear selection' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeVisible();
    await expect.element(screen.getByText('2 selected')).not.toBeInTheDocument();
  });

  it('a change of rows per page keeps the selection', async () => {
    installFakeApi({ categories: { list: pagedStub() } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();

    await screen.getByRole('combobox', { name: 'Rows per page' }).click();
    await screen.getByRole('option', { name: '20' }).click();

    await expect.element(table.getByText('Category 20', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('1 selected')).toBeVisible();
  });
});

describe('Categories page answers', () => {
  it('an answer to an older request that comes after the newer one does not replace its rows', async () => {
    let answerFirst: (rows: ReturnType<typeof listOf>) => void = () => {};
    const list = vi.fn((options?: ListOptions) =>
      options?.search === 'old'
        ? new Promise<ReturnType<typeof listOf>>((resolve) => (answerFirst = resolve))
        : Promise.resolve(listOf([category(2, options?.search ? 'Newer' : 'Start')])),
    );
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Start')).toBeVisible();

    await screen.getByRole('textbox', { name: 'Search' }).fill('old');
    await expect.poll(() => list.mock.lastCall?.[0]?.search).toBe('old');
    await screen.getByRole('textbox', { name: 'Search' }).fill('new');
    await expect.element(table.getByText('Newer')).toBeVisible();
    answerFirst(listOf([category(1, 'Older')]));

    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect.element(table.getByText('Older')).not.toBeInTheDocument();
    await expect.element(table.getByText('Newer')).toBeVisible();
  });

  it('a failed load shows "Could not load the records" and "Showing 0 of 0", and the next search asks again', async () => {
    const list = vi.fn((options?: ListOptions) =>
      options?.search
        ? Promise.resolve(listOf([category(1, 'Food')]))
        : Promise.reject(new Error('database is locked')),
    );
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });

    await expect.element(screen.getByText('Could not load the records')).toBeVisible();
    await expect.element(screen.getByText('Showing 0 of 0')).toBeVisible();
    await screen.getByRole('textbox', { name: 'Search' }).fill('Fo');

    await expect.element(table.getByText('Food')).toBeVisible();
    await expect.element(screen.getByText('Could not load the records')).not.toBeInTheDocument();
  });

  it('a failed load clears the selection', async () => {
    let fail = false;
    const list = vi.fn((options?: ListOptions) =>
      fail ? Promise.reject(new Error('database is locked')) : pagedStub()(options),
    );
    installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();

    fail = true;
    await screen.getByRole('button', { name: 'Next page' }).click();

    await expect.element(screen.getByText('Could not load the records')).toBeVisible();
    await expect.element(screen.getByText('1 selected')).not.toBeInTheDocument();
  });

  it('while the rows load the table shows the spinner', async () => {
    installFakeApi({ categories: { list: () => new Promise(() => {}) } });
    const screen = await render(<CategoriesPage />);

    await expect.element(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
  });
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

  it('when the current page no longer exists after a write, the table moves to the last page', async () => {
    let all = Array.from({ length: 25 }, (_, index) => category(index + 1, `Category ${index + 1}`));
    const list = vi.fn((options?: ListOptions) => {
      const size = options?.size ?? 10;
      const page = options?.page ?? 1;
      return Promise.resolve({ ...listOf(all.slice((page - 1) * size, page * size), all.length), page, size });
    });
    const batchDelete = vi.fn<Api['categories']['batchDelete']>((selection) => {
      const ids = selection as number[];
      all = all.filter((row) => !ids.includes(row.id));
      return Promise.resolve({ ok: true as const, data: { deleted: ids.length, failed: 0, errors: [] } });
    });
    installFakeApi({ categories: { list, batchDelete } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await screen.getByRole('button', { name: 'Last page' }).click();
    await expect.element(screen.getByText('Showing 21-25 of 25')).toBeVisible();

    for (const index of [0, 1, 2, 3, 4]) await table.getByRole('checkbox', { name: 'Select row' }).nth(index).click();
    await screen.getByRole('button', { name: 'Delete' }).click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    await expect.element(screen.getByText('Showing 11-20 of 20')).toBeVisible();
    await expect.element(screen.getByText('2 / 2')).toBeVisible();
  });
});

/** Today's local date as the export file name writes it. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** A `categories.export` that answers with a header of field names and one row, recording each request. */
const exportStub = () =>
  vi.fn<Api['categories']['export']>((_selection, columns) =>
    Promise.resolve({ ok: true as const, data: [columns.map(String), columns.map(() => 'x')] }),
  );

/** A `files.saveCsv` that saves, recording each call. */
const savedStub = () =>
  vi.fn<Api['files']['saveCsv']>(() =>
    Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/categories.csv' } }),
  );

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

  it('ignores the selection: with rows ticked it exports every matching record with the filters, search, and sort', async () => {
    const list = pagedStub();
    const exportRows = exportStub();
    installFakeApi({ categories: { list, export: exportRows }, files: { saveCsv: savedStub() } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('textbox', { name: 'Search' }).fill('Category');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'Category' });
    await screen.getByRole('table', { name: 'Categories' }).getByRole('button', { name: 'Type' }).click();
    await screen
      .getByRole('table', { name: 'Categories' })
      .getByRole('checkbox', { name: 'Select row' })
      .first()
      .click();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect
      .poll(() => exportRows.mock.lastCall?.[0])
      .toEqual({ mandatory: 'all', regular: 'all', type: [], search: 'Category', sortBy: 'type', sortOrder: 'asc' });
  });

  it('leaves hidden columns out of the request and of the header, in table order', async () => {
    const exportRows = exportStub();
    const saveCsv = savedStub();
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]), export: exportRows }, files: { saveCsv } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'All columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Color' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Regular' }).click();
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(exportRows.mock.lastCall?.[1]).toEqual(['name', 'mandatory', 'type']);
    expect(saveCsv.mock.lastCall?.[1][0]).toEqual(['Name', 'Mandatory', 'Type']);
  });

  it('Export CSV is disabled with no matching records and with every column hidden', async () => {
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]) } });
    const screen = await render(<CategoriesPage />);
    const exportButton = screen.getByRole('button', { name: 'Export CSV' });
    await expect.element(exportButton).toBeEnabled();

    await screen.getByRole('button', { name: 'All columns' }).click();
    for (const column of ['Color', 'Name', 'Mandatory', 'Regular', 'Type']) {
      await screen.getByRole('menuitemcheckbox', { name: column }).click();
    }
    await userEvent.keyboard('{Escape}');
    await expect.element(exportButton).toBeDisabled();
  });

  it('Export CSV is disabled when nothing matches', async () => {
    installFakeApi({ categories: { list: listStub([]) } });
    const screen = await render(<CategoriesPage />);

    await expect.element(screen.getByText('No data found')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });

  it('a canceled save shows nothing', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: false as const } }),
    );
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]), export: exportStub() }, files: { saveCsv } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['a failed export', { export: 'issue' }, 'Column foo cannot be exported'],
    ['a failed save', { save: 'issue' }, 'EACCES: permission denied'],
    ['a rejected call', { save: 'reject' }, 'Error invoking remote method'],
  ] as const)('%s opens "Could not export" with the message; OK, X, and Esc close it', async (_case, fail, message) => {
    const exportRows =
      'export' in fail
        ? vi.fn<Api['categories']['export']>(() => Promise.resolve({ ok: false as const, issues: [{ message }] }))
        : exportStub();
    const saveCsv =
      'save' in fail && fail.save === 'issue'
        ? vi.fn<Api['files']['saveCsv']>(() => Promise.resolve({ ok: false as const, issues: [{ message }] }))
        : 'save' in fail
          ? vi.fn<Api['files']['saveCsv']>(() => Promise.reject(new Error(message)))
          : savedStub();
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]), export: exportRows }, files: { saveCsv } });
    const screen = await render(<CategoriesPage />);

    for (const close of ['OK', 'Close', 'Escape']) {
      await screen.getByRole('button', { name: 'Export CSV' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Could not export' });
      await expect.element(dialog.getByText(message)).toBeVisible();
      // A danger alert: a red CircleAlert in a soft red circle.
      const icon = [...dialog.element().querySelectorAll('svg')].find((svg) => !svg.closest('button'))!;
      expect(icon.classList.contains('lucide-circle-alert')).toBe(true);
      expect(getComputedStyle(icon.parentElement!).backgroundColor).toBe('rgb(254, 226, 226)');
      if (close === 'Escape') await userEvent.keyboard('{Escape}');
      else await dialog.getByRole('button', { name: close }).click();
      await expect.element(dialog).not.toBeInTheDocument();
    }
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

  it('saves the downloads as categories-duplicates-{today}.csv and categories-errors-{today}.csv', async () => {
    const duplicateRows = [['Name'], ['Food']];
    const failedRows = [
      ['Name', 'Error'],
      ['', 'Name is required'],
    ];
    const importRows = vi.fn<Api['categories']['import']>(() =>
      Promise.resolve(importResult({ duplicates: 1, duplicateRows, failed: 1, failedRows })),
    );
    const saveCsv = savedStub();
    installFakeApi({ categories: { list: listStub([category(1, 'Food')]), import: importRows }, files: { saveCsv } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(wizard.getByLabelText('CSV file'), csvFile('Name\nFood\n\n'));
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await wizard.getByRole('button', { name: 'Download Duplicates' }).click();
    await wizard.getByRole('button', { name: 'Download Errors' }).click();

    await expect
      .poll(() => saveCsv.mock.calls)
      .toEqual([
        [`categories-duplicates-${today()}.csv`, duplicateRows],
        [`categories-errors-${today()}.csv`, failedRows],
      ]);
  });

  it.each([
    ['an import that worked', 'close after', () => Promise.resolve(importResult({ imported: 2 }))],
    ['a rejected import', 'close after', () => Promise.reject(new Error('database is locked'))],
    ['an import the wizard was closed during', 'close during', () => Promise.resolve(importResult({ imported: 2 }))],
  ] as const)('after %s, the table reloads on page 1 with the selection cleared', async (_case, when, answer) => {
    const list = pagedStub();
    let settle: () => void = () => undefined;
    const importRows = vi.fn<Api['categories']['import']>(
      () => new Promise((resolve, reject) => (settle = () => void answer().then(resolve, reject))),
    );
    installFakeApi({ categories: { list, import: importRows } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('Showing 11-20 of 25')).toBeVisible();
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();

    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(wizard.getByLabelText('CSV file'), csvFile('Name\nFood\n'));
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();
    await expect.element(wizard.getByText('Importing data...')).toBeVisible();
    if (when === 'close during') await userEvent.keyboard('{Escape}');
    const calls = list.mock.calls.length;
    settle();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
    if (when === 'close after') await wizard.getByRole('button', { name: 'Close', exact: true }).last().click();

    await expect.element(screen.getByText('Showing 1-10 of 25')).toBeVisible();
    await expect.element(screen.getByText('1 selected')).not.toBeInTheDocument();
    expect(list.mock.lastCall?.[0]).toMatchObject({ page: 1 });

    await screen.getByRole('button', { name: 'Import CSV' }).click();
    await expect.element(wizard.getByText('Drop your CSV file here')).toBeVisible();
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

describe('Categories page data changed', () => {
  it('after data-changed shows "Exchange rates were updated" and keeps its rows without a new request', async () => {
    const list = listStub([category(1, 'Food')]);
    const api = installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Food')).toBeVisible();
    const calls = list.mock.calls.length;

    api.emitDataChanged();

    await expect.element(screen.getByText('Exchange rates were updated')).toBeVisible();
    await expect.element(table.getByText('Food')).toBeVisible();
    expect(list.mock.calls.length).toBe(calls);
  });

  it('Refresh asks categories.list again with the same request, and the pill goes away', async () => {
    const list = listStub([category(1, 'Food')]);
    const api = installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    await expect.element(screen.getByRole('table', { name: 'Categories' }).getByText('Food')).toBeVisible();
    const before = list.mock.lastCall?.[0];
    const calls = list.mock.calls.length;
    api.emitDataChanged();

    await screen.getByRole('button', { name: 'Refresh' }).click();

    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
    expect(list.mock.calls.length).toBe(calls + 1);
    expect(list.mock.lastCall?.[0]).toEqual(before);
  });

  type Screen = Awaited<ReturnType<typeof render>>;
  const loads: [string, (screen: Screen) => Promise<unknown>][] = [
    ['a search', (screen) => screen.getByRole('textbox', { name: 'Search' }).fill('Cat')],
    [
      'a filter',
      async (screen) => {
        await screen.getByRole('button', { name: 'Filters' }).click();
        await screen.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
      },
    ],
    [
      'the sort',
      (screen) => screen.getByRole('table', { name: 'Categories' }).getByRole('button', { name: 'Name' }).click(),
    ],
    ['another page', (screen) => screen.getByRole('button', { name: 'Next page' }).click()],
    [
      'rows per page',
      async (screen) => {
        await screen.getByRole('combobox', { name: 'Rows per page' }).click();
        await screen.getByRole('option', { name: '20' }).click();
      },
    ],
  ];

  it.each(loads)('%s loads the rows again and hides the pill', async (_name, load) => {
    const list = pagedStub();
    const api = installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    await expect.element(screen.getByText('Showing 1-10 of 25')).toBeVisible();
    api.emitDataChanged();
    await expect.element(screen.getByText('Exchange rates were updated')).toBeVisible();
    const calls = list.mock.calls.length;

    await load(screen);

    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
  });

  it('a write (Add) loads the rows again and hides the pill', async () => {
    const create = () => Promise.resolve({ ok: true as const, data: category(26, 'Travel') });
    const api = installFakeApi({ categories: { list: pagedStub(), create } });
    const screen = await render(<CategoriesPage />);
    api.emitDataChanged();
    await expect.element(screen.getByText('Exchange rates were updated')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Category' });
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Travel');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
  });

  it('Refresh keeps the search, filters, sort, page, and selection', async () => {
    const list = pagedStub();
    const api = installFakeApi({ categories: { list } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await screen.getByRole('textbox', { name: 'Search' }).fill('Cat');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'Cat' });
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
    await table.getByRole('button', { name: 'Name' }).click();
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('Showing 11-20 of 25')).toBeVisible();
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ page: 2 });
    const before = list.mock.lastCall?.[0];
    api.emitDataChanged();

    await screen.getByRole('button', { name: 'Refresh' }).click();

    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
    expect(list.mock.lastCall?.[0]).toEqual(before);
    expect(before).toMatchObject({ search: 'Cat', mandatory: 'yes', sortOrder: 'desc', page: 2 });
    await expect.element(screen.getByText('Showing 11-20 of 25')).toBeVisible();
    await expect.element(screen.getByText('1 selected')).toBeVisible();
    await expect.element(screen.getByRole('group', { name: 'Mandatory' })).toBeVisible();
  });

  it('a page opened after data-changed shows no pill', async () => {
    const api = installFakeApi({ categories: { list: pagedStub() } });
    const first = await render(<CategoriesPage />);
    api.emitDataChanged();
    await expect.element(first.getByText('Exchange rates were updated')).toBeVisible();
    await first.unmount();

    const screen = await render(<CategoriesPage />);

    await expect.element(screen.getByText('Showing 1-10 of 25')).toBeVisible();
    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
  });
});
