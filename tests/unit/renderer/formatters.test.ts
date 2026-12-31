import { describe, expect, it } from 'vitest';
import {
  agree,
  countOf,
  cutText,
  fileAmount,
  filePercent,
  formatAmount,
  formatCompactAmount,
  formatDate,
  formatDateTime,
  formatSize,
  formatPercent,
  formatSignedAmount,
  formatSignedCompactAmount,
  formatSignedPercent,
  formatSmallPercent,
  formatQuantity,
  formatRate,
  withSymbol,
} from '../../../src/format/formatters';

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
    expect(formatAmount(-4.2e-7)).toBe('0.00');
  });
});

describe('formatRate', () => {
  it('keeps up to six decimals and drops trailing zeros', () => {
    expect(formatRate(48.9)).toBe('48.9');
    expect(formatRate(0.02044872)).toBe('0.020449');
    expect(formatRate(41)).toBe('41');
  });

  it('groups thousands', () => {
    expect(formatRate(1234.5)).toBe('1,234.5');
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

describe('formatSmallPercent', () => {
  it('shows one decimal from 0.1, two below 0.1, and three below 0.01, whatever the sign', () => {
    expect(formatSmallPercent(12.345)).toBe('12.3%');
    expect(formatSmallPercent(0.1)).toBe('0.1%');
    expect(formatSmallPercent(0.0421)).toBe('0.04%');
    expect(formatSmallPercent(0.01)).toBe('0.01%');
    expect(formatSmallPercent(0.0042)).toBe('0.004%');
    expect(formatSmallPercent(-0.0421)).toBe('-0.04%');
    expect(formatSmallPercent(0.001)).toBe('0.001%');
  });

  it('shows 0% below 0.001', () => {
    expect(formatSmallPercent(0.0009)).toBe('0%');
    expect(formatSmallPercent(-0.0004)).toBe('0%');
    expect(formatSmallPercent(0)).toBe('0%');
  });
});

describe('formatDate', () => {
  it('shows a stored date in the display date pattern', () => {
    expect(formatDate('2026-11-17')).toBe('2026-11-17');
    expect(formatDate('2026-01-05')).toBe('2026-01-05');
  });
});

describe('formatDateTime', () => {
  it('shows a time in seconds as the local date and the hours and minutes', () => {
    const seconds = new Date(2026, 2, 5, 9, 7, 45).getTime() / 1000;
    expect(formatDateTime(seconds)).toBe('2026-03-05 09:07');
  });
});

describe('formatSize', () => {
  it('shows bytes as B, KB, and MB', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(1536)).toBe('1.5 KB');
    expect(formatSize(2 * 1024 * 1024 + 300 * 1024)).toBe('2.3 MB');
  });
});

describe('agree', () => {
  it('returns is for 1 and are for 0 and 3', () => {
    expect([agree('is', 1), agree('is', 0), agree('is', 3)]).toEqual(['is', 'are', 'are']);
  });

  it('returns the noun in the form that agrees with the count, without the count', () => {
    expect([agree('record', 1), agree('record', 2)]).toEqual(['record', 'records']);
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

describe('formatCompactAmount', () => {
  it('rounds a value below 1,000 to a whole number without a unit', () => {
    expect(formatCompactAmount(750)).toBe('750');
    expect(formatCompactAmount(800.65)).toBe('801');
    expect(formatCompactAmount(845.1)).toBe('845');
  });

  it('shows values from 1,000 in k with one decimal, and from 1,000,000 and 1,000,000,000 in M and B with two', () => {
    expect(formatCompactAmount(1000)).toBe('1k');
    expect(formatCompactAmount(147675.48)).toBe('147.7k');
    expect(formatCompactAmount(1222776.45)).toBe('1.22M');
    expect(formatCompactAmount(2.5e9)).toBe('2.5B');
    expect(formatCompactAmount(3456789012)).toBe('3.46B');
  });

  it('drops trailing zeros and a separator left without decimals', () => {
    expect(formatCompactAmount(150000)).toBe('150k');
    expect(formatCompactAmount(1200)).toBe('1.2k');
  });

  it('uses the next unit for a value that rounds up to it', () => {
    expect(formatCompactAmount(999.5)).toBe('1k');
    expect(formatCompactAmount(999.49)).toBe('999');
    expect(formatCompactAmount(999950)).toBe('1M');
    expect(formatCompactAmount(999949)).toBe('999.9k');
    expect(formatCompactAmount(999995000)).toBe('1B');
  });

  it('shows a negative value with ASCII minus and zero as 0', () => {
    expect(formatCompactAmount(-1500)).toBe('-1.5k');
    expect(formatCompactAmount(-999950)).toBe('-1M');
    expect(formatCompactAmount(0)).toBe('0');
    expect(formatCompactAmount(-0.001)).toBe('0');
  });
});

describe('withSymbol', () => {
  it('writes the currency symbol after a formatted amount with a space', () => {
    expect(withSymbol('147.7k', '₴')).toBe('147.7k ₴');
    expect(withSymbol('700.67', '€')).toBe('700.67 €');
    expect(withSymbol('845', 'Kč')).toBe('845 Kč');
  });
});

describe('fileAmount', () => {
  it('writes two decimals with a point and no thousands separators, a negative with a minus, a rounded zero without', () => {
    expect(fileAmount(1234.5)).toBe('1234.50');
    expect(fileAmount(1234567)).toBe('1234567.00');
    expect(fileAmount(-1234.5)).toBe('-1234.50');
    expect(fileAmount(-0.004)).toBe('0.00');
  });
});

describe('filePercent', () => {
  it('writes one decimal without the percent sign', () => {
    expect(filePercent(66.666)).toBe('66.7');
    expect(filePercent(100)).toBe('100.0');
    expect(filePercent(0)).toBe('0.0');
  });
});

describe('formatQuantity', () => {
  it('shows a quantity of a crypto currency with 2 to 8 decimals, without zeros after the second', () => {
    expect(formatQuantity(100)).toBe('100.00');
    expect(formatQuantity(1.5)).toBe('1.50');
    expect(formatQuantity(0.00012345)).toBe('0.00012345');
    expect(formatQuantity(1234.5678)).toBe('1,234.5678');
    expect(formatQuantity(0.123456789)).toBe('0.12345679');
    expect(formatQuantity(-50)).toBe('-50.00');
    expect(formatQuantity(0)).toBe('0.00');
  });
});

describe('formatSignedPercent, formatSignedAmount, formatSignedCompactAmount', () => {
  it('a signed percent, amount, and compact amount carry + only above zero', () => {
    expect(formatSignedPercent(12.34)).toBe('+12.3%');
    expect(formatSignedPercent(-4)).toBe('-4.0%');
    expect(formatSignedPercent(0)).toBe('0.0%');
    expect(formatSignedAmount(1234.5, '€')).toBe('+1,234.50 €');
    expect(formatSignedAmount(-20, '€')).toBe('-20.00 €');
    expect(formatSignedAmount(0, '€')).toBe('0.00 €');
    expect(formatSignedCompactAmount(147700, '₴')).toBe('+147.7k ₴');
    expect(formatSignedCompactAmount(-1220000, '₴')).toBe('-1.22M ₴');
    expect(formatSignedCompactAmount(0, '₴')).toBe('0 ₴');
  });
});
