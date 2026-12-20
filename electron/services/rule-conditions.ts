import { ruleFields } from '@db';
import type { RuleField, RuleOperator } from '@db';
import type { TransactionDto } from './transactions';

export type RuleFieldKind = 'text' | 'number' | 'choice' | 'date';

export type RuleValue = string | number;

export type RuleCondition = { field: RuleField; operator: RuleOperator; values: RuleValue[] };

export type RuleTransaction = Omit<
  TransactionDto,
  'id' | 'created_at' | 'updated_at' | 'origin' | 'time' | 'bank_time' | 'ignored_at'
> & { institution_id: number };

type FieldSpec = { label: string; kind: RuleFieldKind; column: keyof RuleTransaction };

export const RULE_FIELDS: Record<RuleField, FieldSpec> = {
  description: { label: 'Description', kind: 'text', column: 'bank_description' },
  counterparty: { label: 'Counterparty', kind: 'text', column: 'bank_counterparty' },
  counterparty_account: { label: 'Counterparty Account', kind: 'text', column: 'bank_counterparty_account' },
  bank_category: { label: 'Bank Category', kind: 'text', column: 'bank_category' },
  transaction_type: { label: 'Transaction Type', kind: 'text', column: 'bank_transaction_type' },
  direction: { label: 'Direction', kind: 'text', column: 'bank_direction' },
  bank_status: { label: 'Bank Status', kind: 'text', column: 'bank_status' },
  reference: { label: 'Reference', kind: 'text', column: 'bank_reference' },
  transaction_id: { label: 'Transaction ID', kind: 'text', column: 'bank_transaction_id' },
  variable_symbol: { label: 'Variable Symbol', kind: 'text', column: 'bank_variable_symbol' },
  constant_symbol: { label: 'Constant Symbol', kind: 'text', column: 'bank_constant_symbol' },
  specific_symbol: { label: 'Specific Symbol', kind: 'text', column: 'bank_specific_symbol' },
  commission_type: { label: 'Commission Type', kind: 'text', column: 'bank_commission_type' },
  commission_description: { label: 'Commission Description', kind: 'text', column: 'bank_commission_description' },
  external_commission: { label: 'External Commission', kind: 'text', column: 'bank_external_commission' },
  asset: { label: 'Asset', kind: 'text', column: 'bank_asset' },
  amount: { label: 'Amount', kind: 'number', column: 'original_amount' },
  bank_original_amount: { label: 'Bank Original Amount', kind: 'number', column: 'bank_original_amount' },
  exchange_rate: { label: 'Exchange Rate', kind: 'number', column: 'bank_exchange_rate' },
  balance_after: { label: 'Balance After', kind: 'number', column: 'bank_balance_after' },
  commission: { label: 'Commission', kind: 'number', column: 'bank_commission_amount' },
  counterparty_amount: { label: 'Counterparty Amount', kind: 'number', column: 'bank_counterparty_amount' },
  quantity: { label: 'Quantity', kind: 'number', column: 'bank_quantity' },
  price: { label: 'Price', kind: 'number', column: 'bank_price' },
  institution: { label: 'Institution', kind: 'choice', column: 'institution_id' },
  account: { label: 'Account', kind: 'choice', column: 'account_id' },
  currency: { label: 'Currency', kind: 'choice', column: 'original_currency' },
  bank_original_currency: { label: 'Bank Original Currency', kind: 'choice', column: 'bank_original_currency' },
  commission_currency: { label: 'Commission Currency', kind: 'choice', column: 'bank_commission_currency' },
  counterparty_currency: { label: 'Counterparty Currency', kind: 'choice', column: 'bank_counterparty_currency' },
  date: { label: 'Date', kind: 'date', column: 'date' },
};

const comparableText = (value: unknown): string => String(value).trim().toLowerCase();

const inCents = (value: unknown): number => Math.round(Number(value) * 100);

const hasNoValue = (value: unknown): boolean => value == null || (typeof value === 'string' && value.trim() === '');

const FIT_WITHOUT_VALUE: readonly RuleOperator[] = [
  'is empty',
  'is not',
  'is not one of',
  'does not contain',
  'does not contain any of',
  'does not start with',
  'does not start with any of',
  'does not end with',
  'does not end with any of',
  'does not equal',
  'is less or equal',
  'is greater or equal',
  'is not between',
];

const TEXT_HOLDS = {
  contains: (text: string, part: string) => text.includes(part),
  starts: (text: string, part: string) => text.startsWith(part),
  ends: (text: string, part: string) => text.endsWith(part),
} as const;

const PART_OPERATORS: Partial<Record<RuleOperator, { holds: keyof typeof TEXT_HOLDS; negative: boolean }>> = {
  contains: { holds: 'contains', negative: false },
  'does not contain': { holds: 'contains', negative: true },
  'contains one of': { holds: 'contains', negative: false },
  'does not contain any of': { holds: 'contains', negative: true },
  'starts with': { holds: 'starts', negative: false },
  'does not start with': { holds: 'starts', negative: true },
  'starts with one of': { holds: 'starts', negative: false },
  'does not start with any of': { holds: 'starts', negative: true },
  'ends with': { holds: 'ends', negative: false },
  'does not end with': { holds: 'ends', negative: true },
  'ends with one of': { holds: 'ends', negative: false },
  'does not end with any of': { holds: 'ends', negative: true },
};

const LIST_OPERATORS: readonly RuleOperator[] = [
  'is one of',
  'is not one of',
  'contains one of',
  'does not contain any of',
  'starts with one of',
  'does not start with any of',
  'ends with one of',
  'does not end with any of',
];

export const NUMBER_OPERATORS: readonly RuleOperator[] = [
  'equals',
  'does not equal',
  'greater than',
  'less than',
  'between',
  'is less or equal',
  'is greater or equal',
  'is not between',
];

const RANGE_OPERATORS: readonly RuleOperator[] = ['between', 'is not between'];

const comparesAsNumber = (kind: RuleFieldKind, operator: RuleOperator): boolean =>
  (kind === 'text' || kind === 'number') && NUMBER_OPERATORS.includes(operator);

const WHOLE_NUMBER_TEXT = /^[-+]?(\d+(\.\d*)?|\.\d+)$/;

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  const text = String(value).trim();
  return WHOLE_NUMBER_TEXT.test(text) ? Number(text) : undefined;
}

function compare(kind: RuleFieldKind, numeric: boolean, a: unknown, b: unknown): number {
  if (numeric) return inCents(a) - inCents(b);
  if (kind === 'text' || kind === 'number') {
    const [x, y] = [comparableText(a), comparableText(b)];
    return x === y ? 0 : x < y ? -1 : 1;
  }
  return a === b ? 0 : String(a) < String(b) ? -1 : 1;
}

export function fits(condition: RuleCondition, transaction: RuleTransaction): boolean {
  const { operator, values } = condition;
  const { kind, column } = RULE_FIELDS[condition.field];
  const stored = transaction[column];
  if (hasNoValue(stored)) return FIT_WITHOUT_VALUE.includes(operator);
  const numeric = comparesAsNumber(kind, operator);
  const value = numeric ? asNumber(stored) : stored;
  const notANumber = value === undefined;
  if (notANumber) return FIT_WITHOUT_VALUE.includes(operator);
  const [first, second] = values;
  const order = (other: unknown) => compare(kind, numeric, value, other);
  const part = PART_OPERATORS[operator];
  if (part) {
    const held = values.some((one) => TEXT_HOLDS[part.holds](comparableText(value), comparableText(one)));
    return part.negative ? !held : held;
  }
  switch (operator) {
    case 'is empty':
      return false;
    case 'is not empty':
      return true;
    case 'is':
    case 'equals':
      return order(first) === 0;
    case 'is not':
    case 'does not equal':
      return order(first) !== 0;
    case 'is one of':
      return values.some((one) => order(one) === 0);
    case 'is not one of':
      return values.every((one) => order(one) !== 0);
    case 'greater than':
    case 'after':
      return order(first) > 0;
    case 'less than':
    case 'before':
      return order(first) < 0;
    case 'is less or equal':
      return order(first) <= 0;
    case 'is greater or equal':
      return order(first) >= 0;
    case 'between':
      return order(first) >= 0 && order(second) <= 0;
    case 'is not between':
      return order(first) < 0 || order(second) > 0;
    default:
      return false;
  }
}

export type RuleNames = {
  institution: (id: number) => string | undefined;
  account: (id: number) => string | undefined;
};

export const DELETED = 'Deleted';

export function reasonOf(condition: RuleCondition, names: RuleNames): string {
  const { label, kind } = RULE_FIELDS[condition.field];
  const numeric = comparesAsNumber(kind, condition.operator);
  const shown = (value: RuleValue): string => {
    if (numeric || kind === 'date') return String(value);
    const named =
      condition.field === 'institution' || condition.field === 'account'
        ? names[condition.field](Number(value))
        : String(value);
    return named === undefined ? DELETED : `"${named}"`;
  };
  const values = condition.values.map(shown);
  const text = RANGE_OPERATORS.includes(condition.operator) ? values.join(' and ') : values.join(', ');
  return [label, condition.operator, text].filter((part) => part !== '').join(' ');
}

const TEXT_OPERATORS: readonly RuleOperator[] = [
  'is',
  'is not',
  'is one of',
  'is not one of',
  'is empty',
  'is not empty',
  'contains',
  'does not contain',
  'contains one of',
  'does not contain any of',
  'starts with',
  'does not start with',
  'starts with one of',
  'does not start with any of',
  'ends with',
  'does not end with',
  'ends with one of',
  'does not end with any of',
];

const EMPTINESS_OPERATORS: readonly RuleOperator[] = ['is empty', 'is not empty'];

export const RULE_OPERATORS: Record<RuleFieldKind, readonly RuleOperator[]> = {
  text: [...TEXT_OPERATORS, ...NUMBER_OPERATORS],
  number: [
    ...NUMBER_OPERATORS,
    ...EMPTINESS_OPERATORS,
    ...TEXT_OPERATORS.filter((operator) => !EMPTINESS_OPERATORS.includes(operator)),
  ],
  choice: ['is one of', 'is not one of'],
  date: ['before', 'after', 'between'],
};

export function valueCount(operator: RuleOperator): 'none' | 'one' | 'two' | 'many' {
  if (operator === 'is empty' || operator === 'is not empty') return 'none';
  if (RANGE_OPERATORS.includes(operator)) return 'two';
  if (LIST_OPERATORS.includes(operator)) return 'many';
  return 'one';
}

const COUNT_TEXT = {
  none: 'takes no value',
  one: 'takes one value',
  two: 'takes two values',
  many: 'takes one value or more',
} as const;

function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const isNumber = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value);

function ofKind(field: RuleField, operator: RuleOperator, value: unknown): boolean {
  const { kind } = RULE_FIELDS[field];
  if (kind === 'text' || kind === 'number')
    return NUMBER_OPERATORS.includes(operator) ? isNumber(value) : typeof value === 'string' && value.trim() !== '';
  if (kind === 'date') return isCalendarDate(value);
  if (field === 'institution' || field === 'account') return Number.isInteger(value) && (value as number) > 0;
  return typeof value === 'string' && value.trim() !== '';
}

const KIND_ISSUE_TEXT: Record<RuleFieldKind, string> = {
  text: 'takes text',
  number: 'takes numbers',
  choice: 'takes values of its list',
  date: 'takes dates as YYYY-MM-DD',
};

export const errorNoCondition = 'A rule needs a condition';

export function conditionIssue(condition: unknown, index: number): string | undefined {
  const name = `Condition ${index + 1}`;
  const { field, operator, values } = (condition ?? {}) as Record<string, unknown>;
  const known = typeof field === 'string' && (ruleFields as readonly string[]).includes(field);
  const spec = known ? RULE_FIELDS[field as RuleField] : undefined;
  if (!spec) return `${name}: unknown field "${String(field)}"`;
  if (!RULE_OPERATORS[spec.kind].includes(operator as RuleOperator))
    return `${name}: ${spec.label} does not take "${String(operator)}"`;
  const list = Array.isArray(values) ? values : [];
  const count = valueCount(operator as RuleOperator);
  const counted = { none: list.length === 0, one: list.length === 1, two: list.length === 2, many: list.length > 0 };
  const named = `${name}: operator "${String(operator)}"`;
  if (!Array.isArray(values) || !counted[count]) return `${named} ${COUNT_TEXT[count]}`;
  if (!list.every((value) => ofKind(field as RuleField, operator as RuleOperator, value))) {
    if (spec.kind === 'text' || spec.kind === 'number')
      return `${named} ${NUMBER_OPERATORS.includes(operator as RuleOperator) ? 'takes only numbers' : 'takes only text'}`;
    return `${name}: ${spec.label} ${KIND_ISSUE_TEXT[spec.kind]}`;
  }
  const numeric = comparesAsNumber(spec.kind, operator as RuleOperator);
  const rangeWithLargerValueFirst =
    RANGE_OPERATORS.includes(operator as RuleOperator) && compare(spec.kind, numeric, list[0], list[1]) > 0;
  if (rangeWithLargerValueFirst)
    return `${named} takes the ${spec.kind === 'date' ? 'earlier date' : 'smaller value'} first`;
  return undefined;
}

export type ConditionDraft = {
  field: RuleField;
  operator: RuleOperator;
  values: string[];
  primary: boolean;
  checked: boolean;
};

const PRIMARY_FIELDS: readonly [RuleField, RuleOperator][] = [
  ['description', 'contains'],
  ['counterparty', 'contains'],
  ['bank_category', 'is one of'],
  ['transaction_type', 'is one of'],
  ['institution', 'is one of'],
];

const DRAFT_OPERATOR_OF_OTHER_FIELDS: Record<RuleFieldKind, RuleOperator> = {
  text: 'is one of',
  number: 'equals',
  choice: 'is one of',
  date: 'between',
};

export function conditionDraft(transaction: RuleTransaction): ConditionDraft[] {
  const primary = new Map(PRIMARY_FIELDS);
  const fields = [
    ...PRIMARY_FIELDS.map(([field]) => field),
    ...(Object.keys(RULE_FIELDS) as RuleField[]).filter((field) => !primary.has(field)),
  ];
  const rows = fields.flatMap((field): ConditionDraft[] => {
    const { kind, column } = RULE_FIELDS[field];
    const value = transaction[column];
    if (hasNoValue(value)) return [];
    const operator = primary.get(field) ?? DRAFT_OPERATOR_OF_OTHER_FIELDS[kind];
    const text = String(value);
    return [
      {
        field,
        operator,
        values: valueCount(operator) === 'two' ? [text, text] : [text],
        primary: primary.has(field),
        checked: false,
      },
    ];
  });
  const checkedAtFirst =
    rows.find((row) => row.field === 'description') ?? rows.find((row) => row.field === 'counterparty');
  if (checkedAtFirst) checkedAtFirst.checked = true;
  return rows;
}

const LIST_FORM_OF_POSITIVE_OPERATOR: Partial<Record<RuleOperator, RuleOperator>> = {
  'is one of': 'is one of',
  'contains one of': 'contains one of',
  'starts with one of': 'starts with one of',
  'ends with one of': 'ends with one of',
  is: 'is one of',
  contains: 'contains one of',
  'starts with': 'starts with one of',
  'ends with': 'ends with one of',
};

function valuesKind({ field, operator }: Pick<RuleCondition, 'field' | 'operator'>): RuleFieldKind {
  const { kind } = RULE_FIELDS[field];
  if (kind !== 'text' && kind !== 'number') return kind;
  return comparesAsNumber(kind, operator) ? 'number' : 'text';
}

export function takes(stored: RuleCondition, added: Pick<RuleCondition, 'field' | 'operator'>): boolean {
  return (
    stored.field === added.field &&
    LIST_FORM_OF_POSITIVE_OPERATOR[stored.operator] !== undefined &&
    LIST_FORM_OF_POSITIVE_OPERATOR[added.operator] !== undefined &&
    valuesKind(stored) === valuesKind(added)
  );
}

export function takesAll(rule: RuleCondition[], added: RuleCondition[], transaction: RuleTransaction): boolean {
  const taken = new Set<number>();
  for (const condition of added) {
    const at = rule.findIndex((stored, index) => !taken.has(index) && takes(stored, condition));
    if (at < 0) return false;
    taken.add(at);
  }
  return rule.every((stored, index) => taken.has(index) || fits(stored, transaction));
}
