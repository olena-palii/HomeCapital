import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { classes } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type CutTextProps = {
  children: ReactNode;
  className?: string;
};

export function CutText({ children, className }: CutTextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fullTextWhileCut, setFullTextWhileCut] = useState<string | null>(null);
  const measureAfterEveryRenderAndResize = () => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setFullTextWhileCut(element.scrollWidth > element.clientWidth ? element.textContent : null);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  };
  useLayoutEffect(measureAfterEveryRenderAndResize);

  return (
    <Tooltip content={fullTextWhileCut} disabled={fullTextWhileCut === null}>
      <span ref={ref} className={classes('min-w-0 truncate', className)}>
        {children}
      </span>
    </Tooltip>
  );
}
