import { describe, expect, it } from 'vitest';
import { countOf, cutText, formatAmount, formatDate, formatPercent } from '../../../src/format/formatters';

describe('formatAmount', () => {
  it('shows two decimals with thousands separators', () => {
    expect(formatAmount(1234.5)).toBe('1,234.50');
    expect(formatAmount(1234567)).toBe('1,234,567.00');
    expect(formatAmount(0)).toBe('0.00');
  });

  it('rounds to two decimals and shows a negative value with ASCII minus', () => {
    expect(formatAmount(-1234.567)).toBe('-1,234.57');
    expect(formatAmount(0.125)).toBe('0.13');
  });

  it('shows a value that rounds to zero without a sign', () => {
    expect(formatAmount(-0.004)).toBe('0.00');
    expect(formatAmount(-0)).toBe('0.00');
  });
});

describe('formatPercent', () => {
  it('shows one decimal and a percent sign, without a sign on zero', () => {
    expect(formatPercent(12.345)).toBe('12.3%');
    expect(formatPercent(100)).toBe('100.0%');
    expect(formatPercent(-25)).toBe('-25.0%');
    expect(formatPercent(-0.04)).toBe('0.0%');
  });
});

describe('formatDate', () => {
  it('shows a stored date in the display date pattern', () => {
    expect(formatDate('2026-11-17')).toBe('2026-11-17');
    expect(formatDate('2026-01-05')).toBe('2026-01-05');
  });
});

describe('countOf', () => {
  it('makes the noun agree with the count', () => {
    expect(countOf(1, 'record')).toBe('1 record');
    expect(countOf(0, 'record')).toBe('0 records');
    expect(countOf(2, 'category')).toBe('2 categories');
    expect(countOf(1, 'category')).toBe('1 category');
  });

  it('groups the digits of the count', () => {
    expect(countOf(1234, 'record')).toBe('1,234 records');
  });
});

describe('cutText', () => {
  it('returns text of 30 characters or fewer as is, and cuts longer text to 30 characters with "..."', () => {
    const thirty = 'Weekly shop at the market and ';
    expect(cutText('Food')).toBe('Food');
    expect(cutText(thirty)).toBe(thirty);
    expect(cutText(`${thirty}the supermarket`)).toBe(`${thirty}...`);
  });
});
