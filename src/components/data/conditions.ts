import type { SelectOption } from '../base';

/** The kind of a field of a condition: it decides the operators and the input of the value. */
export type ConditionFieldKind = 'text' | 'number' | 'choice' | 'date';

/** A field a condition can read, with the operators it takes and, for a choice, what can be chosen. */
export type ConditionFieldOption = {
  value: string;
  label: string;
  kind: ConditionFieldKind;
  operators: readonly string[];
  choices?: readonly SelectOption<string>[];
};

/** A condition as the editor holds it: every value as text. */
export type ConditionDraft = { field: string; operator: string; values: string[] };

/** The operator a field of a kind starts with, when it takes it. */
const STARTS_WITH: Record<ConditionFieldKind, string> = {
  text: 'contains',
  number: 'equals',
  choice: 'is one of',
  date: 'after',
};

/** The operator a condition of a field starts with: the usual one of its kind, else its first. */
export function startOperator(field: ConditionFieldOption): string {
  return field.operators.includes(STARTS_WITH[field.kind]) ? STARTS_WITH[field.kind] : (field.operators[0] ?? '');
}

/** The operators that compare numbers; on a text field and a number field the others compare text. */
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

/** The operators that take two values: the ends of what they fit or leave out. */
export const RANGE_OPERATORS: readonly string[] = ['between', 'is not between'];

/**
 * What the values of a condition are, which decides their input: on a text field and a number field a number
 * operator takes numbers and the others text; a choice and a date field take their own.
 */
export function valueKind(kind: ConditionFieldKind, operator: string): ConditionFieldKind {
  if (kind !== 'text' && kind !== 'number') return kind;
  return NUMBER_OPERATORS.includes(operator) ? 'number' : 'text';
}
