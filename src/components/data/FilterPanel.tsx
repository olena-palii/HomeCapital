import { useId } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { TextButton, Tooltip } from '../base';
import { classes, focusRing } from '../../styles/classes';

export type FilterPanelProps = {
  id: string;
  /** The filter groups. */
  children: ReactNode;
  /** True while any filter differs from its default: Reset is shown. */
  changed: boolean;
  onReset: () => void;
  onClose: () => void;
  /** True while rows are selected: the filters and Reset do not react; close still does. */
  disabled?: boolean;
};

/** The filter panel under the toolbar ([user-interface.md 4.1](../../../docs/design/user-interface.md#filter-panel)). */
export function FilterPanel({ id, children, changed, onReset, onClose, disabled = false }: FilterPanelProps) {
  return (
    <div
      id={id}
      role="region"
      aria-label="Filters"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted px-4 pt-3 pb-4"
    >
      {/* As high as the title; the 28px close button stands out of it evenly, so the title sits near the top. */}
      <div className="flex h-5 items-center gap-2">
        <span className="font-label mr-auto text-text">Filters</span>
        {changed && (
          <TextButton onClick={onReset} disabled={disabled}>
            Reset
          </TextButton>
        )}
        <Tooltip content="Close filters">
          <button
            type="button"
            aria-label="Close filters"
            onClick={onClose}
            className={classes(
              // Like the X of a dialog: a faint icon that darkens on hover, no background.
              '-my-1 inline-flex size-7 cursor-pointer items-center justify-center rounded-sm',
              'text-text-faint hover:text-text',
              focusRing,
            )}
          >
            <X className="size-4" aria-hidden />
          </button>
        </Tooltip>
      </div>
      {/* A disabled fieldset disables every control of the groups, whatever the page put in them. */}
      <fieldset disabled={disabled} className="flex min-w-0 flex-wrap gap-x-8 gap-y-4">
        {children}
      </fieldset>
    </div>
  );
}

export type FilterGroupProps = {
  title: string;
  /** True while this filter differs from its default: shows an accent dot after its title. */
  changed?: boolean;
  /** The control of the filter, such as a toggle button group or a dropdown. */
  children: ReactNode;
};

/** One filter of the panel: its title above its control, and a group named by the title. */
export function FilterGroup({ title, changed = false, children }: FilterGroupProps) {
  const titleId = useId();
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col items-start gap-2">
      <div className="flex items-start gap-1">
        <span id={titleId} className="font-label text-text">
          {title}
        </span>
        {changed && <span aria-hidden className="mt-0.5 size-1.5 shrink-0 rounded-full bg-accent" />}
      </div>
      {children}
    </div>
  );
}
