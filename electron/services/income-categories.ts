import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { incomeCategories, incomeCategoryTaxes, ListResult, Origin, Repository, SortSpec } from '@db';
import { z } from 'zod';
import {
  BooleanField,
  CategoryServiceBase,
  ColorField,
  errorNotFound,
  guessNumberFormat,
  NumberField,
  StringField,
  UNKNOWN_CATEGORY_ID,
} from './core';
import type {
  FieldsOf,
  FilterDtoOf,
  Formats,
  ImportResult,
  Issue,
  ListOptions,
  Result,
  ServiceDescription,
  TableSelection,
} from './core';
import { YearField } from './taxes';
import { categoryIconField } from './categories';

const TAX_RATE_MESSAGE = 'Tax % must be from 0 to 100';

const blankFormValueAsNone = (value: unknown) => (value === null || value === '' ? undefined : value);

class TaxRateField extends NumberField {
  constructor(name: string) {
    super(name, (schema) => schema.min(0, TAX_RATE_MESSAGE).max(100, TAX_RATE_MESSAGE));
  }

  get schema(): z.ZodType {
    return z.preprocess(blankFormValueAsNone, super.schema);
  }
}

const fields = {
  name: new StringField('name', 100).unique(),
  color: new ColorField('color').optional(),
  icon: categoryIconField(),
  passive: new BooleanField('passive').optional(),
} as const satisfies FieldsOf<IncomeCategoryDto>;

type Fields = typeof fields;

const taxFields = (now: () => Date) =>
  ({
    year: new YearField('year', now).nullable(),
    tax_rate: new TaxRateField('tax_rate').nullable(),
  }) as const;

type TaxFields = ReturnType<typeof taxFields>;

export type IncomeCategoryDto = InferSelectModel<typeof incomeCategories>;
export type IncomeCategoryInsert = InferInsertModel<typeof incomeCategories>;
export type IncomeCategoryField = keyof IncomeCategoryDto;
export type IncomeCategoryTaxDto = InferSelectModel<typeof incomeCategoryTaxes>;
export type IncomeCategoryTaxInsert = InferInsertModel<typeof incomeCategoryTaxes>;

export type IncomeCategoryTax = { year: number; tax_rate: number };
export type IncomeCategoryListRow = IncomeCategoryDto & { tax_rate: number | null };

type CategoryListOptions = ListOptions<FilterDtoOf<Fields>, IncomeCategoryDto> & {
  year?: number;
};

type PendingTax = IncomeCategoryTax & { nameKey: unknown; counts: 'imported' | 'updated' | null };

function rateInEffect(taxes: IncomeCategoryTax[], year?: number): number | null {
  if (taxes.length === 0) return null;
  const byYear = [...taxes].sort((a, b) => a.year - b.year);
  const latest = byYear[byYear.length - 1];
  if (year === undefined) return latest.tax_rate;
  const setByThen = byYear.filter((tax) => tax.year <= year);
  const firstRate = byYear[0];
  return (setByThen[setByThen.length - 1] ?? firstRate).tax_rate;
}

export type ExpectedTaxes = {
  tax_rate: number | null;
  expected_taxes: number | null;
};

export function withExpectedTaxes<R extends { category_id: number; date: string; original_amount: number }>(
  rows: R[],
  rateOf: (categoryId: number, year?: number) => number | null,
): (R & ExpectedTaxes)[] {
  return rows.map((row) => {
    const rate = rateOf(row.category_id, Number(row.date.slice(0, 4)));
    return {
      ...row,
      tax_rate: rate,
      expected_taxes: rate === null ? null : Math.round(row.original_amount * rate) / 100,
    };
  });
}

export class IncomeCategoryService extends CategoryServiceBase<IncomeCategoryDto, IncomeCategoryInsert, Fields> {
  protected fields = fields;
  protected searchColumns: IncomeCategoryField[] = ['name'];
  protected defaultSort: SortSpec<IncomeCategoryDto>[] = [{ column: 'name', order: 'asc' }];
  private readonly taxFields: TaxFields;
  private pendingTaxes: PendingTax[] | null = null;
  private importOrigin: Origin = 'imported';
  private exportsTaxes = false;

  constructor(
    repository: Repository<IncomeCategoryDto, IncomeCategoryInsert>,
    private readonly taxRepository: Repository<IncomeCategoryTaxDto, IncomeCategoryTaxInsert>,
    now?: () => Date,
  ) {
    super(repository, now);
    this.taxFields = taxFields(this.now);
  }

  override list(options: CategoryListOptions = {}): ListResult<IncomeCategoryListRow> {
    const { year, ...rest } = options;
    const result = super.list(rest);
    const rate = this.taxRates();
    return { ...result, items: result.items.map((row) => ({ ...row, tax_rate: rate(row.id, year) })) };
  }

  taxes(id: number): IncomeCategoryTax[] {
    return this.taxRepository
      .find({ category_id: id })
      .map(({ year, tax_rate }) => ({ year, tax_rate }))
      .sort((a, b) => a.year - b.year);
  }

  setTaxes(id: number, taxes: { year: unknown; tax_rate: unknown }[]): Result<IncomeCategoryTax[]> {
    if (id === UNKNOWN_CATEGORY_ID || !this.get(id)) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const issues: Issue[] = [];
    const parsed: IncomeCategoryTax[] = [];
    taxes.forEach((tax, index) => {
      const year = this.taxFields.year.schema.safeParse(tax.year);
      const rate = this.taxFields.tax_rate.schema.safeParse(tax.tax_rate);
      const [yearValue, rateValue] = [year.data as number | undefined, rate.data as number | undefined];
      const issue = (field: string, message: string) => issues.push({ field: `taxes.${index}.${field}`, message });
      if (!year.success) issue('year', year.error.issues[0].message);
      else if (yearValue === undefined) issue('year', 'Year is required');
      else if (parsed.some((other) => other.year === yearValue)) issue('year', `Duplicate year: ${yearValue}`);
      if (!rate.success) issue('tax_rate', rate.error.issues[0].message);
      else if (rateValue === undefined) issue('tax_rate', 'Tax % is required');
      if (year.success && rate.success && yearValue !== undefined && rateValue !== undefined)
        parsed.push({ year: yearValue, tax_rate: rateValue });
    });
    if (issues.length > 0) return { ok: false, issues };
    this.taxRepository.delete({ filter: { category_id: id } });
    this.taxRepository.insert(parsed.map((tax) => ({ ...tax, category_id: id })));
    return { ok: true, data: this.taxes(id) };
  }

  taxRates(): (categoryId: number, year?: number) => number | null {
    const byCategory = new Map<number, IncomeCategoryTax[]>();
    for (const { category_id, year, tax_rate } of this.taxRepository.find({}))
      byCategory.set(category_id, [...(byCategory.get(category_id) ?? []), { year, tax_rate }]);
    return (categoryId, year) => rateInEffect(byCategory.get(categoryId) ?? [], year);
  }

  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    return { ...description, importFields: { required, optional: [...optional, ...Object.keys(this.taxFields)] } };
  }

  override export(
    selection: TableSelection<FilterDtoOf<Fields>, IncomeCategoryDto>,
    columns: (IncomeCategoryField | keyof TaxFields)[],
  ): Result<string[][]> {
    this.exportsTaxes = columns.some((column) => column in this.taxFields);
    try {
      return super.export(selection, columns as IncomeCategoryField[]);
    } finally {
      this.exportsTaxes = false;
    }
  }

  protected override exportColumns(): string[] {
    return [...super.exportColumns(), ...Object.keys(this.taxFields)];
  }

  protected override exportRows(selection: TableSelection<FilterDtoOf<Fields>, IncomeCategoryDto>): object[] {
    const rows = super.exportRows(selection) as IncomeCategoryDto[];
    if (!this.exportsTaxes) return rows;
    return rows.flatMap((row) => {
      const taxes = this.taxes(row.id);
      return taxes.length === 0 ? [row] : taxes.map((tax) => ({ ...row, ...tax }));
    });
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!(column in this.taxFields)) return super.formatField(column);
    const field = this.taxFields[column as keyof TaxFields];
    return (row) => field.exportFormat(row[column]);
  }

  protected override importRows(
    data: string[][],
    opts: Parameters<CategoryServiceBase<IncomeCategoryDto, IncomeCategoryInsert, Fields>['importRows']>[1],
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    const rateColumn = header.findIndex((name) => (columns?.[name] ?? name) === 'tax_rate');
    const numberFormat = opts.numberFormat ?? guessNumberFormat(rows.map((row) => (row[rateColumn] ?? '').trim()));
    this.pendingTaxes = [];
    this.importOrigin = opts.origin;
    try {
      return super.importRows(data, { ...opts, numberFormat });
    } finally {
      this.pendingTaxes = null;
    }
  }

  protected override importSchema(formats: Formats): z.ZodObject<z.ZodRawShape> {
    return super.importSchema(formats).extend({
      year: this.taxFields.year.schemaImport(formats),
      tax_rate: this.taxFields.tax_rate.schemaImport(formats),
    });
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = super.rowIssues(row);
    const [year, rate] = [row.year ?? null, row.tax_rate ?? null];
    if (year !== null && rate === null) issues.push({ field: 'tax_rate', message: 'Tax % is required with a year' });
    if (year === null && rate !== null) issues.push({ field: 'year', message: 'Year is required with a tax rate' });
    return issues;
  }

  protected override splitTakenUnique(
    rows: Record<string, unknown>[],
    id?: number,
  ): { fresh: Record<string, unknown>[]; taken: Record<string, unknown>[] } {
    const split = super.splitTakenUnique(rows, id);
    const pending = this.pendingTaxes;
    if (pending === null) return split;
    const nameKeys = new Map(this.repository.find({}).map((category) => [category.id, this.nameKey(category.name)]));
    const unknown = nameKeys.get(UNKNOWN_CATEGORY_ID);
    const storedThenEarlierRowRates = new Map<unknown, Map<number, number>>();
    const ratesOf = (nameKey: unknown) => {
      if (!storedThenEarlierRowRates.has(nameKey)) storedThenEarlierRowRates.set(nameKey, new Map());
      return storedThenEarlierRowRates.get(nameKey) as Map<number, number>;
    };
    for (const tax of this.taxRepository.find({})) ratesOf(nameKeys.get(tax.category_id)).set(tax.year, tax.tax_rate);
    const taken = new Set(split.taken);
    for (const row of rows) {
      const { year, tax_rate } = row as { year?: number | null; tax_rate?: number | null };
      const nameKey = this.nameKey(row.name);
      if (year == null || tax_rate == null || nameKey === unknown) continue;
      const before = ratesOf(nameKey).get(year);
      if (before === tax_rate) continue;
      ratesOf(nameKey).set(year, tax_rate);
      const counts = !taken.has(row) ? null : before === undefined ? 'imported' : 'updated';
      pending.push({ nameKey, year, tax_rate, counts });
      taken.delete(row);
    }
    return { fresh: split.fresh, taken: split.taken.filter((row) => taken.has(row)) };
  }

  protected override write(
    rows: IncomeCategoryInsert[],
    onDuplicate: Parameters<CategoryServiceBase<IncomeCategoryDto, IncomeCategoryInsert, Fields>['write']>[1],
  ) {
    const written = super.write(rows, onDuplicate);
    const pending = this.pendingTaxes ?? [];
    const ids = new Map(this.repository.find({}).map((category) => [this.nameKey(category.name), category.id]));
    for (const { nameKey, year, tax_rate } of pending) {
      const category_id = ids.get(nameKey);
      if (category_id === undefined) continue;
      const [stored] = this.taxRepository.find({ category_id, year });
      if (stored) this.taxRepository.update([stored.id], { tax_rate });
      else this.taxRepository.insert([{ category_id, year, tax_rate, origin: this.importOrigin }]);
    }
    const count = (counts: PendingTax['counts']) => pending.filter((tax) => tax.counts === counts).length;
    return {
      ...written,
      imported: written.imported + count('imported'),
      updated: written.updated + count('updated'),
    };
  }

  private nameKey(name: unknown): unknown {
    return this.matchKey('name', name);
  }
}
