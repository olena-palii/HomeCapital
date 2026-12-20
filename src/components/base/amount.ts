export function filterAmount(text: string): string {
  return unsigned(text);
}

export function filterSignedAmount(text: string): string {
  return (/^\s*[-\u2212]/.test(text) ? '-' : '') + unsigned(text);
}

function unsigned(text: string): string {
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
