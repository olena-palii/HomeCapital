import { Lock } from 'lucide-react';

export type LockedFieldsNoticeProps = {
  message: string;
};

export function LockedFieldsNotice({ message }: LockedFieldsNoticeProps) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-surface-muted px-3 py-2 text-text-muted">
      <Lock className="size-3.5 shrink-0" aria-hidden />
      <span className="font-caption">{message}</span>
    </div>
  );
}
