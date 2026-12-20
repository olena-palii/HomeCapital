import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { FilterOptions, InstitutionKind, institutions, Selection, SortSpec } from '@db';
import { EnumField, Field, ForeignIdField, ImportService, StringField, errorMaxLength } from './core';
import type {
  BatchDeleteResult,
  CreateInputOf,
  DeleteResult,
  FieldsOf,
  FilterDtoOf,
  ForeignIdSource,
  Issue,
  Result,
  TableSelection,
} from './core';

const NEVER_MATCHES = undefined;

class InstitutionCodeField extends Field {
  constructor(name: string, maxLength: number) {
    const schema = z.string().max(maxLength, errorMaxLength(name, maxLength));
    const trimmedUpperOrNone = (v: unknown) =>
      typeof v === 'string' ? v.trim().toUpperCase() || undefined : (v ?? undefined);
    super(z.preprocess(trimmedUpperOrNone, schema), z.preprocess(trimmedUpperOrNone, schema.optional()));
  }

  matchKey(value: unknown): unknown {
    const hasCode = typeof value === 'string' && value.trim() !== '';
    return hasCode ? value.trim().toUpperCase() : NEVER_MATCHES;
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}

const fields = {
  name: new StringField('name', 100).unique(),
  code: new InstitutionCodeField('code', 10).nullable().unique(),
  kind: new EnumField<InstitutionKind>('kind', ['bank', 'broker', 'exchange']),
} as const satisfies FieldsOf<InstitutionDto>;

type Fields = typeof fields;

export type InstitutionDto = InferSelectModel<typeof institutions>;
export type InstitutionInsert = InferInsertModel<typeof institutions>;
export type InstitutionField = keyof InstitutionDto;

export const CASH_INSTITUTION_ID = 0;

export const errorImmutableInstitution = 'Cash is an immutable built-in institution';
export const errorBuiltInInstitutionName = 'Cash is a built-in institution name';
export const errorBrokerCode = 'Code is required';

export const errorStepAccount = 'Account must be of the institution, Cash, or a crypto exchange';

const OTHER_SIDE_KINDS: readonly InstitutionKind[] = ['cash', 'exchange'];

export function takesOtherSide(kind: InstitutionKind | undefined): boolean {
  return kind !== undefined && OTHER_SIDE_KINDS.includes(kind);
}

const KIND_KEPT_REASON = {
  bank: (label: string) => `${label} has ATM or banking commissions, so it must stay a bank.`,
  broker: (label: string) => `${label} has dividends, investments, or broker commissions, so it must stay a broker.`,
  exchange: (label: string) => `${label} has crypto investments, so it must stay a crypto exchange.`,
};

export type KeptKind = keyof typeof KIND_KEPT_REASON;

export function errorInstitutionKind(field: string, kind: InstitutionKind): string {
  return `${field} must be a ${kind}`;
}

export const INSTITUTION_LABEL = 'label';

export type LabelledInstitution = InstitutionDto & { label: string };

export function institutionIdField(name: string, institutions: InstitutionService) {
  return new ForeignIdField(name, institutions as ForeignIdSource<LabelledInstitution>, INSTITUTION_LABEL);
}

const IGNORING_CASE_NUMBERS_BY_VALUE = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const IN_USE_MESSAGE = 'Institutions with related records cannot be deleted.';

const IMMUTABLE: Result<never> = { ok: false, issues: [{ message: errorImmutableInstitution }] };
const BUILT_IN_NAME: Result<never> = { ok: false, issues: [{ field: 'name', message: errorBuiltInInstitutionName }] };

export class InstitutionService extends ImportService<InstitutionDto, InstitutionInsert, Fields> {
  protected fields = fields;
  protected searchColumns: InstitutionField[] = ['name', 'code'];
  protected defaultSort: SortSpec<InstitutionDto>[] = [{ column: 'name', order: 'asc' }];
  private readonly recordsSources: { kind: KeptKind; has: (institutionId: number) => boolean }[] = [];

  override create(input: CreateInputOf<Fields>): Result<InstitutionDto> {
    if (this.isCashName(input.name)) return BUILT_IN_NAME;
    return this.withMissingBrokerCodeAmongFieldIssues(super.create(input), input.kind, input.code);
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return row.kind === 'broker' && !row.code ? [{ field: 'code', message: errorBrokerCode }] : [];
  }

  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row.kind === 'broker' ? row : { ...row, code: null };
  }

  override createImported(input: CreateInputOf<Fields> & { [INSTITUTION_LABEL]?: unknown }): Result<InstitutionDto> {
    const { [INSTITUTION_LABEL]: label, ...rest } = input;
    if (label === undefined) return super.createImported(rest);
    if (this.isCashName(label)) return BUILT_IN_NAME;
    return super.createImported({ name: label, kind: 'bank' });
  }

  override labelsBy(key: string): Map<number, string> {
    if (key !== INSTITUTION_LABEL) return super.labelsBy(key);
    return new Map(this.repository.find({}).map((row) => [row.id, row.code ?? row.name]));
  }

  override matchKey(key: string, value: unknown): unknown {
    if (key !== INSTITUTION_LABEL) return super.matchKey(key, value);
    const nameOrLabelItself = this.find(value)?.name ?? value;
    return fields.name.matchKey(nameOrLabelItself);
  }

  find(ref: unknown): InstitutionDto | null {
    if (typeof ref === 'number') return this.get(ref);
    if (typeof ref !== 'string' || !ref.trim()) return null;
    const rows = this.repository.find({});
    const code = fields.code.matchKey(ref);
    const name = fields.name.matchKey(ref);
    return (
      rows.find((row) => fields.code.matchKey(row.code) === code) ??
      rows.find((row) => fields.name.matchKey(row.name) === name) ??
      null
    );
  }

  addRecordsSource(kind: KeptKind, has: (institutionId: number) => boolean): void {
    this.recordsSources.push({ kind, has });
  }

  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<InstitutionDto> {
    if (id === CASH_INSTITUTION_ID) return IMMUTABLE;
    if (this.isCashName(patch.name)) return BUILT_IN_NAME;
    const stored = this.get(id);
    if (
      stored &&
      patch.kind !== undefined &&
      this.matchKey('kind', patch.kind) !== this.matchKey('kind', stored.kind)
    ) {
      const kept = this.recordsSources.find((source) => source.kind === stored.kind && source.has(id));
      if (kept) return { ok: false, issues: [{ message: KIND_KEPT_REASON[kept.kind](stored.code ?? stored.name) }] };
    }
    const broker = this.matchKey('kind', patch.kind ?? stored?.kind) === this.matchKey('kind', 'broker');
    if (stored && !broker) return super.update(id, { ...patch, code: '' });
    return this.withMissingBrokerCodeAmongFieldIssues(
      super.update(id, patch),
      'broker',
      'code' in patch ? patch.code : stored?.code,
    );
  }

  override delete(id: number): Result<DeleteResult> {
    if (id === CASH_INSTITUTION_ID) return IMMUTABLE;
    const result = super.delete(id);
    return result.ok ? result : { ok: false, issues: [{ message: IN_USE_MESSAGE }] };
  }

  override batchDelete(
    selection: TableSelection<FilterDtoOf<Fields>, InstitutionDto>,
  ): Result<BatchDeleteResult<InstitutionDto>> {
    const result = super.batchDelete(selection);
    if (!result.ok) return result;
    return {
      ok: true,
      data: { ...result.data, errors: result.data.errors.map(({ row }) => ({ row, message: IN_USE_MESSAGE })) },
    };
  }

  choices(kinds?: InstitutionKind[]): InstitutionDto[] {
    const others = this.repository.export({
      selection: this.toRepoFilter(kinds ? { kind: kinds } : {}),
      sort: this.toRepoSort(),
    });
    const withCash = kinds === undefined || kinds.includes('cash');
    return withCash ? [this.get(CASH_INSTITUTION_ID) as InstitutionDto, ...others] : others;
  }

  rankSort<T>(sort: SortSpec<T>[], column: keyof T, key: 'name' | typeof INSTITUTION_LABEL): SortSpec<T>[] {
    if (!sort.some((spec) => spec.column === column)) return sort;
    const text = (row: InstitutionDto) => (key === 'name' ? row.name : (row.code ?? row.name));
    const rank = this.repository
      .find({})
      .sort((a, b) => IGNORING_CASE_NUMBERS_BY_VALUE.compare(text(a), text(b)))
      .map((row) => row.id);
    return sort.map((spec) => (spec.column === column ? { ...spec, rank } : spec));
  }

  protected override get batchFields(): string[] {
    return [];
  }

  private withMissingBrokerCodeAmongFieldIssues<T>(result: Result<T>, kind: unknown, code: unknown): Result<T> {
    if (result.ok || !result.issues.some((issue) => issue.field)) return result;
    if (result.issues.some((issue) => issue.field === 'code')) return result;
    const broker = this.matchKey('kind', kind) === this.matchKey('kind', 'broker');
    const blank = typeof code !== 'string' || !code.trim();
    if (!broker || !blank) return result;
    return { ok: false, issues: [...result.issues, { field: 'code', message: errorBrokerCode }] };
  }

  private isCashName(name: unknown): boolean {
    if (typeof name !== 'string') return false;
    const cash = this.get(CASH_INSTITUTION_ID) as InstitutionDto;
    return this.matchKey('name', name) === this.matchKey('name', cash.name);
  }

  idsMatching(term: string): number[] {
    return this.repository
      .export({ selection: { search: { columns: ['name'], term } }, sort: [] })
      .map((institution) => institution.id);
  }

  protected override toRepoFilter(filter: FilterDtoOf<Fields>): FilterOptions<InstitutionDto> {
    return { ...super.toRepoFilter(filter), excludeIds: [CASH_INSTITUTION_ID] };
  }

  protected override toRepoSelection(
    selection: TableSelection<FilterDtoOf<Fields>, InstitutionDto>,
  ): Selection<InstitutionDto> {
    const repo = super.toRepoSelection(selection);
    if (Array.isArray(repo)) return repo.filter((id) => id !== CASH_INSTITUTION_ID);
    return { ...repo, excludeIds: [...(repo.excludeIds ?? []), CASH_INSTITUTION_ID] };
  }
}
