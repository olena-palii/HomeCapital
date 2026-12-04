import type { ReactNode } from 'react';
import { agree, countOf } from '../../format/formatters';
import { MessageBox, TextButton } from '../base';

export type ComparisonBarSide = {
  year: number;
  period: string;
  unconverted?: { count: number; currencies: string[] };
};

export type ComparisonBarProps = {
  first: ComparisonBarSide;
  second: ComparisonBarSide;
  currency?: string;
  onOpenCurrencies?: () => void;
  extra?: ReactNode;
};

/** Context strip showing both compared periods and unconverted warnings for each side. */
export function ComparisonBar({ first, second, onOpenCurrencies, extra }: ComparisonBarProps) {
  const warnings = [first, second].filter((side) => side.unconverted && side.unconverted.count > 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-fit flex-wrap items-center gap-x-6 gap-y-1.5 rounded-lg border border-border bg-surface-muted px-4 py-2.5">
        <span className="font-body shrink-0 whitespace-nowrap text-text-muted">Report Period:</span>
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <span className="font-body text-text-muted">{first.year}:</span>
          <span className="font-numeric font-semibold text-text">{first.period}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <span className="font-body text-text-muted">{second.year}:</span>
          <span className="font-numeric font-semibold text-text">{second.period}</span>
        </div>
      </div>
      {warnings.map((side, index) => {
        const unconverted = side.unconverted!;
        return (
          <MessageBox key={`${side.year}-${index}`} kind="warning">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                {side.year}: {countOf(unconverted.count, 'record')}
                {unconverted.currencies.length > 0 ? ` in ${unconverted.currencies.join(', ')}` : ''}{' '}
                {unconverted.count === 1 ? 'lacks' : 'lack'} exchange rates and {agree('is', unconverted.count)}{' '}
                excluded from totals.
              </span>
              {onOpenCurrencies && <TextButton onClick={onOpenCurrencies}>Sync rates on Currencies page</TextButton>}
            </div>
          </MessageBox>
        );
      })}
      {extra}
    </div>
  );
}
