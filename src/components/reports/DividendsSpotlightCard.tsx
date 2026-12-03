import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartFallbackPalette } from '../../styles/chart-colors';
import { classes, focusRing } from '../../styles/classes';
import { EmptyState, TextButton } from '../base';
import { ColorDot } from './ColorDot';

export type DividendStockItem = {
  ticker: string;
  gross: number;
  net: number;
  /** Share of gross dividends; `null` when below zero. */
  percent: number | null;
};

export type DividendsSpotlightCardProps = {
  gross: number;
  net: number;
  /** Net as a percent of gross; `null` when gross is not above 0. */
  netPercent: number | null;
  netMonthlyAverage: number;
  netAnnualized: number | null;
  isPartial: boolean;
  items: DividendStockItem[];
  currencySymbol: string;
  onSelectStock?: (ticker: string) => void;
  onOpenDividends?: () => void;
};

/** Insights spotlight card for dividends: net and gross totals, monthly pace, and per-stock breakdown. */
export function DividendsSpotlightCard({
  gross,
  net,
  netPercent,
  netMonthlyAverage,
  netAnnualized,
  isPartial,
  items,
  currencySymbol,
  onSelectStock,
  onOpenDividends,
}: DividendsSpotlightCardProps) {
  if (gross === 0 && net === 0 && items.length === 0) {
    return (
      <div className="flex min-h-45 items-center justify-center">
        <EmptyState text="No dividends in this period" className="flex-1" />
      </div>
    );
  }

  return (
    <div className="flex min-w-fit flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">Net Dividends</div>
          <div
            className={classes(
              'font-heading font-numeric mt-0.5 whitespace-nowrap',
              net > 0 ? 'text-success' : net < 0 ? 'text-danger' : 'text-heading',
            )}
          >
            {withSymbol(formatAmount(net), currencySymbol)}
          </div>
          <div className="font-caption mt-1 text-text-muted tabular-nums">
            Gross {withSymbol(formatCompactAmount(gross), currencySymbol)}
            {netPercent !== null && ` · ${formatPercent(netPercent)} net`}
          </div>
        </div>

        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">Net Monthly Average</div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-heading">
            {withSymbol(formatAmount(netMonthlyAverage), currencySymbol)}
          </div>
          {isPartial && netAnnualized !== null && (
            <div className="font-caption mt-1 text-text-muted tabular-nums">
              Annualized: {withSymbol(formatCompactAmount(netAnnualized), currencySymbol)}
            </div>
          )}
        </div>
      </div>

      {items.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {items.map((item, i) => {
            const color = chartFallbackPalette[i % chartFallbackPalette.length];
            const rowContent = (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <ColorDot color={color} />
                    <span className="font-label truncate text-heading">{item.ticker}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <span className="font-numeric font-medium text-heading">
                      {withSymbol(formatAmount(item.gross), currencySymbol)}
                    </span>
                    <span className="font-caption font-numeric text-success">
                      Net {withSymbol(formatAmount(item.net), currencySymbol)}
                    </span>
                    {item.percent !== null && (
                      <span className="font-numeric text-text-muted">{formatPercent(item.percent)}</span>
                    )}
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle" aria-hidden="true">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(0, Math.min(100, item.percent ?? 0))}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </>
            );

            return (
              <li key={item.ticker}>
                {onSelectStock ? (
                  <button
                    type="button"
                    onClick={() => onSelectStock(item.ticker)}
                    className={classes(
                      'flex w-full cursor-pointer flex-col gap-1 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface-muted',
                      focusRing,
                    )}
                  >
                    {rowContent}
                  </button>
                ) : (
                  <div className="flex flex-col gap-1 rounded-md px-2 py-1.5">{rowContent}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {onOpenDividends && (
        <div>
          <TextButton onClick={onOpenDividends}>View in Data → Dividends</TextButton>
        </div>
      )}
    </div>
  );
}
