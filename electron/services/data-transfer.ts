import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import Papa from 'papaparse';
import type { Result, ServiceDescription, Transact } from './core';

/** Asks for a folder; `null` when the user cancels. Main passes the system folder dialog; tests pass a fake. */
export type ChooseFolder = () => Promise<string | null>;

/** Tables that are exported together, in the order a table comes after the tables it points at. */
export const DATA_TRANSFER_TABLES = [
  'rates',
  'categories',
  'incomeCategories',
  'cryptoCurrencies',
  'institutions',
  'accounts',
  'cards',
  'statements',
  'transactions',
  'stocks',
  'stockPrices',
  'expenses',
  'incomes',
  'dividends',
  'investments',
  'cryptoInvestments',
  'taxes',
  'commissions',
  'balances',
  'transfers',
  'debts',
] as const;

export type DataTransferTable = (typeof DATA_TRANSFER_TABLES)[number];

/** Tables Export All writes with every column of their export: the statements are a list of imported files. */
const EXPORT_ONLY_TABLES: readonly DataTransferTable[] = ['statements'];

/** File of each table inside the folder. */
export const DATA_TRANSFER_FILES: Record<DataTransferTable, string> = {
  rates: 'rates.csv',
  categories: 'categories.csv',
  incomeCategories: 'income-categories.csv',
  cryptoCurrencies: 'crypto-currencies.csv',
  institutions: 'institutions.csv',
  accounts: 'accounts.csv',
  cards: 'cards.csv',
  statements: 'statements.csv',
  transactions: 'transactions.csv',
  stocks: 'stocks.csv',
  stockPrices: 'stock_prices.csv',
  expenses: 'expenses.csv',
  incomes: 'incomes.csv',
  dividends: 'dividends.csv',
  investments: 'investments.csv',
  cryptoInvestments: 'crypto-investments.csv',
  taxes: 'taxes.csv',
  commissions: 'commissions.csv',
  balances: 'balances.csv',
  transfers: 'transfers.csv',
  debts: 'debts.csv',
};

/** File of the statement formats inside the folder: JSON, as the page Statement Formats exports them. */
export const FORMATS_FILE = 'statement_formats.json';

/** What the transfer needs from the statement formats. */
export interface FormatsSource {
  /** Every format as the text of a formats file. */
  toFile(): string;
  batchDelete(selection: object): Result<unknown>;
}

/** File of the rules inside the folder: JSON, as the page Classification Rules exports them. */
export const RULES_FILE = 'rules.json';

/** What the transfer needs from the rules. */
export interface RulesSource {
  /** Every rule as the text of a rules file. */
  toFile(): string;
  batchDelete(selection: object): Result<unknown>;
  /** Gives the built-in rules their first values. */
  resetBuiltIn(): void;
}

/** What the transfer needs from the service of a table. */
export interface DataTransferSource {
  describe(): ServiceDescription;
  export(selection: object, columns: string[]): Result<string[][]>;
  batchDelete(selection: object): Result<unknown>;
}

/** The folder written and the number of rows per table, or that the user canceled. */
export type ExportAllResult =
  | { saved: false }
  | {
      saved: true;
      path: string;
      rows: Partial<Record<DataTransferTable, number>>;
      formats: number;
      rules: number;
    };

/**
 * A column name in title case.
 * @param column - the name of a column, such as `original_amount`.
 * @returns the header of the column in a file of all data, such as `Original Amount`.
 */
function titleCase(column: string): string {
  return column
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Message of a caught error. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Saving every table into a folder of CSV files, and removing all data. */
export class DataTransferService {
  constructor(
    private readonly sources: Record<DataTransferTable, DataTransferSource>,
    private readonly formats: FormatsSource,
    private readonly rules: RulesSource,
    private readonly approvals: { removeAll(): void },
    private readonly chooseFolder: ChooseFolder,
    private readonly transact: Transact,
    private readonly takeSnapshot: () => void,
  ) {}

  /**
   * Asks for a folder, then writes one CSV file per table into it: the columns of its export that its import reads,
   * rows in the order they were added. Links of fees and of refunds are not written. A file of the same name is
   * overwritten; other files are left alone.
   * @returns the folder and the number of rows per table, `{ saved: false }` when the user canceled, or an issue
   *   that names the file that could not be written.
   */
  async exportAll(): Promise<Result<ExportAllResult>> {
    const folder = await this.chooseFolder();
    if (folder === null) return { ok: true, data: { saved: false } };
    const rows: Partial<Record<DataTransferTable, number>> = {};
    const write = async (file: string, data: string[][] | string): Promise<Result<null>> => {
      try {
        // The byte order mark tells Excel the file is UTF-8, as in `FileService.saveCsv`.
        const text = typeof data === 'string' ? data : `\uFEFF${Papa.unparse(data)}`;
        await writeFile(path.join(folder, file), text, 'utf8');
        return { ok: true, data: null };
      } catch (error) {
        return { ok: false, issues: [{ message: `Cannot write ${file}: ${messageOf(error)}` }] };
      }
    };
    for (const table of DATA_TRANSFER_TABLES) {
      const exported = this.exportTable(table);
      if (!exported.ok) return exported;
      const written = await write(DATA_TRANSFER_FILES[table], exported.data);
      if (!written.ok) return written;
      rows[table] = exported.data.length - 1;
    }
    const formats = this.formats.toFile();
    const written = await write(FORMATS_FILE, formats);
    if (!written.ok) return written;
    const count = (JSON.parse(formats) as { formats: unknown[] }).formats.length;
    const rules = this.rules.toFile();
    const rulesWritten = await write(RULES_FILE, rules);
    if (!rulesWritten.ok) return rulesWritten;
    const ruleCount = (JSON.parse(rules) as unknown[]).length;
    return { ok: true, data: { saved: true, path: folder, rows, formats: count, rules: ruleCount } };
  }

  /**
   * Takes a snapshot of the database, then deletes every row of every table `exportAll` writes, rates included, in
   * one transaction. Built-in rows stay: the institution Cash and the Unknown category of each category table.
   * @returns ok, or an issue when the snapshot failed; then nothing is deleted.
   */
  removeAll(): Result<void> {
    try {
      this.takeSnapshot();
    } catch (error) {
      return { ok: false, issues: [{ message: `The snapshot failed: ${messageOf(error)}` }] };
    }
    this.transact(() => {
      // The formats and the rules point at institutions, accounts, and categories, so they go first.
      this.formats.batchDelete({});
      this.approvals.removeAll();
      this.rules.batchDelete({});
      this.rules.resetBuiltIn();
      // Reverse order: a table is emptied before the tables it points at.
      for (const table of [...DATA_TRANSFER_TABLES].reverse()) this.sources[table].batchDelete({});
    });
    return { ok: true, data: undefined };
  }

  /**
   * Every row of a table with the columns its import reads, oldest first; the statements with every column of
   * their export. The headers are in title case: `Original Amount`
   * for `original_amount`.
   */
  private exportTable(table: DataTransferTable): Result<string[][]> {
    const source = this.sources[table];
    const { exportColumns, importFields } = source.describe();
    const readable = new Set([...importFields.required, ...importFields.optional]);
    const exported = source.export(
      { sortBy: 'id', sortOrder: 'asc' },
      EXPORT_ONLY_TABLES.includes(table) ? exportColumns : exportColumns.filter((column) => readable.has(column)),
    );
    if (!exported.ok) return exported;
    const [header, ...rows] = exported.data;
    return { ok: true, data: [header.map(titleCase), ...rows] };
  }
}
