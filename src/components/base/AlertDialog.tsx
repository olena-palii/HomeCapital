import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';
import { DialogBody, DialogClose, DialogFooter, DialogFrame, DialogTitle } from './Dialog';
import type { DialogSize } from './Dialog';

export type AlertTone = 'danger' | 'warning' | 'success' | 'neutral';

const tones: Record<AlertTone, string> = {
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warning-soft text-warning',
  success: 'bg-success-soft text-success',
  neutral: 'bg-surface-subtle text-text-muted',
};

export type AlertDialogProps = {
  tone: AlertTone;
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
  busy?: boolean;
  size?: DialogSize;
};

export function AlertDialog({
  tone,
  icon: Icon,
  title,
  children,
  actions,
  onClose,
  busy = false,
  size = 'standard',
}: AlertDialogProps) {
  return (
    <DialogFrame
      onClose={onClose}
      busy={busy}
      size={size}
      header={<DialogClose busy={busy} className="absolute top-4 right-4" />}
    >
      <DialogBody>
        <div className="flex gap-4 pt-2 pr-6">
          <span className={classes('flex size-10 shrink-0 items-center justify-center rounded-full', tones[tone])}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-2">
            <DialogTitle className="font-heading text-heading">{title}</DialogTitle>
            <div className="font-body flex flex-col gap-2 text-text">{children}</div>
          </div>
        </div>
      </DialogBody>
      <DialogFooter>{actions}</DialogFooter>
    </DialogFrame>
  );
}
