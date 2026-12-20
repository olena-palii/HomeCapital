import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
};

export function IconButton({ icon: Icon, label, shortcut, className, type = 'button', ...props }: IconButtonProps) {
  const tooltip = shortcut ? (
    <span className="flex items-center gap-2">
      {label}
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
  pressed?: boolean;
};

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
