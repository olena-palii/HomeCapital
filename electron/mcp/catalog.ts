import { z } from 'zod';

export const TABLES = {
  transactions: {
    service: 'transactions',
    title: 'Transactions',
    sign: 'Bank sign: <0 out, >0 in. quantity ≠ 0 = trade: buy out, sell in.',
  },
  statements: { service: 'statementImports', title: 'Statements' },
  expenses: { service: 'expenses', title: 'Expenses', sign: '≥0. <0 = refund.' },
  categories: { service: 'categories', title: 'Expense Categories' },
  incomes: { service: 'incomes', title: 'Incomes', sign: '≥0. <0 = reversal.' },
  income_categories: { service: 'incomeCategories', title: 'Income Categories' },
  taxes: { service: 'taxes', title: 'Taxes', sign: '≥0. <0 = return of tax.' },
  commissions: { service: 'commissions', title: 'Commissions', sign: '≥0. <0 = refund.' },
  transfers: { service: 'transfers', title: 'Transfers', sign: 'Never <0.' },
  accounts: { service: 'accounts', title: 'Accounts', sign: 'Start balance <0 = owed.' },
  debts: { service: 'debts', title: 'Debts', sign: 'Never <0. direction lent/borrowed = way.' },
  cards: { service: 'cards', title: 'Cards' },
  institutions: { service: 'institutions', title: 'Banks & Brokers' },
  balances: { service: 'balances', title: 'Written Balances', sign: '<0 = owed.' },
  investments: {
    service: 'investments',
    title: 'Investments',
    sign: 'Amount, quantity never <0. operation buy/sell = way.',
  },
  dividends: { service: 'dividends', title: 'Dividends', sign: '≥0. <0 = reversal.' },
  stocks: { service: 'stocks', title: 'Stocks' },
  stock_prices: { service: 'stockPrices', title: 'Stock Prices' },
  crypto_investments: {
    service: 'cryptoInvestments',
    title: 'Crypto Investments',
    sign: 'Amount, quantity never <0. operation buy/sell = way.',
  },
  crypto_currencies: { service: 'cryptoCurrencies', title: 'Crypto Currencies' },
  currencies: {
    service: 'currencies',
    title: 'Currencies',
    note: 'default true = default currencies; read_table, get_report currency is one of them.',
  },
  rates: { service: 'rates', title: 'Rates' },
} as const satisfies Record<string, { service: string; title: string; sign?: string; note?: string }>;

export const AMOUNTS_NOTE =
  'original_amount: in original_currency, as written. amount: converted to currency (a default currency); rate_match: exact|nearest|cross|missing.';

export type TableKey = keyof typeof TABLES;

export const REPORTS = {
  expenses: { service: 'expenseReports', title: 'Expenses' },
  incomes: { service: 'incomeReports', title: 'Incomes' },
  taxes_fees: { service: 'taxFeeReports', title: 'Taxes & Fees' },
  investments: { service: 'investmentReports', title: 'Investments' },
  cash_flow: { service: 'cashFlowReports', title: 'Cash Flow' },
  capital: { service: 'capitalReports', title: 'Capital' },
  debts: { service: 'debtReports', title: 'Debts' },
} as const;

export type ReportKey = keyof typeof REPORTS;

const tableKeys = Object.keys(TABLES) as [TableKey, ...TableKey[]];
const reportKeys = Object.keys(REPORTS) as [ReportKey, ...ReportKey[]];

export const MAX_PAGE_SIZE = 100;

export const MAX_UPDATED_IDS = 100;

export const UPDATE_FIELDS = {
  expenses: ['category', 'mandatory', 'regular', 'subscription'],
  incomes: ['category', 'passive'],
} as const;

export type UpdatedTable = keyof typeof UPDATE_FIELDS;

const updatedTables = Object.keys(UPDATE_FIELDS) as [UpdatedTable, ...UpdatedTable[]];

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe('YYYY-MM-DD');
const kind = z.enum(['rules', 'statement_formats']).describe('rules | statement_formats');

const statementFile = {
  file_path: z.string().optional().describe('Full path of statement file. Give exactly one: file_path or file_text.'),
  file_text: z
    .string()
    .optional()
    .describe('Whole statement text, as user gave. Give exactly one: file_path or file_text.'),
  file_name: z.string().optional().describe('File name shown for statement. Default: from file_path.'),
  format_name: z
    .string()
    .optional()
    .describe('Stored format to read with. Default: last used fitting format, as import wizard.'),
  format_json: z
    .string()
    .optional()
    .describe('One format, as item of export_statement_formats file. Tried, not saved.'),
};

const id = z.number().int().describe('Version id from list_versions; one id sequence for rules and formats versions');

const currency = 'One of user default currencies: currencies rows with default true (read_table currencies)';

export const CATALOG = {
  get_status: {
    title: 'Status',
    description: 'App open?, own/demo data, app version, what allowed in Settings > Claude MCP.',
    input: {},
  },
  list_tables: {
    title: 'List tables',
    description: 'Readable tables: key, columns, search columns, sign note. Key for read_table.',
    input: {},
  },
  read_table: {
    title: 'Read table',
    description:
      'One page of table + total rows. search: text in columns listed as search in list_tables (tables with an account also match its name; accounts also match bank name). from/to: period, dated tables. Converted amounts in currency, else first default currency. Signs: list_tables.',
    input: {
      table: z.enum(tableKeys).describe('Key from list_tables'),
      search: z.string().optional().describe('Text, as page search'),
      sort: z.string().optional().describe('Column'),
      order: z.enum(['asc', 'desc']).optional().describe('Default asc'),
      from: date.optional().describe('Period start, YYYY-MM-DD'),
      to: date.optional().describe('Period end, YYYY-MM-DD'),
      currency: z.string().optional().describe(`${currency}. Default: first one`),
      page: z.number().int().min(1).optional().describe('From 1'),
      size: z.number().int().min(1).max(MAX_PAGE_SIZE).optional().describe(`Rows per page, max ${MAX_PAGE_SIZE}`),
    },
  },
  get_report: {
    title: 'Report summary',
    description:
      'Summary of report page (Expenses, Incomes, Taxes & Fees, Investments, Cash Flow, Capital, Debts) for period, in a default currency.',
    input: {
      report: z.enum(reportKeys).describe('Report page'),
      from: date.describe('Period start, YYYY-MM-DD'),
      to: date.describe('Period end, YYYY-MM-DD'),
      currency: z.string().describe(`${currency}, e.g. EUR`),
    },
  },
  update_records: {
    title: 'Update expenses or incomes',
    description:
      'Sets the same values on up to 100 expenses or incomes, chosen by ids. NO UNDO: before calling, show the user the rows and the change, and wait for their OK. Give at least one value; values not given stay as they are. expenses: category, mandatory, regular, subscription. incomes: category, passive. Nothing else can be changed: not account, date, amount, currency, or description. An unknown id or category changes nothing. A linked refund follows its original: updating the original updates its refunds too, updating only the refund does not change it. Answer: updated = rows changed; unchanged = rows that already had the values; kept = refunds that kept the values of their original.',
    input: {
      table: z.enum(updatedTables).describe('expenses | incomes'),
      ids: z
        .array(z.number().int())
        .min(1)
        .max(MAX_UPDATED_IDS)
        .describe(`Row ids from read_table of the same table, max ${MAX_UPDATED_IDS}`),
      category: z
        .string()
        .optional()
        .describe('Name of an existing category: from categories for expenses, from income_categories for incomes'),
      mandatory: z.boolean().optional().describe('expenses only'),
      regular: z.boolean().optional().describe('expenses only'),
      subscription: z.boolean().optional().describe('expenses only'),
      passive: z.boolean().optional().describe('incomes only'),
    },
    refusesOtherArguments: true,
  },
  get_transaction_approval: {
    title: 'Transaction approval',
    description:
      'Why a transaction is approved or ignored, one entry per approval that still holds. action: made = approval made the records, or ignored the transaction; replaced = user answered a review, new records replaced the old ones; category = user answered a review, only the category changed (previous_category = category before); kept = user answered a review with Keep as is. by: manual = user approved, auto = auto approval at import. at: when approved. rules: rules that matched. record: its record, null for an ignore. edited_after: user edited that record after the approval. Pending transaction: note only.',
    input: { transaction_id: z.number().int().describe('Id from read_table transactions') },
  },
  export_rules: {
    title: 'Export rules',
    description: 'All classification rules as rules file JSON (= Export on page). Keys: describe_rules_file.',
    input: {},
  },
  preview_classification: {
    title: 'Preview rules',
    description:
      'On a copy: replaces all rules with file; per rule, proposals and conflicts now vs after. Changes nothing.',
    input: { rules_json: z.string().describe('Whole rules file') },
  },
  import_rules: {
    title: 'Replace rules',
    description:
      'Replaces ALL rules; missing = deleted. Before: export_rules, describe_rules_file, change only what the user asked for, preview_classification, show user. Old set kept as version; restore_version undoes.',
    input: { rules_json: z.string().describe('Whole rules file, from export_rules, edited') },
  },
  export_statement_formats: {
    title: 'Export formats',
    description:
      'All statement formats as formats file JSON (= Export on page). Banks by name, accounts by name + shown number. Keys: describe_statement_formats_file.',
    input: {},
  },
  preview_statement_format: {
    title: 'Preview format',
    description:
      'Reads statement by a format, writes nothing: fitting formats, steps, rows per step, untaken rows, first rows as read, period; without_transactions = account it would cover (period: from user), null if it has transactions. Statement: give exactly one of file_path or file_text.',
    input: statementFile,
  },
  preview_statement_import: {
    title: 'Preview import',
    description:
      'Real import on a copy: new transactions, duplicates, changed operations, failed rows + reason, rule proposals, auto approvals; without_transactions = account + period it would cover, null if it has transactions. Statement: give exactly one of file_path or file_text. Changes nothing; fetches no exchange rates or stock prices.',
    input: {
      ...statementFile,
      account_id: z
        .number()
        .int()
        .optional()
        .describe(
          'Account (accounts id) of rows that name none, or of statement without transactions. Default: of format',
        ),
      period_from: date
        .optional()
        .describe('Statement start. Default: first row date; required without transactions, ask user'),
      period_to: date
        .optional()
        .describe('Statement end. Default: last row date; required without transactions, ask user'),
      time_zone: z.string().optional().describe('Time zone of file times, e.g. Europe/Kyiv. Default: of format'),
    },
  },
  import_statement_formats: {
    title: 'Replace formats',
    description:
      'Replaces ALL formats; missing = deleted. Before: export_statement_formats, describe_statement_formats_file, change only what the user asked for, preview_statement_format + preview_statement_import on user statement, show user. Old set kept as version; restore_version undoes.',
    input: { formats_json: z.string().describe('Whole formats file, from export_statement_formats, edited') },
  },
  describe_rules_file: {
    title: 'Rules file keys',
    description: 'Meaning of every rules file key: rule, condition fields/operators, results per table, built-ins.',
    input: {},
  },
  describe_statement_formats_file: {
    title: 'Formats file keys',
    description: 'Meaning of every formats file key: format, steps, filters, signs, columns, set values, fields.',
    input: {},
  },
  list_versions: {
    title: 'List versions',
    description:
      'Kept versions of rules or formats, newest first. Each: id, created_at (Unix seconds), source, items (number of rules or formats), size (bytes), current (equals the set now). source: edits = user edits on the page, kept before an import, restore, or Claude change; saved = user clicked Save Version; import = set after user imported a file; restore = set after user restored a version; mcp = set after a Claude import or restore. Ids are shared by rules and formats versions.',
    input: { kind },
  },
  get_version: {
    title: 'Get version',
    description: 'File JSON of one version of rules or formats, as its export. Ids are shared by both kinds.',
    input: { id },
  },
  restore_version: {
    title: 'Restore version',
    description:
      'Brings back a version of rules or formats (= Restore on Versions); its kind comes from the id. Set before kept as edits, after as mcp.',
    input: { id },
  },
} as const satisfies Record<
  string,
  { title: string; description: string; input: z.ZodRawShape; refusesOtherArguments?: true }
>;

export type ToolName = keyof typeof CATALOG;

export type ToolArgs<N extends ToolName> = z.infer<z.ZodObject<(typeof CATALOG)[N]['input']>>;

export function inputOf(name: ToolName): z.ZodObject {
  const tool: { input: z.ZodRawShape; refusesOtherArguments?: true } = CATALOG[name];
  if (!tool.refusesOtherArguments) return z.object(tool.input);
  return z.strictObject(tool.input, {
    error: (issue) =>
      issue.code === 'unrecognized_keys'
        ? `Not accepted: ${issue.keys.join(', ')}. This tool takes only ${Object.keys(tool.input).join(', ')}`
        : undefined,
  });
}

export type ToolAnswer = { ok: true; data: unknown } | { ok: false; message: string };

export const INSTRUCTIONS =
  "HomeCapital: user's finances (bank transactions, records made from them, classification rules, statement formats). Call get_status first: app open, own/demo data, what allowed. Tool off → ask user to enable in Settings > Claude MCP.";

export const SERVER_NAME = 'Home Capital';

export const NOT_OPEN = 'HomeCapital is not open. Open HomeCapital and try again.';
