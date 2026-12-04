import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { CategoryDto, ImportResult } from '@services';
import { CategoriesPage } from '../../../src/pages/CategoriesPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';
import { shown } from '../wait';

/** A `randomColor` that answers a fresh color each call. */
const randomColor = vi.fn(() => Promise.resolve('#c2410c'));

/** A stored category with the defaults of the table. */
const category = (id: number, name: string, fields: Partial<CategoryDto> = {}): CategoryDto => ({
  id,
  name,
  mandatory: false,
  regular: false,
  color: '#2563eb',
  icon: 'tag',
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
    installFakeApi({
      categories: { randomColor, list: () => Promise.resolve(listOf([category(1, 'Food'), category(2, 'Rent')])) },
    });

    const screen = await render(<CategoriesPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Categories');
    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Food')).toBeVisible();
    await expect.element(table.getByText('Rent')).toBeVisible();
  });

  it('shows Color, Icon, Name, Mandatory, and Regular, and no Target or Type column, filter, or dialog field', async () => {
    installFakeApi({ categories: { randomColor, list: () => Promise.resolve(listOf([category(1, 'Bank')])) } });

    const screen = await render(<CategoriesPage />);

    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Bank')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Color', 'Icon', 'Name', 'Mandatory', 'Regular']);

    await screen.getByRole('button', { name: 'Filters' }).click();
    await expect.element(screen.getByRole('group', { name: 'Mandatory' })).toBeVisible();
    await expect.element(screen.getByRole('group', { name: 'Type' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('group', { name: 'Target' })).not.toBeInTheDocument();

    await screen.getByRole('button', { name: 'Add' }).click();
    const add = screen.getByRole('dialog', { name: 'Add Category' });
    await expect.element(add.getByRole('textbox', { name: 'Name *' })).toBeVisible();
    expect(add.getByRole('combobox').elements()).toHaveLength(0);
    await add.getByRole('button', { name: 'Cancel' }).click();

    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const bulk = screen.getByRole('dialog', { name: 'Bulk Update' });
    await expect.element(bulk.getByRole('checkbox', { name: 'Update Color' })).toBeVisible();
    await expect.element(bulk.getByRole('checkbox', { name: 'Update Type' })).not.toBeInTheDocument();
  });

  it('the Name column is at least 240px wide with short names, so it keeps its width between pages', async () => {
    installFakeApi({ categories: { randomColor, list: listStub([category(1, 'Tax')]) } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Tax')).toBeVisible();

    const name = table.getByRole('columnheader', { name: 'Name' }).element().getBoundingClientRect();
    expect(name.width).toBeGreaterThanOrEqual(240);
  });

  it('sorts by Name, Mandatory, and Regular, not by Color', async () => {
    installFakeApi({ categories: { randomColor, list: () => Promise.resolve(listOf([category(1, 'Food')])) } });

    const screen = await render(<CategoriesPage />);

    const table = screen.getByRole('table', { name: 'Categories' });
    for (const header of ['Name', 'Mandatory', 'Regular']) {
      await expect.element(table.getByRole('button', { name: header, exact: true })).toBeVisible();
    }
    await expect.element(table.getByRole('columnheader', { name: 'Color' })).toBeVisible();
    await expect.element(table.getByRole('button', { name: 'Color' })).not.toBeInTheDocument();
  });
});

describe('Categories page requests', () => {
  it('first asks for the default filters, no search, Name ascending, page 1 of 10 rows, and shows the arrow on Name', async () => {
    const list = listStub([category(1, 'Food')]);
    installFakeApi({ categories: { randomColor, list } });

    const screen = await render(<CategoriesPage />);

    const table = screen.getByRole('table', { name: 'Categories' });
    await expect.element(table.getByText('Food')).toBeVisible();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({
      mandatory: 'all',
      regular: 'all',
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
    installFakeApi({ categories: { randomColor, list } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();

    await screen.getByRole('textbox', { name: 'Search' }).fill('foo');

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'foo', page: 1 });
  });

  it('each filter goes into the request, on page 1', async () => {
    const list = listStub([category(1, 'Food')], 25);
    installFakeApi({ categories: { randomColor, list } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
    await screen.getByRole('group', { name: 'Regular' }).getByRole('radio', { name: 'No' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ mandatory: 'yes', regular: 'no', page: 1 });
  });

  it('while a filter differs from its default, Filters shows it changed and Reset asks with the defaults again', async () => {
    const list = listStub([category(1, 'Food')]);
    installFakeApi({ categories: { randomColor, list } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Filters' }).click();
    await expect.element(screen.getByRole('button', { name: 'Reset' })).not.toBeInTheDocument();

    await screen.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
    await expect.element(screen.getByRole('button', { name: 'Filters, changed' })).toBeVisible();
    await screen.getByRole('button', { name: 'Reset' }).click();

    await expect.element(screen.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ mandatory: 'all', regular: 'all' });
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
    installFakeApi({ categories: { randomColor, list, create } });
    const screen = await render(<CategoriesPage />);
    await expect.element(screen.getByText('Food')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Category' });
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Travel');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      color: '#c2410c',
      icon: 'tag',
      name: 'Travel',
      mandatory: false,
      regular: false,
    });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('Add opens with a color from randomColor, an empty name with its placeholder, and both flags unticked', async () => {
    installFakeApi({ categories: { randomColor, list: listStub([category(1, 'Food')]) } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Add' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add Category' });
    await expect.element(dialog.getByText('#c2410c')).toBeVisible();
    const name = dialog.getByRole('textbox', { name: 'Name *' });
    await expect.element(name).toHaveValue('');
    await expect.element(name).toHaveAttribute('placeholder', 'Enter category name');
    await expect.element(dialog.getByRole('checkbox', { name: 'Mandatory' })).not.toBeChecked();
    await expect.element(dialog.getByRole('checkbox', { name: 'Regular' })).not.toBeChecked();
  });

  it('the Icon column shows the icon of each category by its name, in text-secondary', async () => {
    installFakeApi({
      categories: { randomColor, list: listStub([category(1, 'Food', { icon: 'pizza', color: '#16a34a' })]) },
    });
    const screen = await render(<CategoriesPage />);

    const icon = screen.getByRole('table', { name: 'Categories' }).getByRole('img', { name: 'Pizza' });
    await expect.element(icon).toBeVisible();
    expect(getComputedStyle(icon.element()).color).toBe('rgb(75, 85, 99)');
  });

  it('the Name column shows the category as a badge with its icon', async () => {
    installFakeApi({ categories: { randomColor, list: listStub([category(1, 'Food', { icon: 'pizza' })]) } });
    const screen = await render(<CategoriesPage />);

    await expect.element(screen.getByText('Food')).toBeVisible();
    const badge = screen.getByText('Food').element().closest('[data-badge]');
    expect(badge?.querySelector('svg.lucide-pizza')).not.toBeNull();
  });

  it('the Icon field offers the category icon groups', async () => {
    installFakeApi({ categories: { randomColor, list: listStub([category(1, 'Food')]) } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Add' }).click();
    await screen.getByRole('dialog', { name: 'Add Category' }).getByRole('button', { name: 'Icon' }).click();

    const chips = screen.getByRole('toolbar', { name: 'Icon groups' }).getByRole('button');
    expect(chips.elements().map((chip) => chip.getAttribute('aria-label'))).toEqual([
      'Finance',
      'Transport',
      'Shopping',
      'Groceries',
      'Home',
      'Health',
      'Beauty',
      'Entertainment',
      'Bills',
      'Fitness',
      'Relaxation',
      'Education',
      'Family',
      'Farm',
      'Other',
    ]);
    await expect
      .element(screen.getByRole('group', { name: 'Farm' }).getByRole('button', { name: 'Tractor' }))
      .toBeVisible();
  });

  it('Add / Edit picks an icon in the Icon field and saves it', async () => {
    const list = listStub([category(7, 'Food', { icon: 'pizza' })]);
    const update = vi.fn<Api['categories']['update']>(() =>
      Promise.resolve({ ok: true as const, data: category(7, 'Food', { icon: 'coffee' }) }),
    );
    installFakeApi({ categories: { randomColor, list, update } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Category' });
    const field = dialog.getByRole('button', { name: 'Icon' });
    await expect.element(field.getByRole('img', { name: 'Pizza' })).toBeVisible();
    await field.click();
    await screen.getByRole('group', { name: 'Groceries' }).getByRole('button', { name: 'Coffee' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(7, expect.objectContaining({ icon: 'coffee' }));
  });

  it('the Edit button of a row opens "Edit Category" with its values; Save updates it by id with every field', async () => {
    const list = listStub([
      category(1, 'Food'),
      category(7, 'Tax office', { color: '#808080', mandatory: true, regular: true }),
    ]);
    const update = vi.fn<Api['categories']['update']>(() =>
      Promise.resolve({ ok: true as const, data: category(7, 'Taxes') }),
    );
    installFakeApi({ categories: { randomColor, list, update } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Edit' }).nth(1).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Category' });
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Tax office');
    await expect.element(dialog.getByText('#808080')).toBeVisible();
    await expect.element(dialog.getByRole('checkbox', { name: 'Mandatory' })).toBeChecked();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Taxes');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(7, {
      color: '#808080',
      icon: 'tag',
      name: 'Taxes',
      mandatory: true,
      regular: true,
    });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('a click on a row opens Category Details, whose expenses link asks for Expenses of the category, and Edit opens the dialog', async () => {
    const relations = vi.fn(() => Promise.resolve([{ table: 'expenses', count: 1, currencies: ['EUR'] }]));
    installFakeApi({
      categories: { randomColor, relations, list: listStub([category(7, 'Food', { mandatory: true })]) },
    });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <CategoriesPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Categories' }).getByText('Food').click();
    const panel = screen.getByRole('complementary', { name: 'Category Details' });
    await expect.element(panel.getByRole('button', { name: '1 expense (EUR)' })).toBeVisible();
    // A flag is its icon and Yes or No in words.
    const flag = (label: string) => {
      const value = panel.getByText(label, { exact: true }).element().nextElementSibling!;
      return [value.textContent, value.querySelector('svg')?.getAttribute('aria-label')];
    };
    expect([flag('Mandatory'), flag('Regular')]).toEqual([
      ['Yes', 'Yes'],
      ['No', 'No'],
    ]);
    await panel.getByRole('button', { name: '1 expense (EUR)' }).click();
    expect(relations.mock.calls).toEqual([[7]]);
    expect(open.mock.calls).toEqual([[{ page: 'data/expenses', filters: { category_id: ['7'] } }]]);

    await panel.getByRole('button', { name: 'Edit' }).click();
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
    installFakeApi({ categories: { randomColor, list: listStub([category(1, 'Food')]), create } });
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
    installFakeApi({ categories: { randomColor, list: pagedStub(), create: saved, update: saved } });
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
    installFakeApi({ categories: { randomColor, list, batchUpdate } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await table.getByRole('checkbox', { name: 'Select row' }).nth(0).click();
    await table.getByRole('checkbox', { name: 'Select row' }).nth(2).click();

    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    for (const field of ['Color', 'Mandatory', 'Regular']) {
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

  it('Bulk Update offers Icon and sends the picked icon', async () => {
    const list = pagedStub();
    const batchUpdate = vi.fn<Api['categories']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 1 } }),
    );
    installFakeApi({ categories: { randomColor, list, batchUpdate } });
    const screen = await render(<CategoriesPage />);
    await screen
      .getByRole('table', { name: 'Categories' })
      .getByRole('checkbox', { name: 'Select row' })
      .nth(0)
      .click();

    await screen.getByRole('button', { name: 'Update' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await dialog.getByRole('checkbox', { name: 'Update Icon' }).click();
    await dialog.getByRole('button', { name: 'Icon' }).click();
    await screen.getByRole('group', { name: 'Shopping' }).getByRole('button', { name: 'Gift' }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(batchUpdate).toHaveBeenCalledWith([1], { icon: 'gift' });
  });

  it('with every matching record selected, Bulk Update sends the filters, search, and sort with the unticked ids', async () => {
    const batchUpdate = vi.fn<Api['categories']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 24 } }),
    );
    const list = pagedStub();
    installFakeApi({ categories: { randomColor, list, batchUpdate } });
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
    installFakeApi({ categories: { randomColor, list, batchDelete } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    await table.getByRole('checkbox', { name: 'Select row' }).nth(0).click();
    await table.getByRole('checkbox', { name: 'Select row' }).nth(1).click();

    await screen.getByRole('button', { name: 'Delete' }).first().click();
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
    installFakeApi({ categories: { randomColor, list, batchDelete } });
    const screen = await render(<CategoriesPage />);
    const table = screen.getByRole('table', { name: 'Categories' });
    for (const index of [0, 1, 2]) await table.getByRole('checkbox', { name: 'Select row' }).nth(index).click();
    const calls = list.mock.calls.length;

    await screen.getByRole('button', { name: 'Delete' }).first().click();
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
          ['color', 'icon', 'name', 'mandatory', 'regular'],
          ['#2563eb', 'tag', 'Food', 'No', 'No'],
        ],
      }),
    );
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/categories.csv' } }),
    );
    installFakeApi({
      categories: { randomColor, list: listStub([category(1, 'Food')]), export: exportRows },
      files: { saveCsv },
    });
    const screen = await render(<CategoriesPage />);
    await expect.element(screen.getByText('Food')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(exportRows).toHaveBeenCalledWith(
      { mandatory: 'all', regular: 'all', search: '', sortBy: 'name', sortOrder: 'asc' },
      ['color', 'icon', 'name', 'mandatory', 'regular'],
    );
    expect(saveCsv).toHaveBeenCalledWith(`categories-${today()}.csv`, [
      ['Color', 'Icon', 'Name', 'Mandatory', 'Regular'],
      ['#2563eb', 'tag', 'Food', 'No', 'No'],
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
    installFakeApi({ categories: { randomColor, list: listStub([category(1, 'Food')]), import: importRows } });
    const screen = await render(<CategoriesPage />);

    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(wizard.getByLabelText('CSV file'), csvFile('Name,Type\nFood,expenses\nVat,taxes\n'));
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(wizard.getByText('Import Successful!'))).toBeVisible();
    await expect.element(wizard.getByText('Successfully imported 2 records')).toBeVisible();
    expect(importRows).toHaveBeenCalledWith(
      [
        ['Name', 'Type'],
        ['Food', 'expenses'],
        ['Vat', 'taxes'],
      ],
      // A Type column matches no field and is not imported.
      { columns: { Name: 'name' } },
    );
  });

  it('an exported Categories file maps all its columns automatically', async () => {
    const importRows = vi.fn<Api['categories']['import']>(() => Promise.resolve(importResult({ imported: 1 })));
    installFakeApi({ categories: { randomColor, list: listStub([category(1, 'Food')]), import: importRows } });
    const screen = await render(<CategoriesPage />);
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const exported = '\uFEFFColor,Name,Mandatory,Regular\n#2563eb,Food,No,No\n';

    await userEvent.upload(wizard.getByLabelText('CSV file'), csvFile(exported));
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();

    await expect.poll(() => importRows.mock.calls.length).toBe(1);
    expect(importRows.mock.lastCall?.[1]).toEqual({
      columns: { Color: 'color', Name: 'name', Mandatory: 'mandatory', Regular: 'regular' },
    });
  });
});
