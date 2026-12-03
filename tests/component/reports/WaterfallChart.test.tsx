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
  it('draws total steps from zero and change steps hanging from the total before them, with labels and amounts', async () => {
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

    // Gross Income (total from 0 to 100k) and Net Income (total from 0 to 79k) share the same baseline (bottom edge).
    const boxes = rects().map((el) => el.getBoundingClientRect());
    expect(Math.abs(boxes[0].bottom - boxes[3].bottom)).toBeLessThan(2);
    expect(Math.abs(boxes[0].bottom - boxes[5].bottom)).toBeLessThan(2);

    // Taxes (-20k) hangs from the top of Gross Income (100k) down to 80k (above Net Income at 79k).
    expect(Math.abs(boxes[1].top - boxes[0].top)).toBeLessThan(2);
    expect(boxes[1].bottom).toBeLessThan(boxes[0].bottom);

    // Expenses (-50k) hangs from the top of Net Income (79k) down to the top of Net Savings (29k).
    expect(Math.abs(boxes[4].top - boxes[3].top)).toBeLessThan(2);
    expect(Math.abs(boxes[4].bottom - boxes[5].top)).toBeLessThan(2);

    // Hovering Gross Income shows its tooltip with the note.
    const surface = screen.container.querySelector<SVGSVGElement>('svg.recharts-surface')!;
    const sBounds = surface.getBoundingClientRect();
    await page.elementLocator(surface).hover({
      position: {
        x: boxes[0].left + boxes[0].width / 2 - sBounds.left,
        y: boxes[0].top + boxes[0].height / 2 - sBounds.top,
      },
    });
    await expect.element(page.getByText(/Incomes \+ Dividends/)).toBeVisible();
  });
});
