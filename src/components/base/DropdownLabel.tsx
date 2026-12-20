import type { RefObject } from 'react';

export type DropdownLabelProps = {
  label: string;
  candidates: readonly string[];
  ref: RefObject<HTMLSpanElement | null>;
};

export function DropdownLabel({ label, candidates, ref }: DropdownLabelProps) {
  return (
    <span className="grid min-w-0 text-left">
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
