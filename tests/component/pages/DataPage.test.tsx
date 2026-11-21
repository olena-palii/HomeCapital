import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { ImportResult } from '@services';
import { TextInput } from '../../../src/components/base';
import { installFakeApi } from '../fake-api';
import { DataPage } from '../../../src/pages/data/DataPage';
import type { Column } from '../../../src/components/data';
import type { DataPageConfig, DataScope, ListPage } from '../../../src/pages/data/useDataPage';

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
    await screen.getByRole('button', { name: 'Delete' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await expect.element(confirm).not.toBeInTheDocument();
    expect(batchDelete).toHaveBeenCalledWith({ ...matching, excludeIds: [] });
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
    await screen.getByRole('button', { name: 'All columns' }).click();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Original Name' })).toBeChecked();
  });
});

describe('DataPage total', () => {
  it('with total, the block between the title and the toolbar shows the label, the summary with the symbol of the scope currency, and the count', async () => {
    const list = summaryList({ totalAmount: 1234.5, unconverted: 0, total: 7 });

    const screen = await render(
      <DataPage config={testConfig({ list, total: { label: 'Total things' } })} scope={scope} />,
    );

    await expect.element(screen.getByText('1,234.50 €')).toBeVisible();
    await expect.element(screen.getByText('7 matching records')).toBeVisible();
    const label = screen.getByText('Total things').element().getBoundingClientRect();
    const title = screen.getByRole('heading', { level: 1 }).element().getBoundingClientRect();
    const search = screen.getByRole('textbox', { name: 'Search' }).element().getBoundingClientRect();
    expect(label.top).toBeGreaterThan(title.bottom);
    expect(label.bottom).toBeLessThan(search.top);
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
    for (const name of ['Filters', 'All columns'])
      await expect.element(screen.getByRole('button', { name })).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeVisible();
    // Hidden elements are out of the accessibility tree, so they are found by their text and tag.
    for (const hidden of [
      screen.getByText('Total things').element(),
      screen.getByText('No data found').element(),
      document.querySelector('table')!,
    ])
      expect(getComputedStyle(hidden).visibility).toBe('hidden');
    const spinner = screen.getByRole('status', { name: 'Loading' }).first();
    await expect.element(spinner).toBeVisible();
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
    await expect.element(screen.getByText('7 matching records')).toBeVisible();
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
    await screen.getByRole('button', { name: 'Delete' }).click();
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
    await screen.getByRole('button', { name: 'Delete' }).click();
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
  it('the import wizard names its fields by import.labels, falling back to the dialog labels', async () => {
    const screen = await render(<DataPage config={sizedConfig({ labels: { size: 'Size Code' } })} />);

    const wizard = await openWizard(screen, 'Name,Size Code\nApple,L\n');

    await expect.element(wizard.getByRole('combobox', { name: 'Field for Name' })).toHaveTextContent('Name *');
    await expect.element(wizard.getByRole('combobox', { name: 'Field for Size Code' })).toHaveTextContent('Size Code');
  });

  it("a file with an alias header and no column of the field's name is mapped to that field in the wizard", async () => {
    const screen = await render(<DataPage config={sizedConfig({ aliases: { size: ['Dimension'] } })} />);

    const wizard = await openWizard(screen, 'Name,Dimension\nApple,L\n');

    await expect.element(wizard.getByRole('combobox', { name: 'Field for Dimension' })).toHaveTextContent('Size');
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
    await wizard.getByRole('button', { name: 'Download Duplicates' }).click();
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
      await screen.getByRole('button', { name: 'All columns' }).click();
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
