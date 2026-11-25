import { countOf, formatNumber } from '../../../format/formatters';

export type RowCountProps = {
  /** The data rows the filters let through. */
  kept: number;
  /** The data rows of the file. */
  total: number;
};

/** How many rows of the file the import takes: "128 of 540 rows will be imported". */
export function RowCount({ kept, total }: RowCountProps) {
  return (
    <p className="font-body text-text-muted">{`${formatNumber(kept, 0)} of ${countOf(total, 'row')} will be imported`}</p>
  );
}
