import type { ReactNode } from 'react';
import { formatAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { classes } from '../../styles/classes';
import { Spinner, TextButton, Tooltip } from '../base';
import { ColorDot } from './ColorDot';
import { TopRecordsCard } from './TopRecordsCard';
import type { TopRecordItem } from './TopRecordsCard';

/** A text button in the header of a drill-down, such as "View in Data → Expenses". */
export type DrilldownAction = { label: string; onClick: () => void };

type DrilldownHeaderProps = {
  title: string;
  color?: string | null;
  /** Muted text after the title, for example "12 expenses · Avg $40.00". */
  note?: string;
  actions?: DrilldownAction[];
  onClose: () => void;
};

/** The header every row drill-down has: the name of the row, its actions and Close. */
function DrilldownHeader({ title, color, note, actions = [], onClose }: DrilldownHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {color && <ColorDot color={color} />}
        <span className="font-subheading text-heading">{title}</span>
        {note && <span className="font-caption text-text-muted">{note}</span>}
      </div>
      <div className="flex items-center gap-4">
        {actions.map((action) => (
          <TextButton key={action.label} onClick={action.onClick}>
            {action.label}
          </TextButton>
        ))}
        <TextButton onClick={onClose}>Close</TextButton>
      </div>
    </div>
  );
}

export type MonthBar = {
  /** "Jan": the tooltip shows it whole, the axis its first letter. */
  label: string;
  amount: number;
};

export type MonthBarsProps = {
  months: MonthBar[];
  color?: string | null;
  currencySymbol: string;
};

/** Small bars of the amounts of a year by month, each relative to the largest; a month without an amount is a line. */
export function MonthBars({ months, color, currencySymbol }: MonthBarsProps) {
  const largest = Math.max(0, ...months.map((month) => month.amount));
  const barColor = color ?? chartSeriesColors.other;
  return (
    <div className="grid h-24 grid-cols-12 items-end gap-1 pt-2">
      {months.map(({ label, amount }) => {
        const percent = largest > 0 ? Math.round((amount / largest) * 100) : 0;
        return (
          <Tooltip key={label} content={`${label}: ${withSymbol(formatAmount(amount), currencySymbol)}`}>
            <div className="flex h-full flex-col items-center justify-end gap-1">
              <div className="flex w-full flex-1 items-end">
                <div
                  className="w-full rounded-t-xs"
                  style={{
                    height: amount > 0 ? `${Math.max(8, percent)}%` : '2px',
                    backgroundColor: amount > 0 ? barColor : 'var(--color-border)',
                  }}
                />
              </div>
              <span className="font-caption text-text-muted">{label.slice(0, 1)}</span>
            </div>
          </Tooltip>
        );
      })}
    </div>
  );
}

/** The largest records of a row: loaded, failed, or `undefined` while they load. */
export type DrilldownRecords = { status: 'ready'; items: TopRecordItem[] } | { status: 'error' } | undefined;

export type RecordDrilldownProps = {
  title: string;
  color?: string | null;
  note?: string;
  /** "Monthly Spending (2025)". */
  monthsTitle: string;
  months: MonthBar[];
  /** "Largest Expenses". */
  recordsTitle: string;
  records: DrilldownRecords;
  /** Shown when the records did not load, for example "Could not load largest expenses". */
  errorText: string;
  emptyText: string;
  currency: string;
  currencySymbol: string;
  actions?: DrilldownAction[];
  onClose: () => void;
};

/** Drill-down of a category row: its amounts by month and its largest records. */
export function RecordDrilldown({
  title,
  color,
  note,
  monthsTitle,
  months,
  recordsTitle,
  records,
  errorText,
  emptyText,
  currency,
  currencySymbol,
  actions,
  onClose,
}: RecordDrilldownProps) {
  return (
    <div className="flex flex-col gap-4">
      <DrilldownHeader title={title} color={color} note={note} actions={actions} onClose={onClose} />
      <div className="@container">
        <div className="grid grid-cols-1 gap-4 @min-[48rem]:grid-cols-12">
          <DrilldownPanel title={monthsTitle} className="@min-[48rem]:col-span-5">
            <MonthBars months={months} color={color} currencySymbol={currencySymbol} />
          </DrilldownPanel>
          <DrilldownPanel title={recordsTitle} className="@min-[48rem]:col-span-7">
            {records === undefined ? (
              <div className="flex items-center justify-center py-6">
                <Spinner />
              </div>
            ) : records.status === 'error' ? (
              <p className="font-body text-danger">{errorText}</p>
            ) : (
              <TopRecordsCard
                items={records.items}
                currency={currency}
                currencySymbol={currencySymbol}
                emptyText={emptyText}
              />
            )}
          </DrilldownPanel>
        </div>
      </div>
    </div>
  );
}

function DrilldownPanel({ title, className, children }: { title: string; className: string; children: ReactNode }) {
  return (
    <div className={classes('flex min-w-fit flex-col gap-2 rounded-lg border border-border bg-surface p-3', className)}>
      <span className="font-overline text-text-secondary">{title}</span>
      {children}
    </div>
  );
}

export type ShareDrilldownPart = {
  key: string;
  name: string;
  amount: number;
  /** Share of the row, or `null` when it has none. */
  percent: number | null;
  /** Number of records; shown when `showCount` is set. */
  count?: number;
};

export type ShareDrilldownProps = {
  /** "Income Tax by Country". */
  title: string;
  color?: string | null;
  /** Header of the name column: "Country", "Institution". */
  nameHeader: string;
  parts: ShareDrilldownPart[];
  showCount?: boolean;
  currencySymbol: string;
  actions?: DrilldownAction[];
  onClose: () => void;
};

/** Drill-down of a row that splits into parts, such as a tax by country: each part with its amount and share. */
export function ShareDrilldown({
  title,
  color,
  nameHeader,
  parts,
  showCount = false,
  currencySymbol,
  actions,
  onClose,
}: ShareDrilldownProps) {
  return (
    <div className="flex flex-col gap-3">
      <DrilldownHeader title={title} color={color} actions={actions} onClose={onClose} />
      {parts.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface-muted">
                <th className="font-overline p-2.5 text-left text-text-muted">{nameHeader}</th>
                <th className="font-overline p-2.5 text-right text-text-muted">Amount</th>
                <th className="font-overline p-2.5 text-right text-text-muted">Share</th>
                {showCount && <th className="font-overline p-2.5 text-right text-text-muted">Count</th>}
              </tr>
            </thead>
            <tbody>
              {parts.map((part) => (
                <tr key={part.key} className="border-t border-border first:border-t-0">
                  <td className="font-body p-2.5 text-text">{part.name}</td>
                  <td className="font-numeric p-2.5 text-right text-text">
                    {withSymbol(formatAmount(part.amount), currencySymbol)}
                  </td>
                  <td className="font-numeric p-2.5 text-right text-text-muted">
                    {part.percent !== null ? formatPercent(part.percent) : ''}
                  </td>
                  {showCount && <td className="font-numeric p-2.5 text-right text-text-muted">{part.count}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export type PaidExpectedDrilldownProps = {
  /** "Salary · 2025 Tax Year". */
  title: string;
  color?: string | null;
  /** Name of the row, for the accessible name of the bar. */
  label: string;
  paid: number;
  expected: number;
  currencySymbol: string;
  actions?: DrilldownAction[];
  onClose: () => void;
};

/** Drill-down of a row with an expected amount: a bar of what is paid against what is expected. */
export function PaidExpectedDrilldown({
  title,
  color,
  label,
  paid,
  expected,
  currencySymbol,
  actions,
  onClose,
}: PaidExpectedDrilldownProps) {
  const paidPercent = expected > 0 ? Math.max(0, Math.min(100, (paid / expected) * 100)) : 100;
  const duePercent = Math.max(0, 100 - paidPercent);
  return (
    <div className="flex flex-col gap-3">
      <DrilldownHeader title={title} color={color} actions={actions} onClose={onClose} />
      <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 font-caption text-text-muted tabular-nums">
          <span>
            Paid:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(paid), currencySymbol)} ({formatPercent(paidPercent)})
            </strong>
          </span>
          <span>
            Expected:{' '}
            <strong className="font-medium text-heading">{withSymbol(formatAmount(expected), currencySymbol)}</strong>
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={`${label} paid against expected`}
          aria-valuenow={Math.round(paidPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex h-2 w-full overflow-hidden rounded-full bg-border"
        >
          <div style={{ width: `${paidPercent}%`, backgroundColor: chartSeriesColors.netIncome }} />
          <div style={{ width: `${duePercent}%`, backgroundColor: chartSeriesColors.expectedTax }} />
        </div>
      </div>
    </div>
  );
}
