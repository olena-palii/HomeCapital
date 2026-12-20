import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'danger' | 'success';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-action text-on-action hover:bg-action-hover',
  secondary: 'border border-border-strong bg-surface text-text hover:bg-surface-muted',
  accent: 'bg-accent text-on-primary hover:bg-accent-strong',
  danger: 'bg-danger text-on-primary hover:bg-danger-strong',
  success: 'bg-success text-on-primary hover:bg-success-strong',
};

export type ButtonSize = 'standard' | 'wide' | 'fit';

function minWidth(size: ButtonSize, hasIcon: boolean): string {
  if (size === 'fit') return '';
  if (size === 'wide') return 'min-w-32';
  return hasIcon ? 'min-w-25' : 'min-w-20';
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  toolbar?: boolean;
  spinning?: boolean;
};

export function Button({
  variant,
  size = 'standard',
  icon: Icon,
  toolbar = false,
  spinning = false,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const heightOfFieldsBeside = toolbar ? 'h-8.5' : 'py-2';
  const textOnOneLineKeepingWidth = 'shrink-0 whitespace-nowrap';
  return (
    <button
      type={type}
      className={classes(
        'font-label inline-flex cursor-pointer items-center justify-center gap-2 rounded-md px-3',
        textOnOneLineKeepingWidth,

        heightOfFieldsBeside,
        minWidth(size, Icon !== undefined),
        'disabled:pointer-events-none disabled:opacity-50',
        focusRing,
        variants[variant],
        className,
      )}
      {...props}
    >
      {Icon && <Icon className={classes('size-4', spinning && 'animate-spin')} aria-hidden />}
      {children}
    </button>
  );
}

export type RowIconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: LucideIcon;
  label: string;
  frame?: 'bordered' | 'solid';
};

const frames: Record<NonNullable<RowIconButtonProps['frame']>, string> = {
  bordered: 'border border-border-strong bg-surface text-text hover:bg-surface-muted',
  solid: 'bg-action text-on-action hover:bg-action-hover',
};

export function RowIconButton({ icon: Icon, label, frame, className, type = 'button', ...props }: RowIconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={classes(
        'inline-flex cursor-pointer items-center justify-center rounded-md',
        frame ? `size-6 ${frames[frame]}` : 'size-7 text-text-faint group-hover:text-text hover:text-text',
        'disabled:pointer-events-none disabled:opacity-50',
        focusRing,
        className,
      )}
      {...props}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}
