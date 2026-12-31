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
  FROM_ROWS,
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
import { EmptyStatementNote } from './EmptyStatementNote';
import type { DownloadKind, DownloadOutcome, ImportOutcome, ImportQuestion, NotSaved, StepCounts } from './ResultStep';
import { RunningStep } from './RunningStep';
import { StepIndicator } from './StepIndicator';
import { bodyOfAtLeast300pxDialogClass } from './wizardBody';
import type { StepState } from './StepIndicator';
import { StepPreviews, StepsStep } from './StepsStep';
import { StepView } from './StepView';
import type { PreviewAmounts } from './StepPreview';
import { UploadStep } from './UploadStep';
import { UTC, timeZoneOptions } from './timeZones';
import type { TimeZoneChoice } from './timeZones';

export type StatementMore = {
  fileName: string;
  institutionId: number;
  rows: string[][];
  values: Record<string, string>;
  account?: string;
  card?: string;
  formatId?: number;
  timeZone: string;
  rowOrder: RowOrder;
  answer?: string;
};

export type StatementOutcome = ImportOutcome & { steps: StepCounts[]; action?: ImportAction };

export type ImportAction = {
  label: string;
  icon: LucideIcon;
  onClick: (done: (after: StatementOutcome) => void) => void;
};

export type StatementWizardProps = {
  fields: WizardField[];
  formats: StoredFormat[];
  institutions: { id: number; name: string; icon?: LucideIcon; mode?: string }[];
  modes?: ImportMode[];
  timeZones: TimeZoneChoice[];
  localTimeZone: string;
  onImport: (steps: StepRows[], more: StatementMore) => Promise<StatementOutcome>;
  onSaveFormat: (format: StatementFormat, id?: number) => Promise<{ ok: true } | { ok: false; message: string }>;
  onDownload: (kind: DownloadKind, rows: string[][]) => Promise<DownloadOutcome>;
  onClose: () => void;
  oneOf?: FieldGroup[];
  confirmFields?: ConfirmField[];
  confirmValues?: (steps: StepRows[]) => Promise<Record<string, string>>;
  file?: File;
  previewAmounts?: PreviewAmounts;
  notice?: string;
};

type Loaded = {
  file: File;
  bytes: Uint8Array;
  settings: CsvSettings;
  rows: string[][];
  lead: string[][];
  fitting: { format: StoredFormat; headerRow: number }[];
};

type Draft = {
  applied?: StoredFormat;
  institution: string;
  steps: StatementFormat['steps'];
  account?: unknown;
  timeZone: string;
  rowOrder: RowOrder;
};

type Session = { loaded: Loaded; draft: Draft; values: Record<string, string> };

type Edit = StepSetup & {
  target: number;
};

type Step =
  | {
      kind: 'upload';
      session?: Session;
    }
  | {
      kind: 'format';
      session: Session;
      issuesShown?: boolean;
    }
  | {
      kind: 'steps';
      session: Session;
      issuesShown?: boolean;
    }
  | { kind: 'step'; session: Session; edit: Edit }
  | {
      kind: 'confirm';
      session: Session;
      issuesShown?: boolean;
      question?: ImportQuestion;
    }
  | { kind: 'running'; fileName: string; rowCount: number }
  | {
      kind: 'result';
      session: Session;
      outcome: StatementOutcome;
      name: string;
      saved?: string;
      error?: string;
    }
  | { kind: 'failed'; message: string };

const LOADING_INDICATOR_MIN_VISIBLE_MS = 400;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

const noFormatOption = '-';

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
  const [notSaved, setNotSaved] = useState<NotSaved | null>(null);
  const keys = useMemo(() => keysOf(fields), [fields]);
  const institutionKey = fields.find((field) => field.institution)?.key;
  const accountField = fields.find((field) => field.account);

  const accountValueOf = (format: StoredFormat): unknown =>
    format.account !== undefined && format.card && accountField?.control?.card
      ? accountField.control.card.value(format.account, format.card)
      : format.account;
  const labels = Object.fromEntries(fields.map((field) => [field.key, field.label]));
  const zoneOptions = useMemo(() => timeZoneOptions(timeZones), [timeZones]);

  const open = async (file: File) => {
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return setUploadError('The file could not be read.');
    }
    const first = readCsv(bytes);
    if (first.rows.length === 0) return setUploadError('The file is empty.');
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

  const fileGivenAtOpen = useRef(file);
  useEffect(() => {
    if (fileGivenAtOpen.current) void open(fileGivenAtOpen.current);
    fileGivenAtOpen.current = undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the file given when the wizard opens
  }, []);

  const session = 'session' in step ? step.session : undefined;
  const rows = session?.loaded.rows;
  const draft = session?.draft;
  const read = useMemo(
    () => (rows && draft ? applyFormat(rows, formatOf(draft), keys) : { steps: [], untaken: [] }),
    [rows, draft, keys],
  );
  const counts = useMemo(() => (rows && draft ? stepCounts(rows, formatOf(draft), keys) : []), [rows, draft, keys]);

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

  const accountValues = (draft: Draft) => (institutionKey === undefined ? {} : { [institutionKey]: draft.institution });

  const fileAccount = (account: unknown, draft: Draft): string | undefined => {
    if (!accountField || account === undefined) return undefined;
    const text = accountField.control
      ? (accountField.control.fileText ?? accountField.control.text)(account, accountValues(draft))
      : asTextFieldValue(account);
    return text.trim() === '' ? undefined : text;
  };

  const accountOf = (draft: Draft) => fileAccount(draft.account, draft);

  const onlyAccountOfSteps = (draft: Draft): string | undefined => {
    if (!accountField) return undefined;
    const accounts = new Set(draft.steps.flatMap((each) => fileAccount(each.fixed[accountField.key], draft) ?? []));
    return accounts.size === 1 ? [...accounts][0] : undefined;
  };

  const cardOf = (draft: Draft): string | undefined =>
    accountOf(draft) === undefined ? undefined : accountField?.control?.card?.of(draft.account) || undefined;

  const fileOf = (draft: Draft) => JSON.stringify([accountOf(draft), cardOf(draft)]);

  const withDraft = (
    current: Extract<Step, { kind: 'format' | 'confirm' }>,
    next: Draft,
    loaded = current.session.loaded,
  ) => setStep({ ...current, session: { ...current.session, loaded, draft: next } });

  const accountInput = (current: Extract<Step, { kind: 'format' | 'confirm' }>, none = FROM_ROWS) => {
    if (!accountField) return undefined;
    const { draft } = current.session;
    const onChange = (account: unknown) => withDraft(current, { ...draft, account });
    const control = accountField.control?.render({
      value: draft.account,
      onChange,
      values: accountValues(draft),
      none,
    });
    if (control !== null && control !== undefined && control !== false) return control;
    return (
      <TextInput
        label={accountField.label}
        placeholder={none}
        value={asTextFieldValue(draft.account)}
        onChange={onChange}
      />
    );
  };

  const chooseFormat = (current: Extract<Step, { kind: 'format' }>, id: string) => {
    const { loaded, draft } = current.session;
    if (id === noFormatOption) return withDraft(current, { ...draft, applied: undefined, steps: [] }, reread(loaded));
    const fitting = loaded.fitting.find(({ format }) => String(format.id) === id);
    if (fitting) withDraft(current, draftOf(fitting.format, accountValueOf), reread(loaded, fitting.headerRow));
  };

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

  const done = ({ session, edit }: Extract<Step, { kind: 'step' }>) => {
    const { step: edited } = stepOf(edit, session.loaded.rows[0] ?? [], fields, accountValues(session.draft));
    const steps =
      edit.target < session.draft.steps.length
        ? session.draft.steps.map((each, index) => (index === edit.target ? edited : each))
        : [...session.draft.steps, edited];
    setStep({ kind: 'steps', session: { ...session, draft: { ...session.draft, steps } } });
  };

  const importSteps = ({ loaded, draft }: Session) => {
    const steps = draft.steps.map((each) => ({
      ...each,
      fixed: institutionKey === undefined ? each.fixed : { ...each.fixed, [institutionKey]: draft.institution },
    }));
    return applyFormat(loaded.rows, formatOf({ ...draft, steps }), keys).steps;
  };

  const run = async (current: Extract<Step, { kind: 'confirm' }>, answer?: string) => {
    const { session } = current;
    const { loaded, draft, values } = session;
    const steps = importSteps(session);
    const rowCount = steps.reduce((sum, each) => sum + each.rows.length - 1, 0);
    setStep({ kind: 'running', fileName: loaded.file.name, rowCount });
    const more: StatementMore = {
      fileName: loaded.file.name,
      institutionId: Number(draft.institution),
      rows: loaded.rows,
      values,
      ...(accountOf(draft) === undefined ? {} : { account: accountOf(draft) }),
      ...(cardOf(draft) === undefined ? {} : { card: cardOf(draft) }),
      ...(draft.applied ? { formatId: draft.applied.id } : {}),
      timeZone: draft.timeZone,
      rowOrder: draft.rowOrder,
      ...(answer === undefined ? {} : { answer }),
    };
    const [result] = await Promise.allSettled([onImport(steps, more), wait(LOADING_INDICATOR_MIN_VISIBLE_MS)]);
    if (result.status === 'fulfilled' && result.value.question)
      return setStep({ ...current, question: result.value.question });
    setStep(
      result.status === 'fulfilled'
        ? { kind: 'result', session, outcome: result.value, name: newName(session) }
        : { kind: 'failed', message: messageOf(result.reason) },
    );
  };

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

  const newName = ({ draft, loaded }: Session) => {
    const base = (isChanged(draft, loaded, fileOf) && draft.applied?.name) || institutionName(draft) || 'Format';
    const taken = new Set(formats.map((format) => format.name.toLowerCase()));
    let name = base;
    for (let count = 2; taken.has(name.toLowerCase()); count++) name = `${base} ${count}`;
    return name;
  };

  const fromFormat = (current: Extract<Step, { kind: 'format' }>) =>
    setStep(
      current.session.draft.institution === ''
        ? { ...current, issuesShown: true }
        : { kind: 'steps', session: current.session },
    );

  const accountOfStep = (draft: Draft, each: FormatStep) =>
    stepAccount(each, {
      key: accountField?.key,
      columns: oneOf.flatMap((group) => group.fields).filter((key) => key !== accountField?.key),
      file: accountOf(draft),
      short: (text) => accountField?.control?.short?.(text, accountValues(draft)) ?? text,
    });

  const needed = (draft: Draft) => (accountOf(draft) === undefined ? oneOf : []);

  const onlyHeader = rows?.length === 1;
  const withoutTransactions = onlyHeader || (read.steps.length > 0 && read.steps.every((each) => each.rows.length < 2));

  const stepsIssues = (draft: Draft) => {
    if (withoutTransactions) return [];
    return draft.steps.length === 0 ? ['Add at least one step'] : groupIssues(draft.steps, needed(draft));
  };

  const confirmIssues = ({ draft, values }: Session) => {
    if (!withoutTransactions) return [];
    return [
      ...(accountField && accountOf(draft) === undefined ? [accountField.label] : []),
      ...confirmFields.filter((field) => !values[field.key]?.trim()).map((field) => field.label),
    ].map((label) => `${label} is required`);
  };

  const fromSteps = (current: Extract<Step, { kind: 'steps' }>) => {
    if (stepsIssues(current.session.draft).length > 0) return setStep({ ...current, issuesShown: true });
    const { draft } = current.session;
    const session =
      withoutTransactions && accountOf(draft) === undefined
        ? { ...current.session, draft: { ...draft, account: onlyAccountOfSteps(draft) } }
        : current.session;
    const opened: Step = { kind: 'confirm', session };
    setStep(opened);
    if (!confirmValues) return;
    void confirmValues(importSteps(session))
      .then((values) =>
        setStep((shown) => {
          const stillOnThisConfirm = shown === opened;
          return stillOnThisConfirm ? { ...opened, session: { ...opened.session, values } } : shown;
        }),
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
        <div className={bodyOfAtLeast300pxDialogClass}>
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
                  { value: noFormatOption, label: 'No format' },
                ],
                value: step.session.draft.applied ? String(step.session.draft.applied.id) : noFormatOption,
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
                        step.issuesShown && step.session.draft.institution === ''
                          ? 'Institution is required'
                          : undefined,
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
              needed={!onlyHeader}
              checked={step.issuesShown === true}
              issues={
                step.issuesShown && step.session.draft.steps.length > 0 ? stepsIssues(step.session.draft) : undefined
              }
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
              {withoutTransactions && <EmptyStatementNote onlyHeader={onlyHeader} />}
              {step.issuesShown && confirmIssues(step.session).length > 0 && (
                <MessageBox kind="error">
                  {confirmIssues(step.session).map((issue) => (
                    <p key={issue}>{issue}</p>
                  ))}
                </MessageBox>
              )}
              {withoutTransactions && accountInput(step, 'No account')}
              {confirmFields.length > 0 && (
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
            <Button
              variant="primary"
              onClick={() =>
                confirmIssues(step.session).length > 0 ? setStep({ ...step, issuesShown: true }) : void run(step)
              }
            >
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

function offersSave(
  { session, outcome }: { session: Session; outcome: StatementOutcome },
  fileOf: (draft: Draft) => string,
): boolean {
  const kept = outcome.steps.some((each) => each.imported + each.updated + each.changed + each.duplicates > 0);
  return kept && (!session.draft.applied || isChanged(session.draft, session.loaded, fileOf));
}

function isChanged(draft: Draft, loaded: Loaded, fileOf: (draft: Draft) => string): boolean {
  if (!draft.applied) return false;
  if (draft.timeZone !== (draft.applied.time_zone ?? UTC)) return true;
  if (draft.rowOrder !== (draft.applied.row_order ?? 'auto')) return true;
  const header = loaded.rows[0] ?? [];
  const shapeByColumnsOfThisFile = (institution: string, file: string, steps: Draft['steps']) =>
    JSON.stringify({ institution, file, steps: steps.map((each) => setupOf(each, header)) });
  const { account, card } = draft.applied;
  return (
    shapeByColumnsOfThisFile(draft.institution, fileOf(draft), draft.steps) !==
    shapeByColumnsOfThisFile(String(draft.applied.institution_id), JSON.stringify([account, card]), draft.applied.steps)
  );
}

const asTextFieldValue = (value: unknown) => (typeof value === 'string' ? value : '');

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function keysOf(fields: WizardField[]): FormatKeys {
  return {
    amount: fields.find((field) => field.amount)?.key ?? '',
    currency: fields.find((field) => field.currency)?.key ?? '',
  };
}

function reread(loaded: Loaded, headerRow?: number): Loaded {
  const { separator, encoding } = loaded.settings;
  const { rows, settings, lead } = readCsv(loaded.bytes, { separator, encoding, headerRow });
  return { ...loaded, rows, settings, lead };
}

function resettle(loaded: Loaded, settings: CsvSettings, formats: StoredFormat[]): Loaded {
  const { rows, lead, settings: used } = readCsv(loaded.bytes, settings);
  return { ...loaded, rows, lead, settings: used, fitting: fittingFormats(lead, formats) };
}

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

function formatOf(draft: Draft): StatementFormat {
  return {
    name: draft.applied?.name ?? '',
    institution_id: Number(draft.institution),
    header: [],
    steps: draft.steps,
  };
}

function stateOf(index: number, step: Step): StepState {
  const current = stepIndex[step.kind];
  if (index < current) return 'done';
  return index === current ? 'current' : 'future';
}
