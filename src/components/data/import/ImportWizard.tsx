import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { ImportResult, Result, SaveFileResult } from '@services';
import { autoMap, importInput, missingRequired, readCsv } from '../../../csv';
import type { CsvSettings, FixedValues, Mapping } from '../../../csv';
import { Button, Dialog, DialogBody, DialogFooter } from '../../base';
import { StepIndicator } from './StepIndicator';
import { UploadStep } from './UploadStep';
import { MapStep } from './MapStep';
import type { WizardField } from './MapStep';
import { ConfirmStep } from './ConfirmStep';
import { FailedStep, ResultStep } from './ResultStep';
import type { DownloadKind, NotSaved } from './ResultStep';
import { RunningStep } from './RunningStep';
import type { StepState } from './StepIndicator';

export type ImportWizardProps = {
  /** "category": the mapping list title "Map category fields to CSV columns". */
  recordName: string;
  /** Importable fields in the standard order: the order of the mapping list and the preview. */
  fields: WizardField[];
  /**
   * Imports the rows with the backend mapping header -> field key. A field with a value set by hand comes as a column
   * of its own after the columns of the file, with that value in every row.
   */
  onImport: (rows: string[][], columns: Record<string, string>) => Promise<ImportResult>;
  /** Saves the duplicates or the errors table; the page picks the file name. */
  onDownload: (kind: DownloadKind, rows: string[][]) => Promise<Result<SaveFileResult>>;
  onClose: () => void;
  /** Lines the Result step shows after the counts of a finished import, such as where some rows went. */
  resultDetails?: (result: ImportResult) => string[];
  /** A file to start with, read at once as if it was dropped: the wizard opens on Map. For the gallery. */
  file?: File;
};

/** What the wizard shows. */
type Step =
  | { kind: 'upload' }
  | {
      kind: 'map' | 'confirm';
      file: File;
      rows: string[][];
      settings: CsvSettings;
      mapping: Mapping;
      /** The values set by hand, by field. */
      fixed: FixedValues;
      /** What the controls of the fields with a value set by hand hold, by field. */
      held: Record<string, unknown>;
      /** Next was clicked with a required field missing. */
      checked: boolean;
    }
  | { kind: 'running'; fileName: string; rowCount: number }
  | { kind: 'result'; result: ImportResult }
  | { kind: 'failed'; message: string };

const stepNames = ['Upload', 'Map', 'Confirm', 'Result'];

/** How long "Importing data..." shows at least, like every loading indicator (user-interface.md 2). */
const minimumRunning = 400;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const stepIndex: Record<Step['kind'], number> = { upload: 0, map: 1, confirm: 2, running: 3, result: 3, failed: 3 };

/** The CSV import wizard of [user-interface.md 4.5](../../../../docs/design/user-interface.md#45-csv-import-wizard). */
export function ImportWizard({
  recordName,
  fields,
  onImport,
  onDownload,
  onClose,
  resultDetails,
  file,
}: ImportWizardProps) {
  const [step, setStep] = useState<Step>({ kind: 'upload' });
  const [uploadError, setUploadError] = useState<string | null>(null);
  /** The download that could not be saved last, if any, with the reason. */
  const [notSaved, setNotSaved] = useState<NotSaved | null>(null);

  /** Reads the file with the settings given, detecting the others, and maps its columns from scratch. */
  const read = async (file: File, passed?: CsvSettings) => {
    const { rows, settings } = readCsv(new Uint8Array(await file.arrayBuffer()), passed);
    return {
      kind: 'map' as const,
      file,
      rows,
      settings,
      mapping: autoMap(rows[0] ?? [], fields),
      fixed: {},
      held: {},
      checked: false,
    };
  };

  const open = async (file: File) => {
    let map: Awaited<ReturnType<typeof read>>;
    try {
      map = await read(file);
    } catch {
      // Such as a file deleted or locked after it was picked.
      return setUploadError('The file could not be read.');
    }
    if (map.rows.length === 0) return setUploadError('The file is empty.');
    if (map.rows.length === 1) return setUploadError('The file has no rows to import.');
    setStep(map);
  };

  // The given file is read once, when the wizard opens.
  const given = useRef(file);
  useEffect(() => {
    if (given.current) void open(given.current);
    given.current = undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the file given when the wizard opens
  }, []);

  const run = async (file: File, rows: string[][], mapping: Mapping, fixed: FixedValues) => {
    const input = importInput(rows, mapping, fields, fixed);
    setStep({ kind: 'running', fileName: file.name, rowCount: rows.length - 1 });
    // A quick import still shows its screen for a moment, so it does not flash.
    const [outcome] = await Promise.allSettled([onImport(input.rows, input.columns), wait(minimumRunning)]);
    setStep(
      outcome.status === 'fulfilled'
        ? { kind: 'result', result: outcome.value }
        : { kind: 'failed', message: messageOf(outcome.reason) },
    );
  };

  /** Saves a table of the result; a failure names the file that was not saved and why, a cancel shows nothing. */
  const download = async (kind: DownloadKind, result: ImportResult) => {
    try {
      const saved = await onDownload(kind, kind === 'duplicates' ? result.duplicateRows : result.failedRows);
      setNotSaved(saved.ok ? null : { kind, reason: saved.issues.map((issue) => issue.message).join('\n') });
    } catch (error) {
      setNotSaved({ kind, reason: messageOf(error) });
    }
  };

  return (
    <Dialog title="Import from CSV" onClose={onClose}>
      <DialogBody>
        <div className="flex flex-col gap-6">
          <StepIndicator steps={stepNames.map((name, index) => ({ name, state: stateOf(index, step) }))} />
          {step.kind === 'upload' && (
            <UploadStep onFile={(file) => void open(file)} error={uploadError} onError={setUploadError} />
          )}
          {step.kind === 'map' && (
            <MapStep
              recordName={recordName}
              fields={fields}
              fileName={step.file.name}
              rows={step.rows}
              settings={step.settings}
              onSettingsChange={(settings) => void read(step.file, settings).then(setStep)}
              mapping={step.mapping}
              fixed={step.fixed}
              held={step.held}
              onChange={(mapping, fixed, held) => setStep({ ...step, mapping, fixed, held })}
              checked={step.checked}
            />
          )}
          {step.kind === 'confirm' && (
            <ConfirmStep fields={fields} rows={step.rows} mapping={step.mapping} fixed={step.fixed} />
          )}
          {step.kind === 'running' && <RunningStep fileName={step.fileName} rowCount={step.rowCount} />}
          {step.kind === 'failed' && <FailedStep message={step.message} />}
          {step.kind === 'result' && (
            <ResultStep result={step.result} details={resultDetails?.(step.result)} notSaved={notSaved} />
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        {/* No buttons while the import runs: the footer keeps the height of a button, so the dialog keeps its shape. */}
        {step.kind === 'running' && <span aria-hidden className="h-9" />}
        {step.kind === 'upload' && (
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        )}
        {step.kind === 'map' && (
          <>
            <Button variant="secondary" onClick={() => setStep({ kind: 'upload' })}>
              Back
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                setStep(
                  missingRequired(step.mapping, fields, step.fixed).length > 0
                    ? { ...step, checked: true }
                    : { ...step, kind: 'confirm' },
                )
              }
            >
              Next
            </Button>
          </>
        )}
        {step.kind === 'confirm' && (
          <>
            <Button variant="secondary" onClick={() => setStep({ ...step, kind: 'map' })}>
              Back
            </Button>
            <Button variant="primary" onClick={() => void run(step.file, step.rows, step.mapping, step.fixed)}>
              Import
            </Button>
          </>
        )}
        {step.kind === 'result' && step.result.duplicates > 0 && (
          <Button variant="secondary" icon={Download} onClick={() => void download('duplicates', step.result)}>
            Download Duplicates
          </Button>
        )}
        {step.kind === 'result' && step.result.failed > 0 && (
          <Button variant="secondary" icon={Download} onClick={() => void download('errors', step.result)}>
            Download Errors
          </Button>
        )}
        {(step.kind === 'result' || step.kind === 'failed') && (
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
}

/**
 * The state of the step at `index` while `step` is shown. A finished import marks every step done, or the Result step
 * failed when rows failed.
 */
function stateOf(index: number, step: Step): StepState {
  const current = stepIndex[step.kind];
  if (step.kind === 'failed' && index === current) return 'failed';
  if (step.kind === 'result' && index === current) return step.result.failed > 0 ? 'failed' : 'done';
  if (index < current) return 'done';
  return index === current ? 'current' : 'future';
}

/** The message of a rejected call. */
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
