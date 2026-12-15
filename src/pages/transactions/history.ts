import type { ApprovalSource, StatementOperation, TransactionHistoryEntry } from '@services';
import type { Column, HistoryEntry } from '../../components/data';
import { formatAmount, formatDateTime, formatRate } from '../../format/formatters';
import { recordNames } from './links';

/** What an import did with a transaction, as the filter Operation and the history name it. */
export const operationOptions: { value: StatementOperation; label: string }[] = [
  { value: 'created', label: 'Created' },
  { value: 'updated', label: 'Updated' },
  { value: 'changed', label: 'Changed' },
];

/** The columns of the table of transactions, which name the fields an import wrote and show their values. */
type FieldColumns = Pick<Column<never>, 'id' | 'header' | 'kind' | 'original'>[];

const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

/** A value an import wrote, as the column of its field shows it; an empty value as an em dash. */
function historyValue(columns: FieldColumns, field: string, value: unknown): string {
  if (isEmpty(value)) return '—';
  if (typeof value === 'string') return value;
  if (typeof value !== 'number') return JSON.stringify(value);
  const column = columns.find((candidate) => candidate.id === field || candidate.original?.id === field);
  return column?.kind === 'rate' ? formatRate(value) : formatAmount(value);
}

/** The name of a field in the history: the header of its column, the amount and the currency as entered. */
function historyField(columns: FieldColumns, field: string): string {
  const column = columns.find((candidate) => candidate.id === field || candidate.original?.id === field);
  return column?.original?.id === field ? column.original.header : (column?.header ?? field);
}

/**
 * The fields an import wrote, a line each, as the history shows them: `Amount: 10.00 => 11.00`, or `Bank Category =>
 * 5411` for a value empty before.
 * @param changes - each field with its value before and after.
 * @param columns - the columns of the table of transactions.
 */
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

/** Who approved: the user, or a rule with auto approval. */
const sourceNames: Record<ApprovalSource, string> = { manual: 'Manual', auto: 'Automatic' };

/** What was done with a record or the transaction. */
const operationNames = { created: 'Created', approved: 'Approved', edited: 'Edited', ignored: 'Ignored' };

/** What was done, by whom, and by which rules: "Created · Automatic · Rules: Groceries, SILPO". */
function operationOf(operation: string, source: ApprovalSource | null, rules: string[]): string {
  return [
    operation,
    ...(source ? [sourceNames[source]] : []),
    ...(rules.length > 0 ? [`${rules.length === 1 ? 'Rule' : 'Rules'}: ${rules.join(', ')}`] : []),
  ].join(' · ');
}

/**
 * The history of a transaction as the section History of its details shows it (user-interface.md 4.1, History): a
 * record by its kind and label, with its amount when the transaction has several records; the transaction itself
 * when it is ignored; an import by its file, with the fields it wrote.
 * @param entries - the entries of `transactionHistory.of`, newest first.
 * @param columns - the columns of the table of transactions.
 */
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
