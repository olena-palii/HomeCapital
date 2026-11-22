import type { ReactNode } from 'react';

export type PageTitleProps = {
  /** The page heading shown at the top left. */
  title: string;
  /** Optional buttons on the right, such as Add, Import CSV, and Export CSV. */
  actions?: ReactNode;
};

/**
 * The title row of a page (user-interface.md 4.1): title on the left, optional action buttons on the right.
 * Keeps the height of the page header buttons (38px) even without actions, so the title and what follows
 * stay in the same place across pages.
 */
export function PageTitle({ title, actions }: PageTitleProps) {
  return (
    <div className="flex min-h-9.5 items-center justify-between gap-4">
      <h1 className="font-title text-text">{title}</h1>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
