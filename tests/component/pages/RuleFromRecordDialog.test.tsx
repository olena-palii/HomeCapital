import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Api } from '@ipc/contract';
import { RuleFromRecordDialog } from '../../../src/pages/rules/RuleFromRecordDialog';
import type { RuleFromRecordDialogProps } from '../../../src/pages/rules/RuleFromRecordDialog';
import { installFakeApi } from '../fake-api';

type RuleRow = Awaited<ReturnType<Api['rules']['list']>>['items'][number];
type FieldInfo = Awaited<ReturnType<Api['rules']['conditionFields']>>[number];
type Draft = Awaited<ReturnType<Api['rules']['conditionDraft']>>[number];
type SaveRule = Api['proposals']['saveRule'];

const text = ['is', 'contains', 'is one of', 'contains one of', 'starts with', 'equals'] as FieldInfo['operators'];

/** The fields of a condition as `rules.conditionFields` answers them, sorted by name. */
const fields: FieldInfo[] = [
  { value: 'account', label: 'Account', kind: 'choice', operators: ['is one of', 'is not one of'] },
  { value: 'amount', label: 'Amount', kind: 'number', operators: ['equals', 'less than', 'is one of'] },
  { value: 'bank_category', label: 'Bank Category', kind: 'text', operators: text },
  { value: 'counterparty', label: 'Counterparty', kind: 'text', operators: text },
  { value: 'description', label: 'Description', kind: 'text', operators: text },
  { value: 'institution', label: 'Institution', kind: 'choice', operators: ['is one of', 'is not one of'] },
  { value: 'reference', label: 'Reference', kind: 'text', operators: text },
];

/** The rows of step 1 of `UBER *TRIP PRAGUE`, -12.50 EUR of Revolut. */
const drafts: Draft[] = [
  { field: 'description', operator: 'contains', values: ['UBER *TRIP PRAGUE'], primary: true, checked: true },
  { field: 'counterparty', operator: 'contains', values: ['Uber BV'], primary: true, checked: false },
  { field: 'bank_category', operator: 'is one of', values: ['4121'], primary: true, checked: false },
  { field: 'institution', operator: 'is one of', values: ['1'], primary: true, checked: false },
  { field: 'reference', operator: 'is one of', values: ['R-77'], primary: false, checked: false },
  { field: 'amount', operator: 'equals', values: ['-12.5'], primary: false, checked: false },
  { field: 'account', operator: 'is one of', values: ['5'], primary: false, checked: false },
];

/** A stored rule of the user: by default `Taxi`, Description contains one of `Bolt`, `Liftago`, Expense of Transport. */
const rule = (id: number, values: Partial<RuleRow> = {}): RuleRow => ({
  id,
  created_at: 0,
  updated_at: null,
  origin: 'manual',
  name: 'Taxi',
  enabled: true,
  level: 'suggestion',
  auto_approve: false,
  priority: 10,
  kind: 'custom',
  exact_days: null,
  close_days: null,
  close_percent: null,
  kind_order: 5,
  conditions: [{ field: 'description', operator: 'contains one of', values: ['Bolt', 'Liftago'] }],
  results: [
    {
      action: 'create',
      table: 'expenses',
      category_id: 7,
      income_category_id: null,
      tax_type: null,
      tax_base: null,
      commission_type: null,
      transfer_type: null,
      debt_direction: null,
      debt_deadline_days: null,
      label: 'Expense · Transport',
      key: 'expenses|7',
    },
  ],
  result: 'Expense · Transport',
  condition_values: 'Bolt Liftago',
  vacation_category_ids: [],
  periods: [],
  pending: 0,
  conflicts: 0,
  ...values,
});

const taxi = rule(3);

/** Sets `window.api` with the lists of the dialog and these stubs. */
function installApi({
  similar = vi.fn<Api['rules']['similar']>(() => Promise.resolve([])),
  saveRule = vi.fn<SaveRule>(() =>
    Promise.resolve({ ok: true, data: { saved: true, rule: taxi, reviews: 0, auto_approved: null } }),
  ),
}: { similar?: Api['rules']['similar']; saveRule?: SaveRule } = {}) {
  installFakeApi({
    proposals: { saveRule },
    rules: {
      conditionFields: () => Promise.resolve(fields),
      conditionDraft: () => Promise.resolve(drafts),
      similar,
    },
    institutions: {
      choices: () =>
        Promise.resolve([
          { id: 1, name: 'Revolut', kind: 'bank', code: null, created_at: 0, updated_at: null, origin: 'manual' },
          { id: 2, name: 'Monobank', kind: 'bank', code: null, created_at: 0, updated_at: null, origin: 'manual' },
        ]),
    },
    accounts: { choices: () => Promise.resolve([{ id: 5, label: 'Revolut · Main' }]) as never },
    currencies: {
      list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }) as never,
      defaultCodes: () => Promise.resolve([]),
    },
    categories: { choices: () => Promise.resolve([{ id: 7, name: 'Transport' }]) as never },
    incomeCategories: { choices: () => Promise.resolve([]) },
  });
  return { similar, saveRule };
}

/** Renders the dialog of `UBER *TRIP PRAGUE` made an expense of Transport. */
async function open(props: Partial<RuleFromRecordDialogProps> = {}) {
  const onSaved = vi.fn();
  const onClose = vi.fn();
  const screen = await render(
    <RuleFromRecordDialog
      transaction={{
        id: 42,
        bank_description: 'UBER *TRIP PRAGUE',
        bank_counterparty: 'Uber BV',
        original_amount: -12.5,
        original_currency: 'EUR',
      }}
      result={{ action: 'create', table: 'expenses', category_id: 7 }}
      onSaved={onSaved}
      onClose={onClose}
      {...props}
    />,
  );
  const dialog = screen.getByRole('dialog', { name: 'Make a rule from UBER *TRIP PRAGUE · -12.50 EUR' });
  await expect.element(dialog.getByRole('checkbox', { name: 'Description' })).toBeVisible();
  return { screen, dialog, onSaved, onClose };
}

describe('RuleFromRecordDialog', () => {
  afterEach(() => localStorage.removeItem('offer-rule-after-new-record'));

  it('step 1 shows the first rows, Show more the others, with the checks of conditionDraft, and Next disabled without a checked row', async () => {
    installApi();
    const { dialog } = await open();
    const conditions = dialog.getByRole('group', { name: 'Conditions' });
    const names = () =>
      conditions
        .getByRole('checkbox')
        .elements()
        .map((box) => document.querySelector(`label[for="${box.id}"]`)?.textContent ?? '');

    expect(names()).toEqual(['Description', 'Counterparty', 'Bank Category', 'Institution']);
    await expect.element(conditions.getByRole('checkbox', { name: 'Description' })).toBeChecked();
    await expect.element(conditions.getByRole('checkbox', { name: 'Counterparty' })).not.toBeChecked();
    await expect
      .element(conditions.getByRole('textbox', { name: 'Description value' }))
      .toHaveValue('UBER *TRIP PRAGUE');
    await expect
      .element(conditions.getByRole('combobox', { name: 'Description operator' }))
      .toHaveTextContent('contains');

    await dialog.getByRole('button', { name: 'Show more' }).click();
    expect(names()).toEqual([
      'Description',
      'Counterparty',
      'Bank Category',
      'Institution',
      'Reference',
      'Amount',
      'Account',
    ]);
    await expect.element(conditions.getByRole('combobox', { name: 'Amount operator' })).toHaveTextContent('equals');

    const next = dialog.getByRole('button', { name: 'Next' });
    await expect.element(next).toBeEnabled();
    await conditions.getByRole('checkbox', { name: 'Description' }).click();
    await expect.element(next).toBeDisabled();
  });

  it('step 1 lists New rule and the rules similar gives for the checked rows, asked again when the checks change', async () => {
    const similar = vi.fn<Api['rules']['similar']>((_id, conditions) =>
      Promise.resolve(conditions.length === 1 ? [taxi] : []),
    );
    installApi({ similar });
    const { dialog } = await open();
    const rules = dialog.getByRole('radiogroup', { name: 'Rule' });

    await expect.element(rules.getByRole('radio', { name: 'Taxi' })).toBeVisible();
    await expect.element(rules.getByText('Description contains one of "Bolt", "Liftago"')).toBeVisible();
    await expect.element(rules.getByRole('radio', { name: 'New rule' })).toBeChecked();
    expect(similar).toHaveBeenLastCalledWith(
      42,
      [{ field: 'description', operator: 'contains', values: ['UBER *TRIP PRAGUE'] }],
      { action: 'create', table: 'expenses', category_id: 7 },
    );

    await dialog.getByRole('checkbox', { name: 'Counterparty' }).click();
    await expect.element(rules.getByRole('radio', { name: 'Taxi' })).not.toBeInTheDocument();
    expect(similar).toHaveBeenLastCalledWith(
      42,
      [
        { field: 'description', operator: 'contains', values: ['UBER *TRIP PRAGUE'] },
        { field: 'counterparty', operator: 'contains', values: ['Uber BV'] },
      ],
      { action: 'create', table: 'expenses', category_id: 7 },
    );
    await expect
      .element(rules.getByRole('radio', { name: 'New rule' }))
      .toHaveAccessibleDescription('Expense · Transport');
  });

  it('Next with New rule shows the form with the name of the first checked value, the checked conditions, the result of the record or Ignore, level Sure, and no auto approval', async () => {
    installApi();
    const { dialog } = await open();
    await dialog.getByRole('checkbox', { name: 'Institution' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('UBER *TRIP PRAGUE');
    await expect.element(dialog.getByRole('textbox', { name: 'Priority' })).toHaveValue('0');
    const first = dialog.getByRole('group', { name: 'Condition 1' });
    await expect.element(first.getByRole('combobox', { name: 'Field' })).toHaveTextContent('Description');
    await expect.element(first.getByRole('combobox', { name: 'Operator' })).toHaveTextContent('contains');
    await expect.element(first.getByRole('textbox', { name: 'Value' })).toHaveValue('UBER *TRIP PRAGUE');
    const second = dialog.getByRole('group', { name: 'Condition 2' });
    await expect.element(second.getByRole('combobox', { name: 'Field' })).toHaveTextContent('Institution');
    await expect.element(second.getByRole('button', { name: 'Revolut' })).toBeVisible();
    await expect.element(dialog.getByRole('group', { name: 'Condition 3' })).not.toBeInTheDocument();
    const card = dialog.getByRole('group', { name: 'Result 1' });
    await expect.element(card.getByRole('combobox', { name: 'Result *' })).toHaveTextContent('Expense');
    await expect.element(card.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Transport');
    await expect.element(dialog.getByRole('radio', { name: 'Sure' })).toBeChecked();
    await expect.element(dialog.getByRole('checkbox', { name: 'Enable auto approval' })).not.toBeChecked();
  });

  it('Next with New rule of an ignored transaction has the result Ignore', async () => {
    installApi();
    const { dialog } = await open({ result: { action: 'ignore' } });
    await dialog.getByRole('button', { name: 'Next' }).click();

    const card = dialog.getByRole('group', { name: 'Result 1' });
    await expect.element(card.getByRole('combobox', { name: 'Result *' })).toHaveTextContent('Ignore');
  });

  it('Next with a rule shows its form as stored, with each checked value added to its condition of the field, contains becoming contains one of, and the badge New on each added value', async () => {
    const stored = rule(3, {
      conditions: [
        { field: 'description', operator: 'contains', values: ['Bolt'] },
        { field: 'institution', operator: 'is one of', values: [2] },
      ],
    });
    installApi({ similar: () => Promise.resolve([stored]) });
    const { dialog } = await open();
    await dialog.getByRole('checkbox', { name: 'Institution' }).click();
    await dialog.getByRole('radio', { name: 'Taxi' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Taxi');
    await expect.element(dialog.getByRole('textbox', { name: 'Priority' })).toHaveValue('10');
    await expect.element(dialog.getByRole('radio', { name: 'Suggestion' })).toBeChecked();
    const first = dialog.getByRole('group', { name: 'Condition 1' });
    await expect.element(first.getByRole('combobox', { name: 'Operator' })).toHaveTextContent('contains one of');
    /** The text of the tag of a value: the value, and `New` when it was added. */
    const tag = (value: string) =>
      first.getByRole('button', { name: `Remove ${value}` }).element().parentElement?.textContent;
    expect(tag('Bolt')).toBe('Bolt');
    expect(tag('UBER *TRIP PRAGUE')).toBe('UBER *TRIP PRAGUENew');
    const second = dialog.getByRole('group', { name: 'Condition 2' });
    await expect.element(second.getByRole('button', { name: '2 selected' })).toBeVisible();
    await expect.element(second.getByRole('list', { name: 'Added values' })).toHaveTextContent('RevolutNew');
    await expect.element(dialog.getByRole('group', { name: 'Condition 3' })).not.toBeInTheDocument();
  });

  it('Back keeps step 1, and step 2 when step 1 did not change; a change of step 1 fills step 2 again', async () => {
    installApi();
    const { dialog } = await open();
    await dialog.getByRole('button', { name: 'Show more' }).click();
    await dialog.getByRole('checkbox', { name: 'Reference' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Rides');

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByRole('checkbox', { name: 'Reference' })).toBeChecked();
    await expect.element(dialog.getByRole('checkbox', { name: 'Description' })).toBeChecked();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('Rides');

    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('checkbox', { name: 'Description' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveValue('R-77');
    const first = dialog.getByRole('group', { name: 'Condition 1' });
    await expect.element(first.getByRole('combobox', { name: 'Field' })).toHaveTextContent('Reference');
    await expect.element(dialog.getByRole('group', { name: 'Condition 2' })).not.toBeInTheDocument();
  });

  describe('Save', () => {
    const asks = { saved: false as const, approves: 3, ignores: 0, reviews: 0 };
    const done = { approved: 3, ignored: 0, failed: 0, approval_id: 9 };

    it('Save saves the rule as on Classification Rules, with its question when it would approve transactions on Pending', async () => {
      const saveRule = vi.fn<SaveRule>((_id, _values, options) =>
        Promise.resolve({
          ok: true,
          data: options?.confirmed ? { saved: true, rule: taxi, reviews: 0, auto_approved: done } : asks,
        }),
      );
      installApi({ saveRule });
      const { screen, dialog, onSaved } = await open();
      await dialog.getByRole('button', { name: 'Next' }).click();
      await dialog.getByRole('checkbox', { name: 'Enable auto approval' }).click();
      await dialog.getByRole('button', { name: 'Save' }).click();

      const question = screen.getByRole('dialog', { name: 'Approve 3 transactions?' });
      await question.getByRole('button', { name: 'Save and Approve' }).click();

      await expect.poll(() => onSaved.mock.calls).toEqual([[{ reviews: 0, approved: done }]]);
      expect(saveRule).toHaveBeenLastCalledWith(
        null,
        {
          name: 'UBER *TRIP PRAGUE',
          enabled: true,
          conditions: [{ field: 'description', operator: 'contains', values: ['UBER *TRIP PRAGUE'] }],
          results: [{ action: 'create', table: 'expenses', category_id: 7 }],
          level: 'sure',
          auto_approve: true,
          priority: 0,
        },
        { confirmed: true },
      );
    });

    it('Save of a rule it was added to saves that rule, and a refusal stays in the form', async () => {
      const saveRule = vi.fn<SaveRule>(() =>
        Promise.resolve({ ok: false, issues: [{ field: 'name', message: 'Rule "Taxi" already exists' }] }),
      );
      installApi({ similar: () => Promise.resolve([taxi]), saveRule });
      const { dialog, onSaved } = await open();
      await dialog.getByRole('radio', { name: 'Taxi' }).click();
      await dialog.getByRole('button', { name: 'Next' }).click();
      await dialog.getByRole('button', { name: 'Save' }).click();

      await expect.element(dialog.getByText('Rule "Taxi" already exists')).toBeVisible();
      expect(saveRule).toHaveBeenCalledWith(
        3,
        expect.objectContaining({
          name: 'Taxi',
          conditions: [
            { field: 'description', operator: 'contains one of', values: ['Bolt', 'Liftago', 'UBER *TRIP PRAGUE'] },
          ],
        }),
      );
      expect(onSaved).not.toHaveBeenCalled();
    });
  });

  it("Don't offer this again with Cancel or Save turns the setting off, and is not shown when opened from the details", async () => {
    installApi();
    const offered = await open({ offered: true });
    await offered.dialog.getByRole('checkbox', { name: "Don't offer this again" }).click();
    await offered.dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(offered.onClose).toHaveBeenCalled();
    expect(localStorage.getItem('offer-rule-after-new-record')).toBe('off');
    await offered.screen.unmount();

    localStorage.removeItem('offer-rule-after-new-record');
    const saved = await open({ offered: true });
    await saved.dialog.getByRole('checkbox', { name: "Don't offer this again" }).click();
    await saved.dialog.getByRole('button', { name: 'Next' }).click();
    await saved.dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => saved.onSaved.mock.calls.length).toBe(1);
    expect(localStorage.getItem('offer-rule-after-new-record')).toBe('off');
    await saved.screen.unmount();

    localStorage.removeItem('offer-rule-after-new-record');
    const details = await open();
    await expect
      .element(details.dialog.getByRole('checkbox', { name: "Don't offer this again" }))
      .not.toBeInTheDocument();
    await details.dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(localStorage.getItem('offer-rule-after-new-record')).toBeNull();
  });
});
