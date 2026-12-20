import { booleanYesTypes, booleanNoTypes } from './enums';
import { DEFAULT_DATE_FORMAT, readDate, readNumber } from './formats';
import type { NumberFormat } from './formats';

export function parseStringMandatory(v: unknown): unknown {
  if (v == null) return '';
  return typeof v === 'string' ? v.trim() : v;
}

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

export function parseNumber(format: NumberFormat) {
  return (v: string | undefined): number | string | undefined => {
    const trimmed = v?.trim();
    if (!trimmed) return undefined;
    return readNumber(trimmed, format) ?? trimmed;
  };
}

export function parseDate(dayjsFormat: string) {
  return (v: string | undefined): string | undefined => {
    const trimmed = v?.trim();
    if (!trimmed) return undefined;
    return readDate(trimmed, dayjsFormat) ?? readYearFirstDate(trimmed) ?? trimmed;
  };
}

function readYearFirstDate(trimmed: string): string | undefined {
  return readDate(trimmed, DEFAULT_DATE_FORMAT);
}
