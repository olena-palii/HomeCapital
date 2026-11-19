import type { ReactNode } from 'react';
import { formatNumber } from '../../format/formatters';
import { TextButton } from '../base';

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
    // As high as the toolbar it replaces, so the table below does not move; the count in line with the checkboxes.
    <div className="flex h-8.5 items-center gap-3 pl-4.25">
      <span className="font-label text-heading">{`${formatNumber(count, 0)} selected`}</span>
      <TextButton onClick={onClear}>Clear selection</TextButton>
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
