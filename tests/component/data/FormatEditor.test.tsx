import { describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import type { StatementFormat } from '../../../src/csv';
import { Select } from '../../../src/components/base';
import { FormatEditor } from '../../../src/components/data';
import type { FormatEditorProps, WizardField } from '../../../src/components/data';

const fields: WizardField[] = [
  { key: 'bank', label: 'Institution', required: true, handOnly: true, institution: true },
  { key: 'acct', label: 'Account', required: false, handOnly: true, account: true },
  { key: 'acct_no', label: 'Account Number', required: false },
  { key: 'day', label: 'Date', required: true },
  { key: 'sum', label: 'Amount', required: true, amount: true },
  { key: 'ccy', label: 'Currency', required: false, currency: true },
  { key: 'memo', label: 'Description', required: false },
];

const institutions = [
  { id: 7, name: 'Northbank' },
  { id: 8, name: 'Southbank' },
];

const cardFormat: StatementFormat = {
  name: 'Northbank card',
  institution_id: 7,
  header: ['Date', 'Kind', 'Amount, (EUR)', 'Description'],
  steps: [
    {
      name: 'Operations',
      filters: [{ column: 'Kind', condition: 'one-of', values: ['Card'] }],
      columns: { Date: 'day', 'Amount, (EUR)': 'sum', Description: 'memo' },
      fixed: {},
      sign: 'as-is',
    },
    {
      name: 'Fees',
      filters: [{ column: 'Kind', condition: 'one-of', values: ['Fee'] }],
      columns: { Date: 'day', 'Amount, (EUR)': 'sum' },
      fixed: { acct: 'Black' },
      sign: 'invert',
    },
  ],
};

const zonesAsTheAppAnswersUtcFirstThenByCountryAndCity: FormatEditorProps['timeZones'] = [
  { name: 'UTC', country: null, region: null, city: 'UTC', offsets: ['+00:00'] },
  { name: 'Europe/Prague', country: 'Czechia', region: 'Europe', city: 'Prague', offsets: ['+01:00', '+02:00'] },
  { name: 'Europe/Kyiv', country: 'Ukraine', region: 'Europe', city: 'Kyiv', offsets: ['+02:00', '+03:00'] },
];

async function editor(props: Partial<FormatEditorProps> = {}) {
  const screen = await render(
    <FormatEditor
      fields={fields}
      institutions={institutions}
      timeZones={zonesAsTheAppAnswersUtcFirstThenByCountryAndCity}
      localTimeZone="Europe/Kyiv"
      onSave={vi.fn(() => Promise.resolve({ ok: true as const }))}
      onCancel={vi.fn()}
      {...props}
    />,
  );
  return screen.getByRole('dialog');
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

async function choose(dialog: Locator, dropdown: string, option: string) {
  await dialog.getByRole('combobox', { name: dropdown }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

const indicator = (dialog: Locator) =>
  [...dialog.element().querySelectorAll('[aria-label="Import steps"] li')].map((step) => ({
    name: step.textContent?.replace(/^\d/, ''),
    current: step.getAttribute('aria-current') === 'step',
  }));

const cardSampleInDollarsWithTwoRowsAboveItsTable = new File(
  [
    [
      'Statement of A. Sample',
      'Period,March 2026',
      'Date,Kind,"Amount, (USD)",Description',
      '2026-03-01,Card,-9.90,Books',
      '2026-03-02,Fee,-0.50,Card fee',
      '2026-03-03,Card,-3.20,Coffee',
      '2026-03-04,Total,-13.60,Month total',
    ].join('\n'),
  ],
  'sample.csv',
  { type: 'text/csv' },
);

async function toSteps(dialog: Locator) {
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
}

async function newFormat(dialog: Locator, columns = 'Booked,Value,Text') {
  await dialog.getByRole('textbox', { name: 'Format name' }).fill('Southbank');
  await choose(dialog, 'Institution', 'Southbank');
  await dialog.getByRole('textbox', { name: 'Columns' }).fill(columns);
}

async function finishStep(dialog: Locator) {
  await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect.element(dialog.getByRole('table', { name: 'Steps' })).toBeVisible();
}

describe('FormatEditor', () => {
  it('a new format starts on Format, of the steps Format, Steps, and Preview', async () => {
    const dialog = await editor();
    await expect.element(dialog.getByRole('heading', { name: 'Add Statement Format' })).toBeVisible();
    expect(indicator(dialog)).toEqual([
      { name: 'Format', current: true },
      { name: 'Steps', current: false },
      { name: 'Preview', current: false },
    ]);
    const name = dialog.getByRole('textbox', { name: 'Format name' });
    await expect.element(name).toHaveValue('');
    await expect.element(name).toHaveAttribute('placeholder', 'Enter format name');
    await expect.element(dialog.getByRole('combobox', { name: 'Institution' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Open a sample file' })).toBeVisible();
  });

  it('Next of Format asks the name and the institution', async () => {
    const dialog = await editor();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Name is required')).toBeVisible();
    await expect.element(dialog.getByText('Institution is required')).toBeVisible();
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Format');
  });

  it('a new format has no step on Steps: a warning, and Next turns it into an error', async () => {
    const dialog = await editor();
    await newFormat(dialog);
    await toSteps(dialog);
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)).toEqual([['No steps yet']]);
    await expect.element(dialog.getByRole('status')).toHaveTextContent('Add at least one step');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Add at least one step');
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Steps');
  });

  it('the typed columns are the choices of Map of a step', async () => {
    const dialog = await editor();
    await newFormat(dialog, 'Booked;Value;"Text, short"');
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await dialog.getByRole('combobox', { name: 'Column for Date' }).click();
    expect(
      page
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Do not import', 'Set a value', 'Booked', 'Value', 'Text, short']);
  });

  it('a stored format opens with its name, institution, account, columns, and steps', async () => {
    const dialog = await editor({ format: { ...cardFormat, account: 'Black' } });
    await expect.element(dialog.getByRole('heading', { name: 'Edit Statement Format' })).toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Format name' })).toHaveValue('Northbank card');
    await expect.element(dialog.getByRole('combobox', { name: 'Institution' })).toHaveTextContent('Northbank');
    await expect.element(dialog.getByRole('textbox', { name: 'Account' })).toHaveValue('Black');
    await expect
      .element(dialog.getByRole('textbox', { name: 'Columns' }))
      .toHaveValue('Date, Kind, "Amount, (EUR)", Description');
    await toSteps(dialog);
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)).toEqual([
      ['Operations', '—', '—'],
      ['Fees', '—', '—'],
    ]);
    await expect.element(unmatched(dialog)).not.toBeInTheDocument();
    await expect.element(dialog.getByText(/not taken by any step/i)).not.toBeInTheDocument();
  });

  it('a sample file is read on Format: its button, its settings, and a preview of its table in place of Columns', async () => {
    const dialog = await editor({ format: cardFormat });
    await userEvent.upload(dialog.getByLabelText('File'), cardSampleInDollarsWithTwoRowsAboveItsTable);
    await expect.element(dialog.getByRole('button', { name: 'File: sample.csv' })).toBeVisible();
    await expect
      .element(dialog.getByRole('combobox', { name: 'Header row' }))
      .toHaveTextContent('3: Date, Kind, Amount, (USD), Description');
    const preview = dialog.getByRole('region', { name: 'Preview (first 5 rows)' });
    await expect.element(preview.getByRole('cell', { name: 'Books' })).toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Columns' })).not.toBeInTheDocument();
    expect(
      dialog.getByRole('button', { name: 'Remove file' }).element().querySelector('.lucide-trash-2'),
    ).not.toBeNull();
    await dialog.getByRole('button', { name: 'Remove file' }).click();
    await expect.element(dialog.getByRole('button', { name: 'Open a sample file' })).toBeVisible();
    await expect
      .element(dialog.getByRole('textbox', { name: 'Columns' }))
      .toHaveValue('Date, Kind, "Amount, (USD)", Description');
  });

  it('a sample file of a new format keeps the header row found in it', async () => {
    const dialog = await editor();
    await userEvent.upload(dialog.getByLabelText('File'), cardSampleInDollarsWithTwoRowsAboveItsTable);
    await expect
      .element(dialog.getByRole('combobox', { name: 'Header row' }))
      .toHaveTextContent('3: Date, Kind, Amount, (USD), Description');
  });

  it('with a sample file Steps counts its rows, and Map and Filter of a step show them', async () => {
    const onDownload = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await editor({
      format: cardFormat,
      sample: cardSampleInDollarsWithTwoRowsAboveItsTable,
      onDownload,
    });
    await expect.element(dialog.getByRole('button', { name: 'File: sample.csv' })).toBeVisible();
    await toSteps(dialog);
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog)).toEqual([
      ['Operations', '2', '—'],
      ['Fees', '1', '—'],
    ]);
    const left = unmatched(dialog);
    await expect.element(left.getByRole('cell', { name: 'Month total' })).toBeVisible();
    await expect.element(left.getByText('1 row is not taken by any step')).toBeVisible();
    await left.getByRole('button', { name: 'Download' }).click();
    expect(onDownload).toHaveBeenCalledWith('unmatched', [
      ['Date', 'Kind', 'Amount, (USD)', 'Description'],
      ['2026-03-04', 'Total', '-13.60', 'Month total'],
    ]);
    await lineButton(dialog, 'Operations', 'Edit').click();
    await expect
      .element(dialog.getByRole('combobox', { name: 'Column for Amount' }))
      .toHaveTextContent('Amount, (USD)');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('2 of 4 rows will be imported')).toBeVisible();
  });

  it('typed values of a filter go with its column and with a condition that starts it empty', async () => {
    const dialog = await editor({ format: cardFormat });
    await toSteps(dialog);
    await lineButton(dialog, 'Operations', 'Edit').click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    const values = filter.getByRole('textbox', { name: 'Values' });
    await values.fill('Card, Cash');
    await choose(filter, 'Column', 'Description');
    await expect.element(values).toHaveValue('');
    await values.fill('Grocer');
    await choose(filter, 'Condition', 'contains');
    await filter.getByRole('textbox', { name: 'Text' }).fill('shop');
    await choose(filter, 'Condition', 'is one of');
    await expect.element(values).toHaveValue('');
  });

  it('without a file a filter takes typed values', async () => {
    const dialog = await editor({ format: cardFormat });
    await toSteps(dialog);
    await lineButton(dialog, 'Operations', 'Edit').click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    const values = dialog.getByRole('group', { name: 'Filter 1' }).getByRole('textbox', { name: 'Values' });
    await expect.element(values).toHaveValue('Card');
    await expect.element(dialog.getByText(/rows will be imported/)).not.toBeInTheDocument();
    await values.fill('Card, Cash');
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    await choose(dialog.getByRole('group', { name: 'Filter 2' }), 'Column', 'Description');
    await expect
      .element(dialog.getByRole('group', { name: 'Filter 2' }).getByRole('textbox', { name: 'Values' }))
      .toHaveValue('');
    await expect.element(values).toHaveValue('Card, Cash');
  });

  it('a step opens on Map, Filter, and Preview, each in the step indicator', async () => {
    const dialog = await editor({ format: cardFormat });
    await toSteps(dialog);
    await lineButton(dialog, 'Operations', 'Edit').click();
    expect(indicator(dialog).map((step) => step.name)).toEqual(['Map', 'Filter', 'Preview']);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('The preview is available only with a sample file.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    expect(indicator(dialog).map((step) => step.name)).toEqual(['Format', 'Steps', 'Preview']);
  });

  it('a step is added, edited, renamed, and deleted', async () => {
    const dialog = await editor({ format: cardFormat });
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Step name' })).toHaveValue('Transactions');
    await choose(dialog, 'Column for Date', 'Date');
    await choose(dialog, 'Column for Amount', 'Amount, (EUR)');
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Name is required')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('fees');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('A step with this name already exists')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('Transfers');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await finishStep(dialog);

    await lineButton(dialog, 'Fees', 'Edit').click();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('Bank fees');
    await choose(dialog, 'Column for Description', 'Description');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await finishStep(dialog);

    await lineButton(dialog, 'Operations', 'Delete').click();
    await expect.element(dialog.getByRole('cell', { name: 'Operations' })).not.toBeInTheDocument();
    expect(nameRowsAndRowsTakenByOtherStepsOfEachStep(dialog).map(([name]) => name)).toEqual([
      'Bank fees',
      'Transfers',
    ]);
    expect(lineButton(dialog, 'Transfers', 'Edit').element().textContent).toBe('');
  });

  it('Preview shows every step and the rows no step takes, or says a preview needs a sample file', async () => {
    let dialog = await editor({ format: cardFormat, sample: cardSampleInDollarsWithTwoRowsAboveItsTable });
    await expect.element(dialog.getByRole('button', { name: 'File: sample.csv' })).toBeVisible();
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect
      .element(
        dialog
          .getByRole('region', { name: 'Operations' })
          .getByRole('heading', { name: 'Operations Preview (first 5 rows)' }),
      )
      .toBeVisible();
    await expect.element(dialog.getByRole('region', { name: 'Fees' }).getByText('1 row to import')).toBeVisible();
    await expect.element(unmatched(dialog).getByRole('cell', { name: 'Month total' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Save' })).toBeVisible();
    await cleanup();

    dialog = await editor({ format: cardFormat });
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('The preview is available only with a sample file.')).toBeVisible();
  });

  it('Back keeps what was set on every step', async () => {
    const dialog = await editor();
    await newFormat(dialog);
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Format name' })).toHaveValue('Southbank');
    await expect.element(dialog.getByRole('combobox', { name: 'Institution' })).toHaveTextContent('Southbank');
    await expect.element(dialog.getByRole('textbox', { name: 'Columns' })).toHaveValue('Booked,Value,Text');
  });

  it('Next of Map asks the date and the amount of a step, as in the wizard', async () => {
    const dialog = await editor();
    await newFormat(dialog);
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await dialog.getByRole('textbox', { name: 'Step name' }).fill('Fees');
    await choose(dialog, 'Column for Date', 'Booked');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Please map all required fields: Amount');
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Map');
  });

  it('Save on Preview shows a stored step that maps no date or amount', async () => {
    const onSave = vi.fn(() => Promise.resolve({ ok: true as const }));
    const partial: StatementFormat = { ...cardFormat, steps: [{ ...cardFormat.steps[1], columns: { Date: 'day' } }] };
    const dialog = await editor({ format: partial, onSave });
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Step "Fees" maps no amount');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Save gives the format as edited, the account of the file among it', async () => {
    const onSave = vi.fn(() => Promise.resolve({ ok: true as const }));
    const stored = cardFormat;
    const dialog = await editor({ format: stored, onSave });
    await dialog.getByRole('textbox', { name: 'Format name' }).fill('Northbank card 2026');
    await dialog.getByRole('textbox', { name: 'Account' }).fill('Black');
    await toSteps(dialog);
    await lineButton(dialog, 'Fees', 'Delete').click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(onSave).toHaveBeenCalledWith({
      ...stored,
      name: 'Northbank card 2026',
      account: 'Black',
      steps: [cardFormat.steps[0]],
      time_zone: 'UTC',
      row_order: 'auto',
    });
  });

  it('a save that fails shows its message on Preview', async () => {
    const onSave = vi.fn(() =>
      Promise.resolve({ ok: false as const, message: 'A format with this name already exists' }),
    );
    const dialog = await editor({ format: cardFormat, onSave });
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('A format with this name already exists');
  });

  it('a second new step left as Transactions is stopped by the name of the first', async () => {
    const dialog = await editor();
    await newFormat(dialog);
    await toSteps(dialog);
    for (const round of [1, 2]) {
      await dialog.getByRole('button', { name: 'Add step' }).click();
      await choose(dialog, 'Column for Date', 'Booked');
      await choose(dialog, 'Column for Amount', 'Value');
      await dialog.getByRole('button', { name: 'Next' }).click();
      if (round === 1) await finishStep(dialog);
    }
    await expect.element(dialog.getByText('A step with this name already exists')).toBeVisible();
    expect(indicator(dialog).find((step) => step.current)?.name).toBe('Map');
  });

  it('without an account of the format, Save names the steps that map no account', async () => {
    const onSave = vi.fn(() => Promise.resolve({ ok: true as const }));
    const oneOf = [{ name: 'account', fields: ['acct', 'acct_no'] }];
    const dialog = await editor({ format: cardFormat, onSave, oneOf });
    await toSteps(dialog);
    await expect.element(dialog.getByRole('img', { name: 'Maps no account' }).first()).toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Step "Operations" maps no account');
    expect(onSave).not.toHaveBeenCalled();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('textbox', { name: 'Account' }).fill('Black');
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(onSave).toHaveBeenCalled();
  });

  it('a step opens its details without a sample file, as in the wizard', async () => {
    const dialog = await editor({ format: cardFormat });
    await toSteps(dialog);
    const fees = dialog.getByRole('table', { name: 'Steps' }).getByRole('row').filter({ hasText: 'Fees' });
    await fees.getByRole('cell', { name: 'Fees' }).click();
    const opened = dialog.element().querySelector('tr[data-expanded-key]') as HTMLElement;
    const map = opened.querySelector('[role="group"][aria-label="Map"]') as HTMLElement;
    const filter = opened.querySelector('[role="group"][aria-label="Filter"]') as HTMLElement;
    expect(map.querySelector('footer')?.textContent).toBe('Set:Account = Black');
    expect(map.textContent).toContain('Amount, (EUR)');
    expect(filter.querySelector('footer')?.textContent).toBe('Sign:Invert');
  });

  it('Preview without a sample file says so as an empty state', async () => {
    const dialog = await editor({ format: cardFormat });
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    const text = dialog.getByText('The preview is available only with a sample file.');
    await expect.element(text).toBeVisible();
    expect(text.element().parentElement?.querySelector('svg')).not.toBeNull();
    expect(dialog.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(300);
  });
});

describe('FormatEditor: field groups by mode', () => {
  it('the format editor shows the groups of the mode of its institution', async () => {
    const modes: FormatEditorProps['modes'] = ['bank', 'broker'].map((key) => ({
      key,
      label: key,
      fields: [],
      sections: [
        { name: 'Account', fields: ['acct', 'acct_no'] },
        { name: 'Main', fields: key === 'bank' ? ['day', 'sum', 'memo'] : ['day', 'sum', 'ccy'] },
        { name: 'Other', fields: key === 'bank' ? ['ccy'] : ['memo'] },
      ],
      needs: [],
    }));
    const dialog = await editor({
      format: cardFormat,
      modes,
      institutions: [
        { id: 7, name: 'Northbank', mode: 'bank' },
        { id: 8, name: 'Harbor Broker', mode: 'broker' },
      ],
    });
    const mainFields = () =>
      [
        ...dialog
          .getByRole('region', { name: 'Main' })
          .element()
          .querySelectorAll('li > div:first-child > span:first-child'),
      ].map((span) => span.textContent?.replace(/ \*$/, ''));
    await dialog.getByRole('button', { name: 'Next' }).click();
    await lineButton(dialog, 'Operations', 'Edit').click();
    await expect.element(dialog.getByRole('region', { name: 'Main' })).toBeVisible();
    expect(mainFields()).toEqual(['Date', 'Amount', 'Description']);
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await choose(dialog, 'Institution', 'Harbor Broker');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await lineButton(dialog, 'Operations', 'Edit').click();
    await expect.element(dialog.getByRole('region', { name: 'Main' })).toBeVisible();
    expect(mainFields()).toEqual(['Date', 'Amount', 'Currency']);
    await expect
      .element(dialog.getByRole('combobox', { name: 'Column for Amount' }))
      .toHaveTextContent('Amount, (EUR)');
  });
});

describe('FormatEditor: the account of a step', () => {
  it('the account control of a step gets the institution of the format, and keeps the stored account', async () => {
    const own: Record<string, string[]> = { '7': ['Black', 'White'] };
    const ofInstitution = (values: Record<string, unknown>) => own[String(values.bank)] ?? [];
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
    const dialog = await editor({ format: cardFormat, fields: withControl });
    await toSteps(dialog);
    await lineButton(dialog, 'Fees', 'Edit').click();
    const control = dialog.getByRole('group', { name: 'Value for Account' }).getByRole('combobox', { name: 'Account' });
    await expect.element(control).toHaveTextContent('Black');
    await choose(dialog, 'Column for Description', 'Description');
    await expect.element(control).toHaveTextContent('Black');
    await control.click();
    expect(
      page
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Black', 'White']);
  });
});

describe('FormatEditor: time zone', () => {
  it('the format editor has the field Time zone, and a new format starts with the zone of the computer', async () => {
    const onSave = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await editor({ format: { ...cardFormat, time_zone: 'Europe/Prague' }, onSave });
    await expect.element(dialog.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('Europe, Prague');
    await dialog.getByRole('combobox', { name: 'Time zone' }).click();
    await page.getByRole('option').filter({ hasText: 'Kyiv' }).click();
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ time_zone: 'Europe/Kyiv' }));
    await cleanup();

    const added = await editor();
    await expect.element(added.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('Europe, Kyiv');
  });
});

describe('FormatEditor: row order', () => {
  it('the format editor shows Row Order, a new format starts with Auto, and Save stores the chosen order', async () => {
    const added = await editor();
    await expect.element(added.getByRole('combobox', { name: 'Row order' })).toHaveTextContent('Auto');
    await cleanup();

    const onSave = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await editor({ format: { ...cardFormat, row_order: 'newest-first' }, onSave });
    await expect.element(dialog.getByRole('combobox', { name: 'Row order' })).toHaveTextContent('Newest first');
    await dialog.getByRole('combobox', { name: 'Row order' }).click();
    await page.getByRole('option', { name: 'Oldest first' }).click();
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ row_order: 'oldest-first' }));
  });
});

describe('FormatEditor: amount includes commission', () => {
  const withFee: WizardField[] = [
    ...fields.map((field) => (field.key === 'sum' ? { ...field, number: true as const } : field)),
    { key: 'fee', label: 'Commission', required: false, commission: true, number: true },
    { key: 'price', label: 'Price', required: false, number: true },
  ];
  const cardFormatWithAFeeColumnNoStepMapsYet: StatementFormat = {
    ...cardFormat,
    header: [...cardFormat.header, 'Fee'],
  };
  const checkbox = (dialog: Locator) => dialog.getByRole('checkbox', { name: 'Amount includes commission' });

  it('Filter of a step offers it while the step maps the amount and the commission, keeps it, and saves it', async () => {
    const onSave = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await editor({ format: cardFormatWithAFeeColumnNoStepMapsYet, fields: withFee, onSave });
    await toSteps(dialog);
    await lineButton(dialog, 'Operations', 'Edit').click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).toBeVisible();
    await expect.element(checkbox(dialog)).not.toBeInTheDocument();

    await dialog.getByRole('button', { name: 'Back' }).click();
    await choose(dialog, 'Column for Commission', 'Fee');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect
      .element(
        dialog.getByText(
          'The commission is taken out of the amount: -1010 with a commission of 10 is imported as -1000.',
        ),
      )
      .toBeVisible();
    await checkbox(dialog).click();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(checkbox(dialog)).toBeChecked();
    await finishStep(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        steps: [
          {
            ...cardFormat.steps[0],
            columns: { ...cardFormat.steps[0].columns, Fee: 'fee' },
            amount_includes_commission: true,
          },
          cardFormat.steps[1],
        ],
      }),
    );
  });

  it('is disabled under Absolute, Only negative, and Non-positive, and the step is saved without it then', async () => {
    const onSave = vi.fn(() => Promise.resolve({ ok: true as const }));
    const dialog = await editor({ format: cardFormatWithAFeeColumnNoStepMapsYet, fields: withFee, onSave });
    await toSteps(dialog);
    await lineButton(dialog, 'Operations', 'Edit').click();
    await choose(dialog, 'Column for Commission', 'Fee');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await checkbox(dialog).click();
    for (const sign of ['Absolute', 'Only negative', 'Non-positive']) {
      await choose(dialog, 'Amount', sign);
      await expect.element(checkbox(dialog)).toBeDisabled();
      await expect.element(checkbox(dialog)).toBeChecked();
      await expect.element(dialog.getByText('Not available while Amount removes the minus.')).toBeVisible();
    }
    await finishStep(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    const [saved] = onSave.mock.lastCall as unknown as [StatementFormat];
    expect(saved.steps[0]).not.toHaveProperty('amount_includes_commission');
    expect(saved.steps[0].sign).toBe('non-positive');
  });

  it('the details of a step in the steps list show Includes commission next to its sign', async () => {
    const included: StatementFormat = {
      ...cardFormatWithAFeeColumnNoStepMapsYet,
      steps: [
        {
          ...cardFormat.steps[0],
          columns: { ...cardFormat.steps[0].columns, Fee: 'fee' },
          amount_includes_commission: true,
        },
        cardFormat.steps[1],
      ],
    };
    const dialog = await editor({ format: included, fields: withFee });
    await toSteps(dialog);
    const footer = async (name: string) => {
      const line = dialog.getByRole('table', { name: 'Steps' }).getByRole('row').filter({ hasText: name });
      await line.getByRole('cell', { name, exact: true }).click();
      const opened = dialog.element().querySelector('tr[data-expanded-key]') as HTMLElement;
      return opened.querySelector('[role="group"][aria-label="Filter"] footer')?.textContent;
    };
    expect(await footer('Operations')).toBe('Sign:As isIncludes commission');
    expect(await footer('Fees')).toBe('Sign:Invert');
  });

  const withAnAccountOfAnotherInstitutionWhenWallet: WizardField[] = withFee.map((field) =>
    field.account
      ? {
          ...field,
          control: { start: '', render: () => null, text: String, otherSide: (text: string) => text === 'Wallet' },
        }
      : field,
  );
  const payer = (dialog: Locator) => dialog.getByRole('group', { name: 'Commission paid by' });
  const option = (dialog: Locator, name: string) => payer(dialog).getByRole('radio', { name });
  const feeColumns = { ...cardFormat.steps[0].columns, Fee: 'fee' };
  const mapOpenOfTheOneStepThatMapsTheCommission = async (step: Partial<StatementFormat['steps'][number]>) => {
    const onSave = vi.fn(() => Promise.resolve({ ok: true as const }));
    const format = {
      ...cardFormatWithAFeeColumnNoStepMapsYet,
      steps: [{ ...cardFormat.steps[0], columns: feeColumns, ...step }],
    };
    const dialog = await editor({ format, fields: withAnAccountOfAnotherInstitutionWhenWallet, onSave });
    await toSteps(dialog);
    await lineButton(dialog, 'Operations', 'Edit').click();
    const next = () => dialog.getByRole('button', { name: 'Next' }).click();
    const back = () => dialog.getByRole('button', { name: 'Back' }).click();
    const setAccount = (name: string) => dialog.getByRole('textbox', { name: 'Value for Account' }).fill(name);
    const stepAsSavedAfterFinishingAndSaving = async () => {
      await finishStep(dialog);
      await next();
      await dialog.getByRole('button', { name: 'Save' }).click();
      const [given] = onSave.mock.lastCall as unknown as [StatementFormat];
      return given.steps[0];
    };
    return { dialog, next, back, setAccount, stepAsSavedAfterFinishingAndSaving };
  };

  it('Commission paid by shows while the checkbox is ticked, with an example of each choice, and starts with This account', async () => {
    const { dialog, next, stepAsSavedAfterFinishingAndSaving } = await mapOpenOfTheOneStepThatMapsTheCommission({});
    await next();
    await expect.element(checkbox(dialog)).toBeVisible();
    await expect.element(payer(dialog)).not.toBeInTheDocument();
    await checkbox(dialog).click();
    await expect.element(option(dialog, 'This account')).toBeChecked();
    await expect
      .element(dialog.getByText('This account: -1010 with a commission of 10 is imported as -1000.'))
      .toBeVisible();
    await expect
      .element(
        dialog.getByText('The other side: 1010 with a commission of 10 is imported as 1000, without the commission.'),
      )
      .toBeVisible();
    const step = await stepAsSavedAfterFinishingAndSaving();
    expect(step.amount_includes_commission).toBe(true);
    expect(step).not.toHaveProperty('commission_paid_by');
  });

  it('it starts with The other side on an account of another institution, set before the checkbox is ticked', async () => {
    const { dialog, next, stepAsSavedAfterFinishingAndSaving } = await mapOpenOfTheOneStepThatMapsTheCommission({
      fixed: { acct: 'Wallet' },
    });
    await next();
    await checkbox(dialog).click();
    await expect.element(option(dialog, 'The other side')).toBeChecked();
    expect((await stepAsSavedAfterFinishingAndSaving()).commission_paid_by).toBe('other-side');
  });

  it('it follows the account of a ticked step until it is chosen by hand, also in a step saved before', async () => {
    const { dialog, next, back, setAccount, stepAsSavedAfterFinishingAndSaving } =
      await mapOpenOfTheOneStepThatMapsTheCommission({
        fixed: { acct: 'Black' },
        amount_includes_commission: true,
      });
    await setAccount('Wallet');
    await next();
    await expect.element(option(dialog, 'The other side')).toBeChecked();
    await option(dialog, 'This account').click();
    await back();
    await setAccount('Black');
    await setAccount('Wallet');
    await next();
    await expect.element(option(dialog, 'This account')).toBeChecked();
    await checkbox(dialog).click();
    await checkbox(dialog).click();
    await expect.element(option(dialog, 'This account')).toBeChecked();
    expect(await stepAsSavedAfterFinishingAndSaving()).not.toHaveProperty('commission_paid_by');

    const reopenTheSavedStepWhereTheChoiceAgainstTheAccountStays = async () => {
      await dialog.getByRole('button', { name: 'Back' }).click();
      await lineButton(dialog, 'Operations', 'Edit').click();
      await next();
    };
    await reopenTheSavedStepWhereTheChoiceAgainstTheAccountStays();
    await expect.element(option(dialog, 'This account')).toBeChecked();
  });

  it('a step of another institution stored without the value stays This account', async () => {
    const { dialog, next, stepAsSavedAfterFinishingAndSaving } = await mapOpenOfTheOneStepThatMapsTheCommission({
      fixed: { acct: 'Wallet' },
      amount_includes_commission: true,
    });
    await next();
    await expect.element(option(dialog, 'This account')).toBeChecked();
    expect(await stepAsSavedAfterFinishingAndSaving()).not.toHaveProperty('commission_paid_by');
  });

  it('The other side can be chosen on an own account, and takes a sign rule that removes the minus', async () => {
    const { dialog, next, stepAsSavedAfterFinishingAndSaving } = await mapOpenOfTheOneStepThatMapsTheCommission({
      amount_includes_commission: true,
    });
    await next();
    await choose(dialog, 'Amount', 'Absolute');
    await expect.element(checkbox(dialog)).toBeDisabled();
    await option(dialog, 'The other side').click();
    await expect.element(checkbox(dialog)).toBeEnabled();
    await expect.element(dialog.getByText('Not available while Amount removes the minus.')).not.toBeInTheDocument();
    expect(await stepAsSavedAfterFinishingAndSaving()).toMatchObject({
      sign: 'absolute',
      amount_includes_commission: true,
      commission_paid_by: 'other-side',
    });
  });

  it('the details of a step whose commission the other side paid say so', async () => {
    const step = { amount_includes_commission: true, commission_paid_by: 'other-side' as const };
    const { dialog, back } = await mapOpenOfTheOneStepThatMapsTheCommission(step);
    await back();
    await dialog.getByRole('cell', { name: 'Operations', exact: true }).click();
    await expect.element(dialog.getByText('Includes commission paid by the other side')).toBeVisible();
  });
});

describe('FormatEditor: a calculated amount', () => {
  const withFee: WizardField[] = [
    ...fields.map((field) => (field.key === 'sum' ? { ...field, number: true as const } : field)),
    { key: 'fee', label: 'Commission', required: false, commission: true, number: true },
    { key: 'price', label: 'Price', required: false, number: true },
  ];
  const tradesFile = new File(
    [
      [
        'Date,Quantity,Price,Gross,Fee',
        '2026-03-01,50,10,-545,-3.27',
        '2026-03-02,-20,11,239.8,-3.27',
        '2026-03-03,5,,-60,-1',
      ].join('\n'),
    ],
    'trades.csv',
    { type: 'text/csv' },
  );
  const tradesFormat: StatementFormat = {
    name: 'Eastbroker',
    institution_id: 7,
    account: 'Black',
    header: ['Date', 'Quantity', 'Price', 'Gross', 'Fee'],
    steps: [{ name: 'Trades', filters: [], columns: { Date: 'day' }, fixed: {}, sign: 'invert' }],
  };
  const calculatedFormat: StatementFormat = {
    ...tradesFormat,
    steps: [
      {
        ...tradesFormat.steps[0],
        calculated: {
          sum: { multiply: ['Quantity', 'Price'] },
          fee: { multiply: ['Quantity', 'Price', 'Fee'], divide: ['Gross'] },
        },
      },
    ],
  };

  const openStepOf = async (dialog: Locator) => {
    await toSteps(dialog);
    await lineButton(dialog, 'Trades', 'Edit').click();
  };

  const calculation = (dialog: Locator, field: string) =>
    dialog.getByRole('group', { name: `Calculation of ${field}` });

  it('Map calculates the amount from chosen columns, shows the formula, and Save keeps it', async () => {
    const onSave = vi.fn<FormatEditorProps['onSave']>(() => Promise.resolve({ ok: true }));
    const dialog = await editor({ fields: withFee, format: tradesFormat, onSave });
    await openStepOf(dialog);
    await expect.element(dialog.getByText('Please map all required fields: Amount')).toBeVisible();

    await choose(dialog, 'Column for Amount', 'Calculate a value');
    await expect.element(dialog.getByText('Please map all required fields: Amount')).toBeVisible();
    const amount = calculation(dialog, 'Amount');
    await expect.element(amount.getByText('Calculated for every row')).toBeVisible();
    await choose(amount, 'Column 1', 'Quantity');
    await choose(amount, 'Column 2', 'Price');
    await expect.element(dialog.getByText('Amount = Quantity × Price', { exact: true })).toBeVisible();
    await expect.element(dialog.getByText('Not imported: Gross, Fee')).toBeVisible();

    await amount.getByRole('button', { name: 'Add column' }).click();
    await choose(amount, 'Column 3', 'Gross');
    await choose(amount, 'Operation 2', '÷');
    await expect.element(dialog.getByText('Amount = Quantity × Price ÷ Gross', { exact: true })).toBeVisible();
    await amount.getByRole('button', { name: 'Remove column' }).nth(2).click();
    await expect.element(dialog.getByText('Amount = Quantity × Price', { exact: true })).toBeVisible();

    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).toHaveTextContent('Invert');
    await finishStep(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(onSave.mock.lastCall?.[0].steps).toEqual([
      { ...tradesFormat.steps[0], calculated: { sum: { multiply: ['Quantity', 'Price'] } } },
    ]);
  });

  it('a calculated column can still be mapped to a field, and another source of the field drops the calculation', async () => {
    const onSave = vi.fn<FormatEditorProps['onSave']>(() => Promise.resolve({ ok: true }));
    const dialog = await editor({ fields: withFee, format: calculatedFormat, onSave });
    await openStepOf(dialog);
    await choose(dialog, 'Column for Description', 'Quantity');
    await choose(dialog, 'Column for Commission', 'Fee');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await finishStep(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(onSave.mock.lastCall?.[0].steps[0]).toMatchObject({
      columns: { Date: 'day', Quantity: 'memo', Fee: 'fee' },
      calculated: { sum: { multiply: ['Quantity', 'Price'] } },
    });
    expect(onSave.mock.lastCall?.[0].steps[0].calculated).not.toHaveProperty('fee');
  });

  it('Calculate a value starts with the column the field was mapped to, and only number fields offer it', async () => {
    const mapped = { ...tradesFormat, steps: [{ ...tradesFormat.steps[0], columns: { Date: 'day', Gross: 'sum' } }] };
    const dialog = await editor({ fields: withFee, format: mapped });
    await openStepOf(dialog);
    await choose(dialog, 'Column for Amount', 'Calculate a value');
    await expect.element(dialog.getByText('Amount = Gross', { exact: true })).toBeVisible();
    await dialog.getByRole('combobox', { name: 'Column for Description' }).click();
    await expect.element(page.getByRole('option', { name: 'Set a value' })).toBeVisible();
    expect(page.getByRole('option', { name: 'Calculate a value' }).elements()).toEqual([]);
  });

  it('a stored calculation opens as its chain, and another number field takes one with two columns divided by', async () => {
    const onSave = vi.fn<FormatEditorProps['onSave']>(() => Promise.resolve({ ok: true }));
    const dialog = await editor({ fields: withFee, format: calculatedFormat, onSave });
    await openStepOf(dialog);
    const fee = calculation(dialog, 'Commission');
    const shown = [...fee.element().querySelectorAll('[role=combobox]')].map((each) => each.textContent);
    expect(shown).toEqual(['Quantity', '×', 'Price', '×', 'Fee', '÷', 'Gross']);

    await choose(dialog, 'Column for Price', 'Calculate a value');
    const price = calculation(dialog, 'Price');
    await choose(price, 'Column 1', 'Gross');
    await choose(price, 'Operation 1', '÷');
    await choose(price, 'Column 2', 'Quantity');
    await price.getByRole('button', { name: 'Add column' }).click();
    await choose(price, 'Operation 2', '÷');
    await choose(price, 'Column 3', 'Fee');
    await expect.element(dialog.getByText('Price = Gross ÷ Quantity ÷ Fee', { exact: true })).toBeVisible();
    await fee.getByRole('button', { name: 'Remove column' }).first().click();
    await expect.element(dialog.getByText('Commission = Price × Fee ÷ Gross', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await finishStep(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect(onSave.mock.lastCall?.[0].steps[0].calculated).toEqual({
      sum: { multiply: ['Quantity', 'Price'] },
      fee: { multiply: ['Price', 'Fee'], divide: ['Gross'] },
      price: { multiply: ['Gross'], divide: ['Quantity', 'Fee'] },
    });
  });

  it('the preview shows the amounts and the commissions the app answers, and says where one cannot be calculated', async () => {
    const previewAmounts = vi.fn<NonNullable<FormatEditorProps['previewAmounts']>>((_, field) =>
      Promise.resolve(field === 'fee' ? [3, 3, null] : [-500, 220, null]),
    );
    const dialog = await editor({ fields: withFee, format: calculatedFormat, sample: tradesFile, previewAmounts });
    await toSteps(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    const preview = dialog.getByRole('region', { name: 'Trades' });
    await expect.element(preview.getByText('-500')).toBeVisible();
    const cells = [...preview.element().querySelectorAll('tr')].map((line) =>
      [...line.querySelectorAll('th, td')].map((cell) => cell.textContent),
    );
    expect(cells).toEqual([
      ['Date', 'Amount', 'Commission'],
      ['2026-03-01', '-500', '3'],
      ['2026-03-02', '220', '3'],
      ['2026-03-03', 'Cannot be calculated', 'Cannot be calculated'],
    ]);
    expect(previewAmounts.mock.lastCall?.[0].calculated).toMatchObject({
      sum: { multiply: ['Quantity', 'Price'], sign: 'invert' },
    });
  });

  it('the details of a step show the formula of a calculated field', async () => {
    const dialog = await editor({ fields: withFee, format: calculatedFormat });
    await toSteps(dialog);
    await dialog.getByRole('row').filter({ hasText: 'Trades' }).click();
    const map = dialog.getByRole('group', { name: 'Map' });
    await expect.element(map.getByText('Quantity × Price', { exact: true })).toBeVisible();
    await expect.element(map.getByText('Quantity × Price × Fee ÷ Gross', { exact: true })).toBeVisible();
  });
});
