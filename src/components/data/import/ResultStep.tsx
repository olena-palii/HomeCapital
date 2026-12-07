import { countOf, formatNumber } from '../../../format/formatters';
import { Button, MessageBox, TextInput } from '../../base';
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

/** What an import did with the rows of one step of a statement format. */
export type StepCounts = {
  name: string;
  imported: number;
  updated: number;
  changed: number;
  duplicates: number;
  failed: number;
};

/** The columns of the counts of every step, with the key of each. */
const countColumns: { key: Exclude<keyof StepCounts, 'name'>; label: string }[] = [
  { key: 'imported', label: 'Imported' },
  { key: 'updated', label: 'Updated' },
  { key: 'changed', label: 'Changed' },
  { key: 'duplicates', label: 'Duplicates' },
  { key: 'failed', label: 'Failed' },
];

/** The saving of the format of an import of a statement, under its result. */
export type FormatSave = {
  /** The name of the format applied when the import changed it: Update and Save as new are offered then. */
  changed?: string;
  /** The name a new format is saved under. */
  name: string;
  onNameChange: (name: string) => void;
  onSave: () => void;
  /** Replaces the format applied. */
  onUpdate: () => void;
  /** What the save says once it is done; the buttons go then. */
  saved?: string;
  /** Why the last save failed, under the buttons. */
  error?: string;
};

export type ResultStepProps = {
  result: ImportOutcome;
  /** The counts of every step of an import of a statement, in a table under the result. */
  steps?: StepCounts[];
  /** The saving of the format the import read the file by; none when nothing is offered. */
  save?: FormatSave;
  /** The rows of the file the Filter step left out; its line shows when there are any. */
  filteredOut?: number;
  /** The download that could not be saved last, with the reason; its error shows under the result. */
  notSaved: NotSaved | null;
};

/** Step 5 of the import wizard: what the import did. Its downloads are in the footer, before Close. */
export function ResultStep({ result, steps, save, filteredOut = 0, notSaved }: ResultStepProps) {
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
      {steps && steps.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-border">
          <table aria-label="Result by step" className="w-full border-collapse">
            <thead className="bg-surface-muted">
              <tr>
                <th className="font-overline px-3 py-2 text-left whitespace-nowrap text-text-secondary">Step</th>
                {countColumns.map(({ key, label }) => (
                  <th key={key} className="font-overline px-3 py-2 text-right whitespace-nowrap text-text-secondary">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {steps.map((step) => (
                <tr key={step.name} className="border-t border-border">
                  <td className="font-body px-3 py-2 text-text">{step.name}</td>
                  {countColumns.map(({ key }) => (
                    <td key={key} className="font-numeric px-3 py-2 text-right text-text">
                      {formatNumber(step[key], 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {save?.saved && <MessageBox kind="success">{save.saved}</MessageBox>}
      {save && !save.saved && (
        <div className="flex flex-col gap-2">
          {save.changed && <p className="font-body text-text">{`${save.changed} was changed`}</p>}
          <div className="flex items-end gap-2">
            <TextInput label="Format name" value={save.name} onChange={save.onNameChange} />
            {save.changed ? (
              <>
                <Button variant="primary" onClick={save.onUpdate}>
                  Update
                </Button>
                <Button variant="secondary" onClick={save.onSave}>
                  Save as new
                </Button>
              </>
            ) : (
              <Button variant="primary" onClick={save.onSave}>
                Save format
              </Button>
            )}
          </div>
          {save.error && <MessageBox kind="error">{save.error}</MessageBox>}
        </div>
      )}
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
