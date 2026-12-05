import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import {
  autoMap,
  filterRows,
  importInput,
  missingGroups,
  missingNeeds,
  missingRequired,
  pickMode,
  readCsv,
} from '../../../csv';
import type {
  AmountSign,
  ColumnFilter,
  CsvSettings,
  FieldGroup,
  Filtered,
  FixedValues,
  ImportField,
  ImportMode,
  Mapping,
} from '../../../csv';
import { Button, Dialog, DialogBody, DialogFooter } from '../../base';
import { StepIndicator } from './StepIndicator';
import { UploadStep } from './UploadStep';
import { MapStep } from './MapStep';
import type { WizardField } from './MapStep';
import { FilterStep } from './FilterStep';
import { ConfirmStep } from './ConfirmStep';
import type { ConfirmField } from './ConfirmStep';
import { FailedStep, ResultStep } from './ResultStep';
import type { DownloadKind, DownloadOutcome, ImportOutcome, ImportQuestion, NotSaved } from './ResultStep';
import { RunningStep } from './RunningStep';
import type { StepState } from './StepIndicator';

/** What an import gets besides its rows: the name of the file, the dates of Confirm, and an answer to a question. */
export type ImportMore = { fileName: string; values: Record<string, string>; answer?: string };

/** How an import was set: the columns of its file, and what its Map and Filter steps held. */
export type ImportSetup = {
  /** The header row of the file. */
  header: string[];
  mapping: Mapping;
  fixed: FixedValues;
  held: Record<string, unknown>;
  sign: AmountSign;
  filters: ColumnFilter[];
  /** The key of the mode of Map, for a wizard with modes. */
  mode?: string;
};

export type ImportWizardProps = {
  /** "category": the mapping list title "Map category fields to CSV columns". */
  recordName: string;
  /** Importable fields in the standard order: the order of the mapping list and the preview. */
  fields: WizardField[];
  /** Groups of fields of which at least one has to take a column or a value, such as the parts of an account. */
  oneOf?: FieldGroup[];
  /** Ways to map a file, such as one side of a transfer or both: Map shows a toggle of them, and `oneOf` is not used. */
  modes?: ImportMode[];
  /**
   * Imports the rows with the backend mapping header -> field key. A field with a value set by hand comes as a column
   * of its own after the columns of the file, with that value in every row. `more` holds the name of the file, the
   * dates of Confirm by key, and the answer to the question of the outcome before, when the import runs again after
   * it.
   */
  onImport: (rows: string[][], columns: Record<string, string>, more: ImportMore) => Promise<ImportOutcome>;
  /** Dates of the Confirm step that go with the import, such as the period of a statement; none by default. */
  confirmFields?: ConfirmField[];
  /**
   * What the dates of Confirm start with, for the rows to import as `onImport` would get them; asked each time
   * Confirm opens from Filter.
   */
  confirmValues?: (rows: string[][], columns: Record<string, string>) => Promise<Record<string, string>>;
  /** Saves the duplicates or the errors table; the page picks the file name. */
  onDownload: (kind: DownloadKind, rows: string[][]) => Promise<DownloadOutcome>;
  onClose: () => void;
  /** How the last import was set: a file with the same columns opens set the same way. */
  remembered?: ImportSetup;
  /** Called with how the import is set when it starts. */
  onRemember?: (setup: ImportSetup) => void;
  /** A file to start with, read at once as if it was dropped: the wizard opens on Map. For the gallery. */
  file?: File;
};

/** What the wizard shows. */
type Step =
  | { kind: 'upload' }
  | {
      kind: 'map' | 'filter' | 'confirm';
      file: File;
      rows: string[][];
      /** The top rows of the file as they are: the rows that can head its table. */
      lead: string[][];
      settings: CsvSettings;
      mapping: Mapping;
      /** The values set by hand, by field. */
      fixed: FixedValues;
      /** What the controls of the fields with a value set by hand hold, by field. */
      held: Record<string, unknown>;
      /** Next was clicked with a required field or a group missing. */
      checked: boolean;
      /** What the import does with the sign of the amount. */
      sign: AmountSign;
      filters: ColumnFilter[];
      /** The key of the mode of Map, for a wizard with modes. */
      mode?: string;
      /** Next was clicked with no row to import. */
      noRows: boolean;
      /** What the dates of Confirm hold, by key. */
      values?: Record<string, string>;
      /** The question the last import asked; Confirm shows it until it is answered. */
      question?: ImportQuestion;
    }
  | { kind: 'running'; fileName: string; rowCount: number }
  | { kind: 'result'; result: ImportOutcome; /** The rows of the file the Filter step left out. */ filteredOut: number }
  | { kind: 'failed'; message: string };

const stepNames = ['Upload', 'Map', 'Filter', 'Confirm', 'Result'];

/** How long "Importing data..." shows at least, like every loading indicator (user-interface.md 2). */
const minimumRunning = 400;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const stepIndex: Record<Step['kind'], number> = {
  upload: 0,
  map: 1,
  filter: 2,
  confirm: 3,
  running: 4,
  result: 4,
  failed: 4,
};

/** The CSV import wizard of [user-interface.md 4.5](../../../../docs/design/user-interface.md#45-csv-import-wizard). */
export function ImportWizard({
  recordName,
  fields,
  oneOf,
  modes,
  onImport,
  onDownload,
  onClose,
  remembered,
  onRemember,
  file,
  confirmFields,
  confirmValues,
}: ImportWizardProps) {
  const [step, setStep] = useState<Step>({ kind: 'upload' });
  const [uploadError, setUploadError] = useState<string | null>(null);
  /** The download that could not be saved last, if any, with the reason. */
  const [notSaved, setNotSaved] = useState<NotSaved | null>(null);

  /**
   * Reads the file with the settings given, detecting the others, and maps its columns from scratch; a file with the
   * columns of the remembered import is set as that import was.
   */
  const read = async (file: File, passed?: CsvSettings) => {
    const { rows, settings, lead } = readCsv(new Uint8Array(await file.arrayBuffer()), passed);
    const header = rows[0] ?? [];
    const same =
      remembered !== undefined &&
      remembered.header.length === header.length &&
      remembered.header.every((name, index) => name === header[index]);
    // A field set only by hand takes no column, even one named after it.
    const columnFields = fields.filter((field) => !field.handOnly);
    const picked = modes && pickMode(header, columnFields, modes);
    const scratch = {
      mapping: picked ? picked.mapping : autoMap(header, columnFields),
      fixed: {},
      held: {},
      sign: 'as-is' as const,
      filters: [],
      mode: picked?.mode.key,
    };
    const { mapping, fixed, held, sign, filters, mode } = same ? remembered : scratch;
    return {
      kind: 'map' as const,
      file,
      rows,
      lead,
      settings,
      mapping,
      fixed,
      held,
      checked: false,
      sign,
      filters,
      mode,
      noRows: false,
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

  const run = async (step: Extract<Step, { rows: string[][] }>, { rows, kept, total }: Filtered, answer?: string) => {
    const { file, mapping, fixed, held, sign, filters, mode } = step;
    const input = importInput(rows, mapping, fields, fixed);
    onRemember?.({ header: step.rows[0], mapping, fixed, held, sign, filters, mode });
    setStep({ kind: 'running', fileName: file.name, rowCount: kept });
    const more = { fileName: file.name, values: step.values ?? {}, ...(answer === undefined ? {} : { answer }) };
    // A quick import still shows its screen for a moment, so it does not flash.
    const [outcome] = await Promise.allSettled([onImport(input.rows, input.columns, more), wait(minimumRunning)]);
    if (outcome.status === 'fulfilled' && outcome.value.question)
      return setStep({ ...step, kind: 'confirm', question: outcome.value.question });
    setStep(
      outcome.status === 'fulfilled'
        ? { kind: 'result', result: outcome.value, filteredOut: total - kept }
        : { kind: 'failed', message: messageOf(outcome.reason) },
    );
  };

  /** Opens Confirm from Filter; its dates start with what the page gives for the rows to import. */
  const confirm = (step: Extract<Step, { rows: string[][] }>, { rows }: Filtered) => {
    const opened = { ...step, kind: 'confirm' as const, question: undefined, values: step.values ?? {} };
    setStep(opened);
    if (!confirmValues) return;
    const input = importInput(rows, step.mapping, fields, step.fixed);
    void confirmValues(input.rows, input.columns)
      .then((values) =>
        // Only while Confirm is still open on these rows: the user may have gone back by now.
        setStep((current) => (current === opened ? { ...opened, values } : current)),
      )
      .catch(() => undefined);
  };

  // The rows the Filter step lets through, with the sign of the amount handled: read once per change of what
  // decides them, for the count, the preview, Next, and the import.
  const source = step.kind === 'filter' || step.kind === 'confirm' ? step : undefined;
  const { rows, mapping, sign, filters } = source ?? {};
  const passing = useMemo(
    () => (rows && mapping && sign && filters ? filterRows(rows, optionsOf(fields, mapping, sign, filters)) : none),
    [fields, rows, mapping, sign, filters],
  );

  /**
   * The Filter step after a change of the Amount rule or the filters: the error of a Next that found no rows goes
   * once a row passes, so it comes back only with another Next.
   */
  const changed = (step: Extract<Step, { rows: string[][] }>) => {
    const { kept } = filterRows(step.rows, optionsOf(fields, step.mapping, step.sign, step.filters));
    return step.noRows && kept > 0 ? { ...step, noRows: false } : step;
  };

  /** Saves a table of the result; a failure names the file that was not saved and why, a cancel shows nothing. */
  const download = async (kind: DownloadKind, result: ImportOutcome) => {
    const extra = result.downloads?.find((table) => table.kind === kind);
    try {
      const saved = await onDownload(
        kind,
        extra ? extra.rows : kind === 'duplicates' ? result.duplicateRows : result.failedRows,
      );
      setNotSaved(saved.ok ? null : { kind, reason: saved.issues.map((issue) => issue.message).join('\n') });
    } catch (error) {
      setNotSaved({ kind, reason: messageOf(error) });
    }
  };

  return (
    <Dialog title="Import from CSV" size="wide" busy={step.kind === 'running'} onClose={onClose}>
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
              oneOf={oneOf}
              modes={modes}
              mode={step.mode}
              fileName={step.file.name}
              rows={step.rows}
              lead={step.lead}
              settings={step.settings}
              onSettingsChange={(settings) => void read(step.file, settings).then(setStep)}
              mapping={step.mapping}
              fixed={step.fixed}
              held={step.held}
              onChange={(mapping, fixed, held, mode = step.mode) => setStep({ ...step, mapping, fixed, held, mode })}
              checked={step.checked}
            />
          )}
          {step.kind === 'filter' && (
            <FilterStep
              rows={step.rows}
              sign={amountColumn(fields, step.mapping) === undefined ? undefined : step.sign}
              onSignChange={(sign) => setStep(changed({ ...step, sign }))}
              filters={step.filters}
              onFiltersChange={(filters) => setStep(changed({ ...step, filters }))}
              kept={passing.kept}
              checked={step.noRows}
            />
          )}
          {step.kind === 'confirm' && (
            <ConfirmStep
              fields={fields}
              rows={passing.rows}
              total={step.rows.length - 1}
              mapping={step.mapping}
              fixed={step.fixed}
              extraFields={confirmFields}
              values={step.values}
              onValuesChange={(values) => setStep({ ...step, values })}
              question={step.question}
            />
          )}
          {step.kind === 'running' && <RunningStep fileName={step.fileName} rowCount={step.rowCount} />}
          {step.kind === 'failed' && <FailedStep message={step.message} />}
          {step.kind === 'result' && (
            <ResultStep result={step.result} filteredOut={step.filteredOut} notSaved={notSaved} />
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
                  missingRequired(step.mapping, fields, step.fixed).length > 0 ||
                    missingOf(step, fields, oneOf, modes).length > 0
                    ? { ...step, checked: true }
                    : { ...step, kind: 'filter' },
                )
              }
            >
              Next
            </Button>
          </>
        )}
        {step.kind === 'filter' && (
          <>
            <Button variant="secondary" onClick={() => setStep({ ...step, kind: 'map' })}>
              Back
            </Button>
            <Button
              variant="primary"
              onClick={() => (passing.kept === 0 ? setStep({ ...step, noRows: true }) : confirm(step, passing))}
            >
              Next
            </Button>
          </>
        )}
        {step.kind === 'confirm' && step.question && (
          <>
            <Button variant="secondary" onClick={() => setStep({ ...step, question: undefined })}>
              {step.question.cancel}
            </Button>
            <Button variant="primary" onClick={() => void run(step, passing, step.question?.answer)}>
              {step.question.confirm}
            </Button>
          </>
        )}
        {step.kind === 'confirm' && !step.question && (
          <>
            <Button variant="secondary" onClick={() => setStep({ ...step, kind: 'filter' })}>
              Back
            </Button>
            <Button variant="primary" onClick={() => void run(step, passing)}>
              Import
            </Button>
          </>
        )}
        {step.kind === 'result' && step.result.duplicates > 0 && (
          <Button variant="secondary" icon={Download} onClick={() => void download('duplicates', step.result)}>
            Download Duplicates
          </Button>
        )}
        {step.kind === 'result' &&
          (step.result.downloads ?? [])
            .filter((table) => table.rows.length > 0)
            .map((table) => (
              <Button
                key={table.kind}
                variant="secondary"
                icon={Download}
                onClick={() => void download(table.kind, step.result)}
              >
                {`Download ${table.label}`}
              </Button>
            ))}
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
 * What the mapping still needs besides the required fields: the groups of the mode it is in, or of `oneOf` without
 * modes.
 */
function missingOf(
  { mapping, fixed, mode }: { mapping: Mapping; fixed: FixedValues; mode?: string },
  fields: ImportField[],
  oneOf: FieldGroup[] | undefined,
  modes: ImportMode[] | undefined,
): string[] {
  const current = modes?.find((each) => each.key === mode);
  if (current) return missingNeeds(mapping, fields, current, fixed);
  return missingGroups(mapping, fields, oneOf, fixed).map((group) => group.name);
}

/** No rows: what passes while no file is being filtered. */
const none: Filtered = { rows: [], kept: 0, total: 0 };

/** The column of the file mapped to the amount field; none when the wizard has no such field or it has no column. */
function amountColumn(fields: WizardField[], mapping: Mapping): number | undefined {
  const key = fields.find((field) => field.amount)?.key;
  const index = Object.keys(mapping).find((column) => mapping[Number(column)] === key);
  return key === undefined || index === undefined ? undefined : Number(index);
}

/** What the Filter step asks of `filterRows`. */
const optionsOf = (fields: WizardField[], mapping: Mapping, sign: AmountSign, filters: ColumnFilter[]) => ({
  amountColumn: amountColumn(fields, mapping),
  sign,
  filters,
});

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
