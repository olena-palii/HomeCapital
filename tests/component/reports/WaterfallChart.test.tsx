import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { WaterfallChart } from '../../../src/components/reports/WaterfallChart';
import type { WaterfallStep } from '../../../src/components/reports/WaterfallChart';

const steps: WaterfallStep[] = [
  { key: 'gross', label: 'Gross Income', amount: 100000, kind: 'total', color: '#0891b2', note: 'Incomes + Dividends' },
  { key: 'taxes', label: 'Taxes', amount: -20000, kind: 'change', color: '#dc2626' },
  { key: 'fees', label: 'Fees', amount: -1000, kind: 'change', color: '#f87171' },
  { key: 'net', label: 'Net Income', amount: 79000, kind: 'total', color: '#16a34a' },
  { key: 'expenses', label: 'Expenses', amount: -50000, kind: 'change', color: '#fb923c' },
  { key: 'savings', label: 'Net Savings', amount: 29000, kind: 'total', color: '#16a34a' },
];

describe('WaterfallChart', () => {
  it('draws total steps from zero and change steps hanging from the total before them, with labels and amounts, and the note of a step in its tooltip', async () => {
    const screen = await render(
      <div style={{ width: 900 }}>
        <WaterfallChart steps={steps} currencySymbol="€" />
      </div>,
    );

    for (const step of steps) {
      await expect.element(screen.getByText(step.label, { exact: true })).toBeVisible();
    }
    await expect.element(screen.getByText('100k €')).toBeVisible();
    await expect.element(screen.getByText('-20k €')).toBeVisible();
    await expect.element(screen.getByText('-1k €')).toBeVisible();
    await expect.element(screen.getByText('79k €')).toBeVisible();
    await expect.element(screen.getByText('-50k €')).toBeVisible();
    await expect.element(screen.getByText('29k €')).toBeVisible();

    const rects = () => [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')];
    await expect.poll(() => rects().length).toBe(6);

    const [grossIncome, taxes, , netIncome, expenses, netSavings] = rects().map((el) => el.getBoundingClientRect());
    const sameBaselineAsGrossIncome = (total: DOMRect) => Math.abs(grossIncome.bottom - total.bottom);
    expect(sameBaselineAsGrossIncome(netIncome)).toBeLessThan(2);
    expect(sameBaselineAsGrossIncome(netSavings)).toBeLessThan(2);

    expect(Math.abs(taxes.top - grossIncome.top)).toBeLessThan(2);
    expect(taxes.bottom).toBeLessThan(grossIncome.bottom);

    expect(Math.abs(expenses.top - netIncome.top)).toBeLessThan(2);
    expect(Math.abs(expenses.bottom - netSavings.top)).toBeLessThan(2);

    const surface = screen.container.querySelector<SVGSVGElement>('svg.recharts-surface')!;
    const sBounds = surface.getBoundingClientRect();
    await page.elementLocator(surface).hover({
      position: {
        x: grossIncome.left + grossIncome.width / 2 - sBounds.left,
        y: grossIncome.top + grossIncome.height / 2 - sBounds.top,
      },
    });
    await expect.element(page.getByText(/Incomes \+ Dividends/)).toBeVisible();
  });
});
