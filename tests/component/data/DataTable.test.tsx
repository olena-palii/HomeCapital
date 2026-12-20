import { tokenColor } from '../token-color';
import { useState } from 'react';
import { Pizza, Shield } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { DataTable } from '../../../src/components/data';
import type { Column, DataTableProps, Selection } from '../../../src/components/data';
import { shownTooltip } from '../tooltip';
import { shown } from '../wait';

type Row = { id: number; name: string };

const pickedOneByOne = (...ids: number[]): Selection => ({ all: false, ids });
const everyRecordBut = (...except: number[]): Selection => ({ all: true, except });

const rgbAlsoOfAColorMixThatChromiumGivesAsSrgbInPartsOfOne = (color: string) => {
  const parts = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  return color.startsWith('color(') ? parts.map((part) => Math.round(part * 255)) : parts;
};

const PADDING_OF_BOTH_SIDES = 32;
const TEN_CH_ROUNDS_UNDER_THE_DRAWN_TEXT = 0.1;

const nameColumn: Column<Row> = { id: 'name', header: 'Name', kind: 'text' };

function table<T extends { id: number }>(
  props: Partial<DataTableProps<T>> & Pick<DataTableProps<T>, 'columns' | 'rows'>,
) {
  return (
    <DataTable<T>
      label="Records"
      onSortChange={vi.fn()}
      total={100}
      selection={pickedOneByOne()}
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
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);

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
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Household goods, repairs, and everything else');
  });

  it('a badge with a color shows a dot of that color before its text, on a pill tinted with 24% of the color; a row without one has no dot and a surface-subtle pill', async () => {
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
    const green16a34aAt24PercentOverWhite = [199, 233, 212];
    expect(rgbAlsoOfAColorMixThatChromiumGivesAsSrgbInPartsOfOne(getComputedStyle(pill).backgroundColor)).toEqual(
      green16a34aAt24PercentOverWhite,
    );
    const unknown = screen.getByText('Unknown').element().closest('[data-badge]')!;
    expect(unknown.querySelector('[data-dot]')).toBeNull();
    expect(getComputedStyle(unknown).backgroundColor).toBe('rgb(243, 244, 246)');
  });

  it('a badge with an icon shows the icon before its text on a surface-subtle pill; a row without one has no icon', async () => {
    type Typed = { id: number; type: string };
    const icons: Record<string, typeof Shield> = { military: Shield };
    const screen = await render(
      table<Typed>({
        columns: [{ id: 'type', header: 'Type', kind: 'badge', icon: (row) => icons[row.type] }],
        rows: [
          { id: 1, type: 'military' },
          { id: 2, type: 'unknown' },
        ],
      }),
    );

    const text = screen.getByText('military').element();
    const pill = text.closest('[data-badge]')!;
    const icon = pill.querySelector('svg')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pill.querySelector('[data-dot]')).toBeNull();
    expect(getComputedStyle(pill).backgroundColor).toBe('rgb(243, 244, 246)');
    expect(screen.getByText('unknown').element().closest('[data-badge]')!.querySelector('svg')).toBeNull();
  });

  it('a badge with a color and an icon shows the icon in place of the dot, in that color mixed with 35% black in the light theme and as it is in the dark one', async () => {
    type Category = { id: number; category: string; category_color: string };
    const screen = await render(
      table<Category>({
        columns: [
          { id: 'category', header: 'Category', kind: 'badge', color: (row) => row.category_color, icon: () => Pizza },
        ],
        rows: [{ id: 1, category: 'Food', category_color: '#16a34a' }],
      }),
    );

    const food = screen.getByText('Food').element();
    const pill = food.closest('[data-badge]')!;
    const icon = pill.querySelector('svg')!;
    const green16a34aAt65PercentRestBlack = [14, 106, 48];
    expect(rgbAlsoOfAColorMixThatChromiumGivesAsSrgbInPartsOfOne(getComputedStyle(icon).color)).toEqual(
      green16a34aAt65PercentRestBlack,
    );
    expect(icon.compareDocumentPosition(food) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pill.querySelector('[data-dot]')).toBeNull();

    document.documentElement.dataset.theme = 'dark';
    try {
      expect(rgbAlsoOfAColorMixThatChromiumGivesAsSrgbInPartsOfOne(getComputedStyle(icon).color)).toEqual([
        22, 163, 74,
      ]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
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
    expect([yes.classList.contains('lucide-check'), getComputedStyle(yes).color]).toEqual([
      true,
      tokenColor('success'),
    ]);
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
    await expect.element(await shownTooltip(screen)).toHaveTextContent('#2563eb');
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
    const tenMonoCharactersAt14pxAnd16pxPaddingEachSide = 130;
    const farFromTheEndOfTheTable = 250;
    expect(date.width).toBeLessThan(tenMonoCharactersAt14pxAnd16pxPaddingEachSide);
    expect(grid.getBoundingClientRect().right - date.right).toBeGreaterThan(farFromTheEndOfTheTable);
  });

  it('the sortable headers of every kind stand on one line', async () => {
    type Record = { id: number; date: string; name: string; amount: number; note: string };
    const screen = await render(
      table<Record>({
        columns: [
          { id: 'date', header: 'Date', kind: 'date', sortable: true },
          { id: 'name', header: 'Name', kind: 'text', sortable: true },
          { id: 'amount', header: 'Amount', kind: 'amount', sortable: true },
          { id: 'note', header: 'Note', kind: 'longText', sortable: true },
        ],
        rows: [{ id: 1, date: '2026-11-19', name: 'Food', amount: 5, note: 'Rent' }],
      }),
    );

    const top = (name: string) =>
      screen
        .getByRole('button', { name: new RegExp(`^${name}$`, 'i') })
        .element()
        .getBoundingClientRect().top;
    expect(['Name', 'Amount', 'Note'].map(top)).toEqual(Array(3).fill(top('Date')));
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
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);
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
    expect(width('Sum')).toBeGreaterThanOrEqual(sample + PADDING_OF_BOTH_SIDES - TEN_CH_ROUNDS_UNDER_THE_DRAWN_TEXT);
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

  it('a badge column with its own least width is that wide, not the 192px of its kind', async () => {
    type Typed = { id: number; type: string };
    const columns: Column<Typed>[] = [{ id: 'type', header: 'Type', kind: 'badge', minWidth: 'min-w-24' }];
    const screen = await render(table<Typed>({ columns, rows: [{ id: 1, type: 'Tax' }] }));

    const valuesOf96pxAnd16pxPaddingEachSide = 128;
    expect(screen.getByRole('columnheader', { name: 'Type' }).element().getBoundingClientRect().width).toBe(
      valuesOf96pxAnd16pxPaddingEachSide,
    );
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
    expect([
      width('On') >= sample('2026-01-01') + PADDING_OF_BOTH_SIDES - TEN_CH_ROUNDS_UNDER_THE_DRAWN_TEXT,
      width('Sum') >= sample('100,000.00') + PADDING_OF_BOTH_SIDES - TEN_CH_ROUNDS_UNDER_THE_DRAWN_TEXT,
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

    const headerCheckboxFirst = () => userEvent.tab();
    await headerCheckboxFirst();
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
    const screen = await render(table<Row>({ columns, rows, selection: pickedOneByOne(99), onSelectionChange }));
    const boxes = screen.getByRole('checkbox', { name: 'Select row' });

    await boxes.nth(1).click();
    await screen.rerender(table<Row>({ columns, rows, selection: pickedOneByOne(99, 2), onSelectionChange }));
    await expect.element(boxes.nth(1)).toBeChecked();
    await boxes.nth(1).click();

    expect(onSelectionChange.mock.calls).toEqual([[pickedOneByOne(99, 2)], [pickedOneByOne(99)]]);
  });

  it('with every record selected all rows are ticked but those unticked; unticking adds to them and ticking removes', async () => {
    const onSelectionChange = vi.fn();
    const columns = [nameColumn];
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const screen = await render(table<Row>({ columns, rows, selection: everyRecordBut(2), onSelectionChange }));
    const boxes = screen.getByRole('checkbox', { name: 'Select row' });

    expect([
      boxes.nth(0).element().getAttribute('aria-checked'),
      boxes.nth(1).element().getAttribute('aria-checked'),
    ]).toEqual(['true', 'false']);
    await boxes.nth(0).click();
    await boxes.nth(1).click();

    expect(onSelectionChange.mock.calls).toEqual([[everyRecordBut(2, 1)], [everyRecordBut()]]);
  });

  it('the header checkbox is checked when every record is selected, empty when none is, and partly selected otherwise', async () => {
    const columns = [nameColumn];
    const rows = [{ id: 1, name: 'Food' }];
    const states: (string | null)[] = [];
    const screen = await render(table<Row>({ columns, rows }));
    const all = screen.getByRole('checkbox', { name: 'Select all rows' });
    for (const selection of [pickedOneByOne(), everyRecordBut(), pickedOneByOne(99), everyRecordBut(99)]) {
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
    for (const selection of [pickedOneByOne(), pickedOneByOne(99), everyRecordBut(99), everyRecordBut()]) {
      await screen.rerender(table<Row>({ columns, rows, selection, onSelectionChange }));
      await all.click();
    }

    expect(onSelectionChange.mock.calls).toEqual([
      [everyRecordBut()],
      [everyRecordBut()],
      [everyRecordBut()],
      [pickedOneByOne()],
    ]);
  });

  it('ticking every record one by one selects all, and unticking every record one by one selects none', async () => {
    const onSelectionChange = vi.fn();
    const columns = [nameColumn];
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const recordOnAnotherPage = 3;
    const screen = await render(
      table<Row>({ columns, rows, total: 3, selection: pickedOneByOne(recordOnAnotherPage, 1), onSelectionChange }),
    );
    const second = screen.getByRole('checkbox', { name: 'Select row' }).nth(1);
    await second.click();
    await screen.rerender(
      table<Row>({ columns, rows, total: 3, selection: everyRecordBut(recordOnAnotherPage, 1), onSelectionChange }),
    );
    await second.click();

    expect(onSelectionChange.mock.calls).toEqual([[everyRecordBut()], [pickedOneByOne()]]);
  });

  it('the Edit button of a row calls onEdit with that row and does not change the selection', async () => {
    const onEdit = vi.fn();
    const onSelectionChange = vi.fn();
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const screen = await render(
      table<Row>({ columns: [nameColumn], rows, selection: pickedOneByOne(1), onEdit, onSelectionChange }),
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
      table<Row>({ columns: [nameColumn], rows, selection: pickedOneByOne(1), onEdit, onDelete, onSelectionChange }),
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

  it('a double-click on a row opens nothing: a row is opened by its Edit button', async () => {
    const onEdit = vi.fn();
    const onRowClick = vi.fn();
    const rows = [{ id: 1, name: 'Food' }];
    const screen = await render(table<Row>({ columns: [nameColumn], rows, onEdit, onRowClick }));

    await screen.getByRole('cell', { name: 'Food' }).dblClick();

    expect(onEdit).not.toHaveBeenCalled();
    const onlyTheFirstClickNotTheSecondThatSelectsAWord = [[rows[0]]];
    expect(onRowClick.mock.calls).toEqual(onlyTheFirstClickNotTheSecondThatSelectsAWord);
    window.getSelection()!.removeAllRanges();
  });

  it('with onRowClick a click on a row calls it at once and the active row is marked; a click on its checkbox or buttons, or one that ends a text selection, does not', async () => {
    const onRowClick = vi.fn();
    const onEdit = vi.fn();
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const screen = await render(table<Row>({ columns: [nameColumn], rows, onEdit, onRowClick, activeId: 2 }));

    await screen.getByRole('cell', { name: 'Food' }).click();
    expect(onRowClick.mock.calls).toEqual([[rows[0]]]);
    const row = (index: number) => screen.getByRole('row').nth(index).element();
    expect([row(1).getAttribute('aria-selected'), row(2).getAttribute('aria-selected')]).toEqual(['false', 'true']);
    expect([getComputedStyle(row(2)).backgroundColor, getComputedStyle(row(1)).cursor]).toEqual([
      'rgb(249, 250, 251)',
      'pointer',
    ]);

    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Edit' }).first().click();
    const clickThatEndsATextSelection = () => {
      const range = document.createRange();
      range.selectNodeContents(screen.getByRole('cell', { name: 'Rent' }).element());
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      row(2).dispatchEvent(new MouseEvent('click', { bubbles: true }));
      window.getSelection()!.removeAllRanges();
    };
    clickThatEndsATextSelection();
    expect([onRowClick.mock.calls.length, onEdit.mock.calls.length]).toEqual([1, 1]);
  });

  it('with onRowClick Tab stops at every row with a focus ring, and Enter or Space on a row calls it; a key on its checkbox or buttons does not', async () => {
    const onRowClick = vi.fn();
    const onEdit = vi.fn();
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const screen = await render(table<Row>({ columns: [nameColumn], rows, onEdit, onRowClick }));
    const row = (index: number) => screen.getByRole('row').nth(index).element() as HTMLElement;

    await screen.getByRole('checkbox', { name: 'Select all rows' }).click();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(row(1));
    const ringsOfEveryCellPinnedOnesTooForOneRingAllAround = [...row(1).querySelectorAll('td')].map(
      (cell) => getComputedStyle(cell).boxShadow,
    );
    expect(ringsOfEveryCellPinnedOnesTooForOneRingAllAround.every((ring) => ring.includes('rgb(59, 130, 246)'))).toBe(
      true,
    );
    const rings = ringsOfEveryCellPinnedOnesTooForOneRingAllAround;
    expect([rings[0] === rings[1], rings[rings.length - 1] === rings[1]]).toEqual([false, false]);
    expect(getComputedStyle(row(1)).outlineStyle).toBe('none');
    expect(getComputedStyle(row(2).querySelector('td')!).boxShadow).toBe('none');
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onRowClick.mock.calls).toEqual([[rows[0]], [rows[0]]]);

    const spaceOnTheRowCheckboxAndEnterOnEditThatComeNext = async () => {
      await userEvent.keyboard('{Tab}');
      await userEvent.keyboard(' ');
      await userEvent.keyboard('{Tab}');
      await userEvent.keyboard('{Enter}');
    };
    await spaceOnTheRowCheckboxAndEnterOnEditThatComeNext();
    expect([onRowClick.mock.calls.length, onEdit.mock.calls.length]).toEqual([2, 1]);
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(row(2));
  });

  it('with no row active, Up and Down move the focus to the previous or next row and call nothing', async () => {
    const onRowClick = vi.fn();
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
      { id: 3, name: 'Fun' },
    ];
    const screen = await render(table<Row>({ columns: [nameColumn], rows, onRowClick }));
    const row = (index: number) => screen.getByRole('row').nth(index).element() as HTMLElement;

    row(1).focus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(document.activeElement).toBe(row(3));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(row(3));
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(row(1));
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('with a row active, Up and Down make the previous or next row the active one and focus it, wherever the focus is, also on nothing in the table', async () => {
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
      { id: 3, name: 'Fun' },
    ];
    const clicked: number[] = [];
    function Active() {
      const [activeId, setActiveId] = useState<number | undefined>(2);
      return table<Row>({
        columns: [nameColumn],
        rows,
        activeId,
        onRowClick: (r) => {
          clicked.push(r.id);
          setActiveId(r.id);
        },
      });
    }
    const screen = await render(<Active />);
    const row = (index: number) => screen.getByRole('row').nth(index).element() as HTMLElement;
    await expect.element(screen.getByRole('cell', { name: 'Rent' })).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => document.activeElement).toBe(row(3));
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{ArrowUp}');
    await userEvent.keyboard('{ArrowUp}');
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(() => document.activeElement).toBe(row(1));
    expect(clicked).toEqual([3, 2, 1]);
  });

  it('the table of a page kept out of sight leaves the arrows alone', async () => {
    const onRowClick = vi.fn();
    const onPageStep = vi.fn();
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    await render(<div inert>{table<Row>({ columns: [nameColumn], rows, onRowClick, onPageStep, activeId: 1 })}</div>);

    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));

    expect([onRowClick.mock.calls.length, onPageStep.mock.calls.length, event.defaultPrevented]).toEqual([0, 0, false]);
  });

  it('an arrow pressed with Alt, Ctrl, or Cmd is left to the system', async () => {
    const onRowClick = vi.fn();
    const onPageStep = vi.fn();
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    await render(table<Row>({ columns: [nameColumn], rows, onRowClick, onPageStep, activeId: 1 }));

    const events = [
      new KeyboardEvent('keydown', { key: 'ArrowLeft', metaKey: true, bubbles: true, cancelable: true }),
      new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true }),
      new KeyboardEvent('keydown', { key: 'ArrowDown', ctrlKey: true, bubbles: true, cancelable: true }),
    ];
    for (const event of events) window.dispatchEvent(event);

    expect([onRowClick.mock.calls.length, onPageStep.mock.calls.length]).toEqual([0, 0]);
    expect(events.map((event) => event.defaultPrevented)).toEqual([false, false, false]);
  });

  it('the ring of the last row of a full table follows the rounded corners of the frame', async () => {
    const rows = [1, 2, 3, 4, 5].map((id) => ({ id, name: `Row ${id}` }));
    const screen = await render(table<Row>({ columns: [nameColumn], rows, onRowClick: vi.fn() }));
    const cells = (index: number) => [...screen.getByRole('row').nth(index).element().querySelectorAll('td')];
    const corners = (index: number) => [
      getComputedStyle(cells(index)[0]).borderBottomLeftRadius,
      getComputedStyle(cells(index)[cells(index).length - 1]).borderBottomRightRadius,
    ];
    expect([corners(5), corners(4)]).toEqual([
      ['7px', '7px'],
      ['0px', '0px'],
    ]);
  });

  it('the Edit and Delete buttons of a row show their names as tooltips', async () => {
    const rows = [{ id: 1, name: 'Food' }];
    const screen = await render(table<Row>({ columns: [nameColumn], rows, onEdit: vi.fn(), onDelete: vi.fn() }));
    const buttons = screen.getByRole('row').nth(1).getByRole('button');
    expect(buttons.elements().map((button) => button.getAttribute('aria-label'))).toEqual(['Edit', 'Delete']);
    for (const name of ['Delete', 'Edit']) {
      await screen.getByRole('button', { name }).hover();
      await expect.element(await shownTooltip(screen)).toHaveTextContent(name);
    }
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

  it('with no rows the header stays, "No <label> yet" is shown under it, and the header checkbox is disabled', async () => {
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [] }));

    await expect.element(screen.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect.element(screen.getByText('No records yet')).toBeVisible();
    const header = screen.getByRole('columnheader', { name: 'Name' }).element().getBoundingClientRect();
    expect(screen.getByText('No records yet').element().getBoundingClientRect().top).toBeGreaterThan(header.bottom);
    await expect.element(screen.getByRole('checkbox', { name: 'Select all rows' })).toBeDisabled();
    await expect.element(screen.getByRole('button', { name: 'Clear search and filters' })).not.toBeInTheDocument();
  });

  it('with no rows and onClearFilters it shows "No matching records" and a button that calls it', async () => {
    const onClearFilters = vi.fn();
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [], onClearFilters }));

    await expect.element(screen.getByText('No matching records')).toBeVisible();
    await expect.element(screen.getByText('No records yet')).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Clear search and filters' }).click();

    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it('with error it shows "Could not load the records" with a danger CircleAlert in place of the empty state', async () => {
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [], error: true, onClearFilters: vi.fn() }));

    const text = screen.getByText('Could not load the records');
    await expect.element(text).toBeVisible();
    await expect.element(screen.getByText('No matching records')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Clear search and filters' })).not.toBeInTheDocument();
    const icon = text.element().parentElement!.querySelector('svg')!;
    expect(icon.classList.contains('lucide-circle-alert')).toBe(true);
    expect(getComputedStyle(icon).color).toBe(tokenColor('danger'));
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
    await expect.element(await shown(screen.getByRole('status', { name: 'Loading' }))).toBeVisible();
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

  it('a load with no rows shows the spinner in place of the empty state, in the middle of the area of the rows as the empty state is', async () => {
    const screen = await render(table<Row>({ columns: [nameColumn], rows: [], loading: true }));

    const spinner = screen.getByRole('status', { name: 'Loading' });
    await expect.element(spinner).toBeVisible();
    await expect.element(screen.getByText('No records yet')).not.toBeInTheDocument();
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
    await expect.element(await shown(spinner)).toBeVisible();
    const areaTheSpinnerIsCenteredIn = spinner.element().parentElement!;
    const stickyCheckboxAndEditCells = [...screen.getByRole('table').element().querySelectorAll('th, td')].filter(
      (cell) => getComputedStyle(cell).position === 'sticky',
    );
    expect(stickyCheckboxAndEditCells.length).toBeGreaterThan(0);
    for (const cell of stickyCheckboxAndEditCells)
      expect(Number(getComputedStyle(areaTheSpinnerIsCenteredIn).zIndex)).toBeGreaterThan(
        Number(getComputedStyle(cell).zIndex),
      );
  });

  it('the table keeps its height whatever the state of the header checkbox', async () => {
    const columns = [nameColumn];
    const rows = [
      { id: 1, name: 'Food' },
      { id: 2, name: 'Rent' },
    ];
    const heights: number[] = [];
    const screen = await render(table<Row>({ columns, rows }));
    for (const selection of [pickedOneByOne(), pickedOneByOne(1), everyRecordBut()]) {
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

  it('without onEdit has no edit column', async () => {
    const screen = await render(
      <DataTable<Row>
        label="Records"
        columns={[nameColumn]}
        rows={rows}
        onSortChange={vi.fn()}
        total={2}
        selection={pickedOneByOne()}
        onSelectionChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Edit' }).elements()).toHaveLength(0);
    const checkboxNameAndFiller = 3;
    expect(screen.getByRole('row').nth(1).element().querySelectorAll('td')).toHaveLength(checkboxNameAndFiller);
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
    const buttonOf28pxAnd16pxPaddingEachSideNarrowerThanTheTextDefault = 60;
    expect(header.element().getBoundingClientRect().width).toBe(
      buttonOf28pxAnd16pxPaddingEachSideNarrowerThanTheTextDefault,
    );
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
    const transparentSoCellsUnderItShowThrough = 'rgba(0, 0, 0, 0)';
    expect([getComputedStyle(box).backgroundColor, getComputedStyle(edit).backgroundColor]).not.toContain(
      transparentSoCellsUnderItShowThrough,
    );
    await screen.getByRole('button', { name: 'Edit' }).click();
    expect(onEdit).toHaveBeenCalledOnce();
  });
});
