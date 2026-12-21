import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { PageLinksContext } from '../../../src/pages/data/relations';
import { ClassificationRulesPage } from '../../../src/pages/ClassificationRulesPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type RuleRow = Awaited<ReturnType<Api['rules']['list']>>['items'][number];
type FieldInfo = Awaited<ReturnType<Api['rules']['conditionFields']>>[number];

const text = ['is', 'is not', 'contains', 'does not contain', 'is one of', 'is empty'] as FieldInfo['operators'];

const conditionFieldsByName: FieldInfo[] = [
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
  debt_direction: null,
  debt_deadline_days: null,
  label,
  key: label,
  ...values,
});

const rule = (id: number, values: Partial<RuleRow> = {}): RuleRow => ({
  id,
  created_at: 0,
  updated_at: null,
  origin: 'manual',
  name: 'Silpo groceries',
  enabled: true,
  level: 'sure',
  auto_approve: false,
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

const listOf = (items: RuleRow[]) =>
  vi.fn<Api['rules']['list']>(() => Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }));

type SaveRule = Api['proposals']['saveRule'];

const saveApprovingNothing =
  ({ create, update }: NonNullable<ApiStubs['rules']>): SaveRule =>
  async (id, values) => {
    const stored = await (id === null ? create?.(values) : update?.(id, values));
    if (!stored) throw new Error('No stub of the save');
    return stored.ok ? { ok: true, data: { saved: true, rule: stored.data, reviews: 0, auto_approved: null } } : stored;
  };

const installApi = (
  stubs: NonNullable<ApiStubs['rules']> = {},
  saveRule = saveApprovingNothing(stubs),
  others: ApiStubs = {},
) =>
  installFakeApi({
    ...others,
    proposals: { saveRule },
    rules: { list: listOf([silpo, zero]), conditionFields: () => Promise.resolve(conditionFieldsByName), ...stubs },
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

const nonEmptyCellsByRow = (table: Locator) =>
  [...table.element().querySelectorAll('tbody tr')]
    .map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent ?? '').filter((cell) => cell !== ''))
    .filter((row) => row.length > 0);

async function chooseInListOutsideDialog(scope: Locator, dropdown: string, option: string) {
  await scope.getByRole('combobox', { name: dropdown }).click();
  await browser.getByRole('option', { name: option, exact: true }).click();
}

const optionsOfOpenList = () =>
  browser
    .getByRole('option')
    .elements()
    .map((option) => option.textContent);

async function openAdd() {
  const screen = await render(<ClassificationRulesPage />);
  await expect.element(screen.getByText('Silpo groceries')).toBeVisible();
  await screen.getByRole('button', { name: 'Add' }).click();
  return { screen, dialog: screen.getByRole('dialog', { name: 'Add Rule' }) };
}

describe('Classification Rules page', () => {
  const narrowAgainWhatDetailsPanelTestsWidenToKeepTableBesidePanel = () => browser.viewport(414, 896);
  afterEach(async () => {
    await narrowAgainWhatDetailsPanelTestsWidenToKeepTableBesidePanel();
  });

  it('the table lists the rules with Name, Enabled, Priority, Result, Level, Auto Approval, Pending, and Conflicts', async () => {
    installApi();
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Silpo groceries')).toBeVisible();

    const headers = [...table.element().querySelectorAll('thead th')].map((cell) => cell.textContent).filter(Boolean);
    expect(headers).toEqual([
      'Name',
      'Enabled',
      'Priority',
      'Result',
      'Level',
      'Auto Approval',
      'Pending',
      'Conflicts',
    ]);
    expect(nonEmptyCellsByRow(table)).toEqual([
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
      ['Auto Approval', '\u2014'],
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
    expect(optionsOfOpenList()).toEqual(['Amount', 'Date', 'Description', 'Institution']);
    await browser.getByRole('option', { name: 'Amount', exact: true }).click();

    await card.getByRole('combobox', { name: 'Operator' }).click();
    expect(optionsOfOpenList()).toEqual(['equals', 'greater than', 'less than', 'between', 'is empty']);
    await browser.getByRole('option', { name: 'between', exact: true }).click();
    await expect.element(card.getByRole('textbox', { name: 'Minimum' })).toBeVisible();
    await expect.element(card.getByRole('textbox', { name: 'Maximum' })).toBeVisible();

    await chooseInListOutsideDialog(card, 'Operator', 'is empty');
    expect(card.getByRole('textbox').elements()).toHaveLength(0);

    await chooseInListOutsideDialog(card, 'Field', 'Description');
    await chooseInListOutsideDialog(card, 'Operator', 'is one of');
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
    await chooseInListOutsideDialog(dialog, 'Result *', 'Income');
    expect(shown()).toEqual(['Income Category *']);
    await chooseInListOutsideDialog(dialog, 'Result *', 'Tax');
    expect(shown()).toEqual(['Tax Type', 'Tax Base']);
    await chooseInListOutsideDialog(dialog, 'Result *', 'Commission');
    expect(shown()).toEqual(['Commission Type']);
    await chooseInListOutsideDialog(dialog, 'Result *', 'Dividend');
    expect(shown()).toEqual([]);
    await chooseInListOutsideDialog(dialog, 'Result *', 'Ignore');
    expect(shown()).toEqual([]);
  });

  it('the result Debt has Direction and Deadline after (days), and Save sends them', async () => {
    const create = vi.fn<Api['rules']['create']>(() => Promise.resolve({ ok: true, data: silpo }));
    installApi({ create });
    const { dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Paid for me');
    await dialog.getByRole('group', { name: 'Condition 1' }).getByRole('textbox', { name: 'Value' }).fill('Anna');
    await chooseInListOutsideDialog(dialog, 'Result *', 'Debt');
    await chooseInListOutsideDialog(dialog, 'Direction *', 'Borrowed');
    await dialog.getByRole('textbox', { name: 'Deadline after (days)' }).fill('30');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      results: [{ action: 'create', table: 'debts', debt_direction: 'borrowed', debt_deadline_days: 30 }],
    });
  });

  it('Save sends the name, enabled, the conditions, the result, and the level, and shows no toast', async () => {
    const create = vi.fn<Api['rules']['create']>(() => Promise.resolve({ ok: true, data: silpo }));
    installApi({ create });
    const { screen, dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Big at Monobank');
    await dialog.getByRole('switch', { name: 'Enabled' }).click();
    const first = dialog.getByRole('group', { name: 'Condition 1' });
    await chooseInListOutsideDialog(first, 'Field', 'Amount');
    await chooseInListOutsideDialog(first, 'Operator', 'less than');
    await first.getByRole('textbox', { name: 'Value' }).fill('-100');
    await dialog.getByRole('button', { name: 'Add condition' }).click();
    const second = dialog.getByRole('group', { name: 'Condition 2' });
    await chooseInListOutsideDialog(second, 'Field', 'Institution');
    await second.getByRole('button', { name: /Choose institution/ }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Monobank' }).click();
    await userEvent.keyboard('{Escape}');
    await chooseInListOutsideDialog(dialog, 'Category *', 'Groceries');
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
      auto_approve: false,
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
    await chooseInListOutsideDialog(dialog, 'Category *', 'Groceries');
    await priority.fill('-10');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: 'General', priority: -10 }));
  });

  it('Enable auto approval stands beside Level, is off and disabled without one result and the level Sure, and Save sends it', async () => {
    const create = vi.fn<Api['rules']['create']>(() => Promise.resolve({ ok: true, data: silpo }));
    installApi({ create });
    const { dialog } = await openAdd();
    const checkbox = dialog.getByRole('checkbox', { name: 'Enable auto approval' });
    const hint = dialog.getByText('Sure matches are approved without asking.');
    const reason = dialog.getByText('Only for a Sure level.');
    const expectRefused = async () => {
      await expect.element(checkbox).toBeDisabled();
      await expect.element(checkbox).not.toBeChecked();
      await expect.element(reason).toBeVisible();
      await expect.element(hint).not.toBeInTheDocument();
    };
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Streaming');
    await dialog.getByRole('group', { name: 'Condition 1' }).getByRole('textbox', { name: 'Value' }).fill('stream');
    await chooseInListOutsideDialog(dialog, 'Category *', 'Groceries');

    await expectRefused();
    await dialog.getByRole('radio', { name: 'Sure' }).click();
    await expect.element(checkbox).toBeEnabled();
    await expect.element(checkbox).not.toBeChecked();
    await expect.element(hint).toBeVisible();
    await expect.element(reason).not.toBeInTheDocument();
    const wideEnoughForCheckboxLabelOnOneLine = () => browser.viewport(1280, 800);
    onTestFinished(() => browser.viewport(414, 896));
    await wideEnoughForCheckboxLabelOnOneLine();
    const button = dialog.getByRole('radio', { name: 'Suggestion' }).element().getBoundingClientRect();
    const box = checkbox.element().getBoundingClientRect();
    expect(box.left).toBeGreaterThan(button.right);
    const middle = (box.top + hint.element().getBoundingClientRect().bottom) / 2;
    expect(Math.abs(middle - (button.top + button.height / 2))).toBeLessThanOrEqual(2);

    const name = dialog.getByRole('textbox', { name: 'Name *' }).element().getBoundingClientRect();
    const condition = dialog.getByRole('group', { name: 'Condition 1' }).element().getBoundingClientRect();
    expect(button.top).toBeGreaterThan(name.bottom);
    expect(button.bottom).toBeLessThan(condition.top);

    await checkbox.click();
    await dialog.getByRole('button', { name: 'Add result' }).click();
    await expectRefused();
    await dialog.getByRole('button', { name: 'Remove result 2' }).click();
    await expect.element(checkbox).not.toBeChecked();
    await checkbox.click();
    await dialog.getByRole('radio', { name: 'Suggestion' }).click();
    await expectRefused();
    await dialog.getByRole('radio', { name: 'Sure' }).click();
    await expect.element(checkbox).not.toBeChecked();
    await checkbox.click();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ level: 'sure', auto_approve: true }));
  });

  describe('Save of a rule that approves transactions on Pending', () => {
    const asks = { saved: false as const, approves: 37, ignores: 5, reviews: 0 };
    const done = { approved: 37, ignored: 4, failed: 1, approval_id: 9 };

    async function editSilpoAsShopsWithAutoApprovalAndSave(saveRule: SaveRule) {
      installApi({}, saveRule);
      const screen = await render(<ClassificationRulesPage />);
      const table = screen.getByRole('table', { name: 'Classification Rules' });
      await table.getByRole('button', { name: 'Edit' }).first().click();
      const dialog = screen.getByRole('dialog', { name: 'Edit Rule' });
      await dialog.getByRole('textbox', { name: 'Name *' }).fill('Shops');
      await dialog.getByRole('checkbox', { name: 'Enable auto approval' }).click();
      await dialog.getByRole('button', { name: 'Save' }).click();
      const question = screen.getByRole('dialog', { name: 'Approve 42 transactions?' });
      await expect.element(question).toBeVisible();
      return { screen, question };
    }

    it('asks with the numbers, and Save and Approve stores the rule and shows the toast', async () => {
      const saveRule = vi.fn<SaveRule>((_id, _values, options) =>
        Promise.resolve({
          ok: true,
          data: options?.confirmed ? { saved: true, rule: silpo, reviews: 0, auto_approved: done } : asks,
        }),
      );
      const { screen, question } = await editSilpoAsShopsWithAutoApprovalAndSave(saveRule);
      await expect
        .element(question.getByText('This rule has auto approval. Saving it approves 37 pending transactions now.'))
        .toBeVisible();
      await expect.element(question.getByText('It ignores 5 pending transactions.')).toBeVisible();

      await question.getByRole('button', { name: 'Save and Approve' }).click();

      await expect.element(screen.getByRole('status')).toHaveTextContent('37 approved, 4 ignored. 1 failed.');
      expect(screen.getByRole('dialog').elements()).toHaveLength(0);
      const values = expect.objectContaining({ name: 'Shops', auto_approve: true }) as never;
      expect(saveRule.mock.calls).toEqual([
        [1, values],
        [1, values, { confirmed: true }],
      ]);
    });

    it('Cancel and Esc go back to the dialog with every value the user entered, and store nothing', async () => {
      const saveRule = vi.fn<SaveRule>(() => Promise.resolve({ ok: true, data: asks }));
      const { screen, question } = await editSilpoAsShopsWithAutoApprovalAndSave(saveRule);
      const dialog = screen.getByRole('dialog', { name: 'Edit Rule' });

      for (const [index, leave] of [
        () => question.getByRole('button', { name: 'Cancel' }).click(),
        () => userEvent.keyboard('{Escape}'),
      ].entries()) {
        if (index > 0) await dialog.getByRole('button', { name: 'Save' }).click();
        await expect.element(question).toBeVisible();
        await leave();

        await expect.element(question).not.toBeInTheDocument();
        await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Shops');
        await expect.element(dialog.getByRole('checkbox', { name: 'Enable auto approval' })).toBeChecked();
        await expect.element(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
      }

      expect(saveRule.mock.calls.every(([, , options]) => !options?.confirmed)).toBe(true);
      expect(screen.getByRole('status').elements()).toHaveLength(0);
    });

    it('a refusal after the question is shown in the dialog of the rule', async () => {
      const { screen, question } = await editSilpoAsShopsWithAutoApprovalAndSave((_id, _values, options) =>
        Promise.resolve(
          options?.confirmed
            ? { ok: false, issues: [{ field: 'name', message: 'Name is already used' }] }
            : { ok: true, data: asks },
        ),
      );

      await question.getByRole('button', { name: 'Save and Approve' }).click();

      await expect.element(question).not.toBeInTheDocument();
      const dialog = screen.getByRole('dialog', { name: 'Edit Rule' });
      await expect.element(dialog.getByText('Name is already used')).toBeVisible();
      await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Shops');
    });

    it('while it saves the question cannot be left, and a rule that only ignores says so', async () => {
      let finish = () => {};
      const { screen, question } = await editSilpoAsShopsWithAutoApprovalAndSave((_id, _values, options) =>
        options?.confirmed
          ? new Promise((resolve) => {
              finish = () => resolve({ ok: true, data: { saved: true, rule: silpo, reviews: 0, auto_approved: null } });
            })
          : Promise.resolve({ ok: true, data: { saved: false, approves: 0, ignores: 42, reviews: 0 } }),
      );
      await expect
        .element(question.getByText('This rule has auto approval. Saving it ignores 42 pending transactions now.'))
        .toBeVisible();

      await question.getByRole('button', { name: 'Save and Approve' }).click();
      await expect.element(question.getByRole('button', { name: 'Saving...' })).toBeDisabled();
      await expect.element(question.getByRole('button', { name: 'Cancel' })).toBeDisabled();
      await userEvent.keyboard('{Escape}');
      await expect.element(question).toBeVisible();

      finish();
      await expect.element(question).not.toBeInTheDocument();
      expect(screen.getByRole('dialog').elements()).toHaveLength(0);
    });
  });

  it('the column Auto Approval and Rule Details show which rules have it, a check beside the one of Enabled in every row', async () => {
    const list = listOf([rule(5, { name: 'Streaming', auto_approve: true }), silpo]);
    await browser.viewport(1280, 800);
    installApi({ list });
    const screen = await render(<ClassificationRulesPage />);
    const table = screen.getByRole('table', { name: 'Classification Rules' });
    await expect.element(table.getByText('Streaming')).toBeVisible();
    const checksOfRow = (name: string) =>
      table.getByRole('row').filter({ hasText: name }).getByRole('img', { name: 'Yes' }).elements().length;

    expect([checksOfRow('Streaming'), checksOfRow('Silpo groceries')]).toEqual([2, 1]);
    expect(table.getByRole('img', { name: 'No' }).elements()).toHaveLength(0);
    await table.getByRole('button', { name: 'Auto Approval' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'auto_approve' });

    await table.getByText('Streaming').click();
    const panel = screen.getByRole('complementary', { name: 'Rule Details' });
    const shown = () =>
      [...panel.element().querySelectorAll('dt')].find((name) => name.textContent === 'Auto Approval')
        ?.nextElementSibling?.textContent;
    await expect.element(panel).toBeVisible();
    expect(shown()).toBe('Yes');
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
    await chooseInListOutsideDialog(dialog, 'Category *', 'Groceries');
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
    await chooseInListOutsideDialog(first, 'Field', 'Bank Category');
    await chooseInListOutsideDialog(first, 'Operator', 'between');
    await first.getByRole('textbox', { name: 'Minimum' }).fill('3000');
    await first.getByRole('textbox', { name: 'Maximum' }).fill('3299');
    await dialog.getByRole('button', { name: 'Add condition' }).click();
    const second = dialog.getByRole('group', { name: 'Condition 2' });
    await chooseInListOutsideDialog(second, 'Field', 'Amount');
    await chooseInListOutsideDialog(second, 'Operator', 'ends with');
    await second.getByRole('textbox', { name: 'Value' }).fill('.99');
    await chooseInListOutsideDialog(dialog, 'Category *', 'Groceries');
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

  it('Add result adds a card Result 2, the only card has no remove button, and several results have the level Suggestion, which cannot be changed', async () => {
    installApi();
    const { dialog } = await openAdd();
    const sure = dialog.getByRole('radio', { name: 'Sure' });
    const suggestion = dialog.getByRole('radio', { name: 'Suggestion' });
    await expect.element(dialog.getByRole('button', { name: 'Remove result 1' })).not.toBeInTheDocument();
    await sure.click();

    await dialog.getByRole('button', { name: 'Add result' }).click();

    await expect.element(dialog.getByRole('group', { name: 'Result 2' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Remove result 1' })).toBeVisible();
    await expect.element(suggestion).toBeChecked();
    await expect.element(suggestion).toBeDisabled();
    await expect.element(sure).toBeDisabled();
    await dialog.getByRole('button', { name: 'Remove result 2' }).click();
    await expect.element(dialog.getByRole('group', { name: 'Result 2' })).not.toBeInTheDocument();
    await expect.element(sure).toBeChecked();
    await expect.element(sure).toBeEnabled();
  });

  it('Save sends the results in their order, and a message of results is shown in a box under Results', async () => {
    const create = vi.fn<Api['rules']['create']>(() =>
      Promise.resolve({ ok: false, issues: [{ field: 'results', message: 'Result 2: Income category is required' }] }),
    );
    installApi({ create });
    const { dialog } = await openAdd();

    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Online store');
    await chooseInListOutsideDialog(dialog.getByRole('group', { name: 'Result 1' }), 'Category *', 'Groceries');
    await dialog.getByRole('button', { name: 'Add result' }).click();
    await chooseInListOutsideDialog(dialog.getByRole('group', { name: 'Result 2' }), 'Result *', 'Income');
    await dialog.getByRole('button', { name: 'Add result' }).click();
    await chooseInListOutsideDialog(dialog.getByRole('group', { name: 'Result 3' }), 'Result *', 'Ignore');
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
    expect(nonEmptyCellsByRow(table)).toEqual([['Online store', '0', '3 options', 'Choice', '4', '1']]);

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Level' }).getByRole('button').click();
    await browser.getByRole('menuitemcheckbox', { name: 'Choice' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ level: ['choice'] });

    await table.getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Rule' });
    await expect.element(dialog.getByRole('group', { name: 'Result 3' })).toBeVisible();
    await expect.element(dialog.getByRole('radio', { name: 'Suggestion' })).toBeChecked();
    await expect.element(dialog.getByRole('radio', { name: 'Suggestion' })).toBeDisabled();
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

  it('Versions opens the rule versions; a restore reloads the rules and names the skipped ones', async () => {
    const list = listOf([silpo, zero]);
    const versionsList = vi.fn<Api['versions']['list']>(() =>
      Promise.resolve({
        versions: [
          { id: 4, kind: 'rules', created_at: 1_773_576_000, source: 'import', items: 9, size: 2048, current: true },
        ],
        total_size: 2048,
      }),
    );
    const restore = vi.fn<Api['versions']['restore']>(() =>
      Promise.resolve({
        ok: true,
        data: { items: 8, failed: [{ name: 'Pets', message: 'Category "Pets" is not found' }], saved_version: 5 },
      }),
    );
    installApi({ list }, undefined, { versions: { list: versionsList, restore } });
    const screen = await render(<ClassificationRulesPage />);
    await expect.element(screen.getByText('Silpo groceries')).toBeVisible();

    await screen.getByRole('button', { name: 'Versions' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Versions' });
    await expect.element(dialog.getByText('9 rules')).toBeVisible();
    expect(versionsList).toHaveBeenCalledWith('rules');
    await dialog.getByRole('button', { name: 'Restore' }).click();
    await screen.getByRole('dialog', { name: 'Restore Version' }).getByRole('button', { name: 'Restore' }).click();

    const alert = screen.getByRole('dialog', { name: '1 rule was not restored' });
    await expect.element(alert.getByText('Rule "Pets": Category "Pets" is not found')).toBeVisible();
    expect(restore).toHaveBeenCalledWith(4);
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(1);
  });

  it('Save Version in Versions keeps the current rules and lists the versions again', async () => {
    const versionsList = vi.fn<Api['versions']['list']>(() =>
      Promise.resolve({
        versions: [
          { id: 4, kind: 'rules', created_at: 1_773_576_000, source: 'import', items: 9, size: 2048, current: false },
        ],
        total_size: 2048,
      }),
    );
    const save = vi.fn<Api['versions']['save']>(() => Promise.resolve({ ok: true, data: { id: 5, added: true } }));
    installApi({}, undefined, { versions: { list: versionsList, save } });
    const screen = await render(<ClassificationRulesPage />);
    await expect.element(screen.getByText('Silpo groceries')).toBeVisible();

    await screen.getByRole('button', { name: 'Versions' }).click();
    await screen.getByRole('dialog', { name: 'Versions' }).getByRole('button', { name: 'Save Version' }).click();

    await expect.poll(() => versionsList.mock.calls.length).toBe(2);
    expect(save).toHaveBeenCalledWith('rules');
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

    loaded(conditionFieldsByName);

    const card = dialog.getByRole('group', { name: 'Condition 1' });
    await expect.element(card.getByRole('combobox', { name: 'Field' })).toHaveTextContent('Description');
    await expect.element(card.getByRole('combobox', { name: 'Operator' })).toHaveTextContent('contains');
  });

  describe('built-in rules', () => {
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

    async function openEditOfBuiltIn(name: string, stubs: ApiStubs['rules'] = {}, saveRule?: SaveRule) {
      installApi({ list: listOf([transfer, commission, tax, silpo]), ...stubs }, saveRule);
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
      const { dialog } = await openEditOfBuiltIn('Opposite side of transfer');

      await expect.element(dialog.getByRole('textbox', { name: 'Priority' })).toHaveValue('80');
      await expect.element(dialog.getByRole('switch', { name: 'Enabled' })).toBeChecked();
      expect(dialog.getByRole('textbox', { name: 'Name *' }).elements()).toHaveLength(0);
      await expect.element(dialog.getByText('Transfer to it')).toBeVisible();
      const exact = dialog.getByRole('group', { name: 'Exact match' });
      const close = dialog.getByRole('group', { name: 'Close match' });
      await expect.element(exact.getByRole('textbox', { name: 'Within days' })).toHaveValue('2');
      await expect.element(exact.getByText('the same, or the amount the other side names')).toBeVisible();
      await expect.element(close.getByRole('textbox', { name: 'Within days' })).toHaveValue('10');
      await expect.element(close.getByRole('textbox', { name: 'Amount within' })).toHaveValue('3');
      await expect.element(dialog.getByText('Conditions (optional)')).toBeVisible();
      expect(dialog.getByRole('group', { name: /^Condition / }).elements()).toHaveLength(0);
    });

    it('Exact match and Close match of a built-in rule show their Level as one disabled button', async () => {
      const { dialog } = await openEditOfBuiltIn('Commission of transaction');

      for (const [match, level] of [
        ['Exact match', 'Sure'],
        ['Close match', 'Suggestion'],
      ] as const) {
        const buttons = dialog
          .getByRole('group', { name: match })
          .getByRole('group', { name: 'Level' })
          .getByRole('radio');
        expect(buttons.elements()).toHaveLength(1);
        await expect.element(buttons).toHaveTextContent(level);
        await expect.element(buttons).toBeChecked();
        await expect.element(buttons).toBeDisabled();
      }
      expect(dialog.getByText('Sure on a named account.').elements()).toHaveLength(0);
    });

    it('the close match of a transfer says that it is Sure on a named account', async () => {
      const { dialog } = await openEditOfBuiltIn('Opposite side of transfer');

      const close = dialog.getByRole('group', { name: 'Close match' });
      await expect.element(close.getByRole('radio', { name: 'Suggestion' })).toBeDisabled();
      await expect.element(close.getByText('Sure on a named account.')).toBeVisible();
    });

    it('what the amounts of a match compare is under the label Amount', async () => {
      const { dialog } = await openEditOfBuiltIn('Opposite side of transfer');

      const exact = dialog.getByRole('group', { name: 'Exact match' });
      const label = exact.getByText('Amount', { exact: true }).element().getBoundingClientRect();
      const text = exact.getByText('the same, or the amount the other side names').element().getBoundingClientRect();
      expect(text.top).toBeGreaterThanOrEqual(label.bottom);
      expect(text.left).toBe(label.left);
    });

    it('the percent of a close match is shown with %', async () => {
      const { dialog } = await openEditOfBuiltIn('Opposite side of transfer');

      const close = dialog.getByRole('group', { name: 'Close match' });
      const box = close.getByRole('textbox', { name: 'Amount within' }).element().getBoundingClientRect();
      const percent = close.getByText('%', { exact: true });
      await expect.element(percent).toBeVisible();
      expect(percent.element().getBoundingClientRect().left).toBeGreaterThanOrEqual(box.right);
    });

    it('the dialog of Commission of transaction shows A close match needs a condition while it has none', async () => {
      const { dialog } = await openEditOfBuiltIn('Commission of transaction');

      const close = dialog.getByRole('group', { name: 'Close match' });
      await expect.element(close.getByRole('textbox', { name: 'Not above' })).toHaveValue('10');
      expect(dialog.getByRole('group', { name: 'Exact match' }).getByRole('textbox').elements()).toHaveLength(0);
      await expect.element(dialog.getByText('A close match needs a condition')).toBeVisible();

      await dialog.getByRole('button', { name: 'Add condition' }).click();

      await expect.element(dialog.getByText('A close match needs a condition')).not.toBeInTheDocument();
    });

    it('the dialog of Tax withheld of income shows Within days of both matches, no percent, and the line The same asset', async () => {
      const { dialog } = await openEditOfBuiltIn('Tax withheld of income');

      await expect
        .element(dialog.getByRole('group', { name: 'Exact match' }).getByRole('textbox', { name: 'Within days' }))
        .toHaveValue('0');
      await expect
        .element(dialog.getByRole('group', { name: 'Close match' }).getByRole('textbox', { name: 'Within days' }))
        .toHaveValue('3');
      expect(dialog.getByRole('textbox', { name: /Amount within|Not above/ }).elements()).toHaveLength(0);
      await expect.element(dialog.getByText('The same asset')).toBeVisible();
    });

    it('Save of a built-in rule sends enabled, priority, the limits, and the conditions, and no name and no result', async () => {
      const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: transfer }));
      const { dialog } = await openEditOfBuiltIn('Opposite side of transfer', { update });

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
        auto_approve: false,
        priority: 70,
        exact_days: 1,
        close_days: 5,
        close_percent: 2,
        conditions: [{ field: 'description', operator: 'contains', values: ['Transfer'] }],
      });
    });

    it('the dialog of Debt repayment takes its close percent, and Save sends it', async () => {
      const debt = builtIn(17, {
        name: 'Debt repayment',
        kind: 'debt',
        result: 'Repayment linked',
        priority: -1,
        close_percent: 5,
        kind_order: 7,
      });
      const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: debt }));
      installApi({ list: listOf([transfer, debt, silpo]), update });
      const screen = await render(<ClassificationRulesPage />);
      const table = screen.getByRole('table', { name: 'Classification Rules' });
      await table.getByRole('row').filter({ hasText: 'Debt repayment' }).getByRole('button', { name: 'Edit' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Debt repayment' });

      await expect.element(dialog.getByText('the rest of the debt')).toBeVisible();
      expect(dialog.getByRole('textbox', { name: 'Within days' }).elements()).toHaveLength(0);
      await dialog.getByRole('textbox', { name: 'Not above the rest plus' }).fill('10');
      await dialog.getByRole('button', { name: 'Save' }).click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(update).toHaveBeenCalledWith(17, {
        enabled: true,
        auto_approve: false,
        priority: -1,
        close_percent: 10,
        conditions: [],
      });
    });

    it('the dialog of a built-in rule has Enable auto approval, and that of Vacations has none', async () => {
      const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: transfer }));
      const vacations = builtIn(16, { name: 'Vacations', kind: 'vacation', level: 'choice', result: 'No category' });
      const { screen, dialog } = await openEditOfBuiltIn('Opposite side of transfer', {
        list: listOf([transfer, vacations]),
        update,
      });
      const checkbox = dialog.getByRole('checkbox', { name: 'Enable auto approval' });

      await expect.element(checkbox).not.toBeChecked();
      await expect.element(dialog.getByText('Sure matches are approved without asking.')).toBeVisible();
      const exact = dialog.getByRole('group', { name: 'Exact match' });
      const level = exact.getByRole('radio', { name: 'Sure' }).element().getBoundingClientRect();
      const box = exact.getByRole('checkbox', { name: 'Enable auto approval' }).element().getBoundingClientRect();
      expect(box.left).toBeGreaterThan(level.right);
      expect(box.top).toBeLessThan(level.bottom);
      await checkbox.click();
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect.element(dialog).not.toBeInTheDocument();
      expect(update).toHaveBeenCalledWith(11, expect.objectContaining({ auto_approve: true }));

      const row = screen.getByRole('row').filter({ hasText: 'Vacations' });
      await row.getByRole('button', { name: 'Edit' }).click();
      const other = screen.getByRole('dialog', { name: 'Vacations' });
      await expect.element(other.getByRole('combobox', { name: 'Result category' })).toBeVisible();
      expect(other.getByRole('checkbox', { name: 'Enable auto approval' }).elements()).toHaveLength(0);
    });

    it('the dialog of a built-in rule asks before a save that approves', async () => {
      const saveRule = vi.fn<SaveRule>((_id, _values, options) =>
        Promise.resolve({
          ok: true,
          data: options?.confirmed
            ? {
                saved: true,
                rule: transfer,
                reviews: 0,
                auto_approved: { approved: 2, ignored: 0, failed: 0, approval_id: 1 },
              }
            : { saved: false, approves: 2, ignores: 0, reviews: 0 },
        }),
      );
      const { screen, dialog } = await openEditOfBuiltIn('Opposite side of transfer', {}, saveRule);
      await dialog.getByRole('checkbox', { name: 'Enable auto approval' }).click();
      await dialog.getByRole('button', { name: 'Save' }).click();

      const question = screen.getByRole('dialog', { name: 'Approve 2 transactions?' });
      await question.getByRole('button', { name: 'Save and Approve' }).click();

      await expect.element(screen.getByRole('status')).toHaveTextContent('2 approved.');
      expect(saveRule).toHaveBeenLastCalledWith(11, expect.objectContaining({ auto_approve: true }), {
        confirmed: true,
      });
    });

    it('a message of the service is shown under its limit', async () => {
      const update = vi.fn<Api['rules']['update']>(() =>
        Promise.resolve({
          ok: false,
          issues: [{ field: 'close_days', message: 'Close days cannot be below exact days' }],
        }),
      );
      const { dialog } = await openEditOfBuiltIn('Opposite side of transfer', { update });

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

    async function renderPage(stubs: ApiStubs['rules'] = {}, saveRule?: SaveRule) {
      installApi({ list: listOf([vacations, silpo]), ...stubs }, saveRule);
      window.api.categories.choices = () =>
        Promise.resolve([category(1, 'Groceries'), category(2, 'Vacation'), category(3, 'Transport')]) as never;
      const screen = await render(<ClassificationRulesPage />);
      const table = screen.getByRole('table', { name: 'Classification Rules' });
      await expect.element(table.getByText('Vacations')).toBeVisible();
      return { screen, table };
    }

    async function openVacations(stubs: ApiStubs['rules'] = {}, saveRule?: SaveRule) {
      const { screen, table } = await renderPage(stubs, saveRule);
      await table.getByRole('row').filter({ hasText: 'Vacations' }).getByRole('button', { name: 'Edit' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Vacations' });
      await expect.element(dialog).toBeVisible();
      return { screen, dialog };
    }

    const periodsInOrderWithoutBadges = (dialog: Locator) =>
      dialog
        .getByRole('list', { name: 'Dates' })
        .getByRole('listitem')
        .elements()
        .map((item) => item.firstElementChild?.textContent);

    it('Edit of Vacations opens its dialog with Enabled, Result category, Categories, Dates, and Conditions, and no Priority and no matches', async () => {
      const { dialog } = await openVacations();

      await expect.element(dialog.getByRole('switch', { name: 'Enabled' })).toBeChecked();
      await expect.element(dialog.getByRole('combobox', { name: 'Result category' })).toHaveTextContent('Vacation');
      await expect
        .element(dialog.getByRole('group', { name: 'Categories' }).getByRole('button'))
        .toHaveTextContent('Groceries');
      await expect.element(dialog.getByRole('textbox', { name: 'First date' })).toHaveValue('');
      await expect.element(dialog.getByRole('textbox', { name: 'Last date' })).toHaveValue('');
      expect(periodsInOrderWithoutBadges(dialog)).toEqual(['2027-07-01 to 2027-07-14', '2026-12-24 to 2026-12-31']);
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

      expect(periodsInOrderWithoutBadges(dialog)).toEqual([
        '2028-01-02 to 2028-01-05',
        '2027-07-01 to 2027-07-14',
        '2027-03-01 to 2027-03-09',
        '2026-12-24 to 2026-12-31',
      ]);
      await expect.element(dialog.getByRole('textbox', { name: 'First date' })).toHaveValue('');
      await dialog.getByRole('button', { name: 'Remove 2027-07-01 to 2027-07-14' }).click();
      expect(periodsInOrderWithoutBadges(dialog)).toEqual([
        '2028-01-02 to 2028-01-05',
        '2027-03-01 to 2027-03-09',
        '2026-12-24 to 2026-12-31',
      ]);
    });

    it('a period added and not saved yet has the badge New, and a stored one, also removed and added again, has none', async () => {
      const { dialog } = await openVacations();
      const add = async (from: string, to: string) => {
        await dialog.getByRole('textbox', { name: 'First date' }).fill(from);
        await dialog.getByRole('textbox', { name: 'Last date' }).fill(to);
        await dialog.getByRole('button', { name: 'Add', exact: true }).click();
      };
      const fresh = () =>
        dialog
          .getByRole('list', { name: 'Dates' })
          .getByRole('listitem')
          .elements()
          .filter((item) => item.textContent?.includes('New'))
          .map((item) => item.firstElementChild?.textContent);
      expect(fresh()).toEqual([]);

      await add('2027-03-01', '2027-03-09');
      await dialog.getByRole('button', { name: 'Remove 2026-12-24 to 2026-12-31' }).click();
      await add('2026-12-24', '2026-12-31');

      expect(fresh()).toEqual(['2027-03-01 to 2027-03-09']);
      const badge = dialog.getByRole('listitem').filter({ hasText: '2027-03-01' }).getByText('New');
      await expect.element(badge).toBeVisible();
    });

    it('Result category offers No category, and Save then sends no category', async () => {
      const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: vacations }));
      const { dialog } = await openVacations({ update });

      await chooseInListOutsideDialog(dialog, 'Result category', 'No category');
      await dialog.getByRole('button', { name: 'Save' }).click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(update).toHaveBeenCalledWith(16, expect.objectContaining({ category_id: null }));
    });

    it('Save of Vacations sends enabled, category_id, category_ids, periods, and conditions', async () => {
      const update = vi.fn<Api['rules']['update']>(() => Promise.resolve({ ok: true, data: vacations }));
      const { dialog } = await openVacations({ update });

      await dialog.getByRole('switch', { name: 'Enabled' }).click();
      await chooseInListOutsideDialog(dialog, 'Result category', 'Transport');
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

    it('Save of Vacations that would put transactions back on Pending asks first with their number, and Cancel goes back to the dialog with nothing stored', async () => {
      const saveRule = vi.fn<SaveRule>(() =>
        Promise.resolve({ ok: true, data: { saved: false, approves: 0, ignores: 0, reviews: 12 } }),
      );
      const { screen, dialog } = await openVacations({}, saveRule);

      await dialog.getByRole('button', { name: 'Save' }).click();
      const question = screen.getByRole('dialog', { name: 'Move 12 transactions to Pending?' });
      await expect
        .element(
          question.getByText(
            'Saving Vacations puts 12 approved transactions back on Pending to choose their category again. Their expenses stay as they are.',
          ),
        )
        .toBeVisible();
      await question.getByRole('button', { name: 'Cancel' }).click();

      await expect.element(question).not.toBeInTheDocument();
      await expect.element(dialog).toBeVisible();
      expect(saveRule).toHaveBeenCalledTimes(1);
      expect(saveRule.mock.calls[0][2]).toBeUndefined();
    });

    it('Save and Move stores Vacations, and the toast says how many transactions moved to Pending, with Open to Reconciliation', async () => {
      const saveRule = vi.fn<SaveRule>((_id, _values, options) =>
        Promise.resolve({
          ok: true,
          data: options?.confirmed
            ? { saved: true, rule: vacations, reviews: 12, auto_approved: null }
            : { saved: false, approves: 0, ignores: 0, reviews: 12 },
        }),
      );
      const open = vi.fn();
      installApi({ list: listOf([vacations, silpo]) }, saveRule);
      window.api.categories.choices = () =>
        Promise.resolve([category(1, 'Groceries'), category(2, 'Vacation'), category(3, 'Transport')]) as never;
      const screen = await render(
        <PageLinksContext value={{ open }}>
          <ClassificationRulesPage />
        </PageLinksContext>,
      );
      await screen.getByRole('row').filter({ hasText: 'Vacations' }).getByRole('button', { name: 'Edit' }).click();
      const dialog = screen.getByRole('dialog', { name: 'Vacations' });
      await dialog.getByRole('button', { name: 'Save' }).click();
      const question = screen.getByRole('dialog', { name: 'Move 12 transactions to Pending?' });

      await question.getByRole('button', { name: 'Save and Move' }).click();

      await expect.element(screen.getByText('12 transactions moved to Pending')).toBeVisible();
      expect(screen.getByRole('dialog').elements()).toHaveLength(0);
      expect(saveRule).toHaveBeenLastCalledWith(16, expect.any(Object), { confirmed: true });
      await screen.getByRole('status').getByRole('button', { name: 'Open' }).click();
      expect(open).toHaveBeenCalledWith({ page: 'data/reconciliation', filters: {} });
    });

    it('Save of Vacations that puts no transaction back on Pending asks nothing and shows no toast', async () => {
      const saveRule = vi.fn<SaveRule>(() =>
        Promise.resolve({ ok: true, data: { saved: true, rule: vacations, reviews: 0, auto_approved: null } }),
      );
      const { screen, dialog } = await openVacations({}, saveRule);

      await dialog.getByRole('button', { name: 'Save' }).click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(screen.getByRole('status')).not.toBeInTheDocument();
      expect(saveRule).toHaveBeenCalledTimes(1);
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
    await chooseInListOutsideDialog(dialog, 'Result *', 'Transfer');
    await dialog.getByRole('combobox', { name: 'Transfer Type' }).click();
    expect(optionsOfOpenList()).toEqual(['Transfer', 'ATM']);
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
