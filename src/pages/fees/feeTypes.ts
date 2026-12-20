import type { CommissionDto, FeeRecord, FeeRecordTable } from '@services';
import { formatAmount, formatDate } from '../../format/formatters';

export type CommissionType = CommissionDto['type'];

export const commissionTypeLabels: Record<CommissionType, string> = {
  atm: 'ATM',
  banking: 'Banking',
  broker: 'Broker',
  unknown: 'Unknown',
};

export const taxTypeLabels = {
  tax: 'Tax',
  social: 'Social',
  medical: 'Medical',
  military: 'Military',
  unknown: 'Unknown',
};

export type FeeKind = 'commissions' | 'taxes';

export const feeKinds: Record<FeeKind, { noun: string; title: string; page: string }> = {
  commissions: { noun: 'commission', title: 'Commission', page: 'Commissions' },
  taxes: { noun: 'tax', title: 'Tax', page: 'Taxes' },
};

const EXTERNAL_LABEL = 'External';

export function feeTypeLabel(kind: FeeKind, type: string | null, external = false): string | null {
  if (type === null) return null;
  const labels: Record<string, string> = kind === 'commissions' ? commissionTypeLabels : taxTypeLabels;
  const label = labels[type] ?? type;
  if (!external) return label;
  return type === 'unknown' ? EXTERNAL_LABEL : `${label}, ${EXTERNAL_LABEL}`;
}

export const recordTables: { value: FeeRecordTable; label: string; noun: string }[] = [
  { value: 'incomes', label: 'Incomes', noun: 'Income' },
  { value: 'transfers', label: 'Transfers', noun: 'Transfer' },
  { value: 'investments', label: 'Investments', noun: 'Investment' },
  { value: 'crypto_investments', label: 'Crypto Investments', noun: 'Crypto Investment' },
  { value: 'dividends', label: 'Dividends', noun: 'Dividend' },
];

export function recordText(record: FeeRecord): string {
  const noun = recordTables.find((table) => table.value === record.table)?.noun ?? record.table;
  const parts = record.parts.map((part) => `${formatDate(part.date)} ${formatAmount(part.amount)} ${part.currency}`);
  return `${noun}: ${record.label}, ${parts.join(' -> ')}`;
}
