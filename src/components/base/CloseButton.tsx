import type { ButtonHTMLAttributes } from 'react';
import { X } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type CloseButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** Accessible name: "Close" by default, or what it closes or clears, such as "Close filters". */
  label?: string;
  /** `md`, with a 20px icon, closes a dialog or a panel; `sm`, with a 16px icon, sits in a row of controls. */
  size?: 'md' | 'sm';
  /** Shows the label as a tooltip, where the button is not at the corner of a window. */
  tooltip?: boolean;
};

/**
 * The X that closes or clears something ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)):
 * a faint icon that darkens on hover, without a background. Every X of the app is this button.
 */
export function CloseButton({
  label = 'Close',
  size = 'md',
  tooltip = false,
  className,
  type = 'button',
  ...props
}: CloseButtonProps) {
  const button = (
    <button
      type={type}
      aria-label={label}
      className={classes(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-sm text-text-faint hover:text-text',
        'disabled:pointer-events-none disabled:opacity-50',
        size === 'md' ? 'h-7' : 'size-7',
        focusRing,
        className,
      )}
      {...props}
    >
      <X className={size === 'md' ? 'size-5' : 'size-4'} aria-hidden />
    </button>
  );
  return tooltip ? <Tooltip content={label}>{button}</Tooltip> : button;
}
