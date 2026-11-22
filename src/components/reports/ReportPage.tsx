import type { ReactNode } from 'react';
import { RefreshPill } from '../base';

export type ReportPageProps = {
  /** "Expenses Report", "Expenses Comparison". */
  title: string;
  /** Shows the refresh pill (user-interface.md 4.9). */
  stale?: boolean;
  onRefresh?: () => void;
  /** The sections. */
  children: ReactNode;
};

/** A report or comparison page: its title and its sections ([user-interface.md 4.7](../../../docs/design/user-interface.md#47-report-page)). */
export function ReportPage({ title, stale = false, onRefresh = () => {}, children }: ReportPageProps) {
  return (
    // At least as tall as the working area, so the refresh pill sits at its bottom on a short page too.
    <div className="flex min-h-full flex-col">
      <div className="flex flex-col gap-8">
        <h1 className="font-title text-text">{title}</h1>
        {children}
      </div>
      {stale && <RefreshPill onRefresh={onRefresh} />}
    </div>
  );
}
