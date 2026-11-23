import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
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
  share: number;
  monthlyAverage: number;
  topCategories: { categoryId: number; name: string; amount: number }[];
};

export type QuadrantMatrixProps = {
  quadrants: QuadrantCardData[];
  currencySymbol: string;
  onOpenQuadrant?: (mandatory: boolean, regular: boolean) => void;
};

/** 2x2 spending flexibility matrix (Mandatory x Regular) with top categories and drill-down. */
export function QuadrantMatrix({ quadrants, currencySymbol, onOpenQuadrant }: QuadrantMatrixProps) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @min-[36rem]:grid-cols-2">
        {quadrants.map((q) => (
          <div
            key={q.key}
            className="flex min-w-fit flex-col gap-2.5 rounded-lg border border-border bg-surface-muted p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    data-square
                    className="size-2.5 shrink-0 rounded-xs"
                    style={{ backgroundColor: q.color }}
                    aria-hidden="true"
                  />
                  <span className="font-label whitespace-nowrap text-heading">{q.title}</span>
                </div>
                <p className="font-caption mt-0.5 whitespace-nowrap text-text-muted">{q.subtitle}</p>
              </div>
              <span className="font-numeric shrink-0 whitespace-nowrap text-text-muted">{formatPercent(q.share)}</span>
            </div>

            <div>
              <div className="font-heading font-numeric whitespace-nowrap text-heading">
                {withSymbol(formatAmount(q.total), currencySymbol)}
              </div>
              <p className="font-caption mt-0.5 whitespace-nowrap text-text-muted">
                ≈ {withSymbol(formatCompactAmount(q.monthlyAverage), currencySymbol)}/mo · {q.description}
              </p>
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
                <TextButton onClick={() => onOpenQuadrant(q.mandatory, q.regular)}>View expenses</TextButton>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
