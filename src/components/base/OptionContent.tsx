import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Tooltip } from './Tooltip';
import { useIsTextCut } from './useIsTextCut';

export type OptionContentProps = {
  label: string;
  content: ReactNode;
};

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
