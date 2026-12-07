import type { TaxBase } from '@db';
import { errorNotFound, RecordIdField, refundLinkConditions } from './core';
import type { LinkedFilter } from './core';

export type { LinkedFilter };
import type { Issue } from './core';

/**
 * Why a fee that was not withheld from a payment takes no record.
 * @param noun - `commission` or `tax`.
 */
export const errorNotWithheld = (noun: string) => `Only a withholding ${noun} is linked to a record`;

/** The column of a commission or a tax that points at a record of each table a fee goes with. */
export const FEE_RECORD_COLUMNS = {
  incomes: 'income_id',
  transfers: 'transfer_id',
  investments: 'investment_id',
  crypto_investments: 'crypto_investment_id',
  dividends: 'dividend_id',
} as const;

/** A table whose records commissions and taxes are charged on. */
export type FeeRecordTable = keyof typeof FEE_RECORD_COLUMNS;
export const FEE_RECORD_TABLES = Object.keys(FEE_RECORD_COLUMNS) as FeeRecordTable[];

type FeeRecordColumn = (typeof FEE_RECORD_COLUMNS)[FeeRecordTable];

/** The base a tax linked to a record of each table takes from it; a tax linked to a transfer keeps its own. */
const FEE_RECORD_BASES: Partial<Record<FeeRecordTable, TaxBase>> = {
  incomes: 'incomes',
  dividends: 'dividends',
  investments: 'investments',
  crypto_investments: 'investments',
};

/**
 * The base a tax takes from the record it is linked to.
 * @param row - a tax, or values of one.
 * @returns the base of its record; null for a tax without a record or with one that gives none.
 */
export function recordBaseOf(row: Partial<FeeLink>): TaxBase | null {
  const link = linkOf(row);
  return (link && FEE_RECORD_BASES[link.table]) ?? null;
}

/** The five columns of a fee that point at its record. */
export const FEE_COLUMNS = Object.values(FEE_RECORD_COLUMNS);

/** The record of a commission or a tax: at most one of the five is set. */
export type FeeLink = Record<FeeRecordColumn, number | null>;

/** A record a fee points at, as a listed fee carries it. */
export type FeeRecord = {
  table: FeeRecordTable;
  id: number;
  /** What names the record: the category of an income, the stock or the crypto currency and the operation of an investment or a crypto investment, the stock of a dividend, the accounts of a transfer. */
  label: string;
  /** One for an income, an investment, a crypto investment, and a dividend; one per side of a transfer, sent first. */
  parts: { date: string; amount: number; currency: string }[];
  /** The description of the record, of both sides of a transfer; left out by a record without one. */
  description?: string;
};

/** What a fee service asks about the records of the five tables; `FeeService` is the one. */
export interface FeeRecordsSource {
  /** Whether the table has a record of this id. */
  has(table: FeeRecordTable, id: number): boolean;
  /** The records of these ids, by id; an id of no record is left out. */
  recordsOf(table: FeeRecordTable, ids: number[]): Map<number, FeeRecord>;
}

/** The five fields of a fee that point at its record. */
export function feeRecordFields() {
  return {
    income_id: new RecordIdField('income').nullable(),
    transfer_id: new RecordIdField('transfer').nullable(),
    investment_id: new RecordIdField('investment').nullable(),
    crypto_investment_id: new RecordIdField('crypto_investment').nullable(),
    dividend_id: new RecordIdField('dividend').nullable(),
  };
}

/**
 * The record a fee points at.
 * @param row - a commission or a tax, or values of one.
 * @returns the table and the id of the first of the five that is set; null when none is.
 */
export function linkOf(row: Partial<FeeLink>): { table: FeeRecordTable; id: number } | null {
  for (const table of FEE_RECORD_TABLES) {
    const id = row[FEE_RECORD_COLUMNS[table]];
    if (typeof id === 'number') return { table, id };
  }
  return null;
}

/**
 * The values that make a fee point at one record and at no other.
 * @param link - the table and the id of the record; null for no record.
 * @returns the five ids.
 */
export function linkValues(link: { table: FeeRecordTable; id: number } | null): FeeLink {
  const values = Object.fromEntries(FEE_RECORD_TABLES.map((table) => [FEE_RECORD_COLUMNS[table], null]));
  return (link ? { ...values, [FEE_RECORD_COLUMNS[link.table]]: link.id } : values) as FeeLink;
}

/** The rules, the filter, and the listed record of the link of a fee, for the service of commissions or of taxes. */
export class FeeLinks {
  private source: FeeRecordsSource | undefined;

  /** @param noun - how messages name a fee of the service: `commission` or `tax`. */
  constructor(readonly noun: string) {}

  /** Registers what knows the records; until then no id is checked and no listed row has a record. */
  setSource(source: FeeRecordsSource): void {
    this.source = source;
  }

  /**
   * Checks the record of a fee: one at most, and a stored one.
   * @param row - parsed values of a fee, merged with the stored row on an update.
   * @returns the issues, each under the id it is about.
   */
  issues(row: Record<string, unknown>): Issue[] {
    const set = FEE_RECORD_TABLES.filter((table) => typeof row[FEE_RECORD_COLUMNS[table]] === 'number');
    const article = /^[aeiou]/.test(this.noun) ? 'An' : 'A';
    if (set.length > 1)
      return [{ field: FEE_RECORD_COLUMNS[set[1]], message: `${article} ${this.noun} is linked to one record` }];
    return set.flatMap((table) => {
      const id = row[FEE_RECORD_COLUMNS[table]] as number;
      return this.source && !this.source.has(table, id)
        ? [{ field: FEE_RECORD_COLUMNS[table], message: errorNotFound(id) }]
        : [];
    });
  }

  /**
   * The conditions of the `linked` filter. A fee has the link it is expected to have: a refund its original, any
   * other fee the record it was charged on.
   * @param linked - true for the fees with their link, false for those without it; undefined for every fee.
   * @param charged - what a fee that is not a refund also has to be to take a record: a withholding tax.
   * @returns the group of alternatives to add to a repository filter; none for every fee.
   */
  conditions(linked: boolean | undefined, charged: Record<string, unknown> = {}): { anyOf?: object[][] } {
    if (linked === undefined) return {};
    const fee = { ranges: [{ column: 'original_amount', gte: 0 }] };
    if (!linked)
      return { anyOf: [[refundLinkConditions(false), { ...fee, filter: { ...linkValues(null), ...charged } }]] };
    const withRecord = FEE_RECORD_TABLES.map((table) => ({
      ...fee,
      filter: charged,
      notNull: [FEE_RECORD_COLUMNS[table]],
    }));
    return { anyOf: [[refundLinkConditions(true), ...withRecord]] };
  }

  /**
   * Adds to every fee the record it points at.
   * @param rows - listed fees.
   * @returns the rows with `record`; null for a fee without one.
   */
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
