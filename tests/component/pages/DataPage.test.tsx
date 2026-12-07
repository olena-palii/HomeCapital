import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { ImportResult, Relation, Result } from '@services';
import { TextInput } from '../../../src/components/base';
import { installFakeApi } from '../fake-api';
import { DataPage } from '../../../src/pages/data/DataPage';
import { PageLinksContext } from '../../../src/pages/data/relations';
import { usePanelLoad } from '../../../src/components/data';
import type { Column } from '../../../src/components/data';
import type { DataPageConfig, DataScope, ListPage } from '../../../src/pages/data/useDataPage';
import { shown } from '../wait';

/** A record of the test page. */
type Row = { id: number; name: string };
/** The panel's filters of the test page. */
type Filter = { kind: string };
type Values = { name: string };

const row = (id: number, name: string): Row => ({ id, name });

/** A `list` that answers with these rows and records every request. */
const listStub = (items: Row[], total = items.length) =>
  vi.fn<(request: object) => Promise<ListPage<Row>>>(() => Promise.resolve({ items, total }));

/** An import that imported nothing, with these fields. */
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

const csvFile = (text: string) => new File([text], 'things.csv', { type: 'text/csv' });

/** Imports this CSV text through the wizard, with the mapping it offers, and closes it. */
async function importCsv(screen: Awaited<ReturnType<typeof render>>, text: string) {
  await screen.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
  await userEvent.upload(wizard.getByLabelText('CSV file'), csvFile(text));
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Import' }).click();
  return wizard;
}

/** The test page's config; `TChoices` are the lists its filters and fields choose from. */
type TestConfig<TChoices extends object = object> = DataPageConfig<
  Row,
  Filter,
  Values,
  ListPage<Row>,
  Filter,
  TChoices
>;

/** A data page with one column and one field; writes succeed. */
function testConfig<TChoices extends object = object>(
  overrides: Partial<TestConfig<TChoices>> = {},
): TestConfig<TChoices> {
  return {
    title: 'Things',
    list: listStub([row(1, 'Apple')]),
    columns: [{ id: 'name', header: 'Name', kind: 'text', sortable: true }],
    filters: { defaults: { kind: 'all' }, render: () => null },
    recordName: 'thing',
    rowName: (r) => r.name,
    fields: [
      { id: 'name', label: 'Name', defaultValue: '', render: (control) => <TextInput label="Name" {...control} /> },
    ],
    create: () => Promise.resolve({ ok: true, data: row(9, 'New') }),
    update: () => Promise.resolve({ ok: true, data: row(1, 'Edited') }),
    batchUpdate: () => Promise.resolve({ ok: true, data: { updated: 1 } }),
    batchDelete: () => Promise.resolve({ ok: true, data: { deleted: 1, errors: [] } }),
    fileName: 'things',
    export: () => Promise.resolve({ ok: true, data: [['Name']] }),
    import: { required: ['name'], optional: [], run: () => Promise.resolve(importResult()) },
    ...overrides,
  } as TestConfig<TChoices>;
}

const scope: DataScope = { year: 2025, currency: 'EUR', currencySymbol: '€', converted: true };

/** The test page's backend filter: the panel's kind and the header's year and currency. */
const query = (filters: Filter, s: Omit<DataScope, 'converted'> | undefined) => ({
  ...filters,
  year: s?.year,
  currency: s?.currency,
});

// The page listens for data changes through `window.api`; a test that saves or downloads stubs more.
beforeEach(() => {
  installFakeApi({});
});

describe('DataPage scope', () => {
  it('a page with a scope sends query of its filters, year, and currency to list', async () => {
    const list = listStub([row(1, 'Apple')]);

    const screen = await render(<DataPage config={testConfig({ list, query })} scope={scope} />);

    await expect.element(screen.getByText('Apple')).toBeVisible();
    expect(list).toHaveBeenLastCalledWith({
      kind: 'all',
      year: 2025,
      currency: 'EUR',
      search: '',
      page: 1,
      size: 10,
    });
  });

  it("without query the panel's filters go to list as they are", async () => {
    const list = listStub([row(1, 'Apple')]);

    const screen = await render(<DataPage config={testConfig({ list })} scope={scope} />);

    await expect.element(screen.getByText('Apple')).toBeVisible();
    expect(list).toHaveBeenLastCalledWith({ kind: 'all', search: '', page: 1, size: 10 });
  });

  it('a page without batch update shows no Update button for selected rows', async () => {
    const config = testConfig({ bulk: [{ field: 'name' }], batchUpdate: undefined });
    const screen = await render(<DataPage config={config} scope={scope} />);

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();

    await expect.element(screen.getByText('All 1 selected')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });

  it('a change of the year reloads the rows from page 1 and clears the selection', async () => {
    const list = listStub([row(1, 'Apple'), row(2, 'Pear')], 25);
    const config = testConfig({ list, query });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();

    await screen.rerender(<DataPage config={config} scope={{ ...scope, year: 2024 }} />);

    await expect.element(screen.getByText('1 selected')).not.toBeInTheDocument();
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ year: 2024, page: 1 }));
  });

  it('a change of the year applies forYear to the filters before the rows load', async () => {
    const list = listStub([row(1, 'Apple')]);
    const forYear = (filters: Filter, year: DataScope['year']) => (year === 'all' ? { kind: 'any' } : filters);
    const config = testConfig({ list, query, filters: { defaults: { kind: 'all' }, forYear, render: () => null } });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.element(screen.getByText('Apple')).toBeVisible();

    await screen.rerender(<DataPage config={config} scope={{ ...scope, year: 'all' }} />);

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ kind: 'any', year: 'all' });
    expect(list).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'all', year: 'all' }));
  });

  it('a change of the currency reloads the rows and keeps the selection and the page', async () => {
    const list = listStub([row(1, 'Apple'), row(2, 'Pear')], 25);
    const config = testConfig({ list, query });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();

    await screen.rerender(<DataPage config={config} scope={{ ...scope, currency: 'USD' }} />);

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ currency: 'USD', page: 2 });
    await expect.element(screen.getByText('1 selected')).toBeVisible();
  });

  it('Update asks for what the selection shares and opens Bulk Update with it; a failed load opens it with the usual starts', async () => {
    const batchValues = vi
      .fn<() => Promise<Result<Record<string, unknown>>>>()
      .mockResolvedValueOnce({ ok: true, data: { name: 'Shared' } })
      .mockResolvedValueOnce({ ok: true, data: { name: null } })
      .mockRejectedValueOnce(new Error('no answer'));
    const config = testConfig({
      list: listStub([row(1, 'Apple'), row(2, 'Pear')]),
      bulk: [{ field: 'name', value: 'Start' }],
      batchValues,
    });
    const screen = await render(<DataPage config={config} />);
    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();

    for (const start of ['Shared', 'Start', 'Start']) {
      await screen.getByRole('button', { name: 'Update' }).click();
      await dialog.getByRole('checkbox', { name: 'Update Name' }).click();
      await expect.element(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue(start);
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    }
    expect(batchValues.mock.calls).toEqual([[[1]], [[1]], [[1]]]);
  });

  it('Bulk Update, Delete, and Export of "select all" send the same query as the table, with the year and the currency', async () => {
    const batchUpdate = vi.fn(() => Promise.resolve({ ok: true as const, data: { updated: 2 } }));
    const batchDelete = vi.fn(() =>
      Promise.resolve({ ok: true as const, data: { deleted: 2, failed: 0, errors: [] } }),
    );
    const exportRows = vi.fn(() => Promise.resolve({ ok: true as const, data: [['name'], ['Apple']] }));
    const saveCsv = vi.fn(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/x.csv' } }),
    );
    installFakeApi({ files: { saveCsv } });
    const config = testConfig({
      list: listStub([row(1, 'Apple'), row(2, 'Pear')]),
      query,
      bulk: [{ field: 'name' }],
      batchUpdate,
      batchDelete,
      export: exportRows,
    });
    const screen = await render(<DataPage config={config} scope={scope} />);
    const matching = { kind: 'all', year: 2025, currency: 'EUR', search: '' };

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => exportRows.mock.calls.length).toBe(1);
    expect(exportRows).toHaveBeenCalledWith(matching, ['name']);

    await screen.getByRole('checkbox', { name: 'Select all rows' }).click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const bulk = screen.getByRole('dialog', { name: 'Bulk Update' });
    await bulk.getByRole('checkbox', { name: 'Update Name' }).click();
    await bulk.getByRole('button', { name: 'Update' }).click();
    await expect.element(bulk).not.toBeInTheDocument();
    expect(batchUpdate).toHaveBeenCalledWith({ ...matching, excludeIds: [] }, { name: '' });

    await screen.getByRole('checkbox', { name: 'Select all rows' }).click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();
    const confirm = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await expect.element(confirm).not.toBeInTheDocument();
    expect(batchDelete).toHaveBeenCalledWith({ ...matching, excludeIds: [] });
  });

  it("a row's Delete asks to confirm with its name, then deletes that row only and keeps the rest of the selection", async () => {
    const list = listStub([row(1, 'Apple'), row(2, 'Pear'), row(3, 'Plum')]);
    const batchDelete = vi.fn(() =>
      Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }),
    );
    const screen = await render(<DataPage config={testConfig({ list, batchDelete })} />);
    await screen.getByRole('checkbox', { name: 'Select row' }).nth(0).click();
    await screen.getByRole('checkbox', { name: 'Select row' }).nth(1).click();
    const calls = list.mock.calls.length;

    await screen.getByRole('table').getByRole('button', { name: 'Delete' }).nth(1).click();
    const confirm = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect
      .element(confirm.getByText(/Are you sure/))
      .toHaveTextContent('Are you sure you want to delete Pear? This action cannot be undone.');
    await confirm.getByRole('button', { name: 'Delete' }).click();

    await expect.element(confirm).not.toBeInTheDocument();
    expect(batchDelete).toHaveBeenCalledWith([2]);
    expect(list.mock.calls.length).toBe(calls + 1);
    await expect.element(screen.getByText('1 selected')).toBeVisible();
  });

  it("a row's Delete of an unticked row while all rows are selected keeps every remaining row selected", async () => {
    const list = listStub([row(1, 'Apple'), row(2, 'Pear'), row(3, 'Plum')]);
    const batchDelete = vi.fn(() => {
      list.mockResolvedValue({ items: [row(1, 'Apple'), row(2, 'Pear')], total: 2 });
      return Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } });
    });
    const screen = await render(<DataPage config={testConfig({ list, batchDelete })} />);
    await screen.getByRole('checkbox', { name: 'Select all rows' }).click();
    await screen.getByRole('checkbox', { name: 'Select row' }).nth(2).click();
    await expect.element(screen.getByText('2 selected')).toBeVisible();

    await screen.getByRole('table').getByRole('button', { name: 'Delete' }).nth(2).click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    await expect.element(screen.getByText('Plum')).not.toBeInTheDocument();
    await expect.element(screen.getByText('All 2 selected')).toBeVisible();
    await expect.element(screen.getByRole('checkbox', { name: 'Select all rows' })).toBeChecked();
  });

  it('a row kept by its own Delete stays selected', async () => {
    const batchDelete = vi.fn(() =>
      Promise.resolve({
        ok: true as const,
        data: {
          deleted: 0,
          failed: 1,
          errors: [{ row: row(1, 'Apple'), message: 'Things in use cannot be deleted.' }],
        },
      }),
    );
    const list = listStub([row(1, 'Apple'), row(2, 'Pear')]);
    const screen = await render(<DataPage config={testConfig({ list, batchDelete })} />);
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();

    await screen.getByRole('table').getByRole('button', { name: 'Delete' }).first().click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    await screen.getByRole('dialog', { name: 'Cannot Delete' }).getByRole('button', { name: 'OK' }).click();

    await expect.element(screen.getByRole('checkbox', { name: 'Select row' }).first()).toBeChecked();
    await expect.element(screen.getByText('1 selected')).toBeVisible();
  });

  it("Cancel of a row's Delete deletes nothing, and a kept row is named in Cannot Delete", async () => {
    const batchDelete = vi.fn(() =>
      Promise.resolve({
        ok: true as const,
        data: {
          deleted: 0,
          failed: 1,
          errors: [{ row: row(1, 'Apple'), message: 'Things in use cannot be deleted.' }],
        },
      }),
    );
    const screen = await render(<DataPage config={testConfig({ list: listStub([row(1, 'Apple')]), batchDelete })} />);

    await screen.getByRole('table').getByRole('button', { name: 'Delete' }).click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Cancel' }).click();
    expect(batchDelete).not.toHaveBeenCalled();

    await screen.getByRole('table').getByRole('button', { name: 'Delete' }).click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
    const kept = screen.getByRole('dialog', { name: 'Cannot Delete' });
    await expect.element(kept.getByText(/Apple/)).toBeVisible();
    await expect.element(kept.getByText('Things in use cannot be deleted.')).toBeVisible();
  });

  it('a column with sortBy sends it to list, and its header shows the sort arrow', async () => {
    const list = listStub([row(1, 'Apple')]);
    const config = testConfig({
      list,
      columns: [{ id: 'label', header: 'Label', kind: 'text', sortable: true, sortBy: 'name' }],
      defaultSort: { column: 'label', order: 'asc' },
    });

    const screen = await render(<DataPage config={config} />);

    await expect.element(screen.getByRole('columnheader', { name: 'Label' })).toHaveAttribute('aria-sort', 'ascending');
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'name', sortOrder: 'asc' }));
  });
});

/** A `list` with a summary, answering each call with the next of these answers; the last one repeats. */
const summaryList = (...answers: { totalAmount: number; unconverted: number; total: number }[]) => {
  let call = 0;
  return vi.fn<(request: object) => Promise<ListPage<Row>>>(() => {
    const { totalAmount, unconverted, total } = answers[Math.min(call++, answers.length - 1)];
    return Promise.resolve({ items: [row(1, 'Apple')], total, summary: { totalAmount, currency: 'EUR', unconverted } });
  });
};

describe('DataPage short headers', () => {
  it('a column with shortHeader shows it in the table, and its full header in Columns and in the export file', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/things.csv' } }),
    );
    installFakeApi({ files: { saveCsv } });
    const config = testConfig({
      columns: [{ id: 'name', header: 'Original Name', shortHeader: 'Orig. Name', kind: 'text' }],
      export: () => Promise.resolve({ ok: true, data: [['name'], ['Apple']] }),
    });
    const screen = await render(<DataPage config={config} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await expect.element(table.getByText('Apple')).toBeVisible();

    expect(
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent),
    ).toEqual(['Orig. Name']);
    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.lastCall?.[1][0]).toEqual(['Original Name']);
    await screen.getByRole('button', { name: 'Default columns' }).click();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Original Name' })).toBeChecked();
  });

  it('a column with export columns writes them to the file in its place', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/things.csv' } }),
    );
    installFakeApi({ files: { saveCsv } });
    const exported = vi.fn<NonNullable<TestConfig['export']>>(() =>
      Promise.resolve({
        ok: true,
        data: [
          ['maker', 'name', 'size'],
          ['Acme', 'Apple', 'L'],
        ],
      }),
    );
    const config = testConfig({
      columns: [
        {
          id: 'name',
          header: 'Thing',
          kind: 'text',
          exportColumns: [
            { id: 'maker', header: 'Maker' },
            { id: 'name', header: 'Name' },
          ],
        },
        { id: 'size', header: 'Size', kind: 'text', value: () => 'L' },
      ],
      export: exported,
    });
    const screen = await render(<DataPage config={config} />);
    await expect.element(screen.getByRole('table', { name: 'Things' }).getByText('Apple')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect
      .poll(() => saveCsv.mock.lastCall?.[1])
      .toEqual([
        ['Maker', 'Name', 'Size'],
        ['Acme', 'Apple', 'L'],
      ]);
    expect(exported.mock.lastCall?.[1]).toEqual(['maker', 'name', 'size']);
  });

  it('a column hidden by default is not shown until the user shows it in Columns', async () => {
    const config = testConfig({
      columns: [
        { id: 'name', header: 'Title', kind: 'text' },
        { id: 'kind', header: 'Kind', kind: 'text', hidden: true, value: () => 'fruit' },
      ],
    });
    const screen = await render(<DataPage config={config} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await expect.element(table.getByText('Apple')).toBeVisible();
    const headers = () =>
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent);

    expect(headers()).toEqual(['Title']);
    await screen.getByRole('button', { name: 'Default columns' }).click();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Kind' })).not.toBeChecked();
    await screen.getByRole('menuitemcheckbox', { name: 'Kind' }).click();
    await userEvent.keyboard('{Escape}');

    await expect.poll(headers).toEqual(['Title', 'Kind']);
    await expect.element(table.getByText('fruit')).toBeVisible();
  });
});

describe('DataPage Columns trigger', () => {
  it('names the choice Default columns, All columns, or the count, and its X shows the default columns again', async () => {
    const config = testConfig({
      columns: [
        { id: 'name', header: 'Title', kind: 'text' },
        { id: 'size', header: 'Size', kind: 'text', value: () => 'L' },
        { id: 'kind', header: 'Kind', kind: 'text', hidden: true, value: () => 'fruit' },
      ],
    });
    const screen = await render(<DataPage config={config} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await expect.element(table.getByText('Apple')).toBeVisible();
    const headers = () =>
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent);
    const reset = screen.getByRole('button', { name: 'Reset to default columns' });

    await expect.element(reset).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Default columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Kind' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(screen.getByRole('button', { name: 'All columns' })).toBeVisible();

    await screen.getByRole('button', { name: 'All columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Title' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(screen.getByRole('button', { name: '2 selected' })).toBeVisible();
    await expect.poll(headers).toEqual(['Size', 'Kind']);

    await reset.click();
    await expect.poll(headers).toEqual(['Title', 'Size']);
    await expect.element(screen.getByRole('button', { name: 'Default columns' })).toBeVisible();
    await expect.element(reset).not.toBeInTheDocument();
  });
});

describe('DataPage dialog titles', () => {
  it('a record name of two words is written with both in capitals: "Add Income Category"', async () => {
    const screen = await render(<DataPage config={testConfig({ recordName: 'income category' })} />);
    await screen.getByRole('button', { name: 'Add' }).click();
    await expect.element(screen.getByRole('dialog', { name: 'Add Income Category' })).toBeVisible();
  });
});

describe('DataPage without filters', () => {
  it('a page without filters has no Filters button and asks for its rows without a filter', async () => {
    const list = listStub([row(1, 'Apple')]);
    const screen = await render(<DataPage config={testConfig({ list, filters: undefined })} />);

    await expect.element(screen.getByText('Apple')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Default columns' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Filters' })).not.toBeInTheDocument();
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('kind');
  });
});

describe('DataPage total', () => {
  it('with total, the block between the title and the toolbar shows the label, the summary with the symbol of the scope currency, the count at top-right, and the year · currency · mode footer', async () => {
    const list = summaryList({ totalAmount: 1234.5, unconverted: 0, total: 7 });

    const screen = await render(
      <DataPage config={testConfig({ list, total: { label: 'Total things' } })} scope={scope} />,
    );

    await expect.element(screen.getByText('1,234.50 €')).toBeVisible();
    await expect.element(screen.getByText('7 records')).toBeVisible();
    await expect.element(screen.getByText('2025 · EUR · Table in converted currency')).toBeVisible();
    const label = screen.getByText('Total things').element().getBoundingClientRect();
    const title = screen.getByRole('heading', { level: 1 }).element().getBoundingClientRect();
    const search = screen.getByRole('textbox', { name: 'Search' }).element().getBoundingClientRect();
    expect(label.top).toBeGreaterThan(title.bottom);
    expect(label.bottom).toBeLessThan(search.top);

    await screen.rerender(
      <DataPage
        config={testConfig({ list, total: { label: 'Total things' } })}
        scope={{ ...scope, year: 'all', converted: false }}
      />,
    );
    await expect.element(screen.getByText('All years · EUR · Table in original currency')).toBeVisible();
  });

  it('a summary with a count shows that count in the scope line with the noun of the total, not the number of matching rows', async () => {
    const list = vi.fn<(request: object) => Promise<ListPage<Row>>>(() =>
      Promise.resolve({
        items: [row(1, 'Apple')],
        total: 7,
        summary: { totalAmount: 10, currency: 'EUR', unconverted: 0, count: 3 },
      }),
    );

    const screen = await render(
      <DataPage config={testConfig({ list, total: { label: 'Total balance', noun: 'balance' } })} scope={scope} />,
    );

    await expect.element(screen.getByText('3 balances', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('7 records')).not.toBeInTheDocument();
  });

  it('before the first answer only the title row, its buttons, and the toolbar are shown, a spinner in the middle after 300 ms; then the page appears at once', async () => {
    let answer: (page: ListPage<Row>) => void = () => {};
    const list = vi.fn(() => new Promise<ListPage<Row>>((resolve) => (answer = resolve)));
    const screen = await render(
      <DataPage config={testConfig({ list, total: { label: 'Total things' } })} scope={scope} />,
    );

    await expect.element(screen.getByRole('heading', { level: 1, name: 'Things' })).toBeVisible();
    for (const name of ['Add', 'Import CSV', 'Export CSV'])
      await expect.element(screen.getByRole('button', { name })).toBeEnabled();
    for (const name of ['Filters', 'Default columns'])
      await expect.element(screen.getByRole('button', { name })).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeVisible();
    // Hidden elements are out of the accessibility tree, so they are found by their text and tag.
    for (const hidden of [
      screen.getByText('Total things').element(),
      screen.getByText('No things yet').element(),
      document.querySelector('table')!,
    ])
      expect(getComputedStyle(hidden).visibility).toBe('hidden');
    const spinner = screen.getByRole('status', { name: 'Loading' }).first();
    await expect.element(await shown(spinner)).toBeVisible();
    const page = screen.container.firstElementChild!.getBoundingClientRect();
    const box = spinner.element().getBoundingClientRect();
    expect(Math.abs(box.left - page.left - (page.right - box.right))).toBeLessThanOrEqual(1);

    answer({
      items: [row(1, 'Apple')],
      total: 1,
      summary: { totalAmount: 10, currency: 'EUR', unconverted: 0 },
    } as ListPage<Row>);

    await expect.element(screen.getByText('Apple')).toBeVisible();
    await expect.element(screen.getByText('10.00 €')).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeVisible();
  });

  it('a first load that fails shows the page with the load error', async () => {
    const list = vi.fn(() => Promise.reject(new Error('offline')));
    const screen = await render(<DataPage config={testConfig({ list })} scope={scope} />);

    await expect.element(screen.getByText('Could not load the records')).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeVisible();
  });

  it('the total block keeps its values while the next answer loads', async () => {
    const first = summaryList({ totalAmount: 1234.5, unconverted: 2, total: 7 });
    const list = vi.fn((request: object) =>
      first.mock.calls.length === 0 ? first(request) : new Promise<never>(() => {}),
    );
    const screen = await render(
      <DataPage config={testConfig({ list, total: { label: 'Total things' } })} scope={scope} />,
    );
    await expect.element(screen.getByText('1,234.50 €')).toBeVisible();

    await screen.getByRole('textbox', { name: 'Search' }).fill('App');
    await expect.poll(() => list.mock.calls.length).toBe(2);

    await expect.element(screen.getByText('1,234.50 €')).toBeVisible();
    await expect.element(screen.getByText('7 records')).toBeVisible();
    await expect.element(screen.getByRole('img', { name: /could not be converted/ })).toBeVisible();
  });

  it('while the list of a new currency loads, the total block keeps the currency and symbol of its amount', async () => {
    const first = summaryList({ totalAmount: 45000, unconverted: 2, total: 7 });
    const list = vi.fn((request: object) =>
      first.mock.calls.length === 0 ? first(request) : new Promise<never>(() => {}),
    );
    const config = testConfig({ list, total: { label: 'Total things' } });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.element(screen.getByText('45,000.00 €')).toBeVisible();

    await screen.rerender(<DataPage config={config} scope={{ ...scope, currency: 'USD', currencySymbol: '$' }} />);
    await expect.poll(() => list.mock.calls.length).toBe(2);

    await expect.element(screen.getByText('45,000.00 €')).toBeVisible();
    await expect
      .element(screen.getByRole('img', { name: /could not be converted/ }))
      .toHaveAccessibleName('2 records could not be converted to EUR and are not included in the total.');
  });

  it('without total there is no total block', async () => {
    const list = summaryList({ totalAmount: 10, unconverted: 0, total: 7 });

    const screen = await render(<DataPage config={testConfig({ list })} scope={scope} />);

    await expect.element(screen.getByText('Apple')).toBeVisible();
    await expect.element(screen.getByText('10.00 €')).not.toBeInTheDocument();
  });

  it('without a scope there is no total block', async () => {
    const list = summaryList({ totalAmount: 10, unconverted: 0, total: 7 });

    const screen = await render(<DataPage config={testConfig({ list, total: { label: 'Total things' } })} />);

    await expect.element(screen.getByText('Apple')).toBeVisible();
    await expect.element(screen.getByText('Total things')).not.toBeInTheDocument();
  });
});

/** The lists the test page chooses from. */
type Choices = { colors: string[]; sizes: string[] };

/** Choices that answer with these lists and record their calls. */
const choicesStub = (colors = ['red', 'blue'], sizes = ['S', 'M']) => ({
  colors: vi.fn(() => Promise.resolve(colors)),
  sizes: vi.fn(() => Promise.resolve(sizes)),
});

describe('DataPage choices', () => {
  it('each choice is loaded by its own call when the page opens, and the filter panel shows it', async () => {
    const choices = choicesStub();
    const config = testConfig<Choices>({
      choices,
      filters: {
        defaults: { kind: 'all' },
        render: (_value, _onChange, page) => (
          <p>{`Colors: ${page.choices.colors?.join(', ')}; sizes: ${page.choices.sizes?.join(', ')}`}</p>
        ),
      },
    });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.element(screen.getByText('Apple')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();

    await expect.element(screen.getByText('Colors: red, blue; sizes: S, M')).toBeVisible();
    expect(choices.colors).toHaveBeenCalledOnce();
    expect(choices.sizes).toHaveBeenCalledOnce();
  });

  it('a field with an initial value from the choices opens Add with it, and Edit with the value of the row', async () => {
    const config = testConfig<Choices>({
      choices: choicesStub(['green', 'red']),
      fields: [
        {
          id: 'name',
          label: 'Name',
          defaultValue: '',
          initialValue: (choices) => choices.colors?.[0] ?? '',
          render: (control) => <TextInput label="Name" {...control} />,
        },
      ],
    });
    const screen = await render(<DataPage config={config} />);
    await expect.element(screen.getByText('Apple')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('green');
    await screen.getByRole('button', { name: 'Cancel' }).click();
    await screen.getByRole('table').getByRole('button', { name: 'Edit' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Apple');
  });

  it('a field of Add / Edit sees the loaded choices and the scope', async () => {
    const config = testConfig<Choices>({
      choices: choicesStub(),
      fields: [
        {
          id: 'name',
          label: 'Name',
          defaultValue: '',
          render: (_control, page) => <p>{`Colors: ${page.choices.colors?.join(', ')} in ${page.scope?.year}`}</p>,
        },
      ],
    });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.element(screen.getByText('Apple')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    await expect.element(screen.getByRole('dialog').getByText('Colors: red, blue in 2025')).toBeVisible();
    await screen.getByRole('button', { name: 'Cancel' }).click();

    await screen.getByRole('button', { name: 'Edit' }).click();
    await expect.element(screen.getByRole('dialog').getByText('Colors: red, blue in 2025')).toBeVisible();
  });

  it('after add, edit, bulk update, delete, and import, every choice loads again', async () => {
    const choices = choicesStub();
    const config = testConfig<Choices>({ choices, bulk: [{ field: 'name' }] });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.element(screen.getByText('Apple')).toBeVisible();
    const loads = () => [choices.colors.mock.calls.length, choices.sizes.mock.calls.length];
    await expect.poll(loads).toEqual([1, 1]);

    await screen.getByRole('button', { name: 'Add' }).click();
    await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect.poll(loads).toEqual([2, 2]);

    await screen.getByRole('button', { name: 'Edit' }).click();
    await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect.poll(loads).toEqual([3, 3]);

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const bulk = screen.getByRole('dialog', { name: 'Bulk Update' });
    await bulk.getByRole('checkbox', { name: 'Update Name' }).click();
    await bulk.getByRole('button', { name: 'Update' }).click();
    await expect.poll(loads).toEqual([4, 4]);

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
    await expect.poll(loads).toEqual([5, 5]);

    await importCsv(screen, 'Name\nPlum\n');
    await expect.poll(loads).toEqual([6, 6]);
  });

  it('a choice that fails to load keeps its previous value', async () => {
    const choices = {
      colors: vi.fn().mockResolvedValueOnce(['red', 'blue']).mockRejectedValue(new Error('offline')),
      sizes: vi.fn().mockResolvedValueOnce(['S']).mockResolvedValue(['S', 'M']),
    };
    const config = testConfig<Choices>({
      choices,
      fields: [
        {
          id: 'name',
          label: 'Name',
          defaultValue: '',
          render: (_control, page) => (
            <p>{`Colors: ${page.choices.colors?.join(', ')}; sizes: ${page.choices.sizes?.join(', ')}`}</p>
          ),
        },
      ],
    });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await screen.getByRole('button', { name: 'Add' }).click();
    await expect.element(screen.getByText('Colors: red, blue; sizes: S', { exact: true })).toBeVisible();

    await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => choices.colors.mock.calls.length).toBe(2);
    await screen.getByRole('button', { name: 'Add' }).click();

    await expect.element(screen.getByText('Colors: red, blue; sizes: S, M')).toBeVisible();
  });
  it('when two writes load a choice again, a slower answer to the earlier load does not replace the later one', async () => {
    let answerSlow: (colors: string[]) => void = () => {};
    const slow = new Promise<string[]>((resolve) => (answerSlow = resolve));
    const choices = {
      colors: vi.fn().mockResolvedValueOnce(['red']).mockReturnValueOnce(slow).mockResolvedValue(['green']),
      sizes: vi.fn(() => Promise.resolve(['S'])),
    };
    const config = testConfig<Choices>({
      choices,
      fields: [
        {
          id: 'name',
          label: 'Name',
          defaultValue: '',
          render: (_control, page) => <p>{`Colors: ${page.choices.colors?.join(', ')}`}</p>,
        },
      ],
    });
    const screen = await render(<DataPage config={config} scope={scope} />);
    const save = async () => {
      await screen.getByRole('button', { name: 'Add' }).click();
      await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
      await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    };
    await save();
    await save();
    await expect.poll(() => choices.colors.mock.calls.length).toBe(3);

    answerSlow(['grey']);
    await slow;
    await screen.getByRole('button', { name: 'Add' }).click();

    await expect.element(screen.getByText('Colors: green', { exact: true })).toBeVisible();
  });
});

describe('DataPage writes', () => {
  it('after every write a page with a scope calls onWrite', async () => {
    const onWrite = vi.fn();
    const config = testConfig({ bulk: [{ field: 'name' }] });
    const screen = await render(<DataPage config={config} scope={scope} onWrite={onWrite} />);
    await expect.element(screen.getByText('Apple')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => onWrite.mock.calls.length).toBe(1);

    await screen.getByRole('button', { name: 'Edit' }).click();
    await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => onWrite.mock.calls.length).toBe(2);

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Update' }).click();
    const bulk = screen.getByRole('dialog', { name: 'Bulk Update' });
    await bulk.getByRole('checkbox', { name: 'Update Name' }).click();
    await bulk.getByRole('button', { name: 'Update' }).click();
    await expect.poll(() => onWrite.mock.calls.length).toBe(3);

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
    await expect.poll(() => onWrite.mock.calls.length).toBe(4);

    await importCsv(screen, 'Name\nPlum\n');
    await expect.poll(() => onWrite.mock.calls.length).toBe(5);
  });

  it('a page without a scope does not call onWrite', async () => {
    const onWrite = vi.fn();
    const screen = await render(<DataPage config={testConfig()} onWrite={onWrite} />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog');

    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(onWrite).not.toHaveBeenCalled();
  });

  it('Edit opens with valuesOf of the row', async () => {
    const config = testConfig({ valuesOf: (r) => ({ name: `${r.name} #${r.id}` }) });
    const screen = await render(<DataPage config={config} />);

    await screen.getByRole('button', { name: 'Edit' }).click();

    await expect.element(screen.getByRole('dialog').getByRole('textbox', { name: 'Name' })).toHaveValue('Apple #1');
  });
});

/** The test page with a second field, Size, that the import may name otherwise. */
const sizedConfig = (importOverrides: object) =>
  testConfig({
    fields: [testConfig().fields[0], { id: 'size', label: 'Size', defaultValue: '', render: () => null }],
    import: { required: ['name'], optional: ['size'], run: () => Promise.resolve(importResult()), ...importOverrides },
  } as unknown as Partial<DataPageConfig<Row, Filter, Values>>);

/** Opens the import wizard with this CSV text, on the Map step. */
async function openWizard(screen: Awaited<ReturnType<typeof render>>, text: string) {
  await screen.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
  await userEvent.upload(wizard.getByLabelText('CSV file'), csvFile(text));
  return wizard;
}

describe('DataPage import', () => {
  it('while the page is open, a file with the columns of the last import opens the wizard as that import was set', async () => {
    const screen = await render(<DataPage config={sizedConfig({})} />);
    const wizard = await openWizard(screen, 'Name,Size\nBolt,M\n');
    await wizard.getByRole('combobox', { name: 'Column for Size' }).click();
    await screen.getByRole('option', { name: 'Do not import', exact: true }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();
    await wizard.getByRole('button', { name: 'Close' }).click();

    const again = await openWizard(screen, 'Name,Size\nNut,S\n');
    await expect.element(again.getByRole('combobox', { name: 'Column for Size' })).toHaveTextContent('Do not import');
  });

  it('the import wizard names its fields by import.labels, falling back to the dialog labels', async () => {
    const screen = await render(<DataPage config={sizedConfig({ labels: { size: 'Size Code' } })} />);

    const wizard = await openWizard(screen, 'Name,Size Code\nApple,L\n');

    await expect.element(wizard.getByText('Name *', { exact: true })).toBeVisible();
    await expect.element(wizard.getByRole('combobox', { name: 'Column for Size Code' })).toHaveTextContent('Size Code');
  });

  it("a file with an alias header and no column of the field's name is mapped to that field in the wizard", async () => {
    const screen = await render(<DataPage config={sizedConfig({ aliases: { size: ['Dimension'] } })} />);

    const wizard = await openWizard(screen, 'Name,Dimension\nApple,L\n');

    await expect.element(wizard.getByRole('combobox', { name: 'Column for Size' })).toHaveTextContent('Dimension');
  });
});

/** Today's local date as `YYYY-MM-DD`, as file names have it. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** A `files.saveCsv` that saves, recording each call. */
const savedStub = () =>
  vi.fn<Api['files']['saveCsv']>(() =>
    Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/things.csv' } }),
  );

describe('DataPage file names', () => {
  it('the export file of a page with a scope and a selected year is {page}-{year}-{today}.csv', async () => {
    const saveCsv = savedStub();
    installFakeApi({ files: { saveCsv } });
    const screen = await render(<DataPage config={testConfig()} scope={scope} />);
    await expect.element(screen.getByText('Apple')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.lastCall?.[0]).toBe(`things-2025-${today()}.csv`);
  });

  it('with All, the export file is {page}-{today}.csv', async () => {
    const saveCsv = savedStub();
    installFakeApi({ files: { saveCsv } });
    const screen = await render(<DataPage config={testConfig()} scope={{ ...scope, year: 'all' }} />);
    await expect.element(screen.getByText('Apple')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.lastCall?.[0]).toBe(`things-${today()}.csv`);
  });

  it('Download Duplicates and Download Errors of a page with a scope and a selected year have no year', async () => {
    const duplicateRows = [['Name'], ['Apple']];
    const failedRows = [
      ['Name', 'Error'],
      ['', 'Name is required'],
    ];
    const run = () => Promise.resolve(importResult({ duplicates: 1, duplicateRows, failed: 1, failedRows }));
    const saveCsv = savedStub();
    installFakeApi({ files: { saveCsv } });
    const config = testConfig({ import: { required: ['name'], optional: [], run } });
    const screen = await render(<DataPage config={config} scope={scope} />);

    const wizard = await importCsv(screen, 'Name\nApple\n\n');
    await (await shown(wizard.getByRole('button', { name: 'Download Duplicates' }))).click();
    await wizard.getByRole('button', { name: 'Download Errors' }).click();

    await expect
      .poll(() => saveCsv.mock.calls)
      .toEqual([
        [`things-duplicates-${today()}.csv`, duplicateRows],
        [`things-errors-${today()}.csv`, failedRows],
      ]);
  });
});

/** A column that shows a converted value, empty here, and the row's name as its original. */
const convertedColumn: Column<Row> = {
  id: 'converted',
  header: 'Converted',
  kind: 'text',
  sortable: true,
  value: () => null,
  original: { id: 'name', header: 'Original Name' },
  exportHeader: 'Converted Name',
};

describe('DataPage original amounts', () => {
  it('with converted false a column with original shows the original field, also where its value is empty', async () => {
    const config = testConfig({ columns: [convertedColumn] });
    const screen = await render(<DataPage config={config} scope={scope} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await expect.element(table.getByRole('row').nth(1)).toBeVisible();
    await expect.element(table.getByText('Apple')).not.toBeInTheDocument();

    await screen.rerender(<DataPage config={config} scope={{ ...scope, converted: false }} />);

    await expect.element(table.getByText('Apple')).toBeVisible();
  });

  it('with converted false clicking the header of that column sends original.id', async () => {
    const list = listStub([row(1, 'Apple')]);
    const config = testConfig({ list, columns: [convertedColumn] });
    const screen = await render(<DataPage config={config} scope={{ ...scope, converted: false }} />);
    await expect.poll(() => list.mock.calls.length).toBe(1);

    await screen.getByRole('button', { name: 'Converted' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'name', sortOrder: 'asc' });
  });

  it('switching sends no request and keeps the rows, the selection, and the page; the arrow shows only while the sorted field is shown', async () => {
    const list = listStub([row(1, 'Apple'), row(2, 'Pear')], 25);
    const config = testConfig({ list, columns: [convertedColumn], defaultSort: { column: 'converted', order: 'asc' } });
    const screen = await render(<DataPage config={config} scope={scope} />);
    const header = screen.getByRole('columnheader', { name: 'Converted' });
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'converted' });
    await screen.getByRole('button', { name: 'Next page' }).click();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();
    const calls = list.mock.calls.length;

    await screen.rerender(<DataPage config={config} scope={{ ...scope, converted: false }} />);

    await expect.element(screen.getByText('Apple')).toBeVisible();
    expect(list.mock.calls.length).toBe(calls);
    await expect.element(header).not.toHaveAttribute('aria-sort');
    await expect.element(screen.getByText('1 selected')).toBeVisible();
    await expect.element(screen.getByText('2 / 3')).toBeVisible();

    await screen.rerender(<DataPage config={config} scope={scope} />);

    await expect.element(header).toHaveAttribute('aria-sort', 'ascending');
    expect(list.mock.calls.length).toBe(calls);
  });

  it('with the arrow hidden by a switch, clicking the header sorts by the shown field ascending', async () => {
    const list = listStub([row(1, 'Apple')]);
    const config = testConfig({
      list,
      columns: [convertedColumn],
      defaultSort: { column: 'converted', order: 'desc' },
    });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'converted', sortOrder: 'desc' });
    await screen.rerender(<DataPage config={config} scope={{ ...scope, converted: false }} />);

    await screen.getByRole('button', { name: 'Converted' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'name', sortOrder: 'asc' });
    await expect
      .element(screen.getByRole('columnheader', { name: 'Converted' }))
      .toHaveAttribute('aria-sort', 'ascending');
  });

  it('Export writes original.id headed original.header with converted false, and the column headed exportHeader with it true', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/things.csv' } }),
    );
    installFakeApi({ files: { saveCsv } });
    const exportRows = vi.fn((_selection: object, columns: string[]) =>
      Promise.resolve({ ok: true as const, data: [columns, columns.map(() => 'x')] }),
    );
    const config = testConfig({ columns: [convertedColumn], export: exportRows });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.element(screen.getByRole('table', { name: 'Things' }).getByRole('row').nth(1)).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    await screen.rerender(<DataPage config={config} scope={{ ...scope, converted: false }} />);
    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.calls.length).toBe(2);

    expect(exportRows.mock.calls.map((call) => call[1])).toEqual([['converted'], ['name']]);
    expect(saveCsv.mock.calls.map((call) => call[1][0])).toEqual([['Converted Name'], ['Original Name']]);
  });

  it('the table headers, the column widths, and the Columns dropdown are the same in both states', async () => {
    type Priced = { id: number; amount: number; original_amount: number };
    const list = () => Promise.resolve({ items: [{ id: 1, amount: 12.5, original_amount: 99.5 }], total: 1 });
    const config = {
      ...testConfig(),
      list,
      columns: [
        {
          id: 'amount',
          header: 'Amount',
          kind: 'amount',
          original: { id: 'original_amount', header: 'Original Amount' },
        },
      ],
    } as unknown as DataPageConfig<Priced, Filter, Values>;
    const screen = await render(<DataPage config={config} scope={scope} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await expect.element(table.getByText('12.50')).toBeVisible();
    const look = async () => {
      const header = table.getByRole('columnheader', { name: 'Amount' }).element();
      await screen.getByRole('button', { name: 'Default columns' }).click();
      const options = screen
        .getByRole('menuitemcheckbox')
        .elements()
        .map((option) => option.textContent);
      await userEvent.keyboard('{Escape}');
      return [header.textContent, header.getBoundingClientRect().width, options];
    };
    const before = await look();

    await screen.rerender(<DataPage config={config} scope={{ ...scope, converted: false }} />);
    await expect.element(table.getByText('99.50')).toBeVisible();

    expect(await look()).toEqual(before);
  });

  it('the total block shows the converted total in both states', async () => {
    const list = summaryList({ totalAmount: 1234.5, unconverted: 0, total: 7 });
    const config = testConfig({ list, columns: [convertedColumn], total: { label: 'Total things' } });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.element(screen.getByText('1,234.50 €')).toBeVisible();

    await screen.rerender(<DataPage config={config} scope={{ ...scope, converted: false }} />);

    await expect.element(screen.getByText('1,234.50 €')).toBeVisible();
  });
});

/** A `list` over 25 rows "Thing 1" to "Thing 25", cut into the page asked for. */
const pagedStub = () =>
  vi.fn(
    (request: {
      page?: number;
      size?: number;
      search?: string;
      kind?: string;
      sortBy?: string;
      sortOrder?: string;
    }) => {
      const size = request.size ?? 10;
      const page = request.page ?? 1;
      const all = Array.from({ length: 25 }, (_, index) => row(index + 1, `Thing ${index + 1}`));
      return Promise.resolve({ items: all.slice((page - 1) * size, page * size), total: 25 });
    },
  );

/** Two-column config for column visibility and export column tests. */
const twoColConfig = (overrides: Partial<TestConfig> = {}) =>
  testConfig({
    columns: [
      { id: 'name', header: 'Name', kind: 'text', sortable: true },
      { id: 'kind', header: 'Kind', kind: 'text', sortable: true, value: () => 'default' },
    ],
    defaultSort: { column: 'name', order: 'asc' },
    ...overrides,
  });

describe('DataPage sorting and column visibility', () => {
  it('clicking the sorted column asks for descending, then for no sort, and the arrow follows', async () => {
    const list = listStub([row(1, 'Apple')]);
    const screen = await render(<DataPage config={twoColConfig({ list })} />);
    const table = screen.getByRole('table', { name: 'Things' });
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
    const list = listStub([row(1, 'Apple')], 25);
    const screen = await render(<DataPage config={twoColConfig({ list })} />);

    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ page: 2 });
    await screen.getByRole('table', { name: 'Things' }).getByRole('button', { name: 'Name' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortOrder: 'desc', page: 2 });
  });

  it('hiding the sorted column keeps the sort, and its arrow is back when it is shown again', async () => {
    const list = listStub([row(1, 'Apple')]);
    const screen = await render(<DataPage config={twoColConfig({ list })} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await expect.element(table.getByText('Apple')).toBeVisible();

    await screen.getByRole('button', { name: 'Default columns' }).click();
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

describe('DataPage pagination and selection', () => {
  it('shows the range and the page count of the total, and Next asks for page 2', async () => {
    const list = listStub([row(1, 'Apple')], 25);
    const screen = await render(<DataPage config={testConfig({ list })} />);

    await expect.element(screen.getByText('1-10 of 25')).toBeVisible();
    await expect.element(screen.getByText('1 / 3')).toBeVisible();
    await screen.getByRole('button', { name: 'Next page' }).click();

    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ page: 2, size: 10 });
  });

  it('changing rows per page asks for page 1 with the new size', async () => {
    const list = listStub([row(1, 'Apple')], 25);
    const screen = await render(<DataPage config={testConfig({ list })} />);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();

    await screen.getByRole('combobox', { name: 'Rows per page' }).click();
    await screen.getByRole('option', { name: '20' }).click();

    await expect.element(screen.getByText('1-20 of 25')).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ page: 1, size: 20 });
  });

  it('rows ticked on two pages count together, and Clear selection brings the toolbar back', async () => {
    const screen = await render(<DataPage config={testConfig({ list: pagedStub() })} />);
    const table = screen.getByRole('table', { name: 'Things' });

    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(table.getByText('Thing 11', { exact: true })).toBeVisible();
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();

    await expect.element(screen.getByText('2 selected')).toBeVisible();
    await screen.getByRole('button', { name: 'Clear selection' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeVisible();
    await expect.element(screen.getByText('2 selected')).not.toBeInTheDocument();
  });

  it('a change of rows per page keeps the selection', async () => {
    const screen = await render(<DataPage config={testConfig({ list: pagedStub() })} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();

    await screen.getByRole('combobox', { name: 'Rows per page' }).click();
    await screen.getByRole('option', { name: '20' }).click();

    await expect.element(table.getByText('Thing 20', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('1 selected')).toBeVisible();
  });

  it('when the current page no longer exists after a write, the table moves to the last page', async () => {
    let all = Array.from({ length: 25 }, (_, index) => row(index + 1, `Thing ${index + 1}`));
    const list = vi.fn((request: { page?: number; size?: number }) => {
      const size = request.size ?? 10;
      const page = request.page ?? 1;
      return Promise.resolve({ items: all.slice((page - 1) * size, page * size), total: all.length });
    });
    const batchDelete = vi.fn((selection: number[] | object) => {
      const ids = selection as number[];
      all = all.filter((r) => !ids.includes(r.id));
      return Promise.resolve({ ok: true as const, data: { deleted: ids.length, failed: 0, errors: [] } });
    });
    const screen = await render(<DataPage config={testConfig({ list, batchDelete })} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await screen.getByRole('button', { name: 'Last page' }).click();
    await expect.element(screen.getByText('21-25 of 25')).toBeVisible();

    for (const index of [0, 1, 2, 3, 4]) await table.getByRole('checkbox', { name: 'Select row' }).nth(index).click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    await expect.element(screen.getByText('11-20 of 20')).toBeVisible();
    await expect.element(screen.getByText('2 / 2')).toBeVisible();
  });
});

describe('DataPage loading and errors', () => {
  it('an answer to an older request that comes after the newer one does not replace its rows', async () => {
    let answerFirst: (rows: ListPage<Row>) => void = () => {};
    const list = vi.fn((request: { search?: string }) =>
      request.search === 'old'
        ? new Promise<ListPage<Row>>((resolve) => (answerFirst = resolve))
        : Promise.resolve({ items: [row(2, request.search ? 'Newer' : 'Start')], total: 1 }),
    );
    const screen = await render(<DataPage config={testConfig({ list })} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await expect.element(table.getByText('Start')).toBeVisible();

    await screen.getByRole('textbox', { name: 'Search' }).fill('old');
    await expect.poll(() => (list.mock.lastCall?.[0] as { search?: string })?.search).toBe('old');
    await screen.getByRole('textbox', { name: 'Search' }).fill('new');
    await expect.element(await shown(table.getByText('Newer'))).toBeVisible();
    answerFirst({ items: [row(1, 'Older')], total: 1 });

    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect.element(table.getByText('Older')).not.toBeInTheDocument();
    await expect.element(table.getByText('Newer')).toBeVisible();
  });

  it('a failed load shows "Could not load the records" and "0 of 0", and the next search asks again', async () => {
    const list = vi.fn((request: { search?: string }) =>
      request.search
        ? Promise.resolve({ items: [row(1, 'Apple')], total: 1 })
        : Promise.reject(new Error('database is locked')),
    );
    const screen = await render(<DataPage config={testConfig({ list })} />);
    const table = screen.getByRole('table', { name: 'Things' });

    await expect.element(screen.getByText('Could not load the records')).toBeVisible();
    await expect.element(screen.getByText('0 of 0')).toBeVisible();
    await screen.getByRole('textbox', { name: 'Search' }).fill('Ap');

    await expect.element(await shown(table.getByText('Apple'))).toBeVisible();
    await expect.element(screen.getByText('Could not load the records')).not.toBeInTheDocument();
  });

  it('with nothing matching the search and filters, Clear search and filters empties the search and resets the filters', async () => {
    const list = vi.fn((request: { search?: string; kind?: string }) =>
      Promise.resolve(
        request.search || request.kind !== 'all' ? { items: [], total: 0 } : { items: [row(1, 'Apple')], total: 1 },
      ),
    );
    const screen = await render(
      <PageLinksContext value={{ open: vi.fn(), filters: { kind: 'fruit' } }}>
        <DataPage
          config={testConfig({ list, filters: { defaults: { kind: 'all' }, render: () => <p>Kind filter</p> } })}
        />
      </PageLinksContext>,
    );
    const search = screen.getByRole('textbox', { name: 'Search' });
    await search.fill('Zz');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'Zz', kind: 'fruit' });
    await expect.element(screen.getByText('No matching records')).toBeVisible();

    await screen.getByRole('button', { name: 'Clear search and filters' }).click();

    await expect.element(screen.getByRole('table', { name: 'Things' }).getByText('Apple')).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ search: '', kind: 'all' });
    await expect.element(search).toHaveValue('');
  });

  it('with no records and no search or filters it shows "No <records> yet" without a button', async () => {
    const screen = await render(<DataPage config={testConfig({ list: listStub([]) })} />);

    await expect.element(screen.getByText('No things yet')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Clear search and filters' })).not.toBeInTheDocument();
  });

  it('a failed load clears the selection', async () => {
    let fail = false;
    const paged = pagedStub();
    const list = vi.fn((request: { page?: number; size?: number }) =>
      fail ? Promise.reject(new Error('database is locked')) : paged(request),
    );
    const screen = await render(<DataPage config={testConfig({ list })} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();

    fail = true;
    await screen.getByRole('button', { name: 'Next page' }).click();

    await expect.element(screen.getByText('Could not load the records')).toBeVisible();
    await expect.element(screen.getByText('1 selected')).not.toBeInTheDocument();
  });

  it('while the rows load the table shows the spinner', async () => {
    const screen = await render(<DataPage config={testConfig({ list: () => new Promise(() => {}) })} />);

    await expect.element(await shown(screen.getByRole('status', { name: 'Loading' }))).toBeVisible();
  });
});

describe('DataPage export edge cases', () => {
  const exportStub = () =>
    vi.fn((_selection: object, columns: string[]) =>
      Promise.resolve({ ok: true as const, data: [columns.map(String), columns.map(() => 'x')] }),
    );

  it('ignores the selection: with rows ticked it exports every matching record with the filters, search, and sort', async () => {
    const list = pagedStub();
    const exportRows = exportStub();
    installFakeApi({ files: { saveCsv: savedStub() } });
    const screen = await render(<DataPage config={twoColConfig({ list, export: exportRows })} />);
    await screen.getByRole('textbox', { name: 'Search' }).fill('Thing');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'Thing' });
    await screen.getByRole('table', { name: 'Things' }).getByRole('button', { name: 'Kind' }).click();
    await screen.getByRole('table', { name: 'Things' }).getByRole('checkbox', { name: 'Select row' }).first().click();

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect
      .poll(() => exportRows.mock.lastCall?.[0])
      .toEqual({ kind: 'all', search: 'Thing', sortBy: 'kind', sortOrder: 'asc' });
  });

  it('leaves hidden columns out of the request and of the header, in table order', async () => {
    const exportRows = exportStub();
    const saveCsv = savedStub();
    installFakeApi({ files: { saveCsv } });
    const screen = await render(<DataPage config={twoColConfig({ export: exportRows })} />);
    await screen.getByRole('button', { name: 'Default columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Kind' }).click();
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(exportRows.mock.lastCall?.[1]).toEqual(['name']);
    expect(saveCsv.mock.lastCall?.[1][0]).toEqual(['Name']);
  });

  it('Export CSV is disabled with every column hidden and when nothing matches', async () => {
    const screen = await render(<DataPage config={twoColConfig()} />);
    const exportButton = screen.getByRole('button', { name: 'Export CSV' });
    await expect.element(exportButton).toBeEnabled();

    await screen.getByRole('button', { name: 'Default columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Name' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Kind' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(exportButton).toBeDisabled();
    await screen.unmount();

    const empty = await render(<DataPage config={testConfig({ list: listStub([]) })} />);
    await expect.element(empty.getByText('No things yet')).toBeVisible();
    await expect.element(empty.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });

  it('a canceled save shows nothing', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: false as const } }),
    );
    installFakeApi({ files: { saveCsv } });
    const screen = await render(<DataPage config={testConfig({ export: exportStub() })} />);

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
      'export' in fail ? vi.fn(() => Promise.resolve({ ok: false as const, issues: [{ message }] })) : exportStub();
    const saveCsv =
      'save' in fail && fail.save === 'issue'
        ? vi.fn<Api['files']['saveCsv']>(() => Promise.resolve({ ok: false as const, issues: [{ message }] }))
        : 'save' in fail
          ? vi.fn<Api['files']['saveCsv']>(() => Promise.reject(new Error(message)))
          : savedStub();
    installFakeApi({ files: { saveCsv } });
    const screen = await render(<DataPage config={testConfig({ export: exportRows })} />);

    for (const close of ['OK', 'Close', 'Escape']) {
      await screen.getByRole('button', { name: 'Export CSV' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Could not export' });
      await expect.element(dialog.getByText(message)).toBeVisible();
      if (close === 'Escape') await userEvent.keyboard('{Escape}');
      else await dialog.getByRole('button', { name: close }).click();
      await expect.element(dialog).not.toBeInTheDocument();
    }
  });
});

describe('DataPage import lifecycle', () => {
  it.each([
    ['an import that worked', 'close after', () => Promise.resolve(importResult({ imported: 2 }))],
    ['a rejected import', 'close after', () => Promise.reject(new Error('database is locked'))],
    ['an import Esc was pressed during', 'Esc during', () => Promise.resolve(importResult({ imported: 2 }))],
  ] as const)('after %s, the table reloads on page 1 with the selection cleared', async (_case, when, answer) => {
    const list = pagedStub();
    let settle: () => void = () => undefined;
    const run = vi.fn(
      () => new Promise<ImportResult>((resolve, reject) => (settle = () => void answer().then(resolve, reject))),
    );
    const screen = await render(
      <DataPage config={testConfig({ list, import: { required: ['name'], optional: [], run } })} />,
    );
    const table = screen.getByRole('table', { name: 'Things' });
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();

    const wizard = await importCsv(screen, 'Name\nApple\n');
    await expect.element(wizard.getByText('Importing data...')).toBeVisible();
    if (when === 'Esc during') await userEvent.keyboard('{Escape}');
    const calls = list.mock.calls.length;
    settle();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
    await wizard.getByRole('button', { name: 'Close', exact: true }).last().click();

    await expect.element(screen.getByText('1-10 of 25')).toBeVisible();
    await expect.element(screen.getByText('1 selected')).not.toBeInTheDocument();
    expect(list.mock.lastCall?.[0]).toMatchObject({ page: 1 });

    await screen.getByRole('button', { name: 'Import CSV' }).click();
    await expect.element(wizard.getByText('Drop your CSV file here')).toBeVisible();
  });
});

describe('DataPage data changed', () => {
  const filterableConfig = (overrides: Partial<TestConfig> = {}) =>
    twoColConfig({
      filters: {
        defaults: { kind: 'all' },
        render: (_value, onChange) => (
          <button type="button" onClick={() => onChange({ kind: 'special' })}>
            Special only
          </button>
        ),
      },
      ...overrides,
    });

  it('after data-changed shows "Exchange rates were updated" and keeps its rows without a new request', async () => {
    const list = listStub([row(1, 'Apple')]);
    const api = installFakeApi({});
    const screen = await render(<DataPage config={testConfig({ list })} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await expect.element(table.getByText('Apple')).toBeVisible();
    const calls = list.mock.calls.length;

    api.emitDataChanged();

    await expect.element(screen.getByText('Exchange rates were updated')).toBeVisible();
    await expect.element(table.getByText('Apple')).toBeVisible();
    expect(list.mock.calls.length).toBe(calls);
  });

  it('Refresh asks list again with the same request, and the pill goes away', async () => {
    const list = listStub([row(1, 'Apple')]);
    const api = installFakeApi({});
    const screen = await render(<DataPage config={testConfig({ list })} />);
    await expect.element(screen.getByRole('table', { name: 'Things' }).getByText('Apple')).toBeVisible();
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
    ['a search', (screen) => screen.getByRole('textbox', { name: 'Search' }).fill('Thing')],
    [
      'a filter',
      async (screen) => {
        await screen.getByRole('button', { name: 'Filters' }).click();
        await screen.getByRole('button', { name: 'Special only' }).click();
      },
    ],
    [
      'the sort',
      (screen) => screen.getByRole('table', { name: 'Things' }).getByRole('button', { name: 'Name' }).click(),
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
    const api = installFakeApi({});
    const screen = await render(<DataPage config={filterableConfig({ list })} />);
    await expect.element(screen.getByText('1-10 of 25')).toBeVisible();
    api.emitDataChanged();
    await expect.element(screen.getByText('Exchange rates were updated')).toBeVisible();
    const calls = list.mock.calls.length;

    await load(screen);

    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
  });

  it('a write (Add) loads the rows again and hides the pill', async () => {
    const api = installFakeApi({});
    const screen = await render(<DataPage config={testConfig({ list: pagedStub() })} />);
    api.emitDataChanged();
    await expect.element(screen.getByText('Exchange rates were updated')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Thing' });
    await dialog.getByRole('textbox', { name: 'Name' }).fill('New');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
  });

  it('Refresh keeps the search, filters, sort, page, and selection', async () => {
    const list = pagedStub();
    const api = installFakeApi({});
    const screen = await render(<DataPage config={filterableConfig({ list })} />);
    const table = screen.getByRole('table', { name: 'Things' });
    await screen.getByRole('textbox', { name: 'Search' }).fill('Thing');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'Thing' });
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('button', { name: 'Special only' }).click();
    await table.getByRole('button', { name: 'Name' }).click();
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByText('1 selected')).toBeVisible();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ page: 2 });
    const before = list.mock.lastCall?.[0];
    api.emitDataChanged();

    await screen.getByRole('button', { name: 'Refresh' }).click();

    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
    expect(list.mock.lastCall?.[0]).toEqual(before);
    expect(before).toMatchObject({ search: 'Thing', kind: 'special', sortOrder: 'desc', page: 2 });
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();
    await expect.element(screen.getByText('1 selected')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Special only' })).toBeVisible();
  });

  it('a page opened after data-changed shows no pill', async () => {
    const api = installFakeApi({});
    const first = await render(<DataPage config={testConfig({ list: pagedStub() })} />);
    api.emitDataChanged();
    await expect.element(first.getByText('Exchange rates were updated')).toBeVisible();
    await first.unmount();

    const screen = await render(<DataPage config={testConfig({ list: pagedStub() })} />);

    await expect.element(screen.getByText('1-10 of 25')).toBeVisible();
    await expect.element(screen.getByText('Exchange rates were updated')).not.toBeInTheDocument();
  });
});

describe('DataPage details panel', () => {
  const columns: Column<Row>[] = [
    { id: 'name', header: 'Name', kind: 'text' },
    { id: 'id', header: 'Number', kind: 'text', hidden: true },
  ];
  const relations = vi.fn((id: number) =>
    Promise.resolve(id === 1 ? [{ table: 'balances', count: 13, currencies: ['UAH', 'USD'] }] : []),
  );
  const details = { title: 'Thing Details', relations };

  // Wide enough for the 400px panel to leave the table in reach, as the app window does.
  beforeEach(async () => {
    await page.viewport(1280, 800);
  });
  afterEach(async () => {
    await page.viewport(414, 896);
  });

  it('a click on a row opens the panel with every column, hidden ones too, and the relations of the row; another row replaces it; a page without details opens nothing', async () => {
    const list = listStub([row(1, 'Apple'), row(2, 'Pear')]);
    const screen = await render(<DataPage config={testConfig({ list, columns, details })} />);

    await screen.getByRole('cell', { name: 'Apple' }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel.getByRole('button', { name: '13 balances (UAH, USD)' })).toBeVisible();
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    expect(terms()).toEqual([
      ['Name', 'Apple'],
      ['Number', '1'],
    ]);
    expect(screen.getByRole('row', { selected: true }).elements()).toHaveLength(1);

    await screen.getByRole('cell', { name: 'Pear' }).click();
    await expect.element(panel.getByText('No relations')).toBeVisible();
    expect(terms()[0]).toEqual(['Name', 'Pear']);

    await panel.getByRole('button', { name: 'Close' }).click();
    await expect.element(panel).not.toBeInTheDocument();
  });

  it('a panel opened from closed waits for the relations of its row, so it opens with them', async () => {
    let answer: (list: Relation[]) => void = () => {};
    const waiting = {
      title: 'Thing Details',
      relations: () => new Promise<Relation[]>((resolve) => (answer = resolve)),
    };
    const screen = await render(
      <DataPage config={testConfig({ list: listStub([row(1, 'Apple')]), columns, details: waiting })} />,
    );

    await screen.getByRole('cell', { name: 'Apple' }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.elements()).toHaveLength(0);

    answer([{ table: 'balances', count: 13, currencies: [] }]);
    await expect.element(panel).toBeVisible();
    expect(panel.getByRole('button', { name: '13 balances' }).elements()).toHaveLength(1);
  });

  it('moving to another row keeps the panel whole on the row before until the sections of the new one load', async () => {
    let answer: (list: Relation[]) => void = () => {};
    const slow = {
      title: 'Thing Details',
      relations: (id: number) =>
        id === 1
          ? Promise.resolve([{ table: 'balances', count: 13, currencies: [] }])
          : new Promise<Relation[]>((resolve) => (answer = resolve)),
    };
    const screen = await render(
      <DataPage config={testConfig({ list: listStub([row(1, 'Apple'), row(2, 'Pear')]), columns, details: slow })} />,
    );
    await screen.getByRole('cell', { name: 'Apple' }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel.getByRole('button', { name: '13 balances' })).toBeVisible();
    const name = () => panel.element().querySelector('dd')?.textContent;

    await screen.getByRole('cell', { name: 'Pear' }).click();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(name()).toBe('Apple');
    expect(panel.getByRole('button', { name: '13 balances' }).elements()).toHaveLength(1);

    answer([]);
    await expect.element(panel.getByText('No relations')).toBeVisible();
    expect(name()).toBe('Pear');
  });

  it('Right keeps the panel whole on the row before until the sections of the first row of the next page load', async () => {
    const all = Array.from({ length: 25 }, (_, index) => row(index + 1, `Thing ${index + 1}`));
    const list = vi.fn((request: object) => {
      const { page: asked = 1, size = 10 } = request as { page?: number; size?: number };
      return Promise.resolve({ items: all.slice((asked - 1) * size, asked * size), total: all.length });
    });
    let answer: (list: Relation[]) => void = () => {};
    const slow = {
      title: 'Thing Details',
      relations: (id: number) =>
        id === 3
          ? Promise.resolve([{ table: 'balances', count: 13, currencies: [] }])
          : new Promise<Relation[]>((resolve) => (answer = resolve)),
    };
    const screen = await render(<DataPage config={testConfig({ list, columns, details: slow })} />);
    await screen.getByRole('cell', { name: 'Thing 3', exact: true }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel.getByRole('button', { name: '13 balances' })).toBeVisible();
    const name = () => panel.element().querySelector('dd')?.textContent;
    const seen: string[] = [];
    const observer = new MutationObserver(() => {
      const aside = document.querySelector('[aria-label="Thing Details"]');
      seen.push(aside ? `${aside.querySelector('dd')?.textContent} ${getComputedStyle(aside).visibility}` : 'none');
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });

    await userEvent.keyboard('{ArrowRight}');
    await expect.element(screen.getByRole('cell', { name: 'Thing 11', exact: true })).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(name()).toBe('Thing 3');

    answer([]);
    await expect.poll(name).toBe('Thing 11');
    observer.disconnect();
    expect(seen.filter((text) => text !== 'Thing 3 visible' && text !== 'Thing 11 visible')).toEqual([]);
  });

  it('a panel opened from closed waits for the lines of the section of the page', async () => {
    let answer: (lines: { label: string; value: string }[]) => void = () => {};
    const waiting = {
      title: 'Thing Details',
      section: {
        title: 'Taxes',
        emptyText: 'No taxes',
        load: () => new Promise<{ label: string; value: string }[]>((resolve) => (answer = resolve)),
        dialog: () => null,
      },
    };
    const screen = await render(
      <DataPage config={testConfig({ list: listStub([row(1, 'Apple')]), columns, details: waiting })} />,
    );

    await screen.getByRole('cell', { name: 'Apple' }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.elements()).toHaveLength(0);

    answer([{ label: '2025', value: '19.5%' }]);
    await expect.element(panel).toBeVisible();
    expect(panel.getByText('19.5%').elements()).toHaveLength(1);
  });

  it('a section of the page that loads by itself is waited for when the panel opens, and keeps what it shows until that of the next row loads', async () => {
    const answers = new Map<number, (text: string) => void>();
    const note = (id: number) => new Promise<string>((resolve) => answers.set(id, resolve));
    function Notes({ id }: { id: number }) {
      const { data } = usePanelLoad(id, () => note(id));
      return (
        <section aria-label="Notes">
          <p>{data}</p>
        </section>
      );
    }
    const own = { title: 'Thing Details', extra: (r: Row) => <Notes id={r.id} /> };
    const screen = await render(
      <DataPage config={testConfig({ list: listStub([row(1, 'Apple'), row(2, 'Pear')]), columns, details: own })} />,
    );

    await screen.getByRole('cell', { name: 'Apple' }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.elements()).toHaveLength(0);
    answers.get(1)?.('Note of Apple');
    await expect.element(panel.getByText('Note of Apple')).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await expect.element(panel.getByText('Pear', { exact: true })).toBeVisible();
    expect(panel.getByText('Note of Apple').elements()).toHaveLength(1);
    answers.get(2)?.('Note of Pear');
    await expect.element(panel.getByText('Note of Pear')).toBeVisible();
  });

  it('a panel that moves to another row before it opens waits for the relations of that row', async () => {
    const answers = new Map<number, (list: Relation[]) => void>();
    const waiting = {
      title: 'Thing Details',
      relations: (id: number) => new Promise<Relation[]>((resolve) => answers.set(id, resolve)),
    };
    const screen = await render(
      <DataPage
        config={testConfig({ list: listStub([row(1, 'Apple'), row(2, 'Pear')]), columns, details: waiting })}
      />,
    );

    await screen.getByRole('cell', { name: 'Apple' }).click();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => answers.has(2)).toBe(true);
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(panel.elements()).toHaveLength(0);

    answers.get(2)?.([{ table: 'balances', count: 2, currencies: [] }]);
    await expect.element(panel.getByRole('button', { name: '2 balances' })).toBeVisible();
  });

  it('a panel whose relations take longer than 300 ms opens without them', async () => {
    const waiting = { title: 'Thing Details', relations: () => new Promise<Relation[]>(() => {}) };
    const screen = await render(
      <DataPage config={testConfig({ list: listStub([row(1, 'Apple')]), columns, details: waiting })} />,
    );

    await screen.getByRole('cell', { name: 'Apple' }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel).toBeVisible();
    await expect.element(panel.getByRole('heading', { name: 'Related Records' })).toBeVisible();
  });

  it('a column can show something else in the panel than in its cell, or stay out of the panel for a row', async () => {
    const list = listStub([row(1, 'Apple'), row(2, 'Pear')]);
    const custom: Column<Row>[] = [
      { id: 'name', header: 'Name', kind: 'text', detail: (r) => `The ${r.name}` },
      { id: 'id', header: 'Number', kind: 'text', detail: (r) => (r.id === 2 ? null : `No. ${r.id}`) },
    ];
    const screen = await render(<DataPage config={testConfig({ list, columns: custom, details })} />);
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);

    await screen.getByRole('cell', { name: 'Apple' }).click();
    await expect.element(panel.getByText('The Apple')).toBeVisible();
    expect(terms()).toEqual([
      ['Name', 'The Apple'],
      ['Number', 'No. 1'],
    ]);
    await screen.getByRole('cell', { name: 'Pear' }).click();
    await expect.element(panel.getByText('The Pear')).toBeVisible();
    expect(terms()).toEqual([['Name', 'The Pear']]);
  });

  it('the value of a long text column that does not fit stands under its name; the same text of a text column is cut on one line', async () => {
    const long = 'Raiffeisen Bank Aval - Main Savings Account For Every Long Journey Across The Whole Country';
    const list = listStub([row(1, long)]);
    const custom: Column<Row>[] = [
      { id: 'name', header: 'Name', kind: 'longText' },
      { id: 'id', header: 'Number', kind: 'text', detail: () => long },
    ];
    const screen = await render(<DataPage config={testConfig({ list, columns: custom, details })} />);

    await screen.getByRole('row').nth(1).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    const line = (label: string) => panel.getByText(label, { exact: true }).element().nextElementSibling as HTMLElement;
    await expect.poll(() => line('Name').getAttribute('aria-hidden')).toBe('true');
    expect(line('Number').hasAttribute('aria-hidden')).toBe(false);
    const name = panel.getByText('Name', { exact: true }).element().getBoundingClientRect();
    expect((line('Name').nextElementSibling as HTMLElement).getBoundingClientRect().left).toBe(name.left);
  });

  it('an empty value is a faint long dash, and a color has its code after the swatch', async () => {
    type Thing = Row & { note: string | null; color: string };
    const things: Thing[] = [{ id: 1, name: 'Apple', note: null, color: '#16a34a' }];
    const custom = [
      { id: 'name', header: 'Name', kind: 'text' },
      { id: 'note', header: 'Note', kind: 'text' },
      { id: 'blank', header: 'Blank', kind: 'text', detail: () => '' },
      { id: 'color', header: 'Color', kind: 'color' },
    ] as Column<Row>[];
    const list = listStub(things);
    const screen = await render(<DataPage config={testConfig({ list, columns: custom, details })} />);
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });

    await screen.getByRole('cell', { name: 'Apple' }).click();
    await expect.element(panel.getByText('#16a34a')).toBeVisible();
    const value = (label: string) => panel.getByText(label, { exact: true }).element().nextElementSibling!;
    expect([value('Note').textContent, value('Blank').textContent]).toEqual(['\u2014', '\u2014']);
    expect(getComputedStyle(value('Note').firstElementChild!.firstElementChild!).color).toBe('rgb(136, 144, 156)');
    expect(value('Color').querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('#16a34a');
    // The code of a color is written as in the Add / Edit dialog.
    const code = getComputedStyle(panel.getByText('#16a34a').element());
    expect([code.fontFamily.includes('Mono'), code.color]).toEqual([true, 'rgb(75, 85, 99)']);
  });

  it('every page has the panel, titled by its record name, without Related Records when nothing can point at its records', async () => {
    const screen = await render(<DataPage config={testConfig({ list: listStub([row(1, 'Apple')]) })} />);

    await screen.getByRole('cell', { name: 'Apple' }).click();

    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel.getByText('Apple')).toBeVisible();
    expect(panel.getByRole('region', { name: 'Related Records' }).elements()).toHaveLength(0);
  });

  it('Enter on a focused row opens the panel, and a double-click opens no dialog', async () => {
    const screen = await render(<DataPage config={testConfig({ list: listStub([row(1, 'Apple')]) })} />);
    await expect.element(screen.getByRole('cell', { name: 'Apple' })).toBeVisible();

    (screen.getByRole('row').nth(1).element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Close' }).click();

    await screen.getByRole('cell', { name: 'Apple' }).dblClick();
    await expect.element(panel).toBeVisible();
    expect(screen.getByRole('dialog').elements()).toHaveLength(0);
  });

  it('with the panel open, Right and Left open the next and the previous page with the details of its first record, and stop at the ends', async () => {
    const all = Array.from({ length: 25 }, (_, index) => row(index + 1, `Thing ${index + 1}`));
    const list = vi.fn((request: object) => {
      const { page: asked = 1, size = 10 } = request as { page?: number; size?: number };
      return Promise.resolve({ items: all.slice((asked - 1) * size, asked * size), total: all.length });
    });
    const screen = await render(<DataPage config={testConfig({ list })} />);
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    const shown = () => panel.element().querySelector('dd')?.textContent;

    // Without the panel the arrows change nothing.
    await expect.element(screen.getByRole('cell', { name: 'Thing 3', exact: true })).toBeVisible();
    await userEvent.keyboard('{ArrowRight}');
    await screen.getByRole('cell', { name: 'Thing 3', exact: true }).click();
    expect(shown()).toBe('Thing 3');

    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(shown).toBe('Thing 11');
    await expect.element(screen.getByRole('cell', { name: 'Thing 11', exact: true })).toBeVisible();
    await expect.poll(() => document.activeElement).toBe(screen.getByRole('row').nth(1).element());
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(shown).toBe('Thing 21');
    // The last page: nothing more to open.
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.keyboard('{ArrowLeft}');
    await expect.poll(shown).toBe('Thing 11');
    await userEvent.keyboard('{ArrowLeft}');
    await expect.poll(shown).toBe('Thing 1');
    await userEvent.keyboard('{ArrowLeft}');
    expect(shown()).toBe('Thing 1');
    expect(list.mock.calls.map(([request]) => (request as { page: number }).page)).toEqual([1, 2, 3, 2, 1]);
  });

  it('a panel closed while the next page loads stays closed', async () => {
    const all = Array.from({ length: 25 }, (_, index) => row(index + 1, `Thing ${index + 1}`));
    let release = () => {};
    const list = vi.fn((request: object) => {
      const { page: asked = 1, size = 10 } = request as { page?: number; size?: number };
      const answer = { items: all.slice((asked - 1) * size, asked * size), total: all.length };
      if (asked === 1) return Promise.resolve(answer);
      return new Promise<typeof answer>((resolve) => (release = () => resolve(answer)));
    });
    const screen = await render(<DataPage config={testConfig({ list })} />);
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await screen.getByRole('cell', { name: 'Thing 3', exact: true }).click();
    await expect.element(panel).toBeVisible();

    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => list.mock.calls.length).toBe(2);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => panel.elements()).toHaveLength(0);
    release();

    await expect.element(screen.getByRole('cell', { name: 'Thing 11', exact: true })).toBeVisible();
    expect(panel.elements()).toHaveLength(0);
  });

  it('the pagination row moves left of the open panel, and back when it closes', async () => {
    const screen = await render(<DataPage config={testConfig({ list: listStub([row(1, 'Apple')], 25) })} />);
    const lastPage = () => screen.getByRole('button', { name: 'Last page' }).element().getBoundingClientRect().right;
    await expect.element(screen.getByRole('cell', { name: 'Apple' })).toBeVisible();
    const before = lastPage();

    await screen.getByRole('cell', { name: 'Apple' }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel).toBeVisible();
    expect(lastPage()).toBeLessThanOrEqual(panel.element().getBoundingClientRect().left);

    await panel.getByRole('button', { name: 'Close' }).click();
    expect(lastPage()).toBe(before);
  });

  it('an amount and its currency are the original ones in the panel, under their own names, whatever the table shows', async () => {
    type Money = Row & { amount: number | null; currency: string; original_amount: number; original_currency: string };
    const money: Money[] = [
      { id: 1, name: 'Lunch', amount: 6.5, currency: 'EUR', original_amount: 300, original_currency: 'UAH' },
    ];
    const moneyColumns = [
      { id: 'name', header: 'Name', kind: 'text' },
      {
        id: 'amount',
        header: 'Amount',
        kind: 'amount',
        original: { id: 'original_amount', header: 'Original Amount' },
      },
      {
        id: 'currency',
        header: 'Currency',
        shortHeader: 'Ccy',
        kind: 'text',
        original: { id: 'original_currency', header: 'Original Currency' },
      },
    ] as Column<Row>[];
    const config = testConfig({ list: listStub(money), columns: moneyColumns });
    const screen = await render(<DataPage config={config} scope={scope} />);
    await expect.element(screen.getByRole('cell', { name: '6.50' })).toBeVisible();

    await screen.getByRole('cell', { name: 'Lunch' }).click();

    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel.getByText('UAH')).toBeVisible();
    expect(
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
    ).toEqual([
      ['Name', 'Lunch'],
      ['Original Amount', '300.00'],
      ['Original Currency', 'UAH'],
    ]);
    // A number is in the font of the table; a text is not.
    const font = (text: string) => getComputedStyle(panel.getByText(text).element()).fontFamily;
    expect([font('300.00'), font('300.00') === font('UAH')]).toEqual([
      getComputedStyle(screen.getByRole('cell', { name: '6.50' }).element()).fontFamily,
      false,
    ]);
  });

  it('the values are in the order of the dialog fields, then the columns without a field, and a value the dialog hides for the record is left out', async () => {
    type Thing = Row & { kind: string; code: string; note: string };
    type ThingValues = { name: string; code: string; kind: string };
    const things: Thing[] = [
      { id: 1, name: 'Apple', kind: 'fruit', code: 'A1', note: 'n1' },
      { id: 2, name: 'Rock', kind: 'stone', code: 'R1', note: 'n2' },
    ];
    const text = (id: string, header: string) => ({ id, header, kind: 'text' }) as Column<Row>;
    const field = (id: string, shown: (values: ThingValues) => boolean = () => true) => ({
      id,
      label: id,
      defaultValue: '',
      render: (control: { values: ThingValues }) => shown(control.values) && <span>{id}</span>,
    });
    const config = testConfig({
      list: listStub(things),
      columns: [text('note', 'Note'), text('code', 'Code'), text('kind', 'Kind'), text('name', 'Name')],
      // Only a fruit has a code.
      fields: [field('kind'), field('name'), field('code', (values) => values.kind === 'fruit')] as never,
    });
    const screen = await render(<DataPage config={config} />);
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    const names = () => [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);

    await screen.getByRole('cell', { name: 'Apple' }).click();
    expect(names()).toEqual(['Kind', 'Name', 'Code', 'Note']);
    await panel.getByRole('button', { name: 'Close' }).click();
    await screen.getByRole('cell', { name: 'Rock' }).click();
    expect(names()).toEqual(['Kind', 'Name', 'Note']);
  });

  it('Edit in the panel opens the Edit dialog; after the save the panel shows the row and its relations again, and Delete in the panel deletes the row, which closes it', async () => {
    const list = listStub([row(1, 'Apple')]);
    relations.mockClear();
    const screen = await render(<DataPage config={testConfig({ list, columns, details })} />);
    await screen.getByRole('cell', { name: 'Apple' }).click();
    const panel = screen.getByRole('complementary', { name: 'Thing Details' });
    await expect.element(panel.getByRole('button', { name: '13 balances (UAH, USD)' })).toBeVisible();

    await panel.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Thing' });
    await expect.element(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Apple');
    list.mockImplementation(() => Promise.resolve({ items: [row(1, 'Edited')], total: 1 }));
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(panel.getByText('Edited')).toBeVisible();
    await expect.poll(() => relations.mock.calls.length).toBe(2);

    list.mockImplementation(() => Promise.resolve({ items: [], total: 0 }));
    // Delete in the panel asks first, by the name of the row; the deleted row takes the panel with it.
    await panel.getByRole('button', { name: 'Delete' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect.element(confirm.getByText('Edited')).toBeVisible();
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await expect.element(panel).not.toBeInTheDocument();
  });

  it('a relation link asks the app for the page of the records, filtered by the row', async () => {
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <DataPage config={testConfig({ list: listStub([row(1, 'Apple')]), columns, details })} />
      </PageLinksContext>,
    );
    await screen.getByRole('cell', { name: 'Apple' }).click();
    await screen.getByRole('button', { name: '13 balances (UAH, USD)' }).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/balances', filters: { account_id: ['1'] } }]]);
  });

  it('opens with the filters of the link that opened it, and the filter panel open', async () => {
    const list = listStub([row(1, 'Apple')]);
    const screen = await render(
      <PageLinksContext value={{ open: vi.fn(), filters: { kind: 'fruit' } }}>
        <DataPage
          config={testConfig({ list, filters: { defaults: { kind: 'all' }, render: () => <p>Kind filter</p> } })}
        />
      </PageLinksContext>,
    );
    await expect.element(screen.getByText('Apple')).toBeVisible();
    expect(list.mock.calls[0]?.[0]).toMatchObject({ kind: 'fruit' });
    await expect.element(screen.getByText('Kind filter')).toBeVisible();
  });

  it('shows the Back button of the link that opened it, and tells the app of every write', async () => {
    const onBack = vi.fn();
    const onWrite = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open: vi.fn(), back: { label: 'Back to Accounts', onBack }, onWrite }}>
        <DataPage config={testConfig({ list: listStub([row(1, 'Apple')]) })} />
      </PageLinksContext>,
    );
    await screen.getByRole('button', { name: 'Back to Accounts' }).click();
    expect(onBack).toHaveBeenCalledTimes(1);

    await screen.getByRole('button', { name: 'Edit' }).click();
    await screen.getByRole('dialog', { name: 'Edit Thing' }).getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => onWrite.mock.calls.length).toBe(1);
  });
});
