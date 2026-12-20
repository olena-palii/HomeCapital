import type { FilterOptions } from '@db';
import type { ConvertibleRow, Field, FilterDtoOf, Issue } from './core';
import { errorNotWithheld, FEE_RECORD_COLUMNS, linkOf, linkValues } from './fee-links';
import type { FeeLink, FeeLinks, FeeRecord, FeeRecordsSource, FeeRecordTable } from './fee-links';
import { AccountRecordService } from './record-accounts';

type WithheldFeeRow = ConvertibleRow & FeeLink & { account_id: number | null; external: boolean; withheld: boolean };

export abstract class WithheldFeeService<
  TRow extends WithheldFeeRow,
  TInsert,
  TFields extends Record<string, Field>,
> extends AccountRecordService<TRow, TInsert, TFields> {
  protected abstract readonly links: FeeLinks;
  protected abstract readonly withheldByDefault: boolean;

  override list(options: Parameters<AccountRecordService<TRow, TInsert, TFields>['list']>[0] = {}) {
    const result = super.list(options);
    return {
      ...result,
      items: this.links.withRecords(result.items) as ((typeof result.items)[number] & { record: FeeRecord | null })[],
    };
  }

  setRecordsSource(source: FeeRecordsSource): void {
    this.links.setSource(source);
  }

  setRecord(ids: number[], link: { table: FeeRecordTable; id: number } | null): number {
    if (ids.length === 0) return 0;
    const { updated } = this.repository.update(ids, this.linkWrite(link) as unknown as Partial<TInsert>);
    this.followRefunds(updated);
    return updated.length;
  }

  protected linkWrite(link: { table: FeeRecordTable; id: number } | null): Record<string, unknown> {
    return linkValues(link);
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const link = linkOf(row);
    const withheld = (row.withheld ?? this.withheldByDefault) === true;
    const linkedButNotWithheld = link !== null && !withheld;
    const issues = linkedButNotWithheld
      ? [{ field: FEE_RECORD_COLUMNS[link.table], message: errorNotWithheld(this.links.noun) }]
      : [];
    return [...super.rowIssues(row), ...this.links.issues(row), ...issues];
  }

  protected override toRepoFilter(filter: FilterDtoOf<TFields>): FilterOptions<TRow> {
    const { linked } = filter as { linked?: boolean };
    const repo = super.toRepoFilter({ ...filter, linked: undefined });
    const { anyOf } = this.links.conditions(linked, { withheld: true }) as Pick<FilterOptions<TRow>, 'anyOf'>;
    return { ...repo, anyOf: anyOf ? [...(repo.anyOf ?? []), ...anyOf] : repo.anyOf };
  }

  override update(id: number, patch: Parameters<AccountRecordService<TRow, TInsert, TFields>['update']>[1]) {
    const values = patch as Record<string, unknown>;
    const staysExternal = values.external ?? this.get(id)?.external;
    if (staysExternal) return super.update(id, { ...patch, withheld: true });
    const stopsWithholdingWithoutNamingRecord = values.withheld === false && linkOf(values) === null;
    return super.update(id, stopsWithholdingWithoutNamingRecord ? { ...patch, ...linkValues(null) } : patch);
  }

  protected override mirroredFor(refund: Record<string, unknown>): readonly string[] {
    const mirrored = super.mirroredFor(refund);
    const withheldOfItsOwn = refund.external === true;
    return withheldOfItsOwn ? mirrored.filter((key) => key !== 'withheld') : mirrored;
  }

  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    const complete = super.completeRow(row);
    return complete.external === true ? { ...complete, withheld: true } : complete;
  }

  protected override afterWrite(rows: TRow[]): void {
    const externalNotWithheld = rows.filter((row) => row.external && !row.withheld).map((row) => row.id);
    if (externalNotWithheld.length > 0)
      this.repository.update(externalNotWithheld, { withheld: true } as unknown as Partial<TInsert>);
    this.setRecord(
      rows.filter((row) => !row.withheld && !row.external && linkOf(row) !== null).map((row) => row.id),
      null,
    );
    super.afterWrite(rows);
  }
}
