import { Split } from 'lucide-react';
import type { SplitTable } from '@services';
import { newLockedNotice, lockedRecordFields } from '../data/locked';
import { LinkedRecordDialog } from './LinkedRecordDialog';
import type { LinkConfig } from './LinkedRecordDialog';

/** A record a part may be split off: made of a transaction, and no linked refund. */
type SplitRow = { id: number; transaction_id?: number | null; refund_of_id?: number | null };

/**
 * The API of a table whose Add splits a part off a record, for the config of its page.
 * @param api - the API of the table.
 * @param table - the table.
 * @param id - the record split.
 */
export function splitApi<T extends object>(api: T, table: SplitTable, id: number): () => T {
  return () => ({
    ...api,
    create: (input: Record<string, unknown>) => window.api.transactionLinks.split(table, id, input),
  });
}

/**
 * Split in the details of a record of Expenses, Incomes, or Taxes, between Edit and Delete: the dialog of the page
 * with the values of the record and the amount empty, whose save splits the part off it. A record typed by hand and
 * a linked refund have none.
 * @param title - the title of the dialog: "Split Expense".
 * @param configOf - the config of the page whose Add splits a part off this record.
 */
export function splitAction<TRow extends SplitRow>(title: string, configOf: (id: number) => LinkConfig) {
  return {
    hidden: (row: TRow) => row.transaction_id == null || row.refund_of_id != null,
    label: () => 'Split',
    icon: () => Split,
    dialog: (row: TRow, onClose: (saved: boolean) => void) => {
      const config = configOf(row.id);
      return (
        <LinkedRecordDialog
          config={config}
          mode="split"
          title={title}
          record={row}
          locked={config.lockedOnAdd?.fields ?? lockedRecordFields}
          notice={config.lockedOnAdd?.notice ?? newLockedNotice}
          onSaved={() => onClose(true)}
          onClose={() => onClose(false)}
        />
      );
    },
  };
}
