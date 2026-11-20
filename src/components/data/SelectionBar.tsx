import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { formatNumber } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from '../base';

export type SelectionBarProps = {
  /** Number of selected records on every page. */
  count: number;
  onClear: () => void;
  /** On the right, such as Update and Delete. */
  actions?: ReactNode;
};

/** The bar in place of the toolbar while rows are selected ([user-interface.md 4.1](../../../docs/design/user-interface.md#selection-bar)). */
export function SelectionBar({ count, onClear, actions }: SelectionBarProps) {
  return (
    // As high as the toolbar it replaces, so the table below does not move.
    <div className="flex h-8.5 items-center gap-2">
      {/* A chip of the count with an X that clears it, as high as the toolbar's controls. */}
      <span className="inline-flex h-8.5 shrink-0 items-center gap-1 rounded-md border border-border-strong pr-1 pl-3">
        <span className="font-label text-heading">{`${formatNumber(count, 0)} selected`}</span>
        <Tooltip content="Clear selection">
          <button
            type="button"
            aria-label="Clear selection"
            onClick={onClear}
            className={classes(
              'inline-flex size-7 cursor-pointer items-center justify-center rounded-sm text-text-faint hover:text-text',
              focusRing,
            )}
          >
            <X className="size-4" aria-hidden />
          </button>
        </Tooltip>
      </span>
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
