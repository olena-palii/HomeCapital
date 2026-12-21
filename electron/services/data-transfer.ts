import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import Papa from 'papaparse';
import type { Result, ServiceDescription, Transact } from './core';
import { UTF8_BOM_FOR_EXCEL } from './files';

export type ChooseFolder = () => Promise<string | null>;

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

const TABLES_WRITTEN_WITH_EVERY_COLUMN: readonly DataTransferTable[] = ['statements'];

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

export const FORMATS_FILE = 'statement_formats.json';

export interface FormatsSource {
  toFile(): string;
  batchDelete(selection: object): Result<unknown>;
}

export const RULES_FILE = 'rules.json';

export interface RulesSource {
  toFile(): string;
  batchDelete(selection: object): Result<unknown>;
  resetBuiltIn(): void;
}

export interface DataTransferSource {
  describe(): ServiceDescription;
  export(selection: object, columns: string[]): Result<string[][]>;
  batchDelete(selection: object): Result<unknown>;
}

export type ExportAllResult =
  | { saved: false }
  | {
      saved: true;
      path: string;
      rows: Partial<Record<DataTransferTable, number>>;
      formats: number;
      rules: number;
    };

function titleCase(column: string): string {
  return column
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class DataTransferService {
  constructor(
    private readonly sources: Record<DataTransferTable, DataTransferSource>,
    private readonly formats: FormatsSource,
    private readonly rules: RulesSource,
    private readonly approvals: { removeAll(): void },
    private readonly versions: { removeAll(): void },
    private readonly chooseFolder: ChooseFolder,
    private readonly transact: Transact,
    private readonly takeSnapshot: () => void,
    private readonly bankConnections: { removeAll(): void },
  ) {}

  async exportAll(): Promise<Result<ExportAllResult>> {
    const folder = await this.chooseFolder();
    if (folder === null) return { ok: true, data: { saved: false } };
    const rows: Partial<Record<DataTransferTable, number>> = {};
    const write = async (file: string, data: string[][] | string): Promise<Result<null>> => {
      try {
        const text = typeof data === 'string' ? data : `${UTF8_BOM_FOR_EXCEL}${Papa.unparse(data)}`;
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

  removeAll(): Result<void> {
    try {
      this.takeSnapshot();
    } catch (error) {
      return { ok: false, issues: [{ message: `The snapshot failed: ${messageOf(error)}` }] };
    }
    this.transact(() => {
      this.bankConnections.removeAll();
      this.deleteFormatsAndRulesBeforeTheTablesTheyPointAt();
      const pointingTablesFirst = [...DATA_TRANSFER_TABLES].reverse();
      for (const table of pointingTablesFirst) this.sources[table].batchDelete({});
    });
    return { ok: true, data: undefined };
  }

  private deleteFormatsAndRulesBeforeTheTablesTheyPointAt(): void {
    this.formats.batchDelete({});
    this.approvals.removeAll();
    this.versions.removeAll();
    this.rules.batchDelete({});
    this.rules.resetBuiltIn();
  }

  private exportTable(table: DataTransferTable): Result<string[][]> {
    const source = this.sources[table];
    const { exportColumns, importFields } = source.describe();
    const readable = new Set([...importFields.required, ...importFields.optional]);
    const exported = source.export(
      { sortBy: 'id', sortOrder: 'asc' },
      TABLES_WRITTEN_WITH_EVERY_COLUMN.includes(table)
        ? exportColumns
        : exportColumns.filter((column) => readable.has(column)),
    );
    if (!exported.ok) return exported;
    const [header, ...rows] = exported.data;
    return { ok: true, data: [header.map(titleCase), ...rows] };
  }
}
