import { z } from 'zod';

export const TABLES = {
  transactions: { service: 'transactions', title: 'Transactions' },
  statements: { service: 'statementImports', title: 'Statements' },
  expenses: { service: 'expenses', title: 'Expenses' },
  categories: { service: 'categories', title: 'Expense Categories' },
  incomes: { service: 'incomes', title: 'Incomes' },
  income_categories: { service: 'incomeCategories', title: 'Income Categories' },
  taxes: { service: 'taxes', title: 'Taxes' },
  commissions: { service: 'commissions', title: 'Commissions' },
  transfers: { service: 'transfers', title: 'Transfers' },
  accounts: { service: 'accounts', title: 'Accounts' },
  debts: { service: 'debts', title: 'Debts' },
  cards: { service: 'cards', title: 'Cards' },
  institutions: { service: 'institutions', title: 'Banks & Brokers' },
  balances: { service: 'balances', title: 'Written Balances' },
  investments: { service: 'investments', title: 'Investments' },
  dividends: { service: 'dividends', title: 'Dividends' },
  stocks: { service: 'stocks', title: 'Stocks' },
  stock_prices: { service: 'stockPrices', title: 'Stock Prices' },
  crypto_investments: { service: 'cryptoInvestments', title: 'Crypto Investments' },
  crypto_currencies: { service: 'cryptoCurrencies', title: 'Crypto Currencies' },
  currencies: { service: 'currencies', title: 'Currencies' },
  rates: { service: 'rates', title: 'Rates' },
} as const;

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

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe('A day as YYYY-MM-DD');
const kind = z
  .enum(['rules', 'statement_formats'])
  .describe('rules for Classification Rules, statement_formats for Statement Formats');

const statementFile = {
  file_path: z
    .string()
    .optional()
    .describe('Full path of the statement file on this computer. Give this or file_text, not both.'),
  file_text: z
    .string()
    .optional()
    .describe('The whole text of the statement file, as the user gave it. Give this or file_path, not both.'),
  file_name: z
    .string()
    .optional()
    .describe('Name of the file, shown as the file of the statement. Taken from file_path when given.'),
  format_name: z
    .string()
    .optional()
    .describe(
      'Name of a stored statement format to read the file with. Without it and without format_json, the most recently used format that fits the file is taken, as the import wizard does.',
    ),
  format_json: z
    .string()
    .optional()
    .describe(
      'One statement format, as an item of the formats file of export_statement_formats, to try without saving it.',
    ),
};

export const CATALOG = {
  get_status: {
    title: 'HomeCapital status',
    description:
      'Tells whether HomeCapital is open, which data it has open (the own data of the user or the demo), the version of the app, and what the user allows Claude to read and change in Settings > Claude MCP.',
    input: {},
  },
  list_tables: {
    title: 'List data tables',
    description:
      'Lists the data tables Claude may read now (Transactions, Expenses, Accounts, and so on), each with its columns. Use a key from it in read_table.',
    input: {},
  },
  read_table: {
    title: 'Read a data table',
    description:
      'Reads one page of a data table, as its page in HomeCapital lists it, with the total number of rows. Search finds the text in the searchable columns of the page. from and to keep the rows of a period, for tables with a date. Amounts converted into a default currency are in the currency given, or in the first default currency.',
    input: {
      table: z.enum(tableKeys).describe('Key of the table, from list_tables'),
      search: z.string().optional().describe('Text to find, as the search field of the page finds it'),
      sort: z.string().optional().describe('Column to sort by'),
      order: z.enum(['asc', 'desc']).optional().describe('Sort order, asc by default'),
      from: date.optional().describe('First day of the period, for tables with a date'),
      to: date.optional().describe('Last day of the period, for tables with a date'),
      currency: z.string().optional().describe('Default currency to show converted amounts in'),
      page: z.number().int().min(1).optional().describe('Page number from 1'),
      size: z.number().int().min(1).max(MAX_PAGE_SIZE).optional().describe(`Rows per page, at most ${MAX_PAGE_SIZE}`),
    },
  },
  get_report: {
    title: 'Get a report summary',
    description:
      'Gives the summary of one report page of HomeCapital (Expenses, Incomes, Taxes & Fees, Investments, Cash Flow, Capital, Debts) for a period, in one of the default currencies of the user.',
    input: {
      report: z.enum(reportKeys).describe('The report page'),
      from: date.describe('First day of the period'),
      to: date.describe('Last day of the period'),
      currency: z.string().describe('A default currency of the user, such as EUR'),
    },
  },
  export_rules: {
    title: 'Export classification rules',
    description:
      'Gives all classification rules as the rules file, the same JSON that Export on Classification Rules saves. Change it and give it back to import_rules or preview_classification.',
    input: {},
  },
  preview_classification: {
    title: 'Preview classification rules',
    description:
      'Shows what a rules file would change, without changing anything: on a copy of the data, replaces all rules with the file and tells, for each rule, how many transactions it proposes and how many are in conflict now and after. Nothing the user sees changes.',
    input: { rules_json: z.string().describe('A whole rules file, as export_rules gives it') },
  },
  import_rules: {
    title: 'Replace classification rules',
    description:
      'Replaces all classification rules with the given rules file: rules not in the file are deleted, the others are added or changed. The rules from before are kept as a version first, which restore_version brings back, and the rules after as a version with the source mcp.',
    input: { rules_json: z.string().describe('A whole rules file, as export_rules gives it') },
  },
  export_statement_formats: {
    title: 'Export statement formats',
    description:
      'Gives all statement formats as the formats file, the same JSON that Export on Statement Formats saves. Banks are named by name, accounts by name and shown number.',
    input: {},
  },
  preview_statement_format: {
    title: 'Preview how a format reads a statement',
    description:
      'Reads a statement file by a statement format and writes nothing: which formats fit the file, the steps of the format, how many rows each step takes, the rows no step takes, the first rows as read, and the period of the statement.',
    input: statementFile,
  },
  preview_statement_import: {
    title: 'Preview a statement import',
    description:
      'Runs the real import of a statement file on a copy of the data and tells what it would do: new transactions, duplicates, changed operations, rows that fail with the reason, what the classification rules would propose, and what would be approved on its own. The data of the user does not change and nothing is downloaded.',
    input: {
      ...statementFile,
      period_from: date.optional().describe('First day of the statement; the first date of its rows by default'),
      period_to: date.optional().describe('Last day of the statement; the last date of its rows by default'),
      time_zone: z
        .string()
        .optional()
        .describe('Time zone of the times in the file, such as Europe/Kyiv; the one of the format by default'),
    },
  },
  import_statement_formats: {
    title: 'Replace statement formats',
    description:
      'Replaces all statement formats with the given formats file: formats not in the file are deleted, the others are added or changed. The formats from before are kept as a version first, which restore_version brings back, and the formats after as a version with the source mcp.',
    input: { formats_json: z.string().describe('A whole formats file, as export_statement_formats gives it') },
  },
  describe_rules_file: {
    title: 'Describe the rules file',
    description:
      'Explains every key of the rules file of export_rules: a rule, its conditions with their fields and operators, its results with the values of each table, the built-in rules, and Vacations. Read it before changing a rules file.',
    input: {},
  },
  describe_statement_formats_file: {
    title: 'Describe the formats file',
    description:
      'Explains every key of the formats file of export_statement_formats: a format, its steps with their filters, sign rules, mapped columns and set values, and the fields of a transaction a step fills. Read it before changing a formats file.',
    input: {},
  },
  list_versions: {
    title: 'List versions',
    description:
      'Lists the kept versions of the classification rules or of the statement formats, newest first, as Versions on their page shows them: when, where its set came from (edits: the set before an import, restore, or change by Claude; saved: Save Version; import: an import in the app; restore: a restore in the app; mcp: a change by Claude), how many items, and whether it equals the current set.',
    input: { kind },
  },
  get_version: {
    title: 'Get a version',
    description: 'Gives the file of one kept version, the same JSON its export would give.',
    input: { id: z.number().int().describe('Id of the version, from list_versions') },
  },
  restore_version: {
    title: 'Restore a version',
    description:
      'Brings back a kept version of the rules or of the formats, as Restore on Versions does. The set from before is kept as a version first, and the set after as a version with the source mcp.',
    input: { id: z.number().int().describe('Id of the version, from list_versions') },
  },
} as const satisfies Record<string, { title: string; description: string; input: z.ZodRawShape }>;

export type ToolName = keyof typeof CATALOG;

export type ToolArgs<N extends ToolName> = z.infer<z.ZodObject<(typeof CATALOG)[N]['input']>>;

export type ToolAnswer = { ok: true; data: unknown } | { ok: false; message: string };

export const INSTRUCTIONS = `HomeCapital keeps the personal finances of the user: transactions imported from bank statements, the records made of them (expenses, incomes, taxes, commissions, transfers, investments, debts), and the classification rules and statement formats that turn statements into records.

Start with get_status: it tells whether HomeCapital is open, which data is open (own data or the demo), and what the user allows in Settings > Claude MCP. A tool that is turned off says so; ask the user to allow it there instead of trying another way.

Amounts:
- Only a transaction (the transactions table, matched on Reconciliation) has the sign of the bank: below zero is money out, above zero money in. A trade is a transaction with a quantity other than 0: a buy for money out, a sale for money in.
- A record has no sign of direction: its table says which way the money went, and its amount is 0 or above. Below zero is the opposite: a refund of an expense or of a commission, a return of a tax, a reversal of an income or of a dividend.
- Transfers, investments, crypto investments, and debts are never below zero: the operation of an investment (buy or sell) and the direction of a debt (lent or borrowed) say the way. The quantity of an investment is above zero too.
- A start balance of an account and a written balance are below zero for money owed.
- original_amount is in original_currency, as written. amount is the same converted into currency, one default currency of the user, with rate_match saying which rate it used (exact, nearest, cross, missing).
- The default currencies are the rows of the currencies table with default true. read_table and get_report take one of them as currency; without it read_table shows the first one.

Changing rules or formats:
1. Read the file first: export_rules or export_statement_formats. Read describe_rules_file or describe_statement_formats_file for the meaning of its keys.
2. Change only what the user asked in that JSON, and keep the rest as it is. Never write a file from scratch: import_rules and import_statement_formats replace everything, and a rule or a format missing from the file is deleted.
3. Preview before every import: preview_classification for rules; preview_statement_format and preview_statement_import for formats, with a statement file of the user. Previews run on a copy and change nothing. Show the user what changes.
4. Import the whole file. HomeCapital keeps the set from before as a version: list_versions, get_version, and restore_version undo an import.`;

export const NOT_OPEN = 'HomeCapital is not open. Open HomeCapital and try again.';
