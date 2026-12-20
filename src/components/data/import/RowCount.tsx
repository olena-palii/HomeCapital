import { countOf, formatNumber } from '../../../format/formatters';

export type RowCountProps = {
  kept: number;
  total: number;
};

export function RowCount({ kept, total }: RowCountProps) {
  return (
    <p className="font-body text-text-muted">{`${formatNumber(kept, 0)} of ${countOf(total, 'row')} will be imported`}</p>
  );
}
