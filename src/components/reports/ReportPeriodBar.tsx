import { agree, countOf } from '../../format/formatters';
import { MessageBox, TextButton } from '../base';

/** Details of expenses in the report period whose currency lacks an exchange rate. */
export type UnconvertedNotice = {
  count: number;
  currencies: string[];
  onOpenCurrencies?: () => void;
};

export type ReportPeriodBarProps = {
  period: string;
  monthlyNote: string;
  currency: string;
  unconverted?: UnconvertedNotice;
};

/** Compact context strip showing report period, monthly divisor note, currency, and unconverted FX warning. */
export function ReportPeriodBar({ period, monthlyNote, currency, unconverted }: ReportPeriodBarProps) {
  const showWarning = unconverted !== undefined && unconverted.count > 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 rounded-lg border border-border bg-surface-muted px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="font-body text-text-muted">Report Period:</span>
          <span className="font-numeric font-semibold text-text">{period}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-body text-text-muted">Monthly avg:</span>
          <span className="font-body font-semibold text-text">{monthlyNote}</span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="font-body text-text-muted">Currency:</span>
          <span className="font-body font-semibold text-text">{currency}</span>
        </div>
      </div>
      {showWarning && (
        <MessageBox kind="warning">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {countOf(unconverted.count, 'expense')}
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
    </div>
  );
}
