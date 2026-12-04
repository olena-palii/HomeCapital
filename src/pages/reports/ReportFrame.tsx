import type { ReactNode, Ref } from 'react';
import { EmptyState, Tabs } from '../../components/base';
import type { Tab } from '../../components/base';
import { ReportPage, ReportPeriodBar } from '../../components/reports';
import type { ReportPeriodBarProps } from '../../components/reports';
import type { Report } from './useReport';

export type ReportFrameProps<V extends string> = {
  /** "Expenses Report". */
  title: string;
  /** The loaded calls of the page: whether they are stale and whether the first load still runs. */
  report: Pick<Report<Record<string, unknown>>, 'stale' | 'firstLoad'>;
  /** Shows the refresh pill also when something the report does not load is stale, such as stock prices. */
  stale?: boolean;
  onRefresh: () => void;
  /** The period bar; nothing until the period is known. */
  periodBar?: ReportPeriodBarProps | null;
  /** Accessible name of the tab list, for example "Expenses report sections". */
  tabsLabel: string;
  tabs: readonly Tab<V>[];
  tab: V;
  onTabChange: (tab: V) => void;
  /** The tabs with nothing to show: the open one shows a single empty state instead of its sections. */
  emptyTabs: Partial<Record<V, boolean>>;
  /** Text of that empty state, for example "No data available for 2025". */
  emptyText: string;
  /** The "Could not export" alert of `useReportExport`. */
  exportAlert?: ReactNode;
  /** The element around the period bar and the tabs: a page finds the scrolled working area from it. */
  rootRef?: Ref<HTMLDivElement>;
  /** The sections of the open tab. */
  children: ReactNode;
};

/**
 * The frame every report page has ([user-interface.md 4.7](../../../docs/design/user-interface.md#47-report-page)):
 * the title, the period bar, the tabs, and the sections of the open tab or its empty state.
 */
export function ReportFrame<V extends string>({
  title,
  report,
  stale = false,
  onRefresh,
  periodBar,
  tabsLabel,
  tabs,
  tab,
  onTabChange,
  emptyTabs,
  emptyText,
  exportAlert,
  rootRef,
  children,
}: ReportFrameProps<V>) {
  return (
    <ReportPage title={title} stale={report.stale || stale} firstLoad={report.firstLoad} onRefresh={onRefresh}>
      <div ref={rootRef} className="flex flex-col gap-4">
        {periodBar && <ReportPeriodBar {...periodBar} />}
        <Tabs label={tabsLabel} value={tab} onChange={onTabChange} tabs={tabs} listClassName="min-w-fit">
          <div className="flex flex-col gap-8 pt-6">
            {emptyTabs[tab] ? (
              <div className="flex min-h-60 items-center justify-center">
                <EmptyState text={emptyText} className="flex-1" />
              </div>
            ) : (
              children
            )}
          </div>
        </Tabs>
      </div>
      {exportAlert}
    </ReportPage>
  );
}
