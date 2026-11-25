import { booleanYesTypes, booleanNoTypes } from './enums';
import { DEFAULT_DATE_FORMAT, readDate, readNumber } from './formats';
import type { NumberFormat } from './formats';

/** A text value trimmed, and none as `''`; a value that is not text is returned as it is, so the schema reports it. */
export function parseStringMandatory(v: unknown): unknown {
  if (v == null) return '';
  return typeof v === 'string' ? v.trim() : v;
}

/** A text value trimmed, and none or blank as `undefined`; a value that is not text is returned as it is. */
export function parseStringOptional(v: unknown): unknown {
  if (typeof v !== 'string') return v ?? undefined;
  return v.trim() || undefined;
}

export function parseCurrencyCodeMandatory(v: unknown): unknown {
  const code = parseStringMandatory(v);
  return typeof code === 'string' ? code.toUpperCase() : code;
}

export function parseCurrencyCodeOptional(v: unknown): unknown {
  const code = parseStringOptional(v);
  return typeof code === 'string' ? code.toUpperCase() : code;
}

export function parseBool(v: string | undefined): boolean | string | undefined {
  const trimmed = v?.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (booleanYesTypes.includes(lower)) return true;
  if (booleanNoTypes.includes(lower)) return false;
  return trimmed;
}

/**
 * Reads a number cell written in `format`. A value that does not fit is returned trimmed, so the schema reports it.
 * @param format - number format of the cell.
 */
export function parseNumber(format: NumberFormat) {
  return (v: string | undefined): number | string | undefined => {
    const trimmed = v?.trim();
    if (!trimmed) return undefined;
    return readNumber(trimmed, format) ?? trimmed;
  };
}

/**
 * Reads a date cell written in `format` as `YYYY-MM-DD`. A value that does not parse is returned trimmed, so the schema reports it.
 * @param format - dayjs format of the cell.
 */
export function parseDate(format: string) {
  return (v: string | undefined): string | undefined => {
    const trimmed = v?.trim();
    if (!trimmed) return undefined;
    // A year-first date is read whatever the format, with or without a time.
    return readDate(trimmed, format) ?? readDate(trimmed, DEFAULT_DATE_FORMAT) ?? trimmed;
  };
}
