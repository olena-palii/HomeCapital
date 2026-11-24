import { useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { CircleAlert, Download } from 'lucide-react';
import { Button, EmptyState, Spinner, useLoadingIndicator } from '../base';
import { classes } from '../../styles/classes';

/** The state of one backend call of a report page. */
export type ReportData<T> =
  { status: 'loading'; previous?: T } | { status: 'ready'; data: T } | { status: 'empty' } | { status: 'error' };

export type ReportSectionProps<T> = {
  title: string;
  /** Optional muted caption shown below the title. */
  subtitle?: string;
  /** Optional controls in the title row next to the export button, excluded from PNG captures. */
  controls?: ReactNode;
  data: ReportData<T>;
  /** Text of the empty state, for example "No data available for 2025". */
  empty: string;
  /** Height of the content area while there is no content (first load, empty, error), for example 180 for a donut. */
  minHeight: number;
  /** Label of the export button: "Export PNG" or "Export CSV". No button without it. */
  exportAs?: 'png' | 'csv';
  /** True while the export of this section runs: the export button is disabled. */
  exporting?: boolean;
  /** Called with the node to capture for an image: the content. */
  onExport?: (node: HTMLElement) => void;
  /** The content, from the loaded data. */
  children: (data: T) => ReactNode;
};

const exportLabels = { png: 'Export PNG', csv: 'Export CSV' };

/** A section of a report page ([user-interface.md 4.7](../../../docs/design/user-interface.md#47-report-page)). */
export function ReportSection<T>({
  title,
  subtitle,
  controls,
  data,
  empty,
  minHeight,
  exportAs,
  exporting = false,
  onExport,
  children,
}: ReportSectionProps<T>) {
  const headingId = useId();
  const capture = useRef<HTMLDivElement>(null);
  const showSpinner = useLoadingIndicator(data.status === 'loading');
  // While it reloads the section keeps showing the previous data.
  const shown = data.status === 'ready' ? data.data : data.status === 'loading' ? data.previous : undefined;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {subtitle ? (
          <div className="flex min-w-fit flex-col gap-0.5">
            <h2 id={headingId} className="font-heading whitespace-nowrap text-text">
              {title}
            </h2>
            <p className="font-caption text-text-muted">{subtitle}</p>
          </div>
        ) : (
          <h2 id={headingId} className="font-heading whitespace-nowrap text-text">
            {title}
          </h2>
        )}
        {(controls || exportAs) && (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {controls}
            {exportAs && (
              <Button
                variant="secondary"
                size="wide"
                icon={Download}
                disabled={data.status !== 'ready' || exporting || showSpinner}
                onClick={() => capture.current && onExport?.(capture.current)}
              >
                {exportLabels[exportAs]}
              </Button>
            )}
          </div>
        )}
      </div>
      {shown !== undefined ? (
        <div className="relative">
          {/* Faded under the spinner it takes no pointer and no focus, and is not exported. */}
          <div ref={capture} inert={showSpinner} className={classes(showSpinner && 'pointer-events-none opacity-50')}>
            {children(shown)}
          </div>
          {showSpinner && <Spinner className="absolute inset-0 m-auto" />}
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center" style={{ minHeight }}>
          {data.status === 'loading' ? (
            showSpinner && <Spinner />
          ) : data.status === 'error' ? (
            <EmptyState icon={CircleAlert} tone="danger" text="Could not load the report" className="flex-1" />
          ) : (
            <EmptyState text={empty} className="flex-1" />
          )}
        </div>
      )}
    </section>
  );
}
