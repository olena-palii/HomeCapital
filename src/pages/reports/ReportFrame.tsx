import type { ReactNode, Ref } from 'react';
import { EmptyState, Tabs } from '../../components/base';
import type { Tab } from '../../components/base';
import { ReportPage, ReportPeriodBar } from '../../components/reports';
import type { ReportPeriodBarProps } from '../../components/reports';
import type { Report } from './useReport';

export type ReportFrameProps<V extends string> = {
  title: string;
  report: Pick<Report<Record<string, unknown>>, 'stale' | 'firstLoad'>;
  stale?: boolean;
  onRefresh: () => void;
  periodBar?: ReportPeriodBarProps | null;
  tabsLabel: string;
  tabs: readonly Tab<V>[];
  tab: V;
  onTabChange: (tab: V) => void;
  emptyTabs: Partial<Record<V, boolean>>;
  emptyText: string;
  exportAlert?: ReactNode;
  rootRef?: Ref<HTMLDivElement>;
  children: ReactNode;
};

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
