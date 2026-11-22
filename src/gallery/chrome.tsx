import { useId } from 'react';
import type { ReactNode } from 'react';
import { classes } from '../styles/classes';

/** A titled section inside a gallery page. */
export function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="font-overline text-text-secondary">
        {title}
      </h2>
      <div className={classes('flex flex-wrap items-center gap-3', className)}>{children}</div>
    </section>
  );
}

/** A labeled state or variation inside a gallery section. */
export function Example({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={title} className={classes('flex flex-col gap-2', className)}>
      <p className="font-label text-text-secondary">{title}</p>
      {children}
    </div>
  );
}
