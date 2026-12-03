import { countOf, formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { EmptyState, TextButton } from '../base';
import { ColorDot } from './ColorDot';

export type CommissionInstitutionItem = {
  key: string;
  name: string;
  total: number;
  /** Share of total commissions; `null` when below zero. */
  percent: number | null;
  tradeCount: number;
  averagePerTrade: number | null;
};

export type CommissionsSpotlightCardProps = {
  total: number;
  trading: number;
  service: number;
  /** Share of trading commissions in total; `null` when total is not above 0. */
  tradingPercent: number | null;
  tradeCount: number;
  averagePerTrade: number | null;
  items: CommissionInstitutionItem[];
  currencySymbol: string;
  onOpenCommissions?: () => void;
};

/** Two-part shares for Trading vs Service; a negative side or non-positive total has no share. */
function splitShares(trading: number, service: number, tradingPercent: number | null) {
  if (tradingPercent === null) return { trading: null, service: null };
  if (trading < 0) return { trading: null, service: service > 0 ? 100 : 0 };
  if (service < 0) return { trading: trading > 0 ? 100 : 0, service: null };
  const clamped = Math.max(0, Math.min(100, tradingPercent));
  return { trading: clamped, service: Math.max(0, 100 - clamped) };
}

/** Insights spotlight card for investment commissions: totals, Trading vs Service split, average per trade, and institutions. */
export function CommissionsSpotlightCard({
  total,
  trading,
  service,
  tradingPercent,
  tradeCount,
  averagePerTrade,
  items,
  currencySymbol,
  onOpenCommissions,
}: CommissionsSpotlightCardProps) {
  if (total === 0 && items.length === 0) {
    return (
      <div className="flex min-h-45 items-center justify-center">
        <EmptyState text="No investment commissions in this period" className="flex-1" />
      </div>
    );
  }

  const shares = splitShares(trading, service, tradingPercent);
  const shareText = (share: number | null) => (share === null ? '' : ` (${formatPercent(share)})`);

  return (
    <div className="flex min-w-fit flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">Commissions</div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-danger">
            {withSymbol(formatAmount(total), currencySymbol)}
          </div>
          <div className="font-caption mt-1 text-text-muted tabular-nums">
            Trading {withSymbol(formatCompactAmount(trading), currencySymbol)} · Service{' '}
            {withSymbol(formatCompactAmount(service), currencySymbol)}
          </div>
        </div>

        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">Avg per Trade</div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-heading">
            {averagePerTrade !== null ? withSymbol(formatAmount(averagePerTrade), currencySymbol) : '—'}
          </div>
          <div className="font-caption mt-1 text-text-muted">{countOf(tradeCount, 'trade')}</div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 font-caption text-text-muted tabular-nums">
          <span>
            Trading:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(trading), currencySymbol)}
              {shareText(shares.trading)}
            </strong>
          </span>
          <span>
            Service:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(service), currencySymbol)}
              {shareText(shares.service)}
            </strong>
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Trading and service commissions mix"
          aria-valuenow={Math.round(shares.trading ?? 0)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex h-2 w-full overflow-hidden rounded-full bg-border"
        >
          <div style={{ width: `${shares.trading ?? 0}%`, backgroundColor: chartSeriesColors.trading }} />
          <div style={{ width: `${shares.service ?? 0}%`, backgroundColor: chartSeriesColors.service }} />
        </div>
      </div>

      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.key} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <ColorDot color={chartSeriesColors.service} />
                  <span className="font-label truncate text-heading">{item.name}</span>
                  <span className="font-caption shrink-0 text-text-muted">
                    {countOf(item.tradeCount, 'trade')}
                    {item.averagePerTrade !== null &&
                      ` (${withSymbol(formatAmount(item.averagePerTrade), currencySymbol)}/trade)`}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                  <span className="font-numeric font-medium text-danger">
                    {withSymbol(formatAmount(item.total), currencySymbol)}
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
                    backgroundColor: chartSeriesColors.service,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {onOpenCommissions && (
        <div>
          <TextButton onClick={onOpenCommissions}>View in Data → Commissions</TextButton>
        </div>
      )}
    </div>
  );
}
