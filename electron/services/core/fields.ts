import { z } from 'zod';
import pluralize from 'pluralize';
import {
  capitalize,
  errorFormat,
  errorDateBefore,
  errorFutureDate,
  errorRequired,
  errorMaxLength,
  errorMinLength,
  errorPositive,
  errorMaxDecimals,
  errorNonNegative,
  errorWholeNumber,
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

type WithoutIdSuffix<K extends string> = K extends `${infer B}_id` ? B : K;

export type LabelsOf<F extends Record<string, Field>> = {
  [K in keyof F & string as F[K] extends { labelKey: string } ? WithoutIdSuffix<K> : never]: string | null;
} & {
  [K in keyof F & string as F[K] extends { colorKey: string } ? `${WithoutIdSuffix<K>}_color` : never]: string | null;
} & {
  [K in keyof F & string as F[K] extends { iconKey: string } ? `${WithoutIdSuffix<K>}_icon` : never]: string | null;
};

export type FieldsOf<TRow> = {
  [K in Exclude<keyof TRow, 'id' | 'created_at' | 'updated_at' | 'origin'>]: Field;
};

export type SortFieldsOf<TRow> = readonly (keyof TRow)[];

export type CreateInputOf<TFields extends Record<string, Field>> = {
  [K in keyof TFields]?: unknown;
};

export abstract class Field {
  isOptional = false;
  isNullable = false;
  isUnique = false;
  defaultValue: unknown = undefined;
  isImported = true;

  constructor(
    protected readonly schemaMandatory: z.ZodType,
    protected readonly schemaOptional: z.ZodType,
    protected readonly schemaImportMandatory: z.ZodType = schemaMandatory,
    protected readonly schemaImportOptional: z.ZodType = schemaOptional,
  ) {}

  optional(): this {
    this.isOptional = true;
    return this;
  }

  nullable(): this {
    this.isNullable = true;
    return this.optional();
  }

  default(valueForNewRows: unknown): this {
    this.defaultValue = valueForNewRows;
    return this.optional();
  }

  unique(): this {
    this.isUnique = true;
    return this;
  }

  get isImportOptional(): boolean {
    return this.isOptional;
  }

  get schema(): z.ZodType {
    return this.isOptional ? this.schemaOptional : this.schemaMandatory;
  }

  schemaImport(formats: Formats): z.ZodType {
    void formats;
    return this.isOptional ? this.schemaImportOptional : this.schemaImportMandatory;
  }

  importName(key: string): string {
    return key;
  }

  matchKey(value: unknown): unknown {
    return value;
  }

  abstract exportFormat(value: unknown): string;

  toRepoFilter(inputUnderFieldKey: unknown): unknown {
    void inputUnderFieldKey;
    return undefined;
  }

  toRepoOneOf(inputUnderFieldKey: unknown): readonly unknown[] | undefined {
    void inputUnderFieldKey;
    return undefined;
  }

  toRepoRange(wholeFilter: Record<string, unknown>, fieldKey: string): { gte?: unknown; lte?: unknown } | undefined {
    void wholeFilter;
    void fieldKey;
    return undefined;
  }
}

export class StringField extends Field {
  declare readonly filterInput: string[];

  constructor(name: string, maxLength?: number, minLength?: number) {
    const base = maxLength === undefined ? z.string() : z.string().max(maxLength, errorMaxLength(name, maxLength));
    let mandatoryBase = base;
    if (minLength && minLength > 1) mandatoryBase = base.min(minLength, errorMinLength(name, minLength));
    else mandatoryBase = base.min(1, errorRequired(name));
    const mandatory = z.preprocess(parseStringMandatory, mandatoryBase);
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

  toRepoOneOf(input: string[] | undefined): string[] | undefined {
    const values = input?.map((value) => value.trim()).filter(Boolean);
    return values && values.length > 0 ? values : undefined;
  }
}

export class BooleanField extends Field {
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
  declare readonly filterInput: T[];
  readonly values: readonly T[];
  private asStored = false;

  constructor(name: string, values: readonly [T, ...T[]], expectedInErrors = values.join(' | ')) {
    const schema = z.enum(values, {
      error: (i) => errorFormat(name, i.input, expectedInErrors),
    });
    const mandatory = z.preprocess(parseStringMandatory, schema);
    const optional = z.preprocess(parseStringOptional, schema.optional());
    const valueByMatchKey = new Map(values.map((v) => [textMatchKey(v), v]));
    const valueWithSameMatchKey = (v: unknown) =>
      typeof v === 'string' ? (valueByMatchKey.get(textMatchKey(v)) ?? v) : v;
    const importMandatory = z.preprocess(valueWithSameMatchKey, mandatory);
    const importOptional = z.preprocess(valueWithSameMatchKey, optional);
    super(mandatory, optional, importMandatory, importOptional);
    this.values = values;
  }

  matchKey(value: unknown): unknown {
    return textMatchKey(value);
  }

  verbatim(): this {
    this.asStored = true;
    return this;
  }

  exportFormat(value: unknown): string {
    if (typeof value !== 'string') return '';
    return this.asStored ? value : capitalize(value);
  }

  toRepoOneOf(input: T[] | undefined): T[] | undefined {
    return input && input.length > 0 ? input : undefined;
  }
}

export abstract class NumberField extends Field {
  private readonly bound: (schema: z.ZodNumber) => z.ZodNumber;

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
        error: (i) => (isEmptyFormField(i.input) ? errorRequired(name) : errorFormat(name, i.input, 'number')),
      }),
    );
    super(schema, schema.optional());
    this.bound = bound;
  }

  schemaImport({ numberFormat }: Formats): z.ZodType {
    const schema = this.bound(
      z.number({
        error: (i) =>
          i.input === undefined ? errorRequired(this.name) : errorUnrecognized(this.name, i.input, 'number'),
      }),
    );
    return z.preprocess(parseNumber(numberFormat), this.isOptional ? schema.optional() : schema);
  }

  matchKey(value: unknown): unknown {
    return typeof value === 'number' ? value.toFixed(this.decimals ?? DEFAULT_MATCH_DECIMALS) : value;
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }
}

export class PositiveNumberField extends NumberField {
  constructor(name: string, decimals?: number) {
    super(name, (schema) => schema.gt(0, errorPositive(name)), decimals);
  }
}

export class SignedNumberField extends NumberField {
  constructor(name: string, decimals?: number) {
    super(name, (schema) => schema, decimals);
  }
}

export class WholeNumberField extends NumberField {
  constructor(name: string) {
    super(name, (schema) => schema.int(errorWholeNumber(name)));
  }
}

export class NonNegativeNumberField extends NumberField {
  constructor(name: string, decimals?: number) {
    super(name, (schema) => schema.gte(0, errorNonNegative(name)), decimals);
  }
}

const DEFAULT_MATCH_DECIMALS = 2;

function isEmptyFormField(input: unknown): boolean {
  return input == null;
}

const dateFieldsWithFutureCheckWaived = new Set<string>();

export function withoutFutureCheck<T>(dateFieldNames: readonly string[], run: () => T): T {
  const added = dateFieldNames.filter((name) => !dateFieldsWithFutureCheckWaived.has(name));
  for (const name of added) dateFieldsWithFutureCheckWaived.add(name);
  try {
    return run();
  } finally {
    for (const name of added) dateFieldsWithFutureCheckWaived.delete(name);
  }
}

export class DateField extends Field {
  declare readonly rangeFilter: true;

  isNoFuture = false;
  earliest: string | undefined;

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

  noFuture(): this {
    this.isNoFuture = true;
    return this;
  }

  notBefore(earliest: string): this {
    this.earliest = earliest;
    return this;
  }

  get schema(): z.ZodType {
    return this.withRules(super.schema);
  }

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

  private withRules(schema: z.ZodType): z.ZodType {
    let ruled = schema;
    const earliest = this.earliest;
    if (earliest !== undefined)
      ruled = ruled.refine((v) => typeof v !== 'string' || v >= earliest, {
        error: errorDateBefore(earliest),
      });
    if (this.isNoFuture)
      ruled = ruled.refine(
        (v) => typeof v !== 'string' || dateFieldsWithFutureCheckWaived.has(this.name) || v <= localDate(this.now()),
        {
          error: (i) => errorFutureDate(i.input as string),
        },
      );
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

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export class CurrencyCodeField extends Field {
  declare readonly filterInput: string[];

  constructor(name: string, supportedCodes: readonly string[]) {
    const supported = new Set(supportedCodes);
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

export class CatalogCodeField extends Field {
  declare readonly filterInput: string[];

  constructor(name: string, catalogCodes: readonly string[]) {
    const known = new Set(catalogCodes);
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

const TICKER_WITH_OPTIONAL_CLASS_OR_EXCHANGE = /^[A-Z0-9]{1,6}([.-][A-Z0-9]{1,4})?$/;

export class TickerField extends Field {
  declare readonly filterInput: string[];

  constructor(name: string) {
    const schema = z
      .string()
      .min(1, { error: errorRequired(name), abort: true })
      .regex(TICKER_WITH_OPTIONAL_CLASS_OR_EXCHANGE, { error: (i) => errorFormat(name, i.input, 'AAPL') });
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

export interface ForeignIdSource<TRow extends { id: number } = { id: number }> {
  get(id: number): TRow | null;
  labelsBy(key: string): Map<number, string>;
  matchKey(key: string, value: unknown): unknown;
  createImported(input: Record<string, unknown>): Result<TRow>;
}

export class ForeignIdField<
  TRow extends { id: number } = { id: number },
  TColorKey = undefined,
  TFilter = number,
  TIconKey = undefined,
> extends Field {
  declare readonly filterInput: TFilter[];
  isAutoCreate = false;
  importDefaultId?: number;
  colorKey: TColorKey = undefined as TColorKey;
  iconKey: TIconKey = undefined as TIconKey;
  private readonly importLabelSchema: z.ZodString;

  constructor(
    name: string,
    readonly source: ForeignIdSource<TRow>,
    readonly labelKey: keyof TRow & string,
  ) {
    const schema = z
      .number({ error: (i) => (isEmptyFormField(i.input) ? errorRequired(name) : errorFormat(name, i.input, 'id')) })
      .int({ error: (i) => errorFormat(name, i.input, 'id') });
    const importLabelSchema = z.string().min(1, errorRequired(name));
    super(
      schema,
      schema.optional(),
      z.preprocess(parseStringMandatory, importLabelSchema),
      z.preprocess(parseStringOptional, importLabelSchema.optional()),
    );
    this.importLabelSchema = importLabelSchema;
  }

  autoCreate(): this {
    this.isAutoCreate = true;
    return this;
  }

  importDefault(id: number): this {
    this.importDefaultId = id;
    return this;
  }

  withColor(colorFieldOfPointedRows: keyof TRow & string): ForeignIdField<TRow, string, TFilter, TIconKey> {
    const field = this as unknown as ForeignIdField<TRow, string, TFilter, TIconKey>;
    field.colorKey = colorFieldOfPointedRows;
    return field;
  }

  withIcon(iconFieldOfPointedRows: keyof TRow & string): ForeignIdField<TRow, TColorKey, TFilter, string> {
    const field = this as unknown as ForeignIdField<TRow, TColorKey, TFilter, string>;
    field.iconKey = iconFieldOfPointedRows;
    return field;
  }

  get isImportOptional(): boolean {
    return this.importDefaultId !== undefined || super.isImportOptional;
  }

  schemaImport(formats: Formats): z.ZodType {
    const id = this.importDefaultId;
    if (id === undefined) return super.schemaImport(formats);
    return z.preprocess(parseStringOptional, this.importLabelSchema.optional()).transform((label) => label ?? id);
  }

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

export function textMatchKey(value: unknown): string {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return text ? pluralize(text) : '';
}

export class RecordIdField extends Field {
  declare readonly filterInput: number[];
  override isImported = false;

  constructor(name: string) {
    const schema = z
      .number({ error: (i) => errorFormat(name, i.input, 'id') })
      .int({ error: (i) => errorFormat(name, i.input, 'id') });
    const nullAsLeftOut = (value: unknown): unknown => value ?? undefined;
    super(z.preprocess(nullAsLeftOut, schema), z.preprocess(nullAsLeftOut, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }

  toRepoOneOf(input: number[] | undefined): number[] | undefined {
    return input && input.length > 0 ? input : undefined;
  }
}
