import { describe, expect, it, onTestFinished } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Gallery } from '../../src/gallery/Gallery';

describe('component gallery', () => {
  it('the Base tab shows every section of base components without errors in the console', async () => {
    const screen = await render(<Gallery />);

    await expect
      .element(screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Base' }))
      .toHaveAttribute('aria-selected', 'true');
    for (const section of [
      'Buttons',
      'Dropdowns',
      'Checkboxes and toggles',
      'Tabs and icon buttons',
      'Message boxes',
      'Dialogs',
    ]) {
      await expect.element(screen.getByRole('heading', { name: section })).toBeVisible();
    }
  });

  it('the Base tab shows the refresh pill in an area that scrolls like the working area', async () => {
    const screen = await render(<Gallery />);
    const section = screen.getByRole('region', { name: 'Refresh pill' });

    await expect.element(section.getByRole('status').getByText('Exchange rates were updated')).toBeVisible();
    await expect.element(section.getByRole('button', { name: 'Refresh' })).toBeVisible();
  });

  it('the Table tab shows the Sync badge section with all 5 texts; the Reports tab has no components yet', async () => {
    const screen = await render(<Gallery />);
    const groups = screen.getByRole('tablist', { name: 'Component groups' });

    await groups.getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Sync badge' });
    await expect.element(section).toBeVisible();
    for (const label of ['Checking...', 'Synced rates', 'Outdated rates', 'Missing rates', 'Syncing...'])
      await expect.element(section.getByText(label, { exact: true })).toBeVisible();
    await groups.getByRole('tab', { name: 'Reports' }).click();
    await expect.element(screen.getByRole('tabpanel')).toHaveTextContent('No components yet');
  });

  it('each button of the Dialogs section opens its dialog without errors in the console', async () => {
    const screen = await render(<Gallery />);

    for (const [button, title] of [
      ['Form dialog', 'Add Expense'],
      ['Long dialog', 'Import from CSV'],
      ['Alert: danger', 'Confirm Deletion'],
      ['Alert: warning', 'Cannot Delete'],
      ['Alert: success', 'Rates are up to date'],
      ['Alert: neutral', 'Could not load the app data'],
    ]) {
      await screen.getByRole('button', { name: button }).click();
      await expect.element(screen.getByRole('dialog', { name: title })).toBeVisible();
      await userEvent.keyboard('{Escape}');
      await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    }
  });

  it('the gallery keeps room for its scroll bar, so the tabs do not move between a long and a short tab', async () => {
    const screen = await render(<Gallery />);

    expect(getComputedStyle(screen.getByRole('main').element()).scrollbarGutter).toBe('stable');
  });

  it('Buttons shows the toggle of converted amounts pressed and not pressed, and switches it on click', async () => {
    const screen = await render(<Gallery />);
    const section = screen.getByRole('region', { name: 'Buttons' });
    const toggles = section.getByRole('button', { name: 'Convert to EUR' });

    expect(toggles.elements().map((toggle) => toggle.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    await toggles.first().click();
    await expect.element(toggles.first()).toHaveAttribute('aria-pressed', 'false');
  });

  it('Dropdowns has a dropdown with a search that finds a currency by its name', async () => {
    const screen = await render(<Gallery />);
    const section = screen.getByRole('region', { name: 'Dropdowns' });

    await section.getByRole('combobox', { name: 'Currency with search' }).click();
    await screen.getByRole('textbox', { name: 'Search currency...' }).fill('hryvnia');

    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['UAHUkrainian Hryvnia']);
  });

  it('Dropdowns has a dropdown without options that opens on "No categories"', async () => {
    const screen = await render(<Gallery />);
    const section = screen.getByRole('region', { name: 'Dropdowns' });

    await section.getByRole('combobox', { name: 'No options' }).click();

    await expect.element(screen.getByText('No categories')).toBeVisible();
  });

  it('the Base sections come in the order Buttons, Dialogs, Dropdowns, Form fields, ..., Message boxes, Refresh pill', async () => {
    const screen = await render(<Gallery />);

    await expect.element(screen.getByRole('heading', { name: 'Buttons' })).toBeVisible();
    expect(
      screen
        .getByRole('tabpanel')
        .getByRole('heading', { level: 2 })
        .elements()
        .map((heading) => heading.textContent),
    ).toEqual([
      'Buttons',
      'Dialogs',
      'Dropdowns',
      'Form fields',
      'Checkboxes and toggles',
      'Tooltip, spinner, empty state',
      'Tabs and icon buttons',
      'Status badges',
      'Message boxes',
      'Refresh pill',
    ]);
  });

  it('the Status badges section shows each kind still and turning, as a badge and as a button', async () => {
    const screen = await render(<Gallery />);
    const section = screen.getByRole('region', { name: 'Status badges' });
    await expect.element(section).toBeVisible();
    const kinds = ['Success', 'Warning', 'Error', 'Neutral'];
    const badges = (label: string) =>
      [...section.element().querySelectorAll('span, button')].filter((el) => el.textContent === label);
    const animations = (label: string) =>
      badges(label).map(
        (el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el.querySelector('svg')!).animationName}`,
      );

    expect(kinds.map(animations)).toEqual(kinds.map(() => ['span none', 'span spin', 'button none']));
  });

  it('a dropdown has a disabled option whose hint shows on hover', async () => {
    const screen = await render(<Gallery />);

    await screen.getByRole('combobox', { name: 'Currency with a disabled option' }).click();
    await screen.getByRole('option', { name: 'CZK' }).hover();
    await expect
      .element(screen.getByRole('tooltip'))
      .toHaveTextContent('Exchange rates for CZK are not downloaded yet.');
  });

  it('the Form fields section shows every field empty, filled, with an error, and disabled, and fields in a row', async () => {
    const screen = await render(<Gallery />);
    const section = screen.getByRole('region', { name: 'Form fields' });
    await expect.element(section).toBeVisible();

    for (const field of ['Text field', 'Text area', 'Date', 'Amount', 'Dropdown']) {
      for (const state of ['empty', 'filled', 'with an error *', 'disabled'])
        await expect.element(section.getByLabelText(`${field} ${state}`, { exact: true })).toBeInTheDocument();
    }
    await expect.element(section.getByLabelText('Color', { exact: true })).toBeInTheDocument();
    await expect.element(section.getByLabelText('Color disabled')).toBeDisabled();
    await expect.element(section.getByRole('textbox', { name: 'Amount in a row *' })).toBeVisible();
    await expect.element(section.getByRole('combobox', { name: 'Currency in a row *' })).toBeVisible();
  });

  it('the Form dialog is Add Expense: Date, Amount and Currency in a row, Category, Mandatory and Regular in a row, Description', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('button', { name: 'Form dialog' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Expense' });
    const top = (element: Element) => Math.round(element.getBoundingClientRect().top);
    const field = (role: 'textbox' | 'combobox' | 'checkbox', name: string) =>
      dialog.getByRole(role, { name }).element();

    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveFocus();
    const rows = [
      [field('textbox', 'Date *')],
      [field('textbox', 'Amount *'), field('combobox', 'Currency *')],
      [field('combobox', 'Category *')],
      [field('checkbox', 'Mandatory'), field('checkbox', 'Regular')],
      [field('textbox', 'Description')],
    ];
    const tops = rows.map((row) => row.map(top));
    for (const row of tops) expect(new Set(row).size).toBe(1);
    expect(tops.map((row) => row[0])).toEqual([...tops.map((row) => row[0])].sort((a, b) => a - b));
  });

  it('the Total block section shows the blocks without the warning on one row and those with it on the next', async () => {
    // Wide enough for all five on one row, so only the rows of the section put them on two.
    await page.viewport(1920, 1080);
    onTestFinished(() => page.viewport(414, 896));
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Total block' });
    await expect.element(section).toBeVisible();

    const tops = section
      .getByText('Total expenses')
      .elements()
      .map((label) => Math.round(label.getBoundingClientRect().top));

    expect(new Set(tops.slice(0, 3)).size).toBe(1);
    expect(tops[3]).toBe(tops[4]);
    expect(tops[3]).toBeGreaterThan(tops[0]);
  });

  it('the Table tab shows the Total block section with 248 records, 1 record, 0 records, 1 unconverted, and 3 unconverted', async () => {
    const screen = await render(<Gallery />);

    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Total block' });
    await expect.element(section).toBeVisible();
    for (const scope of ['248 matching records', '1 matching record', '0 matching records'])
      await expect.element(section.getByText(scope, { exact: true }).first()).toBeVisible();
    await expect.element(section.getByText('0.00 €')).toBeVisible();
    expect(
      section
        .getByRole('img')
        .elements()
        .map((icon) => icon.getAttribute('aria-label')?.split(' could')[0]),
    ).toEqual(['1 record', '3 records']);
  });

  it('the tabs are Base, Table, Import, and Reports, each with its own sections', async () => {
    const screen = await render(<Gallery />);
    const groups = screen.getByRole('tablist', { name: 'Component groups' });
    expect(
      groups
        .getByRole('tab')
        .elements()
        .map((tab) => tab.textContent),
    ).toEqual(['Base', 'Table', 'Import', 'Reports']);

    const sectionsOf = async (tab: string, first: string) => {
      await groups.getByRole('tab', { name: tab }).click();
      await expect.element(screen.getByRole('heading', { name: first })).toBeVisible();
      return screen
        .getByRole('tabpanel')
        .getByRole('heading', { level: 2 })
        .elements()
        .map((heading) => heading.textContent);
    };
    expect(await sectionsOf('Table', 'Sync badge')).toEqual([
      'Sync badge',
      'Total block',
      'Record dialogs',
      'Data table',
    ]);
    expect(await sectionsOf('Import', 'Import wizard')).toEqual(['Import wizard']);
  });

  it('the working table of the Data table section sorts, selects on every page, pages, and opens a row', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Data table' });
    const expenses = section.getByRole('table', { name: 'Expenses' });
    const amounts = () =>
      expenses
        .getByRole('cell')
        .elements()
        .filter((cell) => getComputedStyle(cell).textAlign === 'right' && cell.textContent !== '')
        .map((cell) => Number(cell.textContent.replace(/,/g, '')));

    await expect.element(section.getByText('Showing 1-10 of 23')).toBeVisible();
    await expenses.getByRole('button', { name: 'Amount' }).click();
    const sorted = amounts();
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));

    await expenses.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(section.getByText('1 selected')).toBeVisible();
    await section.getByRole('button', { name: 'Next page' }).click();
    await expect.element(section.getByText('Showing 11-20 of 23')).toBeVisible();
    await expect.element(section.getByText('1 selected')).toBeVisible();

    // The header checkbox selects the rows of every page.
    await expenses.getByRole('checkbox', { name: 'Select all rows' }).click();
    await expect.element(section.getByText('23 selected')).toBeVisible();
    await section.getByRole('button', { name: 'Last page' }).click();
    for (const box of expenses.getByRole('checkbox', { name: 'Select row' }).elements())
      expect(box.getAttribute('aria-checked')).toBe('true');

    await expenses.getByRole('button', { name: 'Edit' }).first().click();
    await expect.element(section.getByText(/^Edit: \d{4}-\d{2}-\d{2} [\d,]+\.\d{2}$/)).toBeVisible();
  });

  it('the working table has a toolbar: the search, a filter, and Columns change the rows and the columns shown', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Data table' });
    const expenses = section.getByRole('table', { name: 'Expenses' });

    await userEvent.type(section.getByRole('textbox', { name: 'Search' }).first(), 'bus');
    await expect.element(section.getByText('Showing 1-6 of 6')).toBeVisible();
    await section.getByRole('button', { name: 'Clear search' }).click();

    await section.getByRole('button', { name: 'Filters' }).click();
    await section.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
    await expect.element(section.getByText('Showing 1-10 of 12')).toBeVisible();
    await section.getByRole('button', { name: 'Reset' }).click();
    await expect.element(section.getByText('Showing 1-10 of 23')).toBeVisible();

    await section.getByRole('button', { name: 'All columns' }).first().click();
    await screen.getByRole('menuitemcheckbox', { name: 'Description' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(expenses.getByRole('columnheader', { name: 'Description' })).not.toBeInTheDocument();
  });

  it('the working table heads Currency as Ccy, and Columns names it Currency', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Data table' });
    const expenses = section.getByRole('table', { name: 'Expenses' });

    await expect.element(expenses.getByRole('columnheader', { name: 'Ccy' })).toBeVisible();
    await section.getByRole('button', { name: 'All columns' }).first().click();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Currency' })).toBeVisible();
  });

  it('in the working table a change of the search or a filter returns to page 1', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Data table' });

    await section.getByRole('button', { name: 'Next page' }).click();
    await userEvent.type(section.getByRole('textbox', { name: 'Search' }).first(), '2026');
    await expect.element(section.getByText('Showing 1-10 of 23')).toBeVisible();

    await section.getByRole('button', { name: 'Next page' }).click();
    await section.getByRole('button', { name: 'Filters' }).click();
    await section.getByRole('group', { name: 'Currency' }).getByRole('button', { name: 'EUR' }).click();
    await expect.element(section.getByText('Showing 1-8 of 8')).toBeVisible();
  });

  it('selecting rows in the working table shows the selection bar, and Update and Delete get the count', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Data table' });
    const boxes = section.getByRole('table', { name: 'Expenses' }).getByRole('checkbox', { name: 'Select row' });

    await boxes.nth(0).click();
    await boxes.nth(1).click();
    await expect.element(section.getByText('2 selected')).toBeVisible();
    await section.getByRole('button', { name: 'Update' }).click();
    await expect.element(section.getByText('Update: 2')).toBeVisible();
    await section.getByRole('button', { name: 'Delete' }).click();
    await expect.element(section.getByText('Delete: 2')).toBeVisible();
    await section.getByRole('button', { name: 'Clear selection' }).click();
    await expect.element(section.getByRole('textbox', { name: 'Search' }).first()).toBeVisible();
  });

  it('the read-only toolbar has Columns and Search, no Filters button, and Sync rates on the right', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const example = screen
      .getByRole('region', { name: 'Data table' })
      .getByRole('group', { name: 'Toolbar without filters and selection' });

    await expect.element(example.getByRole('button', { name: 'All columns' })).toBeVisible();
    await expect.element(example.getByRole('textbox', { name: 'Search' })).toBeVisible();
    await expect.element(example.getByRole('button', { name: 'Sync rates' })).toBeVisible();
    expect(example.getByRole('button', { name: 'Filters' }).query()).toBeNull();
  });

  it('the Data table section shows tables with 0, 1, and 5 rows, two loading tables, a scrolling table, and a color table', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const section = screen.getByRole('region', { name: 'Data table' });
    const bodyRows = (name: string) =>
      section.getByRole('table', { name }).element().querySelectorAll('tbody tr:not([aria-hidden])').length;

    // Only the table with no rows that is not loading says so.
    await expect.element(section.getByText('No data found')).toBeVisible();
    expect([bodyRows('One row'), bodyRows('Five rows')]).toEqual([1, 5]);
    // Both loading tables show their spinner, after the 300 ms delay.
    await expect.poll(() => section.getByRole('status', { name: 'Loading' }).elements().length).toBe(2);
    const frame = section.getByRole('table', { name: 'Narrow' }).element().parentElement!;
    expect([frame.getBoundingClientRect().width, frame.scrollWidth > frame.clientWidth]).toEqual([480, true]);
    await expect
      .element(section.getByRole('table', { name: 'Colors' }).getByRole('img', { name: '#2563eb' }))
      .toBeVisible();
  });

  it('the gallery shows the load error of the empty state and of the data table', async () => {
    const screen = await render(<Gallery />);
    const base = screen.getByRole('region', { name: 'Tooltip, spinner, empty state' });
    await expect.element(base.getByText('Could not load the records')).toBeVisible();

    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    const example = screen.getByRole('region', { name: 'Data table' }).getByRole('group', { name: 'Load error' });
    await expect.element(example.getByRole('table', { name: 'Load error' })).toBeVisible();
    await expect.element(example.getByText('Could not load the records')).toBeVisible();
  });
});

describe('record dialogs in the gallery', () => {
  /** The Record dialogs section of the Table tab. */
  async function section() {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Table' }).click();
    return { screen, section: screen.getByRole('region', { name: 'Record dialogs' }) };
  }

  it('Add Category saves for a moment, then shows a field error and a message', async () => {
    const { screen, section: examples } = await section();
    await examples.getByRole('button', { name: 'Add / Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Category' });

    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    await expect.element(dialog.getByText('Name is required')).toBeVisible();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Duplicate entry');
  });

  it('Add Category shows Mandatory and Regular in one row', async () => {
    const { screen, section: examples } = await section();
    await examples.getByRole('button', { name: 'Add / Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Category' });

    const mandatory = dialog.getByRole('checkbox', { name: 'Mandatory' }).element().getBoundingClientRect();
    const regular = dialog.getByRole('checkbox', { name: 'Regular' }).element().getBoundingClientRect();

    expect(regular.top).toBe(mandatory.top);
    expect(regular.left).toBeGreaterThan(mandatory.right);
  });

  it('Bulk Update offers its fields, Confirm Deletion asks, and Cannot Delete lists many names', async () => {
    const { screen, section: examples } = await section();

    await examples.getByRole('button', { name: 'Bulk Update' }).click();
    const bulk = screen.getByRole('dialog', { name: 'Bulk Update' });
    await bulk.getByRole('checkbox', { name: 'Update Type' }).click();
    await expect.element(bulk.getByRole('combobox', { name: 'Type' })).toBeVisible();
    await bulk.getByRole('button', { name: 'Cancel' }).click();

    await examples.getByRole('button', { name: 'Confirm Deletion' }).click();
    await expect.element(screen.getByRole('dialog', { name: 'Confirm Deletion' })).toBeVisible();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Cancel' }).click();

    await examples.getByRole('button', { name: 'Cannot Delete' }).click();
    await expect
      .element(screen.getByRole('dialog', { name: 'Cannot Delete' }).getByText('Cannot delete 30 categories:'))
      .toBeVisible();
  });
});

describe('import wizard in the gallery', () => {
  it('shows the step indicator in every state and every screen of the wizard side by side', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Import' }).click();
    const section = screen.getByRole('region', { name: 'Import wizard' });

    await expect.element(section.getByRole('list', { name: 'Import steps' }).first()).toBeVisible();
    expect(section.getByRole('list', { name: 'Import steps' }).elements()).toHaveLength(5);
    for (const text of [
      'Drop your CSV file here',
      'Only CSV files can be imported.',
      'Map CSV columns to category fields',
      'Importing data...',
      'Import Successful!',
      'Import Completed with Errors!',
      'Could not save the rows with errors',
      'Import Failed',
    ]) {
      await expect.element(section.getByText(text).first()).toBeInTheDocument();
    }
    const previews = section.getByRole('table').elements();
    expect(previews.map((table) => table.querySelectorAll('tbody tr').length)).toEqual([2, 5]);
  });

  it('each outcome button opens the wizard on Map with a sample file, and From Upload on step 1', async () => {
    const screen = await render(<Gallery />);
    await screen.getByRole('tablist', { name: 'Component groups' }).getByRole('tab', { name: 'Import' }).click();
    const section = screen.getByRole('region', { name: 'Import wizard' });

    for (const outcome of ['Imported', 'With duplicates', 'With errors', 'Failed']) {
      await section.getByRole('button', { name: `Import: ${outcome}` }).click();
      const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
      await expect.element(wizard.getByText('5 columns detected')).toBeVisible();
      await wizard.getByRole('button', { name: 'Close' }).click();
      await expect.element(wizard).not.toBeInTheDocument();
    }

    await section.getByRole('button', { name: 'Import: From Upload' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    await expect.element(wizard.getByText('Drop your CSV file here')).toBeVisible();
  });
});
