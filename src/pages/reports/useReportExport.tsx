import { useState } from 'react';
import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { toPng } from 'html-to-image';
import { AlertDialog, Button } from '../../components/base';
import type { Result } from '@services';

/**
 * How a chart is drawn: at twice the screen resolution, so it stays sharp on any screen, on the surface color of the theme,
 * so its text reads in any image viewer.
 */
function imageOptions() {
  const surface = getComputedStyle(document.documentElement).getPropertyValue('--color-surface').trim();
  return { pixelRatio: 2, backgroundColor: surface };
}

/** The message of a save that answered: `null` when it was saved or canceled. */
function messageOf(result: Result<unknown>): string | null {
  return result.ok ? null : result.issues.map((issue) => issue.message).join('\n');
}

/**
 * The message of a failed call or drawing. html-to-image rejects with the error event of an image it could not load,
 * which has no message of its own.
 */
function errorOf(error: unknown): string {
  return error instanceof Error ? error.message : 'The chart could not be drawn';
}

/** Saves the files of a report page's sections (user-interface.md 4.7). */
export function useReportExport(): {
  /** Whether the export of the section with this key runs. */
  exporting: (key: string) => boolean;
  /** Draws the node and saves the image with `files.savePng`. */
  png: (key: string, node: HTMLElement, fileName: string) => void;
  /** Saves the rows with `files.saveCsv`. */
  csv: (key: string, fileName: string, rows: string[][]) => void;
  /** The "Could not export" alert while an export failed, else `null`. */
  alert: ReactNode;
} {
  // Keys of the sections whose export runs: each button stays disabled until its own save answers.
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);

  // A save or a cancel shows nothing; a failure says why, as on data pages (user-interface.md 4.6).
  const run = (key: string, save: () => Promise<Result<unknown>>) => {
    setRunning((current) => new Set(current).add(key));
    void save()
      .then(messageOf, errorOf)
      .then((message) => message !== null && setFailed(message))
      .finally(() =>
        setRunning((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        }),
      );
  };
  const close = () => setFailed(null);

  return {
    exporting: (key) => running.has(key),
    png: (key, node, fileName) =>
      run(key, () => toPng(node, imageOptions()).then((dataUrl) => window.api.files.savePng(fileName, dataUrl))),
    csv: (key, fileName, rows) => run(key, () => window.api.files.saveCsv(fileName, rows)),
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
