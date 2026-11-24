import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Api } from '@ipc/contract';
import type { IncomeCategoryDto } from '@services';
import { IncomeCategoriesPage } from '../../../src/pages/IncomeCategoriesPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';

/** A stored income category with the defaults of the table. */
const incomeCategory = (id: number, name: string, fields: Partial<IncomeCategoryDto> = {}): IncomeCategoryDto => ({
  id,
  name,
  color: '#2563eb',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `list` answer with these rows as the whole result. */
const listOf = (items: IncomeCategoryDto[]) => ({ items, total: items.length, totalPages: 1, page: 1, size: 10 });

/** An `incomeCategories.list` that answers with these rows and records every request. */
const listStub = (items: IncomeCategoryDto[]) =>
  vi.fn<Api['incomeCategories']['list']>(() => Promise.resolve(listOf(items)));

describe('Income Categories page', () => {
  it('shows the title and the columns Color and Name, sorted by Name A to Z, with no filters and no total', async () => {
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
    expect(headers).toEqual(['Color', 'Name']);
    expect(list.mock.calls[0]?.[0]).toMatchObject({ sortBy: 'name', sortOrder: 'asc' });
    await expect.element(screen.getByRole('button', { name: 'Filters' })).not.toBeInTheDocument();
    await expect.element(screen.getByText(/^Total/)).not.toBeInTheDocument();
  });

  it('Add opens with a color from randomColor and an empty name; Save sends both', async () => {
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
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ color: '#c2410c', name: 'Salary' });
  });

  it('Bulk Update offers Color only', async () => {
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
    expect(bulk.getByRole('checkbox').elements()).toHaveLength(1);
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

  it('a click on a row opens Category Details, whose incomes link asks for Incomes of the category', async () => {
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
});
