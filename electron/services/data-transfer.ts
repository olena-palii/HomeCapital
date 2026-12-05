import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Papa from 'papaparse';
import { DEFAULT_FORMATS } from './core';
import type { ImportOptions, ImportResult, Result, ServiceDescription, Transact } from './core';
import type { FeeKind } from './fees';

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

/** File of each table inside the folder. */
export const DATA_TRANSFER_FILES: Record<DataTransferTable, string> = {
  rates: 'rates.csv',
  categories: 'categories.csv',
  incomeCategories: 'income-categories.csv',
  cryptoCurrencies: 'crypto-currencies.csv',
  institutions: 'institutions.csv',
  accounts: 'accounts.csv',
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

/** A file of links inside the folder: the links of a kind of fee, or the links of the refunds of every table. */
export type DataTransferLink = FeeKind | 'refunds';

/**
 * The files of links inside the folder, by row numbers: which record each fee was charged on, and which record each
 * refund gives back.
 */
export const DATA_TRANSFER_LINK_FILES: Record<DataTransferLink, string> = {
  commissions: 'refs_commissions.csv',
  taxes: 'refs_taxes.csv',
  refunds: 'refs_refunds.csv',
};

const LINK_KINDS: FeeKind[] = ['commissions', 'taxes'];
const LINK_FILES = Object.keys(DATA_TRANSFER_LINK_FILES) as DataTransferLink[];

/** How many links of fees an import made, and how many it could not make. */
export type LinkCounts = { linked: number; failed: number };

/** What the transfer needs from the service of the fees: their links as a file and back. */
export interface DataTransferLinks {
  exportLinks(kind: FeeKind): string[][];
  importLinks(kind: FeeKind, data: string[][], ids: Partial<Record<string, (number | null)[]>>): LinkCounts;
}

/** What the transfer needs from the service of the refunds: their links as a file and back. */
export interface DataTransferRefunds {
  exportLinks(): string[][];
  importLinks(data: string[][], ids: Partial<Record<string, (number | null)[]>>): LinkCounts;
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
  { saved: false } | { saved: true; path: string; rows: Partial<Record<DataTransferTable, number>> };

/** The folder read and the import result of every table that has a file, or that the user canceled. */
export type ImportAllResult =
  | { opened: false }
  | {
      opened: true;
      path: string;
      tables: Partial<Record<DataTransferTable, ImportResult>>;
      /** The links of the fees and of the refunds, for each link file the folder has. */
      links: Partial<Record<DataTransferLink, LinkCounts>>;
    };

/** Rows of the files found in a folder, header first: those of the tables, and those of the links. */
type FolderData = {
  tables: Partial<Record<DataTransferTable, string[][]>>;
  links: Partial<Record<DataTransferLink, string[][]>>;
};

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
    private readonly links: DataTransferLinks,
    private readonly refunds: DataTransferRefunds,
    private readonly chooseFolder: ChooseFolder,
    private readonly transact: Transact,
  ) {}

  /**
   * Asks for a folder, then writes one CSV file per table into it: the columns the import of the table reads, rows
   * in the order they were added, then the files of the links of fees and of refunds. A file of the same name is overwritten;
   * other files are left alone.
   * @returns the folder and the number of rows per table, `{ saved: false }` when the user canceled, or an issue
   *   that names the file that could not be written.
   */
  async exportAll(): Promise<Result<ExportAllResult>> {
    const folder = await this.chooseFolder();
    if (folder === null) return { ok: true, data: { saved: false } };
    const rows: Partial<Record<DataTransferTable, number>> = {};
    const write = async (file: string, data: string[][]): Promise<Result<null>> => {
      try {
        // The byte order mark tells Excel the file is UTF-8, as in `FileService.saveCsv`.
        await writeFile(path.join(folder, file), `\uFEFF${Papa.unparse(data)}`, 'utf8');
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
    for (const kind of LINK_KINDS) {
      const written = await write(DATA_TRANSFER_LINK_FILES[kind], this.links.exportLinks(kind));
      if (!written.ok) return written;
    }
    const written = await write(DATA_TRANSFER_LINK_FILES.refunds, this.refunds.exportLinks());
    if (!written.ok) return written;
    return { ok: true, data: { saved: true, path: folder, rows } };
  }

  /**
   * Asks for a folder, then imports its files, in table order, through the import of each table, then links the
   * fees by the link files. Stored rows are kept; duplicates follow the rule of each table. A missing file is
   * skipped; failed rows do not stop the others.
   * @returns the folder and the import result of every table that has a file, `{ opened: false }` when the user
   *   canceled, or an issue when a file cannot be read or the folder has none of the files.
   */
  async importAll(): Promise<Result<ImportAllResult>> {
    const folder = await this.chooseFolder();
    if (folder === null) return { ok: true, data: { opened: false } };
    const read = await this.readFolder(folder);
    if (!read.ok) return read;
    if (Object.keys(read.data.tables).length === 0) {
      return { ok: false, issues: [{ message: `No data files found in ${folder}` }] };
    }
    return { ok: true, data: { opened: true, path: folder, ...this.importTables(read.data) } };
  }

  /**
   * Asks for a folder, deletes the stored rows, then imports the folder as `importAll` does. Rates are deleted only
   * when the folder has their file; built-in rows stay. The files are read first, and the delete and the import are
   * one transaction, so a folder that cannot be read deletes nothing. A folder with none of the files only deletes.
   * @returns the same as `importAll`.
   */
  async replaceAll(): Promise<Result<ImportAllResult>> {
    const folder = await this.chooseFolder();
    if (folder === null) return { ok: true, data: { opened: false } };
    const read = await this.readFolder(folder);
    if (!read.ok) return read;
    const imported = this.transact(() => {
      // Reverse order: a table is emptied before the tables it points at.
      for (const table of [...DATA_TRANSFER_TABLES].reverse()) {
        if (table !== 'rates' || read.data.tables.rates) this.sources[table].batchDelete({});
      }
      return this.importTables(read.data);
    });
    return { ok: true, data: { opened: true, path: folder, ...imported } };
  }

  /** Reads the files of the tables that the folder has; files are written in the default formats, with a byte order mark. */
  private async readFolder(folder: string): Promise<Result<FolderData>> {
    const data: FolderData = { tables: {}, links: {} };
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
    for (const table of DATA_TRANSFER_TABLES) {
      const rows = await read(DATA_TRANSFER_FILES[table]);
      if (!rows.ok) return rows;
      if (rows.data) data.tables[table] = rows.data;
    }
    for (const kind of LINK_FILES) {
      const rows = await read(DATA_TRANSFER_LINK_FILES[kind]);
      if (!rows.ok) return rows;
      if (rows.data) data.links[kind] = rows.data;
    }
    return { ok: true, data };
  }

  /**
   * Imports the read files in table order, then links the fees and the refunds by what each row of the files was
   * stored as. The fees first: a linked refund of a fee is charged on the record of its original.
   */
  private importTables(data: FolderData): {
    tables: Partial<Record<DataTransferTable, ImportResult>>;
    links: Partial<Record<DataTransferLink, LinkCounts>>;
  } {
    const tables: Partial<Record<DataTransferTable, ImportResult>> = {};
    const ids: Partial<Record<string, (number | null)[]>> = {};
    for (const table of DATA_TRANSFER_TABLES) {
      const rows = data.tables[table];
      if (!rows) continue;
      const { ids: stored, ...result } = this.sources[table].import(rows, { ...DEFAULT_FORMATS, rowIds: true });
      tables[table] = result;
      ids[table] = stored;
    }
    const links: Partial<Record<DataTransferLink, LinkCounts>> = {};
    for (const kind of LINK_KINDS) {
      const rows = data.links[kind];
      if (rows) links[kind] = this.links.importLinks(kind, rows, ids);
    }
    if (data.links.refunds) links.refunds = this.refunds.importLinks(data.links.refunds, ids);
    return { tables, links };
  }

  /** Every row of a table with the columns its import reads, oldest first, so an import stores them in this order. */
  private exportTable(table: DataTransferTable): Result<string[][]> {
    const source = this.sources[table];
    const { exportColumns, importFields } = source.describe();
    const readable = new Set([...importFields.required, ...importFields.optional]);
    return source.export(
      { sortBy: 'id', sortOrder: 'asc' },
      exportColumns.filter((column) => readable.has(column)),
    );
  }
}
