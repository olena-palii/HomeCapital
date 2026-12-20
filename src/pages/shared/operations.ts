import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { SelectOption } from '../../components/base';

export type Operation = 'buy' | 'sell';

export const operationOptions: SelectOption<Operation>[] = [
  { value: 'buy', label: 'Buy', icon: ArrowDownLeft },
  { value: 'sell', label: 'Sell', icon: ArrowUpRight },
];

export const operationToggles = operationOptions.map(({ value, label }) => ({ value, label }));

export const operationFilterOptions: SelectOption<'all' | Operation>[] = [
  { value: 'all', label: 'All' },
  ...operationToggles,
];

export const operationOption = (operation: Operation) => operationOptions.find((option) => option.value === operation);

export function typedPrice(quantity: string, amount: string): number | null {
  const units = Number(quantity);
  const paid = Number(amount);
  if (!quantity || !amount || !Number.isFinite(units) || !Number.isFinite(paid) || units <= 0 || paid < 0) return null;
  return paid / units;
}

export const numberInput = (text: string) => (!text ? null : Number.isNaN(Number(text)) ? text : Number(text));
