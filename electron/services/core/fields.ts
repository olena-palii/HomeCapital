import { z } from 'zod';
import { errorFormat, errorRequired, errorMaxLength, errorMinLength } from './errors';
import { parseStringMandatory, parseStringOptional, parseBool, parseAlias } from './parse';
import { booleanTypes } from './enums';

type YesNoAll = 'yes' | 'no' | 'all';

type FilterInputOf<F> = F extends BooleanField ? YesNoAll : F extends EnumField<infer T> ? T : never;

export type FilterDtoOf<Fields extends Record<string, Field>> = {
  [K in keyof Fields as FilterInputOf<Fields[K]> extends never ? never : K]?: FilterInputOf<Fields[K]>;
} & { search?: string };

export type FieldsOf<TRow> = {
  [K in Exclude<keyof TRow, 'id' | 'created_at'>]: Field;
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

  /** Zod schema used for CSV import validation; applies any preprocessing aliases or coercions defined by the subclass. */
  get schemaImport(): z.ZodTypeAny {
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

  toRepoFilter(input: unknown): boolean | undefined {
    const v = input as YesNoAll | undefined;
    return v === undefined || v === 'all' ? undefined : v === 'yes';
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

  toRepoFilter(input: unknown): T | undefined {
    return input as T | undefined;
  }
}
