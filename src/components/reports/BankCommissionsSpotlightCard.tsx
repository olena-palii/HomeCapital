import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { feeTypeColors } from '../../styles/chart-colors';
import { EmptyState, TextButton } from '../base';
import { ColorDot } from './ColorDot';
import { TopRecordsCard } from './TopRecordsCard';
import type { TopRecordItem } from './TopRecordsCard';

export type BankCommissionInstitutionItem = {
  key: string;
  name: string;
  color: string;
  commissions: number;
  hiddenFees: number;
  total: number;
  percent: number | null;
  count: number;
};

export type BankCommissionsSpotlightCardProps = {
  total: number;
  monthlyAverage: number;
  wholeMonths: number;
  commissions: number;
  commissionsPercent: number | null;
  hiddenFees: number;
  hiddenFeesPercent: number | null;
  institutions: BankCommissionInstitutionItem[];
  topHiddenFees: TopRecordItem[];
  currency: string;
  currencySymbol: string;
  onOpenCommissions?: () => void;
  onOpenTransfers?: () => void;
};

/** Insights spotlight card showing total bank fees, monthly average, Banking & ATM vs Hidden Fee mix, institutions, and largest hidden fees. */
export function BankCommissionsSpotlightCard({
  total,
  monthlyAverage,
  wholeMonths,
  commissions,
  commissionsPercent,
  hiddenFees,
  hiddenFeesPercent,
  institutions,
  topHiddenFees,
  currency,
  currencySymbol,
  onOpenCommissions,
  onOpenTransfers,
}: BankCommissionsSpotlightCardProps) {
  if (total === 0 && institutions.length === 0 && topHiddenFees.length === 0) {
    return (
      <div className="flex min-h-45 items-center justify-center">
        <EmptyState text="No bank commissions or hidden fees in this period" className="flex-1" />
      </div>
    );
  }

  const shareText = (share: number | null) => (share === null ? '' : ` (${formatPercent(share)})`);

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">Bank Fees</div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-heading">
            {withSymbol(formatAmount(total), currencySymbol)}
          </div>
        </div>

        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-caption whitespace-nowrap text-text-muted">Monthly Average</span>
            <span className="font-caption shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 whitespace-nowrap text-text-secondary tabular-nums">
              ÷ {wholeMonths} mo.
            </span>
          </div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-heading">
            {withSymbol(formatAmount(monthlyAverage), currencySymbol)}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 font-caption text-text-muted tabular-nums">
          <span>
            Banking &amp; ATM:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(commissions), currencySymbol)}
              {shareText(commissionsPercent)}
            </strong>
          </span>
          <span>
            Hidden Fee:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(hiddenFees), currencySymbol)}
              {shareText(hiddenFeesPercent)}
            </strong>
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Banking & ATM and Hidden Fee mix"
          aria-valuenow={Math.round(commissionsPercent ?? 0)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex h-2 w-full overflow-hidden rounded-full bg-border"
        >
          <div style={{ width: `${commissionsPercent ?? 0}%`, backgroundColor: feeTypeColors.banking }} />
          <div style={{ width: `${hiddenFeesPercent ?? 0}%`, backgroundColor: feeTypeColors.hidden_fee }} />
        </div>
      </div>

      {institutions.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="font-overline text-text-secondary">By Institution</span>
          <ul className="flex flex-col gap-2">
            {institutions.map((inst) => {
              const share = inst.percent;
              const barPct = share !== null ? Math.max(0, Math.min(100, share)) : 0;
              const parts: string[] = [];
              if (inst.commissions !== 0) {
                parts.push(`Commissions ${withSymbol(formatCompactAmount(inst.commissions), currencySymbol)}`);
              }
              if (inst.hiddenFees !== 0) {
                parts.push(`Hidden ${withSymbol(formatCompactAmount(inst.hiddenFees), currencySymbol)}`);
              }
              return (
                <li
                  key={inst.key}
                  className="flex flex-col gap-1.5 rounded-md border border-border bg-surface-muted px-3 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <ColorDot color={inst.color} />
                      <span className="font-label truncate text-heading">{inst.name}</span>
                      {parts.length > 0 && <span className="font-caption text-text-muted">· {parts.join(' · ')}</span>}
                    </div>
                    <div className="flex shrink-0 items-baseline gap-2.5 whitespace-nowrap">
                      <span className="font-numeric font-semibold text-heading">
                        {withSymbol(formatAmount(inst.total), currencySymbol)}
                      </span>
                      {share !== null && (
                        <span className="font-numeric w-12 text-right text-text-muted">{formatPercent(share)}</span>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
                    <div className="h-full rounded-full" style={{ width: `${barPct}%`, backgroundColor: inst.color }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {topHiddenFees.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="font-overline text-text-secondary">Largest Hidden Fees</span>
          <TopRecordsCard
            items={topHiddenFees}
            currency={currency}
            currencySymbol={currencySymbol}
            emptyText="No hidden fees in this period"
          />
        </div>
      )}

      {(onOpenCommissions || onOpenTransfers) && (
        <div className="flex flex-wrap items-center gap-4">
          {onOpenCommissions && <TextButton onClick={onOpenCommissions}>View in Data → Commissions</TextButton>}
          {onOpenTransfers && <TextButton onClick={onOpenTransfers}>View in Data → Transfers</TextButton>}
        </div>
      )}
    </div>
  );
}
