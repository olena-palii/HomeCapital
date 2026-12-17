import type { ReactNode } from 'react';

/** A named group of settings: its title, then its rows in one bordered block. */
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

/** One setting of a group: its name on the left, its control on the right. */
export function SettingsRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    // A group, so a control without a name of its own, such as the buttons of Theme, is named by its row.
    <div role="group" aria-label={label} className="flex min-h-13 items-center justify-between gap-4 px-4 py-2">
      <span aria-hidden className="font-body shrink-0 text-text">
        {label}
      </span>
      {children}
    </div>
  );
}
