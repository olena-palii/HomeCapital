import { commissionTypes, debtDirections, ruleOperators, ruleTransferTypes, taxBases, taxTypes } from '@db';
import type { BuiltInRuleKind, RuleOperator, RuleTable, RowOrder } from '@db';
import { CALCULATED_FIELDS, RULE_FIELDS, RULE_OPERATORS, valueCount } from '@services';
import type { CommissionPayer, RuleFieldKind } from '@services';
import type { AmountSign, FormatFilter } from '@csv';

const VALUES_OF_KIND: Record<RuleFieldKind, string> = {
  text: 'text',
  number: 'number with sign',
  choice: 'names from its list',
  date: 'YYYY-MM-DD',
};

const CHOICE_VALUES: Record<string, string> = {
  institution: 'bank/broker names',
  account: '{ institution, account, account_number }, as export_rules writes',
};

const COUNT_TEXT = {
  none: 'no value',
  one: '1 value',
  two: '2 values, smaller/earlier first',
  many: '1+ values',
} as const;

const RESULT_TABLES: Record<RuleTable, string> = {
  expenses: 'Expense. Needs category (expense category name).',
  incomes: 'Income. Needs income_category (income category name).',
  taxes: `Tax. tax_type: ${taxTypes.join('|')}; tax_base: ${taxBases.join('|')}. Missing = unknown.`,
  commissions: `Commission. commission_type: ${commissionTypes.join('|')}. Missing = unknown.`,
  dividends: 'Dividend. No values.',
  transfers: `Transfer side: outgoing for money out, incoming for money in. transfer_type: ${ruleTransferTypes.join('|')}; missing = transfer.`,
  investments: 'Investment. No values. Only trades (quantity ≠ 0).',
  crypto_investments: 'Crypto investment. No values. Only trades (quantity ≠ 0).',
  debts: `New debt. debt_direction required: ${debtDirections.join('|')}; lent only money out, borrowed only money in. debt_deadline_days: whole ≥0, deadline that many days after transaction.`,
};

const BUILT_IN_KINDS: Record<BuiltInRuleKind, string> = {
  transfer: 'Opposite side of transfer: finds other side. Limits exact_days, close_days, close_percent.',
  cash: 'Opposite side of cash transfer: same, for side on Cash account. Limits exact_days, close_days, close_percent.',
  refund: 'Refund of operation: finds purchase a money-in gives back. Limits exact_days, close_days.',
  commission: 'Commission of transaction: finds operation of a fee. Limits close_days, close_percent.',
  tax: 'Tax withheld of income: finds income of a tax. Limits exact_days, close_days.',
  vacation:
    'Vacations: in its periods, adds its category as first option to every rule proposing one of its categories. Only category, categories, periods, enabled, conditions.',
  debt: 'Debt repayment: finds open debt a transaction repays. Limit close_percent.',
};

const operators = Object.fromEntries(
  ruleOperators.map((operator: RuleOperator) => {
    const kinds = (Object.keys(RULE_OPERATORS) as RuleFieldKind[]).filter((kind) =>
      RULE_OPERATORS[kind].includes(operator),
    );
    return [operator, `${COUNT_TEXT[valueCount(operator)]}. Field kinds: ${kinds.join(', ')}.`];
  }),
);

const conditionFields = Object.fromEntries(
  Object.entries(RULE_FIELDS).map(([field, spec]) => [
    field,
    `${spec.label}, ${spec.kind}; values: ${CHOICE_VALUES[field] ?? VALUES_OF_KIND[spec.kind]}.`,
  ]),
);

export const RULES_GUIDE = {
  file: 'JSON list of rules. Rule fits when all conditions fit; of fitting rules only highest priority counts. Conditions read transaction, bank sign. Rule only proposes: records made on user approval or auto approval, amount ≥0 in sign of table; money the other way = <0 (refund, return, reversal). Built-in rules have kind, keep name, never added/deleted.',
  keys: {
    name: 'Rule name, unique ignoring case. Built-in keeps its name.',
    kind: 'Built-in only: which one, see built_in_kinds. User rule has none.',
    enabled: 'Default true. Disabled proposes nothing.',
    conditions: 'Conditions, all must fit. User rule needs ≥1.',
    field: 'Transaction field read, see condition_fields.',
    operator: 'How compared, see operators.',
    values: 'Condition values, as many as operator takes.',
    institution: 'In account value: bank/broker name.',
    account: 'In account value: account name.',
    account_number: 'In account value: account number/IBAN, empty if none.',
    results: 'User rule results, in offer order. Several = Choice.',
    action: 'create: record of table. ignore: ignores transaction, no table, no values.',
    table: 'Table of record made, see result_tables.',
    category: 'Expense category name. In Vacations: category of its option.',
    income_category: 'Income category name.',
    tax_type: 'Tax result type.',
    tax_base: 'Tax result base.',
    commission_type: 'Commission result type.',
    transfer_type: 'Transfer result type.',
    debt_direction: 'Debt result direction.',
    debt_deadline_days: 'Days from transaction to debt deadline.',
    level: 'sure | suggestion, default suggestion. Several results = always suggestion. Built-ins: none.',
    auto_approve:
      'Default false. Only sure rule of 1 result, or built-in except Vacations, approves itself at end of import.',
    priority:
      'Whole, may be <0, default 0. Narrower = higher: 100 technical, 50 transaction type, 20 period, 10 one shop of narrower rule, 0 shops, -10 general by bank category.',
    exact_days: 'Built-in limit: days for exact (sure) match.',
    close_days: 'Built-in limit: days for close (suggestion) match, ≥ exact_days.',
    close_percent: 'Built-in limit: whole % 0-100 a close match may differ.',
    categories: 'Vacations only: expense category names it applies to.',
    periods: 'Vacations only: periods, each date_from + date_to.',
    date_from: 'Vacations period first day, YYYY-MM-DD, included.',
    date_to: 'Vacations period last day, YYYY-MM-DD, included.',
  },
  condition_fields: conditionFields,
  operators,
  matching:
    'Text: ignoring case and surrounding spaces. Numbers: at 2 decimals, transaction sign: amount <0 out, >0 in. between includes ends. Transaction without the value fits is empty and every negative operator.',
  result_tables: RESULT_TABLES,
  built_in_kinds: BUILT_IN_KINDS,
};

const SIGNS: Record<AmountSign, string> = {
  'as-is': 'As is: every row, amount as written.',
  absolute: 'Absolute: every row, amount without minus.',
  invert: 'Invert: every row, sign flipped (file writes money out without minus).',
  negative: 'Only negative: rows <0, amount without minus.',
  positive: 'Only positive: rows >0, as written.',
  'non-negative': 'Non-negative: rows ≥0, as written.',
  'non-positive': 'Non-positive: rows ≤0, amount without minus.',
};

const FILTERS: Record<FormatFilter['condition'], string> = {
  'one-of': 'Cell of column, trimmed, exactly one of values; empty list takes every row.',
  'not-one-of': 'Cell of column, trimmed, exactly none of values.',
  contains: 'Cell of column contains text, ignoring case.',
  'not-contains': 'Cell of column lacks text, ignoring case.',
};

const ROW_ORDERS: Record<RowOrder, string> = {
  auto: 'Oldest first if first row dated before last, else newest first.',
  'oldest-first': 'First row = oldest.',
  'newest-first': 'First row = newest.',
};

const PAYERS: Record<CommissionPayer, string> = {
  'this-account': 'This account paid: commission added back to amount. Default.',
  'other-side': 'Other side paid: commission taken out of amount, not kept.',
};

export const STEP_FIELDS: Record<string, string> = {
  date: 'Operation date. Required.',
  time: 'Operation time, if file has own column.',
  original_amount: 'Transaction amount, bank sign after step sign rule: <0 out. Required.',
  original_currency: 'Currency code; else currency of card or account.',
  account_id:
    'Set only: account of step rows, by name + shown number, or Cash/crypto exchange account with institution (Binance - Main).',
  card_number: 'Mapped only: row card number; last 4 digits name card and its account.',
  account_number: 'Mapped only: row account number/IBAN, names its account.',
  bank_description: 'Description.',
  bank_transaction_id: 'Bank transaction ID.',
  bank_variable_symbol: 'Variable Symbol.',
  bank_constant_symbol: 'Constant Symbol.',
  bank_specific_symbol: 'Specific Symbol.',
  bank_reference: 'Reference.',
  bank_status: 'Bank status.',
  bank_direction: 'Bank direction, e.g. Buy/Sell.',
  bank_transaction_type: 'Bank transaction type.',
  bank_counterparty: 'Counterparty.',
  bank_counterparty_account: 'Counterparty account number.',
  bank_original_amount: 'Purchase/payment amount in own currency; needs bank_original_currency.',
  bank_original_currency: 'Currency of bank_original_amount.',
  bank_exchange_rate: 'Bank exchange rate.',
  bank_balance_after: 'Account balance after operation.',
  bank_category: 'Bank category, e.g. MCC.',
  bank_commission_amount: 'Commission, may include currency (10,00 USD).',
  bank_commission_currency: 'Commission currency.',
  bank_commission_type: 'Commission type, e.g. OUR/SHA.',
  bank_commission_description: 'Commission description.',
  bank_counterparty_amount: 'Amount counterparty sent, with currency.',
  bank_counterparty_currency: 'Currency of bank_counterparty_amount.',
  bank_external_commission: 'Commission taken on the way, as text.',
  bank_asset: 'Trade/dividend asset, e.g. ticker.',
  bank_quantity: 'Trade quantity; step mapping it reads trades, each needs quantity ≠ 0 + asset.',
  bank_price: 'Trade price.',
};

export const FORMATS_GUIDE = {
  file: 'JSON { formats: [...] }. Format reads statements of one bank/broker: header names columns; each step takes rows its filters keep, makes transactions. One row may be taken by several steps (both transfer sides).',
  keys: {
    formats: 'Statement formats.',
    name: 'Format or step name; format names unique.',
    institution: 'Bank/broker name of the files.',
    account: 'Account of whole file, name + shown number (Main 47••••3344). Omitted when rows name account.',
    card: 'Card of that account for whole file: name, currency, last 4 (Black UAH •• 0727).',
    header: 'File columns in order; file fits when header has columns steps use.',
    steps: 'Steps.',
    filters: 'Row conditions, all must fit; none = every row.',
    column: 'Header column a filter reads.',
    condition: 'How filter compares, see filter_conditions.',
    values: 'Cells one-of/not-one-of compares with.',
    text: 'Text contains/not-contains looks for.',
    columns: 'Header column → transaction field it fills, see step_fields.',
    fixed: 'Transaction field → value set for every step row, see step_fields.',
    sign: 'Rows taken by amount sign + how amount stored, see signs.',
    calculated: `Optional. Transaction field that is a number → value worked out from columns of the row: multiply ÷ divide. Fields: ${Object.keys(CALCULATED_FIELDS).join(', ')}. For values no column has, e.g. Quantity × Price of a trade in another currency. The field is then in neither columns nor fixed; columns it reads may also be in columns. sign applies to the calculated amount.`,
    multiply:
      'Header columns multiplied, ≥1. Not a number fails the row. Blank fails the row of an amount, leaves any other field empty.',
    divide:
      'Optional header columns the product is divided by, one after another. 0 fails the row; blank as in multiply.',
    amount_includes_commission:
      'true if file amount includes commission; step must give bank_commission_amount. Written only if true.',
    commission_paid_by: 'Who paid included commission, see commission_payers. Written only for other-side.',
    time_zone: 'Time zone of file times, e.g. Europe/Prague. Default UTC.',
    row_order: 'Which end holds oldest row, see row_orders. Default auto.',
  },
  filter_conditions: FILTERS,
  signs: SIGNS,
  commission_payers: PAYERS,
  row_orders: ROW_ORDERS,
  step_fields: STEP_FIELDS,
};
