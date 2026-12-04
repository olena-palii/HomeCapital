import { z } from 'zod';
import pluralize from 'pluralize';
import {
  errorFormat,
  errorDateBefore,
  errorFutureDate,
  errorRequired,
  errorMaxLength,
  errorMinLength,
  errorPositive,
  errorMaxDecimals,
  errorNonNegative,
  errorUnsupportedCurrency,
  errorUnknownCode,
  errorUnrecognized,
} from './errors';
import type { Result } from './errors';
import {
  parseStringMandatory,
  parseStringOptional,
  parseBool,
  parseNumber,
  parseCurrencyCodeMandatory,
  parseCurrencyCodeOptional,
  parseDate,
} from './parse';
import { localDate } from './formats';
import type { Formats } from './formats';
import { booleanTypes } from './enums';

type YesNoAll = 'yes' | 'no' | 'all';

type ValueFilters<F extends Record<string, Field>> = {
  [K in keyof F as F[K] extends { filterInput: unknown } ? K : never]?: F[K] extends { filterInput: infer T }
    ? T
    : never;
};

type RangeFilters<F extends Record<string, Field>> = {
  [K in keyof F & string as F[K] extends { rangeFilter: true } ? `${K}_from` | `${K}_to` : never]?: string;
};

export type FilterDtoOf<F extends Record<string, Field>> = ValueFilters<F> & RangeFilters<F> & { search?: string };

/**
 * Labels a listed row gains: one per `ForeignIdField`, under its key without `_id` (`category` for `category_id`), and
 * the color of a field `withColor` under that name and `_color` (`category_color`), and the icon of a field `withIcon`
 * under that name and `_icon` (`category_icon`).
 */
export type LabelsOf<F extends Record<string, Field>> = {
  [K in keyof F & string as F[K] extends { labelKey: string } ? (K extends `${infer B}_id` ? B : K) : never]:
    string | null;
} & {
  [K in keyof F & string as F[K] extends { colorKey: string } ? `${K extends `${infer B}_id` ? B : K}_color` : never]:
    string | null;
} & {
  [K in keyof F & string as F[K] extends { iconKey: string } ? `${K extends `${infer B}_id` ? B : K}_icon` : never]:
    string | null;
};

export type FieldsOf<TRow> = {
  [K in Exclude<keyof TRow, 'id' | 'created_at' | 'updated_at' | 'origin'>]: Field;
};

export type SortFieldsOf<TRow> = readonly (keyof TRow)[];

export type CreateInputOf<TFields extends Record<string, Field>> = {
  [K in keyof TFields]?: unknown;
};

/**
 * Base class for typed entity fields.
 * Wraps Zod schemas (mandatory + optional, import variants) and provides hooks for filter translation and CSV export formatting.
 */
export abstract class Field {
  isOptional = false;
  isNullable = false;
  isUnique = false;
  /** Value of a new row that leaves the field out; `undefined` when there is none. */
  defaultValue: unknown = undefined;
  /** Whether an import file has a column of this field; a field that is not imported is never read from a file. */
  isImported = true;

  constructor(
    protected readonly schemaMandatory: z.ZodType,
    protected readonly schemaOptional: z.ZodType,
    protected readonly schemaImportMandatory: z.ZodType = schemaMandatory,
    protected readonly schemaImportOptional: z.ZodType = schemaOptional,
  ) {}

  /**
   * Marks the field as optional, switching `schema` and `schemaImport` to their optional variants.
   * @returns the field instance for chaining.
   */
  optional(): this {
    this.isOptional = true;
    return this;
  }

  /**
   * Marks the field as optional and its column as nullable: `''` or `null` in an update patch clears it.
   * @returns the field instance for chaining.
   */
  nullable(): this {
    this.isNullable = true;
    return this.optional();
  }

  /**
   * Makes the field optional with a value for new rows: create and import write `value` when the field is left
   * out; update keeps the stored value.
   * @param value - the value of a new row without one.
   * @returns the field instance for chaining.
   */
  default(value: unknown): this {
    this.defaultValue = value;
    return this.optional();
  }

  /**
   * Marks the field as unique: no two rows may have values with the same `matchKey`.
   * @returns the field instance for chaining.
   */
  unique(): this {
    this.isUnique = true;
    return this;
  }

  /** Whether an import file may leave this field's column out or its cells blank. */
  get isImportOptional(): boolean {
    return this.isOptional;
  }

  /** Zod schema used for create/update validation; resolves to the optional variant when `optional()` was called. */
  get schema(): z.ZodType {
    return this.isOptional ? this.schemaOptional : this.schemaMandatory;
  }

  /**
   * Zod schema used for CSV import validation; applies any preprocessing aliases or coercions defined by the subclass.
   * @param formats - date and number formats of the imported file; used by fields that read dates or numbers.
   */
  schemaImport(formats: Formats): z.ZodType {
    void formats;
    return this.isOptional ? this.schemaImportOptional : this.schemaImportMandatory;
  }

  /**
   * Header of this field's column in import and export files.
   * @param key - the field's key.
   * @returns the column name; default: the key.
   */
  importName(key: string): string {
    return key;
  }

  /**
   * Value used to decide whether two values of this field are the same (duplicates, lookups). Default: the value.
   * @param value - a value of this field.
   * @returns the comparison key.
   */
  matchKey(value: unknown): unknown {
    return value;
  }

  /**
   * Formats a stored value for CSV export.
   * @param value - cell value as stored in the repository.
   * @returns string representation.
   */
  abstract exportFormat(value: unknown): string;

  /**
   * Translates a service filter value into the repository-level filter for this field.
   * Example: converts 'yes' | 'no' | 'all' to `true` | `false` | `undefined`.
   * Default implementation returns `undefined`, meaning the field does not participate in filtering.
   * @param input - raw value from the filter DTO under this field's key.
   * @returns repository filter value, or `undefined` to skip this field.
   */
  toRepoFilter(input: unknown): unknown {
    void input;
    return undefined;
  }

  /**
   * Translates a service filter value into the set of allowed values for this field.
   * Default implementation returns `undefined`, meaning the field has no set filter.
   * @param input - raw value from the filter DTO under this field's key.
   * @returns allowed values, or `undefined` to skip this field.
   */
  toRepoOneOf(input: unknown): readonly unknown[] | undefined {
    void input;
    return undefined;
  }

  /**
   * Translates service filter values into an inclusive range for this field.
   * Default implementation returns `undefined`, meaning the field has no range filter.
   * @param filter - the whole filter DTO.
   * @param name - this field's key.
   * @returns `{ gte, lte }` bounds, or `undefined` to skip.
   */
  toRepoRange(filter: Record<string, unknown>, name: string): { gte?: unknown; lte?: unknown } | undefined {
    void filter;
    void name;
    return undefined;
  }
}

export class StringField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key: stored values to keep. */
  declare readonly filterInput: string[];

  /**
   * @param name - field name used in error messages.
   * @param maxLength - longest allowed value; no limit when omitted.
   * @param minLength - shortest allowed value of a mandatory field; at least 1.
   */
  constructor(name: string, maxLength?: number, minLength?: number) {
    const base = maxLength === undefined ? z.string() : z.string().max(maxLength, errorMaxLength(name, maxLength));
    // Mandatory
    let mandatoryBase = base;
    if (minLength && minLength > 1) mandatoryBase = base.min(minLength, errorMinLength(name, minLength));
    else mandatoryBase = base.min(1, errorRequired(name));
    const mandatory = z.preprocess(parseStringMandatory, mandatoryBase);
    // Optional
    let optionalBase = base.optional();
    if (minLength) optionalBase = base.min(minLength, errorMinLength(name, minLength)).optional();
    const optional = z.preprocess(parseStringOptional, optionalBase);
    super(mandatory, optional);
  }

  matchKey(value: unknown): unknown {
    return textMatchKey(value);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  /** Keeps rows whose value is one of the given stored values, trimmed; none is no filter. */
  toRepoOneOf(input: string[] | undefined): string[] | undefined {
    const values = input?.map((value) => value.trim()).filter(Boolean);
    return values && values.length > 0 ? values : undefined;
  }
}

export class BooleanField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: YesNoAll;

  constructor(name: string) {
    const schema = z.boolean({
      error: (i) => errorFormat(name, i.input, booleanTypes.join(' | ')),
    });
    const mandatory = schema;
    const optional = schema.optional();
    const importMandatory = z.preprocess(parseBool, mandatory);
    const importOptional = z.preprocess(parseBool, optional);
    super(mandatory, optional, importMandatory, importOptional);
  }

  exportFormat(value: unknown): string {
    if (value == null) return '';
    return value ? 'Yes' : 'No';
  }

  toRepoFilter(input: YesNoAll | undefined): boolean | undefined {
    return input === undefined || input === 'all' ? undefined : input === 'yes';
  }
}

export class ColorField extends Field {
  constructor(name: string) {
    const schema = z.string().regex(/^#[0-9a-fA-F]{6}$/, {
      error: (i) => errorFormat(name, i.input, '#RRGGBB'),
    });
    const mandatory = z.preprocess(parseStringMandatory, schema);
    const optional = z.preprocess(parseStringOptional, schema.optional());
    super(mandatory, optional);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}

export class EnumField<T extends string> extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: T[];
  readonly values: readonly T[];
  private capital = false;

  /**
   * @param name - field name in error messages.
   * @param values - the values the field takes.
   * @param expected - what an error says is expected; the values joined by ` | ` by default, for a list too long to name.
   */
  constructor(name: string, values: readonly [T, ...T[]], expected = values.join(' | ')) {
    const schema = z.enum(values, {
      error: (i) => errorFormat(name, i.input, expected),
    });
    const mandatory = z.preprocess(parseStringMandatory, schema);
    const optional = z.preprocess(parseStringOptional, schema.optional());
    // Import reads a cell as the value with the same match key, e.g. `Expense` as `expenses`.
    const byKey = new Map(values.map((v) => [textMatchKey(v), v]));
    const toValue = (v: unknown) => (typeof v === 'string' ? (byKey.get(textMatchKey(v)) ?? v) : v);
    const importMandatory = z.preprocess(toValue, mandatory);
    const importOptional = z.preprocess(toValue, optional);
    super(mandatory, optional, importMandatory, importOptional);
    this.values = values;
  }

  matchKey(value: unknown): unknown {
    return textMatchKey(value);
  }

  /** Makes export write a value with a capital letter, such as `Card` for `card`; import reads either. */
  capitalized(): this {
    this.capital = true;
    return this;
  }

  exportFormat(value: unknown): string {
    if (typeof value !== 'string') return '';
    return this.capital ? capitalize(value) : value;
  }

  toRepoOneOf(input: T[] | undefined): T[] | undefined {
    return input && input.length > 0 ? input : undefined;
  }
}

/**
 * Number cell. Subclasses only set the lower bound; parsing, `matchKey`, and export format are shared.
 */
export abstract class NumberField extends Field {
  private readonly bound: (schema: z.ZodNumber) => z.ZodNumber;

  /**
   * @param name - field name used in error messages.
   * @param lowerBound - adds the lower bound check to a number schema.
   * @param decimals - the most decimals a value may have; any number, compared to 2 decimals, when not set.
   */
  constructor(
    private readonly name: string,
    lowerBound: (schema: z.ZodNumber) => z.ZodNumber,
    private readonly decimals?: number,
  ) {
    const bound = (schema: z.ZodNumber) =>
      decimals === undefined
        ? lowerBound(schema)
        : lowerBound(schema).multipleOf(10 ** -decimals, errorMaxDecimals(name, decimals));
    const schema = bound(
      z.number({
        // An empty field of a form is sent as `null`.
        error: (i) => (i.input == null ? errorRequired(name) : errorFormat(name, i.input, 'number')),
      }),
    );
    super(schema, schema.optional());
    this.bound = bound;
  }

  /**
   * Reads cells written in `formats.numberFormat`.
   * The error does not name a format, since the format may have been guessed.
   */
  schemaImport({ numberFormat }: Formats): z.ZodType {
    const schema = this.bound(
      z.number({
        error: (i) =>
          i.input === undefined ? errorRequired(this.name) : errorUnrecognized(this.name, i.input, 'number'),
      }),
    );
    return z.preprocess(parseNumber(numberFormat), this.isOptional ? schema.optional() : schema);
  }

  /** Numbers equal to 2 decimals, or to the decimals of the field, are the same: `10.5`, `10.50`, `10.501`. */
  matchKey(value: unknown): unknown {
    return typeof value === 'number' ? value.toFixed(this.decimals ?? 2) : value;
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }
}

/** Number greater than 0. */
export class PositiveNumberField extends NumberField {
  constructor(name: string, decimals?: number) {
    super(name, (schema) => schema.gt(0, errorPositive(name)), decimals);
  }
}

/** Any number: negative, zero, or positive. */
export class SignedNumberField extends NumberField {
  constructor(name: string, decimals?: number) {
    super(name, (schema) => schema, decimals);
  }
}

/** Number 0 or greater. */
export class NonNegativeNumberField extends NumberField {
  constructor(name: string, decimals?: number) {
    super(name, (schema) => schema.gte(0, errorNonNegative(name)), decimals);
  }
}

/**
 * Calendar date stored as `YYYY-MM-DD` text. Rejects other formats and impossible dates (e.g. `2026-02-30`).
 */
export class DateField extends Field {
  /** Type-only: adds `<key>_from` / `<key>_to` range filters to the filter DTO. */
  declare readonly rangeFilter: true;

  isNoFuture = false;
  /** The earliest date accepted, as `YYYY-MM-DD`; any date when not set. */
  earliest: string | undefined;

  /**
   * @param name - field name used in error messages.
   * @param now - clock for rules that compare with the current date, such as `noFuture`; the system clock by default.
   */
  constructor(
    private readonly name: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    const schema = z
      .string({ error: (i) => errorFormat(name, i.input, 'YYYY-MM-DD') })
      .min(1, { error: errorRequired(name), abort: true })
      .refine(isCalendarDate, {
        error: (i) => errorFormat(name, i.input, 'YYYY-MM-DD'),
      });
    const mandatory = z.preprocess(parseStringMandatory, schema);
    const optional = z.preprocess(parseStringOptional, schema.optional());
    super(mandatory, optional);
  }

  /**
   * Rejects dates after today's local calendar date, read from the clock on every check.
   * @returns the field instance for chaining.
   */
  noFuture(): this {
    this.isNoFuture = true;
    return this;
  }

  /**
   * Rejects dates before `earliest`.
   * @param earliest - the earliest date accepted, as `YYYY-MM-DD`.
   * @returns the field instance for chaining.
   */
  notBefore(earliest: string): this {
    this.earliest = earliest;
    return this;
  }

  get schema(): z.ZodType {
    return this.withRules(super.schema);
  }

  /**
   * Reads cells written in `formats.dateFormat` (or `YYYY-MM-DD`) and stores them as `YYYY-MM-DD`.
   * The error does not name a format, since the format may have been guessed.
   */
  schemaImport({ dateFormat }: Formats): z.ZodType {
    const schema = z
      .string()
      .min(1, { error: errorRequired(this.name), abort: true })
      .refine(isCalendarDate, { error: (i) => errorUnrecognized(this.name, i.input, 'date') });
    const parse = parseDate(dateFormat);
    return this.withRules(
      this.isOptional ? z.preprocess(parse, schema.optional()) : z.preprocess((v) => parse(v as string) ?? '', schema),
    );
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  /**
   * Adds the date rules turned on by `notBefore` and `noFuture` to a schema.
   * @param schema - schema that already checks the format.
   * @returns the schema with the rules.
   */
  private withRules(schema: z.ZodType): z.ZodType {
    let ruled = schema;
    const earliest = this.earliest;
    if (earliest !== undefined)
      ruled = ruled.refine((v) => typeof v !== 'string' || v >= earliest, {
        error: errorDateBefore(earliest),
      });
    if (this.isNoFuture)
      ruled = ruled.refine((v) => typeof v !== 'string' || v <= localDate(this.now()), {
        error: (i) => errorFutureDate(i.input as string),
      });
    return ruled;
  }

  toRepoRange(filter: Record<string, unknown>, name: string): { gte?: unknown; lte?: unknown } | undefined {
    const from = filter[`${name}_from`];
    const to = filter[`${name}_to`];
    const gte = typeof from === 'string' && from ? from : undefined;
    const lte = typeof to === 'string' && to ? to : undefined;
    return gte === undefined && lte === undefined ? undefined : { gte, lte };
  }
}

/**
 * Checks that a string is `YYYY-MM-DD` and names a real calendar day.
 * @param value - candidate date string.
 * @returns true when the date exists.
 */
function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * ISO 4217 currency code: three letters, stored uppercase, and one of the supported codes.
 * Filters by any of the given codes, case-insensitive.
 */
export class CurrencyCodeField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: string[];

  /**
   * @param name - field name used in error messages.
   * @param currencyCodes - supported currency codes; any other well-formed code is rejected.
   */
  constructor(name: string, currencyCodes: readonly string[]) {
    const supported = new Set(currencyCodes);
    const schema = z
      .string()
      .min(1, { error: errorRequired(name), abort: true })
      .regex(/^[A-Z]{3}$/, { error: (i) => errorFormat(name, i.input, 'USD'), abort: true })
      .refine((code) => supported.has(code), { error: (i) => errorUnsupportedCurrency(String(i.input)) });
    const mandatory = z.preprocess(parseCurrencyCodeMandatory, schema);
    const optional = z.preprocess(parseCurrencyCodeOptional, schema.optional());
    super(mandatory, optional);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  toRepoOneOf(input: string[] | undefined): string[] | undefined {
    const codes = input?.map((code) => code.trim().toUpperCase()).filter(Boolean);
    return codes && codes.length > 0 ? codes : undefined;
  }
}

/**
 * Code of what a side of a transfer is in: a currency of the catalog or a crypto currency. 2 to 10 letters and
 * digits, stored uppercase; which of the two lists the code belongs to is for the service to check.
 * Filters by any of the given codes, case-insensitive.
 */
export class AnyCurrencyCodeField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: string[];

  /** @param name - field name used in error messages. */
  constructor(name: string) {
    const schema = z
      .string()
      .min(1, { error: errorRequired(name), abort: true })
      .regex(/^[A-Z0-9]{2,10}$/, { error: (i) => errorFormat(name, i.input, 'USD') });
    const mandatory = z.preprocess(parseCurrencyCodeMandatory, schema);
    const optional = z.preprocess(parseCurrencyCodeOptional, schema.optional());
    super(mandatory, optional);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  toRepoOneOf(input: string[] | undefined): string[] | undefined {
    const codes = input?.map((code) => code.trim().toUpperCase()).filter(Boolean);
    return codes && codes.length > 0 ? codes : undefined;
  }
}

/** Code of a catalog row (country, broker): trimmed and upper-cased; a code not in the catalog is rejected. */
export class CatalogCodeField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: string[];

  /**
   * @param name - field name used in error messages.
   * @param codes - every code of the catalog.
   */
  constructor(name: string, codes: readonly string[]) {
    const known = new Set(codes);
    const schema = z
      .string()
      .min(1, { error: errorRequired(name), abort: true })
      .refine((code) => known.has(code), { error: (i) => errorUnknownCode(name, String(i.input)) });
    super(z.preprocess(parseCurrencyCodeMandatory, schema), z.preprocess(parseCurrencyCodeOptional, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  toRepoOneOf(input: string[] | undefined): string[] | undefined {
    const codes = input?.map((code) => code.trim().toUpperCase()).filter(Boolean);
    return codes && codes.length > 0 ? codes : undefined;
  }
}

/** Ticker of a stock: 1-6 letters or digits, optionally `.` or `-` and 1-4 more (AAPL, BRK.B, VOW3.DE, RDS-A). */
const TICKER = /^[A-Z0-9]{1,6}([.-][A-Z0-9]{1,4})?$/;

/** Stock ticker: trimmed and upper-cased; sorts as stored. */
export class TickerField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: string[];

  /** @param name - field name used in error messages. */
  constructor(name: string) {
    const schema = z
      .string()
      .min(1, { error: errorRequired(name), abort: true })
      .regex(TICKER, { error: (i) => errorFormat(name, i.input, 'AAPL') });
    super(z.preprocess(parseCurrencyCodeMandatory, schema), z.preprocess(parseCurrencyCodeOptional, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  toRepoOneOf(input: string[] | undefined): string[] | undefined {
    const tickers = input?.map((ticker) => ticker.trim().toUpperCase()).filter(Boolean);
    return tickers && tickers.length > 0 ? tickers : undefined;
  }
}

/**
 * The service a `ForeignIdField` points at, as the core service uses it: every `CrudService` is one.
 * `TRow` is the type of that service's rows.
 */
export interface ForeignIdSource<TRow extends { id: number } = { id: number }> {
  get(id: number): TRow | null;
  labelsBy(key: string): Map<number, string>;
  matchKey(key: string, value: unknown): unknown;
  createImported(input: Record<string, unknown>): Result<TRow>;
}

/**
 * Id of a row of another service, named there by its `labelKey` field (e.g. a category by its `name`).
 * Create, update, and filters take ids. Import and export use the label instead; `list` adds it next to the id.
 * The field only records which service it points at; it never calls it. The owning service does every lookup.
 * `TRow` is the type of that service's rows, inferred from `source`.
 */
export class ForeignIdField<
  TRow extends { id: number } = { id: number },
  TColorKey = undefined,
  TFilter = number,
  TIconKey = undefined,
> extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key; `TFilter` adds `null` where rows may point at nothing. */
  declare readonly filterInput: TFilter[];
  isAutoCreate = false;
  /** Id an import row gets when its cell is blank; `undefined` when the cell is required. */
  importDefaultId?: number;
  /** Field of the pointed rows whose value `list` adds as the color of the label; `undefined` for none. */
  colorKey: TColorKey = undefined as TColorKey;
  /** Field of the pointed rows whose value `list` adds as the icon of the label; `undefined` for none. */
  iconKey: TIconKey = undefined as TIconKey;
  private readonly labelSchema: z.ZodString;

  /**
   * @param name - field name used in error messages.
   * @param source - the service whose rows the id points at.
   * @param labelKey - field of that service's rows that names a row.
   */
  constructor(
    name: string,
    readonly source: ForeignIdSource<TRow>,
    readonly labelKey: keyof TRow & string,
  ) {
    const schema = z
      .number({ error: (i) => (i.input == null ? errorRequired(name) : errorFormat(name, i.input, 'id')) })
      .int({ error: (i) => errorFormat(name, i.input, 'id') });
    // Import reads the label; the service turns it into the id.
    const labelSchema = z.string().min(1, errorRequired(name));
    super(
      schema,
      schema.optional(),
      z.preprocess(parseStringMandatory, labelSchema),
      z.preprocess(parseStringOptional, labelSchema.optional()),
    );
    this.labelSchema = labelSchema;
  }

  /**
   * Lets import add a row for a label that matches no row.
   * @returns the field instance for chaining.
   */
  autoCreate(): this {
    this.isAutoCreate = true;
    return this;
  }

  /**
   * Import reads a blank cell, or a missing column, as `id`; create and update still require a value.
   * @param id - id of the row such imported rows point at.
   * @returns the field instance for chaining.
   */
  importDefault(id: number): this {
    this.importDefaultId = id;
    return this;
  }

  /**
   * Lets `list` add the color of the pointed row next to its label (`category_color`); a row pointing at the
   * `importDefault` row, such as the built-in Unknown, has none.
   * @param key - field of the pointed rows that holds the color.
   * @returns the field instance for chaining.
   */
  withColor(key: keyof TRow & string): ForeignIdField<TRow, string, TFilter, TIconKey> {
    const field = this as unknown as ForeignIdField<TRow, string, TFilter, TIconKey>;
    field.colorKey = key;
    return field;
  }

  /**
   * Lets `list` add the icon of the pointed row next to its label (`category_icon`); a row pointing at the
   * `importDefault` row, such as the built-in Unknown, has none.
   * @param key - field of the pointed rows that holds the icon.
   * @returns the field instance for chaining.
   */
  withIcon(key: keyof TRow & string): ForeignIdField<TRow, TColorKey, TFilter, string> {
    const field = this as unknown as ForeignIdField<TRow, TColorKey, TFilter, string>;
    field.iconKey = key;
    return field;
  }

  get isImportOptional(): boolean {
    return this.importDefaultId !== undefined || super.isImportOptional;
  }

  schemaImport(formats: Formats): z.ZodType {
    const id = this.importDefaultId;
    if (id === undefined) return super.schemaImport(formats);
    return z.preprocess(parseStringOptional, this.labelSchema.optional()).transform((label) => label ?? id);
  }

  /** The column is named without `_id`: `category` for `category_id`. */
  importName(key: string): string {
    return key.replace(/_id$/, '');
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }

  toRepoOneOf(input: TFilter[] | undefined): TFilter[] | undefined {
    return input && input.length > 0 ? input : undefined;
  }
}

/** @returns the text with its first letter in upper case. */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Comparison key of a text: trimmed, lower-cased, and in plural, so `Gift`, ` gifts` and `GIFTS` match.
 * Text in other languages is compared trimmed and lower-cased; pluralizing it never throws.
 * @param value - text, or anything else (compared as an empty text when not a string).
 * @returns the comparison key.
 */
export function textMatchKey(value: unknown): string {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return text ? pluralize(text) : '';
}

/**
 * The id of a record another record is linked to, or none: the record a fee was charged on, the original of a
 * refund. It is set through create and update only; a file never has it.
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
