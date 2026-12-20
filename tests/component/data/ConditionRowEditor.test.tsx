import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser } from 'vitest/browser';
import { ConditionRowEditor } from '../../../src/components/data';
import type { ConditionDraft, ConditionFieldOption } from '../../../src/components/data';

const currencies = [
  { value: 'EUR', label: 'EUR' },
  { value: 'USD', label: 'USD' },
];

const choicesOfTwoListsWithTheSameIdsAndTwoFieldsOfCurrencies: ConditionFieldOption[] = [
  {
    value: 'account',
    label: 'Account',
    kind: 'choice',
    operators: ['is one of'],
    choices: [{ value: '1', label: 'Black' }],
  },
  {
    value: 'bank_original_currency',
    label: 'Bank Original Currency',
    kind: 'choice',
    operators: ['is one of'],
    choices: currencies,
  },
  { value: 'currency', label: 'Currency', kind: 'choice', operators: ['is one of'], choices: currencies },
  {
    value: 'institution',
    label: 'Institution',
    kind: 'choice',
    operators: ['is one of'],
    choices: [{ value: '1', label: 'Monobank' }],
  },
];

async function conditionOnChangeAnswersAfterSettingTheField(condition: ConditionDraft, field: string) {
  const onChange = vi.fn();
  const screen = await render(
    <ConditionRowEditor
      condition={condition}
      index={0}
      fields={choicesOfTwoListsWithTheSameIdsAndTwoFieldsOfCurrencies}
      canRemove={false}
      onChange={onChange}
      onRemove={() => {}}
    />,
  );
  await screen.getByRole('combobox', { name: 'Field' }).click();
  await browser.getByRole('option', { name: field, exact: true }).click();
  await screen.unmount();
  return onChange.mock.lastCall?.[0] as ConditionDraft;
}

describe('ConditionRowEditor', () => {
  it('a field of another list of choices starts with no value, and one of the same list keeps them', async () => {
    expect(
      await conditionOnChangeAnswersAfterSettingTheField(
        { field: 'institution', operator: 'is one of', values: ['1'] },
        'Account',
      ),
    ).toEqual({
      field: 'account',
      operator: 'is one of',
      values: [],
    });
    expect(
      await conditionOnChangeAnswersAfterSettingTheField(
        { field: 'currency', operator: 'is one of', values: ['EUR'] },
        'Bank Original Currency',
      ),
    ).toEqual({
      field: 'bank_original_currency',
      operator: 'is one of',
      values: ['EUR'],
    });
  });

  it('an operator of a list of text takes its values in the tag input of is one of', async () => {
    const onChange = vi.fn();
    const description: ConditionFieldOption = {
      value: 'description',
      label: 'Description',
      kind: 'text',
      operators: ['contains', 'contains one of', 'does not end with any of'],
    };
    const screen = await render(
      <ConditionRowEditor
        condition={{ field: 'description', operator: 'contains one of', values: ['LIDL'] }}
        index={0}
        fields={[description]}
        canRemove={false}
        onChange={onChange}
        onRemove={() => {}}
      />,
    );

    await expect.element(screen.getByText('LIDL')).toBeVisible();
    await screen.getByRole('textbox', { name: 'Add value' }).fill('ALBERT');
    await screen.getByRole('button', { name: 'Add', exact: true }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      field: 'description',
      operator: 'contains one of',
      values: ['LIDL', 'ALBERT'],
    });

    await screen.getByRole('combobox', { name: 'Operator' }).click();
    await browser.getByRole('option', { name: 'does not end with any of', exact: true }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      field: 'description',
      operator: 'does not end with any of',
      values: ['LIDL'],
    });
  });

  it('a value typed in the tag input is added when the box is left without Enter or Add', async () => {
    const onChange = vi.fn();
    const description: ConditionFieldOption = {
      value: 'description',
      label: 'Description',
      kind: 'text',
      operators: ['contains one of'],
    };
    const screen = await render(
      <ConditionRowEditor
        condition={{ field: 'description', operator: 'contains one of', values: ['LIDL'] }}
        index={0}
        fields={[description]}
        canRemove={false}
        onChange={onChange}
        onRemove={() => {}}
      />,
    );

    await screen.getByRole('textbox', { name: 'Add value' }).fill('ALBERT');
    await screen.getByText('LIDL').click();

    expect(onChange).toHaveBeenLastCalledWith({
      field: 'description',
      operator: 'contains one of',
      values: ['LIDL', 'ALBERT'],
    });
    await expect.element(screen.getByRole('textbox', { name: 'Add value' })).toHaveValue('');
  });

  it('a number operator on a text field takes a number box, and a text operator on a number field a text box', async () => {
    const shared = ['contains', 'ends with', 'equals', 'between', 'is not between', 'is greater or equal'];
    const onChange = vi.fn();
    const both: ConditionFieldOption[] = [
      { value: 'bank_category', label: 'Bank Category', kind: 'text', operators: shared },
      { value: 'amount', label: 'Amount', kind: 'number', operators: shared },
    ];
    const editor = (condition: ConditionDraft) => (
      <ConditionRowEditor
        condition={condition}
        index={0}
        fields={both}
        canRemove={false}
        onChange={onChange}
        onRemove={() => {}}
      />
    );
    const screen = await render(editor({ field: 'bank_category', operator: 'between', values: ['3000', '3299'] }));
    await expect.element(screen.getByRole('textbox', { name: 'Minimum' })).toHaveValue('3000');
    await expect.element(screen.getByRole('textbox', { name: 'Maximum' })).toHaveValue('3299');

    await screen.rerender(editor({ field: 'bank_category', operator: 'is not between', values: ['4000', '4999'] }));
    await expect.element(screen.getByRole('textbox', { name: 'Minimum' })).toHaveValue('4000');
    await expect.element(screen.getByRole('textbox', { name: 'Maximum' })).toHaveValue('4999');

    await screen.rerender(editor({ field: 'bank_category', operator: 'is greater or equal', values: ['5411'] }));
    await expect.element(screen.getByRole('textbox', { name: 'Value' })).toHaveAttribute('placeholder', '0.00');

    await screen.rerender(editor({ field: 'amount', operator: 'ends with', values: ['.99'] }));
    await expect.element(screen.getByRole('textbox', { name: 'Value' })).toHaveAttribute('placeholder', 'Enter text');
    await expect.element(screen.getByRole('textbox', { name: 'Value' })).toHaveValue('.99');

    await screen.getByRole('combobox', { name: 'Operator' }).click();
    await browser.getByRole('option', { name: 'equals', exact: true }).click();
    expect(onChange).toHaveBeenLastCalledWith({ field: 'amount', operator: 'equals', values: [] });
  });
});
