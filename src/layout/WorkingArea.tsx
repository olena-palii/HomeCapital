import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { PageId } from './menu';

export type WorkingAreaProps = {
  page: PageId;
  initialScrollTop?: number;
  children: ReactNode;
};

export function WorkingArea({ page, initialScrollTop = 0, children }: WorkingAreaProps) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = initialScrollTop;
  }, [page, initialScrollTop]);

  return (
    <main
      ref={ref}
      className="relative min-w-0 flex-1 overflow-y-auto bg-surface [scrollbar-gutter:stable] pt-6 pr-4 pb-6 pl-6"
    >
      {children}
    </main>
  );
}
