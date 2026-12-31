import { describe, expect, it, vi } from 'vitest';
import { Landmark, Undo2 } from 'lucide-react';
import { cleanup, render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import type { StoredFormat } from '../../../src/csv';
import { Select } from '../../../src/components/base';
import { StatementWizard } from '../../../src/components/data';
import { shown } from '../wait';
import type { StatementOutcome, StatementWizardProps, WizardField } from '../../../src/components/data';

const fields: WizardField[] = [
  { key: 'bank', label: 'Institution', required: true, handOnly: true, institution: true },
  { key: 'acct', label: 'Account', required: false, handOnly: true, account: true },
  { key: 'acct_no', label: 'Account Number', required: false },
  { key: 'day', label: 'Date', required: true },
  { key: 'sum', label: 'Amount', required: true, amount: true },
  { key: 'ccy', label: 'Currency', required: false, currency: true },
  { key: 'kind', label: 'Kind', required: false },
  { key: 'memo', label: 'Description', required: false },
];

const institutions = [
  { id: 7, name: 'Northbank', icon: Landmark },
  { id: 8, name: 'Southbank', icon: Landmark },
];

const cardCsv = [
  'Date,Kind,Amount (EUR),Description',
  '2026-03-01,Card,-12.50,Grocer',
  '2026-03-02,Fee,-1.00,Card fee',
  '2026-03-03,Card,-40.00,Fuel',
  '2026-03-04,Total,-53.50,',
  '2026-03-05,Transfer,100.00,From savings',
].join('\n');

const cardFormat: StoredFormat = {
  id: 1,
  name: 'Northbank card',
  institution_id: 7,
  header: ['Date', 'Kind', 'Amount (EUR)', 'Description'],
  steps: [
    {
      name: 'Operations',
      filters: [{ column: 'Kind', condition: 'one-of', values: ['Card'] }],
      columns: { Date: 'day', 'Amount (EUR)': 'sum', Description: 'memo' },
      fixed: { kind: 'Purchase' },
      sign: 'as-is',
    },
    {
      name: 'Fees',
      filters: [{ column: 'Kind', condition: 'one-of', values: ['Fee'] }],
      columns: { Date: 'day', 'Amount (EUR)': 'sum' },
      fixed: {},
      sign: 'as-is',
    },
  ],
  last_used_at: 100,
};

const zonesAsTimeZonesChoicesAnswersUtcFirstThenByCountryAndCity: StatementWizardProps['timeZones'] = [
  { name: 'UTC', country: null, region: null, city: 'UTC', offsets: ['+00:00'] },
  { name: 'Europe/Prague', country: 'Czechia', region: 'Europe', city: 'Prague', offsets: ['+01:00', '+02:00'] },
  { name: 'Europe/Kyiv', country: 'Ukraine', region: 'Europe', city: 'Kyiv', offsets: ['+02:00', '+03:00'] },
  { name: 'Asia/Dubai', country: 'United Arab Emirates', region: 'Asia', city: 'Dubai', offsets: ['+04:00'] },
  {
    name: 'America/New_York',
    country: 'United States',
    region: 'America',
    city: 'New York',
    offsets: ['-05:00', '-04:00'],
  },
];

const outcome = (steps: StatementOutcome['steps'] = []): StatementOutcome => ({
  imported: steps.reduce((sum, step) => sum + step.imported, 0),
  duplicates: steps.reduce((sum, step) => sum + step.duplicates, 0),
  duplicateRows: [],
  failed: steps.reduce((sum, step) => sum + step.failed, 0),
  failedRows: [],
  steps,
});

function wizard(props: Partial<StatementWizardProps> = {}) {
  return (
    <StatementWizard
      fields={fields}
      formats={[cardFormat]}
      institutions={institutions}
      timeZones={zonesAsTimeZonesChoicesAnswersUtcFirstThenByCountryAndCity}
      localTimeZone="Europe/Kyiv"
      onImport={vi.fn(() => Promise.resolve(outcome()))}
      onSaveFormat={vi.fn(() => Promise.resolve({ ok: true as const }))}
      onDownload={vi.fn(() => Promise.resolve({ ok: true as const }))}
      onClose={vi.fn()}
      {...props}
    />
  );
}

const csvFile = (text: string, name = 'statement.csv') => new File([text], name, { type: 'text/csv' });

async function opened(text = cardCsv, props: Partial<StatementWizardProps> = {}) {
  const screen = await render(wizard(props));
  const dialog = screen.getByRole('dialog', { name: 'Import Statement' });
  await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(text));
  await expect.element(dialog.getByRole('combobox', { name: 'Format' })).toBeVisible();
  return dialog;
}

async function atSteps(text = cardCsv, props: Partial<StatementWizardProps> = {}) {
  const dialog = await opened(text, props);
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
  return dialog;
}

const nameRowsAndRowsTakenByOtherStepsOfEachStep = (dialog: Locator) =>
  [...dialog.element().querySelectorAll('table[aria-label="Steps"] tbody tr')].map((row) =>
    [...row.querySelectorAll('td:not([data-column="account"]):not([data-column="toggle"])')]
      .slice(0, 3)
      .map((cell) => cell.textContent),
  );

const unmatched = (dialog: Locator) => dialog.getByRole('region', { name: 'Unmatched Rows Preview (first 5 rows)' });

const lineButton = (dialog: Locator, line: string, button: string) =>
  dialog
    .getByRole('table', { name: 'Steps' })
    .getByRole('row')
    .filter({ hasText: line })
    .getByRole('button', { name: button });

const indicator = (dialog: Locator) =>
  [...dialog.element().querySelectorAll('[aria-label="Import steps"] li')].map((step) => ({
    name: step.textContent?.replace(/^\d/, ''),
    current: step.getAttribute('aria-current') === 'step',
  }));

async function choose(dialog: Locator, dropdown: string, option: string) {
  await dialog.getByRole('combobox', { name: dropdown }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

describe('StatementWizard: the notice of the first step', () => {
  it('shows the notice it is given on the first step, as the demo gives it', async () => {
    const screen = await render(wizard({ notice: 'This goes into the demo data, which Remove Demo deletes.' }));
    const dialog = screen.getByRole('dialog', { name: 'Import Statement' });

    await expect.element(dialog.getByText('This goes into the demo data, which Remove Demo deletes.')).toBeVisible();
  });

  it('shows no notice without one', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import Statement' });

    await expect.element(dialog.getByLabelText('CSV file')).toBeInTheDocument();
    expect(dialog.getByRole('status').query()).toBeNull();
  });
});

describe('StatementWizard: Steps', () => {
  it('a file one format fits opens on Format with the format named and its institution; Steps has the rows of every step', async () => {
    const dialog = await opened();
    await expect.element(dialog.getByRole('combobox', { name: 'Format' })).toHaveTextContent('Northbank card');
    await expect.element(dialog.getByText('Northbank', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)).toEqual([
      ['Operations', '2', '—'],
      ['Fees', '1', '—'],
    ]);
  });

  it('Format, Institution, and Account sit in one framed block: Format with its found badge and the institution share a row, Account is under them', async () => {
    await page.viewport(1024, 768);
    const dialog = await opened();
    const block = dialog.getByRole('group', { name: 'Format and account' });
    await expect.element(block).toBeVisible();
    expect(getComputedStyle(block.element()).borderTopWidth).toBe('1px');
    const badge = block.getByText('found', { exact: true });
    await expect.element(badge).toBeVisible();
    const label = block.getByText('Format', { exact: true }).element().getBoundingClientRect();
    const format = block.getByRole('combobox', { name: 'Format' }).element().getBoundingClientRect();
    const institution = block.getByText('Northbank', { exact: true }).element();
    const account = block.getByRole('textbox', { name: 'Account' }).element().getBoundingClientRect();
    const badgeAfterTheLabelAboveTheDropdown = badge.element().getBoundingClientRect();
    expect(badgeAfterTheLabelAboveTheDropdown.left).toBeGreaterThan(label.right);
    expect(badgeAfterTheLabelAboveTheDropdown.bottom).toBeLessThanOrEqual(format.top + 1);
    const institutionAsBoldLabelSizedTextAfterItsIconRightOfTheRow = institution;
    expect(institutionAsBoldLabelSizedTextAfterItsIconRightOfTheRow.tagName).not.toBe('INPUT');
    expect(Number(getComputedStyle(institution).fontWeight)).toBeGreaterThanOrEqual(500);
    expect(getComputedStyle(institution).fontSize).toBe('14px');
    expect(institution.parentElement?.querySelector('.lucide-landmark')).not.toBeNull();
    expect(Math.abs(institution.getBoundingClientRect().right - account.right)).toBeLessThan(2);
    expect(Math.abs(format.width - account.width / 2)).toBeLessThan(16);
    expect(account.top).toBeGreaterThan(format.bottom);
  });

  it('Account offers From the rows first, chosen at the start as an option, and it imports with no account of the file', async () => {
    const accountField: WizardField = {
      ...fields[1],
      control: {
        start: '',
        render: ({ value, onChange, none }) => (
          <Select
            label="Account"
            value={typeof value === 'string' && value !== '' ? value : none ? '-' : undefined}
            options={[...(none ? [{ value: '-', label: none }] : []), { value: 'Black', label: 'Black' }]}
            onChange={(chosen) => onChange(chosen === '-' ? '' : chosen)}
          />
        ),
        text: (value) => (typeof value === 'string' ? value : ''),
      },
    };
    const onImport = vi.fn(() => Promise.resolve(outcome()));
    const dialog = await opened(cardCsv, {
      fields: fields.map((field) => (field.account ? accountField : field)),
      onImport,
    });
    const account = dialog.getByRole('combobox', { name: 'Account' });
    await expect.element(account).toHaveTextContent('From the rows');
    expect(account.element().hasAttribute('data-placeholder')).toBe(false);
    await account.click();
    expect(
      page
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['From the rows', 'Black']);
    await page.getByRole('option', { name: 'Black' }).click();
    await choose(dialog, 'Account', 'From the rows');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect((onImport.mock.calls[0] as unknown[])[1]).not.toHaveProperty('account');
  });

  it('a muted hint under Account says which rows take the account of the file', async () => {
    const dialog = await opened();
    const hint = dialog.getByText('Used for rows that get no account from their step');
    await expect.element(hint).toBeVisible();
    const account = dialog.getByRole('textbox', { name: 'Account' }).element().getBoundingClientRect();
    expect(hint.element().getBoundingClientRect().top).toBeGreaterThan(account.bottom);
    expect(getComputedStyle(hint.element()).fontSize).toBe('12px');
  });

  it('the step indicator reads Upload, Format, Steps, Preview, Result', async () => {
    const dialog = await opened();
    expect(indicator(dialog)).toEqual([
      { name: 'Upload', current: false },
      { name: 'Format', current: true },
      { name: 'Steps', current: false },
      { name: 'Preview', current: false },
      { name: 'Result', current: false },
    ]);
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Steps');
  });

  it('another Separator or Encoding finds again the formats that fit the file', async () => {
    const pipedWithCommasInAmountsThatCommaFirstReadsAsTwoColumnsNoFormatHas = [
      'Date|Kind|Amount, EUR|Text',
      '2026-03-01|Card|-12,50|Grocer',
      '2026-03-02|Card|-1,00|Fee',
    ].join('\n');
    const pipeFormat: StoredFormat = {
      ...cardFormat,
      id: 5,
      name: 'Piped card',
      header: ['Date', 'Kind', 'Amount, EUR', 'Text'],
      steps: [{ ...cardFormat.steps[0], columns: { Date: 'day', 'Amount, EUR': 'sum' }, filters: [] }],
    };
    const dialog = await opened(pipedWithCommasInAmountsThatCommaFirstReadsAsTwoColumnsNoFormatHas, {
      formats: [pipeFormat],
    });
    await expect.element(dialog.getByRole('combobox', { name: 'Format' })).toHaveTextContent('No format');
    await choose(dialog, 'Separator', 'Pipe |');
    await dialog.getByRole('combobox', { name: 'Format' }).click();
    await expect.element(page.getByRole('option', { name: 'Piped card' })).toBeVisible();
  });

  it('a file picked on Format that cannot be read says why there, and Back to Upload clears it', async () => {
    const dialog = await opened();
    await userEvent.upload(dialog.getByLabelText('File', { exact: true }), csvFile('', 'nothing.csv'));
    await expect.element(dialog.getByText('The file is empty.')).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'File: statement.csv' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();
    await expect.element(dialog.getByText('The file is empty.')).not.toBeInTheDocument();
  });

  it('Format shows the settings of the file and a preview of its table', async () => {
    const dialog = await opened();
    await expect.element(dialog.getByRole('button', { name: 'File: statement.csv' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Remove file' })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('combobox', { name: 'Separator' })).toHaveTextContent('Comma ,');
    await expect.element(dialog.getByRole('combobox', { name: 'Encoding' })).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Header row' })).toBeVisible();
    const preview = dialog.getByRole('region', { name: 'Preview (first 5 rows)' });
    await expect.element(preview.getByRole('cell', { name: 'Grocer' })).toBeVisible();
    expect(preview.element().querySelectorAll('tbody tr')).toHaveLength(5);
  });

  it('Back keeps what was set on every step, Upload included', async () => {
    const dialog = await atSteps();
    await lineButton(dialog, 'Fees', 'Delete').click();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Format' })).toHaveTextContent('Northbank card');
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)).toEqual([['Operations', '2', '—']]);
  });

  it('a file two formats fit offers both, the one used last chosen', async () => {
    const older: StoredFormat = { ...cardFormat, id: 2, name: 'Northbank card 2025', last_used_at: 50 };
    const dialog = await opened(cardCsv, { formats: [older, cardFormat] });
    await expect.element(dialog.getByRole('combobox', { name: 'Format' })).toHaveTextContent('Northbank card');
    await dialog.getByRole('combobox', { name: 'Format' }).click();
    expect(
      page
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Northbank card', 'Northbank card 2025', 'No format']);
  });

  it('choosing another format shows its steps and counts', async () => {
    const older: StoredFormat = {
      ...cardFormat,
      id: 2,
      name: 'Northbank card 2025',
      steps: [{ ...cardFormat.steps[0], name: 'All', filters: [] }],
      last_used_at: 50,
    };
    const dialog = await opened(cardCsv, { formats: [older, cardFormat] });
    await choose(dialog, 'Format', 'Northbank card 2025');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('cell', { name: 'All', exact: true })).toBeVisible();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)[0]).toEqual(['All', '5', '—']);
  });

  it('Steps shows the rows each step takes, how many of them another step takes too, and how many no step takes', async () => {
    const everything = { ...cardFormat.steps[1], name: 'Everything', filters: [] };
    const dialog = await atSteps(cardCsv, { formats: [{ ...cardFormat, steps: [cardFormat.steps[0], everything] }] });
    await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
    await expect.element(unmatched(dialog)).not.toBeInTheDocument();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)).toEqual([
      ['Operations', '2', '2'],
      ['Everything', '5', '2'],
    ]);
    await expect.element(dialog.getByRole('table', { name: 'Steps' }).getByText('In other steps')).toBeVisible();
  });

  it('Edit and Delete of a step are icon buttons', async () => {
    const dialog = await atSteps();
    await expect.element(lineButton(dialog, 'Fees', 'Edit')).toBeVisible();
    expect(lineButton(dialog, 'Fees', 'Edit').element().textContent).toBe('');
    expect(lineButton(dialog, 'Fees', 'Delete').element().textContent).toBe('');
  });

  it('Steps always shows the rows no step takes in Unmatched Rows Preview, with their total and Download by its heading', async () => {
    const dialog = await atSteps();
    const section = unmatched(dialog);
    await expect.element(section.getByRole('heading', { name: 'Unmatched Rows Preview (first 5 rows)' })).toBeVisible();
    await expect.element(section.getByRole('cell', { name: 'Total' })).toBeVisible();
    await expect.element(section.getByRole('cell', { name: 'From savings' })).toBeVisible();
    await expect.element(section.getByText('2 rows are not taken by any step')).toBeVisible();
    const heading = section.getByRole('heading').element().getBoundingClientRect();
    const download = section.getByRole('button', { name: 'Download' }).element().getBoundingClientRect();
    expect(download.left).toBeGreaterThan(heading.right);
    expect(download.top).toBeLessThan(heading.bottom);
    await expect.element(dialog.getByText(/^Not taken by any step/)).not.toBeInTheDocument();
  });

  it('Download of the rows no step takes gives them with the header', async () => {
    const onDownload = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await atSteps(cardCsv, { onDownload });
    await dialog.getByRole('button', { name: 'Download' }).click();
    expect(onDownload).toHaveBeenCalledWith('unmatched', [
      ['Date', 'Kind', 'Amount (EUR)', 'Description'],
      ['2026-03-04', 'Total', '-53.50', ''],
      ['2026-03-05', 'Transfer', '100.00', 'From savings'],
    ]);
  });

  it('Next with no step stays on Steps with a message while the file has rows', async () => {
    const dialog = await opened();
    await choose(dialog, 'Format', 'No format');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('status')).toHaveTextContent('Add at least one step');
    await expect.element(dialog.getByRole('table', { name: 'Steps' }).getByText('No steps yet')).toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Add at least one step');
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Steps');
  });
});

const periodFields = [
  { key: 'from', label: 'Statement From' },
  { key: 'to', label: 'Statement To' },
];

const headerOnly = 'Date,Kind,Amount (EUR),Description';

describe('StatementWizard: a statement without transactions', () => {
  const emptyProps = (props: Partial<StatementWizardProps> = {}) => ({
    oneOf: [{ name: 'account', fields: ['acct', 'acct_no'] }],
    confirmFields: periodFields,
    confirmValues: vi.fn(() => Promise.resolve({})),
    ...props,
  });

  const fillPeriod = async (dialog: Locator) => {
    await dialog.getByRole('textbox', { name: 'Statement From' }).fill('2026-04-01');
    await dialog.getByRole('textbox', { name: 'Statement To' }).fill('2026-04-30');
  };

  it('a file with only a header goes on to Preview, which asks the account and the period before the import', async () => {
    const onImport = vi.fn(() => Promise.resolve(outcome()));
    const dialog = await atSteps(headerOnly, emptyProps({ onImport }));
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('status').filter({ hasText: 'The file has no transactions.' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Import' }).click();
    const alert = dialog.getByRole('alert');
    await expect.element(alert).toBeVisible();
    expect([...alert.element().querySelectorAll('p')].map((each) => each.textContent)).toEqual([
      'Account is required',
      'Statement From is required',
      'Statement To is required',
    ]);
    expect(onImport).not.toHaveBeenCalled();

    await dialog.getByRole('textbox', { name: 'Account' }).fill('Black');
    await fillPeriod(dialog);
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    const [steps, more] = onImport.mock.calls[0] as unknown as Parameters<StatementWizardProps['onImport']>;
    expect(steps.map((step) => step.rows.length)).toEqual([1, 1]);
    expect(more).toMatchObject({
      institutionId: 7,
      account: 'Black',
      values: { from: '2026-04-01', to: '2026-04-30' },
    });
  });

  it('a file whose rows no step takes goes on to Preview, which says so and shows the rows', async () => {
    const totals = [headerOnly, '2026-04-30,Total,0.00,'].join('\n');
    const dialog = await atSteps(totals, emptyProps());
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect
      .element(dialog.getByRole('status').filter({ hasText: 'No step takes a row of the file.' }))
      .toBeVisible();
    await expect.element(unmatched(dialog)).toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Statement From' })).toHaveValue('');
  });

  it('the account the format names is filled, whether for the file or in a step', async () => {
    const ofFile = await atSteps(headerOnly, emptyProps({ formats: [{ ...cardFormat, account: 'White' }] }));
    await ofFile.getByRole('button', { name: 'Next' }).click();
    await expect.element(ofFile.getByRole('textbox', { name: 'Account' })).toHaveValue('White');
    await cleanup();

    const steps = cardFormat.steps.map((step) => ({ ...step, fixed: { ...step.fixed, acct: 'Black' } }));
    const ofSteps = await atSteps(headerOnly, emptyProps({ formats: [{ ...cardFormat, steps }] }));
    await ofSteps.getByRole('button', { name: 'Next' }).click();
    await expect.element(ofSteps.getByRole('textbox', { name: 'Account' })).toHaveValue('Black');
  });

  it('steps that name different accounts leave the account to the user', async () => {
    const steps = cardFormat.steps.map((step, index) => ({
      ...step,
      fixed: { ...step.fixed, acct: ['Black', 'White'][index] },
    }));
    const dialog = await atSteps(headerOnly, emptyProps({ formats: [{ ...cardFormat, steps }] }));
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Account' })).toHaveValue('');
  });

  it('a file with only a header that no format fits needs no step', async () => {
    const onImport = vi.fn(() => Promise.resolve(outcome()));
    const dialog = await opened('No transactions in the period', emptyProps({ onImport }));
    await choose(dialog, 'Institution', 'Southbank');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
    await expect.element(dialog.getByText('Add at least one step')).not.toBeInTheDocument();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('textbox', { name: 'Account' }).fill('Black');
    await fillPeriod(dialog);
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    const [steps, more] = onImport.mock.calls[0] as unknown as Parameters<StatementWizardProps['onImport']>;
    expect([steps, more.institutionId]).toEqual([[], 8]);
  });

  it('Header row names the last row of the file when a format finds its header there', async () => {
    const dialog = await opened(['Account,123,,', headerOnly].join('\n'), emptyProps());
    await expect
      .element(dialog.getByRole('combobox', { name: 'Header row' }))
      .toHaveTextContent('2: Date, Kind, Amount (EUR), Description');
  });

  it('a file with transactions asks no account and shows no warning on Preview', async () => {
    const dialog = await atSteps(cardCsv, { confirmFields: periodFields });
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Statement From' })).toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Account' })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('status')).not.toBeInTheDocument();
  });
});

describe('StatementWizard: editing the steps of an import', () => {
  it('Edit opens Map of that step with its name, its columns, and its values set by hand', async () => {
    const dialog = await atSteps();
    await lineButton(dialog, 'Operations', 'Edit').click();
    await expect.element(dialog.getByRole('textbox', { name: 'Step name' })).toHaveValue('Operations');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Date' })).toHaveTextContent('Date');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Amount' })).toHaveTextContent('Amount (EUR)');
    await expect
      .element(dialog.getByRole('combobox', { name: 'Column for Description' }))
      .toHaveTextContent('Description');
    await expect.element(dialog.getByRole('textbox', { name: 'Value for Kind' })).toHaveValue('Purchase');
    const institutionSetOnFormatNotInMap = dialog.getByRole('combobox', { name: 'Column for Institution' });
    await expect.element(institutionSetOnFormatNotInMap).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('combobox', { name: 'Separator' })).not.toBeInTheDocument();
  });

  it('Done on Preview of a step returns to Steps with the new count of the step', async () => {
    const dialog = await atSteps();
    await lineButton(dialog, 'Operations', 'Edit').click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('2 of 5 rows will be imported')).toBeVisible();
    await dialog.getByRole('button', { name: 'Remove filter' }).click();
    await expect.element(dialog.getByText('5 of 5 rows will be imported')).toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)[0]).toEqual(['Operations', '5', '1']);
  });

  it('a step opens in the step view of the format editor, with Map, Filter, and Preview in the indicator', async () => {
    const dialog = await atSteps();
    await lineButton(dialog, 'Operations', 'Edit').click();
    expect(indicator(dialog)).toEqual([
      { name: 'Map', current: true },
      { name: 'Filter', current: false },
      { name: 'Preview', current: false },
    ]);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Preview');
    await expect.element(dialog.getByRole('cell', { name: 'Grocer' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
    expect(indicator(dialog).map((step) => step.name)).toEqual(['Upload', 'Format', 'Steps', 'Preview', 'Result']);
  });

  it('Back from Map of a step returns to Steps and keeps nothing of the edit', async () => {
    const dialog = await atSteps();
    await lineButton(dialog, 'Operations', 'Edit').click();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('Purchases');
    await choose(dialog, 'Column for Description', 'Do not import');
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)[0]).toEqual(['Operations', '2', '—']);
    await lineButton(dialog, 'Operations', 'Edit').click();
    await expect
      .element(dialog.getByRole('combobox', { name: 'Column for Description' }))
      .toHaveTextContent('Description');
  });

  it('Add step opens Map with the name Transactions, which can be changed there', async () => {
    const dialog = await atSteps();
    await dialog.getByRole('button', { name: 'Add step' }).click();
    const name = dialog.getByRole('textbox', { name: 'Step name' });
    await expect.element(name).toHaveValue('Transactions');
    await expect.element(name).toHaveAttribute('placeholder', 'Enter step name');
    await choose(dialog, 'Column for Amount', 'Amount (EUR)');
    await name.fill('');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Name is required')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('fees');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('A step with this name already exists')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('Transfers');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)[2]).toEqual(['Transfers', '5', '3']);
  });

  it('Add step maps the columns whose header is the name or an alias of a field, as the import wizard does', async () => {
    const aliased = fields.map((field) => (field.key === 'sum' ? { ...field, aliases: ['Amount (EUR)'] } : field));
    const dialog = await atSteps(cardCsv, { fields: aliased });
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Date' })).toHaveTextContent('Date');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Amount' })).toHaveTextContent('Amount (EUR)');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Kind' })).toHaveTextContent('Kind');
    await expect
      .element(dialog.getByRole('combobox', { name: 'Column for Description' }))
      .toHaveTextContent('Description');
    await expect
      .element(dialog.getByRole('combobox', { name: 'Column for Account Number' }))
      .toHaveTextContent('Do not import');
  });

  it('Delete removes a step, and its rows count as not taken', async () => {
    const dialog = await atSteps();
    await lineButton(dialog, 'Fees', 'Delete').click();
    await expect.element(dialog.getByRole('cell', { name: 'Fees' })).not.toBeInTheDocument();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)).toEqual([['Operations', '2', '—']]);
    await expect.element(unmatched(dialog).getByText('3 rows are not taken by any step')).toBeVisible();
  });

  it('a step is renamed on its Map', async () => {
    const dialog = await atSteps();
    await lineButton(dialog, 'Operations', 'Edit').click();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill(' ');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Name is required')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('Purchases');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)[0]).toEqual(['Purchases', '2', '—']);
  });

  it('the account of a step is set in Map by Set a value', async () => {
    const dialog = await atSteps();
    await lineButton(dialog, 'Fees', 'Edit').click();
    await choose(dialog, 'Column for Account', 'Set a value');
    await dialog.getByRole('textbox', { name: 'Value for Account' }).fill('Black');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await lineButton(dialog, 'Fees', 'Edit').click();
    await expect.element(dialog.getByRole('textbox', { name: 'Value for Account' })).toHaveValue('Black');
  });

  it('the account control of a step gets the institution of the format, and keeps the stored account', async () => {
    const accountsByInstitutionId: Record<string, string[]> = { '7': ['Black', 'White'] };
    const ofInstitution = (values: Record<string, unknown>) => accountsByInstitutionId[String(values.bank)] ?? [];
    const withControl = fields.map((field) =>
      field.key === 'acct'
        ? {
            ...field,
            control: {
              start: '',
              render: ({
                value,
                onChange,
                values,
              }: {
                value: unknown;
                onChange: (next: unknown) => void;
                values: Record<string, unknown>;
              }) => (
                <Select
                  label="Account"
                  value={ofInstitution(values).includes(String(value)) ? String(value) : undefined}
                  placeholder="Select account..."
                  options={ofInstitution(values).map((name) => ({ value: name, label: name }))}
                  onChange={onChange}
                />
              ),
              text: (value: unknown, values: Record<string, unknown>) =>
                ofInstitution(values).includes(String(value)) ? String(value) : '',
            },
          }
        : field,
    );
    const stored = {
      ...cardFormat,
      steps: [cardFormat.steps[0], { ...cardFormat.steps[1], fixed: { acct: 'Black' } }],
    };
    const onImport = vi.fn(() => Promise.resolve(outcome()));
    const dialog = await atSteps(cardCsv, { fields: withControl, formats: [stored], onImport });
    await lineButton(dialog, 'Fees', 'Edit').click();
    const control = dialog.getByRole('group', { name: 'Value for Account' }).getByRole('combobox', { name: 'Account' });
    await expect.element(control).toHaveTextContent('Black');
    const anotherChangeOnMap = () => choose(dialog, 'Column for Description', 'Description');
    await anotherChangeOnMap();
    await expect.element(control).toHaveTextContent('Black');
    await control.click();
    expect(
      page
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Black', 'White']);
    await page.getByRole('option', { name: 'White' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await lineButton(dialog, 'Fees', 'Edit').click();
    await expect.element(control).toHaveTextContent('White');
  });
});

const southbankCsvNoFormatFits = ['Booked,Value,Text', '01.03.2026,-20.00,Bakery', '02.03.2026,500.00,Salary'].join(
  '\n',
);

async function southSteps(dialog: Locator) {
  await choose(dialog, 'Institution', 'Southbank');
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
}

async function addSouthStep(dialog: Locator) {
  await dialog.getByRole('button', { name: 'Add step' }).click();
  await dialog.getByRole('textbox', { name: 'Step name' }).fill('Operations');
  await choose(dialog, 'Column for Date', 'Booked');
  await choose(dialog, 'Column for Amount', 'Value');
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect.element(dialog.getByRole('button', { name: 'Add filter' })).toBeVisible();
}

async function finishStep(dialog: Locator) {
  await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
}

async function confirmSouth(dialog: Locator) {
  await southSteps(dialog);
  await addSouthStep(dialog);
  await finishStep(dialog);
  await dialog.getByRole('button', { name: 'Next' }).click();
}

describe('StatementWizard: without a format', () => {
  it('a file no format fits opens on Format with No format and the institution to choose', async () => {
    const dialog = await opened(southbankCsvNoFormatFits);
    await expect.element(dialog.getByRole('combobox', { name: 'Format' })).toHaveTextContent('No format');
    await expect.element(dialog.getByText('found', { exact: true })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('combobox', { name: 'Institution' })).toBeVisible();
    await dialog.getByRole('combobox', { name: 'Institution' }).click();
    expect(page.getByRole('option', { name: 'Southbank' }).element().querySelector('.lucide-landmark')).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Institution is required')).toBeVisible();
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Format');
  });

  it('No format starts with no step and a warning to add one', async () => {
    const dialog = await opened();
    await choose(dialog, 'Format', 'No format');
    await expect.element(dialog.getByRole('combobox', { name: 'Institution' })).toHaveTextContent('Northbank');
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)).toEqual([['No steps yet']]);
    await expect.element(dialog.getByRole('status')).toHaveTextContent('Add at least one step');
  });

  it('choosing a format again on Format brings back its steps', async () => {
    const dialog = await opened();
    await choose(dialog, 'Format', 'No format');
    await choose(dialog, 'Format', 'Northbank card');
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog).map(([name]) => name)).toEqual(['Operations', 'Fees']);
  });

  it('the settings of Format read the file again, and the steps keep their columns by name', async () => {
    const dialog = await opened(southbankCsvNoFormatFits.replace(/,/g, ';'));
    await expect.element(dialog.getByRole('combobox', { name: 'Separator' })).toHaveTextContent('Semicolon ;');
    await choose(dialog, 'Separator', 'Comma ,');
    await expect.element(dialog.getByRole('cell', { name: 'Booked;Value;Text' })).toBeVisible();
    await choose(dialog, 'Separator', 'Semicolon ;');
    await expect.element(dialog.getByRole('cell', { name: 'Bakery' })).toBeVisible();
  });

  it('the import of a file without a format sends the steps set on Steps', async () => {
    const onImport = vi.fn(() => Promise.resolve(outcome()));
    const dialog = await opened(southbankCsvNoFormatFits, { onImport });
    await confirmSouth(dialog);
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport).toHaveBeenCalledWith(
      [
        {
          name: 'Operations',
          rows: [
            ['Booked', 'Value', 'Text', 'bank'],
            ['01.03.2026', '-20.00', 'Bakery', '8'],
            ['02.03.2026', '500.00', 'Salary', '8'],
          ],
          columns: { Booked: 'day', Value: 'sum', bank: 'bank' },
          positions: [1, 2],
        },
      ],
      {
        fileName: 'statement.csv',
        institutionId: 8,
        rows: southbankCsvNoFormatFits.split('\n').map((line) => line.split(',')),
        values: {},
        timeZone: 'Europe/Kyiv',
        rowOrder: 'auto',
      },
    );
  });
});

const oneImported = [{ name: 'Operations', imported: 1, updated: 0, changed: 0, duplicates: 0, failed: 0 }];

async function importedSouth(props: Partial<StatementWizardProps> = {}) {
  const dialog = await opened(southbankCsvNoFormatFits, {
    onImport: vi.fn(() => Promise.resolve(outcome(oneImported))),
    ...props,
  });
  await confirmSouth(dialog);
  await dialog.getByRole('button', { name: 'Import' }).click();
  await shown(dialog.getByText('Import Successful!'));
  return dialog;
}

async function importedCard(changedSoFeesTakesEveryRow: boolean, props: Partial<StatementWizardProps> = {}) {
  const dialog = await atSteps(cardCsv, { onImport: vi.fn(() => Promise.resolve(outcome(oneImported))), ...props });
  if (changedSoFeesTakesEveryRow) {
    await lineButton(dialog, 'Fees', 'Edit').click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Remove filter' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
  }
  await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByRole('button', { name: 'Import' }).click();
  await shown(dialog.getByText('Import Successful!'));
  return dialog;
}

describe('StatementWizard: Preview and Result', () => {
  it('while the import runs, X is disabled and Esc does not close the wizard', async () => {
    let finish: (result: StatementOutcome) => void = () => undefined;
    const onImport = vi.fn(() => new Promise<StatementOutcome>((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    const dialog = await atSteps(cardCsv, { onImport, onClose });
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.element(dialog.getByText('Importing data...')).toBeVisible();

    await expect.element(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    finish(outcome(oneImported));
    await shown(dialog.getByText('Import Successful!'));
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('Preview shows the rows of every step under its name', async () => {
    const dialog = await atSteps();
    await dialog.getByRole('button', { name: 'Next' }).click();
    const operations = dialog.getByRole('region', { name: 'Operations' });
    await expect.element(operations.getByRole('heading', { name: 'Operations Preview (first 5 rows)' })).toBeVisible();
    await expect.element(operations.getByRole('cell', { name: 'Grocer' })).toBeVisible();
    await expect.element(operations.getByRole('cell', { name: 'Fuel' })).toBeVisible();
    const fees = dialog.getByRole('region', { name: 'Fees' });
    await expect.element(fees.getByRole('cell', { name: '-1.00' })).toBeVisible();
    await expect.element(fees.getByRole('cell', { name: 'Grocer' })).not.toBeInTheDocument();
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Preview');
  });

  it('Preview heads each step with its preview and counts the rows it imports', async () => {
    const dialog = await atSteps();
    await dialog.getByRole('button', { name: 'Next' }).click();
    const operations = dialog.getByRole('region', { name: 'Operations' });
    await expect.element(operations.getByRole('heading', { name: 'Operations Preview (first 5 rows)' })).toBeVisible();
    await expect.element(operations.getByText('2 rows to import')).toBeVisible();
    await expect.element(dialog.getByRole('region', { name: 'Fees' }).getByText('1 row to import')).toBeVisible();
    await expect.element(dialog.getByText('Data Preview (first 5 rows)')).not.toBeInTheDocument();
    await expect.element(dialog.getByText(/rows will be imported/)).not.toBeInTheDocument();
  });

  it('a cell of a dash alone is a blank value among the choices of a filter, and (blank) takes it', async () => {
    const dashes = ['Booked,Value,Text', '01.03.2026,-20.00,Bakery', '02.03.2026,500.00,-', '03.03.2026,7.00,'].join(
      '\n',
    );
    const dialog = await opened(dashes);
    await southSteps(dialog);
    await addSouthStep(dialog);
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    await dialog.getByRole('combobox', { name: 'Column' }).click();
    await page.getByRole('option', { name: 'Text', exact: true }).click();
    await dialog.getByRole('button', { name: 'Choose values' }).click();
    expect(
      page
        .getByRole('menuitemcheckbox')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Select all', 'Bakery', '(blank)']);
    await page.getByRole('menuitemcheckbox', { name: '(blank)' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog.getByText('2 of 3 rows will be imported')).toBeVisible();
  });

  it('Preview of a file without a format previews the rows its steps leave out, with every column', async () => {
    const dialog = await opened(southbankCsvNoFormatFits);
    await southSteps(dialog);
    await addSouthStep(dialog);
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    await dialog.getByRole('combobox', { name: 'Column' }).click();
    await page.getByRole('option', { name: 'Text', exact: true }).click();
    await dialog.getByRole('button', { name: 'Choose values' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Bakery' }).click();
    await userEvent.keyboard('{Escape}');
    await finishStep(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('1 row to import')).toBeVisible();
    const left = unmatched(dialog);
    await expect.element(left.getByText('1 row is not taken by any step')).toBeVisible();
    await expect.element(left.getByText('Text', { exact: true })).toBeVisible();
    await expect.element(left.getByRole('cell', { name: 'Salary' })).toBeVisible();
  });

  it('Preview shows the rows no step takes with every column of the file, after the steps', async () => {
    let dialog = await atSteps();
    await dialog.getByRole('button', { name: 'Next' }).click();
    const untakenRows = unmatched(dialog);
    await expect.element(untakenRows.getByText('2 rows are not taken by any step')).toBeVisible();
    await expect.element(untakenRows.getByRole('button', { name: 'Download' })).not.toBeInTheDocument();
    await expect.element(untakenRows.getByText('Kind', { exact: true })).toBeVisible();
    await expect.element(untakenRows.getByRole('cell', { name: 'Transfer' })).toBeVisible();
    await expect.element(untakenRows.getByRole('cell', { name: 'From savings' })).toBeVisible();
    const sections = [...dialog.element().querySelectorAll('section')].map((section) =>
      section.getAttribute('aria-label'),
    );
    expect(sections).toEqual(['Operations', 'Fees', 'Unmatched Rows Preview (first 5 rows)']);
    await cleanup();

    const everything = { ...cardFormat.steps[1], name: 'Everything', filters: [] };
    dialog = await atSteps(cardCsv, { formats: [{ ...cardFormat, steps: [everything] }] });
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('region', { name: 'Everything' })).toBeVisible();
    await expect.element(unmatched(dialog)).not.toBeInTheDocument();
  });

  it('the import gets the rows and the columns of every step, the rows of the file, the account of the file, and the id of the format', async () => {
    const onImport = vi.fn(() => Promise.resolve(outcome()));
    const dialog = await opened(cardCsv, { onImport });
    await dialog.getByRole('textbox', { name: 'Account' }).fill('Black');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    const [steps, more] = onImport.mock.calls[0] as unknown as Parameters<StatementWizardProps['onImport']>;
    expect(steps.map((step) => step.name)).toEqual(['Operations', 'Fees']);
    expect(steps[0].columns).toEqual({
      Date: 'day',
      'Amount (EUR)': 'sum',
      Description: 'memo',
      ccy: 'ccy',
      'kind (2)': 'kind',
      bank: 'bank',
    });
    expect(steps[1]).toEqual({
      name: 'Fees',
      rows: [
        ['Date', 'Kind', 'Amount (EUR)', 'Description', 'ccy', 'bank'],
        ['2026-03-02', 'Fee', '-1.00', 'Card fee', 'EUR', '7'],
      ],
      columns: { Date: 'day', 'Amount (EUR)': 'sum', ccy: 'ccy', bank: 'bank' },
      positions: [2],
    });
    expect(more).toEqual({
      fileName: 'statement.csv',
      institutionId: 7,
      rows: cardCsv.split('\n').map((line) => line.split(',')),
      values: {},
      account: 'Black',
      formatId: 1,
      timeZone: 'UTC',
      rowOrder: 'auto',
    });
  });

  it('the preview of a step that takes no row shows the empty state of a table under its header', async () => {
    const noFees = {
      ...cardFormat.steps[1],
      filters: [{ column: 'Kind', condition: 'one-of' as const, values: ['Cash'] }],
    };
    const dialog = await atSteps(cardCsv, { formats: [{ ...cardFormat, steps: [cardFormat.steps[0], noFees] }] });
    await dialog.getByRole('button', { name: 'Next' }).click();
    const fees = dialog.getByRole('region', { name: 'Fees' });
    await expect.element(fees.getByText('No rows')).toBeVisible();
    await expect.element(fees.getByText('0 rows to import')).toBeVisible();
    expect(fees.element().querySelectorAll('thead th').length).toBeGreaterThan(0);
    await expect
      .element(dialog.getByRole('region', { name: 'Operations' }).getByText('No rows'))
      .not.toBeInTheDocument();
  });

  it('the dates of Preview start with what the page gives for the rows of the steps', async () => {
    const confirmValues = vi.fn(() => Promise.resolve({ from: '2026-03-01', to: '2026-03-05' }));
    const dialog = await atSteps(cardCsv, {
      confirmFields: [
        { key: 'from', label: 'Statement From' },
        { key: 'to', label: 'Statement To' },
      ],
      confirmValues,
    });
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Statement From' })).toHaveValue('2026-03-01');
    await expect.element(dialog.getByRole('textbox', { name: 'Statement To' })).toHaveValue('2026-03-05');
    const [steps] = (confirmValues.mock.calls[0] ?? []) as unknown as Parameters<
      NonNullable<StatementWizardProps['confirmValues']>
    >;
    expect(steps.map((step) => step.name)).toEqual(['Operations', 'Fees']);
  });

  it('Result shows the counts of every step', async () => {
    const onImport = vi.fn(() =>
      Promise.resolve(
        outcome([
          { name: 'Operations', imported: 2, updated: 0, changed: 0, duplicates: 0, failed: 0 },
          { name: 'Fees', imported: 0, updated: 0, changed: 0, duplicates: 1, failed: 0 },
        ]),
      ),
    );
    const dialog = await atSteps(cardCsv, { onImport });
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();
    const table = await shown(dialog.getByRole('table', { name: 'Result by step' }));
    const rows = [...table.element().querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent),
    );
    expect(rows).toEqual([
      ['Operations', '2', '0', '0', '0', '0'],
      ['Fees', '0', '0', '0', '1', '0'],
    ]);
  });

  it('after an import without a format Result offers Save format with the institution as the name', async () => {
    const dialog = await importedSouth();
    await expect.element(dialog.getByRole('textbox', { name: 'Format name' })).toHaveValue('Southbank');
    await expect.element(dialog.getByRole('button', { name: 'Save format' })).toBeVisible();
  });

  it('a taken name gets a number', async () => {
    const taken: StoredFormat = { ...cardFormat, id: 2, name: 'southbank' };
    const dialog = await importedSouth({ formats: [cardFormat, taken] });
    await expect.element(dialog.getByRole('textbox', { name: 'Format name' })).toHaveValue('Southbank 2');
  });

  it('Save format saves what the steps held and says it is saved', async () => {
    const onSaveFormat = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await importedSouth({ onSaveFormat });
    await dialog.getByRole('button', { name: 'Save format' }).click();
    expect(onSaveFormat).toHaveBeenCalledWith({
      name: 'Southbank',
      institution_id: 8,
      header: ['Booked', 'Value', 'Text'],
      steps: [{ name: 'Operations', filters: [], columns: { Booked: 'day', Value: 'sum' }, fixed: {}, sign: 'as-is' }],
      time_zone: 'Europe/Kyiv',
      row_order: 'auto',
    });
    await expect.element(dialog.getByText('Format "Southbank" saved')).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Save format' })).not.toBeInTheDocument();
  });

  it('an action of the result is in the footer before Close, and is gone once it is done', async () => {
    const done = outcome(oneImported);
    const onClick = vi.fn((next: (after: StatementOutcome) => void) =>
      next({ ...done, counts: [{ count: 3, noun: 'approval', verb: 'undone' }] }),
    );
    const dialog = await importedSouth({
      onImport: vi.fn(() =>
        Promise.resolve({
          ...done,
          counts: [{ count: 3, noun: 'record', verb: 'approved automatically' }],
          action: { label: 'Undo Approvals', icon: Undo2, onClick },
        }),
      ),
    });
    const action = dialog.getByRole('button', { name: 'Undo Approvals' });
    await expect.element(action).toBeVisible();
    expect(action.element().nextElementSibling?.textContent).toBe('Close');

    await action.click();

    expect(onClick).toHaveBeenCalledTimes(1);
    await expect.element(dialog.getByText('3 approvals undone')).toBeVisible();
    await expect.element(dialog.getByText('3 records approved automatically')).not.toBeInTheDocument();
    await expect.element(action).not.toBeInTheDocument();
    await expect.element(dialog.getByText('Import Successful!')).toBeVisible();
  });

  it('Result offers a download of each table the import adds, such as Download Changed Rows', async () => {
    const changed = [
      ['Booked', 'Value', 'Text'],
      ['01.03.2026', '-20.00', 'Bakery'],
    ];
    const onDownload = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await importedSouth({
      onDownload,
      onImport: vi.fn(() =>
        Promise.resolve({
          ...outcome(oneImported),
          downloads: [
            { kind: 'changed' as const, label: 'Changed Rows', rows: changed },
            { kind: 'changed' as const, label: 'Empty Rows', rows: [['Booked']] },
          ],
        }),
      ),
    });
    await expect.element(dialog.getByRole('button', { name: 'Download Empty Rows' })).not.toBeInTheDocument();
    await dialog.getByRole('button', { name: 'Download Changed Rows' }).click();
    expect(onDownload).toHaveBeenCalledWith('changed', changed);
  });

  it('a save that throws shows its message, and a name typed while saving stays', async () => {
    let answer: (result: { ok: false; message: string }) => void = () => {};
    const onSaveFormat = vi
      .fn<StatementWizardProps['onSaveFormat']>()
      .mockImplementationOnce(() => Promise.reject(new Error('The database is locked')))
      .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const dialog = await importedSouth({ onSaveFormat });
    await dialog.getByRole('button', { name: 'Save format' }).click();
    await expect.element(dialog.getByText('The database is locked')).toBeVisible();
    await dialog.getByRole('button', { name: 'Save format' }).click();
    await dialog.getByRole('textbox', { name: 'Format name' }).fill('Southbank 2026');
    answer({ ok: false, message: 'A format with this name already exists' });
    await expect.element(dialog.getByText('A format with this name already exists')).toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Format name' })).toHaveValue('Southbank 2026');
  });

  it('after an import with a changed format Result offers Update and Save as new', async () => {
    const dialog = await importedCard(true);
    await expect.element(dialog.getByText('Northbank card was changed')).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Update' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Save as new' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Save format' })).not.toBeInTheDocument();
  });

  it('Update saves under the id of the applied format', async () => {
    const onSaveFormat = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await importedCard(true, { onSaveFormat });
    await dialog.getByRole('button', { name: 'Update' }).click();
    expect(onSaveFormat).toHaveBeenCalledWith(
      {
        name: 'Northbank card',
        institution_id: 7,
        header: cardFormat.header,
        steps: [cardFormat.steps[0], { ...cardFormat.steps[1], filters: [] }],
        time_zone: 'UTC',
        row_order: 'auto',
      },
      1,
    );
    await expect.element(dialog.getByText('Format "Northbank card" updated')).toBeVisible();
  });

  it('an unchanged format offers nothing', async () => {
    const dialog = await importedCard(false);
    await expect.element(dialog.getByRole('textbox', { name: 'Format name' })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });

  it('an import that stored and matched no row offers nothing', async () => {
    const failed = [{ name: 'Operations', imported: 0, updated: 0, changed: 0, duplicates: 0, failed: 2 }];
    const dialog = await opened(southbankCsvNoFormatFits, { onImport: vi.fn(() => Promise.resolve(outcome(failed))) });
    await confirmSouth(dialog);
    await dialog.getByRole('button', { name: 'Import' }).click();
    await shown(dialog.getByText('Import Completed with Errors!'));
    await expect.element(dialog.getByRole('button', { name: 'Save format' })).not.toBeInTheDocument();
  });

  it('a save that fails shows its message and keeps the buttons', async () => {
    const onSaveFormat = vi.fn(() =>
      Promise.resolve({ ok: false as const, message: 'A format with this name already exists' }),
    );
    const dialog = await importedSouth({ onSaveFormat });
    await dialog.getByRole('button', { name: 'Save format' }).click();
    await expect.element(dialog.getByText('A format with this name already exists')).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Save format' })).toBeVisible();
  });
});

const accountGroup = [{ name: 'account', fields: ['acct', 'acct_no'] }];

const line = (dialog: Locator, name: string) =>
  dialog.getByRole('table', { name: 'Steps' }).getByRole('row').filter({ hasText: name }).first();

describe('StatementWizard: the account of a row', () => {
  it('without an account of the file, Map of a step asks a field of the account and Next stays', async () => {
    const dialog = await atSteps(cardCsv, { oneOf: accountGroup });
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await choose(dialog, 'Column for Date', 'Date');
    await choose(dialog, 'Column for Amount', 'Amount (EUR)');
    await expect
      .element(dialog.getByText('Please map at least one account field: Account, Account Number'))
      .toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Map');
    await choose(dialog, 'Column for Account', 'Set a value');
    await dialog.getByRole('textbox', { name: 'Value for Account' }).fill('Black');
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Filter');
  });

  it('without an account of the file, Steps marks the steps with no account and Next names them', async () => {
    const dialog = await atSteps(cardCsv, { oneOf: accountGroup });
    await expect.element(line(dialog, 'Operations').getByRole('img', { name: 'Maps no account' })).toBeVisible();
    await expect.element(line(dialog, 'Fees').getByRole('img', { name: 'Maps no account' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    const error = dialog.getByRole('alert');
    await expect.element(error).toBeVisible();
    expect([...error.element().querySelectorAll('p')].map((line) => line.textContent)).toEqual([
      'Step "Operations" maps no account',
      'Step "Fees" maps no account',
    ]);
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Steps');
  });

  it('an account of the file lifts the check, and From the rows again brings it back', async () => {
    const dialog = await opened(cardCsv, { oneOf: accountGroup });
    await dialog.getByRole('textbox', { name: 'Account' }).fill('Black');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(line(dialog, 'Fees').getByRole('img', { name: 'Maps no account' })).not.toBeInTheDocument();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('textbox', { name: 'Account' }).fill('');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(line(dialog, 'Fees').getByRole('img', { name: 'Maps no account' })).toBeVisible();
  });

  it('the Account column shows the account the rows of each step get', async () => {
    await page.viewport(1024, 768);
    const byColumn = {
      ...cardFormat.steps[0],
      name: 'Cards',
      columns: { ...cardFormat.steps[0].columns, Kind: 'acct_no' },
    };
    const withAccount = { ...cardFormat.steps[1], fixed: { acct: 'Black card' } };
    const plain = { ...cardFormat.steps[1], name: 'Others', filters: [] };
    const dialog = await opened(cardCsv, {
      oneOf: accountGroup,
      formats: [{ ...cardFormat, steps: [byColumn, withAccount, plain] }],
    });
    await dialog.getByRole('button', { name: 'Next' }).click();
    const account = (name: string) =>
      line(dialog, name).element().querySelector('td[data-column="account"]')?.textContent;
    expect(account('Cards')).toBe('From the rows');
    expect(account('Fees')).toBe('Black card');
    expect(account('Others')).toBe('—');
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('textbox', { name: 'Account' }).fill('Savings');
    await dialog.getByRole('button', { name: 'Next' }).click();
    expect(account('Others')).toBe('Savings (file)');
    expect(account('Fees')).toBe('Black card');
    const header = [...dialog.element().querySelectorAll('table[aria-label="Steps"] thead th')].map(
      (cell) => cell.textContent,
    );
    expect(header.slice(1, 4)).toEqual(['Step', 'Account', 'Rows']);
  });
});

describe('StatementWizard: the details of a step', () => {
  const openStepPanelAsText = (dialog: Locator, title: string) => {
    const element = dialog.element().querySelector(`tr[data-expanded-key] [role="group"][aria-label="${title}"]`);
    if (!element) return undefined;
    const header = element.querySelector('header');
    const footer = element.querySelector('footer');
    return {
      header: [...(header?.children ?? [])].map((part) => part.textContent),
      lines: [...element.querySelectorAll('li')].map((line) => [...line.children].map((side) => side.textContent)),
      empty: element.querySelector('[data-empty]')?.textContent,
      footer: footer?.textContent ?? null,
    };
  };

  it('a click on a step opens Map with its columns and values set by hand, and Filter with its filters and sign', async () => {
    const dialog = await atSteps();
    await line(dialog, 'Operations').getByRole('cell', { name: 'Operations' }).click();
    await expect.element(line(dialog, 'Operations')).toHaveAttribute('aria-expanded', 'true');
    expect(openStepPanelAsText(dialog, 'Map')).toEqual({
      header: ['Map', '3 columns'],
      lines: [
        ['Date', 'Date'],
        ['Amount (EUR)', 'Amount'],
        ['Description', 'Description'],
      ],
      empty: undefined,
      footer: 'Set:Kind = Purchase',
    });
    expect(openStepPanelAsText(dialog, 'Filter')).toEqual({
      header: ['Filter', '1 filter'],
      lines: [['Kind', 'is one of Card']],
      empty: undefined,
      footer: 'Sign:As is',
    });
  });

  it('Map has no Set without values set by hand, and Filter without filters says it takes every row', async () => {
    const plain = { ...cardFormat.steps[1], name: 'Others', filters: [], fixed: {} };
    const blank = {
      ...cardFormat.steps[1],
      name: 'Blank',
      filters: [{ column: 'Description', condition: 'not-one-of' as const, values: [''] }],
    };
    const dialog = await atSteps(cardCsv, { formats: [{ ...cardFormat, steps: [plain, blank] }] });
    await line(dialog, 'Others').getByRole('cell', { name: 'Others' }).click();
    expect(openStepPanelAsText(dialog, 'Map')?.footer).toBeNull();
    expect(openStepPanelAsText(dialog, 'Filter')).toEqual({
      header: ['Filter', '0 filters'],
      lines: [],
      empty: 'No filters: takes every row',
      footer: 'Sign:As is',
    });
    await line(dialog, 'Blank').getByRole('cell', { name: 'Blank' }).click();
    expect(openStepPanelAsText(dialog, 'Filter')?.lines).toEqual([['Description', 'is not empty']]);
  });

  it('the panels stack, Map above Filter, each across the open row, and the row has a chevron that turns', async () => {
    await page.viewport(1024, 768);
    const dialog = await atSteps();
    const chevron = () => line(dialog, 'Operations').element().querySelector('td[data-column="toggle"] svg');
    expect(chevron()?.classList.contains('lucide-chevron-right')).toBe(true);
    await line(dialog, 'Operations').getByRole('cell', { name: 'Operations' }).click();
    expect(chevron()?.classList.contains('lucide-chevron-down')).toBe(true);
    const opened = dialog.element().querySelector('tr[data-expanded-key]') as HTMLElement;
    const [map, filter] = [...opened.querySelectorAll<HTMLElement>('[role="group"]')];
    const cell = opened.querySelector('td') as HTMLElement;
    expect(filter.getBoundingClientRect().top).toBeGreaterThan(map.getBoundingClientRect().bottom);
    expect(Math.round(map.getBoundingClientRect().width)).toBe(Math.round(cell.getBoundingClientRect().width - 24));
    expect(getComputedStyle(map).backgroundColor).not.toBe(getComputedStyle(cell).backgroundColor);
  });

  it('the lines between the rows of a panel run across the whole panel', async () => {
    const dialog = await atSteps();
    await line(dialog, 'Operations').getByRole('cell', { name: 'Operations' }).click();
    const map = dialog.element().querySelector('tr[data-expanded-key] [role="group"][aria-label="Map"]') as HTMLElement;
    const inner = map.getBoundingClientRect();
    for (const row of map.querySelectorAll('li')) {
      const rect = row.getBoundingClientRect();
      expect(Math.round(rect.left)).toBe(Math.round(inner.left + 1));
      expect(Math.round(rect.right)).toBe(Math.round(inner.right - 1));
    }
  });

  it('one step is open at a time, and Edit and Delete do not toggle it', async () => {
    const dialog = await atSteps();
    await line(dialog, 'Operations').getByRole('cell', { name: 'Operations' }).click();
    await line(dialog, 'Fees').getByRole('cell', { name: 'Fees' }).click();
    await expect.element(line(dialog, 'Operations')).toHaveAttribute('aria-expanded', 'false');
    expect(openStepPanelAsText(dialog, 'Map')?.footer).toBeNull();
    await line(dialog, 'Fees').getByRole('cell', { name: 'Fees' }).click();
    expect(dialog.element().querySelector('tr[data-expanded-key]')).toBeNull();
    await lineButton(dialog, 'Fees', 'Delete').click();
    expect(dialog.element().querySelector('tr[data-expanded-key]')).toBeNull();
  });

  it('Enter on a focused step opens it', async () => {
    const dialog = await atSteps();
    (line(dialog, 'Fees').element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(line(dialog, 'Fees')).toHaveAttribute('aria-expanded', 'true');
    expect(openStepPanelAsText(dialog, 'Filter')?.lines).toEqual([['Kind', 'is one of Fee']]);
  });
});

describe('StatementWizard: the height of the dialog', () => {
  it('the whole dialog is at least 300px high', async () => {
    await page.viewport(1280, 1000);
    const dialog = await opened();
    await choose(dialog, 'Format', 'No format');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
    const whole = dialog.element().getBoundingClientRect().height;
    const content = dialog.element().querySelector('form > div > div') as HTMLElement;
    const chrome = whole - content.getBoundingClientRect().height;
    expect(Math.round(parseFloat(getComputedStyle(content).minHeight) + chrome)).toBe(300);
    expect(whole).toBeGreaterThanOrEqual(300);
  });

  it('Steps keeps no room for the details of its steps: the dialog is as high as what it shows, at least 300px', async () => {
    await page.viewport(1280, 1000);
    const dialog = await atSteps();
    const height = () => Math.round(dialog.element().getBoundingClientRect().height);
    const closed = height();
    await line(dialog, 'Operations').getByRole('cell', { name: 'Operations', exact: true }).click();
    await expect.element(line(dialog, 'Operations')).toHaveAttribute('aria-expanded', 'true');
    expect(height()).toBeGreaterThan(closed);
  });
});

describe('StatementWizard: field groups by mode', () => {
  const modes: StatementWizardProps['modes'] = [
    {
      key: 'bank',
      fields: [],
      sections: [
        { name: 'Account', fields: ['acct', 'acct_no'] },
        { name: 'Main', fields: ['day', 'sum', 'ccy', 'memo'] },
        { name: 'Other', fields: ['kind'] },
      ],
      needs: [],
    },
    {
      key: 'broker',
      fields: [],
      sections: [
        { name: 'Account', fields: ['acct', 'acct_no'] },
        { name: 'Main', fields: ['day', 'kind', 'sum', 'ccy'] },
        { name: 'Other', fields: ['memo'] },
      ],
      needs: [],
    },
  ];
  const withModes = {
    modes,
    institutions: [
      { id: 7, name: 'Northbank', icon: Landmark, mode: 'bank' },
      { id: 9, name: 'Harbor Broker', icon: Landmark, mode: 'broker' },
    ],
  };

  const sectionFields = (dialog: Locator, name: string) =>
    [...dialog.getByRole('region', { name }).element().querySelectorAll('li > div:first-child > span:first-child')].map(
      (span) => span.textContent?.replace(/ \*$/, ''),
    );

  it('Map of a step shows the groups of the mode of the institution chosen on Format', async () => {
    const dialog = await atSteps(cardCsv, withModes);
    await lineButton(dialog, 'Operations', 'Edit').click();
    await expect.element(dialog.getByRole('region', { name: 'Main' })).toBeVisible();
    expect(sectionFields(dialog, 'Account')).toEqual(['Account', 'Account Number']);
    expect(sectionFields(dialog, 'Main')).toEqual(['Date', 'Amount', 'Currency', 'Description']);
    expect(sectionFields(dialog, 'Other')).toEqual(['Kind']);
    const toggleOfModesThatMapLacksAsTheModeFollowsTheInstitution = dialog.getByRole('radiogroup', { name: 'Mode' });
    await expect.element(toggleOfModesThatMapLacksAsTheModeFollowsTheInstitution).not.toBeInTheDocument();
  });

  it('another institution regroups the fields and keeps what the steps map', async () => {
    const dialog = await opened(cardCsv, withModes);
    await choose(dialog, 'Format', 'No format');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await choose(dialog, 'Column for Date', 'Date');
    await choose(dialog, 'Column for Amount', 'Amount (EUR)');
    await choose(dialog, 'Column for Description', 'Description');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await choose(dialog, 'Institution', 'Harbor Broker');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await lineButton(dialog, 'Transactions', 'Edit').click();
    await expect.element(dialog.getByRole('region', { name: 'Main' })).toBeVisible();
    expect(sectionFields(dialog, 'Main')).toEqual(['Date', 'Kind', 'Amount', 'Currency']);
    expect(sectionFields(dialog, 'Other')).toEqual(['Description']);
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Date' })).toHaveTextContent('Date');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Amount' })).toHaveTextContent('Amount (EUR)');
    await expect
      .element(dialog.getByRole('combobox', { name: 'Column for Description' }))
      .toHaveTextContent('Description');
  });
});

describe('StatementWizard: time zone', () => {
  it('the step Format has the field Time zone, with UTC first', async () => {
    const dialog = await opened();
    const block = dialog.getByRole('group', { name: 'Format and account' });
    await block.getByRole('combobox', { name: 'Time zone' }).click();
    const options = page.getByRole('listbox', { name: 'Time zone' }).getByRole('option');
    await expect.element(options.first()).toHaveTextContent('UTC');
  });

  it('an option reads Europe, Prague with UTC+01:00 / +02:00, and a zone with one offset shows one', async () => {
    const dialog = await opened();
    await dialog.getByRole('combobox', { name: 'Time zone' }).click();
    const list = page.getByRole('listbox', { name: 'Time zone' });
    const prague = list.getByRole('option').filter({ hasText: 'Prague' });
    await expect.element(prague).toHaveTextContent('Europe, PragueUTC+01:00 / +02:00');
    const offsets = prague.getByText('UTC+01:00 / +02:00', { exact: true }).element();
    expect(getComputedStyle(offsets).color).not.toBe(
      getComputedStyle(prague.getByText('Europe, Prague').element()).color,
    );
    await expect
      .element(list.getByRole('option').filter({ hasText: 'Dubai' }))
      .toHaveTextContent('Asia, DubaiUTC+04:00');
    expect(list.getByRole('option').first().element().textContent).toBe('UTC');
  });

  it('the search finds a zone by its country, its city, and its name', async () => {
    const dialog = await opened();
    await dialog.getByRole('combobox', { name: 'Time zone' }).click();
    const search = page.getByRole('textbox', { name: 'Search time zones...' });
    const found = async (text: string) => {
      await search.fill(text);
      return page
        .getByRole('listbox', { name: 'Time zone' })
        .getByRole('option')
        .elements()
        .map((option) => option.firstChild?.textContent);
    };
    expect(await found('czechia')).toEqual(['Europe, Prague']);
    expect(await found('new york')).toEqual(['America, New York']);
    expect(await found('Europe/Kyiv')).toEqual(['Europe, Kyiv']);
    expect(await found('asia')).toEqual(['Asia, Dubai']);
  });

  it('a file no format fits starts with the zone of the computer', async () => {
    const dialog = await opened(southbankCsvNoFormatFits);
    await expect.element(dialog.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('Europe, Kyiv');
  });

  it('a format that fits the file fills its time zone', async () => {
    const dialog = await opened(cardCsv, { formats: [{ ...cardFormat, time_zone: 'Europe/Prague' }] });
    await expect.element(dialog.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('Europe, Prague');
    await cleanup();
    const plain = await opened(cardCsv);
    await expect.element(plain.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('UTC');
  });
});

describe('StatementWizard: row order', () => {
  it('the step Format fills Row Order from the format that fits the file, Auto without one, and the import gets the chosen order and the positions of the rows', async () => {
    const dialog = await opened(cardCsv, { formats: [{ ...cardFormat, row_order: 'newest-first' }] });
    await expect.element(dialog.getByRole('combobox', { name: 'Row order' })).toHaveTextContent('Newest first');
    await cleanup();
    const plain = await opened(cardCsv);
    await expect.element(plain.getByRole('combobox', { name: 'Row order' })).toHaveTextContent('Auto');
    await cleanup();

    const onImport = vi.fn(() => Promise.resolve(outcome()));
    const south = await opened(southbankCsvNoFormatFits, { onImport });
    await choose(south, 'Row order', 'Oldest first');
    await confirmSouth(south);
    await south.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport).toHaveBeenCalledWith(
      [expect.objectContaining({ positions: [1, 2] })],
      expect.objectContaining({ rowOrder: 'oldest-first' }),
    );
  });
});

describe('StatementWizard: amount includes commission', () => {
  it('the import gets the flag of a step, and Preview of that step shows the amounts without the commission', async () => {
    const withFee: WizardField[] = [...fields, { key: 'fee', label: 'Commission', required: false, commission: true }];
    const feeCsv = ['Date,Kind,Amount (EUR),Fee', '2026-03-01,Card,-1010.00,10.00', '2026-03-02,Fee,-1.00,'].join('\n');
    const feeFormat: StoredFormat = {
      ...cardFormat,
      header: ['Date', 'Kind', 'Amount (EUR)', 'Fee'],
      steps: [
        {
          ...cardFormat.steps[0],
          columns: { Date: 'day', 'Amount (EUR)': 'sum', Fee: 'fee' },
          amount_includes_commission: true,
        },
        cardFormat.steps[1],
      ],
    };
    const onImport = vi.fn(() => Promise.resolve(outcome()));
    const previewAmounts = vi.fn(() => Promise.resolve([-1000]));
    const dialog = await opened(feeCsv, { fields: withFee, formats: [feeFormat], onImport, previewAmounts });
    await dialog.getByRole('textbox', { name: 'Account' }).fill('Black');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    const note = 'Commission was deducted from the amount';
    const operations = dialog.getByRole('region', { name: 'Operations' });
    await expect.element(operations.getByText(note)).toBeVisible();
    await expect.element(operations.getByRole('cell', { name: '-1000', exact: true })).toBeVisible();
    await expect.element(operations.getByRole('cell', { name: '-1010.00' })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('region', { name: 'Fees' }).getByText(note)).not.toBeInTheDocument();
    expect(previewAmounts).toHaveBeenCalledTimes(1);
    expect(previewAmounts.mock.calls[0]).toEqual([expect.objectContaining({ name: 'Operations' }), 'sum']);
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    const [steps] = onImport.mock.calls[0] as unknown as Parameters<StatementWizardProps['onImport']>;
    expect(steps[0].amount_includes_commission).toBe(true);
    expect(steps[1]).not.toHaveProperty('amount_includes_commission');
  });

  it('the import and the previews get who paid the commission, and the preview of a step shows the amounts of the choice made', async () => {
    const withFee: WizardField[] = [...fields, { key: 'fee', label: 'Commission', required: false, commission: true }];
    const feeFormat: StoredFormat = {
      ...cardFormat,
      header: ['Date', 'Amount (EUR)', 'Fee'],
      steps: [
        {
          name: 'Cash',
          filters: [],
          columns: { Date: 'day', 'Amount (EUR)': 'sum', Fee: 'fee' },
          fixed: {},
          sign: 'invert',
          amount_includes_commission: true,
        },
      ],
    };
    const onImport = vi.fn<StatementWizardProps['onImport']>(() => Promise.resolve(outcome()));
    const previewAmounts = vi.fn<NonNullable<StatementWizardProps['previewAmounts']>>((step) =>
      Promise.resolve([step.commission_paid_by === 'other-side' ? 2000 : 2020]),
    );
    const dialog = await opened('Date,Amount (EUR),Fee\n2026-03-01,-2010,10', {
      fields: withFee,
      formats: [feeFormat],
      onImport,
      previewAmounts,
    });
    const next = () => dialog.getByRole('button', { name: 'Next' }).click();
    const amount = (text: string) => dialog.getByRole('cell', { name: text, exact: true });
    await dialog.getByRole('textbox', { name: 'Account' }).fill('Black');
    await next();
    await lineButton(dialog, 'Cash', 'Edit').click();
    await next();
    await next();
    await expect.element(amount('2020')).toBeVisible();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('radio', { name: 'The other side' }).click();
    await next();
    await expect.element(amount('2000')).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await next();
    await expect.element(amount('2000')).toBeVisible();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.calls[0][0][0]).toMatchObject({
      amount_includes_commission: true,
      commission_paid_by: 'other-side',
    });
  });
});
