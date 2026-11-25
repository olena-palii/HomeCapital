import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { page } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import type { ImportResult } from '@services';
import { Checkbox, DateField } from '../../../src/components/base';
import { ImportWizard } from '../../../src/components/data';
import type { ImportWizardProps } from '../../../src/components/data';

const fields = [
  { key: 'name', label: 'Name', required: true },
  { key: 'type', label: 'Type', required: false },
  { key: 'color', label: 'Color', required: false },
];

/** An `ImportResult` with these counts and nothing failed or skipped unless given. */
const importResult = (counts: Partial<ImportResult> = {}): ImportResult => ({
  imported: 0,
  updated: 0,
  duplicates: 0,
  duplicateRows: [],
  failed: 0,
  failedRows: [],
  dateFormat: 'YYYY-MM-DD',
  numberFormat: { decimal: '.', group: '' },
  created: {},
  ...counts,
});

/** A wizard with these fields; the callbacks are spies unless given. */
function wizard(props: Partial<ImportWizardProps> = {}) {
  return (
    <ImportWizard
      recordName="category"
      fields={fields}
      onImport={vi.fn(() => Promise.resolve(importResult({ imported: 1 })))}
      onDownload={vi.fn(() =>
        Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/x.csv' } }),
      )}
      onClose={vi.fn()}
      {...props}
    />
  );
}

/** A CSV file with this text, as UTF-8. */
const csvFile = (text: string, name = 'categories.csv') => new File([text], name, { type: 'text/csv' });

const categoriesCsv = 'Name,Type\nFood,expenses\nVat,taxes\n';

/** The steps of the indicator: name, whether current, whether marked done with a check. */
function steps(dialog: Element) {
  return [...dialog.querySelectorAll('[aria-label="Import steps"] li')].map((step) => ({
    name: step.textContent,
    current: step.getAttribute('aria-current') === 'step',
    done: step.querySelector('.lucide-circle-check-big') !== null,
  }));
}

/** Drops these files on the drop area of the wizard. */
function drop(dialog: Element, files: File[]) {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  const area = [...dialog.querySelectorAll('p')].find((p) => p.textContent === 'Drop your CSV file here');
  area?.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
}

/** Text of ASCII and Cyrillic letters (А-я) as Windows-1251 bytes. */
const cp1251 = (text: string) =>
  Uint8Array.from(text, (char) => {
    const code = char.charCodeAt(0);
    return code >= 0x410 && code <= 0x44f ? code - 0x410 + 0xc0 : code;
  });

/** Picks an option of a dropdown in the wizard; the list opens outside the dialog. */
async function choose(dialog: Locator, dropdown: string, option: string) {
  await dialog.getByRole('combobox', { name: dropdown }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** Opens this file and goes on to Result: through Map and Confirm, then Import. */
async function importFile(dialog: Locator, text = categoriesCsv) {
  await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(text));
  await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByRole('button', { name: 'Import' }).click();
}

/** The message box with this title. */
async function messageBox(dialog: Locator, title: string) {
  await expect.element(dialog.getByText(title)).toBeVisible();
  return dialog.getByText(title).element().closest('[role="status"], [role="alert"]') as HTMLElement;
}

describe('ImportWizard', () => {
  it('the step indicator fits the dialog and shows the current step, completed steps with a check, and the future steps, with chevrons between them', async () => {
    // The dialog at its full 512px, as in the app window.
    await page.viewport(1024, 768);
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await expect.element(dialog).toBeVisible();

    expect(steps(dialog.element())).toEqual([
      { name: '1Upload', current: true, done: false },
      { name: '2Map', current: false, done: false },
      { name: '3Confirm', current: false, done: false },
      { name: '4Result', current: false, done: false },
    ]);
    const indicator = dialog.element().querySelector('[aria-label="Import steps"]') as HTMLElement;
    expect(indicator.scrollWidth).toBeLessThanOrEqual(indicator.clientWidth);
    // Between the steps: a grey chevron, the same whatever the state.
    const between = [...indicator.querySelectorAll(':scope > [aria-hidden]')];
    expect(between.map((mark) => mark.classList.contains('lucide-chevron-right'))).toEqual([true, true, true]);

    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    await expect.element(dialog.getByRole('button', { name: 'Next' })).toBeVisible();

    expect(steps(dialog.element())).toEqual([
      { name: 'Upload', current: false, done: true },
      { name: '2Map', current: true, done: false },
      { name: '3Confirm', current: false, done: false },
      { name: '4Result', current: false, done: false },
    ]);
  });

  it('given a file, opens on Map with it read, as if it was dropped', async () => {
    const screen = await render(wizard({ file: csvFile(categoriesCsv, 'sample.csv') }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await expect.element(dialog.getByText('sample.csv')).toBeVisible();
    await expect.element(dialog.getByText('2 columns detected')).toBeVisible();
    expect(steps(dialog.element()).find((step) => step.current)?.name).toBe('2Map');
  });

  it('a dropped file that is not CSV shows "Only CSV files can be imported."; a CSV file then removes the text', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();
    await expect.element(dialog.getByText('One .csv file, comma, semicolon, tab, or pipe separated')).toBeVisible();

    drop(dialog.element(), [new File(['x'], 'notes.txt', { type: 'text/plain' })]);
    await expect.element(dialog.getByText('Only CSV files can be imported.')).toBeVisible();

    drop(dialog.element(), [csvFile(categoriesCsv)]);
    await expect.element(dialog.getByText('2 columns detected')).toBeVisible();
    await expect.element(dialog.getByText('Only CSV files can be imported.')).not.toBeInTheDocument();
  });

  it('of several dropped files opens the first CSV one, matching the extension ignoring case', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();

    drop(dialog.element(), [
      new File(['x'], 'notes.txt'),
      csvFile('Name,Type,Color\nFood,expenses,#2563eb\n', 'FIRST.CSV'),
      csvFile(categoriesCsv, 'second.csv'),
    ]);

    await expect.element(dialog.getByText('FIRST.CSV')).toBeVisible();
    await expect.element(dialog.getByText('3 columns detected')).toBeVisible();
  });

  it.each([
    ['an empty file', '', 'The file is empty.'],
    ['a file of empty lines', '\n\n\n', 'The file is empty.'],
    ['a file with only a header', 'Name,Type\n', 'The file has no rows to import.'],
  ])('%s stays on Upload with its message', async (_case, text, message) => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(text));

    await expect.element(dialog.getByText(message)).toBeVisible();
    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();
  });

  it('a file dragged over the drop area highlights its border until it leaves the area, also over the text inside', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();
    const text = dialog.getByText('Drop your CSV file here').element();
    const area = text.parentElement!;
    const border = () => getComputedStyle(area).borderColor;
    const drag = (type: string, target: Element, relatedTarget: Element | null) =>
      target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, relatedTarget }));
    const idle = border();

    drag('dragover', area, null);
    await expect.poll(border).not.toBe(idle);
    const over = border();

    drag('dragleave', area, text);
    drag('dragover', text, null);
    drag('dragleave', text, area);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(border()).toBe(over);

    drag('dragleave', area, document.body);
    await expect.poll(border).toBe(idle);
  });

  it('a file that cannot be read stays on Upload with "The file could not be read."', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();
    const unreadable = csvFile(categoriesCsv);
    unreadable.arrayBuffer = () => Promise.reject(new DOMException('Gone', 'NotReadableError'));

    drop(dialog.element(), [unreadable]);

    await expect.element(dialog.getByText('The file could not be read.')).toBeVisible();
    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();
  });

  it('Map shows the file name, the number of columns, and the detected separator and encoding', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    const file = new File([cp1251('Name;Type;Color\nОренда;expenses;#2563eb\n')], 'bank.csv');
    await userEvent.upload(dialog.getByLabelText('CSV file'), file);

    await expect.element(dialog.getByText('bank.csv')).toBeVisible();
    await expect.element(dialog.getByText('3 columns detected')).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Separator' })).toHaveTextContent('Semicolon ;');
    await expect
      .element(dialog.getByRole('combobox', { name: 'Encoding' }))
      .toHaveTextContent('Windows-1251 (Cyrillic)');
  });

  it('a new separator or encoding reads the file again and maps it from scratch, dropping manual choices', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile('Name;Type\nFood;expenses\n'));
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Type' })).toHaveTextContent('Type');

    await choose(dialog, 'Separator', 'Comma ,');
    await expect.element(dialog.getByText('1 column detected')).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Type' })).toHaveTextContent('Do not import');
    await expect.element(dialog.getByText('Not imported: Name;Type')).toBeVisible();

    await choose(dialog, 'Separator', 'Semicolon ;');
    await expect.element(dialog.getByText('2 columns detected')).toBeVisible();
    await choose(dialog, 'Column for Type', 'Do not import');
    await choose(dialog, 'Column for Color', 'Set a value');
    await dialog.getByRole('textbox', { name: 'Value for Color' }).fill('#000000');
    await choose(dialog, 'Encoding', 'Windows-1252 (Western)');

    await expect.element(dialog.getByRole('combobox', { name: 'Column for Type' })).toHaveTextContent('Type');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Color' })).toHaveTextContent('Do not import');
    await expect.element(dialog.getByRole('textbox', { name: 'Value for Color' })).not.toBeInTheDocument();
    await expect
      .element(dialog.getByRole('combobox', { name: 'Encoding' }))
      .toHaveTextContent('Windows-1252 (Western)');
  });

  it('with one column, warns "Only one column was found. Check the separator."', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    const warning = dialog.getByText('Only one column was found. Check the separator.');
    await expect.element(dialog.getByText('2 columns detected')).toBeVisible();
    await expect.element(warning).not.toBeInTheDocument();

    await choose(dialog, 'Separator', 'Pipe |');

    await expect.element(warning).toBeVisible();
    expect(warning.element().closest('[role="status"]')).not.toBeNull();
  });

  it('the mapping message is success "All required fields are mapped" or warning "Please map all required fields: …"', async () => {
    const screen = await render(
      wizard({ fields: [...fields, { key: 'mandatory', label: 'Mandatory', required: true }] }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile('Name,Type,Mandatory\nFood,expenses,yes\n'));

    const success = dialog.getByText('All required fields are mapped');
    await expect.element(success).toBeVisible();
    expect(success.element().closest('[role="status"]')?.querySelector('.lucide-circle-check-big')).not.toBeNull();

    await choose(dialog, 'Column for Mandatory', 'Do not import');
    await choose(dialog, 'Column for Name', 'Do not import');

    const warning = dialog.getByText('Please map all required fields: Name, Mandatory');
    await expect.element(warning).toBeVisible();
    expect(warning.element().closest('[role="status"]')?.querySelector('.lucide-triangle-alert')).not.toBeNull();
  });

  it('Map lists every field once, required ones first read "Name *", each with the column mapped to it', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile('Type,Note,Name\nexpenses,x,Food\n'));

    await expect.element(dialog.getByText('Map category fields to CSV columns')).toBeVisible();
    const list = dialog.getByRole('list').last().element();
    expect([...list.querySelectorAll('li')].map((row) => row.querySelector('span')?.textContent)).toEqual([
      'Name *',
      'Type',
      'Color',
    ]);
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Name' })).toHaveTextContent('Name');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Type' })).toHaveTextContent('Type');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Color' })).toHaveTextContent('Do not import');
    await expect.element(dialog.getByText('Not imported: Note')).toBeVisible();
  });

  it('the dropdown of a field offers Do not import, Set a value, and every column; a column mapped to another field is disabled', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile('Name,Kind\nFood,expenses\n'));

    await dialog.getByRole('combobox', { name: 'Column for Type' }).click();

    const options = page.getByRole('option');
    expect(options.elements().map((option) => option.textContent)).toEqual([
      'Do not import',
      'Set a value',
      'Name',
      'Kind',
    ]);
    await expect.element(page.getByRole('option', { name: 'Name' })).toHaveAttribute('aria-disabled', 'true');
    await expect.element(page.getByRole('option', { name: 'Kind' })).not.toHaveAttribute('aria-disabled');
    await page.getByRole('option', { name: 'Kind' }).click();

    await expect.element(dialog.getByRole('combobox', { name: 'Column for Type' })).toHaveTextContent('Kind');
    await expect.element(dialog.getByText('Not imported: Kind')).not.toBeInTheDocument();
  });

  it('"Do not import" leaves the column of a field out of the import', async () => {
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 2 })));
    const screen = await render(wizard({ onImport }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));

    await choose(dialog, 'Column for Type', 'Do not import');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();

    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall?.[1]).toEqual({ Name: 'name' });
  });

  it('"Set a value" gives a field one value typed for every row: it counts as mapped, shows in the preview, and is imported as a column', async () => {
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 2 })));
    const screen = await render(
      wizard({ onImport, fields: [...fields, { key: 'target', label: 'Target', required: true }] }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    await expect.element(dialog.getByText('Please map all required fields: Target')).toBeVisible();

    await choose(dialog, 'Column for Target', 'Set a value');
    // Nothing typed yet: the field is still missing.
    await expect.element(dialog.getByText('Please map all required fields: Target')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Value for Target' }).fill('taxes');
    await expect.element(dialog.getByText('All required fields are mapped')).toBeVisible();
    // A field with a column takes the value instead, and its column is free again.
    await choose(dialog, 'Column for Type', 'Set a value');
    await dialog.getByRole('textbox', { name: 'Value for Type' }).fill('fees');
    await expect.element(dialog.getByText('Not imported: Type')).toBeVisible();

    await dialog.getByRole('button', { name: 'Next' }).click();
    const table = dialog.getByRole('table').element();
    expect([...table.querySelectorAll('th')].map((cell) => cell.textContent)).toEqual(['Name', 'Type', 'Target']);
    expect([...table.querySelectorAll('tbody tr')].map((row) => [...row.children].map((c) => c.textContent))).toEqual([
      ['Food', 'fees', 'taxes'],
      ['Vat', 'fees', 'taxes'],
    ]);

    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall).toEqual([
      [
        ['Name', 'Type', 'Type (2)', 'Target'],
        ['Food', 'expenses', 'fees', 'taxes'],
        ['Vat', 'taxes', 'fees', 'taxes'],
      ],
      { Name: 'name', 'Type (2)': 'type', Target: 'target' },
    ]);
  });

  it('"Set a value" adds a second line to the row of the field: "Value for every row" on the left, the input on the right', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));

    await choose(dialog, 'Column for Color', 'Set a value');

    const input = dialog.getByRole('textbox', { name: 'Value for Color' });
    await expect.element(input).toBeVisible();
    const row = input.element().closest('li')!;
    const [first, second] = [...row.children];
    expect(first.firstElementChild?.textContent).toBe('Color');
    expect(second.firstElementChild?.textContent).toBe('Value for every row');
    const select = dialog.getByRole('combobox', { name: 'Column for Color' }).element();
    // Under the dropdown of the field, and starting where the dropdown of a field starts at the latest.
    expect(input.element().getBoundingClientRect().top).toBeGreaterThan(select.getBoundingClientRect().bottom);
    expect(second.firstElementChild!.getBoundingClientRect().left).toBe(
      first.firstElementChild!.getBoundingClientRect().left,
    );
  });

  it('a field with its own control shows it for a value set by hand: it starts with its start value, and its text is imported', async () => {
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 2 })));
    const mandatory = {
      key: 'mandatory',
      label: 'Mandatory',
      required: true,
      control: {
        start: false,
        render: ({ value, onChange }: { value: unknown; onChange: (value: unknown) => void }) => (
          <Checkbox label="Mandatory" checked={value === true} onChange={onChange} />
        ),
        text: (value: unknown) => (value ? 'yes' : 'no'),
      },
    };
    const screen = await render(wizard({ onImport, fields: [...fields, mandatory] }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    await expect.element(dialog.getByText('Please map all required fields: Mandatory')).toBeVisible();

    await choose(dialog, 'Column for Mandatory', 'Set a value');

    // The start value is a value: the field is mapped at once.
    await expect.element(dialog.getByText('All required fields are mapped')).toBeVisible();
    const value = dialog.getByRole('group', { name: 'Value for Mandatory' });
    await expect.element(value.getByRole('checkbox', { name: 'Mandatory' })).not.toBeChecked();
    await expect.element(dialog.getByRole('textbox', { name: 'Value for Mandatory' })).not.toBeInTheDocument();
    await value.getByRole('checkbox', { name: 'Mandatory' }).click();

    await dialog.getByRole('button', { name: 'Next' }).click();
    const cells = () =>
      [...dialog.getByRole('table').element().querySelectorAll('tbody tr')].map(
        (row) => row.lastElementChild?.textContent,
      );
    expect(cells()).toEqual(['yes', 'yes']);
    // Back shows the control as it was left.
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(value.getByRole('checkbox', { name: 'Mandatory' })).toBeChecked();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();

    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall?.[0]).toEqual([
      ['Name', 'Type', 'Mandatory'],
      ['Food', 'expenses', 'yes'],
      ['Vat', 'taxes', 'yes'],
    ]);
  });

  it('a control of a field hides its own label: the row names it', async () => {
    const date = {
      key: 'date',
      label: 'Date',
      required: false,
      control: {
        start: '2026-03-10',
        render: ({ value, onChange }: { value: unknown; onChange: (value: unknown) => void }) => (
          <DateField label="Date" required value={value as string} onChange={onChange} />
        ),
        text: (value: unknown) => String(value),
      },
    };
    const screen = await render(wizard({ fields: [...fields, date] }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));

    await choose(dialog, 'Column for Date', 'Set a value');

    const value = dialog.getByRole('group', { name: 'Value for Date' });
    const input = value.getByRole('textbox', { name: /Date/ });
    await expect.element(input).toBeVisible();
    // The label is still the name of the input, and takes no room above it.
    const label = value.element().querySelector('label')!;
    expect(label.getBoundingClientRect().height).toBeLessThanOrEqual(1);
  });

  it('Next with a required field missing stays on Map and shows the message as an error', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile('Title,Type\nFood,expenses\n'));
    await expect.element(dialog.getByRole('status').getByText('Please map all required fields: Name')).toBeVisible();

    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Please map all required fields: Name');
    await expect.element(dialog.getByRole('button', { name: 'Next' })).toBeVisible();
  });

  it('Back on Map returns to Upload', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));

    await dialog.getByRole('button', { name: 'Back' }).click();

    await expect.element(dialog.getByText('Drop your CSV file here')).toBeVisible();
  });

  it('Confirm previews the first 5 rows of the mapped columns in field order, headed by the labels, as in the file', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    const rows = ['Food', 'Rent', 'Vat', 'Fuel', 'Gym', 'Taxi'].map((name, i) => `#00000${i},x,${name},TAX`);
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(`Color,Note,Name,Type\n${rows.join('\n')}\n`));

    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByText('Data Preview (first 5 rows)')).toBeVisible();
    const table = dialog.getByRole('table').element();
    expect([...table.querySelectorAll('th')].map((cell) => cell.textContent)).toEqual(['Name', 'Type', 'Color']);
    expect([...table.querySelectorAll('tbody tr')].map((row) => [...row.children].map((c) => c.textContent))).toEqual([
      ['Food', 'TAX', '#000000'],
      ['Rent', 'TAX', '#000001'],
      ['Vat', 'TAX', '#000002'],
      ['Fuel', 'TAX', '#000003'],
      ['Gym', 'TAX', '#000004'],
    ]);

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByText('4 columns detected')).toBeVisible();
  });

  it('while the import runs, Result shows the spinner, "Importing data...", and the file with its rows, with an empty footer', async () => {
    let finish: (result: ImportResult) => void = () => undefined;
    const onImport = vi.fn(() => new Promise<ImportResult>((resolve) => (finish = resolve)));
    const screen = await render(wizard({ onImport }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);

    await expect.element(dialog.getByText('Importing data...')).toBeVisible();
    await expect.element(dialog.getByText('This may take a few moments')).toBeVisible();
    await expect.element(dialog.getByText('categories.csv · 2 rows')).toBeVisible();
    await expect.element(dialog.getByRole('status', { name: 'Loading' })).toBeVisible();
    expect(
      dialog
        .getByRole('button')
        .elements()
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Close']);
    expect(steps(dialog.element()).find((step) => step.current)?.name).toBe('4Result');
    // The footer stays, empty, as high as with buttons, so the dialog keeps its shape.
    const footer = dialog.element().querySelector('footer');
    expect(footer?.querySelectorAll('button')).toHaveLength(0);
    const emptyHeight = footer?.getBoundingClientRect().height;

    finish(importResult({ imported: 2 }));
    await expect.element(dialog.getByText('Import Successful!')).toBeVisible();
    expect(dialog.element().querySelector('footer')?.getBoundingClientRect().height).toBe(emptyHeight);
  });

  it('a quick import still shows "Importing data..." for at least 400 ms, so it does not flash', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    await dialog.getByRole('button', { name: 'Next' }).click();

    const start = performance.now();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.element(dialog.getByText('Importing data...')).toBeVisible();
    await expect.element(dialog.getByText('Import Successful!')).toBeVisible();

    expect(performance.now() - start).toBeGreaterThanOrEqual(400);
  });

  it('the result shows the lines resultDetails gives for the result after the counts', async () => {
    const onImport = vi.fn(() => Promise.resolve(importResult({ imported: 3 })));
    const resultDetails = vi.fn((result: ImportResult) => [`${result.imported - 1} moved to Taxes`]);
    const screen = await render(wizard({ onImport, resultDetails }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);

    const box = await messageBox(dialog, 'Import Successful!');
    expect([...box.querySelectorAll('p')].map((line) => line.textContent).slice(-2)).toEqual([
      'Successfully imported 3 records',
      '2 moved to Taxes',
    ]);
  });

  it('with skipped duplicates, the success box also shows "N duplicates skipped" and Download Duplicates appears', async () => {
    const duplicateRows = [
      ['Name', 'Type'],
      ['Food', 'expenses'],
    ];
    const onImport = vi.fn(() => Promise.resolve(importResult({ imported: 1, duplicates: 1, duplicateRows })));
    const screen = await render(wizard({ onImport }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);

    const box = await messageBox(dialog, 'Import Successful!');
    expect(box.getAttribute('role')).toBe('status');
    // The large icon in the bright green, the title in the darker one.
    expect(getComputedStyle(box.querySelector('svg')!).color).toBe('rgb(22, 163, 74)');
    expect(box.textContent).toContain('Successfully imported 1 record');
    expect(box.textContent).toContain('1 duplicate skipped');
    await expect.element(dialog.getByRole('button', { name: 'Download Duplicates' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Download Errors' })).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('button', { name: 'Close', exact: true }).last()).toBeVisible();
    expect(steps(dialog.element()).every((step) => step.done)).toBe(true);
  });

  it('with failed rows, shows "Import Completed with Errors!", the downloads before Close, and a danger Result circle', async () => {
    const failedRows = [
      ['Name', 'Type', 'Error'],
      ['', 'expenses', 'Name is required'],
      ['Vat', 'x', 'Invalid type'],
    ];
    const onImport = vi.fn(() =>
      Promise.resolve(importResult({ imported: 3, duplicates: 2, duplicateRows: [['Name']], failed: 2, failedRows })),
    );
    const screen = await render(wizard({ onImport }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);

    const box = await messageBox(dialog, 'Import Completed with Errors!');
    expect(box.getAttribute('role')).toBe('alert');
    // The large icon in the bright red, the title in the darker one.
    expect(getComputedStyle(box.querySelector('svg')!).color).toBe('rgb(220, 38, 38)');
    expect(box.textContent).toContain('Successfully imported 3 records');
    expect(box.textContent).toContain('2 duplicates skipped');
    expect(box.textContent).toContain('2 errors occurred');
    await expect.element(dialog.getByRole('button', { name: 'Download Duplicates' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Download Errors' })).toBeVisible();
    const footer = dialog.element().querySelector('footer');
    expect([...(footer?.querySelectorAll('button') ?? [])].map((button) => button.textContent)).toEqual([
      'Download Duplicates',
      'Download Errors',
      'Close',
    ]);
    const result = dialog.element().querySelector('[aria-label="Import steps"] li:last-child');
    expect(result?.querySelector('.lucide-circle-alert')).not.toBeNull();
    expect(result?.querySelector('.bg-danger')).not.toBeNull();
    expect(
      steps(dialog.element())
        .slice(0, 3)
        .every((step) => step.done),
    ).toBe(true);
  });

  it('a rejected import shows "Import Failed" with its message, a danger Result circle, and only Close', async () => {
    const onImport = vi.fn(() => Promise.reject(new Error('SQLITE_BUSY: database is locked')));
    const onClose = vi.fn();
    const screen = await render(wizard({ onImport, onClose }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);

    const box = await messageBox(dialog, 'Import Failed');
    expect(box.getAttribute('role')).toBe('alert');
    expect(box.textContent).toContain('SQLITE_BUSY: database is locked');
    expect(
      dialog
        .getByRole('button')
        .elements()
        .map((button) => button.textContent || button.getAttribute('aria-label')),
    ).toEqual(['Close', 'Close']);
    const result = dialog.element().querySelector('[aria-label="Import steps"] li:last-child');
    expect(result?.querySelector('.lucide-circle-alert')).not.toBeNull();

    await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
    expect(onClose).toHaveBeenCalled();
  });

  it('Download Duplicates and Download Errors pass their table to onDownload', async () => {
    const duplicateRows = [
      ['Name', 'Type'],
      ['Food', 'expenses'],
    ];
    const failedRows = [
      ['Name', 'Type', 'Error'],
      ['', 'expenses', 'Name is required'],
    ];
    const onImport = vi.fn(() =>
      Promise.resolve(importResult({ imported: 1, duplicates: 1, duplicateRows, failed: 1, failedRows })),
    );
    const onDownload = vi.fn<ImportWizardProps['onDownload']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/x.csv' } }),
    );
    const screen = await render(wizard({ onImport, onDownload }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await importFile(dialog);

    await dialog.getByRole('button', { name: 'Download Duplicates' }).click();
    await dialog.getByRole('button', { name: 'Download Errors' }).click();

    await expect
      .poll(() => onDownload.mock.calls)
      .toEqual([
        ['duplicates', duplicateRows],
        ['errors', failedRows],
      ]);
  });

  it.each([
    [
      'a failed save',
      () => Promise.resolve({ ok: false as const, issues: [{ message: 'EACCES: permission denied' }] }),
    ],
    ['a rejected save', () => Promise.reject(new Error('EACCES: permission denied'))],
  ])('%s names the file that was not saved, the reason, and what to do', async (_case, save) => {
    const onImport = vi.fn(() =>
      Promise.resolve(
        importResult({ duplicates: 1, duplicateRows: [['Name']], failed: 1, failedRows: [['Name', 'Error']] }),
      ),
    );
    const screen = await render(wizard({ onImport, onDownload: vi.fn<ImportWizardProps['onDownload']>(save) }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await importFile(dialog);

    await dialog.getByRole('button', { name: 'Download Errors' }).click();
    const errors = await messageBox(dialog, 'Could not save the rows with errors');
    expect(errors.getAttribute('role')).toBe('alert');
    const lines = [...errors.querySelectorAll('p')].map((line) => line.textContent);
    expect(lines.slice(-2)).toEqual(['EACCES: permission denied', 'Choose another folder and try again.']);

    await dialog.getByRole('button', { name: 'Download Duplicates' }).click();
    await messageBox(dialog, 'Could not save the skipped duplicates');
    await expect.element(dialog.getByText('Could not save the rows with errors')).not.toBeInTheDocument();
  });

  it('a canceled save shows nothing', async () => {
    const onImport = vi.fn(() => Promise.resolve(importResult({ failed: 1, failedRows: [['Name', 'Error']] })));
    const onDownload = vi.fn<ImportWizardProps['onDownload']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: false as const } }),
    );
    const screen = await render(wizard({ onImport, onDownload }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await importFile(dialog);

    await dialog.getByRole('button', { name: 'Download Errors' }).click();

    await expect.poll(() => onDownload.mock.calls.length).toBe(1);
    expect(dialog.getByRole('alert').elements()).toHaveLength(1);
  });

  it('closes at any step: Cancel on Upload, X on Map, Esc on Confirm and while the import runs', async () => {
    const onClose = vi.fn();
    const screen = await render(wizard({ onClose, onImport: () => new Promise<ImportResult>(() => undefined) }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    await dialog.getByRole('button', { name: 'Close' }).click();
    expect(onClose).toHaveBeenCalledTimes(2);

    await dialog.getByRole('button', { name: 'Next' }).click();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(3);

    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.element(dialog.getByText('Importing data...')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(4);
  });
});
