import type { ReactNode } from 'react';
import { agree, countOf } from '../../format/formatters';
import { MessageBox, TextButton } from '../base';

/** Details of records in the report period whose currency lacks an exchange rate. */
export type UnconvertedNotice = {
  count: number;
  currencies: string[];
  /** Singular noun for the unconverted records; defaults to `'expense'`. */
  noun?: string;
  onOpenCurrencies?: () => void;
};

export type ReportPeriodBarProps = {
  period: string;
  monthlyNote?: string;
  /** Optional extra label-value note shown beside Monthly avg (e.g. Tax Year). */
  note?: { label: string; value: string };
  unconverted?: UnconvertedNotice;
  /** Optional extra note(s) shown below the bar (for example portfolio warnings). */
  extra?: ReactNode;
};

/** Compact context strip showing report period, monthly divisor note, optional extra note, and unconverted FX warning. */
export function ReportPeriodBar({ period, monthlyNote, note, unconverted, extra }: ReportPeriodBarProps) {
  const showWarning = unconverted !== undefined && unconverted.count > 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-fit flex-wrap items-center gap-x-6 gap-y-1.5 rounded-lg border border-border bg-surface-muted px-4 py-2.5">
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <span className="font-body text-text-muted">Report Period:</span>
          <span className="font-numeric font-semibold text-text">{period}</span>
        </div>
        {monthlyNote && (
          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            <span className="font-body text-text-muted">Monthly avg:</span>
            <span className="font-body font-semibold text-text">{monthlyNote}</span>
          </div>
        )}
        {note && (
          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            <span className="font-body text-text-muted">{note.label}:</span>
            <span className="font-numeric font-semibold text-text">{note.value}</span>
          </div>
        )}
      </div>
      {showWarning && (
        <MessageBox kind="warning">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {countOf(unconverted.count, unconverted.noun ?? 'expense')}
              {unconverted.currencies.length > 0 ? ` in ${unconverted.currencies.join(', ')}` : ''}{' '}
              {unconverted.count === 1 ? 'lacks' : 'lack'} exchange rates and {agree('is', unconverted.count)} excluded
              from totals.
            </span>
            {unconverted.onOpenCurrencies && (
              <TextButton onClick={unconverted.onOpenCurrencies}>Sync rates on Currencies page</TextButton>
            )}
          </div>
        </MessageBox>
      )}
      {extra}
    </div>
  );
}
