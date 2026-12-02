import { countOf, formatAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartFallbackPalette } from '../../styles/chart-colors';
import { classes, focusRing } from '../../styles/classes';
import { ColorDot } from './ColorDot';

export type CurrencyMixItem = {
  currency: string;
  amount: number;
  /** `null` for a currency whose amount is below zero: it has no share. */
  percent: number | null;
  count: number;
};

export type CurrencyMixCardProps = {
  items: CurrencyMixItem[];
  currencySymbol: string;
  /** Singular noun for the per-currency record count; defaults to `'expense'`. */
  noun?: string;
  onSelectCurrency?: (code: string) => void;
};

/** Breakdown of records by original transaction currency. */
export function CurrencyMixCard({ items, currencySymbol, noun = 'expense', onSelectCurrency }: CurrencyMixCardProps) {
  return (
    <div className="flex min-w-fit flex-col gap-3 rounded-lg border border-border bg-surface-muted p-4">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-subtle" aria-hidden="true">
        {items.map((item, i) => (
          <div
            key={item.currency}
            data-segment={item.currency}
            className="h-full"
            style={{
              width: `${Math.max(0, item.percent ?? 0)}%`,
              backgroundColor: chartFallbackPalette[i % chartFallbackPalette.length],
            }}
          />
        ))}
      </div>

      <ul className="flex flex-col gap-1">
        {items.map((item, i) => {
          const color = chartFallbackPalette[i % chartFallbackPalette.length];
          const content = (
            <>
              <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                <ColorDot color={color} />
                <span className="font-numeric font-semibold text-text">{item.currency}</span>
                <span className="font-caption text-text-muted">{countOf(item.count, noun)}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                <span className="font-numeric text-heading">
                  {withSymbol(formatAmount(item.amount), currencySymbol)}
                </span>
                {item.percent !== null && (
                  <span className="font-numeric text-text-muted">({formatPercent(item.percent)})</span>
                )}
              </div>
            </>
          );

          return (
            <li key={item.currency}>
              {onSelectCurrency ? (
                <button
                  type="button"
                  onClick={() => onSelectCurrency(item.currency)}
                  className={classes(
                    'flex w-full min-w-fit cursor-pointer items-center justify-between gap-4 rounded-md px-2 py-1.5 text-left whitespace-nowrap transition-colors hover:bg-surface',
                    focusRing,
                  )}
                >
                  {content}
                </button>
              ) : (
                <div className="flex min-w-fit items-center justify-between gap-4 rounded-md px-2 py-1.5 whitespace-nowrap">
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
