import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Gallery } from '../../src/gallery/Gallery';

/** Opens a gallery page through the sidebar menu. */
const navItem = (screen: Awaited<ReturnType<typeof render>>, group: string, label: string) =>
  screen.getByRole('navigation', { name: 'Components' }).getByRole('region', { name: group }).getByRole('button', {
    name: label,
  });

beforeEach(async () => {
  window.history.replaceState(null, '', '#');
  await page.viewport(1280, 800);
});

afterEach(async () => {
  window.history.replaceState(null, '', '#');
  await page.viewport(414, 896);
});

describe('component gallery shell', () => {
  it('shows the sidebar groups, opens Foundations → Colors by default, and updates the URL hash on navigation', async () => {
    const screen = await render(<Gallery />);
    const nav = screen.getByRole('navigation', { name: 'Components' });

    expect(
      nav
        .getByRole('heading', { level: 2 })
        .elements()
        .map((heading) => heading.textContent),
    ).toEqual(['Foundations', 'Controls', 'Feedback', 'Dialogs', 'Data', 'Reports']);
    await expect.element(navItem(screen, 'Foundations', 'Colors')).toHaveAttribute('aria-current', 'page');
    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Colors');

    await navItem(screen, 'Controls', 'Buttons').click();
    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Buttons');
    await expect.element(navItem(screen, 'Controls', 'Buttons')).toHaveAttribute('aria-current', 'page');
    expect(window.location.hash).toBe('#controls/buttons');
  });

  it('opens directly on the page named in the URL hash, and falls back to the first page for an unknown hash', async () => {
    window.history.replaceState(null, '', '#feedback/messages');
    const screen = await render(<Gallery />);
    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Message boxes');
    await screen.unmount();

    window.history.replaceState(null, '', '#does/not-exist');
    const fallback = await render(<Gallery />);
    await expect.element(fallback.getByRole('heading', { level: 1 })).toHaveTextContent('Colors');
  });

  it('the gallery keeps room for its scroll bar, so pages do not shift horizontally between short and tall views', async () => {
    const screen = await render(<Gallery />);

    expect(getComputedStyle(screen.getByRole('main').element()).scrollbarGutter).toBe('stable');
  });

  it('the width switcher constrains the preview canvas to 720px or 480px and returns to Full', async () => {
    const screen = await render(<Gallery initialPage="controls/buttons" />);
    const canvas = () => screen.getByTestId('gallery-canvas').element().getBoundingClientRect().width;
    const widthGroup = screen.getByRole('group', { name: 'Preview width' });

    const full = canvas();
    expect(full).toBeGreaterThan(720);

    await widthGroup.getByRole('radio', { name: '720px' }).click();
    expect(canvas()).toBe(720);

    await widthGroup.getByRole('radio', { name: '480px' }).click();
    expect(canvas()).toBe(480);

    await widthGroup.getByRole('radio', { name: 'Full' }).click();
    expect(canvas()).toBe(full);
  });

  it('Foundations shows color roles, chart colors, and every text style', async () => {
    const screen = await render(<Gallery initialPage="foundations/colors" />);
    for (const heading of ['Surfaces and borders', 'Text and primary', 'Semantic roles', 'Chart fallback palette'])
      await expect.element(screen.getByRole('heading', { name: heading })).toBeVisible();

    await navItem(screen, 'Foundations', 'Typography').click();
    for (const token of ['font-display', 'font-title', 'font-body', 'font-overline', 'font-numeric'])
      await expect.element(screen.getByText(token, { exact: true })).toBeVisible();
  });

  it('Reports has a page for charts, bars, the tooltip, the table, the blocks, the section, and the page', async () => {
    const screen = await render(<Gallery initialPage="reports/charts" />);
    const examples = (section: string) =>
      screen
        .getByRole('region', { name: section })
        .getByRole('group')
        .elements()
        .map((group) => group.getAttribute('aria-label'));

    await expect.element(screen.getByRole('heading', { name: 'Donut chart' })).toBeVisible();
    expect(examples('Donut chart')).toEqual(['6 categories', 'More than 10 categories', 'One category']);
    expect(examples('Line chart')).toEqual(['5 lines over 6 years', 'One year', 'All amounts zero', '15 years']);
    expect(examples('Category sparkline grid')).toEqual(['12 categories with partial current year']);
    // One of the six categories has a long name.
    await expect
      .element(
        screen
          .getByRole('region', { name: 'Donut chart' })
          .getByText(/^Home maintenance, repairs/)
          .first(),
      )
      .toBeInTheDocument();

    const donuts = screen.getByRole('region', { name: 'Donut chart' });
    for (const center of ['147.7k ₴', '1.22M $', '845 Kč'])
      await expect.element(donuts.getByText(center, { exact: true }).first()).toBeVisible();
    await expect.element(donuts.getByText('Other (5)')).toBeVisible();
    await expect.element(donuts.getByRole('button', { name: /Other \(5\)/ })).not.toBeInTheDocument();

    const sparklines = screen.getByRole('region', { name: 'Category sparkline grid' });
    await expect.element(sparklines.getByText('Transport')).toBeVisible();

    await navItem(screen, 'Reports', 'Bars').click();
    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bars');
    expect(examples('Ranked bars chart')).toEqual(['Default ranked bars', 'Mandatory / Optional split']);
    expect(examples('Stacked bar chart')).toEqual([
      'Monthly spending timeline',
      'Multi-year expense history',
      '100% share view',
    ]);
    const ranked = screen.getByRole('region', { name: 'Ranked bars chart' });
    await expect
      .element(ranked.getByRole('group', { name: 'Mandatory / Optional split' }).getByText('Optional'))
      .toBeVisible();

    const stacked = screen.getByRole('region', { name: 'Stacked bar chart' });
    await expect.element(stacked.getByText('Projected run-rate')).toBeVisible();

    await navItem(screen, 'Reports', 'Tooltip').click();
    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tooltip');
    expect(examples('Chart tooltip')).toEqual(['Title and row dots', 'Without dots', 'Long name']);

    await navItem(screen, 'Reports', 'Report table').click();
    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Report table');
    expect(examples('Report table')).toEqual([
      'Expense Summary',
      'Sortable with color dots, share bars, counts, and drill-down',
    ]);
    const tableSection = screen.getByRole('region', { name: 'Report table' });
    await expect.element(tableSection.getByText(/^Home maintenance, repairs/).first()).toBeVisible();
    await expect.element(tableSection.getByText('Bills breakdown')).toBeVisible();
    await tableSection.getByRole('button', { name: 'Txns' }).click();
    await expect
      .element(tableSection.getByRole('columnheader', { name: 'Txns' }))
      .toHaveAttribute('aria-sort', 'descending');

    await navItem(screen, 'Reports', 'Report blocks').click();
    await expect.element(screen.getByRole('heading', { level: 1, name: 'Report blocks' })).toBeVisible();
    expect(examples('Report period bar')).toEqual(['Full year', 'Partial year with unconverted warning']);
    expect(examples('KPI strip')).toEqual(['Full year', 'Partial year']);
    expect(examples('Quadrant matrix')).toEqual(['2x2 flexibility cards']);
    expect(examples('Subscriptions spotlight')).toEqual(['Subscriptions spotlight']);
    expect(examples('Currency mix card')).toEqual(['Multi-currency breakdown']);
    expect(examples('Top expenses card')).toEqual(['Ranked list', 'Empty state']);

    await expect
      .element(
        screen
          .getByRole('region', { name: 'Report period bar' })
          .getByRole('button', { name: 'Sync rates on Currencies page' }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole('region', { name: 'KPI strip' }).getByText('Projected full year: 149.8k €'))
      .toBeVisible();
    await expect
      .element(screen.getByRole('region', { name: 'Quadrant matrix' }).getByText('Fixed Essentials'))
      .toBeVisible();
    await expect.element(screen.getByRole('region', { name: 'Currency mix card' }).getByText('EUR')).toBeVisible();
    await expect
      .element(screen.getByRole('region', { name: 'Top expenses card' }).getByText('No expenses in this period'))
      .toBeVisible();

    await navItem(screen, 'Reports', 'Report section').click();
    await expect.element(screen.getByRole('heading', { level: 1, name: 'Report section' })).toBeVisible();
    expect(examples('Report section')).toEqual([
      'Ready',
      'First load',
      'Reload',
      'Empty',
      'Error',
      'Without an export button',
    ]);

    await navItem(screen, 'Reports', 'Report page').click();
    await expect.element(screen.getByRole('heading', { level: 1, name: 'Report page' })).toBeVisible();
    expect(examples('Report page')).toEqual(['Two sections', 'Exchange rates updated, in a 400px area']);
    const reportPage = screen.getByRole('region', { name: 'Report page' });
    await expect.element(reportPage.getByRole('heading', { level: 1, name: 'Expenses Report' }).first()).toBeVisible();
    await expect.element(reportPage.getByRole('status').getByText('Exchange rates were updated')).toBeInTheDocument();
  });
});

describe('controls in the gallery', () => {
  it('Buttons shows Syncing... disabled, row icon buttons, and the converted amounts toggle', async () => {
    const screen = await render(<Gallery initialPage="controls/buttons" />);

    const syncing = screen.getByRole('region', { name: 'Buttons' }).getByRole('button', { name: 'Syncing...' });
    await expect.element(syncing).toBeDisabled();

    const rowButtons = screen.getByRole('region', { name: 'Row icon buttons' });
    await expect.element(rowButtons.getByRole('button', { name: 'Edit' })).toBeVisible();
    await expect.element(rowButtons.getByRole('button', { name: 'Move up' })).toBeVisible();
    await expect.element(rowButtons.getByRole('button', { name: 'Move down' })).toBeVisible();

    const iconButtons = screen.getByRole('region', { name: 'Icon buttons' });
    const toggles = iconButtons.getByRole('button', { name: 'Convert to EUR' });
    expect(toggles.elements().map((toggle) => toggle.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    await toggles.first().click();
    await expect.element(toggles.first()).toHaveAttribute('aria-pressed', 'false');
  });

  it('Dropdowns shows one dropdown per row, each under the name of what it is', async () => {
    const screen = await render(<Gallery initialPage="controls/dropdowns" />);
    const section = screen.getByRole('region', { name: 'Dropdowns' });
    const examples = section.getByRole('group').elements();
    expect(examples.map((example) => example.getAttribute('aria-label'))).toEqual([
      'Single choice, with a disabled option that has a hint',
      'Single choice, nothing chosen: the placeholder',
      'Single choice, a label longer than 240px: cut, whole in a tooltip',
      'Single choice, no options',
      'Single choice, options with an icon and a description',
      'Single choice with search, options with a description',
      'Single choice with search, options with icons',
      'Multiple choice, with Select all',
      'Multiple choice, options with icons',
      'Multiple choice with search, options with a description',
      'Multiple choice with search, options with icons',
    ]);
    // One under another: every dropdown starts at the same left edge, below the one before.
    const boxes = examples.map((example) => example.querySelector('button')!.getBoundingClientRect());
    expect(new Set(boxes.map((box) => Math.round(box.left))).size).toBe(1);
    expect(boxes.every((box, i) => i === 0 || box.top > boxes[i - 1].bottom)).toBe(true);

    for (const name of [
      'Currency with a disabled option',
      'Currency with search',
      'Institution with icons',
      'No options',
      'Currencies with search',
      'Institutions with icons and search',
    ])
      await expect.element(section.getByRole('combobox', { name })).toBeVisible();
  });

  it('Form fields groups each field kind in its own section and adapts cleanly to 720px and 480px widths', async () => {
    const screen = await render(<Gallery initialPage="controls/fields" />);

    for (const field of ['Text field', 'Text field with suggestions', 'Text area', 'Date', 'Amount', 'Dropdown']) {
      const section = screen.getByRole('region', { name: field });
      await expect.element(section).toBeVisible();
      for (const state of ['empty', 'filled', 'with an error *', 'disabled'])
        await expect.element(section.getByLabelText(`${field} ${state}`, { exact: true })).toBeInTheDocument();
    }
    const colorSection = screen.getByRole('region', { name: 'Color' });
    await expect.element(colorSection.getByLabelText('Color', { exact: true })).toBeInTheDocument();
    await expect.element(colorSection.getByLabelText('Color disabled')).toBeDisabled();
    await expect.element(colorSection.getByRole('button', { name: 'Random color' }).first()).toBeVisible();

    const rowSection = screen.getByRole('region', { name: 'Fields in a row' });
    await expect.element(rowSection.getByRole('textbox', { name: 'Amount in a row *' })).toBeVisible();
    await expect.element(rowSection.getByRole('combobox', { name: 'Currency in a row *' })).toBeVisible();

    const textInputs = () =>
      screen
        .getByRole('region', { name: 'Text field' })
        .getByRole('textbox')
        .elements()
        .map((el) => Math.round(el.getBoundingClientRect().top));
    const canvas = () => screen.getByTestId('gallery-canvas').element();
    const widthGroup = screen.getByRole('group', { name: 'Preview width' });

    // Full width: 4 columns (all 4 states on one row).
    expect(new Set(textInputs()).size).toBe(1);

    // 720px: 2 columns (2 rows of 2), no horizontal overflow.
    await widthGroup.getByRole('radio', { name: '720px' }).click();
    expect(new Set(textInputs()).size).toBe(2);
    expect(canvas().scrollWidth).toBeLessThanOrEqual(canvas().clientWidth);

    // 480px: 1 column (4 rows of 1), no horizontal overflow.
    await widthGroup.getByRole('radio', { name: '480px' }).click();
    expect(new Set(textInputs()).size).toBe(4);
    expect(canvas().scrollWidth).toBeLessThanOrEqual(canvas().clientWidth);
  });

  it('Selection & tabs shows checkboxes, switches, toggle groups, and tabs', async () => {
    const screen = await render(<Gallery initialPage="controls/selection" />);

    for (const heading of ['Checkboxes', 'Switches', 'Toggle groups', 'Tabs'])
      await expect.element(screen.getByRole('heading', { name: heading })).toBeVisible();
    await expect
      .element(screen.getByRole('switch', { name: 'Default currency' }))
      .toHaveAttribute('aria-checked', 'true');
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await expect.element(screen.getByText('Reports menu')).toBeVisible();

    // Each toggle group has a name and a choice of its own.
    const toggles = screen.getByRole('region', { name: 'Toggle groups' });
    const single = toggles.getByRole('group', { name: 'Single choice' });
    const field = toggles.getByRole('group', { name: 'As a form field: with a label, required' });
    await expect.element(toggles.getByRole('group', { name: 'Multiple choice' })).toBeVisible();
    await single.getByRole('radio', { name: 'Regular' }).click();
    await expect.element(single.getByRole('radio', { name: 'Regular' })).toBeChecked();
    await expect.element(field.getByRole('radio', { name: 'Mandatory' })).toBeChecked();
  });
});

describe('the details panel in the gallery', () => {
  it('Details panel has a page of its own after Data table & toolbar, with relations, without them, and with a section', async () => {
    const screen = await render(<Gallery initialPage="data/table" />);
    expect(screen.getByRole('complementary').elements()).toHaveLength(0);

    await navItem(screen, 'Data', 'Details panel').click();
    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Details panel');
    const names = screen
      .getByRole('region', { name: 'Details panel' })
      .getByRole('group')
      .elements()
      .map((group) => group.getAttribute('aria-label'));
    expect(names).toEqual([
      'Details panel',
      'Details panel without relations',
      'Details panel with a section of its own',
    ]);
    await expect.element(screen.getByRole('complementary', { name: 'Account Details' })).toBeVisible();
  });
});

describe('feedback in the gallery', () => {
  it('Status & sync badges shows StatusBadge in all 7 looks (including soft, ghost, compact button, and dot) and SyncBadge full, compact, and dot', async () => {
    const screen = await render(<Gallery initialPage="feedback/badges" />);
    const status = screen.getByRole('region', { name: 'Status badges' });
    const kinds = ['Success', 'Warning', 'Error', 'Neutral'];

    for (const name of kinds) {
      await expect.element(status.getByRole('group', { name: 'Soft' }).getByRole('button', { name })).toBeVisible();
      await expect.element(status.getByRole('group', { name: 'Ghost' }).getByRole('button', { name })).toBeVisible();
      await expect
        .element(status.getByRole('group', { name: 'Compact button' }).getByRole('button', { name }))
        .toBeVisible();
      await expect
        .element(status.getByRole('group', { name: 'Dot + label' }).getByText(name, { exact: true }))
        .toBeVisible();
    }

    const sync = screen.getByRole('region', { name: 'Sync badge' });
    const fullSync = sync.getByRole('group', { name: 'Full' });
    const compactSync = sync.getByRole('group', { name: 'Compact' });
    for (const label of ['Checking...', 'Synced rates', 'Outdated rates', 'Missing rates']) {
      await expect.element(fullSync.getByRole('button', { name: label })).toBeVisible();
      await expect.element(compactSync.getByRole('button', { name: label })).toBeVisible();
    }
    const dotSync = sync.getByRole('group', { name: 'Dot + label' });
    for (const label of ['Synced', 'Outdated', 'Missing', 'Syncing...', 'Unverified'])
      await expect.element(dotSync.getByText(label, { exact: true })).toBeVisible();
  });

  it('Indicators shows tooltip, spinner, and empty state including load error', async () => {
    const screen = await render(<Gallery initialPage="feedback/indicators" />);
    const empty = screen.getByRole('region', { name: 'Empty state' });

    await expect.element(empty.getByText('No data found')).toBeVisible();
    await expect.element(empty.getByText('Could not load the records')).toBeVisible();
  });

  it('Refresh pill renders inside a scrollable area like the working area', async () => {
    const screen = await render(<Gallery initialPage="feedback/refresh" />);
    const section = screen.getByRole('region', { name: 'Refresh pill' });

    await expect.element(section.getByRole('status').getByText('Exchange rates were updated')).toBeVisible();
    await expect.element(section.getByRole('button', { name: 'Refresh' })).toBeVisible();
  });
});

describe('dialogs in the gallery', () => {
  it('each button of Dialogs opens its dialog without errors in the console', async () => {
    const screen = await render(<Gallery initialPage="dialogs/base" />);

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

  it('the Form dialog is Add Expense with Date, Amount+Currency, Category, Mandatory+Regular, Description', async () => {
    const screen = await render(<Gallery initialPage="dialogs/base" />);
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

  it('Record dialogs open Add Category, Bulk Update, Confirm Deletion, and Cannot Delete', async () => {
    const screen = await render(<Gallery initialPage="dialogs/records" />);
    const examples = screen.getByRole('region', { name: 'Record dialogs' });

    await examples.getByRole('button', { name: 'Add / Edit' }).click();
    const record = screen.getByRole('dialog', { name: 'Add Category' });
    await expect.element(record).toBeVisible();
    await record.getByRole('button', { name: 'Cancel' }).click();

    await examples.getByRole('button', { name: 'Bulk Update' }).click();
    const bulk = screen.getByRole('dialog', { name: 'Bulk Update' });
    await expect.element(bulk).toBeVisible();
    await bulk.getByRole('button', { name: 'Cancel' }).click();

    await examples.getByRole('button', { name: 'Confirm Deletion' }).click();
    await expect.element(screen.getByRole('dialog', { name: 'Confirm Deletion' })).toBeVisible();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Cancel' }).click();

    await examples.getByRole('button', { name: 'Confirm Deletion of a row' }).click();
    await expect
      .element(screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByText(/Are you sure/))
      .toHaveTextContent('Are you sure you want to delete Groceries? This action cannot be undone.');
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Cancel' }).click();

    await examples.getByRole('button', { name: 'Cannot Delete' }).click();
    await expect
      .element(screen.getByRole('dialog', { name: 'Cannot Delete' }).getByText('Cannot delete 30 categories:'))
      .toBeVisible();
  });

  it('Import wizard shows the step indicator in every state, all wizard screens, and working launch buttons', async () => {
    const screen = await render(<Gallery initialPage="dialogs/import" />);
    const section = screen.getByRole('region', { name: 'Import wizard' });

    await expect.element(section.getByRole('list', { name: 'Import steps' }).first()).toBeVisible();
    expect(section.getByRole('list', { name: 'Import steps' }).elements()).toHaveLength(6);
    for (const text of [
      'Drop your CSV file here',
      'Only CSV files can be imported.',
      'Map category fields to CSV columns',
      '1: Color, Name, Note, Type, Mandatory',
      '6 of 6 rows will be imported',
      '2 of 6 rows will be imported',
      'No rows match the filters',
      '4 rows filtered out',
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

describe('data components in the gallery', () => {
  it('Total block shows blocks without warnings on one row and blocks with warnings on the next', async () => {
    await page.viewport(1920, 1080);
    onTestFinished(() => page.viewport(414, 896));
    const screen = await render(<Gallery initialPage="data/total" />);
    const section = screen.getByRole('region', { name: 'Total block' });
    await expect.element(section).toBeVisible();

    for (const scope of ['248 records', '1 record', '0 records'])
      await expect.element(section.getByText(scope, { exact: true }).first()).toBeVisible();
    await expect.element(section.getByText('0.00 €')).toBeVisible();
    expect(
      section
        .getByRole('img')
        .elements()
        .map((icon) => icon.getAttribute('aria-label')?.split(' could')[0]),
    ).toEqual(['1 record', '3 records']);

    const tops = section
      .getByText('Total Expenses')
      .elements()
      .map((label) => Math.round(label.getBoundingClientRect().top));
    expect(new Set(tops.slice(0, 3)).size).toBe(1);
    expect(tops[3]).toBe(tops[4]);
    expect(tops[3]).toBeGreaterThan(tops[0]);
    await expect.element(section.getByText('Total Balances')).toBeVisible();
    await expect.element(section.getByText('3 balances', { exact: true })).toBeVisible();
  });

  it('the working table sorts, selects across pages, filters, searches, hides columns, and edits rows', async () => {
    const screen = await render(<Gallery initialPage="data/table" />);
    const section = screen.getByRole('region', { name: 'Data table' });
    const expenses = section.getByRole('table', { name: 'Expenses' });
    const amounts = () =>
      expenses
        .getByRole('cell')
        .elements()
        .filter((cell) => getComputedStyle(cell).textAlign === 'right' && cell.textContent !== '')
        .map((cell) => Number(cell.textContent.replace(/,/g, '')));

    await expect.element(section.getByText('1-10 of 23')).toBeVisible();
    await expect.element(expenses.getByRole('columnheader', { name: 'Ccy' })).toBeVisible();

    await expenses.getByRole('button', { name: 'Amount' }).click();
    const sorted = amounts();
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));

    await expenses.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(section.getByText('1 selected')).toBeVisible();
    await section.getByRole('button', { name: 'Next page' }).click();
    await expect.element(section.getByText('11-20 of 23')).toBeVisible();
    await expect.element(section.getByText('1 selected')).toBeVisible();

    await expenses.getByRole('checkbox', { name: 'Select all rows' }).click();
    await expect.element(section.getByText('23 selected')).toBeVisible();
    await section.getByRole('button', { name: 'Update' }).click();
    await expect.element(section.getByText('Update: 23')).toBeVisible();
    await section.getByRole('button', { name: 'Delete' }).first().click();
    await expect.element(section.getByText('Delete: 23')).toBeVisible();
    await section.getByRole('button', { name: 'Clear selection' }).click();

    await userEvent.type(section.getByRole('textbox', { name: 'Search' }).first(), 'bus');
    await expect.element(section.getByText('1-6 of 6')).toBeVisible();
    await section.getByRole('button', { name: 'Clear search' }).click();

    await section.getByRole('button', { name: 'Filters' }).click();
    await section.getByRole('group', { name: 'Mandatory' }).getByRole('radio', { name: 'Yes' }).click();
    await expect.element(section.getByText('1-10 of 12')).toBeVisible();
    await section.getByRole('button', { name: 'Reset' }).click();
    await expect.element(section.getByText('1-10 of 23')).toBeVisible();

    await section.getByRole('button', { name: 'All columns' }).first().click();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Currency' })).toBeVisible();
    await screen.getByRole('menuitemcheckbox', { name: 'Description' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(expenses.getByRole('columnheader', { name: 'Description' })).not.toBeInTheDocument();

    await expenses.getByRole('button', { name: 'Edit' }).first().click();
    await expect.element(section.getByText(/^Edit: \d{4}-\d{2}-\d{2} [\d,]+\.\d{2}$/)).toBeVisible();
    const food = expenses.getByText('Food').first().element().closest('[data-badge]')!;
    expect(food.querySelector('[data-dot]')).not.toBeNull();
    await expenses.getByRole('button', { name: 'Delete' }).first().click();
    await expect.element(section.getByText(/^Delete: \d{4}-\d{2}-\d{2} [\d,]+\.\d{2}$/)).toBeVisible();
  });

  it('Data table shows read-only toolbar, empty/error/loading/colors/rates states, Currencies with compact statuses, and scrolls at 480px', async () => {
    const screen = await render(<Gallery initialPage="data/table" />);
    const section = screen.getByRole('region', { name: 'Data table' });

    const readOnly = section.getByRole('group', { name: 'Toolbar without filters and selection' });
    await expect.element(readOnly.getByRole('button', { name: 'All columns' })).toBeVisible();
    await expect.element(readOnly.getByRole('textbox', { name: 'Search' })).toBeVisible();
    await expect.element(readOnly.getByRole('button', { name: 'Sync rates' })).toBeVisible();
    expect(readOnly.getByRole('button', { name: 'Filters' }).query()).toBeNull();

    const bodyRows = (name: string) =>
      section.getByRole('table', { name }).element().querySelectorAll('tbody tr:not([aria-hidden])').length;
    await expect.element(section.getByText('No data found')).toBeVisible();
    await expect
      .element(section.getByRole('group', { name: 'Load error' }).getByText('Could not load the records'))
      .toBeVisible();
    expect([bodyRows('One row'), bodyRows('Five rows')]).toEqual([1, 5]);
    await expect.poll(() => section.getByRole('status', { name: 'Loading' }).elements().length).toBe(2);

    await expect
      .element(section.getByRole('table', { name: 'Colors' }).getByRole('img', { name: '#2563eb' }))
      .toBeVisible();

    await expect.element(section.getByRole('table', { name: 'Rates' })).toBeVisible();

    const currencies = section
      .getByRole('group', { name: 'Without selection and edit' })
      .getByRole('table', { name: 'Currencies' });
    await expect
      .element(currencies.getByRole('switch', { name: 'Remove from default currencies' }).first())
      .toBeVisible();
    await expect.element(currencies.getByRole('columnheader', { name: 'Status' })).toBeVisible();
    expect(
      ['Synced', 'Outdated', 'Missing', 'Syncing...'].map(
        (label) => currencies.getByText(label, { exact: true }).elements().length,
      ),
    ).toEqual([1, 1, 1, 1]);
    expect(currencies.getByRole('checkbox').elements()).toHaveLength(0);
    expect(currencies.getByRole('button', { name: 'Edit' }).elements()).toHaveLength(0);

    await screen.getByRole('group', { name: 'Preview width' }).getByRole('radio', { name: '480px' }).click();
    const frame = section.getByRole('table', { name: 'Expenses' }).element().parentElement!;
    expect(frame.scrollWidth).toBeGreaterThan(frame.clientWidth);
  });
});
