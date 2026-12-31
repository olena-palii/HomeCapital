import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { applyFormat, fittingFormats, readCsv, stepCounts } from '../../../csv';
import type { CsvSettings, FieldGroup, FormatStep, ImportMode, RowOrder, StatementFormat } from '../../../csv';
import { Button, Dialog, DialogBody, DialogFooter, EmptyState, MessageBox, TextInput } from '../../base';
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
import type { DownloadKind, DownloadOutcome } from './ResultStep';
import { StepIndicator } from './StepIndicator';
import { bodyOfAtLeast300pxDialogClass } from './wizardBody';
import { StepPreviews, StepsStep } from './StepsStep';
import { StepView } from './StepView';
import type { PreviewAmounts } from './StepPreview';
import { UTC, timeZoneOptions } from './timeZones';
import type { TimeZoneChoice } from './timeZones';

export type FormatEditorProps = {
  fields: WizardField[];
  institutions: { id: number; name: string; icon?: LucideIcon; mode?: string }[];
  modes?: ImportMode[];
  timeZones: TimeZoneChoice[];
  localTimeZone: string;
  format?: StatementFormat;
  onSave: (format: StatementFormat) => Promise<{ ok: true } | { ok: false; message: string }>;
  onCancel: () => void;
  oneOf?: FieldGroup[];
  onDownload?: (kind: DownloadKind, rows: string[][]) => Promise<DownloadOutcome>;
  sample?: File;
  previewAmounts?: PreviewAmounts;
};

type Held = {
  name: string;
  institution: string;
  account?: unknown;
  header: string[];
  steps: StatementFormat['steps'];
  timeZone: string;
  rowOrder: RowOrder;
};

const phases = [
  { phase: 'format', name: 'Format' },
  { phase: 'steps', name: 'Steps' },
  { phase: 'confirm', name: 'Preview' },
] as const;

type Phase = (typeof phases)[number]['phase'];

export function FormatEditor({
  fields,
  institutions,
  format,
  onSave,
  onCancel,
  oneOf = [],
  onDownload,
  modes,
  timeZones,
  localTimeZone,
  sample: given,
  previewAmounts,
}: FormatEditorProps) {
  const [held, setHeld] = useState<Held>(() => ({
    name: format?.name ?? '',
    institution: format ? String(format.institution_id) : '',
    header: format?.header ?? [],
    steps: format?.steps ?? [],
    ...(format?.account === undefined
      ? {}
      : {
          account:
            format.card && cardOfField(fields)
              ? cardOfField(fields)?.value(format.account, format.card)
              : format.account,
        }),
    timeZone: format ? (format.time_zone ?? UTC) : localTimeZone,
    rowOrder: format?.row_order ?? 'auto',
  }));
  const [phase, setPhase] = useState<Phase>('format');
  const [issuesShown, setIssuesShown] = useState(false);
  const [columnsText, setColumnsText] = useState(() => headerText(format?.header ?? []));
  const [edit, setEdit] = useState<Edit | null>(null);
  const [sample, setSample] = useState<Sample | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const institutionKey = fields.find((field) => field.institution)?.key;
  const accountField = fields.find((field) => field.account);
  const keys = {
    amount: fields.find((field) => field.amount)?.key ?? '',
    currency: fields.find((field) => field.currency)?.key ?? '',
  };
  const rows = sample ? sample.rows : [held.header];
  const read = sample ? applyFormat(rows, formatOf(held, held.steps), keys) : undefined;
  const counts = sample ? stepCounts(rows, formatOf(held, held.steps), keys) : undefined;

  const open = async (file: File, settings?: CsvSettings) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const first = readCsv(bytes, settings);
    const stored = { ...formatOf(held, held.steps), id: 0, last_used_at: null };
    const [fitting] = settings ? [] : fittingFormats(first.lead, [stored]);
    const {
      rows: sampleRows,
      lead,
      settings: used,
    } = fitting ? readCsv(bytes, { ...first.settings, headerRow: fitting.headerRow }) : first;
    setSample({ file, rows: sampleRows, lead, settings: used });
    const header = sampleRows[0] ?? [];
    setHeld((current) => ({ ...current, header }));
    setColumnsText(headerText(header));
  };

  const sampleGivenAtOpen = useRef(given);
  useEffect(() => {
    if (sampleGivenAtOpen.current) void open(sampleGivenAtOpen.current);
    sampleGivenAtOpen.current = undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the file given when the editor opens
  }, []);

  const accountValues = institutionKey === undefined ? {} : { [institutionKey]: held.institution };

  const accountText = (): string | undefined => {
    if (!accountField || held.account === undefined) return undefined;
    const text = accountField.control
      ? (accountField.control.fileText ?? accountField.control.text)(held.account, accountValues)
      : typeof held.account === 'string'
        ? held.account
        : '';
    return text.trim() === '' ? undefined : text;
  };

  const accountInput = () => {
    if (!accountField) return undefined;
    const onChange = (account: unknown) => setHeld({ ...held, account });
    const control = accountField.control?.render({
      value: held.account,
      onChange,
      values: accountValues,
      none: FROM_ROWS,
    });
    if (control !== null && control !== undefined && control !== false) return control;
    return (
      <TextInput
        label={accountField.label}
        placeholder={FROM_ROWS}
        value={typeof held.account === 'string' ? held.account : ''}
        onChange={onChange}
      />
    );
  };

  const needed = accountText() === undefined ? oneOf : [];

  const openStep = (target: number) => {
    const stored = held.steps[target];
    const header = sample ? (sample.rows[0] ?? []) : held.header;
    setEdit({
      ...(stored
        ? setupOf(stored, held.header, fields, accountValues)
        : newSetup(header, fields, modeOf(institutions, modes, held.institution))),
      target,
    });
  };

  const done = (current: Edit) => {
    setEdit(null);
    const { step } = stepOf(current, held.header, fields, accountValues);
    const steps =
      current.target < held.steps.length
        ? held.steps.map((each, index) => (index === current.target ? step : each))
        : [...held.steps, step];
    setHeld({ ...held, steps });
  };

  const go = (next: Phase) => {
    setIssuesShown(false);
    setSaveError(null);
    setPhase(next);
  };

  const save = async () => {
    setIssuesShown(true);
    if (stepIssues(held, fields).length > 0 || groupIssues(held.steps, needed).length > 0) return;
    const account = accountText();
    const card = account === undefined ? undefined : accountField?.control?.card?.of(held.account) || undefined;
    const edited: StatementFormat = {
      ...formatOf(held, held.steps),
      ...(account === undefined ? {} : { account }),
      ...(card === undefined ? {} : { card }),
    };
    const result = await onSave(edited);
    setSaveError(result.ok ? null : result.message);
  };

  const title = format ? 'Edit Statement Format' : 'Add Statement Format';

  if (edit)
    return (
      <Dialog title={title} size="wide" onClose={onCancel}>
        <StepView
          fields={fields}
          rows={rows}
          hasFile={sample !== null}
          setup={edit}
          onChange={(setup) => setEdit({ ...edit, ...setup })}
          others={held.steps.filter((_, index) => index !== edit.target).map((step) => step.name)}
          taken={
            applyFormat(rows, formatOf(held, [stepOf(edit, held.header, fields, accountValues).step]), keys).steps[0]
          }
          checkRequired
          oneOf={needed}
          mode={modeOf(institutions, modes, held.institution)}
          context={accountValues}
          onBack={() => setEdit(null)}
          onDone={() => done(edit)}
          previewAmounts={previewAmounts}
        />
      </Dialog>
    );

  const current = phases.findIndex((each) => each.phase === phase);
  const nameMissing = held.name.trim() === '';
  const institutionMissing = held.institution === '';
  const issues = [...stepIssues(held, fields), ...groupIssues(held.steps, needed)];

  return (
    <Dialog title={title} size="wide" onClose={onCancel}>
      <DialogBody>
        <div className={bodyOfAtLeast300pxDialogClass}>
          <StepIndicator
            steps={phases.map(({ name }, index) => ({
              name,
              state: index < current ? 'done' : index === current ? 'current' : 'future',
            }))}
          />
          {phase === 'format' && (
            <FormatSetupStep
              format={{
                kind: 'name',
                value: held.name,
                onChange: (name) => setHeld({ ...held, name }),
                error: issuesShown && nameMissing ? 'Name is required' : undefined,
              }}
              institution={{
                kind: 'choose',
                options: institutions.map((each) => ({ value: String(each.id), label: each.name, icon: each.icon })),
                value: held.institution,
                onChange: (institution) => setHeld({ ...held, institution }),
                error: issuesShown && institutionMissing ? 'Institution is required' : undefined,
              }}
              account={accountInput()}
              timeZone={{
                options: timeZoneOptions(timeZones),
                value: held.timeZone,
                onChange: (timeZone) => setHeld({ ...held, timeZone }),
              }}
              rowOrder={{ value: held.rowOrder, onChange: (rowOrder) => setHeld({ ...held, rowOrder }) }}
              file={
                sample
                  ? {
                      name: sample.file.name,
                      rows: sample.rows,
                      lead: sample.lead,
                      settings: sample.settings,
                      onSettingsChange: (settings) => void open(sample.file, settings),
                    }
                  : undefined
              }
              onFile={(file) => void open(file)}
              onRemoveFile={() => setSample(null)}
              columns={{
                text: columnsText,
                onChange: (text) => {
                  setColumnsText(text);
                  setHeld({ ...held, header: headerOf(text) });
                },
              }}
            />
          )}
          {phase === 'steps' && (
            <StepsStep
              steps={held.steps.map((step, index) => ({
                name: step.name,
                ...counts?.[index],
                missing: missingGroupsOf(step, needed),
                account: stepAccount(step, {
                  key: accountField?.key,
                  columns: oneOf.flatMap((group) => group.fields).filter((key) => key !== accountField?.key),
                  file: accountText(),
                  short: (text) => accountField?.control?.short?.(text, accountValues) ?? text,
                }),
                details: stepDetails(
                  step,
                  Object.fromEntries(fields.map((field) => [field.key, field.label])),
                  signLabels,
                  (key, value) =>
                    key === accountField?.key ? (accountField.control?.short?.(value, accountValues) ?? value) : value,
                ),
              }))}
              accountColumn={accountField !== undefined}
              untaken={read?.untaken}
              onDownload={onDownload && read ? () => void onDownload('unmatched', read.untaken) : undefined}
              onEdit={openStep}
              onDelete={(index) => setHeld({ ...held, steps: held.steps.filter((_, at) => at !== index) })}
              onAdd={() => openStep(held.steps.length)}
              checked={issuesShown}
            />
          )}
          {phase === 'confirm' && (
            <div className="flex flex-col gap-6">
              {issuesShown && issues.length > 0 && (
                <MessageBox kind="error">
                  {issues.map((issue) => (
                    <p key={issue}>{issue}</p>
                  ))}
                </MessageBox>
              )}
              {saveError && <MessageBox kind="error">{saveError}</MessageBox>}
              {sample && read ? (
                <StepPreviews
                  fields={fields}
                  steps={read.steps}
                  untaken={read.untaken}
                  previewAmounts={previewAmounts}
                />
              ) : (
                <EmptyState
                  icon={FileText}
                  text="The preview is available only with a sample file."
                  className="py-16"
                />
              )}
            </div>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        {phase === 'format' ? (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => go(phase === 'confirm' ? 'steps' : 'format')}>
            Back
          </Button>
        )}
        {phase === 'format' && (
          <Button
            variant="primary"
            onClick={() => (nameMissing || institutionMissing ? setIssuesShown(true) : go('steps'))}
          >
            Next
          </Button>
        )}
        {phase === 'steps' && (
          <Button variant="primary" onClick={() => (held.steps.length === 0 ? setIssuesShown(true) : go('confirm'))}>
            Next
          </Button>
        )}
        {phase === 'confirm' && (
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
}

function stepIssues(held: Held, fields: WizardField[]): string[] {
  const required = fields.filter((field) => field.required && !field.institution);
  return held.steps.flatMap((step) => {
    const given = new Set([
      ...Object.values(step.columns),
      ...Object.keys(step.fixed),
      ...Object.keys(step.calculated ?? {}),
    ]);
    return required
      .filter((field) => !given.has(field.key))
      .map((field) => `Step "${step.name}" maps no ${field.label.toLowerCase()}`);
  });
}

type Sample = { file: File; rows: string[][]; lead: string[][]; settings: CsvSettings };

function formatOf(held: Held, steps: FormatStep[]): StatementFormat {
  return {
    name: held.name.trim(),
    institution_id: Number(held.institution),
    header: held.header,
    steps,
    time_zone: held.timeZone,
    row_order: held.rowOrder,
  };
}

type Edit = StepSetup & {
  target: number;
};

function headerOf(text: string): string[] {
  if (text.trim() === '') return [];
  const bytes = new TextEncoder().encode(text);
  const splits = (['\t', ';', ',', '|'] as const).map(
    (separator) => readCsv(bytes, { separator, encoding: 'utf-8', headerRow: 1 }).rows[0] ?? [],
  );
  return splits.reduce((most, next) => (next.length > most.length ? next : most));
}

function headerText(header: string[]): string {
  return header.map((name) => (/[",]/.test(name) ? `"${name.replace(/"/g, '""')}"` : name)).join(', ');
}

function cardOfField(fields: WizardField[]) {
  return fields.find((field) => field.account)?.control?.card;
}
