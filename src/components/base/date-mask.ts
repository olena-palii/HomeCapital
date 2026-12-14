/**
 * The text a date field keeps of what was typed or pasted
 * ([user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields)): up to 8 digits, with the dashes of
 * `YYYY-MM-DD` after the 4th and the 6th.
 */
export function filterDate(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6)].filter(Boolean).join('-');
}

/** The day of a `YYYY-MM-DD` text, or `undefined` while it is not a whole valid date. */
export function dayOf(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  // `new Date` reads years 0 to 99 as 1900 to 1999, so the year is checked too.
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}
