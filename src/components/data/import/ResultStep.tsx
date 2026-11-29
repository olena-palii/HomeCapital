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
};

/** Whether a table was saved; the issues say why it was not. A save the user cancelled is ok. */
export type DownloadOutcome = { ok: true } | { ok: false; issues: { message: string }[] };

/** The tables of a result the user can save. */
export type DownloadKind = 'duplicates' | 'errors';

/** What the user saves with each download, as the error under the result names it. */
const notSavedTitles: Record<DownloadKind, string> = {
  duplicates: 'Could not save the skipped duplicates',
  errors: 'Could not save the rows with errors',
};

/** A download that could not be saved, and the reason the system gave. */
export type NotSaved = { kind: DownloadKind; reason: string };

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
        {result.duplicates > 0 && <p>{`${countOf(result.duplicates, 'duplicate')} skipped`}</p>}
        {filteredOut > 0 && <p>{`${countOf(filteredOut, 'row')} filtered out`}</p>}
        {result.failed > 0 && <p>{`${countOf(result.failed, 'error')} occurred`}</p>}
      </ResultPanel>
      {notSaved && (
        <MessageBox kind="error" title={notSavedTitles[notSaved.kind]}>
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
