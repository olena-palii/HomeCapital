import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Papa from 'papaparse';
import { DEFAULT_FORMATS } from './core';
import type { ImportOptions, ImportResult, Result, ServiceDescription, Transact } from './core';

/** Asks for a folder; `null` when the user cancels. Main passes the system folder dialog; tests pass a fake. */
export type ChooseFolder = () => Promise<string | null>;

/** Tables that are exported and imported together, in import order: a table comes after the tables it points at. */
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
] as const;

export type DataTransferTable = (typeof DATA_TRANSFER_TABLES)[number];

/** Tables Export All writes and Import All does not read: a statement import comes only from an import of a file. */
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
};

/** File of the statement formats inside the folder: JSON, as the page Statement Formats exports them. */
export const FORMATS_FILE = 'statement_formats.json';

/** What the transfer needs from the statement formats. */
export interface FormatsSource {
  /** Every format as the text of a formats file. */
  toFile(): string;
  /** Stores the formats of a file whose names are not stored. */
  importNew(text: string): Result<{ imported: number; replaced: number; existing: string[] }>;
  batchDelete(selection: object): Result<unknown>;
}

/** File of the rules inside the folder: JSON, as the page Classification Rules exports them. */
export const RULES_FILE = 'rules.json';

/** What Import All answers of the rules file. */
export type RulesImportResult = Result<{
  imported: number;
  replaced: number;
  duplicates: number;
  failed: { place: number; name: string; message: string }[];
  existing: string[];
}>;

/** What the transfer needs from the rules. */
export interface RulesSource {
  /** Every rule as the text of a rules file. */
  toFile(): string;
  /** Stores the rules of a file whose names are not stored. */
  importNew(text: string): RulesImportResult;
  batchDelete(selection: object): Result<unknown>;
}

/** What the transfer needs from the service of a table. */
export interface DataTransferSource {
  describe(): ServiceDescription;
  export(selection: object, columns: string[]): Result<string[][]>;
  import(data: string[][], options?: ImportOptions): ImportResult;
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

/** The folder read and the import result of every table that has a file, or that the user canceled. */
export type ImportAllResult =
  | { opened: false }
  | {
      opened: true;
      path: string;
      tables: Partial<Record<DataTransferTable, ImportResult>>;
      /** The statement formats of the folder stored, and the stored names skipped; none without the file. */
      formats?: Result<{ imported: number; replaced: number; existing: string[] }>;
      /** The rules of the folder stored, and the stored names skipped; none without the file. */
      rules?: RulesImportResult;
    };

/** Rows of the files of the tables found in a folder, header first. */
type FolderData = { tables: Partial<Record<DataTransferTable, string[][]>>; formats?: string; rules?: string };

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

/** Whether a caught error says the file does not exist. */
function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

/** Message of a caught error. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Saving every table into a folder of CSV files, and loading such a folder back. */
export class DataTransferService {
  constructor(
    private readonly sources: Record<DataTransferTable, DataTransferSource>,
    private readonly formats: FormatsSource,
    private readonly rules: RulesSource,
    private readonly chooseFolder: ChooseFolder,
    private readonly transact: Transact,
    private readonly takeSnapshot: () => void,
  ) {}

  /**
   * Asks for a folder, then writes one CSV file per table into it: the columns the import of the table reads, rows
   * in the order they were added. Links of fees and of refunds are not written. A file of the same name is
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
   * Asks for a folder, then imports its files, in table order, through the import of each table. Stored rows are
   * kept; duplicates follow the rule of each table. A missing file is skipped; failed rows do not stop the others.
   * Files of links in the folder are ignored, so no fee or refund is linked. `statements.csv` is not read: the
   * transactions it stores have no statement import and no history.
   * @returns the folder and the import result of every table that has a file, `{ opened: false }` when the user
   *   canceled, or an issue when a file cannot be read or the folder has none of the files.
   */
  async importAll(): Promise<Result<ImportAllResult>> {
    const folder = await this.chooseFolder();
    if (folder === null) return { ok: true, data: { opened: false } };
    const read = await this.readFolder(folder);
    if (!read.ok) return read;
    if (
      Object.keys(read.data.tables).length === 0 &&
      read.data.formats === undefined &&
      read.data.rules === undefined
    ) {
      return { ok: false, issues: [{ message: `No data files found in ${folder}` }] };
    }
    return { ok: true, data: { opened: true, path: folder, ...this.importTables(read.data) } };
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
      this.rules.batchDelete({});
      // Reverse order: a table is emptied before the tables it points at.
      for (const table of [...DATA_TRANSFER_TABLES].reverse()) this.sources[table].batchDelete({});
    });
    return { ok: true, data: undefined };
  }

  /** Reads the files of the tables that the folder has; files are written in the default formats, with a byte order mark. */
  private async readFolder(folder: string): Promise<Result<FolderData>> {
    const data: FolderData = { tables: {} };
    /** The rows of a file; null for a file the folder does not have. */
    const read = async (file: string): Promise<Result<string[][] | null>> => {
      try {
        const text = await readFile(path.join(folder, file), 'utf8');
        return { ok: true, data: Papa.parse<string[]>(text.replace(/^\uFEFF/, '').trim()).data };
      } catch (error) {
        if (isMissing(error)) return { ok: true, data: null };
        return { ok: false, issues: [{ message: `Cannot read ${file}: ${messageOf(error)}` }] };
      }
    };
    for (const table of DATA_TRANSFER_TABLES.filter((name) => !EXPORT_ONLY_TABLES.includes(name))) {
      const rows = await read(DATA_TRANSFER_FILES[table]);
      if (!rows.ok) return rows;
      if (rows.data) data.tables[table] = rows.data;
    }
    for (const [key, file] of [
      ['formats', FORMATS_FILE],
      ['rules', RULES_FILE],
    ] as const) {
      try {
        data[key] = await readFile(path.join(folder, file), 'utf8');
      } catch (error) {
        if (!isMissing(error)) return { ok: false, issues: [{ message: `Cannot read ${file}: ${messageOf(error)}` }] };
      }
    }
    return { ok: true, data };
  }

  /**
   * Imports the read files in table order, the rules after the categories, the institutions, and the accounts, and
   * the statement formats after the cards of the accounts.
   */
  private importTables(
    data: FolderData,
  ): Pick<Extract<ImportAllResult, { opened: true }>, 'tables' | 'formats' | 'rules'> {
    const tables: Partial<Record<DataTransferTable, ImportResult>> = {};
    let formats: Extract<ImportAllResult, { opened: true }>['formats'];
    let rules: RulesImportResult | undefined;
    for (const table of DATA_TRANSFER_TABLES) {
      const rows = data.tables[table];
      if (rows) tables[table] = this.sources[table].import(rows, DEFAULT_FORMATS);
      if (table === 'accounts' && data.rules !== undefined) rules = this.rules.importNew(data.rules);
      if (table === 'cards' && data.formats !== undefined) formats = this.formats.importNew(data.formats);
    }
    return { tables, ...(formats ? { formats } : {}), ...(rules ? { rules } : {}) };
  }

  /**
   * Every row of a table with the columns its import reads, oldest first, so an import stores them in this order; a
   * table Import All does not read with every column of its export. The headers are in title case: `Original Amount`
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
