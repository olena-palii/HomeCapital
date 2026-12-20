import { useState } from 'react';
import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { toPng } from 'html-to-image';
import { AlertDialog, Button } from '../../components/base';
import type { ReportSectionProps } from '../../components/reports';
import type { Result } from '@services';

const EXPORT_PIXEL_RATIO_SHARP_ON_ANY_SCREEN = 2;

function imageOptions() {
  const themeSurfaceSoTextReadsInAnyViewer = getComputedStyle(document.documentElement)
    .getPropertyValue('--color-surface')
    .trim();
  return { pixelRatio: EXPORT_PIXEL_RATIO_SHARP_ON_ANY_SCREEN, backgroundColor: themeSurfaceSoTextReadsInAnyViewer };
}

function messageOf(result: Result<unknown>): string | null {
  return result.ok ? null : result.issues.map((issue) => issue.message).join('\n');
}

const MESSAGE_OF_UNLOADED_IMAGE_EVENT = 'The chart could not be drawn';

function errorOf(error: unknown): string {
  return error instanceof Error ? error.message : MESSAGE_OF_UNLOADED_IMAGE_EVENT;
}

export type SectionExport = Pick<ReportSectionProps<unknown>, 'exportAs' | 'exporting' | 'onExport'>;

export function useReportExport(): {
  exporting: (key: string) => boolean;
  png: (key: string, node: HTMLElement, fileName: string) => void;
  csv: (key: string, fileName: string, rows: string[][]) => void;
  pngOf: (key: string, fileName: string) => SectionExport;
  csvOf: (key: string, fileName: string, rows: () => string[][] | null) => SectionExport;
  alert: ReactNode;
} {
  const [runningKeys, setRunningKeys] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);

  const run = (key: string, save: () => Promise<Result<unknown>>) => {
    setRunningKeys((current) => new Set(current).add(key));
    void save()
      .then(messageOf, errorOf)
      .then((message) => message !== null && setFailed(message))
      .finally(() =>
        setRunningKeys((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        }),
      );
  };
  const close = () => setFailed(null);

  const png = (key: string, node: HTMLElement, fileName: string) =>
    run(key, () => toPng(node, imageOptions()).then((dataUrl) => window.api.files.savePng(fileName, dataUrl)));
  const csv = (key: string, fileName: string, rows: string[][]) =>
    run(key, () => window.api.files.saveCsv(fileName, rows));

  return {
    exporting: (key) => runningKeys.has(key),
    png,
    csv,
    pngOf: (key, fileName) => ({
      exportAs: 'png',
      exporting: runningKeys.has(key),
      onExport: (node) => png(key, node, fileName),
    }),
    csvOf: (key, fileName, rows) => ({
      exportAs: 'csv',
      exporting: runningKeys.has(key),
      onExport: () => {
        const lines = rows();
        if (lines !== null) csv(key, fileName, lines);
      },
    }),
    alert: failed !== null && (
      <AlertDialog
        tone="danger"
        icon={CircleAlert}
        title="Could not export"
        onClose={close}
        actions={
          <Button variant="primary" onClick={close}>
            OK
          </Button>
        }
      >
        <p className="whitespace-pre-line">{failed}</p>
      </AlertDialog>
    ),
  };
}
