import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { ReportTable, reportCsv } from '../../../src/components/reports';
import type { ReportColumn, ReportTableProps } from '../../../src/components/reports';

type Row = { name: string; amount: number; share: number };

const text = 'rgb(55, 65, 81)';
const textMuted = 'rgb(107, 114, 128)';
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
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent(long);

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
});
