import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: LucideIcon;
  /** Accessible name and the text of the tooltip: the button has no text. */
  label: string;
};

/** Icon-only button of the header ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function IconButton({ icon: Icon, label, className, type = 'button', ...props }: IconButtonProps) {
  return (
    <Tooltip content={label}>
      <button
        type={type}
        aria-label={label}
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

/** Icon-only button with a border, as high as a dropdown: the page buttons of the pagination row. */
export function BorderedIconButton({ icon: Icon, label, className, type = 'button', ...props }: IconButtonProps) {
  return (
    <Tooltip content={label}>
      <button
        type={type}
        aria-label={label}
        className={classes(
          'inline-flex size-8.5 shrink-0 cursor-pointer items-center justify-center rounded-md',
          'border border-border-strong bg-surface text-text hover:bg-surface-muted',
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
