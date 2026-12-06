import { useState } from 'react';
import type { ReactNode } from 'react';
import type { ImportResult } from '@services';
import { autoMap, filterRows, pickMode, readCsv } from '../../csv';
import type { AmountSign, ColumnFilter, CsvSettings, FieldGroup, FixedValues, ImportMode, Mapping } from '../../csv';
import { Button, Checkbox, DateField } from '../../components/base';
import {
  ConfirmStep,
  FailedStep,
  FilterStep,
  ImportWizard,
  MapStep,
  ResultStep,
  RunningStep,
  StepIndicator,
  UploadStep,
} from '../../components/data';
import type { ConfirmField, ImportOutcome, ImportQuestion, StepState, WizardField } from '../../components/data';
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

const names = ['Upload', 'Map', 'Filter', 'Confirm', 'Result'];

/** The step indicator on each step, after a full import, and after one with errors. */
const indicators: { title: string; states: StepState[] }[] = [
  { title: 'Upload', states: ['current', 'future', 'future', 'future', 'future'] },
  { title: 'Map', states: ['done', 'current', 'future', 'future', 'future'] },
  { title: 'Filter', states: ['done', 'done', 'current', 'future', 'future'] },
  { title: 'Confirm', states: ['done', 'done', 'done', 'current', 'future'] },
  { title: 'Imported', states: ['done', 'done', 'done', 'done', 'done'] },
  { title: 'With errors', states: ['done', 'done', 'done', 'done', 'failed'] },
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

/** A statement import that also updated and changed stored operations, and created accounts. */
const withExtras: ImportResult & ImportOutcome = {
  ...base,
  imported: 8,
  counts: [
    { count: 2, noun: 'record', verb: 'updated' },
    { count: 1, noun: 'record', verb: 'changed' },
    { count: 0, noun: 'account', verb: 'created' },
  ],
  downloads: [{ kind: 'changed', label: 'Changed Rows', rows: [['Date'], ['2026-03-01']] }],
};

/** The question of a statement whose account numbers match no account. */
const question: ImportQuestion = {
  title: '3 account numbers match no account of Monobank',
  lines: ['Card: **** 9999, **** 8888, UA..7777', 'Create an account for each of them?'],
  confirm: 'Create accounts',
  cancel: 'Cancel',
  answer: 'create',
};

/** The period of a statement, on Confirm. */
const periodFields: ConfirmField[] = [
  { key: 'from', label: 'Statement From' },
  { key: 'to', label: 'Statement To' },
];

/** Confirm with the period of a statement; the dates can be changed. */
function PeriodExample() {
  const [values, setValues] = useState<Record<string, string>>({ from: '2026-03-01', to: '2026-03-09' });
  return (
    <ConfirmStep
      fields={fields}
      rows={sample.rows.slice(0, 3)}
      total={2}
      mapping={sampleMapping}
      extraFields={periodFields}
      values={values}
      onValuesChange={setValues}
    />
  );
}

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

/** One screen of the wizard, as wide as its dialog (640px) with its padding, with its name above. */
function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex w-160 max-w-full flex-col gap-2">
      <p className="font-caption text-text-muted">{title}</p>
      <div className="rounded-lg border border-border px-6 py-4">{children}</div>
    </div>
  );
}

/**
 * Map with the sample file; the settings, the dropdowns, and the value set by hand work. With `oneOf`, no field has a
 * value set by hand at first, so the message of the group shows.
 */
function MapExample({ oneOf }: { oneOf?: FieldGroup[] }) {
  const [read, setRead] = useState(sample);
  const [mapping, setMapping] = useState<Mapping>(() => autoMap(sample.rows[0], fields));
  // Regular has no column in the sample file: it shows a value set by hand.
  const [fixed, setFixed] = useState<FixedValues>(oneOf ? {} : { regular: 'No', since: '2026-01-01' });
  const [held, setHeld] = useState<Record<string, unknown>>(oneOf ? {} : { regular: false, since: '2026-01-01' });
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
      oneOf={oneOf}
      fileName="categories.csv"
      rows={read.rows}
      lead={read.lead}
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

/** The fields of a file of moves between two accounts, mapped one side or both. */
const sideFields: WizardField[] = [
  { key: 'amount', label: 'Amount', required: false },
  { key: 'account', label: 'Account', required: false },
  { key: 'sent_amount', label: 'Sent Amount', required: false },
  { key: 'from_account', label: 'From Account', required: false },
  { key: 'received_amount', label: 'Received Amount', required: false },
  { key: 'to_account', label: 'To Account', required: false },
];
const sideModes: ImportMode[] = [
  {
    key: 'one',
    label: 'One side',
    fields: ['amount', 'account'],
    needs: [
      [
        { name: 'account', fields: ['account'] },
        { name: 'amount', fields: ['amount'] },
      ],
    ],
  },
  {
    key: 'both',
    label: 'Both sides',
    fields: [],
    sections: [
      { name: 'Sent', fields: ['from_account', 'sent_amount'] },
      { name: 'Received', fields: ['to_account', 'received_amount'] },
    ],
    needs: [
      [
        { name: 'account', fields: ['from_account'] },
        { name: 'amount', fields: ['sent_amount'] },
      ],
      [
        { name: 'account', fields: ['to_account'] },
        { name: 'amount', fields: ['received_amount'] },
      ],
    ],
    swap: [
      ['from_account', 'to_account'],
      ['sent_amount', 'received_amount'],
    ],
  },
];
const sideRows = [
  ['From Account', 'Sent Amount', 'Fee'],
  ['Black', '100', '1'],
];

/** Map with modes: the toggle switches them, and Swap exchanges the columns of the two sides. */
function ModesExample() {
  const [state, setState] = useState(() => {
    const { mode, mapping } = pickMode(sideRows[0], sideFields, sideModes);
    return { mode: mode.key, mapping, fixed: {}, held: {} };
  });
  return (
    <MapStep
      recordName="move"
      fields={sideFields}
      modes={sideModes}
      mode={state.mode}
      fileName="moves.csv"
      rows={sideRows}
      lead={sideRows}
      settings={{ separator: ',', encoding: 'utf-8', headerRow: 1 }}
      onSettingsChange={() => undefined}
      mapping={state.mapping}
      fixed={state.fixed}
      held={state.held}
      onChange={(mapping, fixed, held, mode = state.mode) => setState({ mode, mapping, fixed, held })}
      checked={false}
    />
  );
}

const sampleMapping = autoMap(sample.rows[0], fields);

/** A bank statement of 6 rows: money spent with a minus, money received without. */
const statement = readCsv(
  new TextEncoder().encode(
    [
      'Date,Amount,Currency,Kind,Description',
      '2026-03-01,-125.50,EUR,Card,Groceries',
      '2026-03-02,2400.00,EUR,Transfer,Salary',
      '2026-03-03,-12.00,EUR,Fee,Account service',
      '2026-03-05,-300.00,EUR,Transfer,To savings',
      '2026-03-07,-48.90,EUR,Card,Fuel',
      '2026-03-09,15.20,EUR,Card,Refund',
    ].join('\n'),
  ),
);

/** Filter with the statement: the Amount rule, the filters, and the count work. */
function FilterExample({
  amount = true,
  checked = false,
  ...start
}: {
  amount?: boolean;
  sign?: AmountSign;
  filters?: ColumnFilter[];
  checked?: boolean;
}) {
  const [sign, setSign] = useState<AmountSign>(start.sign ?? 'as-is');
  const [filters, setFilters] = useState<ColumnFilter[]>(start.filters ?? []);
  const { kept } = filterRows(statement.rows, { amountColumn: amount ? 1 : undefined, sign, filters });
  return (
    <FilterStep
      rows={statement.rows}
      sign={amount ? sign : undefined}
      onSignChange={setSign}
      filters={filters}
      onFiltersChange={setFilters}
      kept={kept}
      checked={checked}
    />
  );
}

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
            <Screen title="Map: no field of a group mapped">
              <MapExample oneOf={[{ name: 'schedule', fields: ['regular', 'since'] }]} />
            </Screen>
            <Screen title="Map: one side or both sides">
              <ModesExample />
            </Screen>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            <Screen title="Filter">
              <FilterExample />
            </Screen>
            <Screen title="Filter: an Amount rule and filters">
              <FilterExample
                sign="negative"
                filters={[
                  { column: 3, condition: 'one-of', values: ['Card', 'Fee'] },
                  { column: 4, condition: 'not-contains', text: 'service' },
                ]}
              />
            </Screen>
            <Screen title="Filter: no amount column, no rows match after Next">
              <FilterExample amount={false} filters={[{ column: 4, condition: 'contains', text: 'rent' }]} checked />
            </Screen>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            <Screen title="Confirm: 2 rows">
              <ConfirmStep fields={fields} rows={sample.rows.slice(0, 3)} total={2} mapping={sampleMapping} />
            </Screen>
            <Screen title="Confirm: 5 rows of 7">
              <ConfirmStep fields={fields} rows={sample.rows} total={7} mapping={sampleMapping} />
            </Screen>
            <Screen title="Confirm: with the dates of a statement">
              <PeriodExample />
            </Screen>
            <Screen title="Confirm: with a question of the import">
              <ConfirmStep
                fields={fields}
                rows={sample.rows.slice(0, 3)}
                total={2}
                mapping={sampleMapping}
                question={question}
              />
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
            <Screen title="Imported, with more lines and a download of its own">
              <ResultStep result={withExtras} notSaved={null} />
            </Screen>
            <Screen title="Imported, with rows filtered out">
              <ResultStep result={imported} filteredOut={4} notSaved={null} />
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
