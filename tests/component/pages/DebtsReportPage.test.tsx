import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Api } from '@ipc/contract';
import type {
  DebtHistoryPoint,
  DebtListReport,
  DebtListRow,
  DebtSummaryReport,
  DebtTimelineReport,
  DebtTrends,
  YearPeriod,
} from '@services';
import { DebtsReportPage } from '../../../src/pages/DebtsReportPage';
import type { ReportScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';

vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

type Reports = Api['debtReports'];

const years: YearPeriod[] = [
  { year: 2025, from: '2025-01-01', to: '2025-12-31' },
  { year: 2026, from: '2026-01-01', to: '2026-03-15' },
];

const scope2026: ReportScope = { year: 2026, currency: 'EUR', currencySymbol: '€' };
const PERIOD = { from: '2026-01-01', to: '2026-03-15' };
const NONE = { count: 0, amount: 0, to_repay: 0, difference: 0, percent: null };
const NO_PROGRESS = { owed: 0, repaid: 0, left: 0, from_before: 0, new: 0, repaid_percent: null };
const NOTHING = { count: 0, currencies: [] };

function summary(values: Partial<DebtSummaryReport> = {}): DebtSummaryReport {
  return {
    period: PERIOD,
    you_owe: 6000,
    owed_to_you: 0,
    progress: {
      borrowed: { owed: 17000, repaid: 11000, left: 6000, from_before: 5000, new: 12000, repaid_percent: 64.7 },
      lent: NO_PROGRESS,
    },
    spotlight: {
      closed: {
        borrowed: { count: 1, amount: 10000, to_repay: 10500, difference: 500, percent: 5 },
        lent: NONE,
      },
      open: { borrowed: { ...NONE, debts: [] }, lent: { ...NONE, debts: [] } },
    },
    has_lent: false,
    unconverted: NOTHING,
    ...values,
  };
}

const row = (id: number, name: string, values: Partial<DebtListRow> = {}): DebtListRow => ({
  id,
  name,
  direction: 'borrowed',
  currency: 'EUR',
  amount: 12000,
  to_repay: 12000,
  repaid: 6000,
  rest: 6000,
  progress: 50,
  deadline: '2026-12-31',
  status: 'open',
  closed_on: null,
  difference: null,
  ...values,
});

const list = (rows: DebtListRow[]): DebtListReport => ({ period: PERIOD, rows, unconverted: NOTHING });

const side = (rest: number, added = 0, repaid = 0) => ({ rest, new: added, repaid });

function timeline(): DebtTimelineReport {
  return {
    period: PERIOD,
    points: Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      borrowed: index < 3 ? side(6000 + index * 100, 0, 100) : side(0),
      lent: index < 3 ? side(300 - index * 50, 0, 50) : side(0),
      partial: index === 2,
      future: index > 2,
    })),
    unconverted: NOTHING,
  };
}

const history = (): DebtHistoryPoint[] => [
  {
    year: 2025,
    partial: false,
    borrowed: { ...side(5000, 9000, 4000), difference: 500 },
    lent: { ...side(700, 1000, 300), difference: 0 },
  },
  {
    year: 2026,
    partial: true,
    borrowed: { ...side(6000, 12000, 11000), difference: 0 },
    lent: { ...side(300, 0, 400), difference: -100 },
  },
];

const trends = (): DebtTrends => ({
  rows: [
    {
      key: 'you_owe',
      growth_percent: null,
      points: [
        { year: 2025, amount: 5000, partial: false },
        { year: 2026, amount: 6000, partial: true },
      ],
    },
    {
      key: 'borrowed',
      growth_percent: null,
      points: [
        { year: 2025, amount: 9000, partial: false },
        { year: 2026, amount: 12000, partial: true },
      ],
    },
  ],
});

function setup(overrides: Partial<Reports> = {}) {
  const debtReports = {
    summary: vi.fn<Reports['summary']>(() => Promise.resolve({ ok: true as const, data: summary() })),
    openDebts: vi.fn<Reports['openDebts']>(() =>
      Promise.resolve({
        ok: true as const,
        data: list([row(1, 'Car', { deadline: '2026-02-01', status: 'overdue' }), row(2, 'Phone', { deadline: null })]),
      }),
    ),
    closedDebts: vi.fn<Reports['closedDebts']>(() =>
      Promise.resolve({
        ok: true as const,
        data: list([
          row(3, 'Loan', {
            amount: 10000,
            to_repay: 10500,
            repaid: 10500,
            rest: 0,
            progress: 100,
            status: 'closed',
            closed_on: '2026-02-20',
            difference: 500,
          }),
        ]),
      }),
    ),
    monthlyTimeline: vi.fn<Reports['monthlyTimeline']>(() => Promise.resolve({ ok: true as const, data: timeline() })),
    history: vi.fn<Reports['history']>(() => Promise.resolve({ ok: true as const, data: history() })),
    trends: vi.fn<Reports['trends']>(() => Promise.resolve({ ok: true as const, data: trends() })),
    ...overrides,
  };
  installFakeApi({ years: { list: vi.fn(() => Promise.resolve(years)) }, debtReports });
  return debtReports;
}

describe('DebtsReportPage', () => {
  it('shows You Owe, Debt Progress with what the year had to repay in the card of its direction, the timeline before the spotlight, and hides the Lent parts without Lent debts', async () => {
    const calls = setup();
    const screen = await render(<DebtsReportPage scope={scope2026} />);

    await expect.element(screen.getByText('You Owe')).toBeVisible();
    await expect.element(screen.getByText('6,000.00 €').first()).toBeVisible();
    await expect.element(screen.getByText('Owed to You')).not.toBeInTheDocument();
    const progress = screen.getByRole('progressbar', { name: 'Borrowed Debt Progress' });
    await expect.element(progress).toBeVisible();
    expect(progress.element().getAttribute('aria-valuenow')).toBe('64.7');
    await expect.element(screen.getByRole('progressbar', { name: 'Lent Debt Progress' })).not.toBeInTheDocument();
    await expect.element(screen.getByText('5,000.00 € from 2025 + 12,000.00 € new')).toBeVisible();
    expect(progress.element().closest('.rounded-lg')?.textContent).not.toContain('from 2025');
    expect(calls.summary).toHaveBeenCalledWith({ ...PERIOD, currency: 'EUR' });

    await screen.getByRole('tab', { name: 'Insights' }).click();
    const spotlight = screen.getByRole('row', { name: /Closed Borrowed \(1\)/ });
    await expect.element(spotlight).toBeVisible();
    expect([...document.querySelectorAll('main h2, section h2')].map((h) => h.textContent)).toEqual([
      'Monthly Debts Timeline',
      'Debt Cost Spotlight',
    ]);
    await expect.element(spotlight).toBeVisible();
    expect(spotlight.element().textContent).toContain('Cost');
    expect(spotlight.element().textContent).toContain('+5.0%');
    await expect.element(screen.getByText(/Closed Lent/)).not.toBeInTheDocument();
  });

  it('shows Owed to You and the Lent bar with Lent debts, noted as not in the capital', async () => {
    setup({
      summary: () =>
        Promise.resolve({
          ok: true as const,
          data: summary({
            owed_to_you: 300,
            has_lent: true,
            progress: {
              borrowed: summary().progress.borrowed,
              lent: { owed: 700, repaid: 400, left: 300, from_before: 700, new: 0, repaid_percent: 57.1 },
            },
          }),
        }),
    });
    const screen = await render(<DebtsReportPage scope={scope2026} />);

    await expect.element(screen.getByText('Owed to You')).toBeVisible();
    await expect.element(screen.getByText('Not in capital')).toBeVisible();
    await expect.element(screen.getByText('700.00 € from 2025 + 0.00 € new')).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Lent Debt Progress' })).toBeVisible();
  });

  it('the timeline and the history switch between Borrowed and Lent, the toggle shown only with Lent debts', async () => {
    setup({
      summary: () => Promise.resolve({ ok: true as const, data: summary({ has_lent: true }) }),
    });
    const screen = await render(<DebtsReportPage scope={scope2026} />);

    await screen.getByRole('tab', { name: 'Insights' }).click();
    const timelineSection = screen.getByRole('region', { name: 'Monthly Debts Timeline' });
    await expect.element(timelineSection.getByRole('radio', { name: 'Borrowed' })).toBeChecked();
    await timelineSection.getByRole('radio', { name: 'Lent' }).click();
    await expect.element(timelineSection.getByRole('radio', { name: 'Lent' })).toBeChecked();

    await screen.getByRole('tab', { name: 'History' }).click();
    const historySection = screen.getByRole('region', { name: 'Debts History' });
    const owedOf = () => historySection.getByRole('row', { name: /^2026/ }).element().textContent;
    await expect.poll(owedOf).toContain('6,000.00 €');
    await historySection.getByRole('radio', { name: 'Lent' }).click();
    await expect.poll(owedOf).toContain('300.00 €');
    expect(owedOf()).toContain('-100.00 €');
  });

  it('has no toggle of Borrowed and Lent without Lent debts', async () => {
    setup();
    const screen = await render(<DebtsReportPage scope={scope2026} />);
    await screen.getByRole('tab', { name: 'Insights' }).click();
    await expect.element(screen.getByRole('region', { name: 'Monthly Debts Timeline' })).toBeVisible();
    await expect.element(screen.getByRole('radio', { name: 'Lent' })).not.toBeInTheDocument();
  });

  it('a row of Open Debts or Closed Debts opens the debt on Data → Debts', async () => {
    setup();
    const onOpenData = vi.fn();
    const screen = await render(<DebtsReportPage scope={scope2026} onOpenData={onOpenData} />);

    const open = screen.getByRole('region', { name: 'Open Debts' });
    const names = () =>
      [...open.element().querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td')?.textContent);
    await expect.poll(names).toEqual(['Car', 'Phone']);
    expect(open.getByRole('row', { name: /Car/ }).element().textContent).toContain('Overdue');
    await open.getByText('Car').click();
    expect(onOpenData.mock.lastCall?.[0]).toEqual({ page: 'data/debts', filters: {}, details: 1 });

    const closed = screen.getByRole('region', { name: 'Closed Debts' });
    await closed.getByText('Loan').click();
    expect(onOpenData.mock.lastCall?.[0]).toEqual({ page: 'data/debts', filters: {}, details: 3 });
  });

  it('Trends compares the header year with the year before and highlights its dot', async () => {
    const calls = setup();
    const screen = await render(<DebtsReportPage scope={scope2026} />);
    await screen.getByRole('tab', { name: 'History' }).click();

    await expect.element(screen.getByRole('region', { name: 'Trends' })).toBeVisible();
    expect(vi.mocked(calls.trends).mock.lastCall?.[0].selected_year).toBe(2026);
    await expect.poll(() => document.querySelectorAll('.recharts-area-dots circle[r="4"]').length).toBe(2);
  });
});
