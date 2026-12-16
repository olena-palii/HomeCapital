import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Clock,
  Coins,
  Download,
  EyeOff,
  Lock,
  Percent,
  Plus,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { countOf } from '../../format/formatters';
import {
  ActionMenu,
  AlertDialog,
  AmountInput,
  Button,
  Checkbox,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormRow,
  FormStack,
  MessageBox,
  MultiSelect,
  RowIconButton,
  Select,
  StatusBadge,
  Switch,
  Tabs,
  TextInput,
  Toast,
  ToggleGroup,
  Tooltip,
} from '../../components/base';
import type { ActionMenuItem, MultiSelectOption, SelectOption, ToastTone } from '../../components/base';
import {
  ApprovalSourceLabel,
  ConditionRowEditor,
  ConfirmDeleteDialog,
  DataTable,
  DataToolbar,
  DetailsPanel,
  FilterGroup,
  LevelBadge,
  LockedFieldsNotice,
  ProposalSection,
  ResultCardEditor,
  RuleLinesSection,
  RuleMatchesSection,
  TransactionRecordsSection,
  TransactionStatusBadge,
  noSelection,
} from '../../components/data';
import type {
  Column,
  ConditionFieldOption,
  ProposalChange,
  LinkTable,
  LinkedRecordItem,
  ResultDraft,
  ResultOptions,
  Selection,
  Sort,
  TransactionStatus,
} from '../../components/data';
import { formatAmount, formatDate } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { Example, Section } from '../chrome';

// ---------------------------------------------------------------------------
// Rule domain types & field/operator metadata (invented prototype data only)
// ---------------------------------------------------------------------------

type FieldKind = 'text' | 'number' | 'choice' | 'date';
type RuleLevel = 'sure' | 'suggestion';
type RuleOrigin = 'all' | 'builtin' | 'custom';
type EnabledFilter = 'all' | 'enabled' | 'disabled';
/** The level of a rule as it is listed: Choice for a rule of several results. */
type ListedLevel = RuleLevel | 'choice';
type ProposalLevel = RuleLevel | 'choice' | 'conflict' | 'unmatched';
type RuleResultKind =
  | 'expenses'
  | 'incomes'
  | 'taxes'
  | 'commissions'
  | 'dividends'
  | 'transfers'
  | 'investments'
  | 'crypto_investments'
  | 'debts'
  | 'ignore';

type RuleFieldDef = {
  value: string;
  label: string;
  kind: FieldKind;
  choices?: readonly SelectOption<string>[];
};

const institutionChoices: readonly SelectOption<string>[] = [
  { value: 'Monobank', label: 'Monobank' },
  { value: 'Privat', label: 'Privat' },
  { value: 'Wise', label: 'Wise' },
  { value: 'XTB', label: 'XTB' },
];

const accountChoices: readonly SelectOption<string>[] = [
  { value: 'Monobank · Black •• 1234', label: 'Monobank · Black •• 1234' },
  { value: 'Privat · Universal •• 4821', label: 'Privat · Universal •• 4821' },
  { value: 'Wise · Euro', label: 'Wise · Euro' },
  { value: 'XTB · Broker EUR', label: 'XTB · Broker EUR' },
  { value: '__deleted__', label: 'Deleted', disabled: true },
];

const currencyChoices: readonly SelectOption<string>[] = [
  { value: 'EUR', label: 'EUR' },
  { value: 'USD', label: 'USD' },
  { value: 'UAH', label: 'UAH' },
  { value: 'CZK', label: 'CZK' },
];

const ruleFields: readonly RuleFieldDef[] = [
  // Text
  { value: 'description', label: 'Description', kind: 'text' },
  { value: 'counterparty', label: 'Counterparty', kind: 'text' },
  { value: 'counterparty_account', label: 'Counterparty Account', kind: 'text' },
  { value: 'bank_category', label: 'Bank Category', kind: 'text' },
  { value: 'transaction_type', label: 'Transaction Type', kind: 'text' },
  { value: 'direction', label: 'Direction', kind: 'text' },
  { value: 'bank_status', label: 'Bank Status', kind: 'text' },
  { value: 'reference', label: 'Reference', kind: 'text' },
  { value: 'transaction_id', label: 'Transaction ID', kind: 'text' },
  { value: 'variable_symbol', label: 'Variable Symbol', kind: 'text' },
  { value: 'constant_symbol', label: 'Constant Symbol', kind: 'text' },
  { value: 'specific_symbol', label: 'Specific Symbol', kind: 'text' },
  { value: 'commission_type', label: 'Commission Type', kind: 'text' },
  { value: 'commission_description', label: 'Commission Description', kind: 'text' },
  { value: 'external_commission', label: 'External Commission', kind: 'text' },
  { value: 'asset', label: 'Asset', kind: 'text' },
  // Number
  { value: 'amount', label: 'Amount', kind: 'number' },
  { value: 'bank_original_amount', label: 'Bank Original Amount', kind: 'number' },
  { value: 'exchange_rate', label: 'Exchange Rate', kind: 'number' },
  { value: 'balance_after', label: 'Balance After', kind: 'number' },
  { value: 'commission', label: 'Commission', kind: 'number' },
  { value: 'counterparty_amount', label: 'Counterparty Amount', kind: 'number' },
  { value: 'quantity', label: 'Quantity', kind: 'number' },
  { value: 'price', label: 'Price', kind: 'number' },
  // Choice
  { value: 'institution', label: 'Institution', kind: 'choice', choices: institutionChoices },
  { value: 'account', label: 'Account', kind: 'choice', choices: accountChoices },
  { value: 'currency', label: 'Currency', kind: 'choice', choices: currencyChoices },
  { value: 'bank_original_currency', label: 'Bank Original Currency', kind: 'choice', choices: currencyChoices },
  { value: 'commission_currency', label: 'Commission Currency', kind: 'choice', choices: currencyChoices },
  { value: 'counterparty_currency', label: 'Counterparty Currency', kind: 'choice', choices: currencyChoices },
  // Date
  { value: 'date', label: 'Date', kind: 'date' },
];

const fieldByValue = new Map(ruleFields.map((f) => [f.value, f]));

const fieldOptions = [...ruleFields]
  .sort((a, b) => a.label.localeCompare(b.label))
  .map((f) => ({ value: f.value, label: f.label }));

/** The fields as the card of a condition offers them, sorted by name, each with the operators of its kind. */
const conditionFields = (): ConditionFieldOption[] =>
  fieldOptions.map(({ value }) => {
    const field = fieldByValue.get(value) ?? ruleFields[0];
    return {
      value: field.value,
      label: field.label,
      kind: field.kind,
      operators: operatorsByKind[field.kind].map((operator) => operator.value),
      ...(field.choices ? { choices: field.choices } : {}),
    };
  });

/** The text operators and the number operators, which a text field and a number field both take. */
const textOperators: readonly SelectOption<string>[] = [
  { value: 'is', label: 'is' },
  { value: 'is not', label: 'is not' },
  { value: 'is one of', label: 'is one of' },
  { value: 'is not one of', label: 'is not one of' },
  { value: 'is empty', label: 'is empty' },
  { value: 'is not empty', label: 'is not empty' },
  { value: 'contains', label: 'contains' },
  { value: 'does not contain', label: 'does not contain' },
  { value: 'contains one of', label: 'contains one of' },
  { value: 'does not contain any of', label: 'does not contain any of' },
  { value: 'starts with', label: 'starts with' },
  { value: 'does not start with', label: 'does not start with' },
  { value: 'starts with one of', label: 'starts with one of' },
  { value: 'does not start with any of', label: 'does not start with any of' },
  { value: 'ends with', label: 'ends with' },
  { value: 'does not end with', label: 'does not end with' },
  { value: 'ends with one of', label: 'ends with one of' },
  { value: 'does not end with any of', label: 'does not end with any of' },
];
const numberOperators: readonly SelectOption<string>[] = [
  { value: 'equals', label: 'equals' },
  { value: 'does not equal', label: 'does not equal' },
  { value: 'greater than', label: 'greater than' },
  { value: 'less than', label: 'less than' },
  { value: 'between', label: 'between' },
  { value: 'is less or equal', label: 'is less or equal' },
  { value: 'is greater or equal', label: 'is greater or equal' },
  { value: 'is not between', label: 'is not between' },
];

const operatorsByKind: Record<FieldKind, readonly SelectOption<string>[]> = {
  text: [...textOperators, ...numberOperators],
  number: [
    ...numberOperators,
    ...textOperators.filter((operator) => operator.value === 'is empty' || operator.value === 'is not empty'),
    ...textOperators.filter((operator) => operator.value !== 'is empty' && operator.value !== 'is not empty'),
  ],
  choice: [
    { value: 'is one of', label: 'is one of' },
    { value: 'is not one of', label: 'is not one of' },
  ],
  date: [
    { value: 'before', label: 'before' },
    { value: 'after', label: 'after' },
    { value: 'between', label: 'between' },
  ],
};

const operatorLabel = (kind: FieldKind, op: string): string =>
  operatorsByKind[kind].find((o) => o.value === op)?.label ?? op;

const resultKindOptions: readonly SelectOption<RuleResultKind>[] = [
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

const expenseCategoryOptions: readonly SelectOption<string>[] = [
  { value: 'Groceries', label: 'Groceries' },
  { value: 'Household', label: 'Household' },
  { value: 'Dining', label: 'Dining' },
  { value: 'Pharmacy', label: 'Pharmacy' },
  { value: 'Transport', label: 'Transport' },
];

const incomeCategoryOptions: readonly SelectOption<string>[] = [
  { value: 'Salary', label: 'Salary' },
  { value: 'Freelance', label: 'Freelance' },
  { value: 'Interest', label: 'Interest' },
];

const taxTypeOptions: readonly SelectOption<string>[] = [
  { value: 'unknown', label: 'Unknown' },
  { value: 'tax', label: 'Tax' },
  { value: 'withholding', label: 'Withholding' },
  { value: 'capital_gains', label: 'Capital gains' },
];

const taxBaseOptions: readonly SelectOption<string>[] = [
  { value: 'unknown', label: 'Unknown' },
  { value: 'incomes', label: 'Incomes' },
  { value: 'dividends', label: 'Dividends' },
  { value: 'investments', label: 'Investments' },
];

const commissionTypeOptions: readonly SelectOption<string>[] = [
  { value: 'unknown', label: 'Unknown' },
  { value: 'bank', label: 'Bank fee' },
  { value: 'broker', label: 'Broker fee' },
  { value: 'fx', label: 'FX fee' },
  { value: 'transfer', label: 'Transfer fee' },
];

const levelOptions: readonly SelectOption<RuleLevel>[] = [
  { value: 'sure', label: 'Sure' },
  { value: 'suggestion', label: 'Suggestion' },
];

type RuleCondition = {
  id: string;
  field: string;
  operator: string;
  values: string[];
};

type BuiltInLimits = {
  exactDays?: number;
  closeDays?: number;
  amountPercent?: number;
};

type VacationPeriod = { from: string; to: string };

type VacationSettings = { category?: string; categories: string[]; periods: VacationPeriod[] };

type PrototypeRule = {
  id: number;
  name: string;
  builtIn: boolean;
  /** Whether the rule is active. */
  enabled: boolean;
  /** Whether its Sure matches are approved at the end of an import. */
  autoApprove?: boolean;
  /** Built-in rules only: configurable window / amount tolerance limits. */
  limits?: BuiltInLimits;
  /** Built-in rules only: fixed result label (e.g. "Transfer to it"). */
  fixedResult?: string;
  /** Vacations only: the category of its result, the categories it applies to, and its periods. */
  vacation?: VacationSettings;
  /** Filter bucket for the Result filter. */
  resultBucket: string;
  conditions: RuleCondition[];
  resultKind?: RuleResultKind;
  category?: string;
  incomeCategory?: string;
  taxType?: string;
  taxBase?: string;
  commissionType?: string;
  level: RuleLevel;
  /** Of the rules that fit a transaction only those with the highest priority count; 0 when not set. */
  priority?: number;
  /** A rule of several results: its results in their order; the fields above hold the first. */
  results?: ResultDraft[];
  pending: number;
  /** Number of pending transactions where this rule conflicts with another rule. */
  conflicts?: number;
};

let nextConditionId = 100;
const makeConditionId = () => `cond-${++nextConditionId}`;

function ruleResultLabel(rule: PrototypeRule): string {
  if (rule.vacation) return rule.vacation.category ? `Expense · ${rule.vacation.category}` : 'No category';
  if (rule.builtIn && rule.fixedResult) return rule.fixedResult;
  if (rule.results && rule.results.length > 1) return `${rule.results.length} options`;
  switch (rule.resultKind) {
    case 'ignore':
      return 'Ignore';
    case 'expenses':
      return rule.category ? `Expense · ${rule.category}` : 'Expense';
    case 'incomes':
      return rule.incomeCategory ? `Income · ${rule.incomeCategory}` : 'Income';
    case 'taxes':
      return `Tax · ${rule.taxType ?? 'unknown'}, ${rule.taxBase ?? 'unknown'}`;
    case 'commissions':
      return `Commission · ${rule.commissionType ?? 'unknown'}`;
    case 'dividends':
      return 'Dividend';
    case 'investments':
      return 'Investment';
    case 'crypto_investments':
      return 'Crypto Investment';
    default:
      return 'Ignore';
  }
}

function formatConditionLine(condition: RuleCondition): { fieldLabel: string; opLabel: string; valueText: string } {
  const def = fieldByValue.get(condition.field);
  const fieldLabel = def?.label ?? condition.field;
  const kind = def?.kind ?? 'text';
  const opLabel = operatorLabel(kind, condition.operator);
  if (condition.operator === 'is empty' || condition.operator === 'is not empty') {
    return { fieldLabel, opLabel, valueText: '' };
  }
  if (condition.operator === 'between' || condition.operator === 'is not between') {
    const [from = '', to = ''] = condition.values;
    return { fieldLabel, opLabel, valueText: `${from} and ${to}` };
  }
  if (kind === 'number') {
    return { fieldLabel, opLabel, valueText: condition.values[0] ?? '' };
  }
  if (kind === 'date') {
    return { fieldLabel, opLabel, valueText: condition.values[0] ?? '' };
  }
  const displayValues = condition.values.map((v) => (v === '__deleted__' ? 'Deleted' : `"${v}"`));
  return { fieldLabel, opLabel, valueText: displayValues.join(', ') };
}

function formatConditionReason(condition: RuleCondition): string {
  const { fieldLabel, opLabel, valueText } = formatConditionLine(condition);
  return valueText ? `${fieldLabel.toLowerCase()} ${opLabel} ${valueText}` : `${fieldLabel.toLowerCase()} ${opLabel}`;
}

function ruleDisplayName(rule: PrototypeRule): string {
  return rule.name;
}

/** The level of a rule as the list shows it: Choice for a rule of several results. */
function ruleLevelOf(rule: PrototypeRule): ListedLevel {
  return rule.vacation || (rule.results && rule.results.length > 1) ? 'choice' : rule.level;
}

/** The kinds of the results of a rule, what the filter Result keeps it by. */
function ruleBuckets(rule: PrototypeRule): string[] {
  return rule.results && rule.results.length > 1 ? rule.results.map((result) => result.kind) : [rule.resultBucket];
}

/** The results of a rule as the cards of the dialog edit them. */
function ruleResultsOf(rule?: PrototypeRule): ResultDraft[] {
  if (rule?.results?.length) return rule.results.map((result) => ({ ...result }));
  return [
    {
      kind: rule?.resultKind ?? 'expenses',
      category: rule?.category,
      incomeCategory: rule?.incomeCategory,
      taxType: rule?.taxType ?? 'unknown',
      taxBase: rule?.taxBase ?? 'unknown',
      commissionType: rule?.commissionType ?? 'unknown',
    },
  ];
}

const initialRules: PrototypeRule[] = [
  // Built-in rules (always listed first)
  {
    id: 1,
    name: 'Opposite side of transfer',
    builtIn: true,
    enabled: true,
    autoApprove: true,
    limits: { exactDays: 2, closeDays: 10, amountPercent: 3 },
    fixedResult: 'Transfer to it',
    resultBucket: 'transfers',
    conditions: [],
    level: 'sure',
    pending: 2,
  },
  {
    id: 4,
    name: 'Opposite side of cash transfer',
    builtIn: true,
    enabled: true,
    limits: { exactDays: 2, closeDays: 10, amountPercent: 3 },
    fixedResult: 'Transfer to it',
    resultBucket: 'transfers',
    conditions: [],
    level: 'sure',
    pending: 0,
  },
  {
    id: 2,
    name: 'Commission of transaction',
    builtIn: true,
    enabled: true,
    limits: { closeDays: 0, amountPercent: 10 },
    fixedResult: 'Commission linked',
    resultBucket: 'commissions_linked',
    conditions: [],
    level: 'sure',
    pending: 1,
  },
  {
    id: 3,
    name: 'Refund of operation',
    builtIn: true,
    enabled: true,
    limits: { exactDays: 30, closeDays: 90 },
    fixedResult: 'Refund linked',
    resultBucket: 'refunds_linked',
    conditions: [],
    level: 'suggestion',
    pending: 1,
  },
  // User rules (matching the design examples)
  {
    id: 11,
    name: 'Zero-amount check',
    builtIn: false,
    enabled: true,
    autoApprove: true,
    resultBucket: 'ignore',
    conditions: [{ id: 'c-1', field: 'amount', operator: 'equals', values: ['0'] }],
    resultKind: 'ignore',
    level: 'sure',
    priority: 100,
    pending: 1,
  },
  {
    id: 12,
    name: 'Silpo groceries',
    builtIn: false,
    enabled: true,
    resultBucket: 'expenses',
    conditions: [{ id: 'c-2', field: 'description', operator: 'contains', values: ['silpo'] }],
    resultKind: 'expenses',
    category: 'Groceries',
    level: 'sure',
    pending: 4,
    conflicts: 1,
  },
  {
    id: 13,
    name: 'Silpo-Food counterparty',
    builtIn: false,
    enabled: true,
    resultBucket: 'expenses',
    conditions: [{ id: 'c-3', field: 'counterparty', operator: 'is', values: ['Silpo-Food LLC'] }],
    resultKind: 'expenses',
    category: 'Groceries',
    level: 'suggestion',
    pending: 1,
  },
  {
    id: 14,
    name: 'Silpo at Monobank',
    builtIn: false,
    priority: 10,
    enabled: true,
    resultBucket: 'expenses',
    conditions: [
      { id: 'c-4a', field: 'description', operator: 'contains', values: ['SILPO'] },
      { id: 'c-4b', field: 'institution', operator: 'is one of', values: ['Monobank'] },
    ],
    resultKind: 'expenses',
    category: 'Household',
    level: 'sure',
    pending: 1,
    conflicts: 1,
  },
  {
    id: 15,
    name: 'Monthly salary',
    builtIn: false,
    enabled: false,
    resultBucket: 'incomes',
    conditions: [
      { id: 'c-5a', field: 'description', operator: 'contains', values: ['salary'] },
      { id: 'c-5b', field: 'amount', operator: 'greater than', values: ['0'] },
    ],
    resultKind: 'incomes',
    incomeCategory: 'Salary',
    level: 'suggestion',
    pending: 0,
  },
  {
    id: 16,
    name: 'XTB tax withholding',
    builtIn: false,
    enabled: true,
    resultBucket: 'taxes',
    conditions: [
      { id: 'c-6a', field: 'transaction_type', operator: 'is one of', values: ['WHT', 'Tax'] },
      { id: 'c-6b', field: 'institution', operator: 'is one of', values: ['XTB'] },
    ],
    resultKind: 'taxes',
    taxType: 'tax',
    taxBase: 'incomes',
    level: 'sure',
    pending: 0,
  },
  {
    id: 17,
    name: 'Groceries (non-pharmacy)',
    builtIn: false,
    enabled: true,
    resultBucket: 'expenses',
    conditions: [
      { id: 'c-7a', field: 'bank_category', operator: 'is', values: ['Groceries'] },
      { id: 'c-7b', field: 'description', operator: 'does not contain', values: ['pharmacy'] },
    ],
    resultKind: 'expenses',
    category: 'Groceries',
    level: 'suggestion',
    pending: 0,
  },
  {
    id: 18,
    name: 'Online store',
    builtIn: false,
    enabled: true,
    resultBucket: 'expenses',
    conditions: [{ id: 'c-8', field: 'description', operator: 'contains', values: ['ONLINE STORE'] }],
    resultKind: 'expenses',
    category: 'Household',
    level: 'suggestion',
    results: [
      { kind: 'expenses', category: 'Household', taxType: 'unknown', taxBase: 'unknown', commissionType: 'unknown' },
      { kind: 'expenses', category: 'Dining', taxType: 'unknown', taxBase: 'unknown', commissionType: 'unknown' },
      { kind: 'ignore', taxType: 'unknown', taxBase: 'unknown', commissionType: 'unknown' },
    ],
    pending: 1,
  },
  {
    id: 19,
    name: 'XTB trades',
    builtIn: false,
    enabled: true,
    resultBucket: 'investments',
    conditions: [
      { id: 'c-9a', field: 'transaction_type', operator: 'is one of', values: ['Buy', 'Sell'] },
      { id: 'c-9b', field: 'institution', operator: 'is one of', values: ['XTB'] },
    ],
    resultKind: 'investments',
    level: 'sure',
    pending: 1,
  },
];

/** The built-in rule Vacations: listed last in `initialRules`, so the places of the other rules stay. */
const vacationsRule: PrototypeRule = {
  id: 5,
  name: 'Vacations',
  builtIn: true,
  enabled: true,
  vacation: {
    category: 'Vacation',
    categories: ['Groceries', 'Dining', 'Transport'],
    periods: [
      { from: '2027-07-01', to: '2027-07-14' },
      { from: '2026-12-24', to: '2026-12-31' },
    ],
  },
  resultBucket: 'expenses',
  conditions: [],
  level: 'suggestion',
  pending: 0,
};
initialRules.push(vacationsRule);

const deletedAccountSampleRule: PrototypeRule = {
  id: 99,
  name: 'Coffee on old card',
  builtIn: false,
  enabled: true,
  resultBucket: 'expenses',
  conditions: [
    { id: 'c-del-1', field: 'account', operator: 'is one of', values: ['__deleted__'] },
    { id: 'c-del-2', field: 'description', operator: 'contains', values: ['coffee'] },
  ],
  resultKind: 'expenses',
  category: 'Dining',
  level: 'suggestion',
  pending: 0,
};

// ---------------------------------------------------------------------------
// Pending transactions & proposals (invented prototype data)
// ---------------------------------------------------------------------------

type ProposalTarget = {
  kind: string;
  label: string;
  description?: string;
  amount?: string;
};

type ProposalCandidate = {
  id: string;
  action: 'create' | 'ignore';
  table?: LinkTable;
  resultLabel: string;
  level: RuleLevel | 'choice';
  /** Matched condition lines shown inside the detail block for custom rules. */
  matchedConditions?: string[];
  /** Attribution line below the detail block (e.g. "Rule: Silpo groceries" or "Built-in: Refund of operation"). */
  sourceLabel: string;
  builtIn?: boolean;
  target?: ProposalTarget;
  /** Values used to prefill New record on Edit or create on Approve. */
  prefill?: {
    label: string;
    description?: string;
  };
  /** An option of a review of an approved expense: Approve changes its category, so there is no Edit. */
  review?: boolean;
  /** Simulated table refusal on Approve (e.g. missing stock ticker). */
  refusal?: string;
};

type TransactionProposal = {
  /** One result, several results of one rule to choose from, or rules that do not agree. */
  kind: 'single' | 'choice' | 'several';
  bucket: string;
  /** The kinds of every option of a choice: the filter Proposal keeps it by any of them. */
  buckets?: string[];
  label: string;
  level: ProposalLevel;
  candidates: ProposalCandidate[];
  /** Of a review of the bank: the last import that changed the transaction. */
  change?: ProposalChange;
};

type PrototypePendingTx = {
  id: number;
  date: string;
  institution: string;
  account: string;
  original_amount: number;
  original_currency: string;
  bank_description: string;
  bank_counterparty: string | null;
  counterparty_account: string | null;
  asset: string | null;
  status: TransactionStatus;
  records: LinkedRecordItem[];
  proposal: TransactionProposal | null;
};

const initialPendingTransactions: PrototypePendingTx[] = [
  {
    id: 1,
    date: '2026-03-02',
    institution: 'Privat',
    account: 'Universal •• 4821',
    original_amount: -45.0,
    original_currency: 'EUR',
    bank_description: 'SILPO 123 KYIV',
    bank_counterparty: 'Silpo',
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'expenses',
      label: 'Expense · Groceries',
      level: 'sure',
      candidates: [
        {
          id: 'cand-1',
          action: 'create',
          table: 'expenses',
          resultLabel: 'Expense · Groceries',
          level: 'sure',
          matchedConditions: ['Description contains "silpo"'],
          sourceLabel: 'Silpo groceries',
          prefill: { label: 'Groceries', description: 'SILPO 123 KYIV' },
        },
      ],
    },
  },
  {
    id: 2,
    date: '2026-03-03',
    institution: 'Privat',
    account: 'Universal •• 4821',
    original_amount: -45.0,
    original_currency: 'EUR',
    bank_description: 'Silpo',
    bank_counterparty: 'Silpo-Food LLC',
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'expenses',
      label: 'Expense · Groceries',
      level: 'sure',
      candidates: [
        {
          id: 'cand-2',
          action: 'create',
          table: 'expenses',
          resultLabel: 'Expense · Groceries',
          level: 'sure',
          matchedConditions: ['Description contains "silpo"', 'Counterparty is "Silpo-Food LLC"'],
          sourceLabel: 'Silpo groceries, Silpo-Food counterparty',
          prefill: { label: 'Groceries', description: 'Silpo' },
        },
      ],
    },
  },
  {
    id: 3,
    date: '2026-03-04',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: -45.0,
    original_currency: 'EUR',
    bank_description: 'Silpo',
    bank_counterparty: 'Silpo',
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'several',
      bucket: 'several',
      label: 'Several matches',
      level: 'conflict',
      candidates: [
        {
          id: 'cand-3a',
          action: 'create',
          table: 'expenses',
          resultLabel: 'Expense · Groceries',
          level: 'sure',
          matchedConditions: ['Description contains "silpo"'],
          sourceLabel: 'Silpo groceries',
          prefill: { label: 'Groceries', description: 'Silpo' },
        },
        {
          id: 'cand-3b',
          action: 'create',
          table: 'expenses',
          resultLabel: 'Expense · Household',
          level: 'sure',
          matchedConditions: ['Description contains "SILPO"', 'Institution is one of "Monobank"'],
          sourceLabel: 'Silpo at Monobank',
          prefill: { label: 'Household', description: 'Silpo' },
        },
      ],
    },
  },
  {
    id: 4,
    date: '2026-03-05',
    institution: 'Privat',
    account: 'Universal •• 4821',
    original_amount: 12.0,
    original_currency: 'EUR',
    bank_description: 'SILPO REFUND',
    bank_counterparty: 'Silpo',
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'expenses',
      label: 'Expense · Groceries',
      level: 'sure',
      candidates: [
        {
          id: 'cand-4',
          action: 'create',
          table: 'expenses',
          resultLabel: 'Expense · Groceries',
          level: 'sure',
          matchedConditions: ['Description contains "silpo"'],
          sourceLabel: 'Silpo groceries',
          prefill: { label: 'Groceries', description: 'SILPO REFUND' },
        },
      ],
    },
  },
  {
    id: 5,
    date: '2026-03-06',
    institution: 'Privat',
    account: 'Universal •• 4821',
    original_amount: 0.0,
    original_currency: 'EUR',
    bank_description: 'Card check',
    bank_counterparty: null,
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'ignore',
      label: 'Ignore',
      level: 'sure',
      candidates: [
        {
          id: 'cand-5',
          action: 'ignore',
          resultLabel: 'Ignore',
          level: 'sure',
          matchedConditions: ['Amount equals 0'],
          sourceLabel: 'Zero-amount check',
        },
      ],
    },
  },
  {
    id: 6,
    date: '2026-03-07',
    institution: 'Privat',
    account: 'Universal •• 4821',
    original_amount: -20.0,
    original_currency: 'EUR',
    bank_description: 'Pharmacy',
    bank_counterparty: 'Apteka 911',
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: null,
  },
  // Built-in target proposals (future releases shown in prototype)
  {
    id: 7,
    date: '2026-03-08',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: -200.0,
    original_currency: 'EUR',
    bank_description: 'TRANSFER TO OWN CARD',
    bank_counterparty: 'Own account',
    counterparty_account: 'UA21 3052 9900 0002 6201 0048 21',
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'transfers',
      label: 'Transfer to Privat card',
      level: 'sure',
      candidates: [
        {
          id: 'cand-7',
          action: 'create',
          table: 'transfers',
          resultLabel: 'Transfer to Privat card',
          level: 'sure',
          builtIn: true,
          sourceLabel: 'Built-in: Opposite side of transfer',
          target: {
            kind: 'Transaction',
            label: 'Privat · Universal •• 4821',
            description: '2026-03-08 · TRANSFER FROM MONOBANK',
            amount: '+200.00 EUR',
          },
          prefill: { label: 'Privat · Universal •• 4821', description: 'TRANSFER TO OWN CARD' },
        },
      ],
    },
  },
  {
    id: 8,
    date: '2026-03-09',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: 45.0,
    original_currency: 'EUR',
    bank_description: 'REVERSAL SILPO 123 KYIV',
    bank_counterparty: 'Silpo',
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'refunds',
      label: 'Refund of Expense · Groceries',
      level: 'suggestion',
      candidates: [
        {
          id: 'cand-8',
          action: 'create',
          table: 'expenses',
          resultLabel: 'Refund of Expense · Groceries',
          level: 'suggestion',
          builtIn: true,
          sourceLabel: 'Built-in: Refund of operation',
          target: {
            kind: 'Expense',
            label: 'Groceries',
            description: '2026-03-02 · SILPO 123 KYIV',
            amount: '45.00 EUR',
          },
          prefill: { label: 'Groceries', description: 'REVERSAL SILPO 123 KYIV' },
        },
      ],
    },
  },
  {
    id: 9,
    date: '2026-03-10',
    institution: 'Wise',
    account: 'Euro',
    original_amount: -3.5,
    original_currency: 'EUR',
    bank_description: 'WIRE TRANSFER FEE',
    bank_counterparty: 'Wise Europe',
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'commissions',
      label: 'Commission of Wire transfer',
      level: 'sure',
      candidates: [
        {
          id: 'cand-9',
          action: 'create',
          table: 'commissions',
          resultLabel: 'Commission of Wire transfer',
          level: 'sure',
          builtIn: true,
          sourceLabel: 'Built-in: Commission of transaction',
          target: {
            kind: 'Transaction',
            label: 'CLIENT WIRE',
            description: '2026-03-10 · Wise · Euro',
            amount: '-500.00 EUR',
          },
          prefill: { label: 'Transfer fee', description: 'WIRE TRANSFER FEE' },
        },
      ],
    },
  },
  {
    id: 10,
    date: '2026-03-11',
    institution: 'XTB',
    account: 'Broker EUR',
    original_amount: 15.4,
    original_currency: 'USD',
    bank_description: 'DIVIDEND PAYOUT',
    bank_counterparty: 'XTB',
    counterparty_account: null,
    asset: 'UNKN',
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'dividends',
      label: 'Dividend',
      level: 'sure',
      candidates: [
        {
          id: 'cand-10',
          action: 'create',
          table: 'dividends',
          resultLabel: 'Dividend',
          level: 'sure',
          matchedConditions: ['Transaction Type is one of "Dividend"', 'Institution is one of "XTB"'],
          sourceLabel: 'XTB dividend',
          prefill: { label: 'Dividend', description: 'DIVIDEND PAYOUT' },
          refusal: 'Stock is required',
        },
      ],
    },
  },
  {
    id: 11,
    date: '2026-03-12',
    institution: 'Privat',
    account: 'Universal •• 4821',
    original_amount: -30.0,
    original_currency: 'EUR',
    bank_description: 'ONLINE STORE 77',
    bank_counterparty: 'Online Store',
    counterparty_account: null,
    asset: null,
    status: 'pending',
    records: [],
    proposal: {
      kind: 'choice',
      bucket: 'expenses',
      buckets: ['expenses', 'ignore'],
      label: '3 options',
      level: 'choice',
      candidates: (
        [
          ['cand-11a', 'expenses', 'Expense · Household', 'Household'],
          ['cand-11b', 'expenses', 'Expense · Dining', 'Dining'],
          ['cand-11c', undefined, 'Ignore', undefined],
        ] as const
      ).map(([id, table, resultLabel, label]) => ({
        id,
        action: table ? ('create' as const) : ('ignore' as const),
        ...(table ? { table } : {}),
        resultLabel,
        level: 'choice' as const,
        matchedConditions: ['Description contains "ONLINE STORE"'],
        sourceLabel: 'Online store',
        ...(label ? { prefill: { label, description: 'ONLINE STORE 77' } } : {}),
      })),
    },
  },
  {
    id: 12,
    date: '2026-03-13',
    institution: 'XTB',
    account: 'Broker EUR',
    original_amount: -1000.0,
    original_currency: 'EUR',
    bank_description: 'VWCE BUY 10',
    bank_counterparty: 'XTB',
    counterparty_account: null,
    asset: 'VWCE',
    status: 'pending',
    records: [],
    proposal: {
      kind: 'single',
      bucket: 'investments',
      label: 'Investment',
      level: 'sure',
      candidates: [
        {
          id: 'cand-12',
          action: 'create',
          table: 'investments',
          resultLabel: 'Investment',
          level: 'sure',
          matchedConditions: ['Transaction Type is one of "Buy", "Sell"', 'Institution is one of "XTB"'],
          sourceLabel: 'XTB trades',
          prefill: { label: 'VWCE', description: 'VWCE BUY 10' },
        },
      ],
    },
  },
];

const recordMenuItems: ActionMenuItem[] = [
  { value: 'expenses', label: 'Expense', icon: ShoppingBag },
  { value: 'incomes', label: 'Income', icon: TrendingUp },
  { value: 'taxes', label: 'Tax', icon: Receipt },
  { value: 'commissions', label: 'Commission', icon: Percent },
  { value: 'dividends', label: 'Dividend', icon: Coins },
  { value: 'transfers', label: 'Transfer', icon: ArrowLeftRight },
];

const tableNames: Record<LinkTable, string> = {
  expenses: 'Expense',
  incomes: 'Income',
  taxes: 'Tax',
  commissions: 'Commission',
  dividends: 'Dividend',
  transfers: 'Transfer',
  investments: 'Investment',
  crypto_investments: 'Crypto Investment',
  debt_records: 'Debt',
};

const noop = () => undefined;

// ---------------------------------------------------------------------------
// Shared visual helpers
// ---------------------------------------------------------------------------

function BuiltInIcon({ disabled }: { disabled?: boolean }) {
  return (
    <Tooltip content={disabled ? 'Built-in rule (disabled)' : 'Built-in rule'}>
      <span
        role="img"
        aria-label={disabled ? 'Built-in rule (disabled)' : 'Built-in rule'}
        className="inline-flex shrink-0 items-center text-text-muted"
      >
        <Lock className="size-3.5" aria-hidden />
      </span>
    </Tooltip>
  );
}

function EnabledToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <span className="inline-flex h-8.5 w-25 shrink-0 items-center gap-2">
      <Switch checked={checked} onChange={onChange} aria-label={checked ? 'Enabled' : 'Disabled'} />
      <span onClick={() => onChange(!checked)} className="font-label cursor-pointer text-text-muted select-none">
        {checked ? 'Enabled' : 'Disabled'}
      </span>
    </span>
  );
}

function formatBatchApproveToast(counts: { approved: number; ignored: number; left: number; failed: number }): string {
  const first: string[] = [];
  if (counts.approved > 0) first.push(`${counts.approved} approved`);
  if (counts.ignored > 0) first.push(`${counts.ignored} ignored`);
  const parts: string[] = [];
  if (first.length > 0) parts.push(`${first.join(', ')}.`);
  if (counts.left > 0) parts.push(`${counts.left} left for review.`);
  if (counts.failed > 0) parts.push(`${counts.failed} failed.`);
  return parts.length > 0 ? parts.join(' ') : 'Nothing approved.';
}

// ---------------------------------------------------------------------------
// Condition Row Editor (shared by User Rule dialog and Built-in Rule dialog)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// User Rule Dialog (Add / Edit)
// ---------------------------------------------------------------------------

function validateConditions(conditions: RuleCondition[], required: boolean): string | undefined {
  if (required && conditions.length === 0) return 'A rule needs a condition.';
  for (let i = 0; i < conditions.length; i++) {
    const c = conditions[i];
    if (c.operator === 'is empty' || c.operator === 'is not empty') continue;
    if (c.operator === 'between' || c.operator === 'is not between') {
      if (!c.values[0]?.trim() || !c.values[1]?.trim()) {
        return `Condition ${i + 1}: enter both bounds.`;
      }
    } else if (c.values.length === 0 || c.values.every((v) => v.trim() === '')) {
      return `Condition ${i + 1}: enter a value.`;
    }
  }
  return undefined;
}

type RuleFormErrors = {
  name?: string;
  conditions?: string;
  results?: string;
};

/** The lists the cards of the results pick from. */
const resultCardOptions: ResultOptions = {
  kinds: resultKindOptions,
  categories: expenseCategoryOptions,
  incomeCategories: incomeCategoryOptions,
  taxTypes: taxTypeOptions,
  taxBases: taxBaseOptions,
  commissionTypes: commissionTypeOptions,
  transferTypes: [
    { value: 'transfer', label: 'Transfer' },
    { value: 'atm', label: 'ATM' },
  ],
  debtDirections: [
    { value: 'lent', label: 'Lent' },
    { value: 'borrowed', label: 'Borrowed' },
  ],
};

/** Enable auto approval, as the dialog of a rule and that of a built-in rule show it. */
function AutoApprovalField({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Checkbox label="Enable auto approval" checked={checked} disabled={disabled} onChange={onChange} />
      <p className="font-caption text-text-muted">
        {disabled ? 'Only for a Sure level.' : 'Sure matches are approved without asking.'}
      </p>
    </div>
  );
}

/** A section of the dialog of a built-in rule: its name over a card with its fixed Level, what is beside it, and its limits. */
function MatchSection({
  title,
  level,
  beside,
  children,
}: {
  title: string;
  level: 'sure' | 'suggestion';
  beside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2">
      <span className="font-label text-text">{title}</span>
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-muted p-3">
        <div className="flex items-start gap-6">
          <ToggleGroup
            label="Level"
            type="single"
            value={level}
            onChange={() => undefined}
            options={levelOptions
              .filter((option) => option.value === level)
              .map((option) => ({ ...option, disabled: true }))}
          />
          {beside}
        </div>
        {children}
      </div>
    </div>
  );
}

let nextResultKey = 0;

function UserRuleDialog({
  initial,
  onSave,
  onClose,
}: {
  initial?: PrototypeRule;
  onSave: (rule: PrototypeRule) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [priority, setPriority] = useState(String(initial?.priority ?? 0));
  const [conditions, setConditions] = useState<RuleCondition[]>(
    initial?.conditions.length
      ? initial.conditions.map((c) => ({ ...c, values: [...c.values] }))
      : [{ id: makeConditionId(), field: 'description', operator: 'contains', values: [''] }],
  );
  const [results, setResults] = useState<(ResultDraft & { key: number })[]>(() =>
    ruleResultsOf(initial).map((result) => ({ ...result, key: ++nextResultKey })),
  );
  const [level, setLevel] = useState<RuleLevel>(initial?.level ?? 'suggestion');
  const [autoApprove, setAutoApprove] = useState(initial?.autoApprove ?? false);
  // A rule of several results is kept as a Suggestion.
  const several = results.length > 1;
  const shownLevel = several ? 'suggestion' : level;
  const changeLevel = (next: RuleLevel) => {
    setLevel(next);
    if (next !== 'sure') setAutoApprove(false);
  };
  const [errors, setErrors] = useState<RuleFormErrors>({});

  const handleSave = () => {
    const next: RuleFormErrors = {};
    if (name.trim() === '') next.name = 'Name is required.';
    const condError = validateConditions(conditions, true);
    if (condError) next.conditions = condError;
    const missing = results.findIndex(
      (result) =>
        (result.kind === 'expenses' && !result.category) || (result.kind === 'incomes' && !result.incomeCategory),
    );
    if (missing >= 0)
      next.results = `Result ${missing + 1}: ${results[missing].kind === 'expenses' ? 'Category' : 'Income category'} is required.`;
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});
    const [first] = results;
    const resultKind = first.kind;
    onSave({
      id: initial?.id ?? Date.now(),
      name: name.trim(),
      builtIn: false,
      enabled,
      autoApprove,
      resultBucket: resultKind,
      conditions,
      resultKind,
      category: resultKind === 'expenses' ? first.category : undefined,
      incomeCategory: resultKind === 'incomes' ? first.incomeCategory : undefined,
      taxType: resultKind === 'taxes' ? first.taxType : undefined,
      taxBase: resultKind === 'taxes' ? first.taxBase : undefined,
      commissionType: resultKind === 'commissions' ? first.commissionType : undefined,
      results:
        results.length > 1
          ? results.map(({ kind, category, incomeCategory, taxType, taxBase, commissionType }) => ({
              kind,
              category,
              incomeCategory,
              taxType,
              taxBase,
              commissionType,
            }))
          : undefined,
      level: shownLevel,
      priority: Number(priority),
      pending: initial?.pending ?? 0,
      conflicts: initial?.conflicts,
    });
  };

  return (
    <Dialog title={initial ? 'Edit Rule' : 'Add Rule'} size="wide" onClose={onClose}>
      <DialogBody>
        <FormStack>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <TextInput
                label="Name"
                required
                placeholder="e.g. Silpo groceries"
                value={name}
                error={errors.name}
                onChange={(v) => {
                  setName(v);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
              />
            </div>
            <div className="w-24 shrink-0">
              <AmountInput signed label="Priority" value={priority} onChange={setPriority} />
            </div>
            <div className="mt-6">
              <EnabledToggle checked={enabled} onChange={setEnabled} />
            </div>
          </div>

          <div className="flex items-start gap-6">
            <ToggleGroup
              label="Level"
              type="single"
              value={shownLevel}
              onChange={changeLevel}
              options={levelOptions.map((option) => ({ ...option, disabled: several }))}
            />
            {/* The checkbox with its line is centered on the buttons of Level, which are under its label. */}
            <div className="mt-5">
              <AutoApprovalField checked={autoApprove} disabled={shownLevel !== 'sure'} onChange={setAutoApprove} />
            </div>
          </div>
          <div className="@container flex flex-col items-start gap-2">
            <div className="flex w-full items-baseline justify-between gap-2">
              <span className="font-label text-text">Conditions *</span>
              <span className="font-caption text-text-muted">Matches when all conditions fit</span>
            </div>
            {errors.conditions && (
              <div className="w-full">
                <MessageBox kind="error">{errors.conditions}</MessageBox>
              </div>
            )}
            {conditions.map((cond, index) => (
              <ConditionRowEditor
                key={cond.id}
                index={index}
                condition={cond}
                fields={conditionFields()}
                canRemove={conditions.length > 1}
                onChange={(next) => {
                  setConditions((prev) => prev.map((c, i) => (i === index ? { ...next, id: c.id } : c)));
                  if (errors.conditions) setErrors((prev) => ({ ...prev, conditions: undefined }));
                }}
                onRemove={() => {
                  setConditions((prev) => prev.filter((_, i) => i !== index));
                  if (errors.conditions) setErrors((prev) => ({ ...prev, conditions: undefined }));
                }}
              />
            ))}
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => {
                setConditions((prev) => [
                  ...prev,
                  { id: makeConditionId(), field: 'description', operator: 'contains', values: [''] },
                ]);
                if (errors.conditions) setErrors((prev) => ({ ...prev, conditions: undefined }));
              }}
            >
              Add condition
            </Button>
          </div>

          <div className="flex flex-col items-start gap-2">
            <div className="flex w-full items-baseline justify-between gap-2">
              <span className="font-label text-text">Results *</span>
              <span className="font-caption text-text-muted">Several results are offered to choose from</span>
            </div>
            {errors.results && (
              <div className="w-full">
                <MessageBox kind="error">{errors.results}</MessageBox>
              </div>
            )}
            {results.map((result, index) => (
              <ResultCardEditor
                key={result.key}
                index={index}
                draft={result}
                options={resultCardOptions}
                canRemove={results.length > 1}
                onChange={(next) => {
                  setResults((prev) => prev.map((each, at) => (at === index ? { ...next, key: each.key } : each)));
                  if (errors.results) setErrors((prev) => ({ ...prev, results: undefined }));
                }}
                onRemove={() => setResults((prev) => prev.filter((_, at) => at !== index))}
              />
            ))}
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => {
                setResults((prev) => [...prev, { ...ruleResultsOf()[0], key: ++nextResultKey }]);
                setAutoApprove(false);
              }}
            >
              Add result
            </Button>
          </div>
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={handleSave}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Built-in Rule Dialog (Enabled, limits, optional narrowing conditions, fixed result, level)
// ---------------------------------------------------------------------------

function BuiltInRuleDialog({
  rule,
  onSave,
  onClose,
}: {
  rule: PrototypeRule;
  onSave: (updated: PrototypeRule) => void;
  onClose: () => void;
}) {
  const limits = rule.limits ?? {};
  const [enabled, setEnabled] = useState(rule.enabled ?? true);
  const [autoApprove, setAutoApprove] = useState(rule.autoApprove ?? false);
  const [priority, setPriority] = useState(String(rule.priority ?? 80));
  const [exactDays, setExactDays] = useState(String(limits.exactDays ?? ''));
  const [closeDays, setCloseDays] = useState(String(limits.closeDays ?? ''));
  const [amountPercent, setAmountPercent] = useState(String(limits.amountPercent ?? ''));
  const [conditions, setConditions] = useState<RuleCondition[]>(
    rule.conditions.map((c) => ({ ...c, values: [...c.values] })),
  );
  const commission = rule.name === 'Commission of transaction';
  const line = (label: string, text: string) => (
    <div className="flex items-baseline gap-3">
      <span className="w-28 shrink-0 font-label text-text">{label}</span>
      <span className="font-body text-text-muted">{text}</span>
    </div>
  );

  const handleSave = () =>
    onSave({
      ...rule,
      enabled,
      autoApprove,
      priority: Number(priority) || 0,
      limits: {
        ...(limits.exactDays !== undefined ? { exactDays: Math.max(0, Number(exactDays) || 0) } : {}),
        ...(limits.closeDays !== undefined ? { closeDays: Math.max(0, Number(closeDays) || 0) } : {}),
        ...(limits.amountPercent !== undefined ? { amountPercent: Math.max(0, Number(amountPercent) || 0) } : {}),
      },
      conditions,
    });

  return (
    <Dialog title={rule.name} size="wide" onClose={onClose}>
      <DialogBody>
        <FormStack>
          <div className="flex items-start gap-3">
            <div className="w-24 shrink-0">
              <AmountInput signed label="Priority" value={priority} onChange={setPriority} />
            </div>
            <span className="mt-6 inline-flex h-8.5 shrink-0 items-center">
              <EnabledToggle checked={enabled} onChange={setEnabled} />
            </span>
          </div>
          {line('Result', rule.fixedResult ?? '')}
          <MatchSection
            title="Exact match"
            level="sure"
            beside={
              <div className="mt-5">
                <AutoApprovalField checked={autoApprove} onChange={setAutoApprove} />
              </div>
            }
          >
            {limits.exactDays !== undefined && (
              <div className="w-32">
                <AmountInput label="Within days" value={exactDays} onChange={setExactDays} />
              </div>
            )}
          </MatchSection>
          <MatchSection
            title="Close match"
            level="suggestion"
            beside={
              rule.name.startsWith('Opposite side') && (
                <p className="mt-7.5 font-caption text-text-muted">Sure on a named account.</p>
              )
            }
          >
            <div className="flex items-start gap-3">
              {limits.closeDays !== undefined && (
                <div className="w-32">
                  <AmountInput label="Within days" value={closeDays} onChange={setCloseDays} />
                </div>
              )}
              {limits.amountPercent !== undefined && (
                <div className="w-32">
                  <AmountInput
                    label={commission ? 'Not above' : 'Amount within'}
                    value={amountPercent}
                    onChange={setAmountPercent}
                  />
                </div>
              )}
            </div>
            {commission && conditions.length === 0 && (
              <span className="font-caption text-text-muted">A close match needs a condition</span>
            )}
          </MatchSection>
          <div className="@container flex flex-col items-start gap-2">
            <span className="font-label text-text">Conditions (optional)</span>
            {conditions.map((cond, index) => (
              <ConditionRowEditor
                key={cond.id}
                index={index}
                condition={cond}
                fields={conditionFields()}
                canRemove
                onChange={(next) =>
                  setConditions((prev) => prev.map((c, i) => (i === index ? { ...next, id: c.id } : c)))
                }
                onRemove={() => setConditions((prev) => prev.filter((_, i) => i !== index))}
              />
            ))}
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() =>
                setConditions((prev) => [
                  ...prev,
                  { id: makeConditionId(), field: 'institution', operator: 'is one of', values: [] },
                ])
              }
            >
              Add condition
            </Button>
          </div>
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={handleSave}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Vacations Dialog (Enabled, result category, categories, dates, optional conditions)
// ---------------------------------------------------------------------------

const vacationCategoryOptions: readonly SelectOption<string>[] = [
  ...expenseCategoryOptions,
  { value: 'Vacation', label: 'Vacation' },
];

const periodText = (period: VacationPeriod) => `${period.from} to ${period.to}`;

function VacationsDialog({
  rule,
  onSave,
  onClose,
}: {
  rule: PrototypeRule;
  onSave: (updated: PrototypeRule) => void;
  onClose: () => void;
}) {
  const settings = rule.vacation ?? { categories: [], periods: [] };
  const latestFirst = (periods: VacationPeriod[]) => [...periods].sort((a, b) => b.from.localeCompare(a.from));
  const [enabled, setEnabled] = useState(rule.enabled);
  const [category, setCategory] = useState(settings.category ?? '');
  const [categories, setCategories] = useState(settings.categories);
  const [periods, setPeriods] = useState(() => latestFirst(settings.periods));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [conditions, setConditions] = useState<RuleCondition[]>(
    rule.conditions.map((c) => ({ ...c, values: [...c.values] })),
  );

  return (
    <Dialog title={rule.name} size="wide" onClose={onClose}>
      <DialogBody>
        <FormStack>
          <span className="inline-flex h-8.5 shrink-0 items-center">
            <EnabledToggle checked={enabled} onChange={setEnabled} />
          </span>
          <Select
            label="Result category"
            value={category}
            onChange={setCategory}
            options={[{ value: '', label: 'No category' }, ...vacationCategoryOptions]}
          />
          <div role="group" aria-label="Categories" className="flex flex-col items-start gap-1">
            <span className="font-label text-text">Categories</span>
            <MultiSelect
              value={categories}
              onChange={setCategories}
              options={vacationCategoryOptions}
              placeholder="No categories"
              allLabel="All categories"
            />
          </div>
          <div role="group" aria-label="Dates" className="flex flex-col items-start gap-2">
            <div className="flex items-end gap-3">
              <DateField label="First date" value={from} onChange={setFrom} />
              <DateField label="Last date" value={to} onChange={setTo} />
              <Button
                variant="secondary"
                icon={Plus}
                disabled={from.length < 10 || to.length < 10}
                onClick={() => {
                  setPeriods(latestFirst([...periods, { from, to }]));
                  setFrom('');
                  setTo('');
                }}
              >
                Add
              </Button>
            </div>
            {periods.length > 0 && (
              <ul aria-label="Dates" className="flex flex-col gap-1">
                {periods.map((period, index) => (
                  <li key={`${periodText(period)}-${index}`} className="group flex items-center gap-2">
                    <span className="font-numeric text-text">{periodText(period)}</span>
                    {!settings.periods.some((each) => periodText(each) === periodText(period)) && (
                      <StatusBadge kind="success" variant="soft" icon={Plus} label="New" />
                    )}
                    <RowIconButton
                      icon={Trash2}
                      label={`Remove ${periodText(period)}`}
                      onClick={() => setPeriods(periods.filter((_, at) => at !== index))}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="@container flex flex-col items-start gap-2">
            <span className="font-label text-text">Conditions (optional)</span>
            {conditions.map((cond, index) => (
              <ConditionRowEditor
                key={cond.id}
                index={index}
                condition={cond}
                fields={conditionFields()}
                canRemove
                onChange={(next) =>
                  setConditions((prev) => prev.map((c, i) => (i === index ? { ...next, id: c.id } : c)))
                }
                onRemove={() => setConditions((prev) => prev.filter((_, i) => i !== index))}
              />
            ))}
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() =>
                setConditions((prev) => [
                  ...prev,
                  { id: makeConditionId(), field: 'description', operator: 'does not contain', values: [] },
                ])
              }
            >
              Add condition
            </Button>
          </div>
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          type="submit"
          onClick={() =>
            onSave({ ...rule, enabled, vacation: { category: category || undefined, categories, periods }, conditions })
          }
        >
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** A grocery expense approved before its vacation was added to Vacations, which asks about its category. */
const reviewedTransaction: PrototypePendingTx = {
  ...initialPendingTransactions[0],
  id: 903,
  records: [{ table: 'expenses', id: 903, original_amount: 45, adds: -45, label: 'Groceries', description: 'Picnic' }],
  proposal: {
    kind: 'choice',
    bucket: 'expenses',
    label: '2 options',
    level: 'choice',
    candidates: [
      {
        id: 'cand-review-1',
        action: 'create',
        table: 'expenses',
        resultLabel: 'Expense · Vacation',
        level: 'choice',
        sourceLabel: 'Built-in: Vacations',
        builtIn: true,
        review: true,
      },
      {
        id: 'cand-review-2',
        action: 'create',
        table: 'expenses',
        resultLabel: 'Expense · Groceries',
        level: 'choice',
        sourceLabel: 'Current category',
        review: true,
      },
    ],
  },
};

/** The change of the bank of the reviews of the bank: the import changed the description. */
const bankChange: ProposalChange = { time: '2026-12-20 09:12', lines: ['Description: SILPO 123 KYIV => UBER TRIP'] };

/** A grocery expense whose description the bank changed so that a rule of taxis now fits it. */
const bankReviewedTransaction: PrototypePendingTx = {
  ...initialPendingTransactions[0],
  id: 904,
  bank_description: 'UBER TRIP',
  records: [{ table: 'expenses', id: 904, original_amount: 45, adds: -45, label: 'Groceries', description: null }],
  proposal: {
    kind: 'choice',
    bucket: 'expenses',
    label: '2 options',
    level: 'choice',
    change: bankChange,
    candidates: [
      {
        id: 'cand-bank-1',
        action: 'create',
        table: 'expenses',
        resultLabel: 'Expense · Transport',
        level: 'choice',
        matchedConditions: ['Description contains "UBER"'],
        sourceLabel: 'UBER',
        review: true,
      },
      {
        id: 'cand-bank-2',
        action: 'create',
        table: 'expenses',
        resultLabel: 'Expense · Groceries',
        level: 'choice',
        sourceLabel: 'Keep as is',
        review: true,
      },
    ],
  },
};

/** A grocery expense of a vacation the bank changed so that a rule of own cards fits it: one Choice of both reviews. */
const bankAndVacationTransaction: PrototypePendingTx = {
  ...bankReviewedTransaction,
  id: 905,
  bank_description: 'TO PRIVAT CARD',
  proposal: {
    kind: 'choice',
    bucket: 'transfers',
    label: '3 options',
    level: 'choice',
    change: { time: '2026-12-20 09:12', lines: ['Description: SILPO 123 KYIV => TO PRIVAT CARD'] },
    candidates: [
      {
        id: 'cand-joined-1',
        action: 'create',
        table: 'transfers',
        resultLabel: 'Transfer to Privat card',
        level: 'choice',
        matchedConditions: ['Description contains "PRIVAT CARD"'],
        sourceLabel: 'Own cards',
        review: true,
      },
      {
        id: 'cand-joined-2',
        action: 'create',
        table: 'expenses',
        resultLabel: 'Expense · Vacation',
        level: 'choice',
        sourceLabel: 'Built-in: Vacations',
        builtIn: true,
        review: true,
      },
      {
        id: 'cand-joined-3',
        action: 'create',
        table: 'expenses',
        resultLabel: 'Expense · Groceries',
        level: 'choice',
        sourceLabel: 'Keep as is',
        review: true,
      },
    ],
  },
};

/** A transaction of two records whose amount the bank changed: the reason without a Choice. */
const bankPartsTransaction: PrototypePendingTx = {
  ...initialPendingTransactions[0],
  id: 906,
  original_amount: -55,
  records: [
    { table: 'expenses', id: 906, original_amount: 30, adds: -30, label: 'Groceries', description: null },
    { table: 'expenses', id: 907, original_amount: 20, adds: -20, label: 'Pharmacy', description: null },
  ],
  proposal: {
    kind: 'single',
    bucket: 'expenses',
    label: '',
    level: 'unmatched',
    change: { time: '2026-12-20 09:12', lines: ['Amount: -50.00 => -55.00'] },
    candidates: [],
  },
};

// ---------------------------------------------------------------------------
// Proposal section inside Transaction Details (dedicated section below actions)
// ---------------------------------------------------------------------------

/** The section Proposal of a transaction: the section of the app, `ProposalSection`, a match with a target too. */
function ProposalView({
  proposal,
  standalone = false,
  disabled,
  onApprove,
  onEdit,
}: {
  proposal: TransactionProposal;
  standalone?: boolean;
  disabled?: boolean;
  onApprove: (candidate: ProposalCandidate) => void;
  onEdit: (candidate: ProposalCandidate) => void;
}) {
  const byKey = new Map(proposal.candidates.map((candidate) => [candidate.id, candidate]));
  const section = (
    <ProposalSection
      options={proposal.kind === 'single' ? undefined : proposal.label}
      change={proposal.change}
      matches={proposal.candidates.map((candidate) => ({
        key: candidate.id,
        label: candidate.resultLabel,
        level: candidate.level,
        lines: candidate.matchedConditions ?? [],
        rules: candidate.sourceLabel,
        editable: candidate.action === 'create' && !candidate.target && !candidate.review,
        ...(candidate.target && {
          target: {
            account: candidate.target.kind,
            date: candidate.target.label,
            amount: candidate.target.amount ?? '',
            description: candidate.target.description ?? null,
            onOpen: noop,
          },
        }),
      }))}
      disabled={disabled}
      onApprove={(item) => {
        const candidate = byKey.get(item.key);
        if (candidate) onApprove(candidate);
      }}
      onEdit={(item) => {
        const candidate = byKey.get(item.key);
        if (candidate) onEdit(candidate);
      }}
    />
  );
  return standalone ? <div className="rounded-lg border border-border bg-surface-elevated">{section}</div> : section;
}

// ---------------------------------------------------------------------------
// Prefilled New Record Dialog (opened by Proposal Edit or table refusal)
// ---------------------------------------------------------------------------

function PrefilledRecordDialog({
  transaction,
  table,
  prefill,
  errorMessage,
  onSave,
  onClose,
}: {
  transaction: PrototypePendingTx;
  table: LinkTable;
  prefill?: { label: string; description?: string };
  errorMessage?: string;
  onSave: (label: string, description: string) => void;
  onClose: () => void;
}) {
  const defaultAmt =
    table === 'expenses' || table === 'taxes' || table === 'commissions'
      ? (-transaction.original_amount).toFixed(2)
      : Math.abs(transaction.original_amount).toFixed(2);
  const [label, setLabel] = useState(prefill?.label ?? '');
  const [description, setDescription] = useState(prefill?.description ?? transaction.bank_description);
  const [stock, setStock] = useState('');

  return (
    <Dialog title={`Add ${tableNames[table]}`} onClose={onClose}>
      <DialogBody>
        <FormStack>
          <LockedFieldsNotice message="Account, Date, and Currency follow the transaction." />
          {errorMessage && <MessageBox kind="error">{errorMessage}</MessageBox>}
          <FormRow>
            <TextInput label="Date" value={formatDate(transaction.date)} onChange={noop} disabled />
            <TextInput
              label="Account"
              value={`${transaction.institution} · ${transaction.account}`}
              onChange={noop}
              disabled
            />
          </FormRow>
          <FormRow>
            <AmountInput label="Amount" value={defaultAmt} onChange={noop} disabled />
            <TextInput label="Currency" value={transaction.original_currency} onChange={noop} disabled />
          </FormRow>
          {table === 'dividends' ? (
            <Select
              label="Stock"
              required
              value={stock}
              onChange={setStock}
              placeholder="Choose stock..."
              options={[
                { value: 'AAPL', label: 'AAPL · Apple Inc.' },
                { value: 'MSFT', label: 'MSFT · Microsoft Corp.' },
                { value: 'VWCE', label: 'VWCE · Vanguard FTSE All-World' },
              ]}
            />
          ) : (
            <TextInput
              label={table === 'transfers' ? 'To Account' : table === 'investments' ? 'Stock' : 'Category / Type'}
              required
              value={label}
              onChange={setLabel}
            />
          )}
          <TextInput label="Description" value={description} onChange={setDescription} />
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          type="submit"
          disabled={table === 'dividends' && !stock}
          onClick={() => onSave(table === 'dividends' ? stock : label, description)}
        >
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Main Gallery Page
// ---------------------------------------------------------------------------

const ruleResultFilterOptions: readonly MultiSelectOption<string>[] = [
  { value: 'expenses', label: 'Expense' },
  { value: 'incomes', label: 'Income' },
  { value: 'taxes', label: 'Tax' },
  { value: 'commissions', label: 'Commission' },
  { value: 'dividends', label: 'Dividend' },
  { value: 'investments', label: 'Investment' },
  { value: 'crypto_investments', label: 'Crypto Investment' },
  { value: 'ignore', label: 'Ignore' },
  { value: 'transfers', label: 'Transfer to it (built-in)' },
  { value: 'commissions_linked', label: 'Commission linked (built-in)' },
  { value: 'refunds_linked', label: 'Refund linked (built-in)' },
];

const proposalFilterOptions: readonly MultiSelectOption<string>[] = [
  { value: 'expenses', label: 'Expense' },
  { value: 'incomes', label: 'Income' },
  { value: 'taxes', label: 'Tax' },
  { value: 'commissions', label: 'Commission' },
  { value: 'dividends', label: 'Dividend' },
  { value: 'transfers', label: 'Transfer' },
  { value: 'investments', label: 'Investment' },
  { value: 'crypto_investments', label: 'Crypto Investment' },
  { value: 'refunds', label: 'Refund' },
  { value: 'ignore', label: 'Ignore' },
];

const enabledFilterOptions: readonly SelectOption<EnabledFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'enabled', label: 'Enabled' },
  { value: 'disabled', label: 'Disabled' },
];

const ruleOriginFilterOptions: readonly SelectOption<RuleOrigin>[] = [
  { value: 'all', label: 'All' },
  { value: 'builtin', label: 'Built-in' },
  { value: 'custom', label: 'Custom' },
];

const levelFilterOptions: readonly MultiSelectOption<ListedLevel>[] = [
  { value: 'sure', label: 'Sure' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'choice', label: 'Choice' },
];

const proposalLevelFilterOptions: readonly MultiSelectOption<ProposalLevel>[] = [
  { value: 'sure', label: 'Sure' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'choice', label: 'Choice' },
  { value: 'conflict', label: 'Conflict' },
  { value: 'unmatched', label: 'Unmatched' },
];

/** Gallery prototype for Classification Rules (Stage 1). */
export function ClassificationRulesPage() {
  // --- Section 1: Classification Rules state ---
  const [rules, setRules] = useState<PrototypeRule[]>(initialRules);
  const [ruleSearch, setRuleSearch] = useState('');
  const [ruleResultFilter, setRuleResultFilter] = useState<string[]>([]);
  const [ruleLevelFilter, setRuleLevelFilter] = useState<ListedLevel[]>([]);
  const [ruleOriginFilter, setRuleOriginFilter] = useState<RuleOrigin>('all');
  const [ruleEnabledFilter, setRuleEnabledFilter] = useState<EnabledFilter>('all');
  const [ruleSort, setRuleSort] = useState<Sort | undefined>(undefined);
  const [ruleSelection, setRuleSelection] = useState<Selection>(noSelection);
  const [ruleDialog, setRuleDialog] = useState<
    | { kind: 'add' }
    | { kind: 'edit-user'; rule: PrototypeRule }
    | { kind: 'edit-builtin'; rule: PrototypeRule }
    | { kind: 'delete'; ids: number[]; name?: string }
    | { kind: 'file-error'; title: string; message: string }
    | { kind: 'file-replace'; names: string[] }
    | null
  >(null);

  // --- Section 3: Reconciliation state ---
  const [transactions, setTransactions] = useState<PrototypePendingTx[]>(initialPendingTransactions);
  const [reconTab, setReconTab] = useState<TransactionStatus>('pending');
  const [txSearch, setTxSearch] = useState('');
  const [proposalFilter, setProposalFilter] = useState<string[]>([]);
  const [txLevelFilter, setTxLevelFilter] = useState<ProposalLevel[]>([]);
  const [txSort, setTxSort] = useState<Sort | undefined>({ column: 'date', order: 'asc' });
  const [txSelection, setTxSelection] = useState<Selection>(noSelection);
  const [activeTxId, setActiveTxId] = useState<number | null>(null);
  const [prefillDialog, setPrefillDialog] = useState<{
    tx: PrototypePendingTx;
    table: LinkTable;
    prefill?: { label: string; description?: string };
    errorMessage?: string;
  } | null>(null);

  // --- Shared Toast state ---
  // A toast of a transaction that left its tab has Open, which shows the tab it went to.
  const [toast, setToast] = useState<{
    key: number;
    message: string;
    tone: ToastTone;
    icon: LucideIcon;
    tab?: TransactionStatus;
  } | null>(null);
  const showToast = (message: string, tone: ToastTone, icon: LucideIcon, tab?: TransactionStatus) =>
    setToast({ key: Date.now(), message, tone, icon, tab });

  // --- Save of a rule: one with auto approval and pending transactions asks over its dialog first ---
  const [saveQuestion, setSaveQuestion] = useState<{ approves: number; store: () => void } | null>(null);
  const saveRule = (rule: PrototypeRule, store: () => void) => {
    if (rule.enabled && rule.autoApprove && rule.pending > 0) return setSaveQuestion({ approves: rule.pending, store });
    store();
    setRuleDialog(null);
  };
  // --- Save of Vacations with a period added: approved expenses of its dates go back on Pending, after a question ---
  const [reviewQuestion, setReviewQuestion] = useState<{ reviews: number; store: () => void } | null>(null);
  const updateRule = (updated: PrototypeRule) =>
    saveRule(updated, () => setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r))));

  // --- Filtered & sorted rules (built-in always listed first) ---
  const visibleRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    const filtered = rules.filter((r) => {
      if (ruleResultFilter.length > 0 && !ruleBuckets(r).some((bucket) => ruleResultFilter.includes(bucket)))
        return false;
      if (ruleLevelFilter.length > 0 && !ruleLevelFilter.includes(ruleLevelOf(r))) return false;
      if (ruleOriginFilter === 'builtin' && !r.builtIn) return false;
      if (ruleOriginFilter === 'custom' && r.builtIn) return false;
      if (ruleEnabledFilter === 'enabled' && !r.enabled) return false;
      if (ruleEnabledFilter === 'disabled' && r.enabled) return false;
      if (q) {
        const hay = [ruleDisplayName(r), ruleResultLabel(r), ...r.conditions.map(formatConditionReason)]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const compare = (a: PrototypeRule, b: PrototypeRule) => {
      if (!ruleSort) return a.id - b.id;
      const dir = ruleSort.order === 'asc' ? 1 : -1;
      if (ruleSort.column === 'name') return ruleDisplayName(a).localeCompare(ruleDisplayName(b)) * dir;
      if (ruleSort.column === 'enabled') return (Number(a.enabled) - Number(b.enabled)) * dir;
      if (ruleSort.column === 'priority') return ((a.priority ?? 0) - (b.priority ?? 0)) * dir;
      if (ruleSort.column === 'result') return ruleResultLabel(a).localeCompare(ruleResultLabel(b)) * dir;
      if (ruleSort.column === 'level') return ruleLevelOf(a).localeCompare(ruleLevelOf(b)) * dir;
      if (ruleSort.column === 'auto_approve')
        return (Number(a.autoApprove ?? false) - Number(b.autoApprove ?? false)) * dir;
      if (ruleSort.column === 'pending') return (a.pending - b.pending) * dir;
      if (ruleSort.column === 'conflicts') return ((a.conflicts ?? 0) - (b.conflicts ?? 0)) * dir;
      return 0;
    };

    const builtIns = filtered.filter((r) => r.builtIn).sort(compare);
    const userRules = filtered.filter((r) => !r.builtIn).sort(compare);
    return [...builtIns, ...userRules];
  }, [rules, ruleSearch, ruleResultFilter, ruleLevelFilter, ruleOriginFilter, ruleEnabledFilter, ruleSort]);

  const ruleColumns: Column<PrototypeRule>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Name',
        kind: 'longText',
        sortable: true,
        render: (row) => (
          <span className={classes('inline-flex items-center gap-2', !row.enabled && 'opacity-60')}>
            {row.builtIn && <BuiltInIcon disabled={!row.enabled} />}
            <span className="font-body text-heading">{ruleDisplayName(row)}</span>
          </span>
        ),
      },
      {
        id: 'enabled',
        header: 'Enabled',
        kind: 'flag',
        sortable: true,
        value: (row) => row.enabled,
      },
      {
        id: 'priority',
        header: 'Priority',
        kind: 'amount',
        sortable: true,
        render: (row) => (
          <span className={classes('font-numeric text-heading', !row.enabled && 'opacity-60')}>
            {row.builtIn ? '' : (row.priority ?? 0)}
          </span>
        ),
      },
      {
        id: 'result',
        header: 'Result',
        kind: 'text',
        sortable: true,
        render: (row) => {
          const text = ruleResultLabel(row);
          return (
            <span
              className={classes(
                'font-body',
                text === 'Ignore' ? 'text-text-muted' : 'text-heading',
                !row.enabled && 'opacity-60',
              )}
            >
              {text}
            </span>
          );
        },
      },
      {
        id: 'level',
        header: 'Level',
        kind: 'text',
        sortable: true,
        render: (row) => (
          <span className={classes(!row.enabled && 'opacity-60')}>
            <LevelBadge level={ruleLevelOf(row)} />
          </span>
        ),
      },
      {
        id: 'auto_approve',
        header: 'Auto Approval',
        kind: 'flag',
        sortable: true,
        value: (row) => row.autoApprove || null,
      },
      {
        id: 'pending',
        header: 'Pending',
        kind: 'amount',
        sortable: true,
        render: (row) => (
          <span
            className={classes(
              'font-numeric',
              row.pending > 0 ? 'text-heading' : 'text-text-muted',
              !row.enabled && 'opacity-60',
            )}
          >
            {row.pending}
          </span>
        ),
      },
      {
        id: 'conflicts',
        header: 'Conflicts',
        kind: 'amount',
        sortable: true,
        render: (row) => {
          const count = row.conflicts ?? 0;
          return (
            <span
              className={classes(
                'font-numeric',
                count > 0 ? 'font-medium text-danger-text' : 'text-text-muted',
                !row.enabled && 'opacity-60',
              )}
            >
              {count}
            </span>
          );
        },
      },
    ],
    [],
  );

  const selectedRuleIds = useMemo(() => {
    if (ruleSelection.all) {
      return visibleRules.filter((r) => !ruleSelection.except.includes(r.id)).map((r) => r.id);
    }
    return ruleSelection.ids;
  }, [ruleSelection, visibleRules]);

  const selectedDeletableIds = useMemo(
    () => selectedRuleIds.filter((id) => !rules.find((r) => r.id === id)?.builtIn),
    [selectedRuleIds, rules],
  );

  // --- Filtered & sorted transactions for Reconciliation ---
  const tabCounts = useMemo(
    () => ({
      pending: transactions.filter((t) => t.status === 'pending').length,
      approved: transactions.filter((t) => t.status === 'approved').length,
      ignored: transactions.filter((t) => t.status === 'ignored').length,
    }),
    [transactions],
  );

  const visibleTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    const list = transactions.filter((t) => {
      if (t.status !== reconTab) return false;
      if (reconTab === 'pending') {
        if (proposalFilter.length > 0) {
          const buckets = t.proposal ? (t.proposal.buckets ?? [t.proposal.bucket]) : ['none'];
          if (!buckets.some((bucket) => proposalFilter.includes(bucket))) return false;
        }
        if (txLevelFilter.length > 0) {
          const level: ProposalLevel = t.proposal?.level ?? 'unmatched';
          if (!txLevelFilter.includes(level)) return false;
        }
      }
      if (q) {
        const hay = [t.bank_description, t.bank_counterparty ?? '', t.institution, t.account, t.proposal?.label ?? '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (!txSort) return list;
    const dir = txSort.order === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (txSort.column === 'date') return a.date.localeCompare(b.date) * dir;
      if (txSort.column === 'amount') return (a.original_amount - b.original_amount) * dir;
      if (txSort.column === 'proposal') return (a.proposal?.label ?? '').localeCompare(b.proposal?.label ?? '') * dir;
      if (txSort.column === 'level')
        return (a.proposal?.level ?? 'unmatched').localeCompare(b.proposal?.level ?? 'unmatched') * dir;
      return 0;
    });
  }, [transactions, reconTab, txSearch, proposalFilter, txLevelFilter, txSort]);

  const reconColumns: Column<PrototypePendingTx>[] = useMemo(() => {
    const base: Column<PrototypePendingTx>[] = [
      {
        id: 'date',
        header: 'Date',
        kind: 'date',
        sortable: true,
        value: (row) => formatDate(row.date),
      },
      {
        id: 'account',
        header: 'Account',
        kind: 'text',
        value: (row) => `${row.institution} · ${row.account}`,
      },
      {
        id: 'amount',
        header: 'Amount',
        kind: 'amount',
        sortable: true,
        render: (row) => (
          <span className="font-numeric whitespace-nowrap text-heading">
            {`${formatAmount(row.original_amount)} ${row.original_currency}`}
          </span>
        ),
      },
      {
        id: 'description',
        header: 'Description',
        kind: 'longText',
        value: (row) => row.bank_description,
      },
    ];
    if (reconTab === 'pending') {
      base.push(
        {
          id: 'proposal',
          header: 'Proposal',
          kind: 'text',
          sortable: true,
          render: (row) => {
            if (!row.proposal) return null;
            if (row.proposal.kind === 'several') {
              return <span className="font-label text-danger-text">{row.proposal.label}</span>;
            }
            return (
              <span
                className={classes('font-body', row.proposal.bucket === 'ignore' ? 'text-text-muted' : 'text-heading')}
              >
                {row.proposal.label}
              </span>
            );
          },
        },
        {
          id: 'level',
          header: 'Level',
          kind: 'text',
          sortable: true,
          render: (row) => <LevelBadge level={row.proposal?.level ?? 'unmatched'} />,
        },
      );
    }
    return base;
  }, [reconTab]);

  const activeTx = useMemo(
    () => visibleTransactions.find((t) => t.id === activeTxId) ?? null,
    [visibleTransactions, activeTxId],
  );

  const applyCandidateApprove = (tx: PrototypePendingTx, candidate: ProposalCandidate) => {
    if (candidate.refusal && candidate.table) {
      setPrefillDialog({
        tx,
        table: candidate.table,
        prefill: candidate.prefill,
        errorMessage: candidate.refusal,
      });
      return;
    }
    if (candidate.action === 'ignore') {
      setTransactions((prev) => prev.map((t) => (t.id === tx.id ? { ...t, status: 'ignored', proposal: null } : t)));
      showToast('Transaction ignored', 'neutral', EyeOff, 'ignored');
      return;
    }
    const table = candidate.table ?? 'expenses';
    const recordAmount =
      table === 'expenses' || table === 'taxes' || table === 'commissions'
        ? -tx.original_amount
        : Math.abs(tx.original_amount);
    const created: LinkedRecordItem = {
      table,
      id: Date.now(),
      original_amount: recordAmount,
      adds: tx.original_amount,
      description: candidate.prefill?.description ?? tx.bank_description,
      label: candidate.prefill?.label ?? candidate.resultLabel,
    };
    setTransactions((prev) =>
      prev.map((t) => (t.id === tx.id ? { ...t, status: 'approved', records: [created], proposal: null } : t)),
    );
    showToast('Transaction approved', 'success', CircleCheck, 'approved');
  };

  const handleBatchApprove = () => {
    const ids = txSelection.all
      ? visibleTransactions.filter((t) => !txSelection.except.includes(t.id)).map((t) => t.id)
      : txSelection.ids;
    const chosen = visibleTransactions.filter((t) => ids.includes(t.id));
    let approved = 0;
    let ignored = 0;
    let left = 0;
    let failed = 0;

    const updates = new Map<number, PrototypePendingTx>();
    for (const tx of chosen) {
      const p = tx.proposal;
      if (!p || p.kind !== 'single' || p.level !== 'sure') {
        left++;
        continue;
      }
      const cand = p.candidates[0];
      if (cand.refusal) {
        failed++;
        continue;
      }
      if (cand.action === 'ignore') {
        ignored++;
        updates.set(tx.id, { ...tx, status: 'ignored', proposal: null });
      } else {
        approved++;
        const table = cand.table ?? 'expenses';
        const recordAmount =
          table === 'expenses' || table === 'taxes' || table === 'commissions'
            ? -tx.original_amount
            : Math.abs(tx.original_amount);
        updates.set(tx.id, {
          ...tx,
          status: 'approved',
          proposal: null,
          records: [
            {
              table,
              id: Date.now() + tx.id,
              original_amount: recordAmount,
              adds: tx.original_amount,
              description: cand.prefill?.description ?? tx.bank_description,
              label: cand.prefill?.label ?? cand.resultLabel,
            },
          ],
        });
      }
    }

    if (updates.size > 0) {
      setTransactions((prev) => prev.map((t) => updates.get(t.id) ?? t));
    }
    setTxSelection(noSelection);
    const message = formatBatchApproveToast({ approved, ignored, left, failed });
    // Nothing moved: a warning without Open; else Open shows Approved, or Ignored when transactions were only ignored.
    if (approved === 0 && ignored === 0) showToast(message, 'warning', CircleAlert);
    else
      showToast(
        message,
        failed > 0 ? 'warning' : 'success',
        failed > 0 ? CircleAlert : CircleCheck,
        approved > 0 ? 'approved' : 'ignored',
      );
  };

  const handleBatchIgnore = () => {
    const ids = txSelection.all
      ? visibleTransactions.filter((t) => !txSelection.except.includes(t.id)).map((t) => t.id)
      : txSelection.ids;
    setTransactions((prev) => prev.map((t) => (ids.includes(t.id) ? { ...t, status: 'ignored', proposal: null } : t)));
    setTxSelection(noSelection);
    showToast('Transaction ignored', 'neutral', EyeOff, 'ignored');
  };

  const handleResetDemo = () => {
    setTransactions(initialPendingTransactions);
    setReconTab('pending');
    setTxSelection(noSelection);
    setActiveTxId(null);
    showToast('Prototype transactions reset', 'neutral', RotateCcw);
  };

  return (
    <div className="flex flex-col gap-12">
      {/* ================================================================= */}
      {/* Section 1: Classification Rules page (interactive)                */}
      {/* ================================================================= */}
      <Section title="Classification Rules page (interactive)" className="flex-col items-stretch gap-4">
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-title text-heading">Classification Rules</h1>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="wide"
                icon={Upload}
                onClick={() => setRuleDialog({ kind: 'file-replace', names: ['Zero amount', 'Silpo groceries'] })}
              >
                Import JSON
              </Button>
              <Button variant="secondary" size="wide" icon={Download} onClick={noop}>
                Export JSON
              </Button>
              <Button variant="primary" icon={Plus} onClick={() => setRuleDialog({ kind: 'add' })}>
                Add Rule
              </Button>
            </div>
          </div>

          <DataToolbar
            toolbar={{
              search: ruleSearch,
              onSearchChange: setRuleSearch,
              filters: {
                changed:
                  ruleResultFilter.length > 0 ||
                  ruleLevelFilter.length > 0 ||
                  ruleOriginFilter !== 'all' ||
                  ruleEnabledFilter !== 'all',
                onReset: () => {
                  setRuleResultFilter([]);
                  setRuleLevelFilter([]);
                  setRuleOriginFilter('all');
                  setRuleEnabledFilter('all');
                },
                content: (
                  <>
                    <FilterGroup title="Result" changed={ruleResultFilter.length > 0}>
                      <MultiSelect
                        value={ruleResultFilter}
                        onChange={setRuleResultFilter}
                        options={ruleResultFilterOptions}
                        placeholder="All results"
                        allLabel="All results"
                      />
                    </FilterGroup>
                    <FilterGroup title="Level" changed={ruleLevelFilter.length > 0}>
                      <MultiSelect
                        value={ruleLevelFilter}
                        onChange={setRuleLevelFilter}
                        options={levelFilterOptions}
                        placeholder="All levels"
                        allLabel="All levels"
                      />
                    </FilterGroup>
                    <FilterGroup title="Type" changed={ruleOriginFilter !== 'all'}>
                      <ToggleGroup
                        type="single"
                        value={ruleOriginFilter}
                        onChange={setRuleOriginFilter}
                        options={ruleOriginFilterOptions}
                      />
                    </FilterGroup>
                    <FilterGroup title="Enabled" changed={ruleEnabledFilter !== 'all'}>
                      <ToggleGroup
                        type="single"
                        value={ruleEnabledFilter}
                        onChange={setRuleEnabledFilter}
                        options={enabledFilterOptions}
                      />
                    </FilterGroup>
                  </>
                ),
              },
            }}
            selectionToolbar={{
              selection: ruleSelection,
              total: visibleRules.length,
              onChange: setRuleSelection,
              actions: (
                <Button
                  variant="danger"
                  toolbar
                  icon={Trash2}
                  disabled={selectedDeletableIds.length === 0}
                  onClick={() => setRuleDialog({ kind: 'delete', ids: selectedDeletableIds })}
                >
                  {`Delete (${selectedDeletableIds.length})`}
                </Button>
              ),
            }}
          />

          <DataTable
            label="Classification Rules"
            columns={ruleColumns}
            rows={visibleRules}
            sort={ruleSort}
            onSortChange={setRuleSort}
            total={visibleRules.length}
            selection={ruleSelection}
            onSelectionChange={setRuleSelection}
            onEdit={(row) =>
              setRuleDialog(row.builtIn ? { kind: 'edit-builtin', rule: row } : { kind: 'edit-user', rule: row })
            }
            onDelete={(row) => setRuleDialog({ kind: 'delete', ids: [row.id], name: ruleResultLabel(row) })}
            canDelete={(row) => !row.builtIn}
            onClearFilters={
              ruleSearch !== '' ||
              ruleResultFilter.length > 0 ||
              ruleLevelFilter.length > 0 ||
              ruleOriginFilter !== 'all' ||
              ruleEnabledFilter !== 'all'
                ? () => {
                    setRuleSearch('');
                    setRuleResultFilter([]);
                    setRuleLevelFilter([]);
                    setRuleOriginFilter('all');
                    setRuleEnabledFilter('all');
                  }
                : undefined
            }
          />
        </div>
      </Section>

      {/* ================================================================= */}
      {/* Section 2: Rule dialogs quick preview                             */}
      {/* ================================================================= */}
      <Section title="Rule dialogs (user & built-in)" className="flex-col items-start gap-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setRuleDialog({ kind: 'add' })}>
            Add Rule (new)
          </Button>
          <Button variant="secondary" onClick={() => setRuleDialog({ kind: 'edit-user', rule: initialRules[6] })}>
            Edit Rule (2 conditions: text + choice)
          </Button>
          <Button variant="secondary" onClick={() => setRuleDialog({ kind: 'edit-user', rule: initialRules[8] })}>
            Edit Rule (text is one of + Tax)
          </Button>
          <Button
            variant="secondary"
            onClick={() => setRuleDialog({ kind: 'edit-user', rule: deletedAccountSampleRule })}
          >
            Edit Rule (Deleted account)
          </Button>
          <Button variant="secondary" onClick={() => setRuleDialog({ kind: 'edit-builtin', rule: initialRules[0] })}>
            Built-in Rule (Opposite side of transfer)
          </Button>
          <Button variant="secondary" onClick={() => setRuleDialog({ kind: 'edit-builtin', rule: initialRules[2] })}>
            Built-in Rule (Refund of operation)
          </Button>
          <Button variant="secondary" onClick={() => setRuleDialog({ kind: 'edit-builtin', rule: vacationsRule })}>
            Built-in Rule (Vacations)
          </Button>
        </div>
      </Section>

      <Section title="Rule details sections" className="flex-col items-start gap-4">
        <Example title="Conditions and results of a rule" className="w-(--details-width)">
          <div className="w-full rounded-lg border border-border bg-surface-elevated">
            <RuleLinesSection
              title="Conditions"
              emptyText="No conditions"
              lines={[
                'Description contains one of "SILPO", "ATB", "NOVUS", "FORA", "VARUS"',
                'Institution is one of "Monobank"',
                'Amount between -5000 and -10',
              ]}
            />
            <RuleLinesSection
              title="Results"
              emptyText="No results"
              lines={['Expense · Groceries', 'Expense · Household', 'Ignore']}
            />
          </div>
        </Example>
        <Example title="A built-in rule: no conditions, its matches" className="w-(--details-width)">
          <div className="w-full rounded-lg border border-border bg-surface-elevated">
            <RuleLinesSection title="Conditions" emptyText="No conditions" lines={[]} />
            <RuleMatchesSection
              matches={[
                {
                  label: 'Exact match',
                  level: 'sure',
                  lines: ['Within 2 days', 'Amount: the same, or the amount the other side names'],
                },
                { label: 'Close match', level: 'suggestion', lines: ['Within 10 days', 'Amount within 3 %'] },
              ]}
            />
          </div>
        </Example>
        <Example title="Vacations: its result, categories, dates, and conditions" className="w-(--details-width)">
          <div className="w-full rounded-lg border border-border bg-surface-elevated">
            <RuleLinesSection title="Result" emptyText="No category" lines={['Expense · Vacation']} />
            <RuleLinesSection
              title="Categories"
              emptyText="No categories"
              lines={['Groceries', 'Dining', 'Transport']}
            />
            <RuleLinesSection
              title="Dates"
              emptyText="No dates"
              lines={['2027-07-01 to 2027-07-14', '2026-12-24 to 2026-12-31']}
            />
            <RuleLinesSection
              title="Conditions"
              emptyText="No conditions"
              lines={['Description does not contain "RENT"']}
            />
          </div>
        </Example>
      </Section>

      {/* ================================================================= */}
      {/* Section 3: Reconciliation: Pending tab (interactive)              */}
      {/* ================================================================= */}
      <Section title="Reconciliation: Pending tab (interactive)" className="flex-col items-stretch gap-4">
        <div className="relative flex min-h-136 flex-col gap-4 overflow-hidden rounded-lg border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-title text-heading">Reconciliation</h2>
            <Button variant="secondary" icon={RotateCcw} onClick={handleResetDemo}>
              Reset demo data
            </Button>
          </div>

          <Tabs<TransactionStatus>
            label="Reconciliation tabs"
            align="start"
            value={reconTab}
            onChange={(next) => {
              setReconTab(next);
              setTxSelection(noSelection);
              setActiveTxId(null);
            }}
            tabs={[
              { value: 'pending', label: `Pending (${tabCounts.pending})`, tone: 'warning', icon: Clock },
              { value: 'approved', label: `Approved (${tabCounts.approved})`, tone: 'success', icon: CircleCheck },
              { value: 'ignored', label: `Ignored (${tabCounts.ignored})`, tone: 'neutral', icon: EyeOff },
            ]}
          >
            <div className="flex flex-col gap-3 pt-4">
              <DataToolbar
                toolbar={{
                  search: txSearch,
                  onSearchChange: setTxSearch,
                  filters:
                    reconTab === 'pending'
                      ? {
                          changed: proposalFilter.length > 0 || txLevelFilter.length > 0,
                          onReset: () => {
                            setProposalFilter([]);
                            setTxLevelFilter([]);
                          },
                          content: (
                            <>
                              <FilterGroup title="Proposal" changed={proposalFilter.length > 0}>
                                <MultiSelect
                                  value={proposalFilter}
                                  onChange={setProposalFilter}
                                  options={proposalFilterOptions}
                                  placeholder="All proposals"
                                  allLabel="All proposals"
                                />
                              </FilterGroup>
                              <FilterGroup title="Level" changed={txLevelFilter.length > 0}>
                                <MultiSelect
                                  value={txLevelFilter}
                                  onChange={setTxLevelFilter}
                                  options={proposalLevelFilterOptions}
                                  placeholder="All levels"
                                  allLabel="All levels"
                                />
                              </FilterGroup>
                            </>
                          ),
                        }
                      : undefined,
                }}
                selectionToolbar={
                  reconTab === 'pending'
                    ? {
                        selection: txSelection,
                        total: visibleTransactions.length,
                        onChange: setTxSelection,
                        actions: (
                          <>
                            <Button variant="success" toolbar icon={CircleCheck} onClick={handleBatchApprove}>
                              Approve
                            </Button>
                            <Button variant="secondary" toolbar icon={EyeOff} onClick={handleBatchIgnore}>
                              Ignore
                            </Button>
                          </>
                        ),
                      }
                    : undefined
                }
              />

              <DataTable
                label="Reconciliation"
                columns={reconColumns}
                rows={visibleTransactions}
                sort={txSort}
                onSortChange={setTxSort}
                total={visibleTransactions.length}
                selection={reconTab === 'pending' ? txSelection : undefined}
                onSelectionChange={reconTab === 'pending' ? setTxSelection : undefined}
                onRowClick={(row) => setActiveTxId(row.id)}
                activeId={activeTx?.id}
                onClearFilters={
                  txSearch !== '' || proposalFilter.length > 0 || txLevelFilter.length > 0
                    ? () => {
                        setTxSearch('');
                        setProposalFilter([]);
                        setTxLevelFilter([]);
                      }
                    : undefined
                }
              />
            </div>
          </Tabs>

          {activeTx && (
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status={activeTx.status} />}
              details={[
                { label: 'Date', value: <span className="font-numeric">{formatDate(activeTx.date)}</span> },
                { label: 'Account', value: `${activeTx.institution} · ${activeTx.account}` },
                {
                  label: 'Amount',
                  value: (
                    <span className="font-numeric">{`${formatAmount(activeTx.original_amount)} ${activeTx.original_currency}`}</span>
                  ),
                },
                { label: 'Description', value: activeTx.bank_description, longText: true },
                ...(activeTx.bank_counterparty ? [{ label: 'Counterparty', value: activeTx.bank_counterparty }] : []),
                ...(activeTx.counterparty_account
                  ? [{ label: 'Counterparty Account', value: activeTx.counterparty_account }]
                  : []),
                ...(activeTx.asset ? [{ label: 'Asset', value: activeTx.asset }] : []),
              ]}
              relations={null}
              actions={
                activeTx.status === 'pending' ? (
                  <>
                    <ActionMenu
                      items={recordMenuItems}
                      onSelect={(table) => setPrefillDialog({ tx: activeTx, table: table as LinkTable })}
                      trigger={
                        <Button variant="primary" icon={Plus}>
                          New record
                          <ChevronDown className="size-4 shrink-0" aria-hidden />
                        </Button>
                      }
                    />
                    <Button
                      variant="secondary"
                      icon={EyeOff}
                      onClick={() => {
                        setTransactions((prev) =>
                          prev.map((t) => (t.id === activeTx.id ? { ...t, status: 'ignored', proposal: null } : t)),
                        );
                        showToast('Transaction ignored', 'neutral', EyeOff, 'ignored');
                      }}
                    >
                      Ignore
                    </Button>
                  </>
                ) : activeTx.status === 'ignored' ? (
                  <Button
                    variant="secondary"
                    icon={RotateCcw}
                    onClick={() => {
                      const original = initialPendingTransactions.find((t) => t.id === activeTx.id);
                      setTransactions((prev) =>
                        prev.map((t) =>
                          t.id === activeTx.id ? { ...t, status: 'pending', proposal: original?.proposal ?? null } : t,
                        ),
                      );
                      showToast('Transaction restored', 'warning', RotateCcw, 'pending');
                    }}
                  >
                    Restore
                  </Button>
                ) : undefined
              }
              onClose={() => setActiveTxId(null)}
            >
              {activeTx.status === 'pending' && activeTx.records.length === 0 && activeTx.proposal && (
                <ProposalView
                  proposal={activeTx.proposal}
                  onApprove={(cand) => applyCandidateApprove(activeTx, cand)}
                  onEdit={(cand) =>
                    setPrefillDialog({
                      tx: activeTx,
                      table: cand.table ?? 'expenses',
                      prefill: cand.prefill,
                    })
                  }
                />
              )}
              <TransactionRecordsSection
                status={activeTx.status}
                amount={activeTx.original_amount}
                currency={activeTx.original_currency}
                linked={activeTx.records.reduce((s, r) => s + r.adds, 0)}
                remainder={activeTx.original_amount - activeTx.records.reduce((s, r) => s + r.adds, 0)}
                records={activeTx.records}
                onOpenRecord={noop}
              />
            </DetailsPanel>
          )}
        </div>
      </Section>

      {/* ================================================================= */}
      {/* Who approved a transaction, on Approved and Ignored               */}
      {/* ================================================================= */}
      <Section title="Source of an approval">
        {(['auto', 'manual'] as const).flatMap((source) =>
          [false, true].map((edited) => (
            <Example
              key={`${source}-${edited}`}
              title={edited ? 'In a cell and in the details, edited' : 'As approved'}
            >
              <ApprovalSourceLabel source={source} edited={edited} compact />
              {edited && <ApprovalSourceLabel source={source} edited />}
            </Example>
          )),
        )}
      </Section>

      {/* ================================================================= */}
      {/* Section 4: Proposal cards (all kinds, side-by-side)               */}
      {/* ================================================================= */}
      <Section
        title="Proposal cards (all kinds)"
        className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {(
          [
            { title: 'One match (Sure)', tx: initialPendingTransactions[0] },
            { title: 'Agreed by 2 rules (Sure)', tx: initialPendingTransactions[1] },
            { title: 'Ignore (no Edit)', tx: initialPendingTransactions[4] },
            { title: 'Built-in: Transfer (opposite transaction)', tx: initialPendingTransactions[6] },
            { title: 'Built-in: Refund (target Expense)', tx: initialPendingTransactions[7] },
            { title: 'Built-in: Commission (target Transaction)', tx: initialPendingTransactions[8] },
            { title: 'Several matches', tx: initialPendingTransactions[2] },
            { title: 'Choice of one rule', tx: initialPendingTransactions[10] },
            { title: 'Review of an approved expense (no Edit)', tx: reviewedTransaction },
            { title: 'Changed by the bank (no Edit)', tx: bankReviewedTransaction },
            { title: 'Changed by the bank, with a vacation', tx: bankAndVacationTransaction },
            { title: 'Changed by the bank, several records (no Choice)', tx: bankPartsTransaction },
            {
              title: 'Long text (custom rule)',
              tx: {
                ...initialPendingTransactions[0],
                id: 901,
                proposal: {
                  kind: 'single',
                  bucket: 'expenses',
                  label: 'Expense · International Business Travel & Accommodation',
                  level: 'sure',
                  candidates: [
                    {
                      id: 'cand-long-1',
                      action: 'create',
                      table: 'expenses',
                      resultLabel: 'Expense · International Business Travel & Accommodation',
                      level: 'sure',
                      matchedConditions: [
                        'Description contains "BOOKING.COM AMSTERDAM RESERVATION #984712034812"',
                        'Counterparty is "Booking.com B.V. Herengracht 597 Netherlands"',
                      ],
                      sourceLabel: 'International business travel bookings and hotel reservations',
                      prefill: { label: 'Travel', description: 'BOOKING.COM AMSTERDAM' },
                    },
                  ],
                },
              },
            },
            {
              title: 'Long text (built-in target)',
              tx: {
                ...initialPendingTransactions[7],
                id: 902,
                proposal: {
                  kind: 'single',
                  bucket: 'refunds',
                  label: 'Refund of Expense · International Business Travel & Accommodation',
                  level: 'suggestion',
                  candidates: [
                    {
                      id: 'cand-long-2',
                      action: 'create',
                      table: 'expenses',
                      resultLabel: 'Refund of Expense · International Business Travel & Accommodation',
                      level: 'suggestion',
                      builtIn: true,
                      sourceLabel: 'Built-in: Refund of operation',
                      target: {
                        kind: 'Expense',
                        label: 'International Business Travel & Accommodation',
                        description: '2026-03-02 · BOOKING.COM AMSTERDAM RESERVATION #984712034812 REFUND',
                        amount: '12,450.00 EUR',
                      },
                      prefill: { label: 'Travel', description: 'BOOKING.COM REFUND' },
                    },
                  ],
                },
              },
            },
          ] satisfies { title: string; tx: PrototypePendingTx }[]
        ).map(({ title, tx }) => (
          <Example key={title} title={title} className="w-full">
            {tx.proposal && (
              <ProposalView
                standalone
                proposal={tx.proposal}
                onApprove={() => showToast('Transaction approved', 'success', CircleCheck, 'approved')}
                onEdit={(cand) => setPrefillDialog({ tx, table: cand.table ?? 'expenses', prefill: cand.prefill })}
              />
            )}
          </Example>
        ))}
      </Section>

      {/* ================================================================= */}
      {/* Section 5: Details panel: Proposal states                         */}
      {/* ================================================================= */}
      <Section
        title="Transaction details: Proposal states"
        className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2"
      >
        {[
          { title: 'One match (Sure)', tx: initialPendingTransactions[0], height: 'h-168' },
          { title: 'Disabled during a write', tx: initialPendingTransactions[0], height: 'h-168', disabled: true },
          { title: 'Several matches', tx: initialPendingTransactions[2], height: 'h-208' },
          { title: 'Choice of one rule', tx: initialPendingTransactions[10], height: 'h-232' },
          { title: 'Review of an approved expense', tx: reviewedTransaction, height: 'h-184', review: true },
          { title: 'Changed by the bank', tx: bankReviewedTransaction, height: 'h-208', review: true },
          {
            title: 'Changed by the bank, with a vacation',
            tx: bankAndVacationTransaction,
            height: 'h-232',
            review: true,
          },
          {
            title: 'Changed by the bank, several records',
            tx: bankPartsTransaction,
            height: 'h-208',
            review: true,
            parts: true,
          },
          {
            title: 'Built-in: Transfer (opposite transaction)',
            tx: initialPendingTransactions[6],
            height: 'h-184',
          },
          {
            title: 'Built-in: Refund (target Expense)',
            tx: initialPendingTransactions[7],
            height: 'h-184',
          },
          {
            title: 'Built-in: Commission (target Transaction)',
            tx: initialPendingTransactions[8],
            height: 'h-184',
          },
          { title: 'No proposal (section omitted)', tx: initialPendingTransactions[5], height: 'h-124' },
        ].map(({ title, tx, height, disabled, review = false, parts = false }) => (
          <Example key={title} title={title} className="w-full">
            <div className={classes('relative transform-gpu overflow-hidden rounded-lg border border-border', height)}>
              <DetailsPanel
                title="Transaction Details"
                badge={<TransactionStatusBadge status="pending" />}
                details={[
                  { label: 'Date', value: <span className="font-numeric">{formatDate(tx.date)}</span> },
                  { label: 'Account', value: `${tx.institution} · ${tx.account}` },
                  {
                    label: 'Amount',
                    value: (
                      <span className="font-numeric">{`${formatAmount(tx.original_amount)} ${tx.original_currency}`}</span>
                    ),
                  },
                  { label: 'Description', value: tx.bank_description, longText: true },
                  ...(tx.bank_counterparty ? [{ label: 'Counterparty', value: tx.bank_counterparty }] : []),
                ]}
                relations={null}
                actions={
                  <>
                    <ActionMenu
                      items={recordMenuItems}
                      onSelect={noop}
                      trigger={
                        <Button variant="primary" icon={Plus} disabled={review && !parts}>
                          New record
                          <ChevronDown className="size-4 shrink-0" aria-hidden />
                        </Button>
                      }
                    />
                    <Button variant="secondary" icon={EyeOff} disabled={review} onClick={noop}>
                      Ignore
                    </Button>
                  </>
                }
                onClose={noop}
              >
                {tx.proposal && (
                  <ProposalView
                    proposal={tx.proposal}
                    disabled={disabled}
                    onApprove={() => showToast('Transaction approved', 'success', CircleCheck, 'approved')}
                    onEdit={(cand) => setPrefillDialog({ tx, table: cand.table ?? 'expenses', prefill: cand.prefill })}
                  />
                )}
                <TransactionRecordsSection
                  status="pending"
                  amount={tx.original_amount}
                  currency={tx.original_currency}
                  linked={parts ? -50 : review ? tx.original_amount : 0}
                  remainder={parts ? -5 : review ? 0 : tx.original_amount}
                  records={tx.records}
                  onOpenRecord={noop}
                />
              </DetailsPanel>
            </div>
          </Example>
        ))}
      </Section>

      {/* ================================================================= */}
      {/* Section 5: Batch Approve toast examples                           */}
      {/* ================================================================= */}
      <Section title="Approve selection toast" className="flex-col items-start gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => showToast('12 approved, 3 ignored. 5 left for review.', 'success', CircleCheck, 'approved')}
          >
            Preview: 12 approved, 3 ignored. 5 left for review.
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              showToast('12 approved, 3 ignored. 5 left for review. 2 failed.', 'warning', CircleAlert, 'approved')
            }
          >
            Preview: with 2 failed
          </Button>
          <Button variant="secondary" onClick={() => showToast('5 left for review.', 'warning', CircleAlert)}>
            Preview: nothing moved
          </Button>
          <Button
            variant="secondary"
            onClick={() => showToast('12 transactions moved to Pending', 'warning', RotateCcw, 'pending')}
          >
            Preview: save of Vacations
          </Button>
        </div>
      </Section>

      {/* ================================================================= */}
      {/* Active Dialogs & Toast                                            */}
      {/* ================================================================= */}
      {ruleDialog?.kind === 'add' && (
        <UserRuleDialog
          onSave={(created) => saveRule(created, () => setRules((prev) => [...prev, created]))}
          onClose={() => setRuleDialog(null)}
        />
      )}

      {ruleDialog?.kind === 'edit-user' && (
        <UserRuleDialog initial={ruleDialog.rule} onSave={updateRule} onClose={() => setRuleDialog(null)} />
      )}

      {ruleDialog?.kind === 'edit-builtin' && ruleDialog.rule.vacation && (
        <VacationsDialog
          rule={ruleDialog.rule}
          onSave={(updated) => {
            const store = () => setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
            const added = (updated.vacation?.periods.length ?? 0) > (ruleDialog.rule.vacation?.periods.length ?? 0);
            // The prototype puts 12 approved expenses back on Pending for any period added.
            if (added && updated.enabled) return setReviewQuestion({ reviews: 12, store });
            store();
            setRuleDialog(null);
          }}
          onClose={() => setRuleDialog(null)}
        />
      )}

      {ruleDialog?.kind === 'edit-builtin' && !ruleDialog.rule.vacation && (
        <BuiltInRuleDialog rule={ruleDialog.rule} onSave={updateRule} onClose={() => setRuleDialog(null)} />
      )}

      {saveQuestion && (
        <AlertDialog
          tone="warning"
          icon={CircleAlert}
          title={`Approve ${countOf(saveQuestion.approves, 'transaction')}?`}
          onClose={() => setSaveQuestion(null)}
          actions={
            <>
              <Button variant="secondary" onClick={() => setSaveQuestion(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  saveQuestion.store();
                  setSaveQuestion(null);
                  setRuleDialog(null);
                  showToast(
                    formatBatchApproveToast({ approved: saveQuestion.approves, ignored: 0, left: 0, failed: 0 }),
                    'success',
                    CircleCheck,
                  );
                }}
              >
                Save and Approve
              </Button>
            </>
          }
        >
          <p>
            This rule has auto approval. Saving it approves {countOf(saveQuestion.approves, 'pending transaction')} now.
          </p>
        </AlertDialog>
      )}

      {reviewQuestion && (
        <AlertDialog
          tone="warning"
          icon={CircleAlert}
          title={`Move ${countOf(reviewQuestion.reviews, 'transaction')} to Pending?`}
          onClose={() => setReviewQuestion(null)}
          actions={
            <>
              <Button variant="secondary" onClick={() => setReviewQuestion(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  reviewQuestion.store();
                  setReviewQuestion(null);
                  setRuleDialog(null);
                  showToast(
                    `${countOf(reviewQuestion.reviews, 'transaction')} moved to Pending`,
                    'warning',
                    RotateCcw,
                    'pending',
                  );
                }}
              >
                Save and Move
              </Button>
            </>
          }
        >
          <p>
            Saving Vacations puts {countOf(reviewQuestion.reviews, 'approved transaction')} back on Pending to choose
            their category again. Their expenses stay as they are.
          </p>
        </AlertDialog>
      )}

      {ruleDialog?.kind === 'delete' && (
        <ConfirmDeleteDialog
          count={ruleDialog.ids.length}
          name={ruleDialog.name}
          onDelete={() => {
            setRules((prev) => prev.filter((r) => !ruleDialog.ids.includes(r.id)));
            setRuleSelection(noSelection);
            return Promise.resolve(null);
          }}
          onClose={() => setRuleDialog(null)}
        />
      )}

      {ruleDialog?.kind === 'file-replace' && (
        <AlertDialog
          tone="warning"
          icon={CircleAlert}
          title={ruleDialog.names.length === 1 ? 'Replace 1 rule?' : `Replace ${ruleDialog.names.length} rules?`}
          onClose={() => setRuleDialog(null)}
          actions={
            <>
              <Button variant="secondary" onClick={() => setRuleDialog(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() =>
                  setRuleDialog({
                    kind: 'file-error',
                    title: '2 rules were not imported',
                    message:
                      'Rule 2 "Tickets": Category "Travel" is not found\nRule 4 "Card check": Condition 1: operator "equals" takes only numbers',
                  })
                }
              >
                Replace
              </Button>
            </>
          }
        >
          <p>The file has rules of these names, which are stored:</p>
          <p>{ruleDialog.names.join(', ')}</p>
        </AlertDialog>
      )}

      {ruleDialog?.kind === 'file-error' && (
        <AlertDialog
          tone="danger"
          icon={CircleAlert}
          title={ruleDialog.title}
          onClose={() => setRuleDialog(null)}
          actions={
            <Button variant="primary" onClick={() => setRuleDialog(null)}>
              OK
            </Button>
          }
        >
          <p className="whitespace-pre-line">{ruleDialog.message}</p>
        </AlertDialog>
      )}

      {prefillDialog && (
        <PrefilledRecordDialog
          transaction={prefillDialog.tx}
          table={prefillDialog.table}
          prefill={prefillDialog.prefill}
          errorMessage={prefillDialog.errorMessage}
          onSave={(label, description) => {
            const tx = prefillDialog.tx;
            const table = prefillDialog.table;
            const recordAmount =
              table === 'expenses' || table === 'taxes' || table === 'commissions'
                ? -tx.original_amount
                : Math.abs(tx.original_amount);
            const created: LinkedRecordItem = {
              table,
              id: Date.now(),
              original_amount: recordAmount,
              adds: tx.original_amount,
              description,
              label: label || tableNames[table],
            };
            setTransactions((prev) =>
              prev.map((t) => (t.id === tx.id ? { ...t, status: 'approved', records: [created], proposal: null } : t)),
            );
            setPrefillDialog(null);
            showToast('Transaction approved', 'success', CircleCheck, 'approved');
          }}
          onClose={() => setPrefillDialog(null)}
        />
      )}

      {toast && (
        <Toast
          key={toast.key}
          tone={toast.tone}
          icon={toast.icon}
          message={toast.message}
          action={
            toast.tab && {
              label: 'Open',
              onClick: () => {
                if (toast.tab) setReconTab(toast.tab);
                setToast(null);
              },
            }
          }
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
