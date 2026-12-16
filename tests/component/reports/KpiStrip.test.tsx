import { tokenColor } from '../token-color';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import {
  KpiAverageCard,
  KpiBurdenCard,
  KpiMetricCard,
  KpiSplitCard,
  KpiStrip,
  KpiTaxesDueCard,
  KpiTotalCard,
} from '../../../src/components/reports/KpiStrip';
import { chartSeriesColors } from '../../../src/styles/chart-colors';

function renderExpensesStrip(
  overrides: Partial<{
    total: number;
    count: number;
    isPartial: boolean;
    previousYear: number | undefined;
    yoyPercent: number | null;
    favorable: 'up' | 'down';
    monthlyAverage: number;
    wholeMonths: number;
    annualizedTotal: number | null;
    mandatory: number;
    mandatoryPercent: number | null;
    nonMandatory: number;
    regular: number;
    regularPercent: number | null;
    nonRegular: number;
  }> = {},
) {
  const props = {
    total: 24000,
    count: 120,
    isPartial: false,
    previousYear: 2024 as number | undefined,
    yoyPercent: 12.4 as number | null,
    favorable: 'down' as 'up' | 'down',
    monthlyAverage: 2000,
    wholeMonths: 12,
    annualizedTotal: null as number | null,
    mandatory: 15000,
    mandatoryPercent: 62.5 as number | null,
    nonMandatory: 9000,
    regular: 18000,
    regularPercent: 75 as number | null,
    nonRegular: 6000,
    ...overrides,
  };
  const footer =
    props.isPartial && props.annualizedTotal !== null
      ? `Projected full year: ${(props.annualizedTotal / 1000).toFixed(1)}k €`
      : props.count > 0
        ? `Avg per expense: ${(props.total / props.count).toFixed(2)} €`
        : null;

  return (
    <KpiStrip>
      <KpiTotalCard
        title="Total Expenses"
        amount={props.total}
        currencySymbol="€"
        count={props.count}
        isPartial={props.isPartial}
        previousYear={props.previousYear}
        yoyPercent={props.yoyPercent}
        favorable={props.favorable}
      />
      <KpiAverageCard
        amount={props.monthlyAverage}
        wholeMonths={props.wholeMonths}
        currencySymbol="€"
        footer={footer}
      />
      <KpiSplitCard
        title="Spending Structure"
        span={2}
        currencySymbol="€"
        bars={[
          {
            ariaLabel: 'Mandatory Share',
            leftLabel: 'Mandatory',
            leftAmount: props.mandatory,
            leftPercent: props.mandatoryPercent,
            leftColor: chartSeriesColors.mandatory,
            rightLabel: 'Optional',
            rightAmount: props.nonMandatory,
            rightColor: chartSeriesColors.nonMandatory,
          },
          {
            ariaLabel: 'Regular Share',
            leftLabel: 'Regular',
            leftAmount: props.regular,
            leftPercent: props.regularPercent,
            leftColor: chartSeriesColors.regular,
            rightLabel: 'One-off',
            rightAmount: props.nonRegular,
            rightColor: chartSeriesColors.nonRegular,
          },
        ]}
      />
    </KpiStrip>
  );
}

describe('KpiStrip', () => {
  it('lays out total, average, and 2-column split cards with colorful bars', async () => {
    const screen = await render(renderExpensesStrip());

    await expect.element(screen.getByText('Total Expenses')).toBeVisible();
    await expect.element(screen.getByText('24,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('120 records')).toBeVisible();
    await expect.element(screen.getByText('12.4%')).toBeVisible();
    await expect.element(screen.getByText('vs 2024')).toBeVisible();
    const upIcon = screen.container.querySelector('svg.lucide-arrow-up')!;
    expect(upIcon).not.toBeNull();
    expect(getComputedStyle(upIcon).color).toBe(tokenColor('danger'));

    await expect.element(screen.getByText('Monthly Average')).toBeVisible();
    await expect.element(screen.getByText('÷ 12 mo.')).toBeVisible();
    await expect.element(screen.getByText('2,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('Avg per expense: 200.00 €')).toBeVisible();

    await expect.element(screen.getByText('Spending Structure')).toBeVisible();
    await expect.element(screen.getByText(/Mandatory 62\.5%/)).toBeVisible();
    await expect.element(screen.getByText('(15k €)')).toBeVisible();
    await expect.element(screen.getByText('Optional 37.5% (9k €)')).toBeVisible();
    const mandatoryBar = screen.getByRole('progressbar', { name: 'Mandatory Share' }).element();
    expect((mandatoryBar.firstElementChild as HTMLElement).style.width).toBe('62.5%');
    expect((mandatoryBar.lastElementChild as HTMLElement).style.width).toBe('37.5%');

    await expect.element(screen.getByText(/Regular 75\.0%/)).toBeVisible();
    await expect.element(screen.getByText('One-off 25.0% (6k €)')).toBeVisible();
  });

  it('colors a rise by the favorable direction it is told (up = success, down = danger)', async () => {
    const screen = await render(
      <KpiStrip>
        <KpiTotalCard
          title="Total Incomes"
          amount={90000}
          currencySymbol="€"
          count={24}
          yoyPercent={9.5}
          previousYear={2025}
          favorable="up"
        />
        <KpiTotalCard
          title="Total Expenses"
          amount={40000}
          currencySymbol="€"
          count={80}
          yoyPercent={9.5}
          previousYear={2025}
          favorable="down"
        />
      </KpiStrip>,
    );

    const icons = [...screen.container.querySelectorAll('svg.lucide-arrow-up')];
    expect(icons).toHaveLength(2);
    expect(getComputedStyle(icons[0]).color).toBe(tokenColor('success'));
    expect(getComputedStyle(icons[1]).color).toBe(tokenColor('danger'));
  });

  it('renders a split card with custom width span and footer', async () => {
    const screen = await render(
      <div style={{ width: '928px' }}>
        <KpiStrip>
          <KpiTotalCard title="Total Incomes" amount={100000} currencySymbol="€" count={12} yoyPercent={null} />
          <KpiAverageCard amount={10000} wholeMonths={10} currencySymbol="€" footer="Projected full year: 120k €" />
          <KpiSplitCard
            title="Income Structure"
            span={2}
            currencySymbol="€"
            bars={[
              {
                ariaLabel: 'Active and Passive Share',
                leftLabel: 'Active',
                leftAmount: 90000,
                leftPercent: 90,
                leftColor: chartSeriesColors.active,
                rightLabel: 'Passive',
                rightAmount: 10000,
                rightColor: chartSeriesColors.passive,
              },
            ]}
            footer={<span>Net income: 82,000.00 € · Expected tax: 18,000.00 € (18.0%)</span>}
          />
        </KpiStrip>
      </div>,
    );

    const grid = screen.container.querySelector('.grid')!;
    const tops = Array.from(grid.children).map((el) => el.getBoundingClientRect().top);
    expect(new Set(tops).size).toBe(1);
    const totalWidth = grid.children[0].getBoundingClientRect().width;
    const splitWidth = grid.children[2].getBoundingClientRect().width;
    expect(splitWidth).toBeGreaterThan(totalWidth * 1.8);
    await expect.element(screen.getByText('Net income: 82,000.00 € · Expected tax: 18,000.00 € (18.0%)')).toBeVisible();
  });

  it('a pair whose both sides are below zero shows no share on either side', async () => {
    const screen = await render(renderExpensesStrip({ mandatory: -100, mandatoryPercent: null, nonMandatory: -50 }));
    const bar = screen.getByRole('progressbar', { name: 'Mandatory Share' });
    await expect.element(bar).toBeInTheDocument();
    const texts = bar.element().previousElementSibling?.textContent ?? '';

    expect(texts).toContain('Mandatory');
    expect(texts).toContain('Optional');
    expect(texts).not.toContain('%');
  });

  it('a side without a share takes no room of the bar: the other side fills what it has', async () => {
    const screen = await render(renderExpensesStrip({ mandatory: 500, mandatoryPercent: 100, nonMandatory: -100 }));
    const bar = screen.getByRole('progressbar', { name: 'Mandatory Share' });
    await expect.element(bar).toBeInTheDocument();

    const widths = [...bar.element().children].map((segment) => (segment as HTMLElement).style.width);
    expect(widths).toEqual(['100%', '0%']);
  });

  it('a share above 100% is shown as given, while the bar stays full and the other side empty', async () => {
    const screen = await render(
      <KpiSplitCard
        title="Debt Progress"
        currencySymbol="€"
        bars={[
          {
            ariaLabel: 'Borrowed Debt Progress',
            leftLabel: 'Repaid',
            leftAmount: 1200,
            leftPercent: 120,
            leftColor: chartSeriesColors.borrowed,
            rightLabel: 'Left',
            rightAmount: 0,
            rightColor: chartSeriesColors.debtLeft,
          },
        ]}
      />,
    );
    const bar = screen.getByRole('progressbar', { name: 'Borrowed Debt Progress' });
    await expect.element(bar).toBeInTheDocument();
    const [left, right] = [...(bar.element().previousElementSibling?.children ?? [])].map((side) => side.textContent);
    expect(left).toContain('Repaid 120.0%');
    expect(right).toContain('Left 0.0%');
    const widths = [...bar.element().children].map((segment) => (segment as HTMLElement).style.width);
    expect(widths).toEqual(['100%', '0%']);
  });

  it('KpiBurdenCard colors rise as danger, fall as success, zero as neutral, and shows share of all incomes', async () => {
    const screen = await render(
      <KpiStrip>
        <KpiBurdenCard
          title="Taxes & Fees"
          amount={18000}
          grossIncome={100000}
          currencySymbol="€"
          isPartial
          previousYear={2025}
          yoyPercent={12.5}
        />
        <KpiBurdenCard
          title="Taxes & Fees"
          amount={14000}
          grossIncome={100000}
          currencySymbol="€"
          previousYear={2024}
          yoyPercent={-5.0}
        />
        <KpiBurdenCard
          title="Taxes & Fees"
          amount={15000}
          grossIncome={100000}
          currencySymbol="€"
          previousYear={2023}
          yoyPercent={0}
        />
      </KpiStrip>,
    );

    await expect.element(screen.getByText('18.0% of all incomes')).toBeVisible();
    await expect.element(screen.getByText('run-rate vs 2025')).toBeVisible();
    const up = screen.container.querySelector('svg.lucide-arrow-up')!;
    const down = screen.container.querySelector('svg.lucide-arrow-down')!;
    const minus = screen.container.querySelector('svg.lucide-minus')!;
    expect(getComputedStyle(up).color).toBe(tokenColor('danger'));
    expect(getComputedStyle(down).color).toBe(tokenColor('success'));
    expect(getComputedStyle(minus).color).toBe('rgb(75, 85, 99)');
  });

  it('KpiTaxesDueCard shows due amount or Settled and paid of expected', async () => {
    const screen = await render(
      <KpiStrip>
        <KpiTaxesDueCard taxYear={2026} due={2000} paid={12000} expected={14000} currencySymbol="€" />
        <KpiTaxesDueCard taxYear={2025} due={0} paid={14000} expected={14000} currencySymbol="€" />
      </KpiStrip>,
    );

    await expect.element(screen.getByText('2026 tax year')).toBeVisible();
    await expect.element(screen.getByText('2,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('12k € paid of 14k € expected')).toBeVisible();
    await expect.element(screen.getByText('2025 tax year')).toBeVisible();
    await expect.element(screen.getByText('Settled')).toBeVisible();
  });

  it('KpiMetricCard without a YoY delta shows footerLeft at the left of its footer, aligned with the title', async () => {
    const screen = await render(
      <KpiMetricCard
        title="You Owe"
        amount={6000}
        currencySymbol="€"
        footerLeft={<span>5k from 2025 + 12k new</span>}
      />,
    );
    const note = screen.getByText('5k from 2025 + 12k new');
    await expect.element(note).toBeVisible();
    const title = screen.getByText('You Owe').element().getBoundingClientRect();
    expect(note.element().getBoundingClientRect().left).toBeCloseTo(title.left, 0);
  });

  it('KpiMetricCard renders amount, badge, YoY delta, and footerRight; KpiSplitCard renders badge', async () => {
    const screen = await render(
      <KpiStrip>
        <KpiMetricCard
          title="Portfolio Value"
          amount={27200}
          currencySymbol="€"
          badge={<span>4 stocks · 2 brokers</span>}
          yoyPercent={12.5}
          previousYear={2024}
          footerRight={<span>Gain: +2.5k €</span>}
        />
        <KpiMetricCard
          title="Net Dividends"
          amount={850}
          currencySymbol="€"
          yoyPercent={20}
          previousYear={2024}
          isPartial
        />
        <KpiMetricCard
          title="Net Savings"
          amount={-2500}
          currencySymbol="€"
          badge="Negative"
          yoyPercent={-10}
          previousYear={2024}
          favorable="up"
        />
        <KpiSplitCard
          title="Portfolio Structure"
          span={2}
          currencySymbol="€"
          badge={<span>Unrealized Loss</span>}
          bars={[
            {
              ariaLabel: 'Market Value and Unrealized Loss',
              leftLabel: 'Market Value',
              leftAmount: 27200,
              leftPercent: 90.7,
              leftColor: '#64748b',
              rightLabel: 'Unrealized Loss',
              rightAmount: 2800,
              rightColor: '#dc2626',
            },
          ]}
        />
      </KpiStrip>,
    );

    await expect.element(screen.getByText('27,200.00 €')).toBeVisible();
    await expect.element(screen.getByText('4 stocks · 2 brokers')).toBeVisible();
    await expect.element(screen.getByText('12.5%')).toBeVisible();
    await expect.element(screen.getByText('vs 2024').first()).toBeVisible();
    await expect.element(screen.getByText('run-rate vs 2024')).toBeVisible();
    await expect.element(screen.getByText('Gain: +2.5k €')).toBeVisible();
    await expect.element(screen.getByText('Negative')).toBeVisible();
    await expect.element(screen.getByText('-2,500.00 €')).toBeVisible();
    await expect.element(screen.getByText('Unrealized Loss', { exact: true })).toBeVisible();
  });
});
