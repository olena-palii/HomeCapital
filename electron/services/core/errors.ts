function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function errorFormat(name: string, value: unknown, expectedFormat: string): string {
  return `Invalid ${name}: ${String(value).trim()}. Expected format: ${expectedFormat}`;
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
