import { EmptyState } from '../../base';
import { CellContent } from '../table-cells';

export type PreviewTableProps = {
  /** Header of each column. */
  columns: string[];
  /** The cells of each row, one per column. */
  rows: string[][];
};

/**
 * A small plain table of cells as text, cut when long, headed like the data table; it scrolls sideways when wider than
 * the dialog. Without rows it shows the empty state of a table under its header.
 */
export function PreviewTable({ columns, rows }: PreviewTableProps) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full border-collapse">
        <thead className="bg-surface-muted">
          <tr>
            {columns.map((column, index) => (
              <th key={index} className="font-overline px-3 py-2 text-left whitespace-nowrap text-text-secondary">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr className="border-t border-border">
              <td colSpan={Math.max(columns.length, 1)} className="py-8">
                <EmptyState text="No rows" />
              </td>
            </tr>
          )}
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-t border-border">
              {row.map((cell, index) => (
                <td key={index} className="font-body px-3 py-2 whitespace-nowrap text-text">
                  <CellContent kind="text" value={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
