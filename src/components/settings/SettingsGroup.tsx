import type { ReactNode } from 'react';
import { FieldLabelHidden } from '../base';

export function SettingsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="font-label text-heading">
        {title}
      </h3>
      <div className="divide-y divide-border rounded-lg border border-border bg-surface-muted">{children}</div>
    </section>
  );
}

export function SettingsRow({
  label,
  children,
  halves = false,
}: {
  label: string;
  children: ReactNode;
  halves?: boolean;
}) {
  const layout = halves ? 'grid grid-cols-2' : 'flex justify-between';
  return (
    <div role="group" aria-label={label} className={`${layout} min-h-13 items-center gap-4 px-4 py-2`}>
      <span aria-hidden className="font-body shrink-0 text-text">
        {label}
      </span>
      {halves ? (
        <div className="justify-self-start">
          <FieldLabelHidden value>{children}</FieldLabelHidden>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
