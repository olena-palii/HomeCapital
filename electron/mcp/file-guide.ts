import { commissionTypes, debtDirections, ruleOperators, ruleTransferTypes, taxBases, taxTypes } from '@db';
import type { BuiltInRuleKind, RuleOperator, RuleTable, RowOrder } from '@db';
import { RULE_FIELDS, RULE_OPERATORS, valueCount } from '@services';
import type { CommissionPayer, RuleFieldKind } from '@services';
import type { AmountSign, FormatFilter } from '@csv';

const VALUES_OF_KIND: Record<RuleFieldKind, string> = {
  text: 'text',
  number: 'a number with its sign',
  choice: 'names from its list',
  date: 'a date YYYY-MM-DD',
};

const CHOICE_VALUES: Record<string, string> = {
  institution: 'names of banks and brokers',
  account: 'objects { institution, account, account_number } as export_rules writes them',
};

const COUNT_TEXT = {
  none: 'no value',
  one: 'one value',
  two: 'two values, the smaller or the earlier first',
  many: 'one value or more',
} as const;

const RESULT_TABLES: Record<RuleTable, string> = {
  expenses: 'An expense. Needs category, the name of an expense category.',
  incomes: 'An income. Needs income_category, the name of an income category.',
  taxes: `A tax. tax_type is one of ${taxTypes.join(', ')}; tax_base is one of ${taxBases.join(', ')}. unknown when left out.`,
  commissions: `A commission. commission_type is one of ${commissionTypes.join(', ')}. unknown when left out.`,
  dividends: 'A dividend. No values.',
  transfers: `One side of a transfer: the outgoing side for money out, the incoming side for money in. transfer_type is one of ${ruleTransferTypes.join(', ')}, transfer when left out.`,
  investments: 'An investment. No values. Fits only trades, transactions with a quantity other than 0.',
  crypto_investments: 'A crypto investment. No values. Fits only trades, transactions with a quantity other than 0.',
  debts: `A new debt. debt_direction is one of ${debtDirections.join(', ')} and is required: lent fits only money out, borrowed only money in. debt_deadline_days, a whole number of 0 or more, sets the deadline that many days after the transaction.`,
};

const BUILT_IN_KINDS: Record<BuiltInRuleKind, string> = {
  transfer:
    'Opposite side of transfer: finds the other side of a transfer. Limits exact_days, close_days, close_percent.',
  cash: 'Opposite side of cash transfer: the same for a side on a Cash account. Limits exact_days, close_days, close_percent.',
  refund: 'Refund of operation: finds the purchase money in gives back. Limits exact_days, close_days.',
  commission: 'Commission of transaction: finds the operation of a fee. Limits close_days, close_percent.',
  tax: 'Tax withheld of income: finds the income of a tax. Limits exact_days, close_days.',
  vacation:
    'Vacations: during its periods, adds its category as the first option to every rule that proposes one of its categories. Has category, categories, periods, enabled, and conditions only.',
  debt: 'Debt repayment: finds the open debt a transaction repays. Limit close_percent.',
};

const operators = Object.fromEntries(
  ruleOperators.map((operator: RuleOperator) => {
    const kinds = (Object.keys(RULE_OPERATORS) as RuleFieldKind[]).filter((kind) =>
      RULE_OPERATORS[kind].includes(operator),
    );
    return [operator, `Takes ${COUNT_TEXT[valueCount(operator)]}. For fields of kind ${kinds.join(', ')}.`];
  }),
);

const conditionFields = Object.fromEntries(
  Object.entries(RULE_FIELDS).map(([field, spec]) => [
    field,
    `${spec.label}, kind ${spec.kind}; values are ${CHOICE_VALUES[field] ?? VALUES_OF_KIND[spec.kind]}.`,
  ]),
);

export const RULES_GUIDE = {
  file: 'A JSON list of rules. A rule fits a transaction when every condition fits; of the rules that fit, only those of the highest priority count. Conditions read the transaction, with the sign of the bank. A rule only proposes: records are made when the user approves, or by auto approval, with the amount above zero in the sign of the table; an expense, a commission, a tax, an income, or a dividend made of money the other way is below zero, a refund, a return, or a reversal. Built-in rules have a kind and keep their name; they are never added or deleted.',
  keys: {
    name: 'Name of the rule, unique ignoring case. A built-in rule keeps its name.',
    kind: 'Only on a built-in rule: which one it is, see built_in_kinds. A rule of the user has no kind.',
    enabled: 'true or false, true when left out. A disabled rule proposes nothing.',
    conditions: 'List of conditions, all of which must fit. A rule of the user needs one at least.',
    field: 'Field of the transaction a condition reads, see condition_fields.',
    operator: 'How a condition compares, see operators.',
    values: 'Values of a condition, as many as its operator takes.',
    institution: 'In a value of the field account: the name of the bank or broker of the account.',
    account: 'In a value of the field account: the name of the account.',
    account_number: 'In a value of the field account: the account number or IBAN, empty when the account has none.',
    results: 'List of results of a rule of the user, in the order they are offered. Several results make a Choice.',
    action: 'create makes a record of table, ignore ignores the transaction and has no table and no values.',
    table: 'Table of the record a result makes, see result_tables.',
    category: 'Name of an expense category. In Vacations: the category its option gives.',
    income_category: 'Name of an income category.',
    tax_type: 'Type of a tax result.',
    tax_base: 'Base of a tax result.',
    commission_type: 'Type of a commission result.',
    transfer_type: 'Type of a transfer result.',
    debt_direction: 'Direction of a debt result.',
    debt_deadline_days: 'Days from the transaction to the deadline of a debt result.',
    level:
      'sure or suggestion, suggestion when left out. A rule of several results is always a suggestion. Built-in rules have none.',
    auto_approve:
      'true or false, false when left out. Only a sure rule of one result, or a built-in rule but Vacations, approves on its own at the end of an import.',
    priority:
      'Whole number, may be negative, 0 when left out. A narrower rule takes a higher one: 100 technical, 50 a type of transaction, 20 a period, 10 one shop of a narrower rule, 0 shops, -10 general rules by bank category.',
    exact_days: 'Limit of a built-in rule: days within which a match is exact (sure).',
    close_days: 'Limit of a built-in rule: days within which a match is close (suggestion), not below exact_days.',
    close_percent: 'Limit of a built-in rule: whole percent from 0 to 100 a close match may differ by.',
    categories: 'Only in Vacations: names of the expense categories it applies to.',
    periods: 'Only in Vacations: list of periods, each with date_from and date_to.',
    date_from: 'First day of a period of Vacations, YYYY-MM-DD, counted.',
    date_to: 'Last day of a period of Vacations, YYYY-MM-DD, counted.',
  },
  condition_fields: conditionFields,
  operators,
  matching:
    'Text is compared ignoring case and the spaces around it. Numbers are compared at two decimals with the sign of the transaction: amount less than 0 is money out, above 0 money in. between includes both ends. A transaction without the value fits is empty and every negative operator.',
  result_tables: RESULT_TABLES,
  built_in_kinds: BUILT_IN_KINDS,
};

const SIGNS: Record<AmountSign, string> = {
  'as-is': 'As is: takes every row, the amount as the file writes it.',
  absolute: 'Absolute: takes every row, the amount without its minus.',
  invert:
    'Invert: takes every row, the sign of the amount turned over (for a file that writes money out without a minus).',
  negative: 'Only negative: takes only rows below zero, the amount without its minus.',
  positive: 'Only positive: takes only rows above zero, as written.',
  'non-negative': 'Non-negative: takes rows of zero or more, as written.',
  'non-positive': 'Non-positive: takes rows of zero or less, the amount without its minus.',
};

const FILTERS: Record<FormatFilter['condition'], string> = {
  'one-of':
    'The cell of column, without the spaces around it, is exactly one of values; an empty list takes every row.',
  'not-one-of': 'The cell of column, without the spaces around it, is exactly none of values.',
  contains: 'The cell of column contains text, ignoring case.',
  'not-contains': 'The cell of column does not contain text, ignoring case.',
};

const ROW_ORDERS: Record<RowOrder, string> = {
  auto: 'Oldest first when the first row is dated before the last, else newest first.',
  'oldest-first': 'The first row of the file is the oldest.',
  'newest-first': 'The first row of the file is the newest.',
};

const PAYERS: Record<CommissionPayer, string> = {
  'this-account': 'This account paid the commission: it is added back to the amount. Meant when left out.',
  'other-side': 'The other side paid the commission: it is taken out of the amount and not kept.',
};

export const STEP_FIELDS: Record<string, string> = {
  date: 'Date of the operation, required.',
  time: 'Time of the operation, when the file has it in its own column.',
  original_amount:
    'Amount of the transaction with the sign of the bank after the sign rule of the step: below zero is money out. Required.',
  original_currency: 'Currency code; else the currency of the card or of the account.',
  account_id:
    'Set only: the account of the rows of the step, by name and shown number, or an account of Cash or of a crypto exchange with its institution (Binance - Main).',
  card_number: 'Mapped only: the card number of the row; the last four digits name the card and its account.',
  account_number: 'Mapped only: the account number or IBAN of the row, naming its account.',
  bank_description: 'Description.',
  bank_transaction_id: 'Transaction ID of the bank.',
  bank_variable_symbol: 'Variable Symbol.',
  bank_constant_symbol: 'Constant Symbol.',
  bank_specific_symbol: 'Specific Symbol.',
  bank_reference: 'Reference.',
  bank_status: 'Status the bank gives.',
  bank_direction: 'Direction the bank writes, such as Buy or Sell.',
  bank_transaction_type: 'Transaction type the bank writes.',
  bank_counterparty: 'Counterparty.',
  bank_counterparty_account: 'Account number of the counterparty.',
  bank_original_amount: 'Amount of the purchase or payment in its own currency, needs bank_original_currency.',
  bank_original_currency: 'Currency of bank_original_amount.',
  bank_exchange_rate: 'Exchange rate the bank used.',
  bank_balance_after: 'Balance of the account after the operation.',
  bank_category: 'Category the bank gives, such as an MCC code.',
  bank_commission_amount: 'Commission, may be written with its currency (10,00 USD).',
  bank_commission_currency: 'Currency of the commission.',
  bank_commission_type: 'Commission type, such as OUR or SHA.',
  bank_commission_description: 'Description of the commission.',
  bank_counterparty_amount: 'Amount the counterparty sent, with its currency.',
  bank_counterparty_currency: 'Currency of bank_counterparty_amount.',
  bank_external_commission: 'Commission taken on the way, kept as text.',
  bank_asset: 'Asset of a trade or dividend, such as a ticker.',
  bank_quantity:
    'Quantity of a trade; a step that maps it reads trades, each needs a quantity other than 0 and an asset.',
  bank_price: 'Price of a trade.',
};

export const FORMATS_GUIDE = {
  file: 'A JSON object { formats: [...] }. A format reads the statement files of one bank or broker: the header names the columns, and each step takes the rows its filters keep and turns them into transactions. One row may be taken by several steps, as both sides of a transfer.',
  keys: {
    formats: 'List of statement formats.',
    name: 'Name of the format or of a step, unique among formats.',
    institution: 'Name of the bank or broker the files are of.',
    account:
      'Account of the whole file, by name and shown number (Main 47••••3344). Left out when the rows name their account.',
    card: 'Card of that account for the whole file, by name, currency, and last four digits (Black UAH •• 0727).',
    header:
      'The columns of the file in their order; a file fits the format when its header has the columns the steps use.',
    steps: 'List of steps.',
    filters: 'Conditions on the cells of a row that a step takes, all of which must fit; none takes every row.',
    column: 'A column of the header a filter reads.',
    condition: 'How a filter compares, see filter_conditions.',
    values: 'Cells a filter of one-of or not-one-of compares with.',
    text: 'Text a filter of contains or not-contains looks for.',
    columns: 'Object from a column of the header to the field of the transaction it fills, see step_fields.',
    fixed:
      'Object from a field of the transaction to the value set by hand for every row of the step, see step_fields.',
    sign: 'Which rows a step takes by the sign of the amount, and how the amount is stored, see signs.',
    amount_includes_commission:
      'true when the amount of the file includes the commission; the step must map bank_commission_amount. Written only when true.',
    commission_paid_by: 'Who paid the included commission, see commission_payers. Written only for other-side.',
    time_zone: 'Time zone of the times of the file, such as Europe/Prague; UTC when left out.',
    row_order: 'Which end of the file holds the oldest row, see row_orders; auto when left out.',
  },
  filter_conditions: FILTERS,
  signs: SIGNS,
  commission_payers: PAYERS,
  row_orders: ROW_ORDERS,
  step_fields: STEP_FIELDS,
};
