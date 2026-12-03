import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { chartSeriesColors } from '../../styles/chart-colors';
import { ColorDot } from './ColorDot';
import { KpiCard, KpiStrip } from './KpiStrip';

export type AllTimeReturnCardProps = {
  invested: number;
  costBasis: number;
  unrealized: number;
  unrealizedPercent: number | null;
  realized: number;
  realizedPercent: number | null;
  dividends: number;
  dividendsPercent: number | null;
  taxes: number;
  taxesPercent: number | null;
  commissions: number;
  commissionsPercent: number | null;
  fees: number;
  feesPercent: number | null;
  currencySymbol: string;
};

/** Summary strip and proportion bars for All-Time Portfolio Return. */
export function AllTimeReturnCard({
  invested,
  costBasis,
  unrealized,
  unrealizedPercent,
  realized,
  realizedPercent,
  dividends,
  dividendsPercent,
  taxes,
  taxesPercent,
  commissions,
  commissionsPercent,
  fees,
  feesPercent,
  currencySymbol,
}: AllTimeReturnCardProps) {
  const barRows = [
    {
      key: 'unrealized',
      label: unrealized >= 0 ? 'Unrealized Gain' : 'Unrealized Loss',
      amount: unrealized,
      pct: unrealizedPercent,
      color: unrealized >= 0 ? chartSeriesColors.unrealizedGain : chartSeriesColors.unrealizedLoss,
    },
    ...(Math.abs(realized) >= 0.005
      ? [
          {
            key: 'realized',
            label: realized >= 0 ? 'Realized Gain' : 'Realized Loss',
            amount: realized,
            pct: realizedPercent,
            color: realized >= 0 ? chartSeriesColors.unrealizedGain : chartSeriesColors.unrealizedLoss,
          },
        ]
      : []),
    {
      key: 'dividends',
      label: 'Gross Dividends (All Years)',
      amount: dividends,
      pct: dividendsPercent,
      color: chartSeriesColors.dividends,
    },
    {
      key: 'taxes',
      label: 'Taxes Paid (All Years)',
      amount: -taxes,
      pct: taxesPercent !== null ? -taxesPercent : null,
      color: chartSeriesColors.unrealizedLoss,
    },
    {
      key: 'commissions',
      label: 'Commissions Paid (All Years)',
      amount: -commissions,
      pct: commissionsPercent !== null ? -commissionsPercent : null,
      color: chartSeriesColors.service,
    },
  ];
  const maxAbs = Math.max(1, ...barRows.map((row) => Math.abs(row.amount)));

  const fmtSigned = (v: number) => `${v > 0 ? '+' : ''}${withSymbol(formatAmount(v), currencySymbol)}`;
  const fmtSignedPct = (v: number | null) => (v === null ? null : `${v > 0 ? '+' : ''}${formatPercent(v)}`);

  return (
    <div className="flex flex-col gap-4">
      <KpiStrip>
        <KpiCard title="Invested" className="min-h-32 min-w-0">
          <div className="font-heading font-numeric whitespace-nowrap text-heading">
            {withSymbol(formatAmount(invested), currencySymbol)}
          </div>
          <div className="font-caption mt-auto text-text-muted tabular-nums">
            Cost basis: {withSymbol(formatCompactAmount(costBasis), currencySymbol)}
          </div>
        </KpiCard>

        <KpiCard title={unrealized >= 0 ? 'Unrealized Gain' : 'Unrealized Loss'} className="min-h-32 min-w-0">
          <div
            className={classes(
              'font-heading font-numeric whitespace-nowrap',
              unrealized > 0 ? 'text-success' : unrealized < 0 ? 'text-danger' : 'text-heading',
            )}
          >
            {fmtSigned(unrealized)}
          </div>
          {unrealizedPercent !== null && (
            <div
              className={classes(
                'font-caption font-numeric mt-auto',
                unrealized > 0 ? 'text-success' : unrealized < 0 ? 'text-danger' : 'text-text-muted',
              )}
            >
              {fmtSignedPct(unrealizedPercent)} of invested
            </div>
          )}
        </KpiCard>

        <KpiCard title="All-Time Dividends" className="min-h-32 min-w-0">
          <div
            className={classes(
              'font-heading font-numeric whitespace-nowrap',
              dividends > 0 ? 'text-success' : 'text-heading',
            )}
          >
            {fmtSigned(dividends)}
          </div>
          {dividendsPercent !== null && (
            <div className="font-caption font-numeric mt-auto text-success">
              {fmtSignedPct(dividendsPercent)} of invested
            </div>
          )}
        </KpiCard>

        <KpiCard title="All-Time Taxes & Commissions" className="min-h-32 min-w-0">
          <div
            className={classes(
              'font-heading font-numeric whitespace-nowrap',
              fees > 0 ? 'text-danger' : 'text-heading',
            )}
          >
            {fees > 0
              ? `-${withSymbol(formatAmount(fees), currencySymbol)}`
              : withSymbol(formatAmount(0), currencySymbol)}
          </div>
          {feesPercent !== null && (
            <div className={classes('font-caption font-numeric mt-auto', fees > 0 ? 'text-danger' : 'text-text-muted')}>
              {fmtSignedPct(-feesPercent)} of invested
            </div>
          )}
        </KpiCard>
      </KpiStrip>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        {barRows.map((row) => {
          const width = (Math.abs(row.amount) / maxAbs) * 100;
          return (
            <div key={row.key} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <ColorDot color={row.color} />
                  <span className="font-label truncate text-heading">{row.label}</span>
                </div>
                <div className="flex shrink-0 items-center gap-3 whitespace-nowrap">
                  <span
                    className={classes(
                      'font-numeric font-medium',
                      row.amount > 0 ? 'text-success' : row.amount < 0 ? 'text-danger' : 'text-text-muted',
                    )}
                  >
                    {fmtSigned(row.amount)}
                  </span>
                  {row.pct !== null && (
                    <span className="font-numeric w-[9ch] text-right text-text-muted">{fmtSignedPct(row.pct)}</span>
                  )}
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle" aria-hidden="true">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, width)}%`, backgroundColor: row.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
