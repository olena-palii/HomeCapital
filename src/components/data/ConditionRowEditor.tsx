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

const NO_VALUE_OPERATORS = ['is empty', 'is not empty'];
const LIST_OPERATORS = [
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
        const focusStaysInBoxSuchAsOnAdd = event.currentTarget.contains(event.relatedTarget);
        if (!focusStaysInBoxSuchAsOnAdd) add();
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
  index: number;
  fields: readonly ConditionFieldOption[];
  canRemove: boolean;
  added?: readonly string[];
  onChange: (next: ConditionDraft) => void;
  onRemove: () => void;
};

const newBadge = <StatusBadge kind="success" variant="soft" icon={Plus} label="New" />;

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
  const input = valueKind(kind, condition.operator);
  const noValue = NO_VALUE_OPERATORS.includes(condition.operator);
  const tagged = input === 'text' && LIST_OPERATORS.includes(condition.operator);
  const tags = tagged ? condition.values.filter((value) => value.trim() !== '') : [];
  const set = (values: string[]) => onChange({ ...condition, values });
  const addedChoices = kind === 'choice' ? condition.values.filter((value) => added.includes(value)) : [];

  const changeField = (value: string) => {
    const next = fields.find((each) => each.value === value);
    if (!next) return;
    const operator =
      next.kind === kind && next.operators.includes(condition.operator) ? condition.operator : startOperator(next);
    const listOf = (options?: ConditionFieldOption['choices']) =>
      (options ?? []).map((option) => `${option.value}\t${option.label}`).join('\n');
    const sameChoiceList = listOf(next.choices) === listOf(field?.choices);
    const keepsValues = next.kind === kind && (kind !== 'choice' || sameChoiceList);
    onChange({ field: value, operator, values: keepsValues ? condition.values : [] });
  };

  const changeOperator = (operator: string) => {
    let values = condition.values;
    const switchesBetweenTextAndNumber = valueKind(kind, operator) !== input;
    if (NO_VALUE_OPERATORS.includes(operator) || switchesBetweenTextAndNumber) values = [];
    else if (RANGE_OPERATORS.includes(operator)) values = [condition.values[0] ?? '', condition.values[1] ?? ''];
    else if (LIST_OPERATORS.includes(operator)) values = condition.values.filter((value) => value.trim() !== '');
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
