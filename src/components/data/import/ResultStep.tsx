import { countOf } from '../../../format/formatters';
import { MessageBox } from '../../base';
import { ResultPanel } from './ResultPanel';

/** What an import did, as the wizard shows it: the counts, and the tables the user can save. */
export type ImportOutcome = {
  imported: number;
  duplicates: number;
  /** The header of the file, then each row skipped as a duplicate; empty when none. */
  duplicateRows: string[][];
  failed: number;
  /** The header of the file plus an `Error` column, then each failed row with its reason; empty when none. */
  failedRows: string[][];
  /**
   * A question the import asks before it stores anything: the wizard returns to Confirm with it, and its confirming
   * button runs the import again with its answer.
   */
  question?: ImportQuestion;
  /** More lines of the result, each shown when its count is above 0: "2 records updated". */
  counts?: ImportCount[];
  /** More tables the user can save, each with a button of its own when it has rows. */
  downloads?: ImportDownload[];
};

/** A question an import asks, with the buttons that answer it. */
export type ImportQuestion = {
  title: string;
  /** The text under the title, one line each. */
  lines: string[];
  /** The confirming button, which runs the import again with `answer`. */
  confirm: string;
  /** The other button, which closes the question. */
  cancel: string;
  /** What the import is given when the user confirms. */
  answer: string;
};

/** A line of the result: `count` of `noun` and what happened to them, "2 records updated". */
export type ImportCount = { count: number; noun: string; verb: string };

/** A table of the result the user can save: "Changed Rows" gives Download Changed Rows. */
export type ImportDownload = { kind: string; label: string; rows: string[][] };

/** Whether a table was saved; the issues say why it was not. A save the user cancelled is ok. */
export type DownloadOutcome = { ok: true } | { ok: false; issues: { message: string }[] };

/** The tables of a result the user can save: the two every import has, or one of its `downloads`. */
export type DownloadKind = 'duplicates' | 'errors' | (string & {});

/** What the user saves with each download, as the error under the result names it. */
const notSavedTitles: Record<DownloadKind, string> = {
  duplicates: 'Could not save the skipped duplicates',
  errors: 'Could not save the rows with errors',
};

/** A download that could not be saved, and the reason the system gave. */
export type NotSaved = { kind: DownloadKind; reason: string };

/**
 * What the error of a download that was not saved says.
 * @param kind - the table.
 * @param downloads - the extra tables of the result.
 */
function notSavedTitle(kind: DownloadKind, downloads: ImportDownload[] = []): string {
  if (kind === 'duplicates' || kind === 'errors') return notSavedTitles[kind];
  const label = downloads.find((download) => download.kind === kind)?.label ?? kind;
  return `Could not save the ${label.toLowerCase()}`;
}

export type ResultStepProps = {
  result: ImportOutcome;
  /** The rows of the file the Filter step left out; its line shows when there are any. */
  filteredOut?: number;
  /** The download that could not be saved last, with the reason; its error shows under the result. */
  notSaved: NotSaved | null;
};

/** Step 5 of the import wizard: what the import did. Its downloads are in the footer, before Close. */
export function ResultStep({ result, filteredOut = 0, notSaved }: ResultStepProps) {
  return (
    <div className="flex flex-col gap-4">
      <ResultPanel
        kind={result.failed > 0 ? 'error' : 'success'}
        title={result.failed > 0 ? 'Import Completed with Errors!' : 'Import Successful!'}
      >
        <p>{`Successfully imported ${countOf(result.imported, 'record')}`}</p>
        {(result.counts ?? [])
          .filter(({ count }) => count > 0)
          .map(({ count, noun, verb }) => (
            <p key={`${noun} ${verb}`}>{`${countOf(count, noun)} ${verb}`}</p>
          ))}
        {result.duplicates > 0 && <p>{`${countOf(result.duplicates, 'duplicate')} skipped`}</p>}
        {filteredOut > 0 && <p>{`${countOf(filteredOut, 'row')} filtered out`}</p>}
        {result.failed > 0 && <p>{`${countOf(result.failed, 'error')} occurred`}</p>}
      </ResultPanel>
      {notSaved && (
        <MessageBox kind="error" title={notSavedTitle(notSaved.kind, result.downloads)}>
          <p className="whitespace-pre-line">{notSaved.reason}</p>
          <p>Choose another folder and try again.</p>
        </MessageBox>
      )}
    </div>
  );
}

export type FailedStepProps = {
  /** Why the import could not run. */
  message: string;
};

/** Step 5 when the import could not run at all. */
export function FailedStep({ message }: FailedStepProps) {
  return (
    <ResultPanel kind="error" title="Import Failed">
      <p className="whitespace-pre-line">{message}</p>
    </ResultPanel>
  );
}
