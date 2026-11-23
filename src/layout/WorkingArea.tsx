import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { PageId } from './menu';

export type WorkingAreaProps = {
  /** The open page: when it changes, the area scrolls back to the top (or to `initialScrollTop`). */
  page: PageId;
  /** The scroll position to restore when returning to a kept-alive page (such as Back to Expenses Report). */
  initialScrollTop?: number;
  /** What the page shows. */
  children: ReactNode;
};

/**
 * The area right of the sidebar that shows the open page and scrolls on its own (user-interface.md 3.1). Room for the
 * scroll bar is kept, so a page does not move when another page is longer.
 */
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
