import dayjs from 'dayjs';
import pluralize from 'pluralize';
import { formatConfigs } from './configs';

type Percent0To100 = number;

type EpochSeconds = number;

type IsoDate = string;

const MILLISECONDS_PER_SECOND = 1000;

const UNIT_STEP = 1000;

export function formatNumber(value: number, maxDecimals: number, minDecimals = maxDecimals): string {
  const format = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });
  const parts = format.formatToParts(value);
  const roundsToZero = parts.every((part) =>
    part.type === 'integer' || part.type === 'fraction' ? /^0+$/.test(part.value) : true,
  );
  return parts
    .filter((part) => !(roundsToZero && part.type === 'minusSign'))
    .map((part) => {
      if (part.type === 'group') return formatConfigs.groupSeparator;
      if (part.type === 'decimal') return formatConfigs.decimalSeparator;
      return part.value;
    })
    .join('');
}

export function formatAmount(value: number): string {
  return formatNumber(value, formatConfigs.amountDecimals);
}

export function formatQuantity(value: number): string {
  return formatNumber(value, formatConfigs.quantityDecimals, formatConfigs.amountDecimals);
}

export function formatRate(value: number): string {
  return formatNumber(value, formatConfigs.rateDecimals, 0);
}

export function withSymbol(amount: string, symbol: string): string {
  return `${amount} ${symbol}`;
}

export function formatCompactAmount(value: number): string {
  const units = formatConfigs.compactUnits;
  let index = 0;
  while (index < units.length - 1 && roundTo(Math.abs(value) / units[index].size, units[index].decimals) >= UNIT_STEP) {
    index += 1;
  }
  const unit = units[index];
  return `${dropTrailingZeros(formatNumber(value / unit.size, unit.decimals))}${unit.suffix}`;
}

function roundTo(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

function dropTrailingZeros(number: string): string {
  const separator = formatConfigs.decimalSeparator;
  if (!number.includes(separator)) return number;
  const trimmed = number.replace(/0+$/, '');
  return trimmed.endsWith(separator) ? trimmed.slice(0, -separator.length) : trimmed;
}

export function formatPercent(value: Percent0To100): string {
  return `${formatNumber(value, formatConfigs.percentDecimals)}%`;
}

export function formatSignedPercent(value: Percent0To100): string {
  return `${plusAboveZero(value)}${formatPercent(value)}`;
}

export function formatSignedAmount(value: number, symbol: string): string {
  return `${plusAboveZero(value)}${withSymbol(formatAmount(value), symbol)}`;
}

export function formatSignedCompactAmount(value: number, symbol: string): string {
  return `${plusAboveZero(value)}${withSymbol(formatCompactAmount(value), symbol)}`;
}

export function formatDifference(twoDecimalDifference: number): string {
  return `${plusAboveZero(twoDecimalDifference)}${formatAmount(twoDecimalDifference)}`;
}

function plusAboveZero(value: number): string {
  return value > 0 ? '+' : '';
}

export function formatSmallPercent(value: Percent0To100): string {
  const size = Math.abs(value);
  if (size < 0.001) return '0%';
  const { percentDecimals } = formatConfigs;
  const decimals = size < 0.01 ? percentDecimals + 2 : size < 0.1 ? percentDecimals + 1 : percentDecimals;
  return `${formatNumber(value, decimals)}%`;
}

function fileNumber(value: number, decimals: number): string {
  const fixed = value.toFixed(decimals);
  const negativeZero = /^-0(\.0+)?$/;
  return negativeZero.test(fixed) ? fixed.slice(1) : fixed;
}

export function fileAmount(value: number): string {
  return fileNumber(value, formatConfigs.amountDecimals);
}

export function filePercent(value: Percent0To100): string {
  return fileNumber(value, formatConfigs.percentDecimals);
}

export function formatDate(isoDate: IsoDate): string {
  return dayjs(isoDate).format(formatConfigs.date);
}

export function formatDay(isoDate: IsoDate, daysSpanSeveralYears: boolean): string {
  return dayjs(isoDate).format(daysSpanSeveralYears ? formatConfigs.dayWithYear : formatConfigs.day);
}

export function formatDateTime(seconds: EpochSeconds): string {
  return dayjs(seconds * MILLISECONDS_PER_SECOND).format(formatConfigs.dateTime);
}

export function formatDateTimeSeconds(seconds: EpochSeconds): string {
  return dayjs(seconds * MILLISECONDS_PER_SECOND).format(formatConfigs.dateTimeSeconds);
}

export function formatTime(seconds: EpochSeconds): string {
  return dayjs(seconds * MILLISECONDS_PER_SECOND).format(formatConfigs.time);
}

const BYTES_PER_KB = 1024;

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

export function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= BYTES_PER_KB && unit < SIZE_UNITS.length - 1) {
    value /= BYTES_PER_KB;
    unit += 1;
  }
  return `${formatNumber(value, unit === 0 ? 0 : 1, 0)} ${SIZE_UNITS[unit]}`;
}

export function agree(singular: string, count: number): string {
  return pluralize(singular, count);
}

export function countOf(count: number, singularNoun: string): string {
  return `${formatNumber(count, 0)} ${agree(singularNoun, count)}`;
}

export function cutText(text: string): string {
  return text.length > formatConfigs.cutLength ? `${text.slice(0, formatConfigs.cutLength)}...` : text;
}
