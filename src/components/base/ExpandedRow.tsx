import type { ReactNode } from 'react';

export type ExpandedRowProps = {
  rowKey: string;
  colSpan: number;
  children: ReactNode;
};

export function ExpandedRow({ rowKey, colSpan, children }: ExpandedRowProps) {
  return (
    <tr data-expanded-key={rowKey}>
      <td colSpan={colSpan} className="border-t border-border bg-surface-muted p-0">
        {children}
      </td>
    </tr>
  );
}
