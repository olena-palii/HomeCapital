import { ruleFields } from '@db';
import type { RuleField, RuleOperator } from '@db';
import type { TransactionDto } from './transactions';

/** The kind of a field of a rule: it decides the operators the field takes and the values they compare with. */
export type RuleFieldKind = 'text' | 'number' | 'choice' | 'date';

/** One value of a condition: text, a number, a `YYYY-MM-DD` date, a currency code, or the id of an institution or an account. */
export type RuleValue = string | number;

/** A condition of a rule: the field it reads, how it compares, and the values it compares with. */
export type RuleCondition = { field: RuleField; operator: RuleOperator; values: RuleValue[] };

/** What a condition reads of a transaction: its own values and the institution of its account. */
export type RuleTransaction = Omit<
  TransactionDto,
  'id' | 'created_at' | 'updated_at' | 'origin' | 'time' | 'bank_time' | 'ignored_at'
> & { institution_id: number };

/** A field of a rule: its name, its kind, and the value of a transaction it reads. */
type FieldSpec = { label: string; kind: RuleFieldKind; column: keyof RuleTransaction };

/** Every field of a rule, in the order of `ruleFields`. */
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

/** Text as it is compared: without the spaces around it, in lower case of any alphabet. */
const plain = (value: unknown): string => String(value).trim().toLowerCase();

/** A number as it is compared: in cents. */
const cents = (value: unknown): number => Math.round(Number(value) * 100);

/** Whether a value of a transaction is missing: none, or text of spaces only. */
const missing = (value: unknown): boolean => value == null || (typeof value === 'string' && value.trim() === '');

/** The operators a transaction without the value fits: `is empty` and every negative one. */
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

/** How text holds a value of a condition: contains it, starts with it, or ends with it. */
const HOLDS = {
  contains: (text: string, part: string) => text.includes(part),
  starts: (text: string, part: string) => text.startsWith(part),
  ends: (text: string, part: string) => text.endsWith(part),
} as const;

/**
 * The text operators that compare by a part of the text: how they hold it, whether they take a list, and whether
 * they are negative, fitting a value that holds none of them.
 */
const PARTS: Partial<Record<RuleOperator, { holds: keyof typeof HOLDS; negative: boolean }>> = {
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

/** The operators that take one value or more. */
const LISTS: readonly RuleOperator[] = [
  'is one of',
  'is not one of',
  'contains one of',
  'does not contain any of',
  'starts with one of',
  'does not start with any of',
  'ends with one of',
  'does not end with any of',
];

/** The operators that compare numbers; the others of a text field and a number field compare text. */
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

/** The operators that take two values: the ends of what they fit or leave out. */
const RANGES: readonly RuleOperator[] = ['between', 'is not between'];

/** A whole text that is a number: an optional sign, digits, and decimals after a point. */
const NUMBER_TEXT = /^[-+]?(\d+(\.\d*)?|\.\d+)$/;

/**
 * A value of a transaction as a number operator reads it: a number as it is, a text when the whole text without the
 * spaces around it is a number; none otherwise.
 */
function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  const text = String(value).trim();
  return NUMBER_TEXT.test(text) ? Number(text) : undefined;
}

/**
 * Compares two values: by a number operator at two decimals, else text ignoring case and the spaces around it, a
 * number written without trailing zeros (`-1250.5`), and dates and choices as they are.
 * @returns below zero, zero, or above zero.
 */
function compare(kind: RuleFieldKind, numeric: boolean, a: unknown, b: unknown): number {
  if (numeric) return cents(a) - cents(b);
  if (kind === 'text' || kind === 'number') {
    const [x, y] = [plain(a), plain(b)];
    return x === y ? 0 : x < y ? -1 : 1;
  }
  return a === b ? 0 : String(a) < String(b) ? -1 : 1;
}

/**
 * Whether a condition fits a transaction. A transaction without the value fits `is empty` and every negative
 * operator, and no other one. An operator of a list fits when any of its values fits by the operator of one value,
 * and its negative one when none does.
 * @param condition - the condition.
 * @param transaction - the values of the transaction.
 */
export function fits(condition: RuleCondition, transaction: RuleTransaction): boolean {
  const { operator, values } = condition;
  const { kind, column } = RULE_FIELDS[condition.field];
  const stored = transaction[column];
  if (missing(stored)) return FIT_WITHOUT_VALUE.includes(operator);
  // A number operator on a text that is not a number fits as on a transaction without the value.
  const numeric = (kind === 'text' || kind === 'number') && NUMBER_OPERATORS.includes(operator);
  const value = numeric ? asNumber(stored) : stored;
  if (value === undefined) return FIT_WITHOUT_VALUE.includes(operator);
  const [first, second] = values;
  const order = (other: unknown) => compare(kind, numeric, value, other);
  const part = PARTS[operator];
  if (part) {
    const held = values.some((one) => HOLDS[part.holds](plain(value), plain(one)));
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

/** The names of the institutions and the accounts a condition points at; none for one that was deleted. */
export type RuleNames = {
  institution: (id: number) => string | undefined;
  account: (id: number) => string | undefined;
};

/** What a deleted institution or account of a condition is shown as. */
export const DELETED = 'Deleted';

/**
 * A condition as a line of a reason: `Description contains "SILPO"`, `Institution is one of "Monobank"`,
 * `Amount between -50 and -40`. Text and choices are quoted; a deleted institution or account is `Deleted`.
 * @param condition - the condition.
 * @param names - the names of institutions and accounts.
 */
export function reasonOf(condition: RuleCondition, names: RuleNames): string {
  const { label, kind } = RULE_FIELDS[condition.field];
  const numeric = (kind === 'text' || kind === 'number') && NUMBER_OPERATORS.includes(condition.operator);
  const shown = (value: RuleValue): string => {
    if (numeric || kind === 'date') return String(value);
    const named =
      condition.field === 'institution' || condition.field === 'account'
        ? names[condition.field](Number(value))
        : String(value);
    return named === undefined ? DELETED : `"${named}"`;
  };
  const values = condition.values.map(shown);
  const text = RANGES.includes(condition.operator) ? values.join(' and ') : values.join(', ');
  return [label, condition.operator, text].filter((part) => part !== '').join(' ');
}

/** The text operators, in the order the pages offer them. */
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

/** `is empty` and `is not empty`, which a text field and a number field offer once. */
const EMPTINESS: readonly RuleOperator[] = ['is empty', 'is not empty'];

/**
 * The operators of each kind of field, in the order the pages offer them: a text field and a number field take
 * both the text and the number operators, those of their own kind first.
 */
export const RULE_OPERATORS: Record<RuleFieldKind, readonly RuleOperator[]> = {
  text: [...TEXT_OPERATORS, ...NUMBER_OPERATORS],
  number: [...NUMBER_OPERATORS, ...EMPTINESS, ...TEXT_OPERATORS.filter((operator) => !EMPTINESS.includes(operator))],
  choice: ['is one of', 'is not one of'],
  date: ['before', 'after', 'between'],
};

/** How many values an operator takes: none, one, two, or one or more. */
export function valueCount(operator: RuleOperator): 'none' | 'one' | 'two' | 'many' {
  if (operator === 'is empty' || operator === 'is not empty') return 'none';
  if (RANGES.includes(operator)) return 'two';
  if (LISTS.includes(operator)) return 'many';
  return 'one';
}

const COUNT_TEXT = {
  none: 'takes no value',
  one: 'takes one value',
  two: 'takes two values',
  many: 'takes one value or more',
} as const;

/** A `YYYY-MM-DD` date of the calendar. */
function isDate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Whether a value is a finite number. */
const isNumber = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value);

/**
 * Whether a value is of the kind a field takes by an operator: a number for a number operator, text that is not
 * blank for a text operator, a `YYYY-MM-DD` date, the id of an institution or an account, or a currency code.
 */
function ofKind(field: RuleField, operator: RuleOperator, value: unknown): boolean {
  const { kind } = RULE_FIELDS[field];
  if (kind === 'text' || kind === 'number')
    return NUMBER_OPERATORS.includes(operator) ? isNumber(value) : typeof value === 'string' && value.trim() !== '';
  if (kind === 'date') return isDate(value);
  if (field === 'institution' || field === 'account') return Number.isInteger(value) && (value as number) > 0;
  return typeof value === 'string' && value.trim() !== '';
}

/** What the values of a field must be, as an issue says it. */
const KIND_TEXT: Record<RuleFieldKind, string> = {
  text: 'takes text',
  number: 'takes numbers',
  choice: 'takes values of its list',
  date: 'takes dates as YYYY-MM-DD',
};

export const errorNoCondition = 'A rule needs a condition';

/**
 * Why a condition cannot be stored, naming it by its place: its field does not take its operator, its values are
 * not of the kind of the field or not as many as the operator takes, or `between` or `is not between` has the larger
 * value first.
 * @param condition - the condition as sent.
 * @param index - its place in the rule, from 0.
 * @returns the message; none for a condition that can be stored.
 */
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
  // An operator is named in quotes, as a field names the operator it does not take.
  const named = `${name}: operator "${String(operator)}"`;
  if (!Array.isArray(values) || !counted[count]) return `${named} ${COUNT_TEXT[count]}`;
  if (!list.every((value) => ofKind(field as RuleField, operator as RuleOperator, value))) {
    // On a text field and a number field the operator says what its values are.
    if (spec.kind === 'text' || spec.kind === 'number')
      return `${named} ${NUMBER_OPERATORS.includes(operator as RuleOperator) ? 'takes only numbers' : 'takes only text'}`;
    return `${name}: ${spec.label} ${KIND_TEXT[spec.kind]}`;
  }
  // Between the larger value and the smaller one no value fits.
  const numeric =
    (spec.kind === 'text' || spec.kind === 'number') && NUMBER_OPERATORS.includes(operator as RuleOperator);
  if (RANGES.includes(operator as RuleOperator) && compare(spec.kind, numeric, list[0], list[1]) > 0)
    return `${named} takes the ${spec.kind === 'date' ? 'earlier date' : 'smaller value'} first`;
  return undefined;
}

/**
 * A row of the conditions a rule from a transaction starts with: a field of the transaction that has a value, its
 * operator, and its value as text; whether it is among the first rows shown, and whether it is checked at first.
 */
export type ConditionDraft = {
  field: RuleField;
  operator: RuleOperator;
  values: string[];
  primary: boolean;
  checked: boolean;
};

/** The fields shown first in a rule from a transaction, in their order, with the operator each starts with. */
const PRIMARY_FIELDS: readonly [RuleField, RuleOperator][] = [
  ['description', 'contains'],
  ['counterparty', 'contains'],
  ['bank_category', 'is one of'],
  ['transaction_type', 'is one of'],
  ['institution', 'is one of'],
];

/** The operator each kind of field starts with in a rule from a transaction, for a field not shown first. */
const DRAFT_OPERATORS: Record<RuleFieldKind, RuleOperator> = {
  text: 'is one of',
  number: 'equals',
  choice: 'is one of',
  date: 'between',
};

/**
 * The rows of the conditions of a rule from a transaction: one per field that has a value, Description,
 * Counterparty, Bank Category, Transaction Type, and Institution first, the others in the order of the fields.
 * Description is checked, or Counterparty when there is no description.
 * @param transaction - the values of the transaction.
 */
export function conditionDraft(transaction: RuleTransaction): ConditionDraft[] {
  const primary = new Map(PRIMARY_FIELDS);
  const fields = [
    ...PRIMARY_FIELDS.map(([field]) => field),
    ...(Object.keys(RULE_FIELDS) as RuleField[]).filter((field) => !primary.has(field)),
  ];
  const rows = fields.flatMap((field): ConditionDraft[] => {
    const { kind, column } = RULE_FIELDS[field];
    const value = transaction[column];
    if (missing(value)) return [];
    const operator = primary.get(field) ?? DRAFT_OPERATORS[kind];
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
  const first = rows.find((row) => row.field === 'description') ?? rows.find((row) => row.field === 'counterparty');
  if (first) first.checked = true;
  return rows;
}

/** The operators of a condition that values can be added to: those of a list, and the one of them of one value. */
const TAKING: Partial<Record<RuleOperator, RuleOperator>> = {
  'is one of': 'is one of',
  'contains one of': 'contains one of',
  'starts with one of': 'starts with one of',
  'ends with one of': 'ends with one of',
  is: 'is one of',
  contains: 'contains one of',
  'starts with': 'starts with one of',
  'ends with': 'ends with one of',
};

/** What the values of a condition are: numbers for a number operator, else those of the kind of its field. */
function valuesKind({ field, operator }: Pick<RuleCondition, 'field' | 'operator'>): RuleFieldKind {
  const { kind } = RULE_FIELDS[field];
  if (kind !== 'text' && kind !== 'number') return kind;
  return NUMBER_OPERATORS.includes(operator) ? 'number' : 'text';
}

/**
 * Whether the values of a condition can be added to a condition of a rule: one of the same field whose operator
 * takes several values, or is the one of them with one value, and whose values are of the same kind. The values of
 * a negative operator, which the transaction must not hold, are never added.
 * @param stored - the condition of the rule.
 * @param added - the condition whose values are added.
 */
export function takes(stored: RuleCondition, added: Pick<RuleCondition, 'field' | 'operator'>): boolean {
  return (
    stored.field === added.field &&
    TAKING[stored.operator] !== undefined &&
    TAKING[added.operator] !== undefined &&
    valuesKind(stored) === valuesKind(added)
  );
}

/**
 * Whether the values of conditions can be added to a rule: for each of them the rule has a condition that `takes`
 * them, and every other condition of the rule fits the transaction.
 * @param rule - the conditions of the rule.
 * @param added - the conditions whose values are added.
 * @param transaction - the values of the transaction.
 */
export function takesAll(rule: RuleCondition[], added: RuleCondition[], transaction: RuleTransaction): boolean {
  const taken = new Set<number>();
  for (const condition of added) {
    const at = rule.findIndex((stored, index) => !taken.has(index) && takes(stored, condition));
    if (at < 0) return false;
    taken.add(at);
  }
  return rule.every((stored, index) => taken.has(index) || fits(stored, transaction));
}
