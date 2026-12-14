import type { MouseEvent } from 'react';
import { TriangleAlert } from 'lucide-react';
import { StatusBadge } from '../../components/base';
import { formatDay } from '../../format/formatters';

/** The gaps the tooltip names; the others are counted. */
const SHOWN_GAPS = 3;

const label = 'Not covered by statements';

/** A click on the mark is not one on the row it stands in. */
const stopRowClick = (event: MouseEvent) => event.stopPropagation();

export type CoverageGapMarkProps = {
  /** The days of the account no statement covers, oldest first. */
  gaps: { from: string; to: string }[];
  /** Whether the dates carry the year: with all years selected. */
  withYear: boolean;
  /** Opens the coverage of the account; without it the mark is not a button. */
  onOpen?: () => void;
};

/** The warning after the name of an account whose statements leave days out (user-interface.md 5.12). */
export function CoverageGapMark({ gaps, withYear, onOpen }: CoverageGapMarkProps) {
  const lines = gaps
    .slice(0, SHOWN_GAPS)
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
    <span className="inline-flex" onClick={stopRowClick}>
      {badge}
    </span>
  ) : (
    badge
  );
}
