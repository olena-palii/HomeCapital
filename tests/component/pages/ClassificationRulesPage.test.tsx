import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { ClassificationRulesPage } from '../../../src/pages/ClassificationRulesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type RuleRow = Awaited<ReturnType<Api['rules']['list']>>['items'][number];
type FieldInfo = Awaited<ReturnType<Api['rules']['conditionFields']>>[number];

const text = ['is', 'is not', 'contains', 'does not contain', 'is one of', 'is empty'] as FieldInfo['operators'];

/** The fields of a condition as `rules.conditionFields` answers them, sorted by name. */
const fields: FieldInfo[] = [
  {
    value: 'amount',
    label: 'Amount',
    kind: 'number',
    operators: ['equals', 'greater than', 'less than', 'between', 'is empty'],
  },
  { value: 'date', label: 'Date', kind: 'date', operators: ['before', 'after', 'between'] },
  { value: 'description', label: 'Description', kind: 'text', operators: text },
  { value: 'institution', label: 'Institution', kind: 'choice', operators: ['is one of', 'is not one of'] },
];

/** A result of a stored rule: an expense or another table, or Ignore. */
const result = (
  kind: 'expenses' | 'incomes' | 'ignore',
  label: string,
  values: Partial<RuleRow['results'][number]> = {},
): RuleRow['results'][number] => ({
  action: kind === 'ignore' ? 'ignore' : 'create',
  table: kind === 'ignore' ? null : kind,
  category_id: null,
  income_category_id: null,
  tax_type: null,
  tax_base: null,
  commission_type: null,
  label,
  key: label,
  ...values,
});

/** A stored rule: by default `Silpo groceries`, description contains `silpo`, Expense of Groceries, Sure. */
const rule = (id: number, values: Partial<RuleRow> = {}): RuleRow => ({
  id,
  created_at: 0,
  updated_at: null,
  origin: 'manual',
  name: 'Silpo groceries',
  enabled: true,
  level: 'sure',
  priority: 0,
  conditions: [{ field: 'description', operator: 'contains', values: ['silpo'] }],
  results: [result('expenses', 'Expense · Groceries', { category_id: 1 })],
  result: 'Expense · Groceries',
  condition_values: 'silpo',
  pending: 4,
  conflicts: 1,
  ...values,
});

const silpo = rule(1, {
  conditions: [
    { field: 'description', operator: 'contains', values: ['SILPO'] },
    { field: 'institution', operator: 'is one of', values: [1] },
  ],
});
const zero = rule(2, {
  name: 'Zero amount',
  enabled: false,
  level: 'suggestion',
  priority: 100,
  conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
  results: [result('ignore', 'Ignore')],
  result: 'Ignore',
  pending: 0,
  conflicts: 0,
});

/** A `rules.list` that answers these rows. */
const listOf = (items: RuleRow[]) =>
  vi.fn<Api['rules']['list']>(() => Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }));

/** Sets `window.api` with the lists of the page and these stubs of `rules`. */
const installApi = (stubs: ApiStubs['rules'] = {}) =>
  installFakeApi({
    rules: { list: listOf([silpo, zero]), conditionFields: () => Promise.resolve(fields), ...stubs },
    institutions: {
      choices: () =>
        Promise.resolve([
          { id: 1, name: 'Monobank', kind: 'bank', code: null, created_at: 0, updated_at: null, origin: 'manual' },
        ]),
    },
    accounts: { choices: () => Promise.resolve([]) },
    currencies: {
      list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }) as never,
      defaultCodes: () => Promise.resolve([]),
    },
    categories: {
      choices: () =>
        Promise.resolve([
          {
            id: 1,
            name: 'Groceries',
            mandatory: true,
            regular: true,
            color: '#000000',
            icon: 'tag',
            created_at: 0,
            updated_at: null,
            origin: 'manual',
          },
        ]) as never,
    },
    incomeCategories: { choices: () => Promise.resolve([{ id: 3, name: 'Salary' }]) as never },
  });

/** The text of the cells of the table, row by row. */
const cells = (table: Locator) =>
  [...table.element().querySelectorAll('tbody tr')]
    .map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent ?? '').filter((cell) => cell !== ''))
    .filter((row) => row.length > 0);

/** Picks an option of a dropdown; the list opens outside the dialog. */
async function choose(scope: Locator, dropdown: string, option: string) {
  await scope.getByRole('combobox', { name: dropdown }).click();
  await browser.getByRole('option', { name: option, exact: true }).click();
}

/** The names of the options of the open list. */
const options = () =>
  browser
    .getByRole('option')
    .elements()
    .map((option) => option.textContent);

/** Opens Add Rule. */
async function openAdd() {
  const screen = await render(<ClassificationRulesPage />);
  await expect.element(screen.getByText('Silpo groceries')).toBeVisible();
  await screen.getByRole('button', { name: 'Add' }).click();
  return { screen, dialog: screen.getByRole('dialog', { name: 'Add Rule' }) };
}

describe('Classification Rules page', () => {
  it('the table lists the rules with Name, Enabled, Priority, Result, Level, Pending, and Conflicts, and a click on a row opens nothing', async () => {
    installApi();
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Silpo groceries')).toBeVisible();

    const headers = [...table.element().querySelectorAll('thead th')].map((cell) => cell.textContent).filter(Boolean);
    expect(headers).toEqual(['Name', 'Enabled', 'Priority', 'Result', 'Level', 'Pending', 'Conflicts']);
    expect(cells(table)).toEqual([
      ['Silpo groceries', '0', 'Expense · Groceries', 'Sure', '4', '1'],
      ['Zero amount', '100', 'Ignore', 'Suggestion', '0', '0'],
    ]);

    await table.getByText('Silpo groceries').click();
    await expect.element(screen.getByRole('complementary')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  });

  it('the filters Result, Level, and Enabled and the search are sent to list', async () => {
    const list = listOf([silpo, zero]);
    installApi({ list });
    const screen = await render(<ClassificationRulesPage />);
    await expect.element(screen.getByText('Silpo groceries')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Enabled' }).getByRole('radio', { name: 'Disabled' }).click();
    await screen.getByRole('group', { name: 'Result' }).getByRole('button').click();
    await browser.getByRole('menuitemcheckbox', { name: 'Ignore' }).click();
    await userEvent.keyboard('{Escape}');
    await screen.getByRole('group', { name: 'Level' }).getByRole('button').click();
    await browser.getByRole('menuitemcheckbox', { name: 'Sure' }).click();
    await userEvent.keyboard('{Escape}');
    await screen.getByRole('textbox', { name: 'Search' }).fill('silpo');

    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ result: ['ignore'], level: ['sure'], enabled: 'no', search: 'silpo' });
  });

  it('Add starts with one condition, offers the fields sorted by name, the operators of the chosen field, and the value input of the operator', async () => {
    installApi();
    const { dialog } = await openAdd();

    expect(dialog.getByRole('group', { name: /^Condition/ }).elements()).toHaveLength(1);
    const card = dialog.getByRole('group', { name: 'Condition 1' });
    await card.getByRole('combobox', { name: 'Field' }).click();
    expect(options()).toEqual(['Amount', 'Date', 'Description', 'Institution']);
    await browser.getByRole('option', { name: 'Amount', exact: true }).click();

    await card.getByRole('combobox', { name: 'Operator' }).click();
    expect(options()).toEqual(['equals', 'greater than', 'less than', 'between', 'is empty']);
    await browser.getByRole('option', { name: 'between', exact: true }).click();
    await expect.element(card.getByRole('textbox', { name: 'Minimum' })).toBeVisible();
    await expect.element(card.getByRole('textbox', { name: 'Maximum' })).toBeVisible();

    await choose(card, 'Operator', 'is empty');
    expect(card.getByRole('textbox').elements()).toHaveLength(0);

    await choose(card, 'Field', 'Description');
    await choose(card, 'Operator', 'is one of');
    await expect.element(card.getByRole('textbox', { name: 'Add value' })).toBeVisible();
  });

  it('Add condition adds a card Condition 2, and the only card has no remove button', async () => {
    installApi();
    const { dialog } = await openAdd();
    await expect.element(dialog.getByRole('button', { name: 'Remove condition 1' })).not.toBeInTheDocument();

    await dialog.getByRole('button', { name: 'Add condition' }).click();

    await expect.element(dialog.getByRole('group', { name: 'Condition 2' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Remove condition 1' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Remove condition 2' }).click();
    await expect.element(dialog.getByRole('group', { name: 'Condition 2' })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('button', { name: 'Remove condition 1' })).not.toBeInTheDocument();
  });

  it('the dialog shows the values of the chosen result, and none for Ignore', async () => {
    installApi();
    const { dialog } = await openAdd();
    const shown = () =>
      ['Category *', 'Income Category *', 'Tax Type', 'Tax Base', 'Commission Type'].filter(
        (name) => dialog.getByRole('combobox', { name }).elements().length > 0,
      );

    expect(shown()).toEqual(['Category *']);
    await choose(dialog, 'Result *', 'Income');
    expect(shown()).toEqual(['Income Category *']);
    await choose(dialog, 'Result *', 'Tax');
    expect(shown()).toEqual(['Tax Type', 'Tax Base']);
    await choose(dialog, 'Result *', 'Commission');
    expect(shown()).toEqual(['Commission Type']);
    await choose(dialog, 'Result *', 'Dividend');
    expect(shown()).toEqual([]);
    await choose(dialog, 'Result *', 'Ignore');
    expect(shown()).toEqual([]);
  });

  it('Save sends the name, enabled, the conditions, the result, and the level, and shows no toast', async () => {
    const create = vi.fn<Api['rules']['create']>(() => Promise.resolve({ ok: true, data: silpo }));
    installApi({ create });
    const { screen, dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Big at Monobank');
    await dialog.getByRole('switch', { name: 'Enabled' }).click();
    const first = dialog.getByRole('group', { name: 'Condition 1' });
    await choose(first, 'Field', 'Amount');
    await choose(first, 'Operator', 'less than');
    await first.getByRole('textbox', { name: 'Value' }).fill('-100');
    await dialog.getByRole('button', { name: 'Add condition' }).click();
    const second = dialog.getByRole('group', { name: 'Condition 2' });
    await choose(second, 'Field', 'Institution');
    await second.getByRole('button', { name: /Choose institution/ }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Monobank' }).click();
    await userEvent.keyboard('{Escape}');
    await choose(dialog, 'Category *', 'Groceries');
    await dialog.getByRole('radio', { name: 'Sure' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      name: 'Big at Monobank',
      enabled: false,
      conditions: [
        { field: 'amount', operator: 'less than', values: [-100] },
        { field: 'institution', operator: 'is one of', values: [1] },
      ],
      results: [{ action: 'create', table: 'expenses', category_id: 1 }],
      level: 'sure',
      priority: 0,
    });
    await expect.element(screen.getByRole('status')).not.toBeInTheDocument();
  });

  it('the dialog has Priority beside Enabled, 0 for a new rule, and Save sends it, a negative one too', async () => {
    const create = vi.fn<Api['rules']['create']>(() => Promise.resolve({ ok: true, data: silpo }));
    installApi({ create });
    const { dialog } = await openAdd();

    const priority = dialog.getByRole('textbox', { name: 'Priority' });
    await expect.element(priority).toHaveValue('0');
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('General');
    await dialog.getByRole('group', { name: 'Condition 1' }).getByRole('textbox', { name: 'Value' }).fill('card');
    await choose(dialog, 'Category *', 'Groceries');
    await priority.fill('-10');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: 'General', priority: -10 }));
  });

  it('a Priority that is no number, as a lone minus, is sent as typed for the service to answer, never as NaN', async () => {
    const create = vi.fn<Api['rules']['create']>(() =>
      Promise.resolve({
        ok: false,
        issues: [{ field: 'priority', message: 'Invalid priority: -. Expected format: number' }],
      }),
    );
    installApi({ create });
    const { dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('General');
    await dialog.getByRole('group', { name: 'Condition 1' }).getByRole('textbox', { name: 'Value' }).fill('card');
    await choose(dialog, 'Category *', 'Groceries');
    await dialog.getByRole('textbox', { name: 'Priority' }).fill('-');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog.getByText('Invalid priority: -. Expected format: number')).toBeVisible();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ priority: '-' }));
  });

  it('the column Priority shows the priority of each rule and sorts by it', async () => {
    const list = listOf([silpo, zero]);
    installApi({ list });
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Silpo groceries')).toBeVisible();

    await table.getByRole('columnheader', { name: 'Priority' }).getByRole('button').click();

    await expect
      .element(table.getByRole('columnheader', { name: 'Priority' }))
      .toHaveAttribute('aria-sort', 'ascending');
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'priority', sortOrder: 'asc' }));
  });

  it('Save sends the values of a number operator as numbers and of a text operator as text, on any field', async () => {
    const create = vi.fn<Api['rules']['create']>(() => Promise.resolve({ ok: true, data: silpo }));
    const shared = ['contains', 'ends with', 'equals', 'between'] as FieldInfo['operators'];
    installApi({
      create,
      conditionFields: () =>
        Promise.resolve([
          { value: 'amount', label: 'Amount', kind: 'number', operators: shared },
          { value: 'bank_category', label: 'Bank Category', kind: 'text', operators: shared },
          { value: 'description', label: 'Description', kind: 'text', operators: shared },
        ]),
    });
    const { dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('MCC groceries');
    const first = dialog.getByRole('group', { name: 'Condition 1' });
    await choose(first, 'Field', 'Bank Category');
    await choose(first, 'Operator', 'between');
    await first.getByRole('textbox', { name: 'Minimum' }).fill('3000');
    await first.getByRole('textbox', { name: 'Maximum' }).fill('3299');
    await dialog.getByRole('button', { name: 'Add condition' }).click();
    const second = dialog.getByRole('group', { name: 'Condition 2' });
    await choose(second, 'Field', 'Amount');
    await choose(second, 'Operator', 'ends with');
    await second.getByRole('textbox', { name: 'Value' }).fill('.99');
    await choose(dialog, 'Category *', 'Groceries');
    await dialog.getByRole('button', { name: 'Save' }).click();

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        conditions: [
          { field: 'bank_category', operator: 'between', values: [3000, 3299] },
          { field: 'amount', operator: 'ends with', values: ['.99'] },
        ],
      }),
    );
  });

  it('Add result adds a card Result 2, the only card has no remove button, and Level is hidden with several results', async () => {
    installApi();
    const { dialog } = await openAdd();
    await expect.element(dialog.getByRole('button', { name: 'Remove result 1' })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('group', { name: 'Level' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Add result' }).click();

    await expect.element(dialog.getByRole('group', { name: 'Result 2' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Remove result 1' })).toBeVisible();
    await expect.element(dialog.getByRole('group', { name: 'Level' })).not.toBeInTheDocument();
    await dialog.getByRole('button', { name: 'Remove result 2' }).click();
    await expect.element(dialog.getByRole('group', { name: 'Result 2' })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('group', { name: 'Level' })).toBeVisible();
  });

  it('Save sends the results in their order, and a message of results is shown in a box under Results', async () => {
    const create = vi.fn<Api['rules']['create']>(() =>
      Promise.resolve({ ok: false, issues: [{ field: 'results', message: 'Result 2: Income category is required' }] }),
    );
    installApi({ create });
    const { dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Online store');
    await choose(dialog.getByRole('group', { name: 'Result 1' }), 'Category *', 'Groceries');
    await dialog.getByRole('button', { name: 'Add result' }).click();
    await choose(dialog.getByRole('group', { name: 'Result 2' }), 'Result *', 'Income');
    await dialog.getByRole('button', { name: 'Add result' }).click();
    await choose(dialog.getByRole('group', { name: 'Result 3' }), 'Result *', 'Ignore');
    await dialog.getByRole('button', { name: 'Save' }).click();

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        results: [
          { action: 'create', table: 'expenses', category_id: 1 },
          { action: 'create', table: 'incomes' },
          { action: 'ignore' },
        ],
      }),
    );
    const box = dialog.getByText('Result 2: Income category is required');
    await expect.element(box).toBeVisible();
    const heading = dialog.getByText('Results *').element().getBoundingClientRect();
    const card = dialog.getByRole('group', { name: 'Result 1' }).element().getBoundingClientRect();
    const message = box.element().getBoundingClientRect();
    expect(message.top).toBeGreaterThan(heading.bottom);
    expect(message.bottom).toBeLessThan(card.top);
  });

  it('a rule with several results shows 3 options and the level Choice, and the filter Level offers Choice', async () => {
    const store = rule(4, {
      name: 'Online store',
      level: 'choice',
      results: [
        result('expenses', 'Expense · Groceries', { category_id: 1 }),
        result('incomes', 'Income · Salary', { income_category_id: 3 }),
        result('ignore', 'Ignore'),
      ],
      result: '3 options',
    });
    const list = listOf([store]);
    installApi({ list });
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Online store')).toBeVisible();
    expect(cells(table)).toEqual([['Online store', '0', '3 options', 'Choice', '4', '1']]);

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Level' }).getByRole('button').click();
    await browser.getByRole('menuitemcheckbox', { name: 'Choice' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ level: ['choice'] });

    await table.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Rule' });
    await expect.element(dialog.getByRole('group', { name: 'Result 3' })).toBeVisible();
    await expect.element(dialog.getByRole('group', { name: 'Level' })).not.toBeInTheDocument();
  });

  it('a message of the service is shown under Name, and one of conditions in a box under Conditions', async () => {
    const create = vi.fn<Api['rules']['create']>(() =>
      Promise.resolve({
        ok: false,
        issues: [
          { field: 'name', message: 'Rule "Silpo groceries" already exists' },
          { field: 'conditions', message: 'Condition 1: Description takes text' },
        ],
      }),
    );
    installApi({ create });
    const { dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Silpo groceries');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog.getByText('Rule "Silpo groceries" already exists')).toBeVisible();
    const box = dialog.getByText('Condition 1: Description takes text');
    await expect.element(box).toBeVisible();
    const heading = dialog.getByText('Conditions *').element().getBoundingClientRect();
    const card = dialog.getByRole('group', { name: 'Condition 1' }).element().getBoundingClientRect();
    const message = box.element().getBoundingClientRect();
    expect(message.top).toBeGreaterThan(heading.bottom);
    expect(message.bottom).toBeLessThan(card.top);
  });

  it('Edit opens a rule with its name and its conditions', async () => {
    const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: silpo }));
    installApi({ update });
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Silpo groceries')).toBeVisible();

    await table.getByRole('button', { name: 'Edit' }).first().click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Rule' });
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Silpo groceries');
    const first = dialog.getByRole('group', { name: 'Condition 1' });
    await expect.element(first.getByRole('combobox', { name: 'Field' })).toHaveTextContent('Description');
    await expect.element(first.getByRole('textbox', { name: 'Value' })).toHaveValue('SILPO');
    await expect
      .element(dialog.getByRole('group', { name: 'Condition 2' }).getByRole('combobox', { name: 'Field' }))
      .toHaveTextContent('Institution');
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ name: 'Silpo groceries', level: 'sure', priority: 0 }),
    );
  });

  it('Delete removes the selection after a confirmation, and the selection has no other action', async () => {
    const batchDelete = vi.fn<Api['rules']['batchDelete']>(() =>
      Promise.resolve({ ok: true, data: { deleted: 1, failed: 0, errors: [] } }),
    );
    installApi({ batchDelete });
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Silpo groceries')).toBeVisible();

    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(screen.getByRole('button', { name: 'Update' })).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Delete' }).first().click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    await expect.poll(() => batchDelete.mock.calls).toEqual([[[1]]]);
  });

  it('Import JSON reads a rules file and shows the rules that were not stored in an alert dialog, and Export JSON saves all the rules', async () => {
    const importFile = vi.fn<Api['rules']['importFile']>(() =>
      Promise.resolve({
        ok: true,
        data: {
          imported: 1,
          replaced: 0,
          duplicates: 0,
          failed: [{ place: 2, name: 'Pets', message: 'Category "Pets" is not found' }],
          existing: [],
        },
      }),
    );
    const exportFile = vi.fn<Api['rules']['exportFile']>(() => Promise.resolve({ ok: true, data: { saved: false } }));
    installApi({ importFile, exportFile });
    const screen = await render(<ClassificationRulesPage />);
    await expect.element(screen.getByText('Silpo groceries')).toBeVisible();
    const text = JSON.stringify([]);

    await userEvent.upload(
      screen.getByLabelText('Rules file'),
      new File([text], 'rules.json', { type: 'application/json' }),
    );

    const alert = screen.getByRole('dialog', { name: '1 rule was not imported' });
    await expect.element(alert.getByText('Rule 2 "Pets": Category "Pets" is not found')).toBeVisible();
    expect(importFile).toHaveBeenCalledWith(text);
    await alert.getByRole('button', { name: 'OK' }).click();
    await screen.getByRole('button', { name: 'Export JSON' }).click();
    expect(exportFile).toHaveBeenCalledWith();
  });

  it('Import JSON of a file with stored names asks first, naming them, and sends replace on Replace', async () => {
    const importFile = vi.fn<Api['rules']['importFile']>((_text, options) =>
      Promise.resolve({
        ok: true,
        data: options?.replace
          ? { imported: 0, replaced: 2, duplicates: 0, failed: [], existing: [] }
          : { imported: 0, replaced: 0, duplicates: 0, failed: [], existing: ['Silpo groceries', 'Zero amount'] },
      }),
    );
    installApi({ importFile });
    const screen = await render(<ClassificationRulesPage />);
    await expect.element(screen.getByText('Silpo groceries')).toBeVisible();
    const text = JSON.stringify([]);

    await userEvent.upload(
      screen.getByLabelText('Rules file'),
      new File([text], 'rules.json', { type: 'application/json' }),
    );

    const question = screen.getByRole('dialog', { name: 'Replace 2 rules?' });
    await expect.element(question.getByText('Silpo groceries, Zero amount')).toBeVisible();
    await question.getByRole('button', { name: 'Replace' }).click();
    await expect.element(question).not.toBeInTheDocument();
    expect(importFile.mock.calls).toEqual([[text], [text, { replace: true }]]);
  });

  it('a deleted institution named by two conditions shows Deleted once in each', async () => {
    const gone = rule(3, {
      name: 'Gone bank',
      conditions: [
        { field: 'institution', operator: 'is one of', values: [9] },
        { field: 'institution', operator: 'is not one of', values: [9] },
      ],
    });
    installApi({ list: listOf([gone]) });
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Gone bank')).toBeVisible();

    await table.getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Rule' });
    await expect.element(dialog.getByRole('group', { name: 'Condition 2' })).toBeVisible();
    await dialog
      .getByRole('group', { name: 'Condition 1' })
      .getByRole('button', { name: /Deleted/ })
      .click();
    expect(browser.getByRole('menuitemcheckbox', { name: 'Deleted' }).elements()).toHaveLength(1);
  });

  it('Add before the fields have loaded starts its condition with contains', async () => {
    let loaded: (fields: FieldInfo[]) => void = () => {};
    installApi({ conditionFields: () => new Promise<FieldInfo[]>((resolve) => (loaded = resolve)) });
    const { dialog } = await openAdd();

    loaded(fields);

    const card = dialog.getByRole('group', { name: 'Condition 1' });
    await expect.element(card.getByRole('combobox', { name: 'Field' })).toHaveTextContent('Description');
    await expect.element(card.getByRole('combobox', { name: 'Operator' })).toHaveTextContent('contains');
  });
});
