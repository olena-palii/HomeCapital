import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Tooltip } from './Tooltip';
import { useIsTextCut } from './useIsTextCut';

export type OptionContentProps = {
  /** The name of the option as text: the tooltip of content that is cut. */
  label: string;
  /** The own content of the option, laid out inline. */
  content: ReactNode;
};

/**
 * The own content of an option in a dropdown list: on one line, cut with "..." where the list ends, and then shown
 * whole as text in a tooltip.
 */
export function OptionContent({ label, content }: OptionContentProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const cut = useIsTextCut(ref, label);
  return (
    <Tooltip content={label} disabled={!cut}>
      <span ref={ref} className="min-w-0 truncate">
        {content}
      </span>
    </Tooltip>
  );
}
