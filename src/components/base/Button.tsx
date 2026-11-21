import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'danger' | 'success';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'border border-border-strong bg-surface text-text hover:bg-surface-muted',
  accent: 'bg-accent text-on-primary hover:bg-accent-strong',
  danger: 'bg-danger text-on-primary hover:bg-danger-strong',
  success: 'bg-success text-on-primary hover:bg-success-text',
};

/** Minimum width: buttons of one size line up, a longer text makes a button wider. */
export type ButtonSize = 'standard' | 'wide' | 'fit';

/** Minimum width: 100px with an icon, 80px for a text-only button, 128px for a wide one, none for a fit one. */
function minWidth(size: ButtonSize, hasIcon: boolean): string {
  if (size === 'fit') return '';
  if (size === 'wide') return 'min-w-32';
  return hasIcon ? 'min-w-25' : 'min-w-20';
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant: ButtonVariant;
  /** `standard` by default: 100px with an icon, 80px without; `wide` (128px) for Import CSV and Export CSV; `fit`
   * (as wide as its content) for Add of a data page. */
  size?: ButtonSize;
  /** Lucide icon drawn before the text. */
  icon?: LucideIcon;
  /** 34px high like the fields beside it, for the toolbar and the selection bar; 8px vertical padding otherwise. */
  toolbar?: boolean;
};

/** Button of [user-interface.md 2](../../../docs/design/user-interface.md#2-components). */
export function Button({
  variant,
  size = 'standard',
  icon: Icon,
  toolbar = false,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={classes(
        'font-label inline-flex cursor-pointer items-center justify-center gap-2 rounded-md px-3',
        // The text stays on one line and the button keeps its width when its row is narrow.
        'shrink-0 whitespace-nowrap',
        // A fixed height, so buttons with and without a border are as high as the fields.
        toolbar ? 'h-8.5' : 'py-2',
        minWidth(size, Icon !== undefined),
        'disabled:pointer-events-none disabled:opacity-50',
        focusRing,
        variants[variant],
        className,
      )}
      {...props}
    >
      {Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </button>
  );
}

export type RowIconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: LucideIcon;
  /** Accessible name: the button has no text. */
  label: string;
};

/** Icon-only button in a table row; the row marks itself with the `group` class to brighten the icon on hover. */
export function RowIconButton({ icon: Icon, label, className, type = 'button', ...props }: RowIconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={classes(
        'inline-flex size-7 cursor-pointer items-center justify-center rounded-md',
        'text-text-faint group-hover:text-text hover:text-text',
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
