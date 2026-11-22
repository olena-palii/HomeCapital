import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { toPng } from 'html-to-image';
import type { Api } from '@ipc/contract';
import type { HistoryPoint, SummaryRow, YearPeriod } from '@services';
import { ExpensesReportPage } from '../../../src/pages/ExpensesReportPage';
import type { ReportScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

// The drawing itself is not tested: it answers this image.
vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

type Reports = Api['expenseReports'];

/** The year list: 2024 whole, 2025 narrowed to its data, from March to today. */
const years: YearPeriod[] = [
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-03-01', to: '2025-11-22' },
];

/** A summary row of a category, its split amounts and percentages of `of`. */
function row(
  category_id: number | null,
  category: string,
  total: number,
  mandatory: number,
  regular: number,
  of: number,
) {
  const percent = (part: number) => (part / of) * 100;
  return {
    category_id,
    category,
    color: category_id === null ? null : '#2563eb',
    total,
    total_percent: percent(total),
    mandatory,
    mandatory_percent: percent(mandatory),
    non_mandatory: total - mandatory,
    non_mandatory_percent: percent(total - mandatory),
    regular,
    regular_percent: percent(regular),
    non_regular: total - regular,
    non_regular_percent: percent(total - regular),
  } satisfies SummaryRow;
}

const bills = row(1, 'Bills', 2000, 2000, 2000, 3000);
const food = row(2, 'Food', 1000, 400, 0, 3000);
const totals = row(null, 'Total', 3000, 2400, 2000, 3000);

const summaryOf = (rows: SummaryRow[], total: SummaryRow) => ({
  ok: true as const,
  data: {
    period: { from: '2025-03-01', to: '2025-11-22' },
    rows,
    totals: total,
    slices: rows.map((r) => ({
      category_id: r.category_id,
      category: r.category,
      color: r.color,
      total: r.total,
      total_percent: r.total_percent,
    })),
  },
});

const historyOf = (points: HistoryPoint[]) => ({ ok: true as const, data: points });

const point = (year: number, total: number): HistoryPoint => ({
  year,
  total,
  mandatory: total,
  non_mandatory: 0,
  regular: 0,
  non_regular: 0,
});

/** The backend of the page: the year list and the three report calls, each recording what it was asked. */
function backend(stubs: Partial<Reports> = {}, extra: ApiStubs = {}) {
  const reports = {
    summary: vi.fn<Reports['summary']>(stubs.summary ?? (() => Promise.resolve(summaryOf([bills, food], totals)))),
    monthlySummary: vi.fn<Reports['monthlySummary']>(
      stubs.monthlySummary ??
        (() =>
          Promise.resolve({
            ok: true as const,
            data: {
              period: { from: '2025-03-01', to: '2025-10-31', months: 8 },
              rows: [row(1, 'Bills', 250, 250, 250, 375), row(2, 'Food', 125, 50, 0, 375)],
              totals: row(null, 'Total', 375, 300, 250, 375),
            },
          })),
    ),
    history: vi.fn<Reports['history']>(
      stubs.history ?? (() => Promise.resolve(historyOf([point(2024, 1200), point(2025, 3000)]))),
    ),
  };
  const api = installFakeApi({
    ...extra,
    years: { list: () => Promise.resolve(years), ...extra.years },
    expenseReports: reports,
  });
  return { ...reports, api };
}

const scope: ReportScope = { year: 2025, currency: 'EUR', currencySymbol: '€' };

const text = 'rgb(55, 65, 81)';
const textMuted = 'rgb(107, 114, 128)';

/** The text of every cell of a table, row by row, header first; the empty space after the columns is no cell. */
const cellsOf = (table: Element) =>
  [...table.querySelectorAll('tr')].map((tr) =>
    [...tr.querySelectorAll('th:not([aria-hidden]), td:not([aria-hidden])')].map((cell) => cell.textContent),
  );

describe('ExpensesReportPage', () => {
  it('shows "Expenses Report" and the donut of the year, from summary of the year period and the currency', async () => {
    const { summary } = backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);

    await expect.element(screen.getByRole('heading', { level: 1, name: 'Expenses Report' })).toBeVisible();
    await expect.element(screen.getByRole('heading', { level: 2, name: 'Expenses by Category' })).toBeVisible();
    await expect.element(screen.getByText('3k €', { exact: true })).toBeVisible();
    expect(summary).toHaveBeenCalledWith({ from: '2025-03-01', to: '2025-11-22', currency: 'EUR' });
  });

  it('the sections are Expenses by Category, Expense Summary, Expense Monthly, and Expense History, in this order', async () => {
    backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);

    await expect.element(screen.getByRole('region', { name: 'Expense History' })).toBeVisible();
    expect(
      screen
        .getByRole('region')
        .elements()
        .map((region) => region.querySelector('h2')!.textContent),
    ).toEqual(['Expenses by Category', 'Expense Summary', 'Expense Monthly', 'Expense History']);
  });

  it('Expense Summary shows a row per category and the Total row in the columns of 6.1, from the same summary', async () => {
    const { summary } = backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const table = screen.getByRole('region', { name: 'Expense Summary' }).getByRole('table');

    await expect.element(table).toBeVisible();
    expect(cellsOf(table.element())).toEqual([
      [
        'Category',
        'Total',
        'Total %',
        'Mandatory',
        'Mand. %',
        'Non-Mand.',
        'Non-M. %',
        'Regular',
        'Reg. %',
        'Non-Reg.',
        'Non-R. %',
      ],
      ['Bills', '2,000.00', '66.7%', '2,000.00', '66.7%', '0.00', '0.0%', '2,000.00', '66.7%', '0.00', '0.0%'],
      ['Food', '1,000.00', '33.3%', '400.00', '13.3%', '600.00', '20.0%', '0.00', '0.0%', '1,000.00', '33.3%'],
      ['Total', '3,000.00', '100.0%', '2,400.00', '80.0%', '600.00', '20.0%', '2,000.00', '66.7%', '1,000.00', '33.3%'],
    ]);
    const bills = table.element().querySelectorAll('tbody tr')[0].querySelectorAll('td');
    expect([getComputedStyle(bills[1]).color, getComputedStyle(bills[2]).color]).toEqual([text, textMuted]);
    expect(summary).toHaveBeenCalledOnce();
  });

  it('Expense Monthly shows the rows and totals of monthlySummary, called with the same period', async () => {
    const { monthlySummary } = backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const table = screen.getByRole('region', { name: 'Expense Monthly' }).getByRole('table');

    await expect.element(table).toBeVisible();
    expect(cellsOf(table.element()).map((cells) => cells.slice(0, 3))).toEqual([
      ['Category', 'Total', 'Total %'],
      ['Bills', '250.00', '66.7%'],
      ['Food', '125.00', '33.3%'],
      ['Total', '375.00', '100.0%'],
    ]);
    expect(monthlySummary).toHaveBeenCalledWith({ from: '2025-03-01', to: '2025-11-22', currency: 'EUR' });
  });

  it('Expense History shows the five lines with a point per year, from history of the first and last year of the list', async () => {
    const { history } = backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const section = screen.getByRole('region', { name: 'Expense History' });

    for (const name of ['Total', 'Mandatory', 'Non-mandatory', 'Regular', 'Non-regular'])
      await expect.element(section.getByRole('button', { name, exact: true })).toBeVisible();
    for (const label of ['2024', '2025']) await expect.element(section.getByText(label, { exact: true })).toBeVisible();
    expect(history).toHaveBeenCalledWith({ from: 2024, to: 2025, currency: 'EUR' });
  });

  it('with no expenses in the year the donut and both tables say so; with every year at zero, Expense History does', async () => {
    const nothing = row(null, 'Total', 0, 0, 0, 1);
    backend({
      summary: () => Promise.resolve(summaryOf([], nothing)),
      monthlySummary: () =>
        Promise.resolve({
          ok: true as const,
          data: { period: { from: '2025-03-01', to: '2025-10-31', months: 8 }, rows: [], totals: nothing },
        }),
      history: () => Promise.resolve(historyOf([point(2024, 0), point(2025, 0)])),
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);

    for (const name of ['Expenses by Category', 'Expense Summary', 'Expense Monthly'])
      await expect
        .element(screen.getByRole('region', { name }).getByText('No data available for 2025', { exact: true }))
        .toBeVisible();
    await expect
      .element(screen.getByRole('region', { name: 'Expense History' }).getByText('No expense history available'))
      .toBeVisible();
  });

  it('a section whose call fails says it could not load; the others show their data', async () => {
    backend({ monthlySummary: () => Promise.resolve({ ok: false as const, issues: [] }) });
    const screen = await render(<ExpensesReportPage scope={scope} />);

    await expect
      .element(screen.getByRole('region', { name: 'Expense Monthly' }).getByText('Could not load the report'))
      .toBeVisible();
    await expect.element(screen.getByRole('region', { name: 'Expense Summary' }).getByRole('table')).toBeVisible();
    await expect.element(screen.getByText('3k €', { exact: true })).toBeVisible();
  });

  it('a change of the year, then of the currency, calls every backend method again with the new year and currency', async () => {
    const { summary, monthlySummary, history } = backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);
    await expect.element(screen.getByText('3k €', { exact: true })).toBeVisible();
    const calls = () => [summary, monthlySummary, history].map((call) => call.mock.lastCall);

    await screen.rerender(<ExpensesReportPage scope={{ ...scope, year: 2024 }} />);
    await expect
      .poll(calls)
      .toEqual([
        [{ from: '2024-01-01', to: '2024-12-31', currency: 'EUR' }],
        [{ from: '2024-01-01', to: '2024-12-31', currency: 'EUR' }],
        [{ from: 2024, to: 2025, currency: 'EUR' }],
      ]);

    await screen.rerender(<ExpensesReportPage scope={{ year: 2024, currency: 'USD', currencySymbol: '$' }} />);
    await expect
      .poll(calls)
      .toEqual([
        [{ from: '2024-01-01', to: '2024-12-31', currency: 'USD' }],
        [{ from: '2024-01-01', to: '2024-12-31', currency: 'USD' }],
        [{ from: 2024, to: 2025, currency: 'USD' }],
      ]);
    expect([summary, monthlySummary, history].map((call) => call.mock.calls.length)).toEqual([3, 3, 3]);
    await expect.element(screen.getByText('3k $', { exact: true })).toBeVisible();
  });

  it('onDataChanged shows the refresh pill and keeps the numbers; Refresh loads every call again and hides the pill', async () => {
    const { summary, monthlySummary, history, api } = backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);
    await expect.element(screen.getByText('3k €', { exact: true })).toBeVisible();

    api.emitDataChanged();
    const pill = screen.getByRole('status').filter({ hasText: 'Exchange rates were updated' });
    await expect.element(pill).toBeVisible();
    expect([summary, monthlySummary, history].map((call) => call.mock.calls.length)).toEqual([1, 1, 1]);
    await expect.element(screen.getByText('3k €', { exact: true })).toBeVisible();

    await pill.getByRole('button', { name: 'Refresh' }).click();
    await expect.element(pill).not.toBeInTheDocument();
    await expect
      .poll(() => [summary, monthlySummary, history].map((call) => call.mock.calls.length))
      .toEqual([2, 2, 2]);
  });

  it('Export CSV of Expense Summary saves expense-summary-2025.csv with full headers, the currency, and plain numbers', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.csv' } }),
    );
    backend({}, { files: { saveCsv } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const section = screen.getByRole('region', { name: 'Expense Summary' });
    await expect.element(section.getByRole('table')).toBeVisible();

    await section.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(saveCsv).toHaveBeenCalledWith('expense-summary-2025.csv', [
      [
        'Category',
        'Total (EUR)',
        'Total %',
        'Mandatory (EUR)',
        'Mandatory %',
        'Non-Mandatory (EUR)',
        'Non-Mandatory %',
        'Regular (EUR)',
        'Regular %',
        'Non-Regular (EUR)',
        'Non-Regular %',
      ],
      ['Bills', '2000.00', '66.7', '2000.00', '66.7', '0.00', '0.0', '2000.00', '66.7', '0.00', '0.0'],
      ['Food', '1000.00', '33.3', '400.00', '13.3', '600.00', '20.0', '0.00', '0.0', '1000.00', '33.3'],
      ['Total', '3000.00', '100.0', '2400.00', '80.0', '600.00', '20.0', '2000.00', '66.7', '1000.00', '33.3'],
    ]);
  });

  it('Export PNG of Expenses by Category draws its content and saves expenses-pie-chart-2025-EUR.png', async () => {
    const savePng = vi.fn<Api['files']['savePng']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.png' } }),
    );
    backend({}, { files: { savePng } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const section = screen.getByRole('region', { name: 'Expenses by Category' });
    await expect.element(section.getByText('3k €', { exact: true })).toBeVisible();

    await section.getByRole('button', { name: 'Export PNG' }).click();

    await expect.poll(() => savePng.mock.calls.length).toBe(1);
    expect(savePng).toHaveBeenCalledWith('expenses-pie-chart-2025-EUR.png', 'data:image/png;base64,iVBORw0KGgo=');
    // At twice the screen resolution, on the surface color rather than a transparent background.
    expect(vi.mocked(toPng).mock.lastCall![1]).toEqual({ pixelRatio: 2, backgroundColor: '#ffffff' });
    const node = vi.mocked(toPng).mock.lastCall![0];
    expect(node.textContent).toContain('3k €');
    expect(node.textContent).not.toContain('Export PNG');
  });

  it('Export PNG of Expense History saves expense-history-2024-2025-EUR.png; Expense Monthly saves expense-monthly-2025.csv', async () => {
    const savePng = vi.fn<Api['files']['savePng']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.png' } }),
    );
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.csv' } }),
    );
    backend({}, { files: { savePng, saveCsv } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const history = screen.getByRole('region', { name: 'Expense History' });
    const monthly = screen.getByRole('region', { name: 'Expense Monthly' });
    await expect.element(monthly.getByRole('table')).toBeVisible();
    await expect.element(history.getByRole('button', { name: 'Export PNG' })).toBeEnabled();

    await history.getByRole('button', { name: 'Export PNG' }).click();
    await monthly.getByRole('button', { name: 'Export CSV' }).click();

    await expect.poll(() => savePng.mock.lastCall?.[0]).toBe('expense-history-2024-2025-EUR.png');
    await expect.poll(() => saveCsv.mock.lastCall?.[0]).toBe('expense-monthly-2025.csv');
    expect(saveCsv.mock.lastCall![1].slice(1).map((row) => row.slice(0, 3))).toEqual([
      ['Bills', '250.00', '66.7'],
      ['Food', '125.00', '33.3'],
      ['Total', '375.00', '100.0'],
    ]);
  });

  it('the export button of a section is disabled until its save answers', async () => {
    let answer!: (result: Awaited<ReturnType<Api['files']['saveCsv']>>) => void;
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() => new Promise((resolve) => (answer = resolve)));
    backend({}, { files: { saveCsv } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const button = screen.getByRole('region', { name: 'Expense Summary' }).getByRole('button', { name: 'Export CSV' });
    await expect.element(button).toBeEnabled();

    await button.click();
    await expect.element(button).toBeDisabled();
    await expect
      .element(screen.getByRole('region', { name: 'Expense Monthly' }).getByRole('button', { name: 'Export CSV' }))
      .toBeEnabled();

    answer({ ok: true, data: { saved: false } });
    await expect.element(button).toBeEnabled();
  });

  it('a failed save, a rejected call, or a failed drawing opens "Could not export" with the message; OK closes it', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: false, issues: [{ message: 'EACCES: permission denied' }] }),
    );
    const savePng = vi.fn<Api['files']['savePng']>(() => Promise.reject(new Error('IPC failed')));
    backend({}, { files: { saveCsv, savePng } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const exportOf = (section: string, label: string) =>
      screen.getByRole('region', { name: section }).getByRole('button', { name: label });
    const alert = screen.getByRole('dialog', { name: 'Could not export' });
    await expect.element(exportOf('Expense Summary', 'Export CSV')).toBeEnabled();

    await exportOf('Expense Summary', 'Export CSV').click();
    await expect.element(alert.getByText('EACCES: permission denied')).toBeVisible();
    await alert.getByRole('button', { name: 'OK' }).click();
    await expect.element(alert).not.toBeInTheDocument();

    await exportOf('Expenses by Category', 'Export PNG').click();
    await expect.element(alert.getByText('IPC failed')).toBeVisible();
    await alert.getByRole('button', { name: 'OK' }).click();

    vi.mocked(toPng).mockRejectedValueOnce(new Error('Could not draw the chart'));
    await exportOf('Expense History', 'Export PNG').click();
    await expect.element(alert.getByText('Could not draw the chart')).toBeVisible();
  });

  it('a canceled or a done save shows nothing', async () => {
    const answers = [{ saved: false } as const, { saved: true, path: '/x.csv' } as const];
    let call = 0;
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() => Promise.resolve({ ok: true, data: answers[call++] }));
    backend({}, { files: { saveCsv } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const button = screen.getByRole('region', { name: 'Expense Summary' }).getByRole('button', { name: 'Export CSV' });
    await expect.element(button).toBeEnabled();

    for (const calls of [1, 2]) {
      await button.click();
      await expect.poll(() => saveCsv.mock.calls.length).toBe(calls);
      await expect.element(button).toBeEnabled();
      await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    }
  });

  it('a drawing that fails with an event instead of an error still opens "Could not export"', async () => {
    backend({}, { files: { savePng: vi.fn() } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const button = screen
      .getByRole('region', { name: 'Expenses by Category' })
      .getByRole('button', { name: 'Export PNG' });
    await expect.element(button).toBeEnabled();

    // html-to-image rejects with the error event of an image it could not load.
    vi.mocked(toPng).mockRejectedValueOnce(new Event('error'));
    await button.click();

    const alert = screen.getByRole('dialog', { name: 'Could not export' });
    await expect.element(alert.getByText('The chart could not be drawn')).toBeVisible();
    await alert.getByRole('button', { name: 'OK' }).click();
    await expect.element(button).toBeEnabled();
  });

  it('two exports at once each keep their button disabled until their own save answers', async () => {
    let drawn!: (dataUrl: string) => void;
    let saved!: (result: Awaited<ReturnType<Api['files']['saveCsv']>>) => void;
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() => new Promise((resolve) => (saved = resolve)));
    const savePng = vi.fn<Api['files']['savePng']>(() => Promise.resolve({ ok: true, data: { saved: false } }));
    backend({}, { files: { saveCsv, savePng } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const exportOf = (section: string, label: string) =>
      screen.getByRole('region', { name: section }).getByRole('button', { name: label });
    await expect.element(exportOf('Expense Summary', 'Export CSV')).toBeEnabled();

    vi.mocked(toPng).mockImplementationOnce(() => new Promise((resolve) => (drawn = resolve)));
    await exportOf('Expenses by Category', 'Export PNG').click();
    await exportOf('Expense Summary', 'Export CSV').click();
    await expect.element(exportOf('Expenses by Category', 'Export PNG')).toBeDisabled();
    await expect.element(exportOf('Expense Summary', 'Export CSV')).toBeDisabled();

    saved({ ok: true, data: { saved: false } });
    await expect.element(exportOf('Expense Summary', 'Export CSV')).toBeEnabled();
    await expect.element(exportOf('Expenses by Category', 'Export PNG')).toBeDisabled();

    drawn('data:image/png;base64,iVBORw0KGgo=');
    await expect.element(exportOf('Expenses by Category', 'Export PNG')).toBeEnabled();
  });

  it('a year whose categories all net to zero or less shows the donut empty, while Expense Summary lists them', async () => {
    const refunds = row(1, 'Bills', -50, 0, 0, -50);
    const net = row(null, 'Total', -50, 0, 0, -50);
    backend({
      summary: () => Promise.resolve({ ok: true, data: { ...summaryOf([refunds], net).data, slices: [] } }),
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const donut = screen.getByRole('region', { name: 'Expenses by Category' });

    await expect.element(donut.getByText('No data available for 2025', { exact: true })).toBeVisible();
    await expect.element(donut.getByRole('button', { name: 'Export PNG' })).toBeDisabled();
    await expect
      .element(screen.getByRole('region', { name: 'Expense Summary' }).getByText('-50.00').first())
      .toBeVisible();
  });

  it('while a new currency loads, the amounts shown keep the symbol of their own currency', async () => {
    let answer!: (result: Awaited<ReturnType<Reports['summary']>>) => void;
    let calls = 0;
    backend({
      summary: () =>
        calls++ === 0
          ? Promise.resolve(summaryOf([bills, food], totals))
          : new Promise((resolve) => (answer = resolve)),
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    await expect.element(screen.getByText('3k €', { exact: true })).toBeVisible();

    await screen.rerender(<ExpensesReportPage scope={{ ...scope, currency: 'USD', currencySymbol: '$' }} />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect.element(screen.getByText('3k €', { exact: true })).toBeInTheDocument();
    await expect.element(screen.getByText('3k $', { exact: true })).not.toBeInTheDocument();

    answer(summaryOf([bills, food], totals));
    await expect.element(screen.getByText('3k $', { exact: true })).toBeVisible();
  });

  it('reloading away from a donut without slices keeps it empty instead of drawing an empty chart', async () => {
    const refunds = row(1, 'Bills', -50, 0, 0, -50);
    const net = row(null, 'Total', -50, 0, 0, -50);
    let calls = 0;
    backend({
      summary: () =>
        calls++ === 0
          ? Promise.resolve({ ok: true, data: { ...summaryOf([refunds], net).data, slices: [] } })
          : new Promise(() => {}),
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const donut = screen.getByRole('region', { name: 'Expenses by Category' });
    await expect.element(donut.getByText('No data available for 2025', { exact: true })).toBeVisible();

    await screen.rerender(<ExpensesReportPage scope={{ ...scope, year: 2024 }} />);

    await expect.element(donut.getByText('No data available for 2025', { exact: true })).not.toBeInTheDocument();
    expect(donut.element().querySelector('.recharts-wrapper')).toBeNull();
  });
});
