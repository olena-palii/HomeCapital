import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { ShareShiftChart } from '../../../src/components/reports/ShareShiftChart';

describe('ShareShiftChart', () => {
  it('draws one stacked bar per year with parts as shares and shows the shift in the tooltip', async () => {
    const screen = await render(
      <div className="p-12" style={{ width: 720 }}>
        <ShareShiftChart
          yearA={2025}
          yearB={2026}
          parts={[
            { key: 'expenses', name: 'Expenses', color: '#dc2626', shareA: 60, shareB: 55, shift: -5 },
            { key: 'invested', name: 'Invested', color: '#2563eb', shareA: 40, shareB: 45, shift: 5 },
          ]}
        />
      </div>,
    );

    await expect.element(screen.getByText('Expenses')).toBeVisible();
    await expect.element(screen.getByText('Invested')).toBeVisible();

    let rects: SVGPathElement[] = [];
    await vi.waitFor(() => {
      rects = [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')];
      expect(rects).toHaveLength(4);
    });

    const surface = screen.container.querySelector<SVGSVGElement>('.recharts-surface')!;
    const surfaceBox = surface.getBoundingClientRect();
    const barBox = rects[0].getBoundingClientRect();
    await page.elementLocator(surface).hover({
      position: {
        x: barBox.left - surfaceBox.left + barBox.width / 2,
        y: barBox.top - surfaceBox.top + barBox.height / 2,
      },
    });

    await expect.element(screen.getByText('Expenses: 60.0%')).toBeVisible();
    await expect.element(screen.getByText('Invested: 40.0%')).toBeVisible();
  });
});
