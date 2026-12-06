import { tokenColor } from '../token-color';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ReportTable, reportCsv } from '../../../src/components/reports';
import type { ReportColumn, ReportTableProps } from '../../../src/components/reports';
import { shownTooltip } from '../tooltip';

type Row = { name: string; amount: number; share: number; color?: string | null; count?: number };

const text = 'rgb(55, 65, 81)';
const textFaint = 'rgb(136, 144, 156)';
const textMuted = 'rgb(100, 108, 120)';
const textSecondary = 'rgb(75, 85, 99)';
const surfaceMuted = 'rgb(249, 250, 251)';
const surfaceSubtle = 'rgb(243, 244, 246)';
const border = 'rgb(229, 231, 235)';
const surface = 'rgb(255, 255, 255)';

const columns: ReportColumn<Row>[] = [
  { key: 'name', header: 'Category', kind: 'text', value: (r) => r.name },
  { key: 'amount', header: 'Total', fileHeader: 'Total (EUR)', kind: 'amount', value: (r) => r.amount },
  { key: 'share', header: 'Total %', kind: 'percent', value: (r) => r.share },
];

const rows: Row[] = [
  { name: 'Bills', amount: 2000, share: 66.666 },
  { name: 'Food', amount: 1000, share: 33.333 },
];
const total: Row = { name: 'Total', amount: 3000, share: 100 };

/** A ReportTable with defaults for every prop the test does not set. */
const table = (props: Partial<ReportTableProps<Row>> = {}) => (
  <ReportTable<Row> columns={columns} rows={rows} total={total} {...props} />
);

/** The text of every cell, row by row, header first; the empty space after the columns is not a cell of a column. */
const cells = (element: HTMLElement) =>
  [...element.querySelectorAll('tr')].map((tr) =>
    [...tr.querySelectorAll('th:not([aria-hidden]), td:not([aria-hidden])')].map((cell) => cell.textContent),
  );

describe('ReportTable', () => {
  it('shows a header row, a row per row, and the Total row last: text as is, amounts and percentages formatted', async () => {
    const screen = await render(table());

    await expect.element(screen.getByRole('table')).toBeVisible();
    expect(cells(screen.getByRole('table').element() as HTMLElement)).toEqual([
      ['Category', 'Total', 'Total %'],
      ['Bills', '2,000.00', '66.7%'],
      ['Food', '1,000.00', '33.3%'],
      ['Total', '3,000.00', '100.0%'],
    ]);
  });

  it('headers are Overline text-secondary on surface-muted; every cell has 12px padding; nothing wraps', async () => {
    const screen = await render(table());
    const element = screen.getByRole('table').element();

    const header = getComputedStyle(element.querySelector('th')!);
    expect([
      header.textTransform,
      header.fontSize,
      header.fontWeight,
      header.color,
      getComputedStyle(element.querySelector('thead')!).backgroundColor,
    ]).toEqual(['uppercase', '12px', '600', textSecondary, surfaceMuted]);
    for (const cell of element.querySelectorAll('th:not([aria-hidden]), td:not([aria-hidden])')) {
      const style = getComputedStyle(cell);
      expect([style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft, style.whiteSpace]).toEqual([
        '12px',
        '12px',
        '12px',
        '12px',
        'nowrap',
      ]);
    }
  });

  it('text is Body text, left; amounts and percentages Numeric, right, at least 10ch of values; percentages text-muted', async () => {
    const screen = await render(
      <div>
        {table({ rows: [{ name: 'Bills', amount: 1, share: 1 }] })}
        <span data-testid="ten" className="font-numeric inline-block w-[10ch]" />
      </div>,
    );
    const [name, amount, share] = [
      ...screen.getByRole('table').element().querySelectorAll('tbody td:not([aria-hidden])'),
    ];
    const styleOf = (cell: Element) => {
      const style = getComputedStyle(cell);
      return [style.fontFamily.split(',')[0], style.fontSize, style.textAlign, style.color];
    };
    const ten = screen.getByTestId('ten').element().getBoundingClientRect().width;

    expect(styleOf(name)).toEqual(['Inter', '14px', 'left', text]);
    expect(styleOf(amount)).toEqual(['"JetBrains Mono"', '14px', 'right', text]);
    expect(styleOf(share)).toEqual(['"JetBrains Mono"', '14px', 'right', textMuted]);
    expect(getComputedStyle(amount).fontVariantNumeric).toBe('tabular-nums');
    for (const cell of [amount, share]) expect(cell.getBoundingClientRect().width).toBeGreaterThanOrEqual(ten + 24);
    for (const header of screen.getByRole('table').element().querySelectorAll('th:not([aria-hidden])'))
      expect(getComputedStyle(header).textAlign).toBe(header.textContent === 'Category' ? 'left' : 'right');
  });

  it('the Total row is bold on surface-subtle, every cell in text', async () => {
    const screen = await render(table());
    const totalRow = screen.getByRole('table').element().querySelector('tfoot tr')!;

    expect(getComputedStyle(totalRow).backgroundColor).toBe(surfaceSubtle);
    for (const cell of totalRow.querySelectorAll('td:not([aria-hidden])'))
      expect([getComputedStyle(cell).fontWeight, getComputedStyle(cell).color]).toEqual(['600', text]);
    for (const cell of screen.getByRole('table').element().querySelectorAll('tbody td:not([aria-hidden])'))
      expect(getComputedStyle(cell).fontWeight).toBe('400');
  });

  it('a first-column value longer than 30 characters ends with "..." and shows the whole text in a tooltip', async () => {
    const long = 'Weekly shop at the market and the supermarket';
    const screen = await render(
      <div className="p-16">{table({ rows: [{ name: long, amount: 1, share: 1 }, rows[0]] })}</div>,
    );

    await screen.getByText('Weekly shop at the market and ...').hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);

    await screen.getByText('Bills').hover();
    await screen.getByText('Bills').hover({ position: { x: 1, y: 1 } });
    await new Promise((resolve) => setTimeout(resolve, 500));
    await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument();
  });

  it('is as wide as its container, in a border frame with an 8px radius, rows split by border lines, without hover', async () => {
    const screen = await render(<div style={{ width: 900 }}>{table()}</div>);
    const element = screen.getByRole('table').element();
    const frame = getComputedStyle(element.parentElement!);

    expect([frame.borderTopWidth, frame.borderTopColor, frame.borderTopLeftRadius]).toEqual(['1px', border, '8px']);
    expect(element.parentElement!.getBoundingClientRect().width).toBe(900);
    expect(element.getBoundingClientRect().width).toBe(898);
    // Columns packed to the left: every column as wide as its content, the empty space after the last one.
    const share = screen.getByText('Total %', { exact: true }).element().getBoundingClientRect();
    expect(share.right).toBeLessThan(element.getBoundingClientRect().left + 400);
    // The line runs over every cell, the first column included, whose background would cover a line of the row.
    for (const td of element.querySelectorAll('tbody td, tfoot td'))
      expect([getComputedStyle(td).borderTopWidth, getComputedStyle(td).borderTopColor]).toEqual(['1px', border]);

    const bills = screen.getByRole('row', { name: /Bills/ });
    await bills.hover();
    expect([getComputedStyle(bills.element()).backgroundColor, getComputedStyle(bills.element()).cursor]).toEqual([
      'rgba(0, 0, 0, 0)',
      'auto',
    ]);
  });

  it('narrower than its columns, it scrolls inside its frame; the first column stays at the left with its row background', async () => {
    const wide: ReportColumn<Row>[] = [
      columns[0],
      ...Array.from({ length: 10 }, (_, i) => ({
        key: `amount${i}`,
        header: `Amount ${i}`,
        kind: 'amount' as const,
        value: (r: Row) => r.amount,
      })),
    ];
    const screen = await render(<div style={{ width: 300 }}>{table({ columns: wide })}</div>);
    const frame = screen.getByRole('table').element().parentElement!;
    const firstCells = () => [...frame.querySelectorAll('tr')].map((tr) => tr.querySelector<HTMLElement>('th, td')!);
    const frameLeft = frame.getBoundingClientRect().left + 1;

    expect(frame.scrollWidth).toBeGreaterThan(frame.clientWidth);
    frame.scrollLeft = 200;
    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(frame.scrollLeft).toBe(200);
    for (const cell of firstCells()) expect(cell.getBoundingClientRect().left).toBe(frameLeft);
    expect(firstCells().map((cell) => getComputedStyle(cell).backgroundColor)).toEqual([
      surfaceMuted,
      surface,
      surface,
      surfaceSubtle,
    ]);
  });

  it('renders a ColorDot before the first-column text when color returns a value and skips it when null', async () => {
    const coloredRows: Row[] = [
      { name: 'Bills', amount: 2000, share: 66.7, color: '#2563eb' },
      { name: 'Food', amount: 1000, share: 33.3, color: '#16a34a' },
    ];
    const coloredColumns: ReportColumn<Row>[] = [
      { key: 'name', header: 'Category', kind: 'text', value: (r) => r.name, color: (r) => r.color ?? null },
      columns[1],
      columns[2],
    ];
    const screen = await render(
      <ReportTable columns={coloredColumns} rows={coloredRows} total={{ ...total, color: null }} />,
    );
    const element = screen.getByRole('table').element();
    const dots = [...element.querySelectorAll<HTMLElement>('[data-dot]')];

    expect(dots).toHaveLength(2);
    expect(dots.map((dot) => getComputedStyle(dot).backgroundColor)).toEqual(['rgb(37, 99, 235)', 'rgb(22, 163, 74)']);
    expect(element.querySelector('tfoot [data-dot]')).toBeNull();
  });

  it('mutes zero amounts and percentages on data rows when muteZero is set, but shows real values on Total', async () => {
    const zeroRows: Row[] = [
      { name: 'Bills', amount: 100, share: 100 },
      { name: 'Zero', amount: 0, share: 0.001 },
    ];
    const zeroTotal: Row = { name: 'Total', amount: 0, share: 0 };
    const mutedColumns: ReportColumn<Row>[] = [
      columns[0],
      { ...columns[1], muteZero: true },
      { ...columns[2], muteZero: true },
    ];
    const screen = await render(<ReportTable columns={mutedColumns} rows={zeroRows} total={zeroTotal} />);
    const element = screen.getByRole('table').element() as HTMLElement;

    expect(cells(element)).toEqual([
      ['Category', 'Total', 'Total %'],
      ['Bills', '100.00', '100.0%'],
      ['Zero', '—', '—'],
      ['Total', '0.00', '0.0%'],
    ]);
    const zeroCells = [...element.querySelectorAll('tbody tr')[1].querySelectorAll('td:not([aria-hidden])')];
    expect(getComputedStyle(zeroCells[1]).color).toBe(textFaint);
    expect(getComputedStyle(zeroCells[2]).color).toBe(textFaint);
    const totalCells = [...element.querySelectorAll('tfoot td:not([aria-hidden])')];
    expect(getComputedStyle(totalCells[1]).color).toBe(text);
    expect(getComputedStyle(totalCells[2]).color).toBe(text);
  });

  it('renders shareBar with scaled colored bar on data rows and plain bold percent on Total, and formats count', async () => {
    const richRows: Row[] = [
      { name: 'Bills', amount: 2000, share: 66.666, color: '#2563eb', count: 1234 },
      { name: 'Food', amount: 1000, share: 33.333, color: '#16a34a', count: 5 },
    ];
    const richTotal: Row = { name: 'Total', amount: 3000, share: 100, color: null, count: 1239 };
    const richColumns: ReportColumn<Row>[] = [
      columns[0],
      { key: 'count', header: 'Count', kind: 'count', value: (r) => r.count ?? 0 },
      {
        key: 'share',
        header: 'Share',
        kind: 'shareBar',
        value: (r) => r.share,
        barColor: (r) => r.color ?? null,
      },
    ];
    const screen = await render(<ReportTable columns={richColumns} rows={richRows} total={richTotal} />);
    const element = screen.getByRole('table').element() as HTMLElement;

    expect(cells(element)).toEqual([
      ['Category', 'Count', 'Share'],
      ['Bills', '1,234', '66.7%'],
      ['Food', '5', '33.3%'],
      ['Total', '1,239', '100.0%'],
    ]);

    const bodyBars = [...element.querySelectorAll('tbody td:nth-child(3) [aria-hidden] > span')];
    expect(bodyBars).toHaveLength(2);
    expect((bodyBars[0] as HTMLElement).style.width).toBe('66.666%');
    expect(getComputedStyle(bodyBars[0]).backgroundColor).toBe('rgb(37, 99, 235)');
    expect((bodyBars[1] as HTMLElement).style.width).toBe('33.333%');
    expect(getComputedStyle(bodyBars[1]).backgroundColor).toBe('rgb(22, 163, 74)');
    expect(element.querySelector('tfoot td:nth-child(3) [aria-hidden]')).toBeNull();
  });

  it('sorts rows on sortable headers: text starts asc and numeric starts desc', async () => {
    const sortRows: Row[] = [
      { name: 'Food', amount: 1000, share: 33.3 },
      { name: 'Travel', amount: 3000, share: 50.0 },
      { name: 'Bills', amount: 2000, share: 16.7 },
    ];
    const sortColumns: ReportColumn<Row>[] = [
      { key: 'name', header: 'Category', kind: 'text', value: (r) => r.name, sortable: true },
      { key: 'amount', header: 'Total', kind: 'amount', value: (r) => r.amount, sortable: true },
      columns[2],
    ];
    const screen = await render(<ReportTable columns={sortColumns} rows={sortRows} total={total} />);
    const element = screen.getByRole('table').element() as HTMLElement;

    // First click on numeric column -> desc
    await screen.getByRole('button', { name: 'Total' }).click();
    expect(cells(element).map((r) => r[0])).toEqual(['Category', 'Travel', 'Bills', 'Food', 'Total']);
    expect(screen.getByRole('columnheader', { name: 'Total' }).element().getAttribute('aria-sort')).toBe('descending');

    // Second click on numeric column -> asc
    await screen.getByRole('button', { name: 'Total' }).click();
    expect(cells(element).map((r) => r[0])).toEqual(['Category', 'Food', 'Bills', 'Travel', 'Total']);
    expect(screen.getByRole('columnheader', { name: 'Total' }).element().getAttribute('aria-sort')).toBe('ascending');

    // First click on text column -> asc
    await screen.getByRole('button', { name: 'Category' }).click();
    expect(cells(element).map((r) => r[0])).toEqual(['Category', 'Bills', 'Food', 'Travel', 'Total']);
    expect(screen.getByRole('columnheader', { name: 'Category' }).element().getAttribute('aria-sort')).toBe(
      'ascending',
    );

    // Second click on text column -> desc
    await screen.getByRole('button', { name: 'Category' }).click();
    expect(cells(element).map((r) => r[0])).toEqual(['Category', 'Travel', 'Food', 'Bills', 'Total']);
    expect(screen.getByRole('columnheader', { name: 'Category' }).element().getAttribute('aria-sort')).toBe(
      'descending',
    );
  });

  it('a third click on a sorted column returns the rows to the order they were given in, with the Total and footer rows in place', async () => {
    const sortRows: Row[] = [
      { name: 'Food', amount: 1000, share: 33.3 },
      { name: 'Travel', amount: 3000, share: 50.0 },
      { name: 'Bills', amount: 2000, share: 16.7 },
    ];
    const sortColumns: ReportColumn<Row>[] = [
      { key: 'name', header: 'Category', kind: 'text', value: (r) => r.name, sortable: true },
      { key: 'amount', header: 'Total', kind: 'amount', value: (r) => r.amount, sortable: true },
      columns[2],
    ];
    const screen = await render(
      <ReportTable
        columns={sortColumns}
        rows={sortRows}
        footerRows={[{ name: 'Less: Taxes Due', amount: -250, share: 0 }]}
        total={total}
      />,
    );
    const element = screen.getByRole('table').element() as HTMLElement;
    const names = () => cells(element).map((r) => r[0]);
    const sortOf = (name: string) => screen.getByRole('columnheader', { name }).element().getAttribute('aria-sort');
    const tail = ['Less: Taxes Due', 'Total'];

    await screen.getByRole('button', { name: 'Total' }).click();
    expect(names()).toEqual(['Category', 'Travel', 'Bills', 'Food', ...tail]);
    await screen.getByRole('button', { name: 'Total' }).click();
    expect(names()).toEqual(['Category', 'Food', 'Bills', 'Travel', ...tail]);
    await screen.getByRole('button', { name: 'Total' }).click();
    expect(names()).toEqual(['Category', 'Food', 'Travel', 'Bills', ...tail]);
    expect(sortOf('Total')).toBeNull();

    // A text column goes ascending, descending, and back as well.
    await screen.getByRole('button', { name: 'Category' }).click();
    await screen.getByRole('button', { name: 'Category' }).click();
    expect(names()).toEqual(['Category', 'Travel', 'Food', 'Bills', ...tail]);
    await screen.getByRole('button', { name: 'Category' }).click();
    expect(names()).toEqual(['Category', 'Food', 'Travel', 'Bills', ...tail]);
    expect(sortOf('Category')).toBeNull();
  });

  it('a click on another column while one is sorted starts the cycle of that column', async () => {
    const sortRows: Row[] = [
      { name: 'Food', amount: 1000, share: 33.3 },
      { name: 'Travel', amount: 3000, share: 50.0 },
      { name: 'Bills', amount: 2000, share: 16.7 },
    ];
    const sortColumns: ReportColumn<Row>[] = [
      { key: 'name', header: 'Category', kind: 'text', value: (r) => r.name, sortable: true },
      { key: 'amount', header: 'Total', kind: 'amount', value: (r) => r.amount, sortable: true },
      columns[2],
    ];
    const screen = await render(<ReportTable columns={sortColumns} rows={sortRows} total={total} />);
    const element = screen.getByRole('table').element() as HTMLElement;
    const names = () => cells(element).map((r) => r[0]);
    const sortOf = (name: string) => screen.getByRole('columnheader', { name }).element().getAttribute('aria-sort');

    await screen.getByRole('button', { name: 'Total' }).click();
    await screen.getByRole('button', { name: 'Total' }).click();
    expect(sortOf('Total')).toBe('ascending');

    await screen.getByRole('button', { name: 'Category' }).click();
    expect(names()).toEqual(['Category', 'Bills', 'Food', 'Travel', 'Total']);
    expect(sortOf('Category')).toBe('ascending');
    expect(sortOf('Total')).toBeNull();
    await screen.getByRole('button', { name: 'Category' }).click();
    expect(sortOf('Category')).toBe('descending');
    await screen.getByRole('button', { name: 'Category' }).click();
    expect(names()).toEqual(['Category', 'Food', 'Travel', 'Bills', 'Total']);
  });

  it('tells a page that controls the sort that the third click leaves no sort', async () => {
    const sortColumns: ReportColumn<Row>[] = [
      columns[0],
      { key: 'amount', header: 'Total', kind: 'amount', value: (r) => r.amount, sortable: true },
      columns[2],
    ];
    const onSortChange = vi.fn();
    const screen = await render(
      <ReportTable
        columns={sortColumns}
        rows={rows}
        total={total}
        sort={{ key: 'amount', direction: 'asc' }}
        onSortChange={onSortChange}
      />,
    );

    await screen.getByRole('button', { name: 'Total' }).click();
    expect(onSortChange).toHaveBeenCalledWith(null);
  });

  it('supports controlled sort, onSortChange, and custom sortValue', async () => {
    const sortRows: Row[] = [
      { name: 'Food', amount: 1000, share: 33.3, count: 2 },
      { name: 'Travel', amount: 3000, share: 50.0, count: 10 },
      { name: 'Bills', amount: 2000, share: 16.7, count: 1 },
    ];
    const sortColumns: ReportColumn<Row>[] = [
      {
        key: 'name',
        header: 'Category',
        kind: 'text',
        value: (r) => r.name,
        sortValue: (r) => r.count ?? 0,
        sortable: true,
      },
      { key: 'amount', header: 'Total', kind: 'amount', value: (r) => r.amount, sortable: true },
      columns[2],
    ];
    const onSortChange = vi.fn();
    const screen = await render(
      <ReportTable
        columns={sortColumns}
        rows={sortRows}
        total={total}
        sort={{ key: 'name', direction: 'asc' }}
        onSortChange={onSortChange}
      />,
    );
    expect(cells(screen.getByRole('table').element() as HTMLElement).map((r) => r[0])).toEqual([
      'Category',
      'Bills',
      'Food',
      'Travel',
      'Total',
    ]);
    await screen.getByRole('button', { name: 'Total' }).click();
    expect(onSortChange).toHaveBeenCalledWith({ key: 'amount', direction: 'desc' });
  });

  it('supports clickable rows, hover and selectedKey highlight, and renderExpanded panel beneath the selected row', async () => {
    function ExpandableTable() {
      const [selected, setSelected] = useState<string | null>(null);
      return (
        <ReportTable
          columns={columns}
          rows={rows}
          total={total}
          rowKey={(r) => r.name}
          selectedKey={selected}
          onRowClick={(r) => setSelected((prev) => (prev === r.name ? null : r.name))}
          renderExpanded={(r) => <div data-testid="expanded">Details for {r.name}</div>}
        />
      );
    }

    const screen = await render(<ExpandableTable />);
    const billsRow = screen.getByRole('row', { name: /^Bills/ });
    const foodRow = screen.getByRole('row', { name: /^Food/ });
    expect(getComputedStyle(billsRow.element()).cursor).toBe('pointer');

    await foodRow.hover();
    expect(getComputedStyle(foodRow.element()).backgroundColor).toBe(surfaceMuted);
    expect(getComputedStyle(foodRow.element().querySelector('td')!).backgroundColor).toBe(surfaceMuted);

    await billsRow.click();
    await expect.element(screen.getByTestId('expanded')).toHaveTextContent('Details for Bills');

    const tableEl = screen.getByRole('table').element();
    const bodyRows = [...tableEl.querySelectorAll('tbody tr')];
    expect(bodyRows).toHaveLength(3);
    // Expanded row immediately follows Bills (index 0 -> expanded at index 1)
    expect(bodyRows[1].querySelector('td')?.getAttribute('colspan')).toBe(String(columns.length + 1));
    expect(bodyRows[1].textContent).toBe('Details for Bills');
    expect(getComputedStyle(bodyRows[0]).backgroundColor).toBe(surfaceMuted);
    expect(getComputedStyle(bodyRows[0].querySelector('td')!).backgroundColor).toBe(surfaceMuted);

    // Clicking again collapses
    await billsRow.click();
    await expect.element(screen.getByTestId('expanded')).not.toBeInTheDocument();
  });

  it('renders zeroLabel for zero amounts in success color while exporting 0.00 in CSV', async () => {
    type DueRow = { id: number; name: string; due: number };
    const dueColumns: ReportColumn<DueRow>[] = [
      {
        key: 'name',
        header: 'Category',
        kind: 'text',
        value: (r) => r.name,
      },
      {
        key: 'due',
        header: 'Due',
        kind: 'amount',
        zeroLabel: 'Settled',
        value: (r) => r.due,
      },
    ];
    const dueRows: DueRow[] = [
      { id: 1, name: 'Income', due: 0 },
      { id: 2, name: 'Military', due: 42.5 },
    ];
    const dueTotal: DueRow = { id: 0, name: 'Total', due: 42.5 };
    const screen = await render(
      <ReportTable
        rows={dueRows}
        total={dueTotal}
        currencySymbol="€"
        rowKey={(r) => String(r.id)}
        columns={dueColumns}
      />,
    );

    const settledCell = screen.getByText('Settled');
    await expect.element(settledCell).toBeInTheDocument();
    expect(settledCell.element().className).toContain('text-success');
    await expect.element(screen.getByText('42.50 €').first()).toBeInTheDocument();

    expect(reportCsv(dueColumns, dueRows, dueTotal)).toEqual([
      ['Category', 'Due'],
      ['Income', '0.00'],
      ['Military', '42.50'],
      ['Total', '42.50'],
    ]);
  });

  it('supports badge, tone, minWidth, minDecimals, and omitting total', async () => {
    type StockRow = { name: string; qty: number; gain: number; closed: boolean };
    const stockCols: ReportColumn<StockRow>[] = [
      {
        key: 'name',
        header: 'Stock',
        kind: 'text',
        minWidth: 'min-w-[13rem]',
        badge: (r) => (r.closed ? 'Closed' : null),
        value: (r) => r.name,
      },
      { key: 'qty', header: 'Qty', kind: 'count', decimals: 4, minDecimals: 2, value: (r) => r.qty },
      {
        key: 'gain',
        header: 'Gain',
        kind: 'amount',
        tone: (r) => (r.gain > 0 ? 'success' : r.gain < 0 ? 'danger' : null),
        value: (r) => r.gain,
      },
    ];
    const stockRows: StockRow[] = [
      { name: 'VWCE', qty: 10.5, gain: 250, closed: false },
      { name: 'AAPL', qty: 0, gain: -50, closed: true },
    ];

    const screen = await render(<ReportTable columns={stockCols} rows={stockRows} currencySymbol="€" />);
    const table = screen.getByRole('table').element();

    expect(table.querySelector('tfoot')).toBeNull();
    await expect.element(screen.getByText('Closed')).toBeVisible();
    await expect.element(screen.getByText('10.50')).toBeVisible();
    await expect.element(screen.getByText('0.00')).toBeVisible();
    expect(screen.getByText('250.00 €').element().className).toContain('text-success');
    expect(screen.getByText('-50.00 €').element().className).toContain('text-danger');
    expect(screen.getByText('VWCE').element().closest('td')?.className).toContain('min-w-[13rem]');
  });
});

describe('reportCsv', () => {
  it('gives the file headers (the table header where none), a row per row, and the Total row, numbers as files have them', () => {
    expect(reportCsv(columns, [...rows, { name: 'Refund', amount: -12.5, share: -0.4 }], total)).toEqual([
      ['Category', 'Total (EUR)', 'Total %'],
      ['Bills', '2000.00', '66.7'],
      ['Food', '1000.00', '33.3'],
      ['Refund', '-12.50', '-0.4'],
      ['Total', '3000.00', '100.0'],
    ]);
  });

  it('formats count as integer strings, shareBar as 1-decimal percentages, and respects optional sort', () => {
    const extraColumns: ReportColumn<Row>[] = [
      columns[0],
      { key: 'count', header: 'Count', kind: 'count', value: (r) => r.count ?? 0 },
      { key: 'share', header: 'Share', kind: 'shareBar', value: (r) => r.share },
    ];
    const extraRows: Row[] = [
      { name: 'Food', amount: 1000, share: 33.333, count: 5 },
      { name: 'Bills', amount: 2000, share: 66.666, count: 1234 },
    ];
    const extraTotal: Row = { name: 'Total', amount: 3000, share: 100, count: 1239 };

    expect(reportCsv(extraColumns, extraRows, extraTotal, { key: 'count', direction: 'desc' })).toEqual([
      ['Category', 'Count', 'Share'],
      ['Bills', '1234', '66.7'],
      ['Food', '5', '33.3'],
      ['Total', '1239', '100.0'],
    ]);
  });

  it('renders optional footerRows in tfoot above the Total row', async () => {
    const screen = await render(
      <ReportTable
        columns={columns}
        rows={rows}
        footerRows={[{ name: 'Less: Taxes Due', amount: -250, share: 0 }]}
        total={{ name: 'Net Total', amount: 2750, share: 100 }}
        rowKey={(row) => row.name}
        currencySymbol="€"
      />,
    );

    const tfoot = screen.getByRole('rowgroup').nth(2);
    await expect.element(tfoot.getByText('Less: Taxes Due')).toBeVisible();
    await expect.element(tfoot.getByText('-250.00 €')).toBeVisible();
    await expect.element(tfoot.getByText('Net Total')).toBeVisible();
    await expect.element(tfoot.getByText('2,750.00 €')).toBeVisible();
  });
});

describe('comparison columns', () => {
  type CompRow = { name: string; diff: number; shift: number | null; favorable: 'up' | 'down' };
  const toneOf = (r: CompRow) =>
    Math.abs(r.diff) < 0.005 ? null : (r.favorable === 'up' ? r.diff > 0 : r.diff < 0) ? 'success' : 'danger';
  const compCols: ReportColumn<CompRow>[] = [
    { key: 'name', header: 'Item', kind: 'text', value: (r) => r.name },
    { key: 'diff', header: 'Difference', kind: 'difference', value: (r) => r.diff, tone: toneOf },
    { key: 'shift', header: 'Share Shift', kind: 'shareShift', value: (r) => r.shift },
  ];
  const compRows: CompRow[] = [
    { name: 'Income', diff: 1500, shift: 2.4, favorable: 'up' },
    { name: 'Expenses', diff: 500, shift: -1.2, favorable: 'down' },
    { name: 'Flat', diff: 0, shift: null, favorable: 'up' },
  ];
  const compTotal: CompRow = { name: 'Total', diff: 1000, shift: null, favorable: 'up' };

  it('shows difference with color and sign of its direction and share shift in pp without color', async () => {
    const screen = await render(
      <ReportTable columns={compCols} rows={compRows} total={compTotal} currencySymbol="€" />,
    );

    const incDiff = screen.getByText('+1,500.00 €');
    await expect.element(incDiff).toBeVisible();
    expect(getComputedStyle(incDiff.element().closest('td')!).color).toBe(tokenColor('success'));

    const expDiff = screen.getByText('+500.00 €');
    await expect.element(expDiff).toBeVisible();
    expect(getComputedStyle(expDiff.element().closest('td')!).color).toBe(tokenColor('danger'));

    const flatDiff = screen.getByText('0.00 €');
    await expect.element(flatDiff).toBeVisible();
    expect(getComputedStyle(flatDiff.element().closest('td')!).color).toBe(textSecondary);

    const incShift = screen.getByText('+2.4 pp');
    await expect.element(incShift).toBeVisible();
    expect(getComputedStyle(incShift.element()).color).toBe(textMuted);
  });

  it('exports signed differences and share shifts in reportCsv', () => {
    expect(reportCsv(compCols, compRows, compTotal)).toEqual([
      ['Item', 'Difference', 'Share Shift'],
      ['Income', '+1500.00', '+2.4'],
      ['Expenses', '+500.00', '-1.2'],
      ['Flat', '0.00', ''],
      ['Total', '+1000.00', ''],
    ]);
  });
});
