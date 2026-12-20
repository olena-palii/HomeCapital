import { useId } from 'react';
import type { ReactNode } from 'react';
import { CloseButton, TextButton } from '../base';

export type FilterPanelProps = {
  id: string;
  children: ReactNode;
  changed: boolean;
  onReset: () => void;
  onClose: () => void;
  disabled?: boolean;
};

export function FilterPanel({ id, children, changed, onReset, onClose, disabled = false }: FilterPanelProps) {
  return (
    <div
      id={id}
      role="region"
      aria-label="Filters"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted px-4 pt-3 pb-4"
    >
      <div className="flex h-5 items-center gap-2">
        <span className="font-label mr-auto text-text">Filters</span>
        {changed && (
          <TextButton onClick={onReset} disabled={disabled}>
            Reset
          </TextButton>
        )}
        <CloseButton label="Close filters" size="sm" tooltip className="-my-1" onClick={onClose} />
      </div>
      <fieldset disabled={disabled} className="flex min-w-0 flex-wrap gap-x-8 gap-y-4">
        {children}
      </fieldset>
    </div>
  );
}

export type FilterGroupProps = {
  title: string;
  changed?: boolean;
  children: ReactNode;
};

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
