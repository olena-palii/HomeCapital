import { z } from 'zod';
import type { ColumnConditions } from '@db';
import { errorFormat, errorNotFound, Field } from './core';
import type { Issue } from './core';

/** The column of a commission or a tax that points at a record of each table a fee goes with. */
export const FEE_RECORD_COLUMNS = {
  incomes: 'income_id',
  transfers: 'transfer_id',
  investments: 'investment_id',
  dividends: 'dividend_id',
} as const;

/** A table whose records commissions and taxes are charged on. */
export type FeeRecordTable = keyof typeof FEE_RECORD_COLUMNS;
export const FEE_RECORD_TABLES = Object.keys(FEE_RECORD_COLUMNS) as FeeRecordTable[];

type FeeRecordColumn = (typeof FEE_RECORD_COLUMNS)[FeeRecordTable];

/** The record of a commission or a tax: at most one of the four is set. */
export type FeeLink = Record<FeeRecordColumn, number | null>;

/** A record a fee points at, as a listed fee carries it. */
export type FeeRecord = {
  table: FeeRecordTable;
  id: number;
  /** What names the record: the category of an income, the stock and the operation of an investment, the stock of a dividend, the accounts of a transfer. */
  label: string;
  /** One for an income, an investment, and a dividend; one per side of a transfer, sent first. */
  parts: { date: string; amount: number; currency: string }[];
};

/** What a fee service asks about the records of the four tables; `FeeService` is the one. */
export interface FeeRecordsSource {
  /** Whether the table has a record of this id. */
  has(table: FeeRecordTable, id: number): boolean;
  /** The records of these ids, by id; an id of no record is left out. */
  recordsOf(table: FeeRecordTable, ids: number[]): Map<number, FeeRecord>;
}

/**
 * The id of the record a fee was charged on, or none. It is set through create, update, and `FeeService`; a file
 * never has it.
 */
export class RecordIdField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: number[];
  override isImported = false;

  /** @param name - field name used in error messages. */
  constructor(name: string) {
    const schema = z
      .number({ error: (i) => errorFormat(name, i.input, 'id') })
      .int({ error: (i) => errorFormat(name, i.input, 'id') });
    const read = (value: unknown): unknown => value ?? undefined;
    super(z.preprocess(read, schema), z.preprocess(read, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }

  toRepoOneOf(input: number[] | undefined): number[] | undefined {
    return input && input.length > 0 ? input : undefined;
  }
}

/** Type-only: the list filter `linked`, which the fields do not hold; see `FeeLinks.conditions`. */
export abstract class LinkedFilter extends Field {
  declare readonly filterInput: boolean;
}

/** The four fields of a fee that point at its record. */
export function feeRecordFields() {
  return {
    income_id: new RecordIdField('income').nullable(),
    transfer_id: new RecordIdField('transfer').nullable(),
    investment_id: new RecordIdField('investment').nullable(),
    dividend_id: new RecordIdField('dividend').nullable(),
  };
}

/**
 * The record a fee points at.
 * @param row - a commission or a tax, or values of one.
 * @returns the table and the id of the first of the four that is set; null when none is.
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
 * @returns the four ids.
 */
export function linkValues(link: { table: FeeRecordTable; id: number } | null): FeeLink {
  const values = Object.fromEntries(FEE_RECORD_TABLES.map((table) => [FEE_RECORD_COLUMNS[table], null]));
  return (link ? { ...values, [FEE_RECORD_COLUMNS[link.table]]: link.id } : values) as FeeLink;
}

/** The rules, the filter, and the listed record of the link of a fee, for the service of commissions or of taxes. */
export class FeeLinks {
  private source: FeeRecordsSource | undefined;

  /** @param noun - how messages name a fee of the service: `commission` or `tax`. */
  constructor(private readonly noun: string) {}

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
   * The conditions of the `linked` filter.
   * @param linked - true for the fees with a record, false for those without one; undefined for every fee.
   * @returns the conditions to add to a repository filter.
   */
  conditions(linked: boolean | undefined): Pick<ColumnConditions<FeeLink>, 'filter'> & {
    anyOf?: ColumnConditions<FeeLink>[][];
  } {
    if (linked === undefined) return {};
    if (!linked) return { filter: linkValues(null) };
    return { anyOf: [FEE_RECORD_TABLES.map((table) => ({ notNull: [FEE_RECORD_COLUMNS[table]] }))] };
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
