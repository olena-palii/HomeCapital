import { z } from 'zod';
import {
  errorFormat,
  errorRequired,
  errorMaxLength,
  errorMinLength,
  errorPositive,
  errorUnsupportedCurrency,
  errorUnrecognized,
} from './errors';
import {
  parseStringMandatory,
  parseStringOptional,
  parseBool,
  parseAlias,
  parseNumber,
  parseCurrencyCodeMandatory,
  parseCurrencyCodeOptional,
  parseDate,
} from './parse';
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
  protected _optional = false;

  constructor(
    protected readonly schemaMandatory: z.ZodTypeAny,
    protected readonly schemaOptional: z.ZodTypeAny,
    protected readonly schemaImportMandatory: z.ZodTypeAny = schemaMandatory,
    protected readonly schemaImportOptional: z.ZodTypeAny = schemaOptional,
  ) {}

  /**
   * Marks the field as optional, switching `schema` and `schemaImport` to their optional variants.
   * @returns the field instance for chaining.
   */
  optional(): this {
    this._optional = true;
    return this;
  }

  /** Zod schema used for create/update validation; resolves to the optional variant when `optional()` was called. */
  get schema(): z.ZodTypeAny {
    return this._optional ? this.schemaOptional : this.schemaMandatory;
  }

  /**
   * Zod schema used for CSV import validation; applies any preprocessing aliases or coercions defined by the subclass.
   * @param formats - date and number formats of the imported file; used by fields that read dates or numbers.
   */
  schemaImport(formats: Formats): z.ZodTypeAny {
    void formats;
    return this._optional ? this.schemaImportOptional : this.schemaImportMandatory;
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
  constructor(name: string, maxLength: number, minLength?: number) {
    const base = z.string().max(maxLength, errorMaxLength(name, maxLength));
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

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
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

  constructor(name: string, values: readonly [T, ...T[]], aliases?: Record<string, T>) {
    const schema = z.enum(values, {
      error: (i) => errorFormat(name, i.input, values.join(' | ')),
    });
    const mandatory = z.preprocess(parseStringMandatory, schema);
    const optional = z.preprocess(parseStringOptional, schema.optional());
    const importMandatory = z.preprocess(parseAlias(aliases), mandatory);
    const importOptional = z.preprocess(parseAlias(aliases), optional);
    super(mandatory, optional, importMandatory, importOptional);
    this.values = values;
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  toRepoOneOf(input: T[] | undefined): T[] | undefined {
    return input && input.length > 0 ? input : undefined;
  }
}

export class PositiveNumberField extends Field {
  constructor(private readonly name: string) {
    const schema = z
      .number({
        error: (i) => errorFormat(name, i.input, 'number'),
      })
      .gt(0, errorPositive(name));
    super(schema, schema.optional());
  }

  /**
   * Reads cells written in `formats.numberFormat`.
   * The error does not name a format, since the format may have been guessed.
   */
  schemaImport({ numberFormat }: Formats): z.ZodTypeAny {
    const schema = z
      .number({
        error: (i) =>
          i.input === undefined ? errorRequired(this.name) : errorUnrecognized(this.name, i.input, 'number'),
      })
      .gt(0, errorPositive(this.name));
    return z.preprocess(parseNumber(numberFormat), this._optional ? schema.optional() : schema);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }
}

/**
 * Calendar date stored as `YYYY-MM-DD` text. Rejects other formats and impossible dates (e.g. `2026-02-30`).
 */
export class DateField extends Field {
  /** Type-only: adds `<key>_from` / `<key>_to` range filters to the filter DTO. */
  declare readonly rangeFilter: true;

  constructor(private readonly name: string) {
    const schema = z.string().refine(isCalendarDate, {
      error: (i) => errorFormat(name, i.input, 'YYYY-MM-DD'),
    });
    const mandatory = z.preprocess(parseStringMandatory, schema);
    const optional = z.preprocess(parseStringOptional, schema.optional());
    super(mandatory, optional);
  }

  /**
   * Reads cells written in `formats.dateFormat` (or `YYYY-MM-DD`) and stores them as `YYYY-MM-DD`.
   * The error does not name a format, since the format may have been guessed.
   */
  schemaImport({ dateFormat }: Formats): z.ZodTypeAny {
    const schema = z.string().refine(isCalendarDate, { error: (i) => errorUnrecognized(this.name, i.input, 'date') });
    const parse = parseDate(dateFormat);
    return this._optional
      ? z.preprocess(parse, schema.optional())
      : z.preprocess((v) => parse(v as string) ?? '', schema);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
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
