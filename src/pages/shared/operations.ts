// The operations of a trade, as Investments and Crypto Investments show them (user-interface.md 5.14, 5.18).

import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { SelectOption } from '../../components/base';

export type Operation = 'buy' | 'sell';

/** The operations, in the order the filter and the dialog list them, each with the icon of its badge. */
export const operationOptions: SelectOption<Operation>[] = [
  { value: 'buy', label: 'Buy', icon: ArrowDownLeft },
  { value: 'sell', label: 'Sell', icon: ArrowUpRight },
];

/** The operations as a toggle group shows them: without icons. */
export const operationToggles = operationOptions.map(({ value, label }) => ({ value, label }));

/** The choices of the Operation filter. */
export const operationFilterOptions: SelectOption<'all' | Operation>[] = [
  { value: 'all', label: 'All' },
  ...operationToggles,
];

/** The option of an operation: its label and the icon of its badge. */
export const operationOption = (operation: Operation) => operationOptions.find((option) => option.value === operation);

/** A number as typed: empty as `null`, so the backend answers that it is required; text that is no number as is. */
export const numberInput = (text: string) => (!text ? null : Number.isNaN(Number(text)) ? text : Number(text));
