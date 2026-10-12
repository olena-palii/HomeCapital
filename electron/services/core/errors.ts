function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function errorFormat(name: string, value: unknown, expectedFormat: string): string {
  return `Invalid ${name}: ${String(value).trim()}. Expected format: ${expectedFormat}`;
}

export function errorUnrecognized(name: string, value: unknown, kind: 'date' | 'number'): string {
  return `Invalid ${name}: ${String(value).trim()}. Cannot recognize the ${kind} format`;
}

export function errorRequired(name: string): string {
  return `${capitalize(name)} is required`;
}

export function errorMaxLength(name: string, max: number): string {
  return `${capitalize(name)} must be ${max} characters or less`;
}

export function errorMinLength(name: string, min: number): string {
  return `${capitalize(name)} must be at least ${min} characters`;
}

export const errorDuplicate = 'Duplicate entry';

export function errorNotFound(id?: number): string {
  return id === undefined ? 'Not found' : `Not found id=${id}`;
}

export function errorUnsupportedCurrency(code: string): string {
  return `Unsupported currency: ${code}`;
}

export function errorSameCurrency(code: string): string {
  return `Cannot convert ${code} to ${code}: currencies must differ`;
}

export function errorPositive(name: string): string {
  return `${capitalize(name)} must be greater than 0`;
}

export function errorFutureDate(date: string): string {
  return `Date cannot be in the future: ${date}`;
}

export const errorBatchUpdateNotSupported = 'Batch update is not supported';

export function errorRateNotFound(from: string, to: string, date: string): string {
  return `No rate for ${from} to ${to} on ${date}`;
}
