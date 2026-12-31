import type { FixedValues } from '../../../csv';

type ColumnIndex = number;

export type ColumnCalculation = { multiply: ColumnIndex[]; divide?: ColumnIndex };

export type ColumnCalculations = Record<string, ColumnCalculation>;

export function withCalculated(fixed: FixedValues, calculated: ColumnCalculations = {}): FixedValues {
  const given = Object.entries(calculated).filter(([, { multiply }]) => multiply.length > 0);
  return { ...fixed, ...Object.fromEntries(given.map(([key]) => [key, 'calculated'])) };
}

export function formulaText(multiply: string[], divide?: string): string {
  return [multiply.join(' × '), ...(divide === undefined ? [] : [divide])].join(' ÷ ');
}
