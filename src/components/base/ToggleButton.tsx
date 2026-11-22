import type { ReactNode } from 'react';
import { Toggle } from 'radix-ui';
import { classes, focusRing } from '../../styles/classes';

export type ToggleButtonProps = {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  children: ReactNode;
  /** Shown before the text, for example a line sample. */
  icon?: ReactNode;
};

/** A button that stays pressed or not, such as a legend button of a chart ([user-interface.md 6.1](../../../docs/design/user-interface.md#expense-history-line-chart)). */
export function ToggleButton({ pressed, onPressedChange, children, icon }: ToggleButtonProps) {
  return (
    <Toggle.Root
      pressed={pressed}
      onPressedChange={onPressedChange}
      className={classes(
        'group font-label inline-flex cursor-pointer items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 py-1',
        'text-text-faint hover:bg-surface-subtle data-[state=on]:text-text',
        focusRing,
      )}
    >
      {icon && <span className="inline-flex opacity-35 group-data-[state=on]:opacity-100">{icon}</span>}
      {children}
    </Toggle.Root>
  );
}
