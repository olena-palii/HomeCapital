import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { page } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import type { ImportResult } from '@services';
import { Checkbox, DateField } from '../../../src/components/base';
import { ImportWizard } from '../../../src/components/data';
import type { ImportWizardProps } from '../../../src/components/data';
import { shown } from '../wait';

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
  await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByRole('button', { name: 'Import' }).click();
}

/** The fields of a record with money: Amount is the field whose sign the Amount rule reads. */
const moneyFields: ImportWizardProps['fields'] = [
  { key: 'date', label: 'Date', required: true },
  { key: 'amount', label: 'Amount', required: false, amount: true },
  { key: 'kind', label: 'Kind', required: false },
];

/** A statement: money spent with a minus, money received without. */
const statementCsv = 'Date,Amount,Kind\n2026-01-01,-125.50,Card\n2026-01-02,300,Transfer\n2026-01-03,-7,Fee\n';

/** Opens this file and goes on to Filter. */
async function openFilter(dialog: Locator, text = statementCsv) {
  await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(text, 'statement.csv'));
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect.element(dialog.getByRole('button', { name: 'Add filter' })).toBeVisible();
}

/** A statement of 60 rows: Description has a value of its own in every row, Kind has two values. */
const longCsv = `Description,Kind\n${Array.from({ length: 60 }, (_, i) => `Shop ${i},${i % 2 ? 'Card' : 'Fee'}`).join('\n')}\n`;

/** The names of the options of an open dropdown. */
const optionNames = () =>
  page
    .getByRole('option')
    .elements()
    .map((option) => option.textContent);

/** A statement with two summary rows above its table. */
const summaryCsv = 'Account statement\nOwner,Olena\nDate,Amount,Kind\n2026-01-01,-125.50,Card\n2026-01-02,300,Fee\n';

/** The message box with this title. */
async function messageBox(dialog: Locator, title: string) {
  await expect.element(await shown(dialog.getByText(title))).toBeVisible();
  return dialog.getByText(title).element().closest('[role="status"], [role="alert"]') as HTMLElement;
}

describe('ImportWizard', () => {
  it('the step indicator fits the dialog and shows the current step, completed steps with a check, and the future steps, with chevrons between them', async () => {
    // The dialog at its full width, as in the app window: the wizard is a wide dialog.
    await page.viewport(1024, 768);
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.element().getBoundingClientRect().width).toBe(640);

    expect(steps(dialog.element())).toEqual([
      { name: '1Upload', current: true, done: false },
      { name: '2Map', current: false, done: false },
      { name: '3Filter', current: false, done: false },
      { name: '4Confirm', current: false, done: false },
      { name: '5Result', current: false, done: false },
    ]);
    const indicator = dialog.element().querySelector('[aria-label="Import steps"]') as HTMLElement;
    expect(indicator.scrollWidth).toBeLessThanOrEqual(indicator.clientWidth);
    // Between the steps: a grey chevron, the same whatever the state.
    const between = [...indicator.querySelectorAll(':scope > [aria-hidden]')];
    expect(between.map((mark) => mark.classList.contains('lucide-chevron-right'))).toEqual([true, true, true, true]);

    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    await expect.element(dialog.getByRole('button', { name: 'Next' })).toBeVisible();

    expect(steps(dialog.element())).toEqual([
      { name: 'Upload', current: false, done: true },
      { name: '2Map', current: true, done: false },
      { name: '3Filter', current: false, done: false },
      { name: '4Confirm', current: false, done: false },
      { name: '5Result', current: false, done: false },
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
      { fileName: 'categories.csv', values: {} },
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
    await dialog.getByRole('button', { name: 'Next' }).click();
    const cells = () =>
      [...dialog.getByRole('table').element().querySelectorAll('tbody tr')].map(
        (row) => row.lastElementChild?.textContent,
      );
    expect(cells()).toEqual(['yes', 'yes']);
    // Back shows the control as it was left.
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(value.getByRole('checkbox', { name: 'Mandatory' })).toBeChecked();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();

    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall?.[0]).toEqual([
      ['Name', 'Type', 'Mandatory'],
      ['Food', 'expenses', 'yes'],
      ['Vat', 'taxes', 'yes'],
    ]);
  });

  it('the text of a control follows the values of the other fields set by hand, also when they change later', async () => {
    // Like Investment of a commission: checked and disabled while the type set by hand is "broker".
    const flag = {
      key: 'flag',
      label: 'Flag',
      required: false,
      control: {
        start: false,
        render: ({ value, values }: { value: unknown; values: Record<string, unknown> }) => (
          <Checkbox label="Flag" checked={value === true || values.type === 'broker'} onChange={() => undefined} />
        ),
        text: (value: unknown, values: Record<string, unknown>) =>
          value === true || values.type === 'broker' ? 'yes' : 'no',
      },
    };
    const screen = await render(wizard({ fields: [...fields, flag] }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile('Name\nFood\n'));
    await choose(dialog, 'Column for Flag', 'Set a value');
    await choose(dialog, 'Column for Type', 'Set a value');
    await dialog.getByRole('textbox', { name: 'Value for Type' }).fill('broker');
    await expect.element(dialog.getByRole('checkbox', { name: 'Flag' })).toBeChecked();

    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();

    const cells = [...dialog.getByRole('table').element().querySelectorAll('tbody td')].map((cell) => cell.textContent);
    expect(cells).toEqual(['Food', 'broker', 'yes']);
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

  it('a group with no field mapped has its own message under the required one, and Next stays on Map with it as an error', async () => {
    const screen = await render(wizard({ oneOf: [{ name: 'kind', fields: ['type', 'color'] }] }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile('Title,Note\nFood,red\n'));
    const group = 'Please map at least one kind field: Type, Color';
    const messages = () =>
      [...dialog.element().querySelectorAll('[role="status"], [role="alert"]')].map((box) => box.textContent);
    await expect.element(dialog.getByRole('status').getByText(group)).toBeVisible();
    expect(messages()).toEqual(['Please map all required fields: Name', group]);

    await choose(dialog, 'Column for Name', 'Title');
    await expect.element(dialog.getByText('Please map all required fields: Name')).not.toBeInTheDocument();
    expect(messages()).toEqual([group]);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent(group);

    await choose(dialog, 'Column for Color', 'Note');
    await expect.element(dialog.getByText('All required fields are mapped')).toBeVisible();
    expect(messages()).toEqual(['All required fields are mapped']);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Map category fields to CSV columns')).not.toBeInTheDocument();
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
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByText('4 columns detected')).toBeVisible();
  });

  it('while the import runs, Result shows the spinner, "Importing data...", and the file with its rows, with an empty footer', async () => {
    let finish: (result: ImportResult) => void = () => undefined;
    const onImport = vi.fn(() => new Promise<ImportResult>((resolve) => (finish = resolve)));
    const screen = await render(wizard({ onImport }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);

    await expect.element(await shown(dialog.getByText('Importing data...'))).toBeVisible();
    await expect.element(dialog.getByText('This may take a few moments')).toBeVisible();
    await expect.element(dialog.getByText('categories.csv · 2 rows')).toBeVisible();
    await expect.element(dialog.getByRole('status', { name: 'Loading' })).toBeVisible();
    expect(
      dialog
        .getByRole('button')
        .elements()
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Close']);
    expect(steps(dialog.element()).find((step) => step.current)?.name).toBe('5Result');
    // The footer stays, empty, as high as with buttons, so the dialog keeps its shape.
    const footer = dialog.element().querySelector('footer');
    expect(footer?.querySelectorAll('button')).toHaveLength(0);
    const emptyHeight = footer?.getBoundingClientRect().height;

    finish(importResult({ imported: 2 }));
    await expect.element(await shown(dialog.getByText('Import Successful!'))).toBeVisible();
    expect(dialog.element().querySelector('footer')?.getBoundingClientRect().height).toBe(emptyHeight);
  });

  it('a quick import still shows "Importing data..." for at least 400 ms, so it does not flash', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();

    const start = performance.now();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.element(await shown(dialog.getByText('Importing data...'))).toBeVisible();
    await expect.element(await shown(dialog.getByText('Import Successful!'))).toBeVisible();

    expect(performance.now() - start).toBeGreaterThanOrEqual(400);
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
    expect(getComputedStyle(box.querySelector('svg')!).color).toBe(tokenColor('success'));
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
    expect(getComputedStyle(box.querySelector('svg')!).color).toBe(tokenColor('danger'));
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

    await (await shown(dialog.getByRole('button', { name: 'Download Duplicates' }))).click();
    await (await shown(dialog.getByRole('button', { name: 'Download Errors' }))).click();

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

    await (await shown(dialog.getByRole('button', { name: 'Download Errors' }))).click();
    const errors = await messageBox(dialog, 'Could not save the rows with errors');
    expect(errors.getAttribute('role')).toBe('alert');
    const lines = [...errors.querySelectorAll('p')].map((line) => line.textContent);
    expect(lines.slice(-2)).toEqual(['EACCES: permission denied', 'Choose another folder and try again.']);

    await (await shown(dialog.getByRole('button', { name: 'Download Duplicates' }))).click();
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

    await (await shown(dialog.getByRole('button', { name: 'Download Errors' }))).click();

    await expect.poll(() => onDownload.mock.calls.length).toBe(1);
    expect(dialog.getByRole('alert').elements()).toHaveLength(1);
  });

  it('closes at any step before the import: Cancel on Upload, X on Map, Esc on Confirm', async () => {
    const onClose = vi.fn();
    const screen = await render(wizard({ onClose }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));
    await dialog.getByRole('button', { name: 'Close' }).click();
    expect(onClose).toHaveBeenCalledTimes(2);

    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('does not close while the import runs: X is disabled and Esc does nothing until the outcome shows', async () => {
    let finish: (result: ImportResult) => void = () => undefined;
    const onClose = vi.fn();
    const onImport = vi.fn(() => new Promise<ImportResult>((resolve) => (finish = resolve)));
    const screen = await render(wizard({ onClose, onImport }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);
    await expect.element(await shown(dialog.getByText('Importing data...'))).toBeVisible();

    await expect.element(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    await expect.element(dialog.getByText('Importing data...')).toBeVisible();

    finish(importResult({ imported: 2 }));
    await expect.element(await shown(dialog.getByText('Import Successful!'))).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Close' }).first()).toBeEnabled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Next on Map opens Filter, between Map and Confirm: Next there opens Confirm, Back returns to Map', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));

    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('button', { name: 'Add filter' })).toBeVisible();
    expect(steps(dialog.element())).toEqual([
      { name: 'Upload', current: false, done: true },
      { name: 'Map', current: false, done: true },
      { name: '3Filter', current: true, done: false },
      { name: '4Confirm', current: false, done: false },
      { name: '5Result', current: false, done: false },
    ]);

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByText('2 columns detected')).toBeVisible();

    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Data Preview (first 5 rows)')).toBeVisible();
    expect(steps(dialog.element()).find((step) => step.current)?.name).toBe('4Confirm');

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByRole('button', { name: 'Add filter' })).toBeVisible();
  });

  it('Filter shows the Amount dropdown, "As is" at first, with the seven rules, when the amount field has a column', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);

    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).toHaveTextContent('As is');
    await dialog.getByRole('combobox', { name: 'Amount' }).click();
    expect(
      page
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['As is', 'Absolute', 'Invert', 'Only negative', 'Only positive', 'Non-negative', 'Non-positive']);
    await page.getByRole('option', { name: 'Only negative' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).toHaveTextContent('Only negative');

    // The amount field without a column: not imported, or with a value set by hand.
    await dialog.getByRole('button', { name: 'Back' }).click();
    await choose(dialog, 'Column for Amount', 'Do not import');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('button', { name: 'Add filter' })).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).not.toBeInTheDocument();

    await dialog.getByRole('button', { name: 'Back' }).click();
    await choose(dialog, 'Column for Amount', 'Set a value');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('button', { name: 'Add filter' })).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).not.toBeInTheDocument();
  });

  it('a wizard without an amount field shows no Amount dropdown on Filter', async () => {
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile('Name,Amount\nFood,-5\n'));
    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('button', { name: 'Add filter' })).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).not.toBeInTheDocument();
  });

  it('"Only negative" imports only the rows with a negative amount, without the minus', async () => {
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 2 })));
    const screen = await render(wizard({ onImport, fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);

    await choose(dialog, 'Amount', 'Only negative');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();

    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall?.[0]).toEqual([
      ['Date', 'Amount', 'Kind'],
      ['2026-01-01', '125.50', 'Card'],
      ['2026-01-03', '7', 'Fee'],
    ]);
  });

  it('"Invert" imports every row with the opposite sign of its amount', async () => {
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 2 })));
    const screen = await render(wizard({ onImport, fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog, 'Date,Amount,Kind\n2026-01-01,-125.50,Card\n2026-01-02,300,Transfer\n');

    await choose(dialog, 'Amount', 'Invert');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();

    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall?.[0]).toEqual([
      ['Date', 'Amount', 'Kind'],
      ['2026-01-01', '125.50', 'Card'],
      ['2026-01-02', '-300', 'Transfer'],
    ]);
  });

  it('Add filter adds a line with the first column, "is one of", and the values of the column to choose; the chosen ones limit the import', async () => {
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 3 })));
    const screen = await render(wizard({ onImport, fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(
      dialog,
      'Date,Amount,Kind\n2026-01-01,1,Card\n2026-01-02,2,\n2026-01-03,3,Fee\n2026-01-04,4, Card\n',
    );
    await expect.element(dialog.getByRole('group', { name: 'Filter 1' })).not.toBeInTheDocument();

    await dialog.getByRole('button', { name: 'Add filter' }).click();

    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await expect.element(filter.getByRole('combobox', { name: 'Column' })).toHaveTextContent('Date');
    await expect.element(filter.getByRole('combobox', { name: 'Condition' })).toHaveTextContent('is one of');
    // Every column of the file can be filtered, mapped or not.
    await choose(filter, 'Column', 'Kind');
    await filter.getByRole('button', { name: 'Choose values' }).click();
    expect(
      page
        .getByRole('menuitemcheckbox')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Select all', 'Card', '(blank)', 'Fee']);
    await page.getByRole('menuitemcheckbox', { name: 'Card' }).click();
    await page.getByRole('menuitemcheckbox', { name: '(blank)' }).click();
    await userEvent.keyboard('{Escape}');

    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall?.[0]).toEqual([
      ['Date', 'Amount', 'Kind'],
      ['2026-01-01', '1', 'Card'],
      ['2026-01-02', '2', ''],
      ['2026-01-04', '4', ' Card'],
    ]);
  });

  it('a column with more than 50 distinct values offers only "contains" and "does not contain", with a text field; the phrase limits the import', async () => {
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 1 })));
    const fields = [{ key: 'description', label: 'Description', required: true }];
    const screen = await render(wizard({ onImport, fields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog, longCsv);

    await dialog.getByRole('button', { name: 'Add filter' }).click();

    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await expect.element(filter.getByRole('combobox', { name: 'Column' })).toHaveTextContent('Description');
    await expect.element(filter.getByRole('combobox', { name: 'Condition' })).toHaveTextContent('contains');
    await filter.getByRole('combobox', { name: 'Condition' }).click();
    expect(optionNames()).toEqual(['contains', 'does not contain']);
    await userEvent.keyboard('{Escape}');
    await filter.getByRole('textbox', { name: 'Text' }).fill('shop 5');

    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall?.[0].map((row) => row[0])).toEqual([
      'Description',
      'Shop 5',
      ...Array.from({ length: 10 }, (_, i) => `Shop 5${i}`),
    ]);
  });

  it('a column with at most 50 distinct values offers all four conditions', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);
    await dialog.getByRole('button', { name: 'Add filter' }).click();

    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await filter.getByRole('combobox', { name: 'Condition' }).click();
    expect(optionNames()).toEqual(['is one of', 'is not one of', 'contains', 'does not contain']);
    await page.getByRole('option', { name: 'does not contain' }).click();

    await expect.element(filter.getByRole('textbox', { name: 'Text' })).toHaveValue('');
    await expect.element(filter.getByPlaceholder('Enter text')).toBeVisible();
    await expect.element(filter.getByRole('button', { name: 'Choose values' })).not.toBeInTheDocument();
  });

  it('changing the column of a filter to one that does not allow its condition changes the condition to "contains" and clears the value', async () => {
    const fields = [{ key: 'description', label: 'Description', required: true }];
    const screen = await render(wizard({ fields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    const kindFirst = longCsv
      .split('\n')
      .map((line) => line.split(',').reverse().join(','))
      .join('\n');
    await openFilter(dialog, kindFirst);
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await choose(filter, 'Condition', 'is not one of');
    await filter.getByRole('button', { name: 'Choose values' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Card' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(filter.getByRole('button', { name: 'Card' })).toBeVisible();

    await choose(filter, 'Column', 'Description');

    await expect.element(filter.getByRole('combobox', { name: 'Condition' })).toHaveTextContent('contains');
    await expect.element(filter.getByRole('textbox', { name: 'Text' })).toHaveValue('');
    await expect.element(filter.getByRole('button', { name: 'Card' })).not.toBeInTheDocument();
  });

  it('changing the column of a filter to one that allows its condition keeps the condition', async () => {
    const fields = [{ key: 'description', label: 'Description', required: true }];
    const screen = await render(wizard({ fields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog, longCsv);
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await choose(filter, 'Condition', 'does not contain');
    await filter.getByRole('textbox', { name: 'Text' }).fill('fee');

    await choose(filter, 'Column', 'Kind');

    await expect.element(filter.getByRole('combobox', { name: 'Condition' })).toHaveTextContent('does not contain');
    await expect.element(filter.getByRole('textbox', { name: 'Text' })).toHaveValue('fee');
  });

  it('the remove button of a filter line removes the filter', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    await choose(dialog.getByRole('group', { name: 'Filter 2' }), 'Column', 'Kind');

    await dialog.getByRole('group', { name: 'Filter 1' }).getByRole('button', { name: 'Remove filter' }).click();

    await expect.element(dialog.getByRole('group', { name: 'Filter 2' })).not.toBeInTheDocument();
    await expect
      .element(dialog.getByRole('group', { name: 'Filter 1' }).getByRole('combobox', { name: 'Column' }))
      .toHaveTextContent('Kind');
    // The line that takes its place is another line: its remove button is not the one just clicked.
    const remaining = dialog.getByRole('group', { name: 'Filter 1' }).getByRole('button', { name: 'Remove filter' });
    expect(document.activeElement).not.toBe(remaining.element());
    expect(remaining.element().querySelector('.lucide-trash-2')).not.toBeNull();
  });

  it('the count line reads "2 of 3 rows will be imported" and follows every change', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);
    await expect.element(dialog.getByText('3 of 3 rows will be imported')).toBeVisible();

    await choose(dialog, 'Amount', 'Only negative');
    await expect.element(dialog.getByText('2 of 3 rows will be imported')).toBeVisible();

    await dialog.getByRole('button', { name: 'Add filter' }).click();
    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await choose(filter, 'Condition', 'contains');
    await filter.getByRole('textbox', { name: 'Text' }).fill('01-03');
    await expect.element(dialog.getByText('1 of 3 rows will be imported')).toBeVisible();

    await filter.getByRole('button', { name: 'Remove filter' }).click();
    await expect.element(dialog.getByText('2 of 3 rows will be imported')).toBeVisible();
  });

  it('Next with no row to import stays on Filter and shows the error "No rows match the filters"', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog, 'Date,Amount,Kind\n2026-01-01,5,Card\n');
    await choose(dialog, 'Amount', 'Only negative');
    await expect.element(dialog.getByText('0 of 1 row will be imported')).toBeVisible();
    await expect.element(dialog.getByText('No rows match the filters')).not.toBeInTheDocument();

    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('alert')).toHaveTextContent('No rows match the filters');
    await expect.element(dialog.getByText('0 of 1 row will be imported')).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('button', { name: 'Add filter' })).toBeVisible();

    // Once rows match again, the count is back and Next goes on.
    await choose(dialog, 'Amount', 'As is');
    await expect.element(dialog.getByText('1 of 1 row will be imported')).toBeVisible();
    // The error is of the Next that found no rows: without rows again, the count shows until another Next.
    await choose(dialog, 'Amount', 'Only negative');
    await expect.element(dialog.getByText('0 of 1 row will be imported')).toBeVisible();
    await expect.element(dialog.getByText('No rows match the filters')).not.toBeInTheDocument();
    await choose(dialog, 'Amount', 'As is');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Data Preview (first 5 rows)')).toBeVisible();
  });

  it('Confirm previews the first 5 rows that pass, with the sign handled, and shows the count line', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    const lines = Array.from(
      { length: 12 },
      (_, i) => `2026-01-${String(i + 1).padStart(2, '0')},${i % 2 ? -i : i},Card`,
    );
    await openFilter(dialog, `Date,Amount,Kind\n${lines.join('\n')}\n`);
    await choose(dialog, 'Amount', 'Only negative');

    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByText('Data Preview (first 5 rows)')).toBeVisible();
    const table = dialog.getByRole('table').element();
    expect([...table.querySelectorAll('tbody tr')].map((row) => [...row.children].map((c) => c.textContent))).toEqual([
      ['2026-01-02', '1', 'Card'],
      ['2026-01-04', '3', 'Card'],
      ['2026-01-06', '5', 'Card'],
      ['2026-01-08', '7', 'Card'],
      ['2026-01-10', '9', 'Card'],
    ]);
    await expect.element(dialog.getByText('6 of 12 rows will be imported')).toBeVisible();
  });

  it('while the import runs, the number of rows is the number sent; Result then shows "1 row filtered out" after the counts', async () => {
    let finish: (result: ImportResult) => void = () => undefined;
    const onImport = vi.fn(() => new Promise<ImportResult>((resolve) => (finish = resolve)));
    const screen = await render(wizard({ onImport, fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);
    await choose(dialog, 'Amount', 'Only negative');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();

    await expect.element(dialog.getByText('statement.csv · 2 rows')).toBeVisible();

    finish(importResult({ imported: 1, duplicates: 1, duplicateRows: [['Date'], ['2026-01-01']] }));
    const box = await messageBox(dialog, 'Import Successful!');
    expect([...box.querySelectorAll('p')].map((line) => line.textContent)).toEqual([
      'Import Successful!',
      'Successfully imported 1 record',
      '1 duplicate skipped',
      '1 row filtered out',
    ]);
  });

  it('Result has no "filtered out" line when every row of the file was sent', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();

    await expect.element(await shown(dialog.getByText('Import Successful!'))).toBeVisible();
    await expect.element(dialog.getByText(/filtered out/)).not.toBeInTheDocument();
  });

  it('Back from Confirm to Filter and from Filter to Map keeps the mapping, the Amount rule, and the filters', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);
    await choose(dialog, 'Amount', 'Only negative');
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    await choose(dialog.getByRole('group', { name: 'Filter 1' }), 'Condition', 'contains');
    await dialog.getByRole('group', { name: 'Filter 1' }).getByRole('textbox', { name: 'Text' }).fill('01-03');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('Data Preview (first 5 rows)')).toBeVisible();

    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Kind' })).toHaveTextContent('Kind');
    await choose(dialog, 'Column for Kind', 'Do not import');
    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).toHaveTextContent('Only negative');
    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await expect.element(filter.getByRole('combobox', { name: 'Condition' })).toHaveTextContent('contains');
    await expect.element(filter.getByRole('textbox', { name: 'Text' })).toHaveValue('01-03');
    await expect.element(dialog.getByText('1 of 3 rows will be imported')).toBeVisible();
    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Kind' })).toHaveTextContent('Do not import');
  });

  it('a new separator on Map clears the Amount rule and the filters', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);
    await choose(dialog, 'Amount', 'Only negative');
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    await dialog.getByRole('button', { name: 'Back' }).click();

    await choose(dialog, 'Separator', 'Semicolon ;');
    await choose(dialog, 'Separator', 'Comma ,');
    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).toHaveTextContent('As is');
    await expect.element(dialog.getByRole('group', { name: 'Filter 1' })).not.toBeInTheDocument();
  });

  it('Map shows Header row with the detected row selected, named by its number and cells; the columns come from that row', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(summaryCsv));

    await expect
      .element(dialog.getByRole('combobox', { name: 'Header row' }))
      .toHaveTextContent('3: Date, Amount, Kind');
    await expect.element(dialog.getByText('3 columns detected')).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Amount' })).toHaveTextContent('Amount');
    // The top rows that have a row after them can head the table.
    await dialog.getByRole('combobox', { name: 'Header row' }).click();
    expect(optionNames()).toEqual([
      '1: Account statement',
      '2: Owner, Olena',
      '3: Date, Amount, Kind',
      '4: 2026-01-01, -125.50, Card',
    ]);
  });

  it('another header row reads the file again from it and maps from scratch; the rows above it are not imported', async () => {
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 2 })));
    const screen = await render(wizard({ onImport, fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    // A summary as wide as the table: its first row is taken for the header.
    const text = 'Opened,Balance,Type\nDate,Amount,Kind\n2026-01-01,-125.50,Card\n2026-01-02,300,Fee\n';
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(text));
    await expect
      .element(dialog.getByRole('combobox', { name: 'Header row' }))
      .toHaveTextContent('1: Opened, Balance, Type');
    await choose(dialog, 'Column for Kind', 'Type');

    await choose(dialog, 'Header row', '2: Date, Amount, Kind');

    await expect.element(dialog.getByRole('combobox', { name: 'Column for Kind' })).toHaveTextContent('Kind');
    await expect.element(dialog.getByRole('combobox', { name: 'Column for Date' })).toHaveTextContent('Date');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByText('2 of 2 rows will be imported')).toBeVisible();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall?.[0]).toEqual([
      ['Date', 'Amount', 'Kind'],
      ['2026-01-01', '-125.50', 'Card'],
      ['2026-01-02', '300', 'Fee'],
    ]);
  });

  it('a new separator keeps the chosen header row', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(summaryCsv));
    await choose(dialog, 'Header row', '2: Owner, Olena');

    await choose(dialog, 'Separator', 'Semicolon ;');

    await expect.element(dialog.getByRole('combobox', { name: 'Header row' })).toHaveTextContent('2: Owner,Olena');
    await expect.element(dialog.getByText('1 column detected')).toBeVisible();
  });

  /** Imports the statement with Kind set by hand, only the negative amounts, and a filter; gives what was remembered. */
  async function rememberedImport() {
    const onRemember = vi.fn<NonNullable<ImportWizardProps['onRemember']>>();
    const screen = await render(wizard({ fields: moneyFields, onRemember }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(statementCsv, 'statement.csv'));
    await choose(dialog, 'Column for Kind', 'Set a value');
    await dialog.getByRole('textbox', { name: 'Value for Kind' }).fill('Paid');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await choose(dialog, 'Amount', 'Only negative');
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    await choose(dialog.getByRole('group', { name: 'Filter 1' }), 'Condition', 'contains');
    await dialog.getByRole('group', { name: 'Filter 1' }).getByRole('textbox', { name: 'Text' }).fill('-01-0');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => onRemember.mock.calls.length).toBe(1);
    await screen.unmount();
    return onRemember.mock.lastCall?.[0];
  }

  it('a file with the columns of the remembered import opens as that import was set: the mapping, the values set by hand, the Amount rule, and the filters', async () => {
    const remembered = await rememberedImport();
    const onImport = vi.fn<ImportWizardProps['onImport']>(() => Promise.resolve(importResult({ imported: 1 })));
    const screen = await render(wizard({ fields: moneyFields, onImport, remembered }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    const again = 'Date,Amount,Kind\n2026-01-05,-20,Card\n2026-01-06,40,Card\n2026-02-01,-9,Fee\n';
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(again, 'statement.csv'));

    await expect.element(dialog.getByRole('combobox', { name: 'Column for Kind' })).toHaveTextContent('Set a value');
    await expect.element(dialog.getByRole('textbox', { name: 'Value for Kind' })).toHaveValue('Paid');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).toHaveTextContent('Only negative');
    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await expect.element(filter.getByRole('combobox', { name: 'Condition' })).toHaveTextContent('contains');
    await expect.element(filter.getByRole('textbox', { name: 'Text' })).toHaveValue('-01-0');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import' }).click();

    await expect.poll(() => onImport.mock.calls.length).toBe(1);
    expect(onImport.mock.lastCall).toEqual([
      [
        ['Date', 'Amount', 'Kind', 'Kind (2)'],
        ['2026-01-05', '20', 'Card', 'Paid'],
      ],
      { Date: 'date', Amount: 'amount', 'Kind (2)': 'kind' },
      { fileName: 'statement.csv', values: {} },
    ]);
  });

  it('a file with other columns than the remembered import is mapped from scratch', async () => {
    const remembered = await rememberedImport();
    const screen = await render(wizard({ fields: moneyFields, remembered }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    const other = 'Date,Amount,Kind,Note\n2026-01-05,-20,Card,x\n';
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(other, 'statement.csv'));

    await expect.element(dialog.getByRole('combobox', { name: 'Column for Kind' })).toHaveTextContent('Kind');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect.element(dialog.getByRole('combobox', { name: 'Amount' })).toHaveTextContent('As is');
    await expect.element(dialog.getByRole('group', { name: 'Filter 1' })).not.toBeInTheDocument();
  });

  it('in the narrowest window, 600px wide, the step indicator still shows the step names and fits the dialog', async () => {
    await page.viewport(600, 700);
    const screen = await render(wizard());
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await expect.element(dialog).toBeVisible();

    const indicator = dialog.element().querySelector('[aria-label="Import steps"]') as HTMLElement;
    for (const name of ['Upload', 'Map', 'Filter', 'Confirm', 'Result'])
      await expect.element(dialog.getByText(name, { exact: true })).toBeVisible();
    expect(
      [...indicator.querySelectorAll('li > span:last-child')].map((name) => name.getBoundingClientRect().width > 1),
    ).toEqual([true, true, true, true, true]);
    expect(indicator.scrollWidth).toBeLessThanOrEqual(indicator.clientWidth);
  });

  it('a line of a filter stays on one row with a long column name and a long condition', async () => {
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    const long = 'Description of the payment as the bank wrote it';
    await openFilter(dialog, `Date,Amount,${long}\n2026-01-01,5,Card payment\n2026-01-02,-7,Fee\n`);
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    await choose(filter, 'Column', long);
    await choose(filter, 'Condition', 'does not contain');
    const box = (locator: Locator) => locator.element().getBoundingClientRect();
    const column = box(filter.getByRole('combobox', { name: 'Column' }));
    // The value and the remove button stand next to the dropdowns, not under them.
    expect(box(filter.getByRole('button', { name: 'Remove filter' })).top).toBeLessThan(column.bottom);
    expect(box(filter.getByRole('textbox', { name: 'Text' })).top).toBeLessThan(column.bottom);
    expect(box(filter.getByRole('textbox', { name: 'Text' })).width).toBeGreaterThan(100);
    // The whole name of the column is in the tooltip of its cut text.
    await expect.element(filter.getByRole('combobox', { name: 'Column' })).toHaveTextContent(long);
  });

  it('in a narrow dialog the fields of a step take new lines instead of being squeezed', async () => {
    await page.viewport(400, 900);
    const screen = await render(wizard({ fields: moneyFields }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(statementCsv, 'statement.csv'));
    const top = (locator: Locator) => locator.element().getBoundingClientRect().top;

    // Map: the three file settings stand one under another.
    await expect.element(dialog.getByRole('combobox', { name: 'Header row' })).toBeVisible();
    expect(top(dialog.getByRole('combobox', { name: 'Encoding' }))).toBeGreaterThan(
      top(dialog.getByRole('combobox', { name: 'Separator' })),
    );
    expect(top(dialog.getByRole('combobox', { name: 'Header row' }))).toBeGreaterThan(
      top(dialog.getByRole('combobox', { name: 'Encoding' })),
    );

    // Filter: the value of a filter goes under its column and condition, with room for its label.
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Add filter' }).click();
    const filter = dialog.getByRole('group', { name: 'Filter 1' });
    const value = filter.getByRole('button', { name: 'Choose values' });
    expect(top(value)).toBeGreaterThan(top(filter.getByRole('combobox', { name: 'Column' })));
    expect(value.element().getBoundingClientRect().width).toBeGreaterThan(100);
  });

  it('an outcome with a question returns to Confirm with it; the confirming button imports again with the answer, the other closes it', async () => {
    const question = {
      title: '2 account numbers match no account',
      lines: ['Card: **** 9999, **** 8888', 'Create an account for each of them?'],
      confirm: 'Create accounts',
      cancel: 'Cancel',
      answer: 'create',
    };
    const onImport = vi.fn((_rows: string[][], _columns: Record<string, string>, more: { answer?: string }) =>
      Promise.resolve(more.answer ? importResult({ imported: 2 }) : { ...importResult(), question }),
    );
    const screen = await render(wizard({ onImport }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);

    const box = await messageBox(dialog, '2 account numbers match no account');
    expect(box.textContent).toContain('Card: **** 9999, **** 8888');
    expect(box.textContent).toContain('Create an account for each of them?');
    expect(steps(dialog.element()).find((step) => step.current)?.name).toBe('4Confirm');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(dialog.getByText('2 account numbers match no account')).not.toBeInTheDocument();
    await expect.element(dialog.getByRole('button', { name: 'Import' })).toBeVisible();
    expect(onImport).toHaveBeenCalledTimes(1);

    await dialog.getByRole('button', { name: 'Import' }).click();
    await dialog.getByRole('button', { name: 'Create accounts' }).click();
    await expect.element(await shown(dialog.getByText('Import Successful!'))).toBeVisible();
    expect(onImport).toHaveBeenCalledTimes(3);
    expect(onImport.mock.calls[2][2]).toEqual({ fileName: 'categories.csv', values: {}, answer: 'create' });
  });

  it('the fields of Confirm stand side by side, each as wide as its content', async () => {
    // The size the app window opens at, so the dialog has the width it has in the app.
    await page.viewport(1280, 800);
    try {
      const screen = await render(
        wizard({
          fields: moneyFields,
          confirmFields: [
            { key: 'from', label: 'Statement From' },
            { key: 'to', label: 'Statement To' },
          ],
          confirmValues: () => Promise.resolve({ from: '2026-01-01', to: '2026-01-03' }),
        }),
      );
      const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
      await openFilter(dialog);
      await dialog.getByRole('button', { name: 'Next' }).click();

      const from = dialog.getByRole('textbox', { name: 'Statement From' });
      const to = dialog.getByRole('textbox', { name: 'Statement To' });
      await expect.element(to).toBeVisible();
      const fromBox = from.element().getBoundingClientRect();
      const toBox = to.element().getBoundingClientRect();
      expect(toBox.top).toBe(fromBox.top);
      // Only the calendar button of the first field and the gap of the row stand between them.
      expect(toBox.left - fromBox.right).toBeLessThan(80);
    } finally {
      await page.viewport(414, 896);
    }
  });

  it('the dates of Confirm start with what the page gives for the rows, and go to the import', async () => {
    const confirmValues = vi.fn(() => Promise.resolve({ from: '2026-01-01', to: '2026-01-03' }));
    const onImport = vi.fn(() => Promise.resolve(importResult({ imported: 3 })));
    const screen = await render(
      wizard({
        fields: moneyFields,
        onImport,
        confirmFields: [
          { key: 'from', label: 'Period From' },
          { key: 'to', label: 'Period To' },
        ],
        confirmValues,
      }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await openFilter(dialog);
    await dialog.getByRole('button', { name: 'Next' }).click();

    await expect.element(dialog.getByRole('textbox', { name: 'Period From' })).toHaveValue('2026-01-01');
    await expect.element(dialog.getByRole('textbox', { name: 'Period To' })).toHaveValue('2026-01-03');
    expect(confirmValues.mock.calls[0]).toEqual([
      [
        ['Date', 'Amount', 'Kind'],
        ['2026-01-01', '-125.50', 'Card'],
        ['2026-01-02', '300', 'Transfer'],
        ['2026-01-03', '-7', 'Fee'],
      ],
      { Date: 'date', Amount: 'amount', Kind: 'kind' },
    ]);
    await dialog.getByRole('textbox', { name: 'Period To' }).fill('2026-01-31');
    await dialog.getByRole('button', { name: 'Import' }).click();
    await expect.element(await shown(dialog.getByText('Import Successful!'))).toBeVisible();
    expect((onImport.mock.calls[0] as unknown[])[2]).toEqual({
      fileName: 'statement.csv',
      values: { from: '2026-01-01', to: '2026-01-31' },
    });
  });

  it('a field set by hand only offers no column of the file', async () => {
    const screen = await render(
      wizard({ fields: [...fields, { key: 'institution', label: 'Institution', required: true, handOnly: true }] }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });
    await userEvent.upload(dialog.getByLabelText('CSV file'), csvFile(categoriesCsv));

    await dialog.getByRole('combobox', { name: 'Column for Institution' }).click();
    expect(optionNames()).toEqual(['Do not import', 'Set a value']);
  });

  it('shows a count of the result only above 0, and an extra download saves its rows', async () => {
    const changedRows = [['Name'], ['Food']];
    const onImport = vi.fn(() =>
      Promise.resolve({
        ...importResult({ imported: 1 }),
        counts: [
          { count: 2, noun: 'record', verb: 'updated' },
          { count: 0, noun: 'account', verb: 'created' },
        ],
        downloads: [
          { kind: 'changed', label: 'Changed Rows', rows: changedRows },
          { kind: 'empty', label: 'Nothing', rows: [] },
        ],
      }),
    );
    const onDownload = vi.fn(() => Promise.resolve({ ok: true as const }));
    const screen = await render(wizard({ onImport, onDownload }));
    const dialog = screen.getByRole('dialog', { name: 'Import from CSV' });

    await importFile(dialog);

    const box = await messageBox(dialog, 'Import Successful!');
    expect(box.textContent).toContain('2 records updated');
    expect(box.textContent).not.toContain('created');
    await expect.element(dialog.getByRole('button', { name: 'Download Nothing' })).not.toBeInTheDocument();
    await dialog.getByRole('button', { name: 'Download Changed Rows' }).click();
    expect(onDownload).toHaveBeenCalledWith('changed', changedRows);
  });
});
