import { TextButton } from '../base';
import { classes } from '../../styles/classes';
import { ColorDot } from './ColorDot';
import { ReportTable } from './ReportTable';
import type { ReportColumn } from './ReportTable';

export type HoldingActivityTile = {
  label: string;
  value: string;
  tone?: 'success' | 'danger';
};

export type HoldingDrilldownProps<Row> = {
  title: string;
  color?: string | null;
  badge?: string | null;
  subtitle?: string | null;
  tableTitle: string;
  columns: ReportColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row, index: number) => string;
  activityTitle: string;
  tiles: HoldingActivityTile[];
  currencySymbol: string;
  openLabel?: string;
  onOpen?: () => void;
  onClose: () => void;
};

/** Expanded row drill-down panel showing sub-positions table and period activity tiles. */
export function HoldingDrilldown<Row>({
  title,
  color,
  badge,
  subtitle,
  tableTitle,
  columns,
  rows,
  rowKey,
  activityTitle,
  tiles,
  currencySymbol,
  openLabel = 'View in Data → Investments',
  onOpen,
  onClose,
}: HoldingDrilldownProps<Row>) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {color && <ColorDot color={color} />}
          <span className="font-subheading text-heading">{title}</span>
          {badge && (
            <span className="font-caption rounded-full bg-surface-subtle px-2 py-0.5 text-text-secondary">{badge}</span>
          )}
          {subtitle && <span className="font-caption font-numeric text-text-muted">{subtitle}</span>}
        </div>
        <div className="flex items-center gap-4">
          {onOpen && <TextButton onClick={onOpen}>{openLabel}</TextButton>}
          <TextButton onClick={onClose}>Close</TextButton>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-2 lg:col-span-7">
          <div className="font-overline text-text-secondary">{tableTitle}</div>
          <ReportTable columns={columns} rows={rows} rowKey={rowKey} currencySymbol={currencySymbol} />
        </div>

        <div className="rounded-md border border-border bg-surface p-3 lg:col-span-5">
          <div className="font-overline mb-2 text-text-secondary">{activityTitle}</div>
          <div className="grid grid-cols-2 gap-2.5">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-md border border-border bg-surface-muted p-2.5">
                <div className="font-caption text-text-muted">{tile.label}</div>
                <div
                  className={classes(
                    'font-numeric mt-0.5 font-semibold',
                    tile.tone === 'success' ? 'text-success' : tile.tone === 'danger' ? 'text-danger' : 'text-heading',
                  )}
                >
                  {tile.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
