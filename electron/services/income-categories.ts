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
  ImportOptions,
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

/** The share of income expected to go to taxes: a number from 0 to 100. A blank value or `null` is none. */
class TaxRateField extends NumberField {
  constructor(name: string) {
    super(name, (schema) => schema.min(0, TAX_RATE_MESSAGE).max(100, TAX_RATE_MESSAGE));
  }

  get schema(): z.ZodType {
    // An empty field of a form is sent as `null`, which is no rate.
    return z.preprocess((v) => (v === null || v === '' ? undefined : v), super.schema);
  }
}

const fields = {
  name: new StringField('name', 100).unique(),
  color: new ColorField('color').optional(),
  icon: categoryIconField(),
  passive: new BooleanField('passive').optional(),
} as const satisfies FieldsOf<IncomeCategoryDto>;

type Fields = typeof fields;

/** The year and the rate of a tax of a category: what a row of an import file may add to its category. */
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

/** The share of the incomes of a category expected to go to taxes in a year, from 0 to 100. */
export type IncomeCategoryTax = { year: number; tax_rate: number };
/** A listed income category: with the tax rate of the year asked for; `null` when it has no taxes. */
export type IncomeCategoryListRow = IncomeCategoryDto & { tax_rate: number | null };

type CategoryListOptions = ListOptions<FilterDtoOf<Fields>, IncomeCategoryDto> & {
  /** The year whose tax rate the rows carry; the latest year when left out. */
  year?: number;
};

/** A tax a row of an import file brings, kept until the categories of the file are written. */
type PendingTax = IncomeCategoryTax & { nameKey: unknown; counts: 'imported' | 'updated' | null };

/**
 * The rate of a year among the taxes of a category: a rate holds from its year until the next year that has one.
 * @param taxes - the taxes of the category.
 * @param year - the year asked for.
 * @returns the rate of that year, or else of the last year before it that has one, or else of the first year that
 * has one; without a year, of the latest year; null when the category has no taxes.
 */
function rateOf(taxes: IncomeCategoryTax[], year?: number): number | null {
  if (taxes.length === 0) return null;
  const byYear = [...taxes].sort((a, b) => a.year - b.year);
  const latest = byYear[byYear.length - 1];
  if (year === undefined) return latest.tax_rate;
  const reached = byYear.filter((tax) => tax.year <= year);
  return (reached[reached.length - 1] ?? byYear[0]).tax_rate;
}

/** What a listed income says about the taxes expected from it. */
export type ExpectedTaxes = {
  /** The tax rate of its category for the year of its date, 0-100; `null` when the category has no taxes. */
  tax_rate: number | null;
  /** That share of the original amount, in the original currency, to 2 decimals; `null` without a rate. */
  expected_taxes: number | null;
};

/**
 * Adds to records of an income category the taxes expected from each.
 * @param rows - the records.
 * @param rateOf - the tax rate of a category in a year, as `IncomeCategoryService.taxRates` answers it.
 * @returns the rows with the rate of the year of their date and that share of their original amount.
 */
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

/** Income categories, with the built-in Unknown of incomes without a category, and their tax rates by year. */
export class IncomeCategoryService extends CategoryServiceBase<IncomeCategoryDto, IncomeCategoryInsert, Fields> {
  protected fields = fields;
  protected searchColumns: IncomeCategoryField[] = ['name'];
  protected defaultSort: SortSpec<IncomeCategoryDto>[] = [{ column: 'name', order: 'asc' }];
  private readonly taxFields: TaxFields;
  /** The taxes of the rows of the import that runs; null outside an import. */
  private pendingTaxes: PendingTax[] | null = null;
  /** The origin of the rows of the import that runs. */
  private importOrigin: Origin = 'imported';
  /** Whether the export that runs writes a row per year. */
  private exportsTaxes = false;

  /**
   * @param repository - storage of income categories.
   * @param taxRepository - storage of their tax rates by year.
   * @param now - clock that sets the current year, the last year a tax can have.
   */
  constructor(
    repository: Repository<IncomeCategoryDto, IncomeCategoryInsert>,
    private readonly taxRepository: Repository<IncomeCategoryTaxDto, IncomeCategoryTaxInsert>,
    now?: () => Date,
  ) {
    super(repository, now);
    this.taxFields = taxFields(this.now);
  }

  /**
   * Lists income categories; each row also has its tax rate of the year asked for.
   * @param options - filters, sort, pagination, and the year.
   * @returns the rows; the rate is of that year, or else of the last year before it that has one, or else of the
   * first year that has one, and of the latest year when no year is given; `null` for a category without taxes.
   */
  override list(options: CategoryListOptions = {}): ListResult<IncomeCategoryListRow> {
    const { year, ...rest } = options;
    const result = super.list(rest);
    const rate = this.taxRates();
    return { ...result, items: result.items.map((row) => ({ ...row, tax_rate: rate(row.id, year) })) };
  }

  /**
   * The taxes of a category.
   * @param id - category id.
   * @returns the rate of every year that has one, by year ascending; empty for a category without taxes.
   */
  taxes(id: number): IncomeCategoryTax[] {
    return this.taxRepository
      .find({ category_id: id })
      .map(({ year, tax_rate }) => ({ year, tax_rate }))
      .sort((a, b) => a.year - b.year);
  }

  /**
   * Replaces the taxes of a category: a year left out loses its rate.
   * @param id - category id.
   * @param taxes - the rate of every year: a year from 1999 to the current one, each once, and a rate from 0 to 100.
   * @returns the stored taxes by year ascending, or the issues, each under `taxes.<index>.<field>`; nothing is
   * changed when there are issues, and the built-in Unknown takes no taxes.
   */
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

  /**
   * The tax rates of every category, read once.
   * @returns the rate of a category in a year: of that year, or else of the last year before it that has one, or
   * else of the first year that has one; without a year, of the latest year; `null` for a category without taxes.
   */
  taxRates(): (categoryId: number, year?: number) => number | null {
    const byCategory = new Map<number, IncomeCategoryTax[]>();
    for (const { category_id, year, tax_rate } of this.taxRepository.find({}))
      byCategory.set(category_id, [...(byCategory.get(category_id) ?? []), { year, tax_rate }]);
    return (categoryId, year) => rateOf(byCategory.get(categoryId) ?? [], year);
  }

  /**
   * Imports categories. A row may also bring the tax rate of a year, under `year` and `tax_rate`: a file names a
   * category once per year. A row of a stored category adds the rate of a new year or updates a changed one, and is
   * a duplicate when it brings nothing new.
   */
  override import(data: string[][], options: ImportOptions = {}): ImportResult {
    return super.import(data, options);
  }

  /** Import also reads `year` and `tax_rate`, and exports write them. */
  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    return { ...description, importFields: { required, optional: [...optional, ...Object.keys(this.taxFields)] } };
  }

  /** With `year` or `tax_rate` among the columns, a category is one row per year, or one row when it has no taxes. */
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

  /** The rows of a file are read with their year and tax rate, in the number format of the tax rates. */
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

  /** A row of a file has a year and a tax rate, or neither. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = super.rowIssues(row);
    const [year, rate] = [row.year ?? null, row.tax_rate ?? null];
    if (year !== null && rate === null) issues.push({ field: 'tax_rate', message: 'Tax % is required with a year' });
    if (year === null && rate !== null) issues.push({ field: 'year', message: 'Year is required with a tax rate' });
    return issues;
  }

  /**
   * In an import, a row whose category is taken still counts when it brings the rate of a new year, or another rate
   * of a year: it is not a duplicate then. The taxes of the rows are kept until the categories are written.
   */
  protected override splitTakenUnique(
    rows: Record<string, unknown>[],
    id?: number,
  ): { fresh: Record<string, unknown>[]; taken: Record<string, unknown>[] } {
    const split = super.splitTakenUnique(rows, id);
    const pending = this.pendingTaxes;
    if (pending === null) return split;
    const nameKeys = new Map(this.repository.find({}).map((category) => [category.id, this.nameKey(category.name)]));
    const unknown = nameKeys.get(UNKNOWN_CATEGORY_ID);
    // What every category has by now: the stored rates, then those of the rows before.
    const known = new Map<unknown, Map<number, number>>();
    const ratesOf = (nameKey: unknown) => {
      if (!known.has(nameKey)) known.set(nameKey, new Map());
      return known.get(nameKey) as Map<number, number>;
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

  /** Writes the categories, then the taxes the rows of the import brought. */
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

  /** What makes two category names the same. */
  private nameKey(name: unknown): unknown {
    return this.matchKey('name', name);
  }
}
