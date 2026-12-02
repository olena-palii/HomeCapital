import type { FilterOptions } from '@db';
import type { ConvertibleRow, Field, FilterDtoOf, Issue } from './core';
import { errorNotWithheld, FEE_RECORD_COLUMNS, linkOf, linkValues } from './fee-links';
import type { FeeLink, FeeLinks, FeeRecord, FeeRecordsSource, FeeRecordTable } from './fee-links';
import { AccountRecordService } from './record-accounts';

/** A stored fee: a convertible row with an optional account, External or not, withheld or not, and its record. */
type WithheldFeeRow = ConvertibleRow & FeeLink & { account_id: number | null; external: boolean; withheld: boolean };

/**
 * Service of a fee, a commission or a tax, that may be withheld from a payment as it was made. Only a fee that was
 * withheld is linked to the record of that payment.
 */
export abstract class WithheldFeeService<
  TRow extends WithheldFeeRow,
  TInsert,
  TFields extends Record<string, Field>,
> extends AccountRecordService<TRow, TInsert, TFields> {
  /** The link of a fee to its record. */
  protected abstract readonly links: FeeLinks;
  /** Whether a fee that does not say so was withheld. */
  protected abstract readonly withheldByDefault: boolean;

  /**
   * Lists fees; every row also has the record it is charged on.
   * @param options - the options of the list.
   * @returns the page of fees, each with its record or null.
   */
  override list(options: Parameters<AccountRecordService<TRow, TInsert, TFields>['list']>[0] = {}) {
    const result = super.list(options);
    return {
      ...result,
      items: this.links.withRecords(result.items) as ((typeof result.items)[number] & { record: FeeRecord | null })[],
    };
  }

  /** Registers what knows the records a fee is charged on. */
  setRecordsSource(source: FeeRecordsSource): void {
    this.links.setSource(source);
  }

  /**
   * Points fees at one record, or at none, and changes nothing else of them.
   * @param ids - ids of the fees.
   * @param link - the table and the id of the record; null for no record.
   * @returns how many fees were written.
   */
  setRecord(ids: number[], link: { table: FeeRecordTable; id: number } | null): number {
    if (ids.length === 0) return 0;
    const { updated } = this.repository.update(ids, this.linkWrite(link) as unknown as Partial<TInsert>);
    // The refunds of these fees are charged on the record of their original.
    this.followRefunds(updated);
    return updated.length;
  }

  /**
   * The values `setRecord` writes, in one write. Default: the link alone.
   * @param link - the table and the id of the record; null for no record.
   */
  protected linkWrite(link: { table: FeeRecordTable; id: number } | null): Record<string, unknown> {
    return linkValues(link);
  }

  /** The record of a fee is one stored record, and only a fee that was withheld has one. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const link = linkOf(row);
    const withheld = (row.withheld ?? this.withheldByDefault) === true;
    const issues =
      link && !withheld ? [{ field: FEE_RECORD_COLUMNS[link.table], message: errorNotWithheld(this.links.noun) }] : [];
    return [...super.rowIssues(row), ...this.links.issues(row), ...issues];
  }

  /** With `linked`, the fees with the link they are expected to have, or without it; only a fee withheld has a record. */
  protected override toRepoFilter(filter: FilterDtoOf<TFields>): FilterOptions<TRow> {
    const { linked } = filter as { linked?: boolean };
    const repo = super.toRepoFilter({ ...filter, linked: undefined });
    const { anyOf } = this.links.conditions(linked, { withheld: true }) as Pick<FilterOptions<TRow>, 'anyOf'>;
    return { ...repo, anyOf: anyOf ? [...(repo.anyOf ?? []), ...anyOf] : repo.anyOf };
  }

  /**
   * A fee that stops being withheld loses its record, and an External fee never stops being withheld. A patch that
   * also names a record says two things at once, and is left to be rejected.
   * @param id - fee id.
   * @param patch - partial fee values.
   * @returns the updated fee, or the issues.
   */
  override update(id: number, patch: Parameters<AccountRecordService<TRow, TInsert, TFields>['update']>[1]) {
    const values = patch as Record<string, unknown>;
    // An External fee is always withheld, whatever the patch says.
    if (values.external ?? this.get(id)?.external) return super.update(id, { ...patch, withheld: true });
    const unlinks = values.withheld === false && linkOf(values) === null;
    return super.update(id, unlinks ? { ...patch, ...linkValues(null) } : patch);
  }

  /** An External refund is withheld of its own: it does not take that from the fee it gives back. */
  protected override mirroredFor(refund: Record<string, unknown>): readonly string[] {
    const mirrored = super.mirroredFor(refund);
    return refund.external === true ? mirrored.filter((key) => key !== 'withheld') : mirrored;
  }

  /**
   * An External fee is always withheld.
   * @param row - parsed fee values.
   * @returns the row, with `withheld` true for an External fee.
   */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    const complete = super.completeRow(row);
    return complete.external === true ? { ...complete, withheld: true } : complete;
  }

  /**
   * Makes the External fees a bulk update left otherwise withheld again, and unlinks the fees it left with a record
   * and without being withheld.
   * @param rows - the written rows.
   */
  protected override afterWrite(rows: TRow[]): void {
    // A bulk update does not make an External fee anything but withheld.
    const external = rows.filter((row) => row.external && !row.withheld).map((row) => row.id);
    if (external.length > 0) this.repository.update(external, { withheld: true } as unknown as Partial<TInsert>);
    this.setRecord(
      rows.filter((row) => !row.withheld && !row.external && linkOf(row) !== null).map((row) => row.id),
      null,
    );
    super.afterWrite(rows);
  }
}
