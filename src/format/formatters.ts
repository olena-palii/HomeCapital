import dayjs from 'dayjs';
import pluralize from 'pluralize';
import { formatConfigs } from './configs';

/**
 * Number with grouped digits and a fixed number of decimals, with the separators of `formatConfigs`. A negative
 * value has ASCII minus; a value that rounds to zero has no sign.
 * @param value - the number.
 * @param decimals - digits after the decimal separator, at most.
 * @param minDecimals - digits after the decimal separator, at least; trailing zeros past them are dropped.
 */
export function formatNumber(value: number, decimals: number, minDecimals = decimals): string {
  const format = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: decimals,
  });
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
 * Quantity of a crypto currency as shown to the user: two to eight decimals, without zeros after the second:
 * `100.00`, `0.00012345`.
 * @param value - the quantity.
 */
export function formatQuantity(value: number): string {
  return formatNumber(value, formatConfigs.quantityDecimals, formatConfigs.amountDecimals);
}

/**
 * Rate as shown to the user: up to six decimals without trailing zeros, `48.9`, `0.020449`.
 * @param value - the rate.
 */
export function formatRate(value: number): string {
  return formatNumber(value, formatConfigs.rateDecimals, 0);
}

/**
 * A formatted amount with the currency symbol after a space: `147.7k ₴`, `700.67 €`.
 * @param amount - the amount as `formatAmount` or `formatCompactAmount` shows it.
 * @param symbol - the currency symbol.
 */
export function withSymbol(amount: string, symbol: string): string {
  return `${amount} ${symbol}`;
}

/**
 * Amount shortened to thousands, millions, or billions: `801`, `1k`, `147.7k`, `1.22M`, `2.5B`.
 * Below 1,000 a whole number; in `k` one decimal; in `M` and `B` two; trailing zeros dropped.
 * @param value - the amount.
 */
export function formatCompactAmount(value: number): string {
  // A unit is left for the next one when the value, rounded to the unit's decimals, reaches 1,000 of it: 999.49
  // stays 999, while 999.5 is 1k and 999,950 is 1M, not 1,000k.
  const units = formatConfigs.compactUnits;
  let index = 0;
  while (index < units.length - 1 && roundTo(Math.abs(value) / units[index].size, units[index].decimals) >= 1000) {
    index += 1;
  }
  const unit = units[index];
  return `${dropTrailingZeros(formatNumber(value / unit.size, unit.decimals))}${unit.suffix}`;
}

function roundTo(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

/** `150.00` → `150`, `1.50` → `1.5`: zeros at the end of the decimals and a separator left without decimals. */
function dropTrailingZeros(number: string): string {
  const separator = formatConfigs.decimalSeparator;
  if (!number.includes(separator)) return number;
  const trimmed = number.replace(/0+$/, '');
  return trimmed.endsWith(separator) ? trimmed.slice(0, -separator.length) : trimmed;
}

/**
 * Percentage as shown to the user: `12.3%`.
 * @param value - the percentage, 0–100 as the backend returns it.
 */
export function formatPercent(value: number): string {
  return `${formatNumber(value, formatConfigs.percentDecimals)}%`;
}

/**
 * Percentage of a change, with `+` above zero: `+12.3%`, `-4.0%`, `0.0%`.
 * @param value - the percentage, as the backend returns it.
 */
export function formatSignedPercent(value: number): string {
  return `${plus(value)}${formatPercent(value)}`;
}

/**
 * Amount of a change with its currency symbol, with `+` above zero: `+1,234.50 €`, `-20.00 €`.
 * @param value - the amount.
 * @param symbol - the currency symbol.
 */
export function formatSignedAmount(value: number, symbol: string): string {
  return `${plus(value)}${withSymbol(formatAmount(value), symbol)}`;
}

/**
 * Shortened amount of a change with its currency symbol, with `+` above zero: `+147.7k ₴`, `-1.22M ₴`.
 * @param value - the amount.
 * @param symbol - the currency symbol.
 */
export function formatSignedCompactAmount(value: number, symbol: string): string {
  return `${plus(value)}${withSymbol(formatCompactAmount(value), symbol)}`;
}

/**
 * A difference between two amounts, with `+` above zero: `+150.00`, `-50.00`, `0.00`.
 * @param value - the difference, at two decimals.
 */
export function formatDifference(value: number): string {
  return `${plus(value)}${formatAmount(value)}`;
}

/** The sign a formatted number lacks: `+` above zero. */
function plus(value: number): string {
  return value > 0 ? '+' : '';
}

/**
 * Percentage that may be a small share, such as the fees of a record: one decimal from 0.1, two below 0.1
 * (`0.04%`), three below 0.01 (`0.004%`), and `0%` below 0.001.
 * @param value - the percentage, 0–100 as the backend returns it.
 */
export function formatSmallPercent(value: number): string {
  const size = Math.abs(value);
  if (size < 0.001) return '0%';
  const { percentDecimals } = formatConfigs;
  const decimals = size < 0.01 ? percentDecimals + 2 : size < 0.1 ? percentDecimals + 1 : percentDecimals;
  return `${formatNumber(value, decimals)}%`;
}

/**
 * A number as files have it: a point, no thousands separators; a value that rounds to zero has no sign.
 * @param value - the number.
 * @param decimals - digits after the point.
 */
function fileNumber(value: number, decimals: number): string {
  const fixed = value.toFixed(decimals);
  return /^-0(\.0+)?$/.test(fixed) ? fixed.slice(1) : fixed;
}

/**
 * An amount as files have it (user-interface.md 4.6), so they can be read again: `-1234.50`.
 * @param value - the amount.
 */
export function fileAmount(value: number): string {
  return fileNumber(value, formatConfigs.amountDecimals);
}

/**
 * A percentage as files have it, without the sign: `66.7`.
 * @param value - the percentage, 0–100 as the backend returns it.
 */
export function filePercent(value: number): string {
  return fileNumber(value, formatConfigs.percentDecimals);
}

/**
 * Date as shown to the user, in the `formatConfigs.date` pattern.
 * @param isoDate - a stored date, `YYYY-MM-DD`.
 */
export function formatDate(isoDate: string): string {
  return dayjs(isoDate).format(formatConfigs.date);
}

/**
 * A day of a stretch of days, short: `1 Jan`, or `1 Jan 2026` with its year.
 * @param isoDate - a stored date, `YYYY-MM-DD`.
 * @param withYear - true when the days around it are of several years.
 */
export function formatDay(isoDate: string, withYear: boolean): string {
  return dayjs(isoDate).format(withYear ? formatConfigs.dayWithYear : formatConfigs.day);
}

/**
 * A time as shown to the user, in the `formatConfigs.dateTime` pattern of the local time.
 * @param seconds - seconds since the epoch, as the backend stores a time.
 */
export function formatDateTime(seconds: number): string {
  return dayjs(seconds * 1000).format(formatConfigs.dateTime);
}

/**
 * A time to the second, in the `formatConfigs.dateTimeSeconds` pattern of the local time.
 * @param seconds - seconds since the epoch.
 */
export function formatDateTimeSeconds(seconds: number): string {
  return dayjs(seconds * 1000).format(formatConfigs.dateTimeSeconds);
}

/**
 * A time of day to the second, in the `formatConfigs.time` pattern of the local time.
 * @param seconds - seconds since the epoch.
 */
export function formatTime(seconds: number): string {
  return dayjs(seconds * 1000).format(formatConfigs.time);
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
