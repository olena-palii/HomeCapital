import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { applyFormat, fittingFormats, readCsv, stepCounts } from '../../../csv';
import type { CsvSettings, FieldGroup, FormatStep, ImportMode, RowOrder, StatementFormat } from '../../../csv';
import { Button, Dialog, DialogBody, DialogFooter, EmptyState, MessageBox, TextInput } from '../../base';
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
import type { DownloadKind, DownloadOutcome } from './ResultStep';
import { StepIndicator } from './StepIndicator';
import { StepPreviews, StepsStep } from './StepsStep';
import { StepView } from './StepView';
import type { PreviewAmounts } from './StepPreview';
import { UTC, timeZoneOptions } from './timeZones';
import type { TimeZoneChoice } from './timeZones';

export type FormatEditorProps = {
  /** Importable fields in the standard order, with the flags of the statement wizard. */
  fields: WizardField[];
  /** Every institution, with the icon of its kind when the page gives one, and the key of its mode among `modes`. */
  institutions: { id: number; name: string; icon?: LucideIcon; mode?: string }[];
  /** The modes of Map: a step shows the groups of fields of the mode of the institution of the format. */
  modes?: ImportMode[];
  /** Every zone of the catalog, UTC first: the field Time zone of Format offers them. */
  timeZones: TimeZoneChoice[];
  /** The zone of the computer: a new format starts with it. */
  localTimeZone: string;
  /** The stored format to edit; none for a new one. */
  format?: StatementFormat;
  /** Gives the format as edited; a failure shows its message and keeps the editor open. */
  onSave: (format: StatementFormat) => Promise<{ ok: true } | { ok: false; message: string }>;
  onCancel: () => void;
  /**
   * Groups of fields of which every step gives one while the format has no account of the file, such as the fields
   * that name the account of a row: Map of a step and Save ask them.
   */
  oneOf?: FieldGroup[];
  /** Saves a table of a sample file, such as the rows no step takes; without it there is no Download. */
  onDownload?: (kind: DownloadKind, rows: string[][]) => Promise<DownloadOutcome>;
  /** A sample file to start with, read at once as if it was opened. For the gallery. */
  sample?: File;
  /** The amounts of a step whose amount includes the commission, as the import stores them, for its preview. */
  previewAmounts?: PreviewAmounts;
};

/** The format as the editor holds it. */
type Held = {
  name: string;
  /** The institution, as its id; empty while none is chosen. */
  institution: string;
  /** What the control of the account of the file holds; none while the rows name their accounts. */
  account?: unknown;
  /** The header row of the files of the format. */
  header: string[];
  steps: StatementFormat['steps'];
  /** The zone the files of the format write their dates and times in. */
  timeZone: string;
  /** Which end of the files of the format holds their oldest row. */
  rowOrder: RowOrder;
};

/** The steps of the editor, in order. */
const phases = [
  { phase: 'format', name: 'Format' },
  { phase: 'steps', name: 'Steps' },
  { phase: 'confirm', name: 'Preview' },
] as const;

type Phase = (typeof phases)[number]['phase'];

/** The option of the account of the file that takes the account of each row from the rows. */
const fromRows = 'From the rows';

/**
 * The editor of a statement format, on the steps of the statement wizard without Upload and Result: Format (its
 * name, institution, account of the file, time zone, and columns or a sample file), Steps, and Confirm, which saves it. It
 * imports nothing.
 */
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
  /** Next or Save was clicked on the step shown: its issues show from then on. */
  const [checked, setChecked] = useState(false);
  /** What the field Columns holds as typed. */
  const [columnsText, setColumnsText] = useState(() => headerText(format?.header ?? []));
  /** The step open in the step view; none while the steps of the editor show. */
  const [edit, setEdit] = useState<Edit | null>(null);
  /** A sample file, whose rows the editor shows; never imported. */
  const [sample, setSample] = useState<Sample | null>(null);
  /** Why the last save failed. */
  const [saveError, setSaveError] = useState<string | null>(null);
  const institutionKey = fields.find((field) => field.institution)?.key;
  const accountField = fields.find((field) => field.account);
  const keys = {
    amount: fields.find((field) => field.amount)?.key ?? '',
    currency: fields.find((field) => field.currency)?.key ?? '',
  };
  const rows = sample ? sample.rows : [held.header];
  // How the format reads the sample file; nothing to count without one.
  const read = sample ? applyFormat(rows, formatOf(held, held.steps), keys) : undefined;
  const counts = sample ? stepCounts(rows, formatOf(held, held.steps), keys) : undefined;

  /** Reads a sample file from the row that heads the columns of the format, else from the row detected. */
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

  // The given sample file is read once, when the editor opens.
  const first = useRef(given);
  useEffect(() => {
    if (first.current) void open(first.current);
    first.current = undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the file given when the editor opens
  }, []);

  /** What the account field reads the account of the file with: the institution of the format. */
  const accountValues = institutionKey === undefined ? {} : { [institutionKey]: held.institution };

  /** The account of the file as its field holds it; none while it is not chosen. */
  const accountText = (): string | undefined => {
    if (!accountField || held.account === undefined) return undefined;
    const text = accountField.control
      ? (accountField.control.fileText ?? accountField.control.text)(held.account, accountValues)
      : typeof held.account === 'string'
        ? held.account
        : '';
    return text.trim() === '' ? undefined : text;
  };

  /** The chooser of the account of the file: the control of the account field, or a text field without one. */
  const accountInput = () => {
    if (!accountField) return undefined;
    const onChange = (account: unknown) => setHeld({ ...held, account });
    const control = accountField.control?.render({
      value: held.account,
      onChange,
      values: accountValues,
      none: fromRows,
    });
    if (control !== null && control !== undefined && control !== false) return control;
    return (
      <TextInput
        label={accountField.label}
        placeholder={fromRows}
        value={typeof held.account === 'string' ? held.account : ''}
        onChange={onChange}
      />
    );
  };

  // The groups every step has to give one field of: those of `oneOf` while the format has no account of the file.
  const needed = accountText() === undefined ? oneOf : [];

  /**
   * Opens the step view of the step at this place; a place after the last adds a step with the columns mapped by the
   * names of the fields.
   */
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

  /** Puts the step of the step view back in its place, or adds it after the others. */
  const done = (current: Edit) => {
    setEdit(null);
    const { step } = stepOf(current, held.header, fields, accountValues);
    const steps =
      current.target < held.steps.length
        ? held.steps.map((each, index) => (index === current.target ? step : each))
        : [...held.steps, step];
    setHeld({ ...held, steps });
  };

  /** Shows another step of the editor; the issues of the step left are not carried. */
  const go = (next: Phase) => {
    setChecked(false);
    setSaveError(null);
    setPhase(next);
  };

  /** Gives the format as edited, unless a step maps too little: the issues show then. */
  const save = async () => {
    setChecked(true);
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
        {/*
          The whole dialog is at least 300px high, which the smallest window (400px) has room for: the header, the
          padding of the body, and the footer take 164px of it.
        */}
        <div className="flex min-h-[calc(300px-164px)] flex-col gap-6">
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
                error: checked && nameMissing ? 'Name is required' : undefined,
              }}
              institution={{
                kind: 'choose',
                options: institutions.map((each) => ({ value: String(each.id), label: each.name, icon: each.icon })),
                value: held.institution,
                onChange: (institution) => setHeld({ ...held, institution }),
                error: checked && institutionMissing ? 'Institution is required' : undefined,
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
              checked={checked}
            />
          )}
          {phase === 'confirm' && (
            <div className="flex flex-col gap-6">
              {checked && issues.length > 0 && (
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
            onClick={() => (nameMissing || institutionMissing ? setChecked(true) : go('steps'))}
          >
            Next
          </Button>
        )}
        {phase === 'steps' && (
          <Button variant="primary" onClick={() => (held.steps.length === 0 ? setChecked(true) : go('confirm'))}>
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

/**
 * What keeps the steps from being saved: every required field but the institution, which the format holds once, has
 * a column or a value in every step.
 */
function stepIssues(held: Held, fields: WizardField[]): string[] {
  const required = fields.filter((field) => field.required && !field.institution);
  return held.steps.flatMap((step) => {
    const given = new Set([...Object.values(step.columns), ...Object.keys(step.fixed)]);
    return required
      .filter((field) => !given.has(field.key))
      .map((field) => `Step "${step.name}" maps no ${field.label.toLowerCase()}`);
  });
}

/** A sample file as read: its rows from the header row on, its top rows, and the settings they were read with. */
type Sample = { file: File; rows: string[][]; lead: string[][]; settings: CsvSettings };

/** What the editor holds as a format, with these steps. */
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

/** A step open in the step view. */
type Edit = StepSetup & {
  /** The place of the step among the steps of the format; after the last for a new step. */
  target: number;
};

/**
 * The header names typed or pasted as a row of a CSV file: split by the separator that gives the most names, a tie
 * going to Tab, `;`, `,`, `|`.
 */
function headerOf(text: string): string[] {
  if (text.trim() === '') return [];
  const bytes = new TextEncoder().encode(text);
  const splits = (['\t', ';', ',', '|'] as const).map(
    (separator) => readCsv(bytes, { separator, encoding: 'utf-8', headerRow: 1 }).rows[0] ?? [],
  );
  return splits.reduce((most, next) => (next.length > most.length ? next : most));
}

/** Header names as a row of a CSV file, a name with a comma or a quote in quotes. */
function headerText(header: string[]): string {
  return header.map((name) => (/[",]/.test(name) ? `"${name.replace(/"/g, '""')}"` : name)).join(', ');
}

/** The card the account field of a statement may hold beside the account; none without one. */
function cardOfField(fields: WizardField[]) {
  return fields.find((field) => field.account)?.control?.card;
}
