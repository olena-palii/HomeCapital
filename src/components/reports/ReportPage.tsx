import { useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import { RefreshPill, useLoadingIndicator } from '../base';
import { classes } from '../../styles/classes';
import { ReportShownContext } from './report-shown';

export type ReportPageProps = {
  title: string;
  stale?: boolean;
  onRefresh?: () => void;
  firstLoad?: boolean;
  children: ReactNode;
};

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
    <div className="flex min-h-full flex-col">
      <div className="flex flex-col gap-8">
        <h1 className="font-title text-text">{title}</h1>
        <div className={classes('contents', waiting && '*:invisible')}>{children}</div>
      </div>
      {stale && <RefreshPill onRefresh={onRefresh} />}
    </div>
  );
}
