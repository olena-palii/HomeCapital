import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { CurrencyMixCard } from '../../../src/components/reports/CurrencyMixCard';
import type { CurrencyMixItem } from '../../../src/components/reports/CurrencyMixCard';
import { chartFallbackPalette } from '../../../src/styles/chart-colors';

const items: CurrencyMixItem[] = [
  { currency: 'EUR', amount: 15000, percent: 75, count: 42 },
  { currency: 'USD', amount: 4000, percent: 20, count: 8 },
  { currency: 'UAH', amount: 1000, percent: 5, count: 1 },
];

describe('CurrencyMixCard', () => {
  it('renders the proportional bar segments, currency rows, and counts', async () => {
    const screen = await render(<CurrencyMixCard items={items} currencySymbol="€" />);

    await expect.element(screen.getByText('EUR')).toBeVisible();
    await expect.element(screen.getByText('42 expenses')).toBeVisible();
    await expect.element(screen.getByText('15,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('(75.0%)')).toBeVisible();

    await expect.element(screen.getByText('UAH')).toBeVisible();
    await expect.element(screen.getByText('1 expense')).toBeVisible();

    const segments = [...screen.container.querySelectorAll<HTMLElement>('[data-segment]')];
    expect(segments.map((el) => [el.dataset.segment, el.style.width])).toEqual([
      ['EUR', '75%'],
      ['USD', '20%'],
      ['UAH', '5%'],
    ]);

    const dots = [...screen.container.querySelectorAll<HTMLElement>('[data-dot]')];
    expect(dots).toHaveLength(3);
    expect(dots[0].style.backgroundColor).toBeTruthy();
    expect(chartFallbackPalette[0]).toBe('var(--chart-blue)');
  });

  it('makes rows clickable only when onSelectCurrency is provided', async () => {
    const screenStatic = await render(<CurrencyMixCard items={items} currencySymbol="€" />);
    expect(screenStatic.getByRole('button').elements()).toHaveLength(0);

    const onSelectCurrency = vi.fn();
    const screenInteractive = await render(
      <CurrencyMixCard items={items} currencySymbol="€" onSelectCurrency={onSelectCurrency} />,
    );

    const usdRow = screenInteractive.getByRole('button', { name: /USD/ });
    await usdRow.click();
    expect(onSelectCurrency).toHaveBeenCalledWith('USD');
  });
});
