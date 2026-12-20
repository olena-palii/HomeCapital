import { Split } from 'lucide-react';
import type { SplitTable } from '@services';
import { newLockedNotice, lockedRecordFields } from '../data/locked';
import { LinkedRecordDialog } from './LinkedRecordDialog';
import type { LinkConfig } from './LinkedRecordDialog';

type SplitRow = { id: number; transaction_id?: number | null; refund_of_id?: number | null };

export function splitApi<T extends object>(api: T, table: SplitTable, id: number): () => T {
  return () => ({
    ...api,
    create: (input: Record<string, unknown>) => window.api.transactionLinks.split(table, id, input),
  });
}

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
