import { useState } from 'react';
import type { ReactNode } from 'react';
import type { ImportResult } from '@services';
import { autoMap, readCsv } from '../../csv';
import type { CsvSettings, FixedValues, Mapping } from '../../csv';
import { Button, Checkbox, DateField } from '../../components/base';
import {
  ConfirmStep,
  FailedStep,
  ImportWizard,
  MapStep,
  ResultStep,
  RunningStep,
  StepIndicator,
  UploadStep,
} from '../../components/data';
import type { StepState, WizardField } from '../../components/data';
import { Section } from '../chrome';

const fields = [
  { key: 'color', label: 'Color', required: false },
  { key: 'name', label: 'Name', required: true },
  { key: 'type', label: 'Type', required: false },
  { key: 'mandatory', label: 'Mandatory', required: false },
  {
    key: 'regular',
    label: 'Regular',
    required: false,
    // A value set by hand takes the field of the Add dialog; a field without one takes a text field.
    control: {
      start: false,
      render: ({ value, onChange }) => <Checkbox label="Regular" checked={value === true} onChange={onChange} />,
      text: (value) => (value ? 'Yes' : 'No'),
    },
  },
  {
    key: 'since',
    label: 'Since',
    required: false,
    control: {
      start: '2026-01-01',
      render: ({ value, onChange }) => <DateField label="Since" value={value as string} onChange={onChange} />,
      text: (value) => String(value),
    },
  },
] satisfies WizardField[];

/** A Categories file of 7 rows, with a column the fields do not have. */
const sampleCsv = [
  'Color,Name,Note,Type,Mandatory',
  '#2563eb,Food,weekly,expenses,yes',
  '#fe616a,Rent,,expenses,yes',
  '#16a34a,Salary tax,monthly,taxes,yes',
  '#d97706,Bank fees,,commissions,no',
  '#7c3aed,Gym,a very long note that is cut in the preview table of the wizard,expenses,no',
  '#0891b2,Taxi,,expenses,no',
  '#db2777,Gifts,,expenses,no',
].join('\n');

const sampleBytes = new TextEncoder().encode(sampleCsv);
const sampleFile = () => new File([sampleCsv], 'categories.csv', { type: 'text/csv' });
const sample = readCsv(sampleBytes);

const names = ['Upload', 'Map', 'Confirm', 'Result'];

/** The step indicator on each step, after a full import, and after one with errors. */
const indicators: { title: string; states: StepState[] }[] = [
  { title: 'Upload', states: ['current', 'future', 'future', 'future'] },
  { title: 'Map', states: ['done', 'current', 'future', 'future'] },
  { title: 'Confirm', states: ['done', 'done', 'current', 'future'] },
  { title: 'Imported', states: ['done', 'done', 'done', 'done'] },
  { title: 'With errors', states: ['done', 'done', 'done', 'failed'] },
];

const base: ImportResult = {
  imported: 0,
  updated: 0,
  duplicates: 0,
  duplicateRows: [],
  failed: 0,
  failedRows: [],
  dateFormat: 'YYYY-MM-DD',
  numberFormat: { decimal: '.', group: '' },
  created: {},
};

const imported: ImportResult = { ...base, imported: 12 };
const withDuplicates: ImportResult = { ...base, imported: 10, duplicates: 2, duplicateRows: [['Name'], ['Food']] };
const withErrors: ImportResult = { ...base, imported: 9, duplicates: 1, failed: 2, failedRows: [['Name', 'Error']] };

type Outcome = 'success' | 'duplicates' | 'errors' | 'failed';

/** What the import answers in each working example, after two seconds, so the running screen stays in view. */
const outcomes: Record<Outcome, { label: string; result: ImportResult | null }> = {
  success: { label: 'Imported', result: imported },
  duplicates: { label: 'With duplicates', result: withDuplicates },
  errors: { label: 'With errors', result: withErrors },
  failed: { label: 'Failed', result: null },
};

/** Resolves with the result after two seconds; `null` rejects instead. */
const later = (result: ImportResult | null) =>
  new Promise<ImportResult>((resolve, reject) =>
    setTimeout(() => (result ? resolve(result) : reject(new Error('SQLITE_BUSY: database is locked'))), 2000),
  );

/** One screen of the wizard, as wide as the dialog (512px) with its padding, with its name above. */
function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex w-128 max-w-full flex-col gap-2">
      <p className="font-caption text-text-muted">{title}</p>
      <div className="rounded-lg border border-border px-6 py-4">{children}</div>
    </div>
  );
}

/** Map with the sample file; the settings, the dropdowns, and the value set by hand work. */
function MapExample() {
  const [read, setRead] = useState(sample);
  const [mapping, setMapping] = useState<Mapping>(() => autoMap(sample.rows[0], fields));
  // Regular has no column in the sample file: it shows a value set by hand.
  const [fixed, setFixed] = useState<FixedValues>({ regular: 'No', since: '2026-01-01' });
  const [held, setHeld] = useState<Record<string, unknown>>({ regular: false, since: '2026-01-01' });
  const change = (settings: CsvSettings) => {
    const next = readCsv(sampleBytes, settings);
    setRead(next);
    setMapping(autoMap(next.rows[0] ?? [], fields));
    setFixed({});
    setHeld({});
  };
  return (
    <MapStep
      recordName="category"
      fields={fields}
      fileName="categories.csv"
      rows={read.rows}
      settings={read.settings}
      onSettingsChange={change}
      mapping={mapping}
      fixed={fixed}
      held={held}
      onChange={(nextMapping, nextFixed, nextHeld) => {
        setMapping(nextMapping);
        setFixed(nextFixed);
        setHeld(nextHeld);
      }}
      checked={false}
    />
  );
}

const sampleMapping = autoMap(sample.rows[0], fields);

/**
 * Every screen of the wizard side by side, the step indicator in every state, and buttons that open the working
 * wizard on Map with a sample file, for each outcome.
 */
export function ImportWizardPage() {
  const [open, setOpen] = useState<Outcome | null>(null);
  // The Upload example starts on step 1; the others on Map with the sample file.
  const [fromUpload, setFromUpload] = useState(false);
  const noop = () => undefined;

  return (
    <Section title="Import wizard">
      <div className="flex w-full flex-col gap-6">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setFromUpload(true);
              setOpen('success');
            }}
          >
            Import: From Upload
          </Button>
          {(Object.keys(outcomes) as Outcome[]).map((outcome) => (
            <Button
              key={outcome}
              variant="secondary"
              onClick={() => {
                setFromUpload(false);
                setOpen(outcome);
              }}
            >
              {`Import: ${outcomes[outcome].label}`}
            </Button>
          ))}
        </div>
        {indicators.map(({ title, states }) => (
          <div key={title} className="flex flex-col gap-2">
            <p className="font-caption text-text-muted">{title}</p>
            <StepIndicator steps={names.map((name, index) => ({ name, state: states[index] }))} />
          </div>
        ))}
        {/* One row per step, so screens of a step sit side by side. */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-start gap-6">
            <Screen title="Upload">
              <UploadStep onFile={noop} error={null} onError={noop} />
            </Screen>
            <Screen title="Upload: not a CSV file">
              <UploadStep onFile={noop} error="Only CSV files can be imported." onError={noop} />
            </Screen>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            <Screen title="Map">
              <MapExample />
            </Screen>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            <Screen title="Confirm: 2 rows">
              <ConfirmStep fields={fields} rows={sample.rows.slice(0, 3)} mapping={sampleMapping} />
            </Screen>
            <Screen title="Confirm: 5 rows of 7">
              <ConfirmStep fields={fields} rows={sample.rows} mapping={sampleMapping} />
            </Screen>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            <Screen title="Importing">
              <RunningStep fileName="categories.csv" rowCount={7} />
            </Screen>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            <Screen title="Imported, with duplicates">
              <ResultStep result={withDuplicates} notSaved={null} />
            </Screen>
            <Screen title="Imported, with lines of the page">
              <ResultStep
                result={withDuplicates}
                details={['2 moved to Taxes, 1 moved to Commissions']}
                notSaved={null}
              />
            </Screen>
            <Screen title="With errors, and the rows with errors could not be saved">
              <ResultStep result={withErrors} notSaved={{ kind: 'errors', reason: 'EACCES: permission denied' }} />
            </Screen>
            <Screen title="Failed">
              <FailedStep message="SQLITE_BUSY: database is locked" />
            </Screen>
          </div>
        </div>
        {open && (
          <ImportWizard
            recordName="category"
            fields={fields}
            file={fromUpload ? undefined : sampleFile()}
            onImport={() => later(outcomes[open].result)}
            onDownload={() => Promise.resolve({ ok: false, issues: [{ message: 'EACCES: permission denied' }] })}
            onClose={() => setOpen(null)}
          />
        )}
      </div>
    </Section>
  );
}
