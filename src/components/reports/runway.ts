import { agree, formatNumber } from '../../format/formatters';

export type RunwayValue = {
  total_months: number;
  years: number;
  months: number;
};

/** Formats a runway duration as `"2.9 years"`, `"4 years"`, `"5 months"`, `"No end"`, or `"No expenses in the last 12 months"`. */
export function formatRunway(runway: RunwayValue | null, covered = false): string {
  if (covered) return 'No end';
  if (runway === null) return 'No expenses in the last 12 months';
  if (runway.years === 0) return `${runway.months} ${agree('month', runway.months)}`;
  if (runway.months === 0) return `${runway.years} ${agree('year', runway.years)}`;
  return `${formatNumber(runway.total_months / 12, 1, 0)} years`;
}

/** Formats a signed change in runway using the same period rules as {@link formatRunway}, e.g. `"+1 month"`, `"+2.3 years"`, `"-2 months"`. */
export function formatRunwayDelta(months: number): string {
  const rounded = Math.round(months);
  if (rounded === 0) return '0 months';
  const abs = Math.abs(rounded);
  return `${rounded > 0 ? '+' : '-'}${formatRunway({
    total_months: abs,
    years: Math.floor(abs / 12),
    months: abs % 12,
  })}`;
}
