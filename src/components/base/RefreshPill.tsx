import { Info, RefreshCw } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';

export type RefreshPillProps = {
  onRefresh: () => void;
};

/**
 * The notice "Exchange rates were updated" with Refresh (user-interface.md 2, 4.9), at the bottom center of the
 * working area. It is the last child of a page column at least as tall as the working area (`flex min-h-full
 * flex-col`), so it sits at the bottom of a short page too.
 */
export function RefreshPill({ onRefresh }: RefreshPillProps) {
  return (
    // Sticks over the content on the bottom padding (24px) of the working area while it scrolls: Chrome measures sticky
    // from the padding edge of the scroll container. At the end of the page it stands 16px under the content, so it
    // covers none of it. The room around the pill lets clicks through to the content under it.
    <div className="pointer-events-none sticky bottom-0 z-10 mt-auto flex justify-center pt-4">
      <div
        role="status"
        className="font-label pointer-events-auto flex items-center gap-3 rounded-full bg-primary py-2 pr-2 pl-4 text-on-primary shadow-lg"
      >
        <Info className="size-4" aria-hidden />
        <span>Exchange rates were updated</span>
        <button
          type="button"
          onClick={onRefresh}
          className={classes(
            'flex cursor-pointer items-center gap-1.5 rounded-full border border-on-primary px-3 py-1 hover:bg-primary-hover',
            focusRing,
          )}
        >
          <RefreshCw className="size-4" aria-hidden />
          Refresh
        </button>
      </div>
    </div>
  );
}
