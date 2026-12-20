import { countOf, formatNumber } from '../../../format/formatters';
import { Button, MessageBox, TextInput } from '../../base';
import { ResultPanel } from './ResultPanel';

export type ImportOutcome = {
  imported: number;
  duplicates: number;
  duplicateRows: string[][];
  failed: number;
  failedRows: string[][];
  question?: ImportQuestion;
  counts?: ImportCount[];
  downloads?: ImportDownload[];
};

export type ImportQuestion = {
  title: string;
  lines: string[];
  confirm: string;
  cancel: string;
  answer: string;
};

export type ImportCount = { count: number; noun: string; verb: string };

export type ImportDownload = { kind: string; label: string; rows: string[][] };

export type DownloadOutcome = { ok: true } | { ok: false; issues: { message: string }[] };

export type DownloadKind = 'duplicates' | 'errors' | (string & {});

const notSavedTitles: Record<DownloadKind, string> = {
  duplicates: 'Could not save the skipped duplicates',
  errors: 'Could not save the rows with errors',
};

export type NotSaved = { kind: DownloadKind; reason: string };

function notSavedTitle(kind: DownloadKind, downloads: ImportDownload[] = []): string {
  if (kind === 'duplicates' || kind === 'errors') return notSavedTitles[kind];
  const label = downloads.find((download) => download.kind === kind)?.label ?? kind;
  return `Could not save the ${label.toLowerCase()}`;
}

export type StepCounts = {
  name: string;
  imported: number;
  updated: number;
  changed: number;
  duplicates: number;
  failed: number;
};

const countColumns: { key: Exclude<keyof StepCounts, 'name'>; label: string }[] = [
  { key: 'imported', label: 'Imported' },
  { key: 'updated', label: 'Updated' },
  { key: 'changed', label: 'Changed' },
  { key: 'duplicates', label: 'Duplicates' },
  { key: 'failed', label: 'Failed' },
];

export type FormatSave = {
  changed?: string;
  name: string;
  onNameChange: (name: string) => void;
  onSave: () => void;
  onUpdate: () => void;
  saved?: string;
  error?: string;
};

export type ResultStepProps = {
  result: ImportOutcome;
  steps?: StepCounts[];
  save?: FormatSave;
  notSaved: NotSaved | null;
};

export function ResultStep({ result, steps, save, notSaved }: ResultStepProps) {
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
  message: string;
};

export function FailedStep({ message }: FailedStepProps) {
  return (
    <ResultPanel kind="error" title="Import Failed">
      <p className="whitespace-pre-line">{message}</p>
    </ResultPanel>
  );
}
