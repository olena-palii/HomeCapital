import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { DataTable } from '../../../src/components/data';
import type { Column, DataTableProps, Selection } from '../../../src/components/data';

type Row = { id: number; name: string };

/** A selection of the ids picked one by one. */
const some = (...ids: number[]): Selection => ({ all: false, ids });
/** A selection of every record but the ids unticked. */
const every = (...except: number[]): Selection => ({ all: true, except });

const nameColumn: Column<Row> = { id: 'name', header: 'Name', kind: 'text' };

/** A DataTable with defaults for every prop the test does not set. */
function table<T extends { id: number }>(
  props: Partial<DataTableProps<T>> & Pick<DataTableProps<T>, 'columns' | 'rows'>,
) {
  return (
    <DataTable<T>
      label="Records"
      onSortChange={vi.fn()}
      total={100}
      selection={some()}
      onSelectionChange={vi.fn()}
      onEdit={vi.fn()}
      {...props}
    />
  );
}

describe('DataTable', () => {
  it('is found by its label and shows a header and a cell per row for a text column', async () => {
    const screen = await render(
      table<Row>({
        columns: [nameColumn],
        rows: [
          { id: 1, name: 'Food' },
          { id: 2, name: 'Rent' },
        ],
      }),
    );

    const grid = screen.getByRole('table', { name: 'Records' });
    await expect.element(grid.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect.element(grid.getByRole('cell', { name: 'Food' })).toBeVisible();
    await expect.element(grid.getByRole('cell', { name: 'Rent' })).toBeVisible();
  });

  it('a date cell shows the formatted date in Numeric style', async () => {
    const screen = await render(
      table<{ id: number; date: string }>({
        columns: [{ id: 'date', header: 'Date', kind: 'date' }],
        rows: [{ id: 1, date: '2026-11-19' }],
      }),
    );

    const cell = screen.getByRole('cell', { name: '2026-11-19' }).element();
    expect(getComputedStyle(cell).fontFamily).toMatch(/^"JetBrains Mono",/);
  });

  it('an amount cell shows the formatted amount in Numeric style, right-aligned under a right-aligned header; a null amount is empty', async () => {
    const screen = await render(
      table<{ id: number; amount: number | null }>({
        columns: [{ id: 'amount', header: 'Amount', kind: 'amount' }],
        rows: [
          { id: 1, amount: 1234.5 },
          { id: 2, amount: null },
        ],
      }),
    );

    const cell = screen.getByRole('cell', { name: '1,234.50' }).element();
    const header = screen.getByRole('columnheader', { name: 'Amount' }).element();
    const rows = screen.getByRole('row').elements();
    expect([
      getComputedStyle(cell).fontFamily.startsWith('"JetBrains Mono"'),
      getComputedStyle(cell).textAlign,
    ]).toEqual([true, 'right']);
    expect(getComputedStyle(header).textAlign).toBe('right');
    expect(rows[2].textContent).toBe('');
  });

  it('a rate cell shows the formatted rate in Numeric style, right-aligned, with the sort arrow before the header text', async () => {
    const screen = await render(
      table<{ id: number; rate: number }>({
        columns: [{ id: 'rate', header: 'Rate', kind: 'rate', sortable: true }],
        rows: [{ id: 1, rate: 0.02044872 }],
        sort: { column: 'rate', order: 'asc' },
      }),
    );

    const cell = screen.getByRole('cell', { name: '0.020449' }).element();
    const header = screen.getByRole('columnheader', { name: 'Rate' }).element();
    expect([
      getComputedStyle(cell).fontFamily.startsWith('"JetBrains Mono"'),
      getComputedStyle(cell).textAlign,
      getComputedStyle(header).textAlign,
      header.querySelector('button')!.firstElementChild!.tagName,
    ]).toEqual([true, 'right', 'right', 'svg']);
  });

  it('a text cell longer than 30 characters is cut with "..." and shows the whole text in a tooltip; a shorter one has none', async () => {
    const long = 'Weekly shop at the market and the supermarket';
    const screen = await render(
      <div className="p-16">
        {table<Row>({
          columns: [nameColumn],
          rows: [
            { id: 1, name: long },
            { id: 2, name: 'Rent' },
          ],
        })}
      </div>,
    );

    await screen.getByText('Weekly shop at the market and ...').hover();
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent(long);

    await screen.getByText('Rent').hover();
    await screen.getByText('Rent').hover({ position: { x: 1, y: 1 } });
    await new Promise((resolve) => setTimeout(resolve, 500));
    await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument();
  });

  it('a badge cell shows the value as a surface-subtle pill, cut like a text cell', async () => {
    const screen = await render(
      <div className="p-16">
        {table<{ id: number; category: string }>({
          columns: [{ id: 'category', header: 'Category', kind: 'badge' }],
          rows: [{ id: 1, category: 'Household goods, repairs, and everything else' }],
        })}
      </div>,
    );

    const badge = screen.getByText('Household goods, repairs, and ...').element().closest('[data-badge]')!;
    expect(getComputedStyle(badge).backgroundColor).toBe('rgb(243, 244, 246)');
    await screen.getByText('Household goods, repairs, and ...').hover();
    await expect
      .element(screen.getByRole('tooltip'))
      .toHaveTextContent('Household goods, repairs, and everything else');
  });

  it('a badge with a color shows a dot of that color before its text, inside the pill; a row without one has no dot', async () => {
    type Category = { id: number; category: string; category_color: string | null };
    const screen = await render(
      table<Category>({
        columns: [{ id: 'category', header: 'Category', kind: 'badge', color: (row) => row.category_color }],
        rows: [
          { id: 1, category: 'Food', category_color: '#16a34a' },
          { id: 2, category: 'Unknown', category_color: null },
        ],
      }),
    );

    const food = screen.getByText('Food').element();
    const pill = food.closest('[data-badge]')!;
    const dot = pill.querySelector('[data-dot]')!;
    expect(getComputedStyle(dot).backgroundColor).toBe('rgb(22, 163, 74)');
    expect(dot.compareDocumentPosition(food) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(getComputedStyle(pill).backgroundColor).toBe('rgb(243, 244, 246)');
    const unknown = screen.getByText('Unknown').element().closest('[data-badge]')!;
    expect(unknown.querySelector('[data-dot]')).toBeNull();
  });

  it('a flag cell shows a success Check named "Yes" for true and a border-strong X named "No" for false, centered', async () => {
    const screen = await render(
      table<{ id: number; mandatory: boolean }>({
        columns: [{ id: 'mandatory', header: 'Mandatory', kind: 'flag' }],
        rows: [
          { id: 1, mandatory: true },
          { id: 2, mandatory: false },
        ],
      }),
    );

    const yes = screen.getByRole('img', { name: 'Yes' }).element();
    const no = screen.getByRole('img', { name: 'No' }).element();
    expect([yes.classList.contains('lucide-check'), getComputedStyle(yes).color]).toEqual([true, 'rgb(22, 163, 74)']);
    expect([no.classList.contains('lucide-x'), getComputedStyle(no).color]).toEqual([true, 'rgb(209, 213, 219)']);
    const cell = yes.closest('td')!.getBoundingClientRect();
    const icon = yes.getBoundingClientRect();
    expect(Math.abs(icon.left - cell.left - (cell.right - icon.right))).toBeLessThanOrEqual(1);
  });

  it('a color cell shows a swatch of the color with its hex code in a tooltip', async () => {
    const screen = await render(
      <div className="p-16">
        {table<{ id: number; color: string }>({
          columns: [{ id: 'color', header: 'Color', kind: 'color' }],
          rows: [{ id: 1, color: '#2563eb' }],
        })}
      </div>,
    );

    const swatch = screen.getByRole('img', { name: '#2563eb' });
    expect(getComputedStyle(swatch.element()).backgroundColor).toBe('rgb(37, 99, 235)');
    await swatch.hover();
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent('#2563eb');
  });

  it('value gives a cell its value instead of the field named by the column id', async () => {
    const names: Record<number, string> = { 7: 'Food' };
    const screen = await render(
      table<{ id: number; category_id: number }>({
        columns: [{ id: 'category', header: 'Category', kind: 'text', value: (row) => names[row.category_id] }],
        rows: [{ id: 1, category_id: 7 }],
      }),
    );

    await expect.element(screen.getByRole('cell', { name: 'Food' })).toBeVisible();
  });

  it('headers are in Overline style, text-secondary, on surface-muted, and cells do not wrap', async () => {
    const screen = await render(
      <div className="w-40">
        {table<Row>({ columns: [nameColumn], rows: [{ id: 1, name: 'Weekly shop at the market' }] })}
      </div>,
    );

    const header = getComputedStyle(screen.getByRole('columnheader', { name: 'Name' }).element());
    const cell = screen.getByRole('cell', { name: 'Weekly shop at the market' }).element();
    expect([header.textTransform, header.fontSize, header.color, header.backgroundColor]).toEqual([
      'uppercase',
      '12px',
      'rgb(75, 85, 99)',
      'rgb(249, 250, 251)',
    ]);
    expect(getComputedStyle(cell).whiteSpace).toBe('nowrap');
  });

  it('fills the width of its place, and its columns keep to the width of their content', async () => {
    const screen = await render(
      <div className="w-[600px]">
        {table<{ id: number; name: string; date: string }>({
          columns: [nameColumn, { id: 'date', header: 'Date', kind: 'date' }],
          rows: [{ id: 1, name: 'Food', date: '2026-11-19' }],
        })}
      </div>,
    );

    const grid = screen.getByRole('table', { name: 'Records' }).element();
    const frame = grid.parentElement!;
    const date = screen.getByRole('columnheader', { name: 'Date' }).element().getBoundingClientRect();
    expect([frame.getBoundingClientRect().width, grid.getBoundingClientRect().width]).toEqual([600, frame.clientWidth]);
    // Date: 10 characters of JetBrains Mono 14px and 16px padding on each side, far from the end of the table.
    expect(date.width).toBeLessThan(130);
    expect(grid.getBoundingClientRect().right - date.right).toBeGreaterThan(250);
  });

  it('a longText column is 240px wide whatever its text; a longer text is cut at that width with a tooltip', async () => {
    type Note = { id: number; note: string };
    const long = 'Weekly shop at the market and the supermarket on the way home from work';
    const notes = (note: string) =>
      table<Note>({ columns: [{ id: 'note', header: 'Note', kind: 'longText' }], rows: [{ id: 1, note }] });
    const screen = await render(<div className="p-16">{notes('Rent')}</div>);
    const width = () => screen.getByRole('columnheader', { name: 'Note' }).element().getBoundingClientRect().width;
    const short = width();

    await screen.rerender(<div className="p-16">{notes(long)}</div>);

    expect([short, width()]).toEqual([240, 240]);
    const cell = screen.getByText(long).element();
    expect(getComputedStyle(cell).textOverflow).toBe('ellipsis');
    expect(cell.scrollWidth).toBeGreaterThan(cell.clientWidth);
    await screen.getByText(long).hover();
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent(long);
  });

  it('an amount column fits 100,000.00, a longText column is at least 240px, a badge column at least 192px, and a text column keeps to its content', async () => {
    type Short = { id: number; amount: number; note: string; name: string; category: string };
    const screen = await render(
      <div>
        {table<Short>({
          columns: [
            { id: 'amount', header: 'Sum', kind: 'amount' },
            { id: 'note', header: 'Note', kind: 'longText' },
            { id: 'name', header: 'Name', kind: 'text' },
            { id: 'category', header: 'Tag', kind: 'badge' },
          ],
          rows: [{ id: 1, amount: 1.5, note: 'a', name: 'b', category: 'c' }],
        })}
        <span className="font-numeric">100,000.00</span>
      </div>,
    );

    const width = (name: string) => screen.getByRole('columnheader', { name }).element().getBoundingClientRect().width;
    const sample = screen.getByText('100,000.00').element().getBoundingClientRect().width;
    // 10ch rounds to a fraction of a pixel under the drawn text.
    expect(width('Sum')).toBeGreaterThanOrEqual(sample + 32 - 0.1);
    expect([width('Note') >= 240, width('Tag') >= 192, width('Name') < 100]).toEqual([true, true, true]);
  });

  it('a badge column keeps its width from "Tax" to "Groceries and food"', async () => {
    type Tagged = { id: number; category: string };
    const columns: Column<Tagged>[] = [{ id: 'category', header: 'Category', kind: 'badge' }];
    const screen = await render(
      <div>
        {table<Tagged>({ label: 'Short', columns, rows: [{ id: 1, category: 'Tax' }] })}
        {table<Tagged>({ label: 'Long', columns, rows: [{ id: 1, category: 'Groceries and food' }] })}
      </div>,
    );
    const width = (label: string) =>
      screen
        .getByRole('table', { name: label })
        .getByRole('columnheader', { name: 'Category' })
        .element()
        .getBoundingClientRect().width;

    expect(width('Short')).toBe(width('Long'));
  });

  it('with no rows a date and an amount column fit 2026-01-01 and 100,000.00, a longText column is at least 240px, and a badge column at least 192px', async () => {
    type Short = { id: number; date: string; amount: number; note: string; category: string };
    const screen = await render(
      <div>
        {table<Short>({
          columns: [
            { id: 'date', header: 'On', kind: 'date' },
            { id: 'amount', header: 'Sum', kind: 'amount' },
            { id: 'note', header: 'Note', kind: 'longText' },
            { id: 'category', header: 'Tag', kind: 'badge' },
          ],
          rows: [],
        })}
        <span className="font-numeric">2026-01-01</span>
        <span className="font-numeric">100,000.00</span>
      </div>,
    );

    const width = (name: string) => screen.getByRole('columnheader', { name }).element().getBoundingClientRect().width;
    const sample = (text: string) => screen.getByText(text).element().getBoundingClientRect().width;
    // 10ch rounds to a fraction of a pixel under the drawn text.
    expect([
      width('On') >= sample('2026-01-01') + 32 - 0.1,
      width('Sum') >= sample('100,000.00') + 32 - 0.1,
      width('Note') >= 240,
      width('Tag') >= 192,
    ]).toEqual([true, true, true, true]);
  });

  it('a table wider than its place scrolls sideways inside its rounded frame, and the page does not', async () => {
    const screen = await render(
      <div className="w-[300px]">
        {table<Row & { note: string }>({
          columns: [nameColumn, { id: 'note', header: 'Note', kind: 'longText' }],
          rows: [{ id: 1, name: 'Food', note: 'Weekly shop' }],
        })}
      </div>,
    );

    const frame = screen.getByRole('table', { name: 'Records' }).element().parentElement!;
    const style = getComputedStyle(frame);
    expect([
      frame.scrollWidth > frame.clientWidth,
      style.overflowX,
      style.borderTopLeftRadius,
      style.borderTopColor,
    ]).toEqual([true, 'auto', '8px', 'rgb(229, 231, 235)']);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  });

  it('hidden columns are not shown', async () => {
    const screen = await render(
      table<{ id: number; name: string; date: string }>({
        columns: [nameColumn, { id: 'date', header: 'Date', kind: 'date' }],
        rows: [{ id: 1, name: 'Food', date: '2026-11-19' }],
        hidden: ['date'],
      }),
    );

    await expect.element(screen.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect.element(screen.getByRole('columnheader', { name: 'Date' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('cell', { name: '2026-11-19' })).not.toBeInTheDocument();
  });

  it('clicking a sortable header sorts ascending, then descending, then not at all', async () => {
    const onSortChange = vi.fn();
    const columns: Column<Row>[] = [{ ...nameColumn, sortable: true }];
    const rows = [{ id: 1, name: 'Food' }];
    const screen = await render(table<Row>({ columns, rows, onSortChange }));
    const header = screen.getByRole('button', { name: 'Name' });

    await header.click();
    await screen.rerender(table<Row>({ columns, rows, onSortChange, sort: { column: 'name', order: 'asc' } }));
    await header.click();
    await screen.rerender(table<Row>({ columns, rows, onSortChange, sort: { column: 'name', order: 'desc' } }));
    await header.click();

    expect(onSortChange.mock.calls).toEqual([
      [{ column: 'name', order: 'asc' }],
      [{ column: 'name', order: 'desc' }],
      [undefined],
    ]);
  });

  it('a sorted header shows ChevronUp or ChevronDown and has aria-sort; an unsorted one has neither; in an amount column the arrow comes first', async () => {
    type Sorted = { id: number; name: string; date: string; amount: number };
    const columns: Column<Sorted>[] = [
      { ...nameColumn, sortable: true },
      { id: 'date', header: 'Date', kind: 'date', sortable: true },
      { id: 'amount', header: 'Amount', kind: 'amount', sortable: true },
    ];
    const rows = [{ id: 1, name: 'Food', date: '2026-11-19', amount: 1 }];
    const look = (name: string) => {
      const header = screen.getByRole('columnheader', { name }).element();
      const button = header.querySelector('button')!;
      return [
        header.getAttribute('aria-sort'),
        button
          .querySelector('svg')
          ?.getAttribute('class')
          ?.match(/lucide-chevron-\w+/)?.[0],
      ];
    };
    const screen = await render(table<Sorted>({ columns, rows, sort: { column: 'name', order: 'asc' } }));
    expect([look('Name'), look('Date')]).toEqual([
      ['ascending', 'lucide-chevron-up'],
      [null, undefined],
    ]);

    await screen.rerender(table<Sorted>({ columns, rows, sort: { column: 'amount', order: 'desc' } }));
    const amount = screen.getByRole('columnheader', { name: 'Amount' }).element().querySelector('button')!;
    expect([look('Amount'), amount.firstElementChild!.tagName]).toEqual([['descending', 'lucide-chevron-down'], 'svg']);
  });

  it('a sortable header is reached with Tab and sorts with Enter; a column that does not sort has no button', async () => {
    const onSortChange = vi.fn();
    const screen = await render(
      table<{ id: number; name: string; date: string }>({
        columns: [
          { id: 'date', header: 'Date', kind: 'date' },
          { ...nameColumn, sortable: true },
        ],
        rows: [{ id: 1, name: 'Food', date: '2026-11-19' }],
        onSortChange,
      }),
    );

    // The header checkbox comes first.
    await userEvent.tab();
    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'Name' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onSortChange).toHaveBeenCalledWith({ column: 'name', order: 'asc' });
    await expect.element(screen.getByRole('button', { name: 'Date' })).not.toBeInTheDocument();
  });

  it('ticking a row adds its id to the selection and unticking removes it, keeping the ids of other pages', async () => {
    const onSelectionChange = vi.fn();
    const columns = [nameColumn];
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const screen = await render(table<Row>({ columns, rows, selection: some(99), onSelectionChange }));
    const boxes = screen.getByRole('checkbox', { name: 'Select row' });

    await boxes.nth(1).click();
    await screen.rerender(table<Row>({ columns, rows, selection: some(99, 2), onSelectionChange }));
    await expect.element(boxes.nth(1)).toBeChecked();
    await boxes.nth(1).click();

    expect(onSelectionChange.mock.calls).toEqual([[some(99, 2)], [some(99)]]);
  });

  it('with every record selected all rows are ticked but those unticked; unticking adds to them and ticking removes', async () => {
    const onSelectionChange = vi.fn();
    const columns = [nameColumn];
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const screen = await render(table<Row>({ columns, rows, selection: every(2), onSelectionChange }));
    const boxes = screen.getByRole('checkbox', { name: 'Select row' });

    expect([
      boxes.nth(0).element().getAttribute('aria-checked'),
      boxes.nth(1).element().getAttribute('aria-checked'),
    ]).toEqual(['true', 'false']);
    await boxes.nth(0).click();
    await boxes.nth(1).click();

    expect(onSelectionChange.mock.calls).toEqual([[every(2, 1)], [every()]]);
  });

  it('the header checkbox is checked when every record is selected, empty when none is, and partly selected otherwise', async () => {
    const columns = [nameColumn];
    const rows = [{ id: 1, name: 'Food' }];
    const states: (string | null)[] = [];
    const screen = await render(table<Row>({ columns, rows }));
    const all = screen.getByRole('checkbox', { name: 'Select all rows' });
    for (const selection of [some(), every(), some(99), every(99)]) {
      await screen.rerender(table<Row>({ columns, rows, selection }));
      states.push(all.element().getAttribute('aria-checked'));
    }

    expect(states).toEqual(['false', 'true', 'mixed', 'mixed']);
  });

  it('clicking the header checkbox selects every record when it is empty or partly selected, and none when it is checked', async () => {
    const onSelectionChange = vi.fn();
    const columns = [nameColumn];
    const rows = [{ id: 1, name: 'Food' }];
    const screen = await render(table<Row>({ columns, rows, onSelectionChange }));
    const all = screen.getByRole('checkbox', { name: 'Select all rows' });
    for (const selection of [some(), some(99), every(99), every()]) {
      await screen.rerender(table<Row>({ columns, rows, selection, onSelectionChange }));
      await all.click();
    }

    expect(onSelectionChange.mock.calls).toEqual([[every()], [every()], [every()], [some()]]);
  });

  it('ticking every record one by one selects all, and unticking every record one by one selects none', async () => {
    const onSelectionChange = vi.fn();
    const columns = [nameColumn];
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    // Record 3 is on another page.
    const screen = await render(table<Row>({ columns, rows, total: 3, selection: some(3, 1), onSelectionChange }));
    const second = screen.getByRole('checkbox', { name: 'Select row' }).nth(1);
    await second.click();
    await screen.rerender(table<Row>({ columns, rows, total: 3, selection: every(3, 1), onSelectionChange }));
    await second.click();

    expect(onSelectionChange.mock.calls).toEqual([[every()], [some()]]);
  });

  it('the Edit button of a row calls onEdit with that row and does not change the selection', async () => {
    const onEdit = vi.fn();
    const onSelectionChange = vi.fn();
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const screen = await render(
      table<Row>({ columns: [nameColumn], rows, selection: some(1), onEdit, onSelectionChange }),
    );

    await screen.getByRole('button', { name: 'Edit' }).nth(1).click();

    expect(onEdit).toHaveBeenCalledWith(rows[1]);
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('the Delete button of a row sits after Edit and calls onDelete with that row without changing the selection or opening the row', async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onSelectionChange = vi.fn();
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const screen = await render(
      table<Row>({ columns: [nameColumn], rows, selection: some(1), onEdit, onDelete, onSelectionChange }),
    );

    const buttons = screen.getByRole('row').nth(2).getByRole('button').elements();
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(['Edit', 'Delete']);
    await screen.getByRole('button', { name: 'Delete' }).nth(1).dblClick();

    expect(onDelete.mock.calls).toEqual([[rows[1]], [rows[1]]]);
    expect(onEdit).not.toHaveBeenCalled();
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('without onDelete a row has no Delete button', async () => {
    const screen = await render(
      table<Row>({ columns: [nameColumn], rows: [{ id: 1, name: 'Food' }], onEdit: vi.fn() }),
    );
    await expect.element(screen.getByRole('button', { name: 'Edit' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('double-clicking a row calls onEdit and leaves no text selected, but not on its checkbox or its Edit button; a single click does nothing', async () => {
    const onEdit = vi.fn();
    const onSelectionChange = vi.fn();
    const rows = [{ id: 1, name: 'Food' }];
    const screen = await render(table<Row>({ columns: [nameColumn], rows, onEdit, onSelectionChange }));

    await screen.getByRole('cell', { name: 'Food' }).click();
    expect([onEdit.mock.calls.length, onSelectionChange.mock.calls.length]).toEqual([0, 0]);

    await screen.getByRole('cell', { name: 'Food' }).dblClick();
    expect(onEdit.mock.calls).toEqual([[rows[0]]]);
    // The word the double-click selected is unselected again.
    expect(window.getSelection()!.toString()).toBe('');

    await screen.getByRole('checkbox', { name: 'Select row' }).dblClick();
    await screen.getByRole('button', { name: 'Edit' }).dblClick();
    // Only the Edit button's own two clicks open the dialog; the double-click itself does not.
    expect(onEdit.mock.calls.length).toBe(3);
  });

  it('rows are separated by border lines, get surface-muted on hover, show the text cursor, and their text can be selected', async () => {
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [{ id: 1, name: 'Food' }] }));
    const row = screen.getByRole('row').nth(1);

    await row.hover();

    const style = getComputedStyle(row.element());
    expect([style.backgroundColor, style.userSelect, style.cursor, style.borderTopColor, style.borderTopWidth]).toEqual(
      ['rgb(249, 250, 251)', 'auto', 'text', 'rgb(229, 231, 235)', '1px'],
    );
    const pointer = (element: Element) => getComputedStyle(element).cursor;
    expect([
      pointer(screen.getByRole('checkbox', { name: 'Select row' }).element()),
      pointer(screen.getByRole('button', { name: 'Edit' }).element()),
    ]).toEqual(['pointer', 'pointer']);
  });

  it('a sortable header keeps room for its arrow, so sorting does not change the width of its column', async () => {
    const flag: Column<Row> = { id: 'name', header: 'Mandatory', kind: 'flag', sortable: true };
    const rows = [{ id: 1, name: 'Food' }];
    const screen = await render(table<Row>({ columns: [flag], rows }));
    const width = () => screen.getByRole('columnheader', { name: 'Mandatory' }).element().getBoundingClientRect().width;
    const unsorted = width();

    await screen.rerender(table<Row>({ columns: [flag], rows, sort: { column: 'name', order: 'asc' } }));

    expect(width()).toBe(unsorted);
  });

  it('with no rows the header stays, "No data found" is shown under it, and the header checkbox is disabled', async () => {
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [] }));

    await expect.element(screen.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect.element(screen.getByText('No data found')).toBeVisible();
    const header = screen.getByRole('columnheader', { name: 'Name' }).element().getBoundingClientRect();
    expect(screen.getByText('No data found').element().getBoundingClientRect().top).toBeGreaterThan(header.bottom);
    await expect.element(screen.getByRole('checkbox', { name: 'Select all rows' })).toBeDisabled();
  });

  it('with error it shows "Could not load the records" with a danger CircleAlert in place of "No data found"', async () => {
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [], error: true }));

    const text = screen.getByText('Could not load the records');
    await expect.element(text).toBeVisible();
    await expect.element(screen.getByText('No data found')).not.toBeInTheDocument();
    const icon = text.element().parentElement!.querySelector('svg')!;
    expect(icon.classList.contains('lucide-circle-alert')).toBe(true);
    expect(getComputedStyle(icon).color).toBe('rgb(220, 38, 38)');
    await expect.element(screen.getByRole('checkbox', { name: 'Select all rows' })).toBeDisabled();
  });

  it('the area of the rows is as high as 5 rows with 0, 1, or 5 rows, and grows with more', async () => {
    const rowsOf = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ id: index + 1, name: `Row ${index + 1}` }));
    const heights: number[] = [];
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [] }));
    for (const count of [0, 1, 5, 6]) {
      await screen.rerender(table<Row>({ columns: [nameColumn], rows: rowsOf(count) }));
      heights.push(screen.getByRole('table').element().querySelector('tbody')!.getBoundingClientRect().height);
    }

    expect([heights[1], heights[2]]).toEqual([heights[0], heights[0]]);
    expect(heights[3]).toBeGreaterThan(heights[0]);
  });

  it('a load shows nothing for 300 ms, then a spinner over the faded rows that ignore the pointer, for at least 400 ms', async () => {
    const columns = [nameColumn];
    const rows = [{ id: 1, name: 'Food' }];
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const screen = await render(table<Row>({ columns, rows, loading: true }));
    const body = () => getComputedStyle(screen.getByRole('table').element().querySelector('tbody')!);

    await wait(100);
    expect([screen.getByRole('status').query(), body().opacity]).toEqual([null, '1']);

    await expect.element(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
    expect([body().opacity, body().pointerEvents]).toEqual(['0.5', 'none']);

    await screen.rerender(table<Row>({ columns, rows, loading: false }));
    expect(screen.getByRole('status').query()).not.toBeNull();
    await expect.element(screen.getByRole('status')).not.toBeInTheDocument();
    expect(body().opacity).toBe('1');
  });

  it('while the spinner shows, Tab skips the faded rows; after the load it reaches them again', async () => {
    const rows = [{ id: 1, name: 'Food' }];
    const screen = await render(table<Row>({ columns: [nameColumn], rows, loading: true }));
    await expect.element(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
    const rowBox = screen.getByRole('checkbox', { name: 'Select row' });

    (document.activeElement as HTMLElement | null)?.blur();
    await userEvent.tab();
    await userEvent.tab();
    expect(rowBox.element()).not.toBe(document.activeElement);

    await screen.rerender(table<Row>({ columns: [nameColumn], rows, loading: false }));
    await expect.element(screen.getByRole('status')).not.toBeInTheDocument();
    rowBox.element().focus();
    expect(rowBox.element()).toBe(document.activeElement);
  });

  it('a load with no rows shows the spinner in place of "No data found", in the middle of the area', async () => {
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [], loading: true }));

    const spinner = screen.getByRole('status', { name: 'Loading' });
    await expect.element(spinner).toBeVisible();
    await expect.element(screen.getByText('No data found')).not.toBeInTheDocument();
    // In the middle of the area of the rows, as "No data found" is.
    const area = screen.getByRole('table').element().getBoundingClientRect();
    const box = spinner.element().getBoundingClientRect();
    expect(Math.abs(box.left - area.left - (area.right - box.right))).toBeLessThanOrEqual(1);
  });

  it('in a narrow table the spinner is drawn over the sticky checkbox and Edit cells', async () => {
    const rows = [{ id: 1, name: 'Food' }];
    const screen = await render(
      <div className="w-30">{table<Row>({ columns: [nameColumn], rows, loading: true })}</div>,
    );

    const spinner = screen.getByRole('status', { name: 'Loading' });
    await expect.element(spinner).toBeVisible();
    // The area the spinner is centered in stacks above every sticky cell (a cell of the checkbox or Edit column).
    const area = spinner.element().parentElement!;
    const sticky = [...screen.getByRole('table').element().querySelectorAll('th, td')].filter(
      (cell) => getComputedStyle(cell).position === 'sticky',
    );
    expect(sticky.length).toBeGreaterThan(0);
    for (const cell of sticky)
      expect(Number(getComputedStyle(area).zIndex)).toBeGreaterThan(Number(getComputedStyle(cell).zIndex));
  });

  it('the table keeps its height whatever the state of the header checkbox', async () => {
    const columns = [nameColumn];
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const heights: number[] = [];
    const screen = await render(table<Row>({ columns, rows }));
    for (const selection of [some(), some(1), every()]) {
      await screen.rerender(table<Row>({ columns, rows, selection }));
      heights.push(screen.getByRole('table').element().getBoundingClientRect().height);
    }

    expect(new Set(heights).size).toBe(1);
  });

  it('rows with badges, flags, and swatches keep the height of 5 rows with fewer rows', async () => {
    type Mixed = { id: number; category: string; mandatory: boolean; color: string };
    const columns: Column<Mixed>[] = [
      { id: 'category', header: 'Category', kind: 'badge' },
      { id: 'mandatory', header: 'Mandatory', kind: 'flag' },
      { id: 'color', header: 'Color', kind: 'color' },
    ];
    const rowsOf = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        id: index + 1,
        category: 'Food',
        mandatory: true,
        color: '#2563eb',
      }));
    const screen = await render(table<Mixed>({ columns, rows: rowsOf(5) }));
    const height = () => screen.getByRole('table').element().getBoundingClientRect().height;
    const five = height();
    await screen.rerender(table<Mixed>({ columns, rows: rowsOf(3) }));

    expect(height()).toBe(five);
  });

  it('a line closes the last row when the table has fewer than 5 rows, and no lines are drawn in the empty space under it', async () => {
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [{ id: 1, name: 'Food' }] }));
    const lines = [...screen.getByRole('table').element().querySelectorAll('tbody tr')].map(
      (row) => getComputedStyle(row).borderTopColor,
    );

    expect(lines).toEqual(['rgb(229, 231, 235)', 'rgb(229, 231, 235)', ...Array<string>(3).fill('rgba(0, 0, 0, 0)')]);
  });
});

describe('DataTable without selection or edit', () => {
  const rows = [
    { id: 1, name: 'Food' },
    { id: 2, name: 'Rent' },
  ];

  it('without selection has no checkbox column and no header checkbox', async () => {
    const screen = await render(
      <DataTable<Row>
        label="Records"
        columns={[nameColumn]}
        rows={rows}
        onSortChange={vi.fn()}
        total={2}
        onEdit={vi.fn()}
      />,
    );

    await expect.element(screen.getByRole('cell', { name: 'Food' })).toBeVisible();
    expect(screen.getByRole('checkbox').elements()).toHaveLength(0);
  });

  it('without onEdit has no edit column, and a double-click on a row does nothing', async () => {
    const screen = await render(
      <DataTable<Row>
        label="Records"
        columns={[nameColumn]}
        rows={rows}
        onSortChange={vi.fn()}
        total={2}
        selection={some()}
        onSelectionChange={vi.fn()}
      />,
    );

    await screen.getByRole('cell', { name: 'Food' }).dblClick();

    expect(screen.getByRole('button', { name: 'Edit' }).elements()).toHaveLength(0);
    // Checkbox, Name, and the filler: no edit cell after it.
    expect(screen.getByRole('row').nth(1).element().querySelectorAll('td')).toHaveLength(3);
  });

  it('a column with render shows what render returns for each row', async () => {
    const screen = await render(
      table<Row>({
        columns: [
          nameColumn,
          { id: 'action', header: 'Action', kind: 'text', render: (row) => <button>Open {row.name}</button> },
        ],
        rows,
      }),
    );

    await expect.element(screen.getByRole('button', { name: 'Open Food' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Open Rent' })).toBeVisible();
  });

  it('hides a column with render when its id is hidden', async () => {
    const screen = await render(
      table<Row>({
        columns: [
          nameColumn,
          { id: 'action', header: 'Action', kind: 'text', render: (row) => <button>Open {row.name}</button> },
        ],
        rows,
        hidden: ['action'],
      }),
    );

    await expect.element(screen.getByRole('cell', { name: 'Food' })).toBeVisible();
    expect(screen.getByRole('button', { name: /Open/ }).elements()).toHaveLength(0);
    expect(screen.getByRole('columnheader', { name: 'Action' }).elements()).toHaveLength(0);
  });
});

describe('DataTable hidden header', () => {
  it('a column with headerHidden keeps its header as the accessible name but takes no room for its text', async () => {
    const star = (row: Row) => <button style={{ width: 28 }}>Star {row.name}</button>;
    const screen = await render(
      table<Row>({
        columns: [{ id: 'default', header: 'Default', headerHidden: true, kind: 'text', render: star }, nameColumn],
        rows: [{ id: 1, name: 'Food' }],
      }),
    );

    const header = screen.getByRole('columnheader', { name: 'Default' });
    await expect.element(header).toBeInTheDocument();
    // 28px of the button and 16px of padding on each side; the text "DEFAULT" alone is wider than the button.
    expect(header.element().getBoundingClientRect().width).toBe(60);
  });
});

describe('DataTable scrolled sideways', () => {
  type Wide = { id: number; a: string; b: string; c: string; d: string };
  const wide: Column<Wide>[] = (['a', 'b', 'c', 'd'] as const).map((id) => ({
    id,
    header: id.toUpperCase(),
    kind: 'longText',
  }));

  it('keeps the checkbox column at the left edge and the Edit column at the right edge, over the cells, which stay clickable', async () => {
    const onEdit = vi.fn();
    const screen = await render(
      <div className="w-96">
        {table<Wide>({ columns: wide, rows: [{ id: 1, a: 'a', b: 'b', c: 'c', d: 'd' }], onEdit })}
      </div>,
    );
    const frame = screen.getByRole('table').element().parentElement!;
    const box = screen.getByRole('checkbox', { name: 'Select row' }).element().closest('td')!;
    const edit = screen.getByRole('button', { name: 'Edit' }).element().closest('td')!;

    frame.scrollLeft = 200;
    await expect.poll(() => frame.scrollLeft).toBe(200);

    const inner = frame.getBoundingClientRect();
    expect(box.getBoundingClientRect().left).toBeCloseTo(inner.left + 1, 0);
    expect(edit.getBoundingClientRect().right).toBeCloseTo(inner.right - 1, 0);
    // Opaque, so the cells passing under it do not show through.
    expect([getComputedStyle(box).backgroundColor, getComputedStyle(edit).backgroundColor]).not.toContain(
      'rgba(0, 0, 0, 0)',
    );
    await screen.getByRole('button', { name: 'Edit' }).click();
    expect(onEdit).toHaveBeenCalledOnce();
  });
});
