import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  AmountInput,
  Button,
  DateField,
  FieldLabelHidden,
  MultiSelect,
  RowIconButton,
  SearchSelect,
  Select,
  StatusBadge,
  TextInput,
} from '../base';
import { RANGE_OPERATORS, startOperator, valueKind } from './conditions';
import type { ConditionDraft, ConditionFieldOption } from './conditions';

const NO_VALUE = ['is empty', 'is not empty'];
/** The operators that take a list of values. */
const SEVERAL = [
  'is one of',
  'is not one of',
  'contains one of',
  'does not contain any of',
  'starts with one of',
  'does not start with any of',
  'ends with one of',
  'does not end with any of',
];

export type TextTagInputProps = {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
};

/**
 * A box that adds a typed value to a list on Enter, on Add, or when the focus leaves it, so Save never loses what was
 * typed; a value already in the list is not added again.
 */
export function TextTagInput({ values, onChange, placeholder }: TextTagInputProps) {
  const [draft, setDraft] = useState('');
  const tags = values.filter((value) => value.trim() !== '');
  const add = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (!tags.includes(trimmed)) onChange([...tags, trimmed]);
    setDraft('');
  };
  return (
    <div
      className="grid w-full grid-cols-2 items-center gap-2"
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          add();
        }
      }}
      onBlur={(event) => {
        // Add takes the value itself; the focus moving to it is not leaving the box.
        if (!event.currentTarget.contains(event.relatedTarget)) add();
      }}
    >
      <TextInput
        aria-label="Add value"
        placeholder={placeholder ?? 'Value, then Enter'}
        value={draft}
        onChange={setDraft}
      />
      <div>
        <Button variant="secondary" onClick={add} disabled={draft.trim() === ''}>
          Add
        </Button>
      </div>
    </div>
  );
}

export type ConditionRowEditorProps = {
  condition: ConditionDraft;
  /** The place of the condition in the rule, from 0: the card is `Condition N`. */
  index: number;
  /** The fields to choose from, in the order to offer them. */
  fields: readonly ConditionFieldOption[];
  /** Whether the card has a remove button: not the only card of a rule. */
  canRemove: boolean;
  /** The values added to the condition that are not saved yet: each has the badge `New`. */
  added?: readonly string[];
  onChange: (next: ConditionDraft) => void;
  onRemove: () => void;
};

/** The badge of a value added to a condition and not saved yet. */
const newBadge = <StatusBadge kind="success" variant="soft" icon={Plus} label="New" />;

/**
 * The card of a condition: Field, a dropdown with search; Operator, the operators of the field; and the input of the
 * value by the operator: a text box, a number box, a date picker, a list of typed values, or a picker of several
 * values. A field of another kind starts with no value. A value of `added` has the badge `New`: beside its tag, or
 * for a choice under the picker, by its name.
 */
export function ConditionRowEditor({
  condition,
  index,
  fields,
  canRemove,
  added = [],
  onChange,
  onRemove,
}: ConditionRowEditorProps) {
  const field = fields.find((each) => each.value === condition.field) ?? fields[0];
  const kind = field?.kind ?? 'text';
  // The input of the values follows the operator: a number operator on a text field takes a number box.
  const input = valueKind(kind, condition.operator);
  const noValue = NO_VALUE.includes(condition.operator);
  const tagged = input === 'text' && SEVERAL.includes(condition.operator);
  const tags = tagged ? condition.values.filter((value) => value.trim() !== '') : [];
  const set = (values: string[]) => onChange({ ...condition, values });
  const addedChoices = kind === 'choice' ? condition.values.filter((value) => added.includes(value)) : [];

  const changeField = (value: string) => {
    const next = fields.find((each) => each.value === value);
    if (!next) return;
    const operator =
      next.kind === kind && next.operators.includes(condition.operator) ? condition.operator : startOperator(next);
    // A choice keeps its values only for a field of the same list: currencies stay currencies, an institution is no account.
    const list = (options?: ConditionFieldOption['choices']) =>
      (options ?? []).map((option) => `${option.value}\t${option.label}`).join('\n');
    const same = next.kind === kind && (kind !== 'choice' || list(next.choices) === list(field?.choices));
    onChange({ field: value, operator, values: same ? condition.values : [] });
  };

  const changeOperator = (operator: string) => {
    let values = condition.values;
    // Values of text and values of numbers are not kept across: an operator of the other kind starts with none.
    if (NO_VALUE.includes(operator) || valueKind(kind, operator) !== input) values = [];
    else if (RANGE_OPERATORS.includes(operator)) values = [condition.values[0] ?? '', condition.values[1] ?? ''];
    else if (SEVERAL.includes(operator)) values = condition.values.filter((value) => value.trim() !== '');
    else if (condition.values.length > 1) values = [condition.values[0] ?? ''];
    onChange({ ...condition, operator, values });
  };

  return (
    <FieldLabelHidden value>
      <div
        role="group"
        aria-label={`Condition ${index + 1}`}
        className="flex w-full flex-col gap-2 rounded-md border border-border bg-surface-muted p-3"
      >
        <div className="flex h-5 items-center justify-between gap-2">
          <span className="font-caption text-text-muted">{`Condition ${index + 1}`}</span>
          {canRemove && (
            <RowIconButton
              icon={Trash2}
              label={`Remove condition ${index + 1}`}
              onClick={onRemove}
              className="-my-1 -mr-1"
            />
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SearchSelect
            label="Field"
            value={condition.field}
            onChange={(value) => {
              if (value) changeField(value);
            }}
            options={fields.map(({ value, label }) => ({ value, label }))}
            placeholder="Field"
            searchPlaceholder="Search field..."
          />
          <Select
            label="Operator"
            value={condition.operator}
            onChange={changeOperator}
            options={(field?.operators ?? []).map((operator) => ({ value: operator, label: operator }))}
          />
        </div>
        {!noValue && (
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            {kind === 'choice' && (
              <MultiSelect
                aria-label="Values"
                value={condition.values}
                onChange={set}
                options={field?.choices ?? []}
                placeholder={`Choose ${(field?.label ?? '').toLowerCase()}`}
              />
            )}
            {addedChoices.length > 0 && (
              <ul aria-label="Added values" className="flex flex-wrap gap-1.5">
                {addedChoices.map((value) => (
                  <li key={value} className="font-caption inline-flex items-center gap-1.5 text-text">
                    {field?.choices?.find((option) => option.value === value)?.label ?? value}
                    {newBadge}
                  </li>
                ))}
              </ul>
            )}
            {tagged && <TextTagInput values={condition.values} onChange={set} />}
            {input === 'text' && !tagged && (
              <div className="grid w-full grid-cols-2 gap-2">
                <TextInput
                  aria-label="Value"
                  placeholder="Enter text"
                  value={condition.values[0] ?? ''}
                  onChange={(value) => set([value])}
                />
              </div>
            )}
            {input === 'number' && RANGE_OPERATORS.includes(condition.operator) && (
              <div className="flex items-center gap-2">
                <div className="w-36">
                  <AmountInput
                    signed
                    aria-label="Minimum"
                    placeholder="Min"
                    value={condition.values[0] ?? ''}
                    onChange={(value) => set([value, condition.values[1] ?? ''])}
                  />
                </div>
                <span className="font-caption text-text-muted">and</span>
                <div className="w-36">
                  <AmountInput
                    signed
                    aria-label="Maximum"
                    placeholder="Max"
                    value={condition.values[1] ?? ''}
                    onChange={(value) => set([condition.values[0] ?? '', value])}
                  />
                </div>
              </div>
            )}
            {input === 'number' && !RANGE_OPERATORS.includes(condition.operator) && (
              <div className="w-40">
                <AmountInput
                  signed
                  aria-label="Value"
                  placeholder="0.00"
                  value={condition.values[0] ?? ''}
                  onChange={(value) => set([value])}
                />
              </div>
            )}
            {kind === 'date' && condition.operator === 'between' && (
              <div className="flex flex-wrap items-center gap-2">
                <DateField
                  aria-label="From date"
                  value={condition.values[0] ?? ''}
                  onChange={(value) => set([value, condition.values[1] ?? ''])}
                />
                <span className="font-caption text-text-muted">and</span>
                <DateField
                  aria-label="To date"
                  value={condition.values[1] ?? ''}
                  onChange={(value) => set([condition.values[0] ?? '', value])}
                />
              </div>
            )}
            {kind === 'date' && condition.operator !== 'between' && (
              <DateField aria-label="Date" value={condition.values[0] ?? ''} onChange={(value) => set([value])} />
            )}
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((value) => (
                  <span
                    key={value}
                    className="font-caption inline-flex items-center gap-1 rounded-full border border-border-strong bg-surface px-2 py-0.5 text-text"
                  >
                    {value}
                    {added.includes(value) && newBadge}
                    <button
                      type="button"
                      aria-label={`Remove ${value}`}
                      onClick={() => set(tags.filter((each) => each !== value))}
                      className="cursor-pointer rounded-full text-text-muted hover:text-text"
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </FieldLabelHidden>
  );
}
