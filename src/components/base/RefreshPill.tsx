import { Info, RefreshCw } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';

export type RefreshPillProps = {
  onRefresh: () => void;
};

export function RefreshPill({ onRefresh }: RefreshPillProps) {
  return (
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
