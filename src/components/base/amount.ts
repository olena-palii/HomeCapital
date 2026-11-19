/**
 * The text an amount field keeps of what was typed or pasted
 * ([user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields)): digits and the first decimal
 * point; a comma counts as a point, and every other character is dropped.
 */
export function filterAmount(text: string): string {
  let point = false;
  let kept = '';
  for (const char of text.replace(/,/g, '.')) {
    if (char >= '0' && char <= '9') kept += char;
    else if (char === '.' && !point) {
      point = true;
      kept += char;
    }
  }
  return kept;
}
