import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { classes } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type CutTextProps = {
  /** What is shown: a text, or a label with an icon. */
  children: ReactNode;
  /** Layout and text style of the line. */
  className?: string;
};

/**
 * A text on one line, cut with "..." where its place ends, and then shown whole as text in a tooltip
 * ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)): a value of the details panel, the
 * account of a card.
 */
export function CutText({ children, className }: CutTextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  // The whole text while it is cut; none while it fits.
  const [whole, setWhole] = useState<string | null>(null);
  // Measured after every render, as the content changes with its record, and when its place changes its size.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWhole(element.scrollWidth > element.clientWidth ? element.textContent : null);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });
  return (
    <Tooltip content={whole} disabled={whole === null}>
      <span ref={ref} className={classes('min-w-0 truncate', className)}>
        {children}
      </span>
    </Tooltip>
  );
}
