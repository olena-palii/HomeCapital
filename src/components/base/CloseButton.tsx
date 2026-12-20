import type { ButtonHTMLAttributes } from 'react';
import { X } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type CloseButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  label?: string;
  size?: 'md' | 'sm';
  tooltip?: boolean;
};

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
