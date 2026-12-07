import type { ReactNode } from 'react';

export type ExpandedRowProps = {
  /** The key of the row it belongs to: `data-expanded-key`, beside `data-row-key` of that row. */
  rowKey: string;
  /** The columns of the table, which the details span. */
  colSpan: number;
  children: ReactNode;
};

/** The details of an open row: a row under it across every column, on the `surface-muted` tint of the open row. */
export function ExpandedRow({ rowKey, colSpan, children }: ExpandedRowProps) {
  return (
    <tr data-expanded-key={rowKey}>
      <td colSpan={colSpan} className="border-t border-border bg-surface-muted p-0">
        {children}
      </td>
    </tr>
  );
}
