import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { RankedBarsChart } from '../../../src/components/reports/RankedBarsChart';
import type { RankedBarItem, RankedBarsChartProps } from '../../../src/components/reports/RankedBarsChart';
import { shownTooltip } from '../tooltip';

const items: RankedBarItem[] = [
  { key: '1', name: 'Housing', color: '#2563eb', amount: 12000, share: 60, splitAmount: 10000, count: 12 },
  { key: '2', name: 'Groceries', color: '#dc2626', amount: 6000, share: 30, splitAmount: 4500, count: 48 },
  { key: '3', name: 'Dining', color: '#ea580c', amount: 2000, share: 10, splitAmount: 0, count: 15 },
];

function rankedBars(props: Partial<RankedBarsChartProps> = {}) {
  return <RankedBarsChart items={items} currencySymbol="€" {...props} />;
}

describe('RankedBarsChart', () => {
  beforeEach(async () => {
    await page.elementLocator(document.body).hover({ position: { x: 1, y: 1 } });
  });

  it('renders rows in order with color dot, name, formatted full amount, and share', async () => {
    const screen = await render(
      <div className="p-16" style={{ width: 640 }}>
        {rankedBars()}
      </div>,
    );

    await expect.element(screen.getByText('Housing')).toBeVisible();
    const dots = [...screen.container.querySelectorAll('[data-dot]')];
    expect(dots.map((dot) => getComputedStyle(dot).backgroundColor)).toEqual([
      'rgb(37, 99, 235)',
      'rgb(220, 38, 38)',
      'rgb(234, 88, 12)',
    ]);

    await expect.element(screen.getByText('12,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('60.0%')).toBeVisible();
    await expect.element(screen.getByText('6,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('30.0%')).toBeVisible();
    await expect.element(screen.getByText('2,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('10.0%')).toBeVisible();
  });

  it('scales bar widths proportionally to the maximum item amount', async () => {
    const screen = await render(
      <div className="p-16" style={{ width: 640 }}>
        {rankedBars()}
      </div>,
    );

    await expect.element(screen.getByText('Housing')).toBeVisible();
    const segments = [...screen.container.querySelectorAll<HTMLElement>('[data-segment="solid"]')];
    expect(segments).toHaveLength(3);

    const track = segments[0].parentElement!;
    const trackWidth = track.getBoundingClientRect().width;
    const widths = segments.map((el) => el.getBoundingClientRect().width);

    expect(Math.abs(widths[0] - trackWidth)).toBeLessThan(1);
    expect(Math.abs(widths[1] - trackWidth * 0.5)).toBeLessThan(1);
    expect(Math.abs(widths[2] - trackWidth * (2000 / 12000))).toBeLessThan(1);
  });

  it('shows solid and faded segments with a split legend when showSplit is true', async () => {
    const screen = await render(
      <div className="p-16" style={{ width: 640 }}>
        {rankedBars({ showSplit: true, splitLabels: ['Essential', 'Discretionary'] })}
      </div>,
    );

    await expect.element(screen.getByText('Essential')).toBeVisible();
    await expect.element(screen.getByText('Discretionary')).toBeVisible();

    const solidSegments = [...screen.container.querySelectorAll<HTMLElement>('[data-segment="solid"]')];
    const fadedSegments = [...screen.container.querySelectorAll<HTMLElement>('[data-segment="faded"]')];
    expect(solidSegments).toHaveLength(2);
    expect(fadedSegments).toHaveLength(3);
    expect(getComputedStyle(fadedSegments[0]).opacity).toBe('0.35');

    const trackWidth = solidSegments[0].parentElement!.getBoundingClientRect().width;
    expect(Math.abs(solidSegments[0].getBoundingClientRect().width - trackWidth * (10000 / 12000))).toBeLessThan(1);
    expect(Math.abs(fadedSegments[0].getBoundingClientRect().width - trackWidth * (2000 / 12000))).toBeLessThan(1);
  });

  it('uses default Mandatory and Optional labels in split mode when splitLabels is omitted', async () => {
    const screen = await render(
      <div className="p-16" style={{ width: 640 }}>
        {rankedBars({ showSplit: true })}
      </div>,
    );

    await expect.element(screen.getByText('Mandatory')).toBeVisible();
    await expect.element(screen.getByText('Optional')).toBeVisible();
  });

  it('shows a ChartTooltip with amount, share, optional split breakdown, and count on hover', async () => {
    const screen = await render(
      <div className="p-16" style={{ width: 640 }}>
        {rankedBars({ showSplit: true })}
        <p>outside</p>
      </div>,
    );

    await screen.getByText('Groceries').hover();
    await expect.element(page.getByText('Amount: 6,000.00 €')).toBeVisible();
    await expect.element(page.getByText('Share: 30.0%')).toBeVisible();
    await expect.element(page.getByText('Mandatory: 4,500.00 €')).toBeVisible();
    await expect.element(page.getByText('Optional: 1,500.00 €')).toBeVisible();
    await expect.element(page.getByText('Transactions: 48')).toBeVisible();

    await screen.getByText('outside').hover();
    await expect.element(page.getByText('Amount: 6,000.00 €')).not.toBeInTheDocument();
  });

  it('renders clickable button rows and invokes onSelect when clicked', async () => {
    const onSelect = vi.fn();
    const screen = await render(
      <div className="p-16" style={{ width: 640 }}>
        {rankedBars({ onSelect })}
      </div>,
    );

    const groceriesButton = screen.getByRole('button', { name: /Groceries/ });
    await expect.element(groceriesButton).toBeVisible();
    await groceriesButton.click();

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('2');
  });

  it('renders rows with selectable: false as non-clickable divs even when onSelect is provided', async () => {
    const onSelect = vi.fn();
    const screen = await render(
      <div className="p-16" style={{ width: 640 }}>
        {rankedBars({
          items: [items[0], { ...items[1], name: 'Unassigned', selectable: false }],
          onSelect,
        })}
      </div>,
    );

    await expect.element(screen.getByRole('button', { name: /Housing/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /Unassigned/ }).query()).toBeNull();
    await screen.getByText('Unassigned').click();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('cuts long names with ellipsis and shows the full name in a tooltip on hover', async () => {
    const long = 'Home maintenance, repairs, and garden supplies for the summer house';
    const screen = await render(
      <div className="p-16" style={{ width: 520 }}>
        {rankedBars({ items: [{ key: '1', name: long, color: '#2563eb', amount: 5000, share: 100 }] })}
      </div>,
    );

    const nameEl = screen.getByText(long).element();
    expect(getComputedStyle(nameEl).textOverflow).toBe('ellipsis');
    expect(nameEl.scrollWidth).toBeGreaterThan(nameEl.clientWidth);

    await screen.getByText(long).hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);
  });
});
