import type { SelectOption } from '../base';

export type ConditionFieldKind = 'text' | 'number' | 'choice' | 'date';

export type ConditionFieldOption = {
  value: string;
  label: string;
  kind: ConditionFieldKind;
  operators: readonly string[];
  choices?: readonly SelectOption<string>[];
};

export type ConditionDraft = { field: string; operator: string; values: string[] };

const USUAL_START_OPERATOR_OF_KIND: Record<ConditionFieldKind, string> = {
  text: 'contains',
  number: 'equals',
  choice: 'is one of',
  date: 'after',
};

export function startOperator(field: ConditionFieldOption): string {
  return field.operators.includes(USUAL_START_OPERATOR_OF_KIND[field.kind])
    ? USUAL_START_OPERATOR_OF_KIND[field.kind]
    : (field.operators[0] ?? '');
}

export const NUMBER_OPERATORS: readonly string[] = [
  'equals',
  'does not equal',
  'greater than',
  'less than',
  'between',
  'is less or equal',
  'is greater or equal',
  'is not between',
];

export const RANGE_OPERATORS: readonly string[] = ['between', 'is not between'];

export function valueKind(kind: ConditionFieldKind, operator: string): ConditionFieldKind {
  if (kind !== 'text' && kind !== 'number') return kind;
  return NUMBER_OPERATORS.includes(operator) ? 'number' : 'text';
}
