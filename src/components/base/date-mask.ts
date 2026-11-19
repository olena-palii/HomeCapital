/**
 * The text a date field keeps of what was typed or pasted
 * ([user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields)): up to 8 digits, with the dashes of
 * `YYYY-MM-DD` after the 4th and the 6th.
 */
export function filterDate(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6)].filter(Boolean).join('-');
}
