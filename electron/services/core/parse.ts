import { booleanYesTypes, booleanNoTypes } from './enums';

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

export function parseNumber(v: string | undefined): number | string | undefined {
  const trimmed = v?.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : trimmed;
}
