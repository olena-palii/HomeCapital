import { useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import { RefreshPill, useLoadingIndicator } from '../base';
import { classes } from '../../styles/classes';
import { ReportShownContext } from './report-shown';

export type ReportPageProps = {
  /** "Expenses Report", "Expenses Comparison". */
  title: string;
  /** Shows the refresh pill (user-interface.md 4.9). */
  stale?: boolean;
  onRefresh?: () => void;
  /**
   * True until every call of the page has answered once. The sections stay out of sight until then, but no longer than
   * the loading indicator takes to show, so the page appears in its final layout instead of growing as answers arrive.
   */
  firstLoad?: boolean;
  /** The sections. */
  children: ReactNode;
};

/** A report or comparison page: its title and its sections ([user-interface.md 4.7](../../../docs/design/user-interface.md#47-report-page)). */
export function ReportPage({
  title,
  stale = false,
  onRefresh = () => {},
  firstLoad = false,
  children,
}: ReportPageProps) {
  const spinners = useLoadingIndicator(firstLoad);
  const waiting = firstLoad && !spinners;
  const onShown = useContext(ReportShownContext);
  useEffect(() => {
    if (!waiting) onShown();
  }, [waiting, onShown]);
  return (
    // At least as tall as the working area, so the refresh pill sits at its bottom on a short page too.
    <div className="flex min-h-full flex-col">
      <div className="flex flex-col gap-8">
        <h1 className="font-title text-text">{title}</h1>
        <div className={classes('contents', waiting && '*:invisible')}>{children}</div>
      </div>
      {stale && <RefreshPill onRefresh={onRefresh} />}
    </div>
  );
}
