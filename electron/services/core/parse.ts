import { booleanYesTypes, booleanNoTypes } from './enums';
import { readDate, readNumber } from './formats';
import type { NumberFormat } from './formats';

export function parseStringMandatory(v: string | undefined): string {
  const trimmed = v?.trim();
  return trimmed || '';
}

export function parseStringOptional(v: string | undefined): string | undefined {
  const trimmed = v?.trim();
  return trimmed || undefined;
}

export function parseCurrencyCodeMandatory(v: string | undefined): string {
  return parseStringMandatory(v).toUpperCase();
}

export function parseCurrencyCodeOptional(v: string | undefined): string | undefined {
  return parseStringOptional(v)?.toUpperCase();
}

export function parseAlias(aliases?: Record<string, string>) {
  return (v: string | undefined): string | undefined => {
    const trimmed = v?.trim();
    if (!trimmed) return undefined;
    return aliases?.[trimmed.toLowerCase()] ?? trimmed;
  };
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
    return readDate(trimmed, format) ?? trimmed;
  };
}
