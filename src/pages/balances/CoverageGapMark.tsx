import type { MouseEvent } from 'react';
import { TriangleAlert } from 'lucide-react';
import { StatusBadge } from '../../components/base';
import { formatDay } from '../../format/formatters';

const GAPS_NAMED_IN_TOOLTIP = 3;

const label = 'Not covered by statements';

const stopClickReachingRow = (event: MouseEvent) => event.stopPropagation();

export type CoverageGapMarkProps = {
  gaps: { from: string; to: string }[];
  withYear: boolean;
  onOpen?: () => void;
};

export function CoverageGapMark({ gaps, withYear, onOpen }: CoverageGapMarkProps) {
  const lines = gaps
    .slice(0, GAPS_NAMED_IN_TOOLTIP)
    .map(({ from, to }) => `${formatDay(from, withYear)} - ${formatDay(to, withYear)}`);
  const more = gaps.length - lines.length;
  const badge = (
    <StatusBadge
      kind="warning"
      variant="ghost"
      compact
      icon={TriangleAlert}
      label={label}
      tooltip={[`${label}:`, ...lines, ...(more > 0 ? [`and ${more} more`] : [])]}
      onClick={onOpen}
    />
  );
  return onOpen ? (
    <span className="inline-flex" onClick={stopClickReachingRow}>
      {badge}
    </span>
  ) : (
    badge
  );
}
