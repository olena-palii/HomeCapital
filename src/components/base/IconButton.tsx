import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: LucideIcon;
  /** Accessible name and the text of the tooltip: the button has no text. */
  label: string;
  /** The key that does the same as a click, such as "[": the tooltip shows it after the label as "Press [". */
  shortcut?: string;
};

/** Icon-only button of the header ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function IconButton({ icon: Icon, label, shortcut, className, type = 'button', ...props }: IconButtonProps) {
  const tooltip = shortcut ? (
    <span className="flex items-center gap-2">
      {label}
      {/* A grey label, like a key of the keyboard. */}
      <kbd className="font-caption rounded-sm bg-primary-hover px-1.5 py-0.5 whitespace-nowrap">Press {shortcut}</kbd>
    </span>
  ) : (
    label
  );
  return (
    <Tooltip content={tooltip}>
      <button
        type={type}
        aria-label={label}
        aria-keyshortcuts={shortcut}
        className={classes(
          'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md',
          'text-text-secondary hover:bg-border',
          'disabled:pointer-events-none disabled:opacity-50',
          focusRing,
          className,
        )}
        {...props}
      >
        <Icon className="size-5" aria-hidden />
      </button>
    </Tooltip>
  );
}

export type BorderedIconButtonProps = IconButtonProps & {
  /** Makes the button a toggle, pressed while true. */
  pressed?: boolean;
};

/**
 * Icon-only button with a border, as high as a dropdown: the page buttons of the pagination row, and the toggle of
 * converted amounts in the header.
 */
export function BorderedIconButton({
  icon: Icon,
  label,
  pressed,
  className,
  type = 'button',
  ...props
}: BorderedIconButtonProps) {
  return (
    <Tooltip content={label}>
      <button
        type={type}
        aria-label={label}
        aria-pressed={pressed}
        className={classes(
          'inline-flex size-8.5 shrink-0 cursor-pointer items-center justify-center rounded-md border',
          // A pressed toggle is dark, like a selected toggle of a toggle group.
          pressed
            ? 'border-primary bg-primary text-on-primary hover:bg-primary-hover'
            : 'border-border-strong bg-surface text-text hover:bg-surface-muted',
          'disabled:pointer-events-none disabled:opacity-50',
          focusRing,
          className,
        )}
        {...props}
      >
        <Icon className="size-4" aria-hidden />
      </button>
    </Tooltip>
  );
}
