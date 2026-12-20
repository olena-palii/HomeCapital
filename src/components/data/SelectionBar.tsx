import type { ReactNode } from 'react';
import { formatNumber } from '../../format/formatters';
import { CloseButton } from '../base';

export type SelectionBarProps = {
  count: number;
  all?: boolean;
  onClear: () => void;
  actions?: ReactNode;
};

export function SelectionBar({ count, all = false, onClear, actions }: SelectionBarProps) {
  const label = all ? `All ${formatNumber(count, 0)} selected` : `${formatNumber(count, 0)} selected`;
  return (
    <div className="flex h-8.5 items-center gap-2">
      <span className="inline-flex h-8.5 shrink-0 items-center gap-1 rounded-md border border-border-strong pr-1 pl-3">
        <span className="font-label text-heading">{label}</span>
        <CloseButton label="Clear selection" size="sm" tooltip onClick={onClear} />
      </span>
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
