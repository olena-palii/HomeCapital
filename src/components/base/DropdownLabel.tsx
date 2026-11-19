import type { RefObject } from 'react';

export type DropdownLabelProps = {
  /** The label shown now. */
  label: string;
  /** Every label the trigger can show; the widest one sets the width, so it does not change on a new choice. */
  candidates: readonly string[];
  ref: RefObject<HTMLSpanElement | null>;
};

/**
 * Label of a dropdown trigger. The candidates are stacked invisibly in one grid cell, so the trigger is as wide as
 * the widest of them, up to the trigger's maximum width; a longer label is cut with "...".
 */
export function DropdownLabel({ label, candidates, ref }: DropdownLabelProps) {
  return (
    <span className="grid min-w-0 text-left">
      {/* Drawn by CSS, not as text: the candidates take room but are not part of the page's text. */}
      {candidates.map((candidate, i) => (
        <span
          key={i}
          aria-hidden
          data-label={candidate}
          className="invisible col-start-1 row-start-1 truncate before:content-[attr(data-label)]"
        />
      ))}
      <span ref={ref} className="col-start-1 row-start-1 truncate">
        {label}
      </span>
    </span>
  );
}
