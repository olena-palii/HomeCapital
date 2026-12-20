import type { TaxBase } from '@db';
import { errorNotFound, RecordIdField, refundLinkConditions } from './core';
import type { LinkedFilter } from './core';

export type { LinkedFilter };
import type { Issue } from './core';

export const errorNotWithheld = (noun: string) => `Only a withholding ${noun} is linked to a record`;

export const FEE_RECORD_COLUMNS = {
  incomes: 'income_id',
  transfers: 'transfer_id',
  investments: 'investment_id',
  crypto_investments: 'crypto_investment_id',
  dividends: 'dividend_id',
} as const;

export type FeeRecordTable = keyof typeof FEE_RECORD_COLUMNS;
export const FEE_RECORD_TABLES = Object.keys(FEE_RECORD_COLUMNS) as FeeRecordTable[];

type FeeRecordColumn = (typeof FEE_RECORD_COLUMNS)[FeeRecordTable];

const FEE_RECORD_BASES: Partial<Record<FeeRecordTable, TaxBase>> = {
  incomes: 'incomes',
  dividends: 'dividends',
  investments: 'investments',
  crypto_investments: 'investments',
};

export function recordBaseOf(row: Partial<FeeLink>): TaxBase | null {
  const link = linkOf(row);
  return (link && FEE_RECORD_BASES[link.table]) ?? null;
}

export const FEE_COLUMNS = Object.values(FEE_RECORD_COLUMNS);

export type FeeLink = Record<FeeRecordColumn, number | null>;

export type FeeRecord = {
  table: FeeRecordTable;
  id: number;
  label: string;
  parts: { date: string; amount: number; currency: string }[];
  description?: string;
};

export interface FeeRecordsSource {
  has(table: FeeRecordTable, id: number): boolean;
  recordsOf(table: FeeRecordTable, ids: number[]): Map<number, FeeRecord>;
}

export function feeRecordFields() {
  return {
    income_id: new RecordIdField('income').nullable(),
    transfer_id: new RecordIdField('transfer').nullable(),
    investment_id: new RecordIdField('investment').nullable(),
    crypto_investment_id: new RecordIdField('crypto_investment').nullable(),
    dividend_id: new RecordIdField('dividend').nullable(),
  };
}

export function linkOf(row: Partial<FeeLink>): { table: FeeRecordTable; id: number } | null {
  for (const table of FEE_RECORD_TABLES) {
    const id = row[FEE_RECORD_COLUMNS[table]];
    if (typeof id === 'number') return { table, id };
  }
  return null;
}

export function linkValues(link: { table: FeeRecordTable; id: number } | null): FeeLink {
  const values = Object.fromEntries(FEE_RECORD_TABLES.map((table) => [FEE_RECORD_COLUMNS[table], null]));
  return (link ? { ...values, [FEE_RECORD_COLUMNS[link.table]]: link.id } : values) as FeeLink;
}

export class FeeLinks {
  private source: FeeRecordsSource | undefined;

  constructor(readonly noun: string) {}

  setSource(source: FeeRecordsSource): void {
    this.source = source;
  }

  issues(row: Record<string, unknown>): Issue[] {
    const linkedTables = FEE_RECORD_TABLES.filter((table) => typeof row[FEE_RECORD_COLUMNS[table]] === 'number');
    const article = /^[aeiou]/.test(this.noun) ? 'An' : 'A';
    if (linkedTables.length > 1)
      return [
        { field: FEE_RECORD_COLUMNS[linkedTables[1]], message: `${article} ${this.noun} is linked to one record` },
      ];
    return linkedTables.flatMap((table) => {
      const id = row[FEE_RECORD_COLUMNS[table]] as number;
      return this.source && !this.source.has(table, id)
        ? [{ field: FEE_RECORD_COLUMNS[table], message: errorNotFound(id) }]
        : [];
    });
  }

  conditions(linked: boolean | undefined, takesRecordWhen: Record<string, unknown> = {}): { anyOf?: object[][] } {
    if (linked === undefined) return {};
    const notRefund = { ranges: [{ column: 'original_amount', gte: 0 }] };
    if (!linked)
      return {
        anyOf: [[refundLinkConditions(false), { ...notRefund, filter: { ...linkValues(null), ...takesRecordWhen } }]],
      };
    const withRecord = FEE_RECORD_TABLES.map((table) => ({
      ...notRefund,
      filter: takesRecordWhen,
      notNull: [FEE_RECORD_COLUMNS[table]],
    }));
    return { anyOf: [[refundLinkConditions(true), ...withRecord]] };
  }

  withRecords<R extends FeeLink>(rows: R[]): (R & { record: FeeRecord | null })[] {
    const links = rows.map((row) => linkOf(row));
    const found = new Map<FeeRecordTable, Map<number, FeeRecord>>();
    for (const table of FEE_RECORD_TABLES) {
      const ids = links.flatMap((link) => (link?.table === table ? [link.id] : []));
      if (ids.length > 0 && this.source) found.set(table, this.source.recordsOf(table, ids));
    }
    return rows.map((row, index) => {
      const link = links[index];
      return { ...row, record: (link && found.get(link.table)?.get(link.id)) ?? null };
    });
  }
}
