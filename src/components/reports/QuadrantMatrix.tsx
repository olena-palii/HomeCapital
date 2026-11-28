import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { TextButton } from '../base';

export type QuadrantCardData = {
  key: 'fixed_essentials' | 'irregular_essentials' | 'recurring_lifestyle' | 'one_off_discretionary';
  title: string;
  subtitle: string;
  description: string;
  color: string;
  mandatory: boolean;
  regular: boolean;
  total: number;
  /** `null` for a quadrant whose total is below zero: it has no share. */
  share: number | null;
  monthlyAverage: number;
  subscription: number;
  subscriptionShare: number | null;
  topCategories: { categoryId: number; name: string; amount: number }[];
};

export type QuadrantMatrixProps = {
  quadrants: QuadrantCardData[];
  currencySymbol: string;
  onOpenQuadrant?: (mandatory: boolean, regular: boolean) => void;
};

/** 2x2 spending flexibility matrix (Mandatory x Regular) with proportional quadrant bars and subscriptions. */
export function QuadrantMatrix({ quadrants, currencySymbol, onOpenQuadrant }: QuadrantMatrixProps) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @min-[50rem]:grid-cols-2">
        {quadrants.map((q) => {
          const shareClamped = Math.max(0, Math.min(100, q.share ?? 0));
          const subClamped = Math.max(0, Math.min(100, q.subscriptionShare ?? 0));
          return (
            <div
              key={q.key}
              className="flex min-w-fit flex-col gap-3 rounded-lg border border-border bg-surface-muted p-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="shrink-0">
                  <div className="flex items-center gap-2">
                    <span
                      data-square
                      className="size-2.5 shrink-0 rounded-xs"
                      style={{ backgroundColor: q.color }}
                      aria-hidden="true"
                    />
                    <span className="font-label whitespace-nowrap text-heading">{q.title}</span>
                  </div>
                  <p className="font-caption mt-0.5 whitespace-nowrap text-text-muted">
                    {q.subtitle} · {q.description}
                  </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <div className="font-heading font-numeric whitespace-nowrap text-heading">
                    {withSymbol(formatAmount(q.total), currencySymbol)}
                  </div>
                  <div className="font-caption font-medium whitespace-nowrap" style={{ color: q.color }}>
                    {q.share === null ? '' : formatPercent(q.share)}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div
                  role="progressbar"
                  aria-label={`${q.title} share`}
                  aria-valuenow={shareClamped}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-surface"
                >
                  {q.total > 0 && (
                    <div
                      className="relative h-full overflow-hidden rounded-full"
                      style={{ width: `${Math.max(4, shareClamped)}%`, backgroundColor: q.color }}
                    >
                      {q.subscription > 0 && (
                        <div
                          className="absolute inset-y-0 left-0"
                          style={{
                            width: `${subClamped}%`,
                            backgroundColor: chartSeriesColors.subscription,
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 font-caption text-text-muted tabular-nums">
                  <span className="whitespace-nowrap">
                    ≈ {withSymbol(formatCompactAmount(q.monthlyAverage), currencySymbol)}/mo
                  </span>
                  {q.subscription > 0 && (
                    <span
                      className="rounded-full px-2 py-0.5 font-medium whitespace-nowrap"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${chartSeriesColors.subscription} 14%, transparent)`,
                        color: chartSeriesColors.subscription,
                      }}
                    >
                      Subs: {withSymbol(formatCompactAmount(q.subscription), currencySymbol)}
                      {q.subscriptionShare === null ? '' : ` (${formatPercent(q.subscriptionShare)})`}
                    </span>
                  )}
                </div>
              </div>

              {q.topCategories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {q.topCategories.slice(0, 3).map((cat) => (
                    <span
                      key={cat.categoryId}
                      className="font-caption rounded border border-border bg-surface px-2 py-0.5 whitespace-nowrap text-text-muted"
                    >
                      {cat.name}: {withSymbol(formatCompactAmount(cat.amount), currencySymbol)}
                    </span>
                  ))}
                </div>
              )}

              {onOpenQuadrant && (
                <div className="mt-auto pt-1">
                  <TextButton onClick={() => onOpenQuadrant(q.mandatory, q.regular)}>
                    View in Data → Expenses
                  </TextButton>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
