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

/**
 * Code of a broker: optional, trimmed, and stored in capitals; two codes are the same ignoring case.
 * Sorts as stored.
 */
class InstitutionCodeField extends Field {
  /**
   * @param name - field name used in error messages.
   * @param maxLength - longest allowed code.
   */
  constructor(name: string, maxLength: number) {
    const schema = z.string().max(maxLength, errorMaxLength(name, maxLength));
    const upper = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase() || undefined : (v ?? undefined));
    super(z.preprocess(upper, schema), z.preprocess(upper, schema.optional()));
  }

  /** A code in capitals; none for a missing code, so institutions without a code never match. */
  matchKey(value: unknown): unknown {
    return typeof value === 'string' && value.trim() ? value.trim().toUpperCase() : undefined;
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

/** Id of the built-in Cash: money held outside any bank or broker. */
export const CASH_INSTITUTION_ID = 0;

export const errorImmutableInstitution = 'Cash is an immutable built-in institution';
export const errorBuiltInInstitutionName = 'Cash is a built-in institution name';
export const errorBrokerCode = 'Code is required';

export const errorStepAccount = 'Account must be of the institution, Cash, or a crypto exchange';

/**
 * The kinds of the institutions an other side may be on: an account of another institution that a step of a format
 * sets. A bank or a broker is never one, as its own statement holds its side of a transfer.
 */
const OTHER_SIDE_KINDS: readonly InstitutionKind[] = ['cash', 'exchange'];

/**
 * Whether an account of another institution may hold the other side of the rows of a statement.
 * @param kind - the kind of the institution of the account.
 */
export function takesOtherSide(kind: InstitutionKind | undefined): boolean {
  return kind !== undefined && OTHER_SIDE_KINDS.includes(kind);
}

/** Why an institution that records need as its kind keeps it, by that kind. */
const KIND_KEPT = {
  bank: (label: string) => `${label} has ATM or banking commissions, so it must stay a bank.`,
  broker: (label: string) => `${label} has dividends, investments, or broker commissions, so it must stay a broker.`,
  exchange: (label: string) => `${label} has crypto investments, so it must stay a crypto exchange.`,
};

/** A kind that records can need their institution to keep. */
export type KeptKind = keyof typeof KIND_KEPT;

/**
 * Why a record cannot point at an institution of another kind.
 * @param field - what the record calls the institution: "Broker".
 * @param kind - the kind the record needs.
 */
export function errorInstitutionKind(field: string, kind: InstitutionKind): string {
  return `${field} must be a ${kind}`;
}

/** Key under which institutions give the label records show and import: the code, or the name without one. */
export const INSTITUTION_LABEL = 'label';

/** An institution with its label, as a field of the records that point at it reads it. */
export type LabelledInstitution = InstitutionDto & { label: string };

/**
 * The field of a record that points at an institution: an id, named in lists, export, and import by the code of the
 * institution, or its name when it has no code; import finds it by its code or its name.
 * @param name - field name used in error messages.
 * @param institutions - the institutions.
 */
export function institutionIdField(name: string, institutions: InstitutionService) {
  return new ForeignIdField(name, institutions as ForeignIdSource<LabelledInstitution>, INSTITUTION_LABEL);
}

/** Order of institution names and codes: ignoring case, numbers by value. */
const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Why an institution that records point at is kept; it names every table whose records point at institutions. */
const IN_USE = 'Institutions with related records cannot be deleted.';

const IMMUTABLE: Result<never> = { ok: false, issues: [{ message: errorImmutableInstitution }] };
const BUILT_IN_NAME: Result<never> = { ok: false, issues: [{ field: 'name', message: errorBuiltInInstitutionName }] };

/**
 * Banks and brokers: where money is held and who charges fees. The built-in Cash (id `CASH_INSTITUTION_ID`) is
 * hidden from lists, filters, and selections.
 */
export class InstitutionService extends ImportService<InstitutionDto, InstitutionInsert, Fields> {
  protected fields = fields;
  protected searchColumns: InstitutionField[] = ['name', 'code'];
  protected defaultSort: SortSpec<InstitutionDto>[] = [{ column: 'name', order: 'asc' }];
  /** Tables whose records need the kind of the institution they point at. */
  private readonly recordsSources: { kind: KeptKind; has: (institutionId: number) => boolean }[] = [];

  /** The name of Cash is taken. */
  override create(input: CreateInputOf<Fields>): Result<InstitutionDto> {
    if (this.isCashName(input.name)) return BUILT_IN_NAME;
    return this.withBrokerCode(super.create(input), input.kind, input.code);
  }

  /** A broker needs a code. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return row.kind === 'broker' && !row.code ? [{ field: 'code', message: errorBrokerCode }] : [];
  }

  /** Only a broker has a code. */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row.kind === 'broker' ? row : { ...row, code: null };
  }

  /**
   * Adds an institution another service's import names: a label under `INSTITUTION_LABEL` makes a bank of that name.
   * Any other input as `create` takes it.
   */
  override createImported(input: CreateInputOf<Fields> & { [INSTITUTION_LABEL]?: unknown }): Result<InstitutionDto> {
    const { [INSTITUTION_LABEL]: label, ...rest } = input;
    if (label === undefined) return super.createImported(rest);
    if (this.isCashName(label)) return BUILT_IN_NAME;
    return super.createImported({ name: label, kind: 'bank' });
  }

  /**
   * Institutions as the records that point at them name them, under `INSTITUTION_LABEL`: the code, or the name when
   * there is no code. Any other field as stored.
   * @param key - field key.
   * @returns the values by id.
   */
  override labelsBy(key: string): Map<number, string> {
    if (key !== INSTITUTION_LABEL) return super.labelsBy(key);
    return new Map(this.repository.find({}).map((row) => [row.id, row.code ?? row.name]));
  }

  /**
   * Under `INSTITUTION_LABEL`, two labels are the same when they name the same institution, by its code or its name,
   * ignoring case. Any other field as the field compares it.
   * @param key - field key.
   * @param value - a value of that field.
   * @returns the comparison key: under `INSTITUTION_LABEL` the key of the name of the institution, or of the label
   * itself when it names none, so a label keeps its key once an import adds the institution it names.
   */
  override matchKey(key: string, value: unknown): unknown {
    if (key !== INSTITUTION_LABEL) return super.matchKey(key, value);
    return fields.name.matchKey(this.find(value)?.name ?? value);
  }

  /**
   * The institution a record points at.
   * @param ref - its id, or its code or name, compared ignoring case; a code wins over a name.
   * @returns the institution, or null when none matches.
   */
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

  /**
   * Adds a table whose records need their institution to be of one kind, so an institution they point at keeps it.
   * @param kind - the kind the records need.
   * @param has - whether the table has records that point at the institution of this id.
   */
  addRecordsSource(kind: KeptKind, has: (institutionId: number) => boolean): void {
    this.recordsSources.push({ kind, has });
  }

  /**
   * Cash cannot be changed, and no institution can take its name. The kind stays while records need it. An
   * institution that is not a broker after the update has no code.
   */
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
      if (kept) return { ok: false, issues: [{ message: KIND_KEPT[kept.kind](stored.code ?? stored.name) }] };
    }
    const broker = this.matchKey('kind', patch.kind ?? stored?.kind) === this.matchKey('kind', 'broker');
    if (stored && !broker) return super.update(id, { ...patch, code: '' });
    return this.withBrokerCode(super.update(id, patch), 'broker', 'code' in patch ? patch.code : stored?.code);
  }

  /** Cash cannot be deleted; an institution that records point at is kept. */
  override delete(id: number): Result<DeleteResult> {
    if (id === CASH_INSTITUTION_ID) return IMMUTABLE;
    const result = super.delete(id);
    return result.ok ? result : { ok: false, issues: [{ message: IN_USE }] };
  }

  /** Institutions that records point at are kept, with one reason for every table of records. */
  override batchDelete(
    selection: TableSelection<FilterDtoOf<Fields>, InstitutionDto>,
  ): Result<BatchDeleteResult<InstitutionDto>> {
    const result = super.batchDelete(selection);
    if (!result.ok) return result;
    return {
      ok: true,
      data: { ...result.data, errors: result.data.errors.map(({ row }) => ({ row, message: IN_USE })) },
    };
  }

  /**
   * Institutions the institution fields of the records offer.
   * @param kinds - the kinds the field takes; every kind when left out.
   * @returns Cash first when its kind is asked for, then the others A→Z by name.
   */
  choices(kinds?: InstitutionKind[]): InstitutionDto[] {
    const others = this.repository.export({
      selection: this.toRepoFilter(kinds ? { kind: kinds } : {}),
      sort: this.toRepoSort(),
    });
    const withCash = kinds === undefined || kinds.includes('cash');
    return withCash ? [this.get(CASH_INSTITUTION_ID) as InstitutionDto, ...others] : others;
  }

  /**
   * Makes a sort by a column that points at an institution order rows by the institution, not by its id.
   * @param sort - sort chain of the records.
   * @param column - the column of the records that holds the institution id.
   * @param key - what orders the institutions: their name, or under `INSTITUTION_LABEL` the code, or the name
   * without one. Both compare ignoring case, numbers by value.
   * @returns the chain, with the institutions ranked in the specs of that column.
   */
  rankSort<T>(sort: SortSpec<T>[], column: keyof T, key: 'name' | typeof INSTITUTION_LABEL): SortSpec<T>[] {
    if (!sort.some((spec) => spec.column === column)) return sort;
    const text = (row: InstitutionDto) => (key === 'name' ? row.name : (row.code ?? row.name));
    const rank = this.repository
      .find({})
      .sort((a, b) => NAME_ORDER.compare(text(a), text(b)))
      .map((row) => row.id);
    return sort.map((spec) => (spec.column === column ? { ...spec, rank } : spec));
  }

  /** Institutions are not changed in bulk. */
  protected override get batchFields(): string[] {
    return [];
  }

  /**
   * Names the missing code of a broker next to the other fields that failed, so a form shows every one at once: the
   * row check that needs the code runs only once every field is valid.
   * @param result - what a write answered.
   * @param kind - the kind the institution was to have.
   * @param code - the code it was to have.
   */
  private withBrokerCode<T>(result: Result<T>, kind: unknown, code: unknown): Result<T> {
    if (result.ok || !result.issues.some((issue) => issue.field)) return result;
    if (result.issues.some((issue) => issue.field === 'code')) return result;
    const broker = this.matchKey('kind', kind) === this.matchKey('kind', 'broker');
    const blank = typeof code !== 'string' || !code.trim();
    if (!broker || !blank) return result;
    return { ok: false, issues: [...result.issues, { field: 'code', message: errorBrokerCode }] };
  }

  /**
   * Whether a name is the name of Cash, compared like every institution name.
   * @param name - name to check; anything but text is not.
   */
  private isCashName(name: unknown): boolean {
    if (typeof name !== 'string') return false;
    const cash = this.get(CASH_INSTITUTION_ID) as InstitutionDto;
    return this.matchKey('name', name) === this.matchKey('name', cash.name);
  }

  /**
   * Ids of the institutions, Cash included, whose name contains a text.
   * @param term - the text, compared ignoring case.
   */
  idsMatching(term: string): number[] {
    return this.repository
      .export({ selection: { search: { columns: ['name'], term } }, sort: [] })
      .map((institution) => institution.id);
  }

  /** Cash lives outside the user's institutions: no filter matches it. */
  protected override toRepoFilter(filter: FilterDtoOf<Fields>): FilterOptions<InstitutionDto> {
    return { ...super.toRepoFilter(filter), excludeIds: [CASH_INSTITUTION_ID] };
  }

  /** Cash lives outside the user's institutions: no selection holds it. */
  protected override toRepoSelection(
    selection: TableSelection<FilterDtoOf<Fields>, InstitutionDto>,
  ): Selection<InstitutionDto> {
    const repo = super.toRepoSelection(selection);
    if (Array.isArray(repo)) return repo.filter((id) => id !== CASH_INSTITUTION_ID);
    return { ...repo, excludeIds: [...(repo.excludeIds ?? []), CASH_INSTITUTION_ID] };
  }
}
