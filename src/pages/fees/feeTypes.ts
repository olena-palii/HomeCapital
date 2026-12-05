// The names of the types of commissions and of taxes, shared by their pages and by the fees of a record.

import type { CommissionDto, FeeRecord, FeeRecordTable } from '@services';
import { formatAmount, formatDate } from '../../format/formatters';

/** The types a commission can have. */
export type CommissionType = CommissionDto['type'];

/** The labels of the commission types, in their order. */
export const commissionTypeLabels: Record<CommissionType, string> = {
  atm: 'ATM',
  banking: 'Banking',
  broker: 'Broker',
  unknown: 'Unknown',
};

/** The labels of the tax types, in their order. */
export const taxTypeLabels = {
  tax: 'Tax',
  social: 'Social',
  medical: 'Medical',
  military: 'Military',
  unknown: 'Unknown',
};

/** A kind of fee, by the name of its service. */
export type FeeKind = 'commissions' | 'taxes';

/** How each kind of fee is named: in the singular, and as the title of its page. */
export const feeKinds: Record<FeeKind, { noun: string; title: string; page: string }> = {
  commissions: { noun: 'commission', title: 'Commission', page: 'Commissions' },
  taxes: { noun: 'tax', title: 'Tax', page: 'Taxes' },
};

/** What an External fee, one taken before the money reached any account, is called next to its type. */
const EXTERNAL_LABEL = 'External';

/**
 * The type of a fee as its page names it. An External fee says so here: "External" in place of an unknown type,
 * which would read as an unknown account, and after a known one.
 * @param kind - commissions or taxes.
 * @param type - the stored type; none for a fee without one.
 * @param external - whether the fee is External.
 * @returns the label, the type itself when it has none, or `null`.
 */
export function feeTypeLabel(kind: FeeKind, type: string | null, external = false): string | null {
  if (type === null) return null;
  const labels: Record<string, string> = kind === 'commissions' ? commissionTypeLabels : taxTypeLabels;
  const label = labels[type] ?? type;
  if (!external) return label;
  return type === 'unknown' ? EXTERNAL_LABEL : `${label}, ${EXTERNAL_LABEL}`;
}

/** The tables of the records a fee goes with, in the order of their tabs, each with a record in the singular. */
export const recordTables: { value: FeeRecordTable; label: string; noun: string }[] = [
  { value: 'incomes', label: 'Incomes', noun: 'Income' },
  { value: 'transfers', label: 'Transfers', noun: 'Transfer' },
  { value: 'investments', label: 'Investments', noun: 'Investment' },
  { value: 'crypto_investments', label: 'Crypto Investments', noun: 'Crypto Investment' },
  { value: 'dividends', label: 'Dividends', noun: 'Dividend' },
];

/**
 * A record as one line of text: `Transfer: Black -> Wise, 2026-03-30 100.00 EUR`.
 * @param record - the record a fee is for.
 */
export function recordText(record: FeeRecord): string {
  const noun = recordTables.find((table) => table.value === record.table)?.noun ?? record.table;
  const parts = record.parts.map((part) => `${formatDate(part.date)} ${formatAmount(part.amount)} ${part.currency}`);
  return `${noun}: ${record.label}, ${parts.join(' -> ')}`;
}
