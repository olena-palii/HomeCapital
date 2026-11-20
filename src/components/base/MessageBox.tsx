import type { ReactNode } from 'react';
import { CircleAlert, CircleCheckBig, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';

export type MessageKind = 'success' | 'warning' | 'error';

type Look = { box: string; icon: LucideIcon; iconColor: string; textColor: string };

/**
 * The colors and icon of each kind ([user-interface.md 2.2](../../../docs/design/user-interface.md#22-message-boxes)):
 * a soft background and border in the color of the kind, so a message stands out on the white of a dialog, and its
 * title and text in the dark shade of that color.
 */
const looks: Record<MessageKind, Look> = {
  success: {
    box: 'border-success-border border-l-success bg-success-soft',
    icon: CircleCheckBig,
    iconColor: 'text-success',
    textColor: 'text-success-text',
  },
  warning: {
    box: 'border-warning-border border-l-warning bg-warning-soft',
    icon: TriangleAlert,
    iconColor: 'text-warning',
    textColor: 'text-warning-text',
  },
  error: {
    box: 'border-danger-border border-l-danger bg-danger-soft',
    icon: CircleAlert,
    // The icon in the color of the bar; the text in the red of the import result panel.
    iconColor: 'text-danger',
    textColor: 'text-danger-strong',
  },
};

export type MessageBoxProps = {
  kind: MessageKind;
  title?: string;
  children: ReactNode;
  /** Layout only. */
  className?: string;
};

/** Success, warning, or error message; errors are announced as alerts, the rest as status. */
export function MessageBox({ kind, title, children, className }: MessageBoxProps) {
  const look = looks[kind];
  const Icon = look.icon;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={classes('flex gap-3 rounded-md border border-l-4 p-4', look.box, className)}
    >
      {/* As tall as the first line (title or text), so the icon is centered on it. */}
      <span className="flex h-5 shrink-0 items-center">
        <Icon className={classes('size-5', look.iconColor)} aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        {title && <p className={classes('font-label', look.textColor)}>{title}</p>}
        <div className={classes('font-body', look.textColor)}>{children}</div>
      </div>
    </div>
  );
}
