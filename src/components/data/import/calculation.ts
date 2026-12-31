import type { Calculation, FixedValues } from '../../../csv';

type ColumnIndex = number;

export type Operation = 'multiply' | 'divide';

export type CalculationTerm = { operation: Operation; column?: ColumnIndex };

export type ColumnCalculation = CalculationTerm[];

export type ColumnCalculations = Record<string, ColumnCalculation>;

export const operationSigns: Record<Operation, string> = { multiply: '×', divide: '÷' };

export function calculationStartingWith(column?: ColumnIndex): ColumnCalculation {
  return [
    { operation: 'multiply', column },
    { operation: 'multiply', column: undefined },
  ];
}

export function withoutTerm(calculation: ColumnCalculation, at: number): ColumnCalculation {
  const [first, ...rest] = calculation.filter((_, index) => index !== at);
  return [{ ...first, operation: 'multiply' }, ...rest];
}

export function chosenColumns(calculation: ColumnCalculation, operation: Operation): ColumnIndex[] {
  return calculation.flatMap((term) =>
    term.operation === operation && term.column !== undefined ? [term.column] : [],
  );
}

export const isCalculated = (calculation: ColumnCalculation) => chosenColumns(calculation, 'multiply').length > 0;

export function withCalculated(fixed: FixedValues, calculated: ColumnCalculations = {}): FixedValues {
  const given = Object.entries(calculated).filter(([, calculation]) => isCalculated(calculation));
  return { ...fixed, ...Object.fromEntries(given.map(([key]) => [key, 'calculated'])) };
}

export function namedCalculation(calculation: ColumnCalculation, header: string[]): Calculation {
  const named = (operation: Operation) => chosenColumns(calculation, operation).map((index) => header[index]);
  const divide = named('divide');
  return { multiply: named('multiply'), ...(divide.length > 0 ? { divide } : {}) };
}

export function formulaText({ multiply, divide = [] }: Calculation): string {
  return [multiply.join(' × '), ...divide].join(' ÷ ');
}
