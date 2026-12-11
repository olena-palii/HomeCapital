export type Issue = { field?: string; message: string };
export type Result<T> = { ok: true; data: T } | { ok: false; issues: Issue[] };

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "original_amount" as a person reads it: "Original amount"; "category_id": "Category". */
function readable(name: string): string {
  return capitalize(name.replace(/_id$/, '').replace(/_/g, ' '));
}

export function errorFormat(name: string, value: unknown, expectedFormat: string): string {
  return `Invalid ${name}: ${String(value).trim()}. Expected format: ${expectedFormat}`;
}

export function errorUnrecognized(name: string, value: unknown, kind: 'date' | 'number' | 'time'): string {
  return `Invalid ${name}: ${String(value).trim()}. Cannot recognize the ${kind} format`;
}

export function errorRequired(name: string): string {
  return `${readable(name)} is required`;
}

export function errorMaxLength(name: string, max: number): string {
  return `${readable(name)} must be ${max} characters or less`;
}

export function errorMinLength(name: string, min: number): string {
  return `${readable(name)} must be at least ${min} characters`;
}

export const errorDuplicate = 'Duplicate entry';

export function errorSortColumn(column: string, sortable: readonly string[]): string {
  return `Cannot sort by "${column}". Sortable columns: ${sortable.join(', ')}`;
}

export function errorNotFound(id?: number): string {
  return id === undefined ? 'Not found' : `Not found id=${id}`;
}

export function errorUnknownCode(name: string, code: string): string {
  return `Unknown ${name}: ${code}`;
}

export function errorUnsupportedCurrency(code: string): string {
  return `Unsupported currency: ${code}`;
}

export function errorSameCurrency(code: string): string {
  return `Cannot convert ${code} to ${code}: currencies must differ`;
}

export function errorPositive(name: string): string {
  return `${readable(name)} must be greater than 0`;
}

export function errorNonNegative(name: string): string {
  return `${readable(name)} must be 0 or greater`;
}

export function errorWholeNumber(name: string): string {
  return `${readable(name)} must be a whole number`;
}

export function errorMaxDecimals(name: string, max: number): string {
  return `${readable(name)} must have ${max} decimals or less`;
}

export const errorLastDefault = 'At least one currency must stay default';

export const errorImmutableCategory = 'Unknown is an immutable built-in category';

export const errorBuiltInCategoryName = 'Unknown is a built-in category name';

export function errorDateBefore(earliest: string): string {
  return `Date cannot be before ${earliest}`;
}

export function errorFutureDate(date: string): string {
  return `Date cannot be in the future: ${date}`;
}

export const errorRowOrder = 'Row order is not recognized';

export function errorFutureTime(date: string, time: string): string {
  return `Time cannot be in the future: ${date} ${time}`;
}

export const errorBatchUpdateNotSupported = 'Batch update is not supported';

export function errorBatchFieldNotSupported(field: string): string {
  return `${errorBatchUpdateNotSupported} for ${field} field`;
}

export const errorExportColumnsRequired = 'Export columns are required';

export function errorUnknownExportColumn(column: string): string {
  return `Unknown export column: ${column}`;
}

export function errorDuplicateExportColumn(column: string): string {
  return `Duplicate export column: ${column}`;
}

export function errorRateNotFound(from: string, to: string, date: string): string {
  return `No rate for ${from} to ${to} on ${date}`;
}

export function errorReferenced(table: string, referencedBy: string): string {
  return `${capitalize(table)} with related ${referencedBy} cannot be deleted.\nPlease delete or reassign the ${referencedBy} first.`;
}

export function errorUnknownReference(name: string, text: string): string {
  return `Unknown ${name}: ${text}`;
}

export function errorNotDefaultCurrency(code: string): string {
  return `Currency ${code} is not a default currency`;
}

export const errorDateOrder = 'Date from cannot be later than date to';

export const errorYearOrder = 'Year from cannot be later than year to';

export const errorNotPng = 'The image is not a PNG';
