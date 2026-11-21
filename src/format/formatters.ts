import dayjs from 'dayjs';
import pluralize from 'pluralize';
import { formatConfigs } from './configs';

/**
 * Number with grouped digits and a fixed number of decimals, with the separators of `formatConfigs`. A negative
 * value has ASCII minus; a value that rounds to zero has no sign.
 * @param value - the number.
 * @param decimals - digits after the decimal separator.
 */
export function formatNumber(value: number, decimals: number): string {
  const format = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const parts = format.formatToParts(value);
  const zero = parts.every((part) =>
    part.type === 'integer' || part.type === 'fraction' ? /^0+$/.test(part.value) : true,
  );
  return parts
    .filter((part) => !(zero && part.type === 'minusSign'))
    .map((part) => {
      if (part.type === 'group') return formatConfigs.groupSeparator;
      if (part.type === 'decimal') return formatConfigs.decimalSeparator;
      return part.value;
    })
    .join('');
}

/**
 * Amount as shown to the user: `1,234.50`.
 * @param value - the amount.
 */
export function formatAmount(value: number): string {
  return formatNumber(value, formatConfigs.amountDecimals);
}

/**
 * Percentage as shown to the user: `12.3%`.
 * @param value - the percentage, 0–100 as the backend returns it.
 */
export function formatPercent(value: number): string {
  return `${formatNumber(value, formatConfigs.percentDecimals)}%`;
}

/**
 * Date as shown to the user, in the `formatConfigs.date` pattern.
 * @param isoDate - a stored date, `YYYY-MM-DD`.
 */
export function formatDate(isoDate: string): string {
  return dayjs(isoDate).format(formatConfigs.date);
}

/**
 * Word in the form that agrees with a count, without the count: `is` / `are`, `record` / `records`.
 * @param word - the word in the singular.
 * @param count - the number it agrees with.
 */
export function agree(word: string, count: number): string {
  return pluralize(word, count);
}

/**
 * Count with a noun that agrees with it: `1 record`, `1,234 records`.
 * @param count - the number of things.
 * @param noun - the noun in the singular.
 */
export function countOf(count: number, noun: string): string {
  return `${formatNumber(count, 0)} ${agree(noun, count)}`;
}

/**
 * Long text as a table cell shows it: cut to `formatConfigs.cutLength` characters with "...".
 * @param text - the whole text.
 * @returns the text as is when it is not longer.
 */
export function cutText(text: string): string {
  return text.length > formatConfigs.cutLength ? `${text.slice(0, formatConfigs.cutLength)}...` : text;
}
