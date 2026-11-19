import type { ReactNode } from 'react';
import { CircleAlert, CircleCheckBig, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';

export type MessageKind = 'success' | 'warning' | 'error';

type Look = { bar: string; icon: LucideIcon; iconColor: string };

/** The color and icon of each kind ([user-interface.md 2.2](../../../docs/design/user-interface.md#22-message-boxes)). */
const looks: Record<MessageKind, Look> = {
  success: { bar: 'border-l-success', icon: CircleCheckBig, iconColor: 'text-success' },
  warning: { bar: 'border-l-warning', icon: TriangleAlert, iconColor: 'text-warning' },
  error: { bar: 'border-l-danger', icon: CircleAlert, iconColor: 'text-danger' },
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
      className={classes('flex gap-3 rounded-md border border-l-4 border-border bg-surface p-4', look.bar, className)}
    >
      {/* As tall as the first line (title or text), so the icon is centered on it. */}
      <span className="flex h-5 shrink-0 items-center">
        <Icon className={classes('size-5', look.iconColor)} aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        {title && <p className="font-label text-heading">{title}</p>}
        <div className="font-body text-text-secondary">{children}</div>
      </div>
    </div>
  );
}
