import type { ApprovalSource, StatementOperation, TransactionHistoryEntry } from '@services';
import type { Column, HistoryEntry } from '../../components/data';
import { formatAmount, formatDateTime, formatRate } from '../../format/formatters';
import { recordNames } from './links';

export const operationOptions: { value: StatementOperation; label: string }[] = [
  { value: 'created', label: 'Created' },
  { value: 'updated', label: 'Updated' },
  { value: 'changed', label: 'Changed' },
];

type FieldColumns = Pick<Column<never>, 'id' | 'header' | 'kind' | 'original'>[];

const EMPTY_AS_EM_DASH = '\u2014';

const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

function historyValue(columns: FieldColumns, field: string, value: unknown): string {
  if (isEmpty(value)) return EMPTY_AS_EM_DASH;
  if (typeof value === 'string') return value;
  if (typeof value !== 'number') return JSON.stringify(value);
  const column = columns.find((candidate) => candidate.id === field || candidate.original?.id === field);
  return column?.kind === 'rate' ? formatRate(value) : formatAmount(value);
}

function historyField(columns: FieldColumns, field: string): string {
  const column = columns.find((candidate) => candidate.id === field || candidate.original?.id === field);
  return column?.original?.id === field ? column.original.header : (column?.header ?? field);
}

export function changeLines(
  changes: { field: string; before: unknown; after: unknown }[],
  columns: FieldColumns,
): string[] {
  return changes.map(({ field, before, after }) => {
    const name = historyField(columns, field);
    const value = historyValue(columns, field, after);
    return isEmpty(before) ? `${name} => ${value}` : `${name}: ${historyValue(columns, field, before)} => ${value}`;
  });
}

const sourceNames: Record<ApprovalSource, string> = { manual: 'Manual', auto: 'Automatic' };

const operationNames = { created: 'Created', approved: 'Approved', edited: 'Edited', ignored: 'Ignored' };

function operationOf(operation: string, source: ApprovalSource | null, rules: string[]): string {
  return [
    operation,
    ...(source ? [sourceNames[source]] : []),
    ...(rules.length > 0 ? [`${rules.length === 1 ? 'Rule' : 'Rules'}: ${rules.join(', ')}`] : []),
  ].join(' · ');
}

export function historyOf(entries: TransactionHistoryEntry[], columns: FieldColumns): HistoryEntry[] {
  const records = new Set(
    entries.flatMap((entry) => (entry.kind === 'record' ? [`${entry.record.table}|${entry.record.id}`] : [])),
  );
  return entries.map((entry) => {
    const time = formatDateTime(entry.at);
    switch (entry.kind) {
      case 'import':
        return {
          key: `import-${entry.statement_import_id}`,
          title: entry.file_name,
          time,
          operation: operationOptions.find((option) => option.value === entry.operation)?.label ?? entry.operation,
          changes: entry.changes.map((change) => ({
            field: historyField(columns, change.field),
            before: isEmpty(change.before) ? null : historyValue(columns, change.field, change.before),
            after: historyValue(columns, change.field, change.after),
          })),
        };
      case 'record': {
        const { table, id, label, original_amount } = entry.record;
        return {
          key: `${entry.operation}-${table}-${id}`,
          title: [
            recordNames[table],
            ...(label ? [label] : []),
            ...(records.size > 1 ? [formatAmount(original_amount)] : []),
          ].join(' · '),
          time,
          operation: operationOf(operationNames[entry.operation], entry.source, entry.rules),
          changes: [],
        };
      }
      case 'ignored':
        return {
          key: 'ignored',
          title: 'Transaction',
          time,
          operation: operationOf(operationNames.ignored, entry.source, entry.rules),
          changes: [],
        };
    }
  });
}
