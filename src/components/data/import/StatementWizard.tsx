import { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Download } from 'lucide-react';
import { applyFormat, fittingFormats, readCsv, stepCounts } from '../../../csv';
import type {
  CsvSettings,
  FieldGroup,
  FormatKeys,
  ImportMode,
  FormatStep,
  RowOrder,
  StatementFormat,
  StepRows,
  StoredFormat,
} from '../../../csv';
import { Button, DateField, Dialog, DialogBody, DialogFooter, FormRow, MessageBox, TextInput } from '../../base';
import type { ConfirmField } from './ConfirmStep';
import {
  groupIssues,
  missingGroupsOf,
  modeOf,
  newSetup,
  setupOf,
  signLabels,
  stepAccount,
  stepDetails,
  stepOf,
} from './formatSteps';
import type { StepSetup } from './formatSteps';
import { FormatSetupStep } from './FormatSetupStep';
import type { WizardField } from './MapStep';
import { FailedStep, ResultStep } from './ResultStep';
import type { DownloadKind, DownloadOutcome, ImportOutcome, ImportQuestion, NotSaved, StepCounts } from './ResultStep';
import { RunningStep } from './RunningStep';
import { StepIndicator } from './StepIndicator';
import type { StepState } from './StepIndicator';
import { StepPreviews, StepsStep } from './StepsStep';
import { StepView } from './StepView';
import type { PreviewAmounts } from './StepPreview';
import { UploadStep } from './UploadStep';
import { UTC, timeZoneOptions } from './timeZones';
import type { TimeZoneChoice } from './timeZones';

/** What an import of a statement gets besides the rows of its steps. */
export type StatementMore = {
  fileName: string;
  /** The rows of the file from its header row on, header first, as the file has them. */
  rows: string[][];
  /** The dates of Confirm, by key. */
  values: Record<string, string>;
  /** The account of the file, as its field holds it; none when the rows name their accounts. */
  account?: string;
  /** The card picked beside the account of the file; none without one. */
  card?: string;
  /** The format applied; none for an import without a format. */
  formatId?: number;
  /** The zone the file writes its dates and times in. */
  timeZone: string;
  /** Which end of the file holds its oldest row. */
  rowOrder: RowOrder;
  /** The answer to the question of the outcome before, when the import runs again after it. */
  answer?: string;
};

/** What an import of a statement did, in all and by step. */
export type StatementOutcome = ImportOutcome & { steps: StepCounts[]; action?: ImportAction };

/** What the user can do with the result of an import, in the footer before Close: "Undo Approvals". */
export type ImportAction = {
  label: string;
  icon: LucideIcon;
  /** Called with what shows the result after the action, once it is done. */
  onClick: (done: (after: StatementOutcome) => void) => void;
};

export type StatementWizardProps = {
  /** Importable fields in the standard order; the flags `amount`, `currency`, `institution`, and `account` name those fields. */
  fields: WizardField[];
  /** Every stored format, of every institution: the file says which fits. */
  formats: StoredFormat[];
  /** Every institution, with the icon of its kind when the page gives one, and the key of its mode among `modes`. */
  institutions: { id: number; name: string; icon?: LucideIcon; mode?: string }[];
  /** The modes of Map: a step shows the groups of fields of the mode of the institution chosen on Format. */
  modes?: ImportMode[];
  /** Every zone of the catalog, UTC first: the field Time zone of Format offers them. */
  timeZones: TimeZoneChoice[];
  /** The zone of the computer: a file no format fits starts with it. */
  localTimeZone: string;
  onImport: (steps: StepRows[], more: StatementMore) => Promise<StatementOutcome>;
  /** Stores a new format, or with `id` replaces that one. */
  onSaveFormat: (format: StatementFormat, id?: number) => Promise<{ ok: true } | { ok: false; message: string }>;
  /** Saves a table, such as the rows no step takes; the page picks the file name. */
  onDownload: (kind: DownloadKind, rows: string[][]) => Promise<DownloadOutcome>;
  onClose: () => void;
  /**
   * Groups of fields of which every step gives one while the file has no account (`From the rows`), such as the fields
   * that name the account of a row: Map of a step and Steps ask them. An account of the file lifts them.
   */
  oneOf?: FieldGroup[];
  /** Dates of the Confirm step that go with the import, such as the period of a statement. */
  confirmFields?: ConfirmField[];
  /**
   * What the dates of Confirm start with, for the rows of the steps as `onImport` would get them; asked each time
   * Confirm opens from Steps.
   */
  confirmValues?: (steps: StepRows[]) => Promise<Record<string, string>>;
  /** A file to start with, read at once as if it was dropped. For the gallery. */
  file?: File;
  /** The amounts of a step whose amount includes the commission, as the import stores them, for its preview. */
  previewAmounts?: PreviewAmounts;
  /** A warning on the first step, such as where the import goes while the demo is open. */
  notice?: string;
};

/** The file read: its bytes, the settings it was read with, its rows from the header row on, and its top rows. */
type Loaded = {
  file: File;
  bytes: Uint8Array;
  settings: CsvSettings;
  rows: string[][];
  lead: string[][];
  /** The formats that fit the file, the one used last first, each with its header row. */
  fitting: { format: StoredFormat; headerRow: number }[];
};

/** The format the import reads the file by, as it is changed for this import. */
type Draft = {
  /** The stored format applied; none without a format. */
  applied?: StoredFormat;
  /** The institution, as its id; empty while none is chosen. */
  institution: string;
  steps: StatementFormat['steps'];
  /** What the control of the account of the file holds; none while the rows name their accounts. */
  account?: unknown;
  /** The zone the file writes its dates and times in. */
  timeZone: string;
  /** Which end of the file holds its oldest row. */
  rowOrder: RowOrder;
};

/** What an import holds from Format on: the file, the draft, and the dates of Confirm. */
type Session = { loaded: Loaded; draft: Draft; values: Record<string, string> };

/** A step of the draft open in the step view. */
type Edit = StepSetup & {
  /** The place of the step among the steps of the draft; after the last for a new step. */
  target: number;
};

/** What the wizard shows. */
type Step =
  | {
      kind: 'upload';
      /** What was set before Back from Format: Next goes back to it. */
      session?: Session;
    }
  | {
      kind: 'format';
      session: Session;
      /** Next was clicked without an institution: its error shows. */
      checked?: boolean;
    }
  | {
      kind: 'steps';
      session: Session;
      /** Next was clicked with nothing to import: the issues show as errors. */
      checked?: boolean;
    }
  | { kind: 'step'; session: Session; edit: Edit }
  | {
      kind: 'confirm';
      session: Session;
      /** The question the last import asked; Confirm shows it until it is answered. */
      question?: ImportQuestion;
    }
  | { kind: 'running'; fileName: string; rowCount: number }
  | {
      kind: 'result';
      session: Session;
      outcome: StatementOutcome;
      /** The name the format is saved under. */
      name: string;
      /** What the save of the format said once it was done. */
      saved?: string;
      /** Why the last save of the format failed. */
      error?: string;
    }
  | { kind: 'failed'; message: string };

/** How long "Importing data..." shows at least, like every loading indicator (user-interface.md 2). */
const minimumRunning = 400;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The steps of the indicator. */
const stepNames = ['Upload', 'Format', 'Steps', 'Preview', 'Result'];

const stepIndex: Record<Step['kind'], number> = {
  upload: 0,
  format: 1,
  steps: 2,
  step: 2,
  confirm: 3,
  running: 4,
  result: 4,
  failed: 4,
};

/** The option of the account of the file that takes the account of each row from the rows. */
const fromRows = 'From the rows';

/** The value of No format in the list of formats. */
const noFormat = '-';

/**
 * The wizard of statements: a file, the format it is read by (a stored one that fits, or none), its steps, and the
 * import of the rows they take.
 */
export function StatementWizard({
  fields,
  formats,
  institutions,
  onImport,
  onSaveFormat,
  onDownload,
  onClose,
  oneOf = [],
  confirmFields = [],
  confirmValues,
  modes,
  timeZones,
  localTimeZone,
  file,
  previewAmounts,
  notice,
}: StatementWizardProps) {
  const [step, setStep] = useState<Step>({ kind: 'upload' });
  const [uploadError, setUploadError] = useState<string | null>(null);
  /** The download of the result that could not be saved last, if any, with the reason. */
  const [notSaved, setNotSaved] = useState<NotSaved | null>(null);
  const keys = useMemo(() => keysOf(fields), [fields]);
  const institutionKey = fields.find((field) => field.institution)?.key;
  const accountField = fields.find((field) => field.account);

  /** What the account field holds for the account and the card of a stored format. */
  const accountValueOf = (format: StoredFormat): unknown =>
    format.account !== undefined && format.card && accountField?.control?.card
      ? accountField.control.card.value(format.account, format.card)
      : format.account;
  const labels = Object.fromEntries(fields.map((field) => [field.key, field.label]));
  const zoneOptions = useMemo(() => timeZoneOptions(timeZones), [timeZones]);

  /** Reads a file and opens Format: with the format used last of those that fit it, or with no format. */
  const open = async (file: File) => {
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return setUploadError('The file could not be read.');
    }
    const first = readCsv(bytes);
    if (first.rows.length === 0) return setUploadError('The file is empty.');
    if (first.rows.length === 1) return setUploadError('The file has no rows to import.');
    setUploadError(null);
    const fitting = fittingFormats(first.lead, formats);
    const loaded = { file, bytes, ...first, fitting };
    const session = fitting[0]
      ? { loaded: reread(loaded, fitting[0].headerRow), draft: draftOf(fitting[0].format, accountValueOf), values: {} }
      : {
          loaded,
          draft: { institution: '', steps: [], timeZone: localTimeZone, rowOrder: 'auto' as const },
          values: {},
        };
    setStep({ kind: 'format', session });
  };

  // The given file is read once, when the wizard opens.
  const given = useRef(file);
  useEffect(() => {
    if (given.current) void open(given.current);
    given.current = undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the file given when the wizard opens
  }, []);

  // How the draft reads the file, for the counts of Steps and for Next.
  const session = 'session' in step ? step.session : undefined;
  const rows = session?.loaded.rows;
  const draft = session?.draft;
  const read = useMemo(
    () => (rows && draft ? applyFormat(rows, formatOf(draft), keys) : { steps: [], untaken: [] }),
    [rows, draft, keys],
  );
  // The rows each step of the draft takes and how many of them another step takes too, for Steps.
  const counts = useMemo(() => (rows && draft ? stepCounts(rows, formatOf(draft), keys) : []), [rows, draft, keys]);

  // The rows the step open in the step view takes, by its filters and its sign.
  const editing = step.kind === 'step' ? step.edit : undefined;
  const editTaken = useMemo(() => {
    if (!editing || !rows || !draft) return undefined;
    const { step: edited } = stepOf(
      editing,
      rows[0] ?? [],
      fields,
      institutionKey === undefined ? {} : { [institutionKey]: draft.institution },
    );
    return applyFormat(rows, formatOf({ institution: '', steps: [edited], timeZone: UTC, rowOrder: 'auto' }), keys)
      .steps[0];
  }, [editing, rows, draft, keys, fields, institutionKey]);

  /** What the account field reads an account with: the institution of the draft. */
  const accountValues = (draft: Draft) => (institutionKey === undefined ? {} : { [institutionKey]: draft.institution });

  /** The account of the file as its field holds it; none while it is not chosen. */
  const accountOf = (draft: Draft): string | undefined => {
    if (!accountField || draft.account === undefined) return undefined;
    const text = accountField.control
      ? (accountField.control.fileText ?? accountField.control.text)(draft.account, accountValues(draft))
      : typed(draft.account);
    return text.trim() === '' ? undefined : text;
  };

  /** The card picked beside the account of the file; none without one, and none without an account. */
  const cardOf = (draft: Draft): string | undefined =>
    accountOf(draft) === undefined ? undefined : accountField?.control?.card?.of(draft.account) || undefined;

  /** The account and the card of the file, as one text: what a change of either changes. */
  const fileOf = (draft: Draft) => JSON.stringify([accountOf(draft), cardOf(draft)]);

  /** Format with this draft, keeping the rest of what Format holds. */
  const withDraft = (current: Extract<Step, { kind: 'format' }>, next: Draft, loaded = current.session.loaded) =>
    setStep({ ...current, session: { ...current.session, loaded, draft: next } });

  /** The chooser of the account of the file: the control of the account field, or a text field without one. */
  const accountInput = (current: Extract<Step, { kind: 'format' }>) => {
    if (!accountField) return undefined;
    const { draft } = current.session;
    const onChange = (account: unknown) => withDraft(current, { ...draft, account });
    const control = accountField.control?.render({
      value: draft.account,
      onChange,
      values: accountValues(draft),
      none: fromRows,
    });
    if (control !== null && control !== undefined && control !== false) return control;
    return (
      <TextInput label={accountField.label} placeholder={fromRows} value={typed(draft.account)} onChange={onChange} />
    );
  };

  /** Applies another format: its steps take the place of those of the draft; No format starts with none. */
  const chooseFormat = (current: Extract<Step, { kind: 'format' }>, id: string) => {
    const { loaded, draft } = current.session;
    // No format keeps the institution and the account of the format left, with no step.
    if (id === noFormat) return withDraft(current, { ...draft, applied: undefined, steps: [] }, reread(loaded));
    const fitting = loaded.fitting.find(({ format }) => String(format.id) === id);
    if (fitting) withDraft(current, draftOf(fitting.format, accountValueOf), reread(loaded, fitting.headerRow));
  };

  /**
   * Opens the step view of the step at this place; a place after the last adds a step with the columns mapped by the
   * names of the fields.
   */
  const edit = (current: Extract<Step, { kind: 'steps' }>, target: number) => {
    const { loaded, draft } = current.session;
    const header = loaded.rows[0] ?? [];
    const stored = draft.steps[target];
    setStep({
      kind: 'step',
      session: current.session,
      edit: {
        ...(stored
          ? setupOf(stored, header, fields, accountValues(draft))
          : newSetup(header, fields, modeOf(institutions, modes, draft.institution))),
        target,
      },
    });
  };

  /** The draft with the step of the step view put back in its place, or added after the others. */
  const done = ({ session, edit }: Extract<Step, { kind: 'step' }>) => {
    const { step: edited } = stepOf(edit, session.loaded.rows[0] ?? [], fields, accountValues(session.draft));
    const steps =
      edit.target < session.draft.steps.length
        ? session.draft.steps.map((each, index) => (index === edit.target ? edited : each))
        : [...session.draft.steps, edited];
    setStep({ kind: 'steps', session: { ...session, draft: { ...session.draft, steps } } });
  };

  /** The rows and columns of every step as the import gets them, the institution of the draft among the values set by hand. */
  const importSteps = ({ loaded, draft }: Session) => {
    const steps = draft.steps.map((each) => ({
      ...each,
      fixed: institutionKey === undefined ? each.fixed : { ...each.fixed, [institutionKey]: draft.institution },
    }));
    return applyFormat(loaded.rows, formatOf({ ...draft, steps }), keys).steps;
  };

  /** Runs the import of the steps of Confirm; a question of the import returns to Confirm with it. */
  const run = async (current: Extract<Step, { kind: 'confirm' }>, answer?: string) => {
    const { session } = current;
    const { loaded, draft, values } = session;
    const steps = importSteps(session);
    const rowCount = steps.reduce((sum, each) => sum + each.rows.length - 1, 0);
    setStep({ kind: 'running', fileName: loaded.file.name, rowCount });
    const more: StatementMore = {
      fileName: loaded.file.name,
      rows: loaded.rows,
      values,
      ...(accountOf(draft) === undefined ? {} : { account: accountOf(draft) }),
      ...(cardOf(draft) === undefined ? {} : { card: cardOf(draft) }),
      ...(draft.applied ? { formatId: draft.applied.id } : {}),
      timeZone: draft.timeZone,
      rowOrder: draft.rowOrder,
      ...(answer === undefined ? {} : { answer }),
    };
    // A quick import still shows its screen for a moment, so it does not flash.
    const [result] = await Promise.allSettled([onImport(steps, more), wait(minimumRunning)]);
    if (result.status === 'fulfilled' && result.value.question)
      return setStep({ ...current, question: result.value.question });
    setStep(
      result.status === 'fulfilled'
        ? { kind: 'result', session, outcome: result.value, name: newName(session) }
        : { kind: 'failed', message: messageOf(result.reason) },
    );
  };

  /** Saves a table of the result; a failure names the file that was not saved and why, a cancel shows nothing. */
  const download = async (kind: DownloadKind, outcome: StatementOutcome) => {
    try {
      const extra = outcome.downloads?.find((table) => table.kind === kind);
      const saved = await onDownload(
        kind,
        extra ? extra.rows : kind === 'duplicates' ? outcome.duplicateRows : outcome.failedRows,
      );
      setNotSaved(saved.ok ? null : { kind, reason: saved.issues.map((issue) => issue.message).join('\n') });
    } catch (error) {
      setNotSaved({ kind, reason: messageOf(error) });
    }
  };

  /** Saves the format the steps held: as new under the name of Result, or in place of the format applied. */
  const save = async (current: Extract<Step, { kind: 'result' }>, update = false) => {
    const { session, name } = current;
    const { loaded, draft } = session;
    const id = update ? draft.applied?.id : undefined;
    const account = accountOf(draft);
    const card = cardOf(draft);
    const format: StatementFormat = {
      name: update && draft.applied ? draft.applied.name : name.trim(),
      institution_id: Number(draft.institution),
      ...(account === undefined ? {} : { account }),
      ...(card === undefined ? {} : { card }),
      header: loaded.rows[0] ?? [],
      steps: draft.steps,
      time_zone: draft.timeZone,
      row_order: draft.rowOrder,
    };
    let result: Awaited<ReturnType<typeof onSaveFormat>>;
    try {
      result = await (id === undefined ? onSaveFormat(format) : onSaveFormat(format, id));
    } catch (error) {
      result = { ok: false, message: messageOf(error) };
    }
    // What was typed while saving stays: only the outcome of the save is written over the Result shown now.
    setStep((shown) =>
      shown.kind !== 'result'
        ? shown
        : result.ok
          ? { ...shown, saved: `Format "${format.name}" ${update ? 'updated' : 'saved'}`, error: undefined }
          : { ...shown, error: result.message },
    );
  };

  const institutionName = (draft: Draft) =>
    institutions.find((institution) => String(institution.id) === draft.institution)?.name ?? '';

  /**
   * The name a new format starts with: the name of the format applied when the import changed it, else the
   * institution; with a number when a format has it.
   */
  const newName = ({ draft, loaded }: Session) => {
    const base = (isChanged(draft, loaded, fileOf) && draft.applied?.name) || institutionName(draft) || 'Format';
    const taken = new Set(formats.map((format) => format.name.toLowerCase()));
    let name = base;
    for (let count = 2; taken.has(name.toLowerCase()); count++) name = `${base} ${count}`;
    return name;
  };

  /** Format after Next: Steps, unless the institution is missing without a format. */
  const fromFormat = (current: Extract<Step, { kind: 'format' }>) =>
    setStep(
      current.session.draft.institution === ''
        ? { ...current, checked: true }
        : { kind: 'steps', session: current.session },
    );

  /** The account the rows of a step get, its short name as the account field gives it. */
  const accountOfStep = (draft: Draft, each: FormatStep) =>
    stepAccount(each, {
      key: accountField?.key,
      columns: oneOf.flatMap((group) => group.fields).filter((key) => key !== accountField?.key),
      file: accountOf(draft),
      short: (text) => accountField?.control?.short?.(text, accountValues(draft)) ?? text,
    });

  /** The groups every step has to give one field of: those of `oneOf` while the file has no account. */
  const needed = (draft: Draft) => (accountOf(draft) === undefined ? oneOf : []);

  /** What keeps the steps from being imported, a line each: no step, no row taken, or a step with no account. */
  const stepsIssues = (draft: Draft) => {
    const general = issueOf(read);
    return [...(general ? [general] : []), ...groupIssues(draft.steps, needed(draft))];
  };

  /**
   * Steps after Next: Confirm, unless there is no step, no step takes a row, or a step gives no field of a group; its
   * dates start with what the page gives.
   */
  const fromSteps = (current: Extract<Step, { kind: 'steps' }>) => {
    if (stepsIssues(current.session.draft).length > 0) return setStep({ ...current, checked: true });
    const opened: Step = { kind: 'confirm', session: current.session };
    setStep(opened);
    if (!confirmValues) return;
    void confirmValues(importSteps(current.session))
      .then((values) =>
        // Only while Confirm is still open on these steps: the user may have gone back by now.
        setStep((shown) => (shown === opened ? { ...opened, session: { ...opened.session, values } } : shown)),
      )
      .catch(() => undefined);
  };

  if (step.kind === 'step' && editTaken)
    return (
      <Dialog title="Import Statement" size="wide" onClose={onClose}>
        <StepView
          fields={fields}
          rows={step.session.loaded.rows}
          hasFile
          setup={step.edit}
          onChange={(setup) => setStep({ ...step, edit: { ...step.edit, ...setup } })}
          others={step.session.draft.steps.filter((_, index) => index !== step.edit.target).map((each) => each.name)}
          taken={editTaken}
          checkRequired
          oneOf={needed(step.session.draft)}
          mode={modeOf(institutions, modes, step.session.draft.institution)}
          context={accountValues(step.session.draft)}
          onBack={() => setStep({ kind: 'steps', session: step.session })}
          onDone={() => done(step)}
          previewAmounts={previewAmounts}
        />
      </Dialog>
    );

  return (
    <Dialog title="Import Statement" size="wide" busy={step.kind === 'running'} onClose={onClose}>
      <DialogBody>
        {/*
          The whole dialog is at least 300px high, which the smallest window (400px) has room for: the header, the
          padding of the body, and the footer take 164px of it.
        */}
        <div className="flex min-h-[calc(300px-164px)] flex-col gap-6">
          <StepIndicator steps={stepNames.map((name, index) => ({ name, state: stateOf(index, step) }))} />
          {step.kind === 'upload' && notice && <MessageBox kind="warning">{notice}</MessageBox>}
          {step.kind === 'upload' && (
            <UploadStep onFile={(file) => void open(file)} error={uploadError} onError={setUploadError} />
          )}
          {step.kind === 'format' && (
            <FormatSetupStep
              format={{
                kind: 'choose',
                options: [
                  ...step.session.loaded.fitting.map(({ format }) => ({
                    value: String(format.id),
                    label: format.name,
                  })),
                  { value: noFormat, label: 'No format' },
                ],
                value: step.session.draft.applied ? String(step.session.draft.applied.id) : noFormat,
                found: step.session.draft.applied !== undefined,
                onChange: (id) => chooseFormat(step, id),
              }}
              institution={
                step.session.draft.applied
                  ? {
                      kind: 'text',
                      name: institutionName(step.session.draft),
                      icon: institutions.find((each) => String(each.id) === step.session.draft.institution)?.icon,
                    }
                  : {
                      kind: 'choose',
                      options: institutions.map((each) => ({
                        value: String(each.id),
                        label: each.name,
                        icon: each.icon,
                      })),
                      value: step.session.draft.institution,
                      onChange: (institution) => withDraft(step, { ...step.session.draft, institution }),
                      error:
                        step.checked && step.session.draft.institution === '' ? 'Institution is required' : undefined,
                    }
              }
              account={accountInput(step)}
              timeZone={{
                options: zoneOptions,
                value: step.session.draft.timeZone,
                onChange: (timeZone) => withDraft(step, { ...step.session.draft, timeZone }),
              }}
              rowOrder={{
                value: step.session.draft.rowOrder,
                onChange: (rowOrder) => withDraft(step, { ...step.session.draft, rowOrder }),
              }}
              file={{
                name: step.session.loaded.file.name,
                rows: step.session.loaded.rows,
                lead: step.session.loaded.lead,
                settings: step.session.loaded.settings,
                onSettingsChange: (settings) =>
                  withDraft(step, step.session.draft, resettle(step.session.loaded, settings, formats)),
              }}
              onFile={(file) => void open(file)}
              fileError={uploadError}
            />
          )}
          {step.kind === 'steps' && (
            <StepsStep
              steps={step.session.draft.steps.map((each, index) => ({
                name: each.name,
                ...counts[index],
                missing: missingGroupsOf(each, needed(step.session.draft)),
                account: accountOfStep(step.session.draft, each),
                details: stepDetails(each, labels, signLabels, (key, value) =>
                  key === accountField?.key
                    ? (accountField.control?.short?.(value, accountValues(step.session.draft)) ?? value)
                    : value,
                ),
              }))}
              accountColumn={accountField !== undefined}
              untaken={read.untaken}
              onEdit={(target) => edit(step, target)}
              onDelete={(target) =>
                setStep({
                  ...step,
                  session: {
                    ...step.session,
                    draft: {
                      ...step.session.draft,
                      steps: step.session.draft.steps.filter((_, index) => index !== target),
                    },
                  },
                })
              }
              onAdd={() => edit(step, step.session.draft.steps.length)}
              onDownload={() => void onDownload('unmatched', read.untaken)}
              checked={step.checked === true}
              issues={step.checked && step.session.draft.steps.length > 0 ? stepsIssues(step.session.draft) : undefined}
            />
          )}
          {step.kind === 'confirm' && (
            <div className="flex flex-col gap-6">
              {step.question && (
                <MessageBox kind="warning" title={step.question.title}>
                  {step.question.lines.map((line, index) => (
                    <p key={index}>{line}</p>
                  ))}
                </MessageBox>
              )}
              {confirmFields.length > 0 && (
                // Side by side, each as wide as its field, so the dates of one period read together.
                <FormRow tracks={confirmFields.map(() => 'max-content')}>
                  {confirmFields.map((field) => (
                    <DateField
                      key={field.key}
                      label={field.label}
                      value={step.session.values[field.key] ?? ''}
                      onChange={(value) =>
                        setStep({
                          ...step,
                          session: { ...step.session, values: { ...step.session.values, [field.key]: value } },
                        })
                      }
                    />
                  ))}
                </FormRow>
              )}
              <StepPreviews
                fields={fields}
                steps={importSteps(step.session)}
                untaken={read.untaken}
                previewAmounts={previewAmounts}
              />
            </div>
          )}
          {step.kind === 'running' && <RunningStep fileName={step.fileName} rowCount={step.rowCount} />}
          {step.kind === 'failed' && <FailedStep message={step.message} />}
          {step.kind === 'result' && (
            <ResultStep
              result={step.outcome}
              steps={step.outcome.steps}
              save={
                offersSave(step, fileOf)
                  ? {
                      changed: isChanged(step.session.draft, step.session.loaded, fileOf)
                        ? step.session.draft.applied?.name
                        : undefined,
                      name: step.name,
                      onNameChange: (name) => setStep({ ...step, name }),
                      onSave: () => void save(step),
                      onUpdate: () => void save(step, true),
                      saved: step.saved,
                      error: step.error,
                    }
                  : undefined
              }
              notSaved={notSaved}
            />
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        {step.kind === 'upload' && (
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        )}
        {step.kind === 'upload' && step.session && (
          <Button variant="primary" onClick={() => step.session && setStep({ kind: 'format', session: step.session })}>
            Next
          </Button>
        )}
        {step.kind === 'format' && (
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setUploadError(null);
                setStep({ kind: 'upload', session: step.session });
              }}
            >
              Back
            </Button>
            <Button variant="primary" onClick={() => fromFormat(step)}>
              Next
            </Button>
          </>
        )}
        {step.kind === 'steps' && (
          <>
            <Button variant="secondary" onClick={() => setStep({ kind: 'format', session: step.session })}>
              Back
            </Button>
            <Button variant="primary" onClick={() => fromSteps(step)}>
              Next
            </Button>
          </>
        )}
        {step.kind === 'running' && <span aria-hidden className="h-9" />}
        {step.kind === 'confirm' && step.question && (
          <>
            <Button variant="secondary" onClick={() => setStep({ ...step, question: undefined })}>
              {step.question.cancel}
            </Button>
            <Button variant="primary" onClick={() => void run(step, step.question?.answer)}>
              {step.question.confirm}
            </Button>
          </>
        )}
        {step.kind === 'confirm' && !step.question && (
          <>
            <Button variant="secondary" onClick={() => setStep({ kind: 'steps', session: step.session })}>
              Back
            </Button>
            <Button variant="primary" onClick={() => void run(step)}>
              Import
            </Button>
          </>
        )}
        {step.kind === 'result' && step.outcome.duplicates > 0 && (
          <Button variant="secondary" icon={Download} onClick={() => void download('duplicates', step.outcome)}>
            Download Duplicates
          </Button>
        )}
        {step.kind === 'result' &&
          (step.outcome.downloads ?? [])
            .filter((table) => table.rows.length > 1)
            .map((table) => (
              <Button
                key={table.label}
                variant="secondary"
                icon={Download}
                onClick={() => void download(table.kind, step.outcome)}
              >
                {`Download ${table.label}`}
              </Button>
            ))}
        {step.kind === 'result' && step.outcome.failed > 0 && (
          <Button variant="secondary" icon={Download} onClick={() => void download('errors', step.outcome)}>
            Download Errors
          </Button>
        )}
        {step.kind === 'result' && step.outcome.action && (
          <Button
            variant="secondary"
            icon={step.outcome.action.icon}
            onClick={() =>
              step.outcome.action?.onClick((outcome) =>
                setStep((shown) => (shown.kind === 'result' ? { ...shown, outcome } : shown)),
              )
            }
          >
            {step.outcome.action.label}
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
 * Whether Result offers to save the format: after an import that stored or matched a row, without a format or with
 * one it changed.
 */
function offersSave(
  { session, outcome }: { session: Session; outcome: StatementOutcome },
  fileOf: (draft: Draft) => string,
): boolean {
  const kept = outcome.steps.some((each) => each.imported + each.updated + each.changed + each.duplicates > 0);
  return kept && (!session.draft.applied || isChanged(session.draft, session.loaded, fileOf));
}

/**
 * Whether the import changed the format it applied: its institution, its account and its card, its steps, or its
 * time zone. `fileOf` gives the account and the card of the draft as one text.
 */
function isChanged(draft: Draft, loaded: Loaded, fileOf: (draft: Draft) => string): boolean {
  if (!draft.applied) return false;
  if (draft.timeZone !== (draft.applied.time_zone ?? UTC)) return true;
  if (draft.rowOrder !== (draft.applied.row_order ?? 'auto')) return true;
  const header = loaded.rows[0] ?? [];
  // Compared by the columns of this file, so a header that differs only in its brackets is the same.
  const shape = (institution: string, file: string, steps: Draft['steps']) =>
    JSON.stringify({ institution, file, steps: steps.map((each) => setupOf(each, header)) });
  const { account, card } = draft.applied;
  return (
    shape(draft.institution, fileOf(draft), draft.steps) !==
    shape(String(draft.applied.institution_id), JSON.stringify([account, card]), draft.applied.steps)
  );
}

/** What a text field holds, of what a field holds: a text field holds text. */
const typed = (value: unknown) => (typeof value === 'string' ? value : '');

/** The message of a rejected call. */
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Why a file read by these steps cannot be imported; none when a step takes a row. */
function issueOf({ steps }: ReturnType<typeof applyFormat>): string | undefined {
  if (steps.length === 0) return 'Add at least one step';
  if (steps.every((each) => each.rows.length < 2)) return 'No step takes a row of the file';
}

/** The field keys the format reads in a special way, by the flags of the fields. */
function keysOf(fields: WizardField[]): FormatKeys {
  return {
    amount: fields.find((field) => field.amount)?.key ?? '',
    currency: fields.find((field) => field.currency)?.key ?? '',
  };
}

/** The file read again from another header row; without one, from the row detected. */
function reread(loaded: Loaded, headerRow?: number): Loaded {
  const { separator, encoding } = loaded.settings;
  const { rows, settings, lead } = readCsv(loaded.bytes, { separator, encoding, headerRow });
  return { ...loaded, rows, settings, lead };
}

/**
 * The file read again with these settings, and the formats that fit it read so; the steps keep their columns, which
 * they name by header.
 */
function resettle(loaded: Loaded, settings: CsvSettings, formats: StoredFormat[]): Loaded {
  const { rows, lead, settings: used } = readCsv(loaded.bytes, settings);
  return { ...loaded, rows, lead, settings: used, fitting: fittingFormats(lead, formats) };
}

/**
 * The draft of an import by a stored format: its institution, its account with its card, and its steps.
 * @param accountValueOf - what the account field holds for the account and the card of the format.
 */
function draftOf(format: StoredFormat, accountValueOf: (format: StoredFormat) => unknown): Draft {
  return {
    applied: format,
    institution: String(format.institution_id),
    steps: format.steps,
    ...(format.account === undefined ? {} : { account: accountValueOf(format) }),
    timeZone: format.time_zone ?? UTC,
    rowOrder: format.row_order ?? 'auto',
  };
}

/** The draft as a format, for reading the file. */
function formatOf(draft: Draft): StatementFormat {
  return {
    name: draft.applied?.name ?? '',
    institution_id: Number(draft.institution),
    header: [],
    steps: draft.steps,
  };
}

/** The state of the step of the indicator at `index` while `step` is shown. */
function stateOf(index: number, step: Step): StepState {
  const current = stepIndex[step.kind];
  if (index < current) return 'done';
  return index === current ? 'current' : 'future';
}
