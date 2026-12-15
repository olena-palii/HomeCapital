import { useState } from 'react';
import { Building2, CreditCard, FileText, Landmark, PiggyBank, Undo2, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { applyFormat, fittingFormats, readCsv, stepCounts } from '../../csv';
import type { AmountSign, CommissionPayer, ImportMode, StatementFormat, StepRows, StoredFormat } from '../../csv';
import { Button, Checkbox, DateField, EmptyState, FormRow, Select } from '../../components/base';
import {
  FilterStep,
  FormatEditor,
  FormatSetupStep,
  groupIssues,
  missingGroupsOf,
  ResultStep,
  setupOf,
  signLabels,
  StatementWizard,
  stepAccount,
  stepDetails,
  FailedStep,
  RunningStep,
  StepIndicator,
  StepPreviews,
  StepsStep,
  StepView,
  UploadStep,
  timeZoneOptions,
} from '../../components/data';
import type { StatementOutcome, StepCounts, TimeZoneChoice, WizardField } from '../../components/data';
import { Section } from '../chrome';

/** Zones of the catalog as the app answers them: UTC first, then in the alphabetical order of region and city. */
const timeZones: TimeZoneChoice[] = [
  { name: 'UTC', country: null, region: null, city: 'UTC', offsets: ['+00:00'] },
  {
    name: 'America/New_York',
    country: 'United States',
    region: 'America',
    city: 'New York',
    offsets: ['-05:00', '-04:00'],
  },
  { name: 'Asia/Dubai', country: 'United Arab Emirates', region: 'Asia', city: 'Dubai', offsets: ['+04:00'] },
  { name: 'Europe/Kyiv', country: 'Ukraine', region: 'Europe', city: 'Kyiv', offsets: ['+02:00', '+03:00'] },
  { name: 'Europe/Prague', country: 'Czechia', region: 'Europe', city: 'Prague', offsets: ['+01:00', '+02:00'] },
];

/** The field of the time zone of a Format screen, set to this zone. */
const timeZoneField = (value: string) => ({ options: timeZoneOptions(timeZones), value, onChange: () => undefined });

/** Invented institutions, with the icons the app gives a bank and a broker. */
const institutions = [
  { id: 1, name: 'Northbank', icon: Landmark, mode: 'bank' },
  { id: 2, name: 'Southbank', icon: Landmark, mode: 'bank' },
  { id: 3, name: 'Eastbank', icon: Landmark, mode: 'bank' },
  { id: 4, name: 'Westbank', icon: Landmark, mode: 'bank' },
  { id: 5, name: 'Harbor Broker', icon: Building2, mode: 'broker' },
];

/** The options of the institutions, with the icon of each, as every institution dropdown of the gallery shows them. */
function institutionOptions() {
  return institutions.map((institution) => ({
    value: String(institution.id),
    label: institution.name,
    icon: institution.icon,
  }));
}

/** The fields that name the account of a row: while the file has no account, every step gives one of them. */
const accountGroups = [{ name: 'account', fields: ['acct', 'acct_no'] }];

/** The value of the option of no account in the account dropdown: a dropdown value cannot be empty. */
const noAccount = '-';

/** Invented accounts of each institution. */
const accounts: Record<string, string[]> = {
  '1': ['Black card', 'Savings'],
  '2': ['Everyday'],
  '3': ['Card UAH'],
  '4': ['Current'],
  '5': ['Brokerage'],
};

/** Invented accounts a step of any institution may set, as the other side of its rows. */
const otherSides = ['Cash - Wallet', 'Coinplace - Main'];

/** The icon of an invented account, by its name. */
const accountIcon = (name: string) =>
  name.includes('card') || name.includes('Card') ? CreditCard : name === 'Savings' ? PiggyBank : Wallet;

/** The fields of a statement, with invented keys; the institution and the account take a dropdown. */
const fields: WizardField[] = [
  {
    key: 'bank',
    label: 'Institution',
    required: true,
    handOnly: true,
    institution: true,
    control: {
      start: '',
      render: ({ value, onChange }) => (
        <Select
          label="Institution"
          value={typeof value === 'string' && value !== '' ? value : undefined}
          placeholder="Select institution..."
          options={institutionOptions()}
          onChange={onChange}
        />
      ),
      text: (value) => (typeof value === 'string' ? value : ''),
    },
  },
  {
    key: 'acct',
    label: 'Account',
    required: false,
    handOnly: true,
    account: true,
    control: {
      start: '',
      render: ({ value, onChange, values, none }) => {
        const ofBank = accounts[typeof values.bank === 'string' ? values.bank : ''] ?? [];
        // The account of the file is one of the institution; a step may also set the other side of its rows.
        const own = none === undefined ? [...ofBank, ...otherSides] : ofBank;
        const chosen = typeof value === 'string' && own.includes(value) ? value : undefined;
        // The option of no account, which the statement wizard asks for, is chosen while no account is.
        return (
          <Select
            label="Account"
            value={chosen ?? (none ? noAccount : undefined)}
            placeholder="Select account..."
            options={[
              ...(none ? [{ value: noAccount, label: none }] : []),
              ...own.map((name) => ({ value: name, label: name, icon: accountIcon(name) })),
            ]}
            onChange={(next) => onChange(next === noAccount ? '' : next)}
          />
        );
      },
      text: (value, values) => {
        const own = [...(accounts[typeof values.bank === 'string' ? values.bank : ''] ?? []), ...otherSides];
        return typeof value === 'string' && own.includes(value) ? value : '';
      },
    },
  },
  { key: 'acct_no', label: 'Account Number', required: false },
  { key: 'day', label: 'Date', required: true },
  { key: 'sum', label: 'Amount', required: true, amount: true },
  { key: 'ccy', label: 'Currency', required: false, currency: true },
  { key: 'kind', label: 'Kind', required: false },
  { key: 'memo', label: 'Description', required: false },
];

/**
 * The modes of Map, by the kind of the institution: a step of a bank shows Kind among the other fields, a step of a
 * broker among its main fields.
 */
const modes: ImportMode[] = [
  { key: 'bank', main: ['day', 'sum', 'ccy', 'memo'], other: ['kind'] },
  { key: 'broker', main: ['day', 'kind', 'sum', 'ccy', 'memo'], other: [] },
].map(({ key, main, other }) => ({
  key,
  fields: [],
  sections: [
    { name: 'Account', fields: ['acct', 'acct_no'] },
    { name: 'Main', fields: main },
    ...(other.length > 0 ? [{ name: 'Other', fields: other }] : []),
  ],
  needs: [],
}));

/** The formats the gallery starts with: invented layouts of invented institutions. */
const startFormats: StoredFormat[] = [
  {
    id: 1,
    name: 'Northbank card',
    institution_id: 1,
    account: 'Black card',
    header: ['Date', 'Kind', 'Amount (EUR)', 'Description'],
    steps: [
      {
        name: 'Operations',
        filters: [{ column: 'Kind', condition: 'one-of', values: ['Card', 'Refund'] }],
        columns: { Date: 'day', 'Amount (EUR)': 'sum', Description: 'memo' },
        fixed: {},
        sign: 'as-is',
      },
      {
        name: 'Fees',
        filters: [{ column: 'Kind', condition: 'one-of', values: ['Fee'] }],
        columns: { Date: 'day', 'Amount (EUR)': 'sum', Description: 'memo' },
        fixed: { kind: 'Fee' },
        sign: 'as-is',
      },
    ],
    last_used_at: 50,
  },
  {
    id: 2,
    name: 'Northbank savings 2026',
    institution_id: 1,
    header: ['Booked', 'Amount', 'Note'],
    steps: [
      {
        name: 'Operations',
        filters: [],
        columns: { Booked: 'day', Amount: 'sum', Note: 'memo' },
        fixed: { acct: 'Savings', ccy: 'EUR' },
        sign: 'as-is',
      },
    ],
    last_used_at: 40,
  },
  {
    id: 3,
    name: 'Northbank savings 2025',
    institution_id: 1,
    header: ['Booked', 'Amount', 'Note'],
    steps: [
      {
        name: 'Operations',
        filters: [],
        columns: { Booked: 'day', Amount: 'sum' },
        fixed: { acct: 'Savings', ccy: 'EUR' },
        sign: 'as-is',
      },
    ],
    last_used_at: 20,
  },
  {
    id: 4,
    name: 'Eastbank card',
    institution_id: 3,
    account: 'Card UAH',
    header: ['Date and time', 'Description', 'Card currency amount, (USD)', 'Operation amount', 'Operation currency'],
    steps: [
      {
        name: 'Operations',
        filters: [],
        columns: { 'Date and time': 'day', Description: 'memo', 'Card currency amount, (USD)': 'sum' },
        fixed: {},
        sign: 'as-is',
      },
    ],
    last_used_at: 30,
  },
  {
    id: 5,
    name: 'Westbank current',
    institution_id: 4,
    header: ['Date', 'Description', 'Money out', 'Money in'],
    steps: [
      {
        name: 'Money out',
        filters: [{ column: 'Money out', condition: 'not-one-of', values: [''] }],
        columns: { 'Money out': 'sum', Date: 'day', Description: 'memo' },
        fixed: { ccy: 'GBP' },
        sign: 'invert',
      },
      {
        name: 'Money in',
        filters: [{ column: 'Money in', condition: 'not-one-of', values: [''] }],
        columns: { 'Money in': 'sum', Date: 'day', Description: 'memo' },
        fixed: { ccy: 'GBP', acct: 'Current' },
        sign: 'as-is',
      },
    ],
    last_used_at: 10,
  },
  {
    id: 6,
    name: 'Harbor Broker trades',
    institution_id: 5,
    account: 'Brokerage',
    header: ['Date', 'Ticker', 'Amount', 'Fee', 'Currency'],
    steps: [
      {
        name: 'Trades',
        filters: [],
        columns: { Date: 'day', Ticker: 'memo', Amount: 'sum', Currency: 'ccy' },
        fixed: { kind: 'Trade' },
        sign: 'as-is',
      },
      {
        name: 'Fees',
        filters: [{ column: 'Fee', condition: 'not-one-of', values: ['', '0.00'] }],
        columns: { Date: 'day', Ticker: 'memo', Fee: 'sum', Currency: 'ccy' },
        fixed: { kind: 'Fee' },
        sign: 'invert',
      },
    ],
    last_used_at: 15,
  },
  {
    id: 7,
    name: 'Northbank all cards',
    institution_id: 1,
    header: ['Card', 'Date', 'Amount (EUR)', 'Details'],
    steps: [
      {
        name: 'Operations',
        filters: [],
        columns: { Card: 'acct_no', Date: 'day', 'Amount (EUR)': 'sum', Details: 'memo' },
        fixed: {},
        sign: 'as-is',
      },
    ],
    last_used_at: 5,
  },
];

/** A sample file of each scenario: invented people, accounts, and amounts. */
const scenarios: { key: string; label: string; file: string; text: string[] }[] = [
  {
    key: 'fits',
    label: 'A format fits',
    file: 'northbank-card-2026-03.csv',
    text: [
      'Statement of card **** 1111,Jane Sample',
      'Period,01.03.2026 - 31.03.2026',
      'Date,Kind,Amount (EUR),Description',
      '2026-03-01,Card,-12.50,Corner bakery',
      '2026-03-02,Card,-48.90,Fuel station',
      '2026-03-03,Fee,-2.00,Card fee',
      '2026-03-05,Refund,12.50,Corner bakery',
    ],
  },
  {
    key: 'two',
    label: 'Two formats fit',
    file: 'northbank-savings-2026-03.csv',
    text: [
      'Booked,Amount,Note',
      '2026-03-01,500.00,From Black card',
      '2026-03-15,-200.00,To Black card',
      '2026-03-31,1.25,Monthly interest',
    ],
  },
  {
    key: 'none',
    label: 'No format',
    file: 'southbank-2026-03.csv',
    text: [
      'Value date;Text;Debit;Credit;Currency',
      '01.03.2026;Grocery market;34,20;;CHF',
      '03.03.2026;Salary Example Ltd;;4200,00;CHF',
      '07.03.2026;Rent;1500,00;;CHF',
    ],
  },
  {
    key: 'untaken',
    label: 'Rows no step takes',
    file: 'northbank-card-2026-04.csv',
    text: [
      'Date,Kind,Amount (EUR),Description',
      '2026-04-01,Card,-9.90,Book shop',
      '2026-04-02,Transfer,300.00,From Savings',
      '2026-04-03,Fee,-2.00,Card fee',
      '2026-04-04,Cashback,1.10,Cashback',
      '2026-04-30,Total,289.20,',
    ],
  },
  {
    key: 'currency',
    label: 'A currency in a header',
    file: 'eastbank-card-2026-03.csv',
    text: [
      '"Date and time",Description,"Card currency amount, (UAH)","Operation amount","Operation currency"',
      '"01.03.2026 10:15",Coffee house,-85.00,-85.00,UAH',
      '"02.03.2026 18:40",Online store,-1240.50,-29.90,USD',
      '"05.03.2026 09:00",Top-up,5000.00,5000.00,UAH',
    ],
  },
  {
    key: 'in-out',
    label: 'Money out and money in, a step without an account',
    file: 'westbank-2026-03.csv',
    text: [
      'Date,Description,Money out,Money in',
      '2026-03-01,Grocer,23.40,',
      '2026-03-02,Salary Example plc,,2100.00',
      '2026-03-04,Electricity,-,',
      '2026-03-05,Gym,35.00,',
    ],
  },
  {
    key: 'fee',
    label: 'A row with a fee',
    file: 'harbor-broker-2026-03.csv',
    text: [
      'Date,Ticker,Amount,Fee,Currency',
      '2026-03-02,EXMPL,-1500.00,1.50,USD',
      '2026-03-09,SMPL,-820.40,0.00,USD',
      '2026-03-20,EXMPL,640.00,1.20,USD',
    ],
  },
  {
    key: 'accounts',
    label: 'Several accounts',
    file: 'northbank-cards-2026-03.csv',
    text: [
      'Card,Date,Amount (EUR),Details',
      '**** 1111,2026-03-01,-14.00,Cinema',
      '**** 2222,2026-03-02,-62.30,Pharmacy',
      '**** 1111,2026-03-03,-7.80,Bakery',
    ],
  },
];

/** The file of a scenario. */
const fileOf = (key: string) => {
  const scenario = scenarios.find((each) => each.key === key) ?? scenarios[0];
  return new File([scenario.text.join('\n')], scenario.file, { type: 'text/csv' });
};

/** The formats saved in the gallery: kept until the page reloads, so a saved format is found by the next scenario. */
let kept: StoredFormat[] = startFormats;

/** Stores a format as the service would: a taken name is refused; with `id` it replaces that one. */
function store(format: StatementFormat, id?: number): { ok: true } | { ok: false; message: string } {
  const taken = kept.some((other) => other.id !== id && other.name.toLowerCase() === format.name.toLowerCase());
  if (taken) return { ok: false, message: 'A format with this name already exists' };
  const old = kept.find((other) => other.id === id);
  kept = old
    ? kept.map((other) => (other.id === id ? { ...format, id: old.id, last_used_at: Date.now() } : other))
    : [...kept, { ...format, id: Math.max(0, ...kept.map((other) => other.id)) + 1, last_used_at: Date.now() }];
  return { ok: true };
}

/**
 * The outcome of an import made up from the rows of each step: with duplicates, the first row of each step is one;
 * with failed rows, the last row of each step with two or more rows fails.
 */
function outcomeOf(steps: StepRows[], options: { duplicates: boolean; failed: boolean }): StatementOutcome {
  const counts: StepCounts[] = steps.map(({ name, rows }) => {
    const total = rows.length - 1;
    const duplicates = options.duplicates && total > 0 ? 1 : 0;
    const failed = options.failed && total - duplicates > 0 ? 1 : 0;
    return { name, imported: total - duplicates - failed, updated: 0, changed: 0, duplicates, failed };
  });
  const sum = (key: 'imported' | 'duplicates' | 'failed') => counts.reduce((total, step) => total + step[key], 0);
  const first = steps.find(({ rows }) => rows.length > 1);
  return {
    imported: sum('imported'),
    duplicates: sum('duplicates'),
    duplicateRows: first && options.duplicates ? first.rows.slice(0, 2) : [],
    failed: sum('failed'),
    failedRows:
      first && options.failed
        ? [
            [...(first.rows[0] ?? []), 'Error'],
            [...(first.rows[first.rows.length - 1] ?? []), 'Date is not valid'],
          ]
        : [],
    steps: counts,
  };
}

/** The result after the approvals were undone. */
const undone = (outcome: StatementOutcome): StatementOutcome => ({
  ...outcome,
  counts: [{ count: 3, noun: 'approval', verb: 'undone' }],
});

/**
 * An outcome of an import whose rules approved some records, with Undo Approvals, which undoes them at once here.
 * @param failed - how many records a table refused.
 */
const withApprovals = (outcome: StatementOutcome, failed = 0): StatementOutcome => ({
  ...outcome,
  counts: [
    { count: 2, noun: 'record', verb: 'approved automatically' },
    { count: 1, noun: 'record', verb: 'ignored automatically' },
    { count: failed, noun: 'record', verb: 'could not be approved automatically' },
  ],
  action: { label: 'Undo Approvals', icon: Undo2, onClick: (done) => done(undone(outcome)) },
});

/** A date of a sample file as ISO: `2026-03-01` stays, `01.03.2026` and `01.03.2026 10:15` turn around. */
function isoDate(cell: string): string | undefined {
  const text = cell.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const dotted = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(text);
  return dotted ? `${dotted[3]}-${dotted[2]}-${dotted[1]}` : undefined;
}

/**
 * The period of a statement as the page will give it for Confirm: the earliest and the latest date of the rows of
 * every step, read from the column mapped to the date.
 */
function periodOf(steps: StepRows[]): Record<string, string> {
  const dates = steps
    .flatMap(({ rows, columns }) => {
      const column = (rows[0] ?? []).findIndex((name) => columns[name] === 'day');
      return column === -1 ? [] : rows.slice(1).map((row) => isoDate(row[column] ?? ''));
    })
    .filter((date): date is string => date !== undefined)
    .sort();
  return dates.length === 0 ? {} : { from: dates[0], to: dates[dates.length - 1] };
}

/** A screen of a dialog, as wide as the dialog with its padding, with its name above and its step indicator. */
function Screen({
  title,
  steps,
  current,
  bare = false,
  children,
}: {
  title: string;
  /** The steps of the indicator the dialog shows on this screen, and the place of the one shown. */
  steps?: readonly string[];
  current?: number;
  /** The screen draws the body and the footer of the dialog itself, with their padding, as the step view does. */
  bare?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex w-160 max-w-full flex-col gap-2">
      <p className="font-caption text-text-muted">{title}</p>
      <div
        className={
          bare ? 'rounded-lg border border-border' : 'flex flex-col gap-6 rounded-lg border border-border px-6 py-4'
        }
      >
        {steps && current !== undefined && (
          <StepIndicator
            steps={steps.map((name, index) => ({
              name,
              state: index < current ? 'done' : index === current ? 'current' : 'future',
            }))}
          />
        )}
        {children}
      </div>
    </div>
  );
}

const noop = () => undefined;

/** The steps of the indicators of the wizard, the editor, and the step view. */
const wizardSteps = ['Upload', 'Format', 'Steps', 'Preview', 'Result'] as const;
const editorSteps = ['Format', 'Steps', 'Preview'] as const;
const stepViewSteps = ['Map', 'Filter', 'Preview'] as const;

/** The keys the format reads in a special way, as the fields above flag them. */
const keys = { amount: 'sum', currency: 'ccy' };

/** The label of each field, by key. */
const labels = Object.fromEntries(fields.map((field) => [field.key, field.label]));

/** A stored format of the gallery, by its id. */
const formatOf = (id: number) => startFormats.find((format) => format.id === id) ?? startFormats[0];

/**
 * A sample file as the wizard reads it: from the row that heads the columns of the format, else from the row
 * detected.
 */
function readScenario(key: string, format?: StoredFormat) {
  const scenario = scenarios.find((each) => each.key === key) ?? scenarios[0];
  const bytes = new TextEncoder().encode(scenario.text.join('\n'));
  const first = readCsv(bytes);
  const [fitting] = format ? fittingFormats(first.lead, [format]) : [];
  const read = fitting ? readCsv(bytes, { ...first.settings, headerRow: fitting.headerRow }) : first;
  return { name: scenario.file, rows: read.rows, lead: read.lead, settings: read.settings };
}

/** The account control of the account field, as the wizard and the editor draw it with `From the rows`. */
function accountInput(institution: string, account: string | undefined) {
  const control = fields.find((field) => field.account)?.control;
  return control?.render({
    value: account ?? '',
    onChange: noop,
    values: { bank: institution },
    none: 'From the rows',
  });
}

/** The institution of a format as Format shows it: the name with the icon of its kind. */
function institutionText(id: number) {
  const institution = institutions.find((each) => each.id === id);
  return { kind: 'text' as const, name: institution?.name ?? '', icon: institution?.icon };
}

/** The steps of a format as Steps lists them for a file, derived as the wizard derives them. */
function stepItems(format: StatementFormat, rows: string[][] | undefined, fileAccount: string | undefined) {
  const counts = rows ? stepCounts(rows, format, keys) : undefined;
  const needed = fileAccount === undefined ? accountGroups : [];
  return format.steps.map((step, index) => ({
    name: step.name,
    ...counts?.[index],
    missing: missingGroupsOf(step, needed),
    account: stepAccount(step, { key: 'acct', columns: ['acct_no'], file: fileAccount, short: (text) => text }),
    details: stepDetails(step, labels, signLabels),
  }));
}

/** The rows and columns of every step as the wizard gives them to the import: the institution set by hand on each. */
function importSteps(format: StatementFormat, rows: string[][]) {
  const steps = format.steps.map((step) => ({
    ...step,
    fixed: { ...step.fixed, bank: String(format.institution_id) },
  }));
  return applyFormat(rows, { ...format, steps }, keys).steps;
}

/** The card statement of April read by its format: purchases, fees, and rows no step takes. */
const card = formatOf(1);
const cardFile = readScenario('untaken', card);
const cardRead = applyFormat(cardFile.rows, card, keys);

/** The card format with a step that writes the other side of its refunds on an account of a crypto exchange. */
const cardBothSides: StoredFormat = {
  ...card,
  steps: [
    ...card.steps,
    {
      ...card.steps[0],
      name: 'P2P to exchange',
      filters: [{ column: 'Kind', condition: 'one-of', values: ['Refund'] }],
      fixed: { acct: 'Coinplace - Main' },
      sign: 'invert',
    },
  ],
};

/** The current account of Westbank, whose step Money out sets no account. */
const westbank = formatOf(5);
const westbankFile = readScenario('in-out', westbank);

/** The card format with its fees taking no row of the file. */
const cardNoFees: StoredFormat = {
  ...card,
  steps: [card.steps[0], { ...card.steps[1], filters: [{ column: 'Kind', condition: 'one-of', values: ['Cash'] }] }],
};

/** The card format with its steps taking no row of the file. */
const cardNothing: StoredFormat = {
  ...card,
  steps: card.steps.map((step) => ({ ...step, filters: [{ column: 'Kind', condition: 'one-of', values: ['Cash'] }] })),
};

/** The formats Format offers for the card file: those that fit it, and No format. */
const cardFormats = [
  ...fittingFormats(readScenario('untaken').lead, startFormats).map(({ format }) => ({
    value: String(format.id),
    label: format.name,
  })),
  { value: '-', label: 'No format' },
];

/** The file of Format as the wizard and the editor give it to `FormatSetupStep`. */
const formatFile = (read: ReturnType<typeof readScenario>) => ({ ...read, onSettingsChange: noop });

/** The value of New format and of no sample file in the switches of the Format editor page. */
const newFormat = 'new';
const noSample = '-';

/** The result of an import of the card statement, made up from the rows of its steps. */
const cardResult: StatementOutcome = outcomeOf(importSteps(card, cardFile.rows), { duplicates: true, failed: false });

/** The dates of Preview, as the wizard shows them above the previews. */
function PreviewDates({ steps }: { steps: StepRows[] }) {
  const period = periodOf(steps);
  return (
    <FormRow tracks={['max-content', 'max-content']}>
      <DateField label="Statement From" value={period.from ?? ''} onChange={noop} />
      <DateField label="Statement To" value={period.to ?? ''} onChange={noop} />
    </FormRow>
  );
}

/** Filter of a step with typed values, as the format editor shows it without a sample file. */
function TypedFilter() {
  const [filters, setFilters] = useState<Parameters<typeof FilterStep>[0]['filters']>([
    { column: 1, condition: 'one-of', values: ['Card', 'Refund'] },
  ]);
  return (
    <div className="flex flex-col gap-4">
      <h3 className="font-subheading text-heading">{card.steps[0].name}</h3>
      <FilterStep
        rows={[card.header]}
        sign="as-is"
        onSignChange={noop}
        filters={filters}
        onFiltersChange={setFilters}
        typed
        kept={0}
      />
    </div>
  );
}

/** Filter of a step that maps the commission: whether the amount includes it, and who paid it. */
function CommissionFilter({
  sign = 'as-is',
  checked: startChecked,
  payer: startPayer = 'this-account',
}: {
  sign?: AmountSign;
  checked: boolean;
  payer?: CommissionPayer;
}) {
  const [checked, setChecked] = useState(startChecked);
  const [payer, setPayer] = useState(startPayer);
  return (
    <FilterStep
      rows={[card.header]}
      sign={sign}
      onSignChange={noop}
      includesCommission={{
        checked,
        disabled: sign === 'absolute' && payer === 'this-account',
        onChange: setChecked,
        payer,
        onPayerChange: setPayer,
      }}
      filters={[]}
      onFiltersChange={noop}
      typed
      kept={0}
    />
  );
}

/** The formats kept in memory, and storing one there. */
function useFormats() {
  const [formats, setFormats] = useState(kept);
  /** Stores a format and shows the formats there are now. */
  const save = (format: StatementFormat, id?: number) => {
    const result = store(format, id);
    setFormats(kept);
    return Promise.resolve(result);
  };
  /** Marks the format applied by an import as used last, as the service does. */
  const use = (id: number) => {
    kept = kept.map((format) => (format.id === id ? { ...format, last_used_at: Date.now() } : format));
    setFormats(kept);
  };
  return { formats, save, use };
}

/** The wizard of statements over the sample files, with the formats kept in memory, and its new screens. */
export function StatementWizardPage() {
  const [scenario, setScenario] = useState(scenarios[0].key);
  const [duplicates, setDuplicates] = useState(false);
  const [failed, setFailed] = useState(false);
  const [approvals, setApprovals] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const { formats, save, use } = useFormats();

  return (
    <div className="flex flex-col gap-10">
      <Section title="Statement wizard" className="flex-col items-start">
        <div className="flex flex-wrap items-end gap-4">
          <Select
            label="Scenario"
            value={scenario}
            options={scenarios.map(({ key, label }) => ({ value: key, label }))}
            onChange={setScenario}
          />
          <Checkbox label="Duplicates" checked={duplicates} onChange={setDuplicates} />
          <Checkbox label="Failed rows" checked={failed} onChange={setFailed} />
          <Checkbox label="Automatic approvals" checked={approvals} onChange={setApprovals} />
          <Button variant="primary" onClick={() => setWizardOpen(true)}>
            Open wizard
          </Button>
        </div>
        <p className="font-caption text-text-muted">
          {`Formats in memory until the page reloads: ${formats.map((format) => format.name).join(', ')}`}
        </p>
        {wizardOpen && (
          <StatementWizard
            fields={fields}
            formats={formats}
            institutions={institutions}
            modes={modes}
            timeZones={timeZones}
            localTimeZone="Europe/Prague"
            oneOf={accountGroups}
            file={fileOf(scenario)}
            confirmFields={[
              { key: 'from', label: 'Statement From' },
              { key: 'to', label: 'Statement To' },
            ]}
            confirmValues={(steps) => Promise.resolve(periodOf(steps))}
            onImport={(steps, more) => {
              if (more.formatId !== undefined) use(more.formatId);
              const outcome = outcomeOf(steps, { duplicates, failed });
              return new Promise((resolve) =>
                setTimeout(() => resolve(approvals ? withApprovals(outcome) : outcome), 1000),
              );
            }}
            onSaveFormat={save}
            onDownload={() => Promise.resolve({ ok: true })}
            onClose={() => setWizardOpen(false)}
          />
        )}
        <div className="flex flex-wrap items-start gap-6">
          <Screen title="Upload" steps={wizardSteps} current={0}>
            <UploadStep onFile={noop} error={null} onError={noop} />
          </Screen>
          <Screen title="Format: a format fits the file" steps={wizardSteps} current={1}>
            <FormatSetupStep
              format={{ kind: 'choose', options: cardFormats, value: String(card.id), found: true, onChange: noop }}
              institution={institutionText(card.institution_id)}
              account={accountInput(String(card.institution_id), card.account)}
              timeZone={timeZoneField('UTC')}
              file={formatFile(cardFile)}
              onFile={noop}
            />
          </Screen>
          <Screen title="Format: another file picked that cannot be read" steps={wizardSteps} current={1}>
            <FormatSetupStep
              format={{ kind: 'choose', options: cardFormats, value: String(card.id), found: true, onChange: noop }}
              institution={institutionText(card.institution_id)}
              account={accountInput(String(card.institution_id), card.account)}
              timeZone={timeZoneField('UTC')}
              file={formatFile(cardFile)}
              onFile={noop}
              fileError="The file has no rows to import."
            />
          </Screen>
          <Screen title="Format: No format, the institution not chosen after Next" steps={wizardSteps} current={1}>
            <FormatSetupStep
              format={{ kind: 'choose', options: cardFormats, value: '-', found: false, onChange: noop }}
              institution={{
                kind: 'choose',
                options: institutionOptions(),
                value: '',
                onChange: noop,
                error: 'Institution is required',
              }}
              account={accountInput('', undefined)}
              timeZone={timeZoneField('Europe/Prague')}
              file={formatFile(readScenario('untaken'))}
              onFile={noop}
            />
          </Screen>
          <Screen title="Steps" steps={wizardSteps} current={2}>
            <StepsStep
              steps={stepItems(card, cardFile.rows, card.account)}
              accountColumn
              untaken={cardRead.untaken}
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              onDownload={noop}
              checked={false}
            />
          </Screen>
          <Screen title="Steps: a step opened, with what it holds" steps={wizardSteps} current={2}>
            <StepsStep
              steps={stepItems(card, cardFile.rows, card.account)}
              accountColumn
              defaultOpen={card.steps[0].name}
              untaken={cardRead.untaken}
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              onDownload={noop}
              checked={false}
            />
          </Screen>
          <Screen title="Steps: a step that sets an account of a crypto exchange" steps={wizardSteps} current={2}>
            <StepsStep
              steps={stepItems(cardBothSides, cardFile.rows, card.account)}
              accountColumn
              untaken={cardRead.untaken}
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              onDownload={noop}
              checked={false}
            />
          </Screen>
          <Screen title="Steps: No format, no step yet" steps={wizardSteps} current={2}>
            <StepsStep
              steps={[]}
              accountColumn
              untaken={cardFile.rows}
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              onDownload={noop}
              checked={false}
            />
          </Screen>
          <Screen title="Steps: Next with no step" steps={wizardSteps} current={2}>
            <StepsStep
              steps={[]}
              accountColumn
              untaken={cardFile.rows}
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              onDownload={noop}
              checked
            />
          </Screen>
          <Screen
            title="Steps: Next with a step that maps no account, while the file has none"
            steps={wizardSteps}
            current={2}
          >
            <StepsStep
              steps={stepItems(westbank, westbankFile.rows, undefined)}
              accountColumn
              untaken={applyFormat(westbankFile.rows, westbank, keys).untaken}
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              onDownload={noop}
              checked
              issues={groupIssues(westbank.steps, accountGroups)}
            />
          </Screen>
          <Screen title="Steps: Next with no row in any step" steps={wizardSteps} current={2}>
            <StepsStep
              steps={stepItems(cardNothing, cardFile.rows, card.account)}
              accountColumn
              untaken={cardFile.rows}
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              onDownload={noop}
              checked
              issues={['No step takes a row of the file']}
            />
          </Screen>
          <Screen title="A step: Map, with its own indicator (Filter and Preview open from it)" bare>
            <StepView
              fields={fields}
              rows={cardFile.rows}
              hasFile
              setup={setupOf(card.steps[0], cardFile.rows[0] ?? [])}
              onChange={noop}
              others={[card.steps[1].name]}
              taken={cardRead.steps[0]}
              checkRequired
              mode={modes[0]}
              onBack={noop}
              onDone={noop}
            />
          </Screen>
          <Screen title="A step: Map, with an account of a crypto exchange set for every row" bare>
            <StepView
              fields={fields}
              rows={cardFile.rows}
              hasFile
              setup={setupOf(cardBothSides.steps[2], cardFile.rows[0] ?? [])}
              onChange={noop}
              others={card.steps.map((step) => step.name)}
              taken={applyFormat(cardFile.rows, cardBothSides, keys).steps[2]}
              checkRequired
              mode={modes[0]}
              onBack={noop}
              onDone={noop}
            />
          </Screen>
          <Screen title="Preview: every step and the rows no step takes" steps={wizardSteps} current={3}>
            <div className="flex flex-col gap-6">
              <PreviewDates steps={importSteps(card, cardFile.rows)} />
              <StepPreviews fields={fields} steps={importSteps(card, cardFile.rows)} untaken={cardRead.untaken} />
            </div>
          </Screen>
          <Screen title="Preview: a step that takes no row" steps={wizardSteps} current={3}>
            <div className="flex flex-col gap-6">
              <PreviewDates steps={importSteps(cardNoFees, cardFile.rows)} />
              <StepPreviews
                fields={fields}
                steps={importSteps(cardNoFees, cardFile.rows)}
                untaken={applyFormat(cardFile.rows, cardNoFees, keys).untaken}
              />
            </div>
          </Screen>
          <Screen title="Result: the import runs" steps={wizardSteps} current={4}>
            <RunningStep fileName="northbank-card.csv" rowCount={4} />
          </Screen>
          <Screen title="Result: the counts of every step" steps={wizardSteps} current={4}>
            <ResultStep result={cardResult} steps={cardResult.steps} notSaved={null} />
          </Screen>
          <Screen title="Result: records approved automatically" steps={wizardSteps} current={4}>
            <ResultStep result={withApprovals(cardResult)} steps={cardResult.steps} notSaved={null} />
          </Screen>
          <Screen title="Result: a record could not be approved automatically" steps={wizardSteps} current={4}>
            <ResultStep result={withApprovals(cardResult, 1)} steps={cardResult.steps} notSaved={null} />
          </Screen>
          <Screen title="Result: approved transactions changed by the bank" steps={wizardSteps} current={4}>
            <ResultStep
              result={{
                ...cardResult,
                counts: [
                  { count: 2, noun: 'record', verb: 'changed' },
                  { count: 2, noun: 'approved transaction', verb: 'moved to Pending: changed by the bank' },
                ],
              }}
              steps={cardResult.steps}
              notSaved={null}
            />
          </Screen>
          <Screen title="Result: the approvals undone" steps={wizardSteps} current={4}>
            <ResultStep result={undone(cardResult)} steps={cardResult.steps} notSaved={null} />
          </Screen>
          <Screen title="Result: without a format" steps={wizardSteps} current={4}>
            <ResultStep
              result={cardResult}
              steps={cardResult.steps}
              save={{ name: 'Northbank 2', onNameChange: noop, onSave: noop, onUpdate: noop }}
              notSaved={null}
            />
          </Screen>
          <Screen title="Result: the format was changed, and the save failed" steps={wizardSteps} current={4}>
            <ResultStep
              result={cardResult}
              steps={cardResult.steps}
              save={{
                changed: card.name,
                name: `${card.name} 2`,
                onNameChange: noop,
                onSave: noop,
                onUpdate: noop,
                error: 'A format with this name already exists',
              }}
              notSaved={null}
            />
          </Screen>
          <Screen title="Result: saved" steps={wizardSteps} current={4}>
            <ResultStep
              result={cardResult}
              steps={cardResult.steps}
              save={{
                name: 'Northbank',
                onNameChange: noop,
                onSave: noop,
                onUpdate: noop,
                saved: 'Format "Northbank" saved',
              }}
              notSaved={null}
            />
          </Screen>
          <Screen title="Result: the import could not run" steps={wizardSteps} current={4}>
            <FailedStep message="SQLITE_BUSY: database is locked" />
          </Screen>
        </div>
      </Section>
    </div>
  );
}

/** The format editor: a new format and a stored one, with and without a sample file. */
export function FormatEditorPage() {
  const { formats, save } = useFormats();
  const [chosen, setChosen] = useState(newFormat);
  const [sample, setSample] = useState(noSample);
  const [editorOpen, setEditorOpen] = useState(false);
  const format = formats.find((each) => String(each.id) === chosen);

  return (
    <div className="flex flex-col gap-10">
      <Section title="Format editor" className="flex-col items-start">
        <div className="flex flex-wrap items-end gap-4">
          <Select
            label="Format"
            value={chosen}
            options={[
              { value: newFormat, label: 'New format' },
              ...formats.map((each) => ({ value: String(each.id), label: each.name })),
            ]}
            onChange={setChosen}
          />
          <Select
            label="Sample file"
            value={sample}
            options={[
              { value: noSample, label: 'None' },
              ...scenarios.map(({ key, file }) => ({ value: key, label: file })),
            ]}
            onChange={setSample}
          />
          <Button variant="primary" onClick={() => setEditorOpen(true)}>
            Open editor
          </Button>
        </div>
        <p className="font-caption text-text-muted">
          {`Formats in memory until the page reloads: ${formats.map((each) => each.name).join(', ')}`}
        </p>
        {editorOpen && (
          <FormatEditor
            fields={fields}
            institutions={institutions}
            modes={modes}
            timeZones={timeZones}
            localTimeZone="Europe/Prague"
            oneOf={accountGroups}
            format={format}
            sample={sample === noSample ? undefined : fileOf(sample)}
            onSave={async (edited) => {
              const result = await save(edited, format?.id);
              if (result.ok) setEditorOpen(false);
              return result;
            }}
            onCancel={() => setEditorOpen(false)}
            onDownload={() => Promise.resolve({ ok: true })}
          />
        )}
        <div className="flex flex-wrap items-start gap-6">
          <Screen title="Format: a new format" steps={editorSteps} current={0}>
            <FormatSetupStep
              format={{ kind: 'name', value: '', onChange: noop }}
              institution={{ kind: 'choose', options: institutionOptions(), value: '', onChange: noop }}
              account={accountInput('', undefined)}
              timeZone={timeZoneField('Europe/Prague')}
              onFile={noop}
              onRemoveFile={noop}
              columns={{ text: '', onChange: noop }}
            />
          </Screen>
          <Screen title="Format: a stored format with a sample file" steps={editorSteps} current={0}>
            <FormatSetupStep
              format={{ kind: 'name', value: card.name, onChange: noop }}
              institution={{
                kind: 'choose',
                options: institutionOptions(),
                value: String(card.institution_id),
                onChange: noop,
              }}
              account={accountInput(String(card.institution_id), card.account)}
              timeZone={timeZoneField('UTC')}
              file={formatFile(cardFile)}
              onFile={noop}
              onRemoveFile={noop}
              columns={{ text: '', onChange: noop }}
            />
          </Screen>
          <Screen title="Steps without a sample file: no counts" steps={editorSteps} current={1}>
            <StepsStep
              steps={stepItems(card, undefined, card.account)}
              accountColumn
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              checked={false}
            />
          </Screen>
          <Screen title="Steps with a sample file" steps={editorSteps} current={1}>
            <StepsStep
              steps={stepItems(card, cardFile.rows, card.account)}
              accountColumn
              untaken={cardRead.untaken}
              onEdit={noop}
              onDelete={noop}
              onAdd={noop}
              onDownload={noop}
              checked={false}
            />
          </Screen>
          <Screen title="A step: Filter with typed values, without a sample file" steps={stepViewSteps} current={1}>
            <TypedFilter />
          </Screen>
          <Screen title="Filter: an amount that may include the commission" steps={stepViewSteps} current={1}>
            <CommissionFilter checked={false} />
          </Screen>
          <Screen title="Filter: the commission paid by this account" steps={stepViewSteps} current={1}>
            <CommissionFilter checked />
          </Screen>
          <Screen
            title="Filter: the commission paid by the other side, with a sign that removes the minus"
            steps={stepViewSteps}
            current={1}
          >
            <CommissionFilter checked payer="other-side" sign="absolute" />
          </Screen>
          <Screen title="Filter: this account and a sign that removes the minus" steps={stepViewSteps} current={1}>
            <CommissionFilter checked sign="absolute" />
          </Screen>
          <Screen title="Preview without a sample file" steps={editorSteps} current={2}>
            <EmptyState icon={FileText} text="The preview is available only with a sample file." className="py-16" />
          </Screen>
          <Screen title="Preview with a sample file" steps={editorSteps} current={2}>
            <StepPreviews fields={fields} steps={cardRead.steps} untaken={cardRead.untaken} />
          </Screen>
        </div>
      </Section>
    </div>
  );
}
