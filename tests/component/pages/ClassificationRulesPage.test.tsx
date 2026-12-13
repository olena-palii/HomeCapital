import { afterEach, describe, expect, it, vi } from 'vitest';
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
  transfer_type: null,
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
  kind: 'custom',
  exact_days: null,
  close_days: null,
  close_percent: null,
  kind_order: 5,
  conditions: [{ field: 'description', operator: 'contains', values: ['silpo'] }],
  results: [result('expenses', 'Expense · Groceries', { category_id: 1 })],
  result: 'Expense · Groceries',
  condition_values: 'silpo',
  vacation_category_ids: [],
  periods: [],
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
  // The tests of the details panel widen the window, so the table stays beside the panel.
  afterEach(async () => {
    await browser.viewport(414, 896);
  });

  it('the table lists the rules with Name, Enabled, Priority, Result, Level, Pending, and Conflicts', async () => {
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
  });

  it('a click on a row opens Rule Details with the values of the rule, its conditions as lines, and its results', async () => {
    const both = rule(3, {
      name: 'Card payment',
      level: 'choice',
      conditions: [
        { field: 'amount', operator: 'between', values: [-50, -40] },
        { field: 'description', operator: 'is one of', values: ['ATB', 'NOVUS'] },
        { field: 'institution', operator: 'is one of', values: [1, 9] },
        { field: 'description', operator: 'is empty', values: [] },
      ],
      results: [result('expenses', 'Expense · Groceries', { category_id: 1 }), result('ignore', 'Ignore')],
      result: '2 options',
    });
    await browser.viewport(1280, 800);
    installApi({ list: listOf([silpo, both]) });
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Silpo groceries')).toBeVisible();

    await table.getByText('Silpo groceries').click();
    const panel = screen.getByRole('complementary', { name: 'Rule Details' });
    await expect.element(panel).toBeVisible();
    expect(screen.getByRole('dialog').elements()).toHaveLength(0);
    const values = () =>
      [...panel.element().querySelectorAll('dl')[0].querySelectorAll('dt')].map((name) => [
        name.textContent,
        name.nextElementSibling?.textContent,
      ]);
    expect(values()).toEqual([
      ['Name', 'Silpo groceries'],
      ['Enabled', 'Yes'],
      ['Priority', '0'],
      ['Result', 'Expense · Groceries'],
      ['Level', 'Sure'],
      ['Pending', '4'],
      ['Conflicts', '1'],
    ]);
    const lines = (section: string) =>
      panel
        .getByRole('region', { name: section })
        .getByRole('listitem')
        .elements()
        .map((line) => line.textContent);
    expect(lines('Conditions')).toEqual(['Description contains "SILPO"', 'Institution is one of "Monobank"']);
    expect(lines('Results')).toEqual(['Expense · Groceries']);

    await table.getByText('Card payment').click();
    await expect.poll(() => lines('Results')).toEqual(['Expense · Groceries', 'Ignore']);
    expect(lines('Conditions')).toEqual([
      'Amount between -50 and -40',
      'Description is one of "ATB", "NOVUS"',
      'Institution is one of "Monobank", Deleted',
      'Description is empty',
    ]);
  });

  it('Rule Details has Edit, which opens the dialog of the rule, and Delete', async () => {
    installApi();
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Silpo groceries')).toBeVisible();
    await table.getByText('Silpo groceries').click();
    const panel = screen.getByRole('complementary', { name: 'Rule Details' });

    await expect.element(panel.getByRole('button', { name: 'Delete' })).toBeVisible();
    await panel.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Rule' });
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Silpo groceries');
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

  describe('built-in rules', () => {
    /** A built-in rule as `rules.list` answers it. */
    const builtIn = (id: number, values: Partial<RuleRow>): RuleRow =>
      rule(id, {
        level: 'match',
        priority: 80,
        conditions: [],
        results: [],
        condition_values: null,
        pending: 0,
        conflicts: 0,
        ...values,
      });
    const transfer = builtIn(11, {
      name: 'Opposite side of transfer',
      kind: 'transfer',
      result: 'Transfer to it',
      exact_days: 2,
      close_days: 10,
      close_percent: 3,
      kind_order: 1,
    });
    const commission = builtIn(13, {
      name: 'Commission of transaction',
      kind: 'commission',
      result: 'Commission linked',
      close_days: 0,
      close_percent: 10,
      kind_order: 3,
    });
    const tax = builtIn(14, {
      name: 'Tax withheld of income',
      kind: 'tax',
      result: 'Tax linked',
      exact_days: 0,
      close_days: 3,
      kind_order: 4,
    });

    /** Opens Edit of the built-in rule of this name. */
    async function openBuiltIn(name: string, stubs: ApiStubs['rules'] = {}) {
      installApi({ list: listOf([transfer, commission, tax, silpo]), ...stubs });
      const screen = await render(<ClassificationRulesPage />);
      const table = screen.getByRole('table', { name: 'Classification Rules' });
      await expect.element(table.getByText(name)).toBeVisible();
      await table.getByRole('row').filter({ hasText: name }).getByRole('button', { name: 'Edit' }).click();
      return { screen, dialog: screen.getByRole('dialog', { name }) };
    }

    it('a built-in rule has a lock icon named Built-in rule, and its selection offers no Delete', async () => {
      installApi({ list: listOf([transfer, silpo]) });
      const screen = await render(<ClassificationRulesPage />);
      const table = screen.getByRole('table', { name: 'Classification Rules' });
      await expect.element(table.getByText('Opposite side of transfer')).toBeVisible();

      const builtInRow = table.getByRole('row').filter({ hasText: 'Opposite side of transfer' });
      const ownRow = table.getByRole('row').filter({ hasText: 'Silpo groceries' });
      await expect.element(builtInRow.getByRole('img', { name: 'Built-in rule' })).toBeVisible();
      expect(ownRow.getByRole('img', { name: 'Built-in rule' }).elements()).toHaveLength(0);
      expect(builtInRow.getByRole('button', { name: 'Delete' }).elements()).toHaveLength(0);

      const deletes = () => screen.getByRole('button', { name: 'Delete' }).elements().length;
      expect(deletes()).toBe(1);
      await ownRow.getByRole('checkbox', { name: 'Select row' }).click();
      await expect.poll(deletes).toBe(2);
      await builtInRow.getByRole('checkbox', { name: 'Select row' }).click();
      await expect.poll(deletes).toBe(1);
    });

    it('Rule Details of a built-in rule shows its exact and its close match with their limits, its conditions, and no Delete', async () => {
      const withCondition = {
        ...transfer,
        conditions: [{ field: 'description', operator: 'contains', values: ['card'] }],
      };
      await browser.viewport(1280, 800);
      installApi({ list: listOf([withCondition as RuleRow, commission, tax, silpo]) });
      const screen = await render(<ClassificationRulesPage />);
      const table = screen.getByRole('table', { name: 'Classification Rules' });
      await expect.element(table.getByText('Opposite side of transfer')).toBeVisible();
      const panel = screen.getByRole('complementary', { name: 'Rule Details' });
      const lines = (section: string, card?: string) => {
        const region = panel.getByRole('region', { name: section });
        return (card ? region.getByRole('group', { name: card }) : region)
          .getByRole('listitem')
          .elements()
          .map((line) => line.textContent);
      };

      await table.getByText('Opposite side of transfer').click();
      await expect.element(panel.getByRole('button', { name: 'Edit' })).toBeVisible();
      expect(panel.getByRole('button', { name: 'Delete' }).elements()).toHaveLength(0);
      expect(panel.getByRole('region', { name: 'Results' }).elements()).toHaveLength(0);
      expect(lines('Conditions')).toEqual(['Description contains "card"']);
      const exact = panel.getByRole('region', { name: 'Matches' }).getByRole('group', { name: 'Exact match' });
      await expect.element(exact).toBeVisible();
      expect(exact.getByText('Sure').elements()).toHaveLength(0);
      expect(lines('Matches', 'Exact match')).toEqual([
        'Within 2 days',
        'Amount: the same, or the amount the other side names',
      ]);
      const close = panel.getByRole('region', { name: 'Matches' }).getByRole('group', { name: 'Close match' });
      expect(close.getByText('Suggestion').elements()).toHaveLength(0);
      expect(lines('Matches', 'Close match')).toEqual(['Within 10 days', 'Amount within 3 %']);

      await table.getByText('Commission of transaction').click();
      await expect
        .poll(() => lines('Matches', 'Exact match'))
        .toEqual(['Amount: the commission kept on the operation, of the same row of the statement or of the same day']);
      expect(lines('Matches', 'Close match')).toEqual(['Within 0 days', 'Not above 10 %']);
      await expect.element(panel.getByRole('region', { name: 'Conditions' }).getByText('No conditions')).toBeVisible();

      await table.getByText('Tax withheld of income').click();
      await expect.poll(() => lines('Matches', 'Exact match')).toEqual(['The same asset', 'Within 0 days']);
      expect(lines('Matches', 'Close match')).toEqual(['The same asset', 'Within 3 days']);
      await expect.element(exact.getByText('Sure')).toBeVisible();
      await expect.element(close.getByText('Suggestion')).toBeVisible();

      await panel.getByRole('button', { name: 'Edit' }).click();
      await expect.element(screen.getByRole('dialog', { name: 'Tax withheld of income' })).toBeVisible();
    });

    it('the page opens in the order of the service, the built-in rules first', async () => {
      const list = listOf([transfer, silpo]);
      installApi({ list });
      const screen = await render(<ClassificationRulesPage />);
      await expect.element(screen.getByText('Silpo groceries')).toBeVisible();

      expect(list.mock.calls[0][0]).not.toHaveProperty('sortBy');
    });

    it('the filter Type is sent to list', async () => {
      const list = listOf([transfer, silpo]);
      installApi({ list });
      const screen = await render(<ClassificationRulesPage />);
      await expect.element(screen.getByText('Silpo groceries')).toBeVisible();

      await screen.getByRole('button', { name: 'Filters' }).click();
      const type = screen.getByRole('group', { name: 'Type' });
      expect(
        type
          .getByRole('radio')
          .elements()
          .map((radio) => radio.textContent),
      ).toEqual(['All', 'Built-in', 'Custom']);
      await type.getByRole('radio', { name: 'Built-in' }).click();
      await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ kind: ['builtin'] });
      await type.getByRole('radio', { name: 'Custom' }).click();
      await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ kind: ['custom'] });
    });

    it('Edit of a built-in rule opens its dialog with Priority, Enabled, the fixed result, and the limits of its kind', async () => {
      const { dialog } = await openBuiltIn('Opposite side of transfer');

      await expect.element(dialog.getByRole('textbox', { name: 'Priority' })).toHaveValue('80');
      await expect.element(dialog.getByRole('switch', { name: 'Enabled' })).toBeChecked();
      expect(dialog.getByRole('textbox', { name: 'Name *' }).elements()).toHaveLength(0);
      await expect.element(dialog.getByText('Transfer to it')).toBeVisible();
      const exact = dialog.getByRole('group', { name: 'Exact match' });
      const close = dialog.getByRole('group', { name: 'Close match' });
      expect(exact.getByText('Sure').elements()).toHaveLength(0);
      await expect.element(exact.getByRole('textbox', { name: 'Within days' })).toHaveValue('2');
      await expect.element(exact.getByText('the same, or the amount the other side names')).toBeVisible();
      expect(close.getByText('Suggestion').elements()).toHaveLength(0);
      await expect.element(close.getByRole('textbox', { name: 'Within days' })).toHaveValue('10');
      await expect.element(close.getByRole('textbox', { name: 'Amount within' })).toHaveValue('3');
      await expect.element(dialog.getByText('Conditions (optional)')).toBeVisible();
      expect(dialog.getByRole('group', { name: /^Condition / }).elements()).toHaveLength(0);
    });

    it('the percent of a close match is shown with %', async () => {
      const { dialog } = await openBuiltIn('Opposite side of transfer');

      const close = dialog.getByRole('group', { name: 'Close match' });
      const box = close.getByRole('textbox', { name: 'Amount within' }).element().getBoundingClientRect();
      const percent = close.getByText('%', { exact: true });
      await expect.element(percent).toBeVisible();
      expect(percent.element().getBoundingClientRect().left).toBeGreaterThanOrEqual(box.right);
    });

    it('the dialog of Commission of transaction shows A close match needs a condition while it has none', async () => {
      const { dialog } = await openBuiltIn('Commission of transaction');

      const close = dialog.getByRole('group', { name: 'Close match' });
      await expect.element(close.getByRole('textbox', { name: 'Not above' })).toHaveValue('10');
      expect(dialog.getByRole('group', { name: 'Exact match' }).getByRole('textbox').elements()).toHaveLength(0);
      await expect.element(dialog.getByText('A close match needs a condition')).toBeVisible();

      await dialog.getByRole('button', { name: 'Add condition' }).click();

      await expect.element(dialog.getByText('A close match needs a condition')).not.toBeInTheDocument();
    });

    it('the dialog of Tax withheld of income shows Within days of both matches, no percent, and the line The same asset', async () => {
      const { dialog } = await openBuiltIn('Tax withheld of income');

      await expect
        .element(dialog.getByRole('group', { name: 'Exact match' }).getByRole('textbox', { name: 'Within days' }))
        .toHaveValue('0');
      await expect
        .element(dialog.getByRole('group', { name: 'Close match' }).getByRole('textbox', { name: 'Within days' }))
        .toHaveValue('3');
      expect(dialog.getByRole('textbox', { name: /Amount within|Not above/ }).elements()).toHaveLength(0);
      await expect.element(dialog.getByText('The same asset')).toBeVisible();
      await expect.element(dialog.getByRole('group', { name: 'Exact match' }).getByText('Sure')).toBeVisible();
      await expect.element(dialog.getByRole('group', { name: 'Close match' }).getByText('Suggestion')).toBeVisible();
    });

    it('Save of a built-in rule sends enabled, priority, the limits, and the conditions, and no name and no result', async () => {
      const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: transfer }));
      const { dialog } = await openBuiltIn('Opposite side of transfer', { update });

      await dialog.getByRole('switch', { name: 'Enabled' }).click();
      await dialog.getByRole('textbox', { name: 'Priority' }).fill('70');
      await dialog.getByRole('group', { name: 'Exact match' }).getByRole('textbox', { name: 'Within days' }).fill('1');
      await dialog.getByRole('group', { name: 'Close match' }).getByRole('textbox', { name: 'Within days' }).fill('5');
      await dialog.getByRole('textbox', { name: 'Amount within' }).fill('2');
      await dialog.getByRole('button', { name: 'Add condition' }).click();
      await dialog.getByRole('group', { name: 'Condition 1' }).getByRole('textbox', { name: 'Value' }).fill('Transfer');
      await dialog.getByRole('button', { name: 'Save' }).click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(update).toHaveBeenCalledWith(11, {
        enabled: false,
        priority: 70,
        exact_days: 1,
        close_days: 5,
        close_percent: 2,
        conditions: [{ field: 'description', operator: 'contains', values: ['Transfer'] }],
      });
    });

    it('a message of the service is shown under its limit', async () => {
      const update = vi.fn<Api['rules']['update']>(() =>
        Promise.resolve({
          ok: false,
          issues: [{ field: 'close_days', message: 'Close days cannot be below exact days' }],
        }),
      );
      const { dialog } = await openBuiltIn('Opposite side of transfer', { update });

      await dialog.getByRole('group', { name: 'Close match' }).getByRole('textbox', { name: 'Within days' }).fill('1');
      await dialog.getByRole('group', { name: 'Exact match' }).getByRole('textbox', { name: 'Within days' }).fill('5');
      await dialog.getByRole('button', { name: 'Save' }).click();

      const close = dialog.getByRole('group', { name: 'Close match' });
      await expect.element(close.getByText('Close days cannot be below exact days')).toBeVisible();
      const field = close.getByRole('textbox', { name: 'Within days' }).element().getBoundingClientRect();
      const message = close.getByText('Close days cannot be below exact days').element().getBoundingClientRect();
      expect(message.top).toBeGreaterThanOrEqual(field.bottom);
    });
  });

  describe('Vacations', () => {
    const july = { date_from: '2027-07-01', date_to: '2027-07-14' };
    const winter = { date_from: '2026-12-24', date_to: '2026-12-31' };
    const vacations = rule(16, {
      name: 'Vacations',
      kind: 'vacation',
      level: 'choice',
      kind_order: 6,
      conditions: [{ field: 'description', operator: 'does not contain', values: ['rent'] }],
      results: [result('expenses', 'Expense · Vacation', { category_id: 2 })],
      result: 'Expense · Vacation',
      condition_values: 'rent',
      vacation_category_ids: [1],
      periods: [july, winter],
      pending: 0,
      conflicts: 0,
    });
    const category = (id: number, name: string) => ({
      id,
      name,
      mandatory: true,
      regular: true,
      color: '#000000',
      icon: 'tag',
      created_at: 0,
      updated_at: null,
      origin: 'manual',
    });

    /** Renders the page with Vacations and the categories Groceries, Vacation, and Transport. */
    async function renderPage(stubs: ApiStubs['rules'] = {}) {
      installApi({ list: listOf([vacations, silpo]), ...stubs });
      window.api.categories.choices = () =>
        Promise.resolve([category(1, 'Groceries'), category(2, 'Vacation'), category(3, 'Transport')]) as never;
      const screen = await render(<ClassificationRulesPage />);
      const table = screen.getByRole('table', { name: 'Classification Rules' });
      await expect.element(table.getByText('Vacations')).toBeVisible();
      return { screen, table };
    }

    /** Opens Edit of Vacations. */
    async function openVacations(stubs: ApiStubs['rules'] = {}) {
      const { screen, table } = await renderPage(stubs);
      await table.getByRole('row').filter({ hasText: 'Vacations' }).getByRole('button', { name: 'Edit' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Vacations' });
      await expect.element(dialog).toBeVisible();
      return { screen, dialog };
    }

    /** The periods the dialog lists, in their order. */
    const periods = (dialog: Locator) =>
      dialog
        .getByRole('list', { name: 'Dates' })
        .getByRole('listitem')
        .elements()
        .map((item) => item.textContent);

    it('Edit of Vacations opens its dialog with Enabled, Result category, Categories, Dates, and Conditions, and no Priority and no matches', async () => {
      const { dialog } = await openVacations();

      await expect.element(dialog.getByRole('switch', { name: 'Enabled' })).toBeChecked();
      await expect.element(dialog.getByRole('combobox', { name: 'Result category' })).toHaveTextContent('Vacation');
      await expect
        .element(dialog.getByRole('group', { name: 'Categories' }).getByRole('button'))
        .toHaveTextContent('Groceries');
      await expect.element(dialog.getByRole('textbox', { name: 'First date' })).toHaveValue('');
      await expect.element(dialog.getByRole('textbox', { name: 'Last date' })).toHaveValue('');
      expect(periods(dialog)).toEqual(['2027-07-01 to 2027-07-14', '2026-12-24 to 2026-12-31']);
      await expect
        .element(dialog.getByRole('group', { name: 'Condition 1' }).getByRole('textbox', { name: 'Value' }))
        .toHaveValue('rent');
      await expect.element(dialog.getByText('Conditions (optional)')).toBeVisible();
      expect(dialog.getByRole('textbox', { name: 'Priority' }).elements()).toHaveLength(0);
      expect(dialog.getByRole('group', { name: /match/ }).elements()).toHaveLength(0);
    });

    it('Add puts a period above the ones added, the latest first, and remove takes one away', async () => {
      const { dialog } = await openVacations();
      const add = dialog.getByRole('button', { name: 'Add', exact: true });
      await expect.element(add).toBeDisabled();

      await dialog.getByRole('textbox', { name: 'First date' }).fill('2027-03-01');
      await dialog.getByRole('textbox', { name: 'Last date' }).fill('2027-03-09');
      await add.click();
      await dialog.getByRole('textbox', { name: 'First date' }).fill('2028-01-02');
      await dialog.getByRole('textbox', { name: 'Last date' }).fill('2028-01-05');
      await add.click();

      expect(periods(dialog)).toEqual([
        '2028-01-02 to 2028-01-05',
        '2027-07-01 to 2027-07-14',
        '2027-03-01 to 2027-03-09',
        '2026-12-24 to 2026-12-31',
      ]);
      await expect.element(dialog.getByRole('textbox', { name: 'First date' })).toHaveValue('');
      await dialog.getByRole('button', { name: 'Remove 2027-07-01 to 2027-07-14' }).click();
      expect(periods(dialog)).toEqual([
        '2028-01-02 to 2028-01-05',
        '2027-03-01 to 2027-03-09',
        '2026-12-24 to 2026-12-31',
      ]);
    });

    it('Result category offers No category, and Save then sends no category', async () => {
      const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: vacations }));
      const { dialog } = await openVacations({ update });

      await choose(dialog, 'Result category', 'No category');
      await dialog.getByRole('button', { name: 'Save' }).click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(update).toHaveBeenCalledWith(16, expect.objectContaining({ category_id: null }));
    });

    it('Save of Vacations sends enabled, category_id, category_ids, periods, and conditions', async () => {
      const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: vacations }));
      const { dialog } = await openVacations({ update });

      await dialog.getByRole('switch', { name: 'Enabled' }).click();
      await choose(dialog, 'Result category', 'Transport');
      await dialog.getByRole('group', { name: 'Categories' }).getByRole('button').click();
      await browser.getByRole('menuitemcheckbox', { name: 'Vacation' }).click();
      await userEvent.keyboard('{Escape}');
      await dialog.getByRole('button', { name: 'Remove 2026-12-24 to 2026-12-31' }).click();
      await dialog.getByRole('button', { name: 'Save' }).click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(update).toHaveBeenCalledWith(16, {
        enabled: false,
        category_id: 3,
        category_ids: [1, 2],
        periods: [july],
        conditions: [{ field: 'description', operator: 'does not contain', values: ['rent'] }],
      });
    });

    it('a message of the service is shown under its field', async () => {
      const update = vi.fn<Api['rules']['update']>(() =>
        Promise.resolve({
          ok: false,
          issues: [
            { field: 'category_id', message: 'Category not found' },
            { field: 'periods', message: 'The period is listed twice' },
          ],
        }),
      );
      const { dialog } = await openVacations({ update });

      await dialog.getByRole('button', { name: 'Save' }).click();

      await expect.element(dialog.getByText('Category not found')).toBeVisible();
      await expect.element(dialog.getByText('The period is listed twice')).toBeVisible();
      const below = (message: string, field: Locator) =>
        dialog.getByText(message).element().getBoundingClientRect().top >=
        field.element().getBoundingClientRect().bottom;
      expect(below('Category not found', dialog.getByRole('combobox', { name: 'Result category' }))).toBe(true);
      expect(below('The period is listed twice', dialog.getByRole('textbox', { name: 'First date' }))).toBe(true);
    });

    it('Rule Details of Vacations shows its result, its categories, its dates, and its conditions', async () => {
      await browser.viewport(1280, 800);
      const { screen, table } = await renderPage();
      const panel = screen.getByRole('complementary', { name: 'Rule Details' });
      const lines = (section: string) =>
        panel
          .getByRole('region', { name: section })
          .getByRole('listitem')
          .elements()
          .map((line) => line.textContent);

      await table.getByText('Vacations').click();
      await expect.element(panel.getByRole('button', { name: 'Edit' })).toBeVisible();

      expect(lines('Result')).toEqual(['Expense · Vacation']);
      expect(lines('Categories')).toEqual(['Groceries']);
      expect(lines('Dates')).toEqual(['2027-07-01 to 2027-07-14', '2026-12-24 to 2026-12-31']);
      expect(lines('Conditions')).toEqual(['Description does not contain "rent"']);
      expect(panel.getByRole('region', { name: 'Matches' }).elements()).toHaveLength(0);
      expect(panel.getByRole('button', { name: 'Delete' }).elements()).toHaveLength(0);
    });
  });

  it('the dialog of a rule of the user offers the result Transfer with its type, and Save sends it', async () => {
    const create = vi.fn<Api['rules']['create']>(() => Promise.resolve({ ok: true, data: silpo }));
    installApi({ create });
    const { dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Cash');
    await dialog.getByRole('group', { name: 'Condition 1' }).getByRole('textbox', { name: 'Value' }).fill('ATM');
    await choose(dialog, 'Result *', 'Transfer');
    await dialog.getByRole('combobox', { name: 'Transfer Type' }).click();
    expect(options()).toEqual(['Transfer', 'ATM']);
    await browser.getByRole('option', { name: 'ATM', exact: true }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ results: [{ action: 'create', table: 'transfers', transfer_type: 'atm' }] }),
    );
  });

  it('the dialog offers Investment and Crypto Investment as results, with no more fields, and Save sends them', async () => {
    const create = vi.fn<Api['rules']['create']>(() => Promise.resolve({ ok: true, data: silpo }));
    installApi({ create });
    const { dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Trades');
    await dialog.getByRole('group', { name: 'Condition 1' }).getByRole('textbox', { name: 'Value' }).fill('Buy');
    const results = [
      ['Result 1', 'Investment'],
      ['Result 2', 'Crypto Investment'],
    ] as const;
    for (const [name, result] of results) {
      if (name === 'Result 2') await dialog.getByRole('button', { name: 'Add result' }).click();
      const card = dialog.getByRole('group', { name });
      await card.getByRole('combobox', { name: 'Result *' }).click();
      await browser.getByRole('option', { name: result, exact: true }).click();
      await expect.element(card.getByRole('combobox', { name: 'Result *' })).toHaveTextContent(result);
      expect(card.getByRole('combobox').elements()).toHaveLength(1);
    }
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        results: [
          { action: 'create', table: 'investments' },
          { action: 'create', table: 'crypto_investments' },
        ],
      }),
    );
  });
});
