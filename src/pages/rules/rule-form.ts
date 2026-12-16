import type {
  AccountChoice,
  CategoryDto,
  IncomeCategoryDto,
  InstitutionDto,
  RuleFieldInfo,
  RuleInput,
  RuleResultInput,
} from '@services';
import type { SelectOption } from '../../components/base';
import { NUMBER_OPERATORS, RANGE_OPERATORS, startOperator, valueKind } from '../../components/data';
import type { ConditionDraft, ConditionFieldOption, ResultDraft, ResultKind } from '../../components/data';
import { enumOptions } from '../shared/options';
import { commissionTypeLabels, taxTypeLabels } from '../fees/feeTypes';

/** A rule as `rules.list` answers it. */
export type RuleRow = Awaited<ReturnType<typeof window.api.rules.list>>['items'][number];

/** The lists the form of a rule picks from. */
export type RuleChoices = {
  fields: RuleFieldInfo[];
  institutions: InstitutionDto[];
  accounts: AccountChoice[];
  currencies: { code: string; name: string }[];
  categories: CategoryDto[];
  incomeCategories: IncomeCategoryDto[];
};

export const resultOptions: SelectOption<ResultKind>[] = [
  { value: 'expenses', label: 'Expense' },
  { value: 'incomes', label: 'Income' },
  { value: 'taxes', label: 'Tax' },
  { value: 'commissions', label: 'Commission' },
  { value: 'dividends', label: 'Dividend' },
  { value: 'transfers', label: 'Transfer' },
  { value: 'investments', label: 'Investment' },
  { value: 'crypto_investments', label: 'Crypto Investment' },
  { value: 'debts', label: 'Debt' },
  { value: 'ignore', label: 'Ignore' },
];

export const transferTypeOptions: SelectOption<string>[] = [
  { value: 'transfer', label: 'Transfer' },
  { value: 'atm', label: 'ATM' },
];

export const debtDirectionOptions: SelectOption<string>[] = [
  { value: 'lent', label: 'Lent' },
  { value: 'borrowed', label: 'Borrowed' },
];

export const levelOptions: SelectOption<'sure' | 'suggestion'>[] = [
  { value: 'sure', label: 'Sure' },
  { value: 'suggestion', label: 'Suggestion' },
];

export const taxTypeOptions = enumOptions(taxTypeLabels);
export const taxBaseOptions = enumOptions({
  incomes: 'Incomes',
  investments: 'Investments',
  dividends: 'Dividends',
  unknown: 'Unknown',
});
export const commissionTypeOptions = enumOptions(commissionTypeLabels);

/** The operators that take no value. */
export const NO_VALUE_OPERATORS: readonly string[] = ['is empty', 'is not empty'];

/** A condition of a form with the key of its card, and the values added to it that are marked `New`. */
export type KeyedCondition = ConditionDraft & { key: number; added?: string[] };

/** A result of a form with the key of its card. */
export type KeyedResult = ResultDraft & { key: number };

let nextKey = 0;

/** A new key of a card. */
export const newKey = () => ++nextKey;

/** A result of a rule as its card edits it; a new card is an expense. */
export function draftOf(result?: RuleResultInput): KeyedResult {
  return {
    key: newKey(),
    kind: result ? (result.action === 'ignore' ? 'ignore' : (result.table ?? 'expenses')) : 'expenses',
    category: result?.category_id ? String(result.category_id) : undefined,
    incomeCategory: result?.income_category_id ? String(result.income_category_id) : undefined,
    taxType: result?.tax_type ?? 'unknown',
    taxBase: result?.tax_base ?? 'unknown',
    commissionType: result?.commission_type ?? 'unknown',
    transferType: result?.transfer_type ?? 'transfer',
    debtDirection: result?.debt_direction ?? undefined,
    debtDeadlineDays:
      result?.debt_deadline_days === null || result?.debt_deadline_days === undefined
        ? ''
        : String(result.debt_deadline_days),
  };
}

/** A result of the form as `rules.create` takes it: the values of its kind only. */
export function resultOf(draft: ResultDraft): RuleResultInput {
  const { kind } = draft;
  if (kind === 'ignore') return { action: 'ignore' };
  return {
    action: 'create',
    table: kind,
    ...(kind === 'expenses' && draft.category ? { category_id: Number(draft.category) } : {}),
    ...(kind === 'incomes' && draft.incomeCategory ? { income_category_id: Number(draft.incomeCategory) } : {}),
    ...(kind === 'taxes'
      ? {
          tax_type: draft.taxType as RuleResultInput['tax_type'],
          tax_base: draft.taxBase as RuleResultInput['tax_base'],
        }
      : {}),
    ...(kind === 'commissions' ? { commission_type: draft.commissionType as RuleResultInput['commission_type'] } : {}),
    ...(kind === 'transfers' ? { transfer_type: draft.transferType as RuleResultInput['transfer_type'] } : {}),
    ...(kind === 'debts'
      ? {
          debt_direction: (draft.debtDirection ?? null) as RuleResultInput['debt_direction'],
          debt_deadline_days: daysOf(draft.debtDeadlineDays ?? ''),
        }
      : {}),
  };
}

/** Deadline after (days) as Save sends it: none when empty, a number, or as typed for the service to answer. */
function daysOf(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const number = Number(trimmed);
  return (Number.isFinite(number) ? number : trimmed) as number;
}

/** The fields of a condition with the choices of a choice field; a deleted institution or account is `Deleted`. */
export function fieldOptions(choices: Partial<RuleChoices>, conditions: ConditionDraft[]): ConditionFieldOption[] {
  const currencies = (choices.currencies ?? []).map(({ code }) => ({ value: code, label: code }));
  const lists: Record<string, SelectOption<string>[]> = {
    institution: (choices.institutions ?? []).map(({ id, name }) => ({ value: String(id), label: name })),
    account: (choices.accounts ?? []).map(({ id, label }) => ({ value: String(id), label })),
    currency: currencies,
    bank_original_currency: currencies,
    commission_currency: currencies,
    counterparty_currency: currencies,
  };
  return (choices.fields ?? []).map((field) => {
    if (field.kind !== 'choice') return field;
    const own = lists[field.value] ?? [];
    const named = conditions
      .filter((condition) => condition.field === field.value)
      .flatMap((condition) => condition.values);
    const gone = [...new Set(named)]
      .filter((value) => !own.some((option) => option.value === value))
      .map((value) => ({ value, label: 'Deleted', disabled: true }));
    return { ...field, choices: [...own, ...gone] };
  });
}

/**
 * The values of a condition as `rules.create` takes them: the values of a number operator, on any field, and ids as
 * numbers; those of a text operator as text. A value that is not a number goes as typed, so the service names the
 * condition.
 */
function valuesOf(condition: ConditionDraft, fields: readonly RuleFieldInfo[]): (string | number)[] {
  const kind = fields.find((field) => field.value === condition.field)?.kind;
  const numeric =
    (kind !== undefined && valueKind(kind, condition.operator) === 'number') ||
    condition.field === 'institution' ||
    condition.field === 'account';
  return condition.values.map((value) => {
    const number = Number(value);
    return numeric && value.trim() !== '' && Number.isFinite(number) ? number : value;
  });
}

/** The stored conditions of a rule as the cards of a form edit them. */
export const keyedOf = (conditions: RuleInput['conditions']): KeyedCondition[] =>
  conditions.map((condition) => ({
    key: newKey(),
    field: condition.field,
    operator: condition.operator,
    values: condition.values.map(String),
  }));

/** The conditions of the cards as Save sends them. */
export const sentConditions = (
  conditions: ConditionDraft[],
  fields: readonly RuleFieldInfo[],
): RuleInput['conditions'] =>
  conditions.map((condition) => ({
    field: condition.field as RuleInput['conditions'][number]['field'],
    operator: condition.operator as RuleInput['conditions'][number]['operator'],
    values: valuesOf(condition, fields),
  }));

/** The priority of the box of a form as Save sends it. */
export function priorityOf(text: string): number {
  const trimmed = text.trim();
  if (trimmed === '') return 0;
  const number = Number(trimmed);
  return (Number.isFinite(number) ? number : trimmed) as number;
}

/** A rule as its form holds it. */
export type RuleFormValues = {
  name: string;
  enabled: boolean;
  /** As typed. */
  priority: string;
  conditions: KeyedCondition[];
  results: KeyedResult[];
  level: 'sure' | 'suggestion';
  autoApprove: boolean;
};

/** A new condition card: one of a description, or of the first field. */
export function newCondition(fields: readonly ConditionFieldOption[]) {
  const first = fields.find((field) => field.value === 'description') ?? fields[0];
  return {
    key: newKey(),
    field: first?.value ?? 'description',
    operator: first ? startOperator(first) : 'contains',
    values: [],
  };
}

/**
 * A rule as its form starts: its stored values, or those of a new rule, enabled, a Suggestion of priority 0, with a
 * condition of a description and a result of an expense.
 * @param rule - the stored rule; a new one when not given.
 * @param fields - the fields of a condition; the dialog may open before they load.
 */
export function formValuesOf(rule: RuleInput | undefined, fields: readonly RuleFieldInfo[]): RuleFormValues {
  const stored = rule ? keyedOf(rule.conditions) : [];
  return {
    name: rule?.name ?? '',
    enabled: rule?.enabled ?? true,
    priority: String(rule?.priority ?? 0),
    conditions: stored.length > 0 ? stored : [newCondition(fields)],
    results: rule?.results.length ? rule.results.map(draftOf) : [draftOf()],
    level: rule?.level ?? 'suggestion',
    autoApprove: rule?.auto_approve ?? false,
  };
}

/** The level a form shows: a rule of several results is kept as a Suggestion. */
export const shownLevelOf = (values: RuleFormValues) => (values.results.length > 1 ? 'suggestion' : values.level);

/**
 * A rule of a form as Save sends it.
 * @param fields - the fields of a condition, which tell how each value is sent.
 */
export function ruleInputOf(values: RuleFormValues, fields: readonly RuleFieldInfo[]): RuleInput {
  return {
    name: values.name,
    enabled: values.enabled,
    conditions: sentConditions(values.conditions, fields),
    results: values.results.map(resultOf),
    level: shownLevelOf(values),
    auto_approve: values.autoApprove,
    // An empty box is the default priority, 0; text that is no number, as a lone minus, goes as typed, and the
    // service says what it takes.
    priority: priorityOf(values.priority),
  };
}

/**
 * A condition as a line of the details, as the reason of a proposal says it: `Description contains "SILPO"`,
 * `Institution is one of "Monobank"`, `Amount between -50 and -40`. Text and choices are quoted; a deleted
 * institution or account is `Deleted`.
 */
export function conditionLine(condition: RuleInput['conditions'][number], choices: Partial<RuleChoices>): string {
  const field = choices.fields?.find((each) => each.value === condition.field);
  const kind = field?.kind;
  const numeric = (kind === 'text' || kind === 'number') && NUMBER_OPERATORS.includes(condition.operator);
  const names =
    condition.field === 'institution'
      ? new Map((choices.institutions ?? []).map(({ id, name }) => [id, name]))
      : condition.field === 'account'
        ? new Map((choices.accounts ?? []).map(({ id, label }) => [id, label]))
        : undefined;
  const values = condition.values.map((value) => {
    if (numeric || kind === 'date') return String(value);
    const named = names ? names.get(Number(value)) : String(value);
    return named === undefined ? 'Deleted' : `"${named}"`;
  });
  const text = RANGE_OPERATORS.includes(condition.operator) ? values.join(' and ') : values.join(', ');
  return [field?.label ?? condition.field, condition.operator, text].filter((part) => part !== '').join(' ');
}

/** A stored rule as its form edits it. */
export function inputOf(row: RuleRow): RuleInput {
  return {
    name: row.name,
    enabled: row.enabled,
    conditions: row.conditions,
    results: row.results.map(
      ({ action, table, category_id, income_category_id, tax_type, tax_base, commission_type, transfer_type }) => ({
        action,
        table,
        category_id,
        income_category_id,
        tax_type,
        tax_base,
        commission_type,
        transfer_type,
      }),
    ),
    level: row.level === 'sure' ? 'sure' : 'suggestion',
    auto_approve: row.auto_approve,
    priority: row.priority,
  };
}
