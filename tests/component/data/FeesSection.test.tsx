import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { FeesSection } from '../../../src/components/data';
import type { FeeLine, FeesSectionProps } from '../../../src/components/data';

const lines: FeeLine[] = [
  { key: 'commission-1', date: '2026-03-30', kind: 'Commission', type: 'Banking', amount: 5, currency: 'EUR' },
  { key: 'hidden', date: '2026-04-02', kind: 'Hidden fee', type: null, amount: 7, currency: 'USD', fixed: true },
  { key: 'tax-4', date: '2026-04-02', kind: 'Tax', type: 'Income', amount: 1234.5, currency: 'USD' },
];

/** A section with defaults for every prop the test does not set. */
function section(props: Partial<FeesSectionProps> = {}) {
  return <FeesSection lines={lines} percent={1.4} onAdd={vi.fn()} onRemove={vi.fn()} {...props} />;
}

/** The texts of every line: its kind and type, its date, and its amount. */
const shown = (region: Element) =>
  [...region.querySelectorAll('li')].map((line) =>
    [...line.querySelectorAll('[data-part]')].map((part) => part.textContent),
  );

describe('FeesSection', () => {
  it('shows its title with the percent and a line per item with its kind, type, date, and amount in its own currency', async () => {
    const screen = await render(section());

    const region = screen.getByRole('region', { name: 'Fees' });
    await expect.element(region.getByRole('heading')).toHaveTextContent('Fees (1.4%)');
    expect(shown(region.element())).toEqual([
      ['Commission', 'Banking', '2026-03-30', '5.00 EUR'],
      ['Hidden fee', '2026-04-02', '7.00 USD'],
      ['Tax', 'Income', '2026-04-02', '1,234.50 USD'],
    ]);
  });

  it('a small percent has more decimals: two below 0.1, three below 0.01', async () => {
    const screen = await render(section({ percent: 0.0421 }));
    await expect.element(screen.getByRole('heading')).toHaveTextContent('Fees (0.04%)');
    await screen.rerender(section({ percent: 0.0042 }));
    await expect.element(screen.getByRole('heading')).toHaveTextContent('Fees (0.004%)');
  });

  it('has no percent in its title when there is none, and says No fees without lines', async () => {
    const screen = await render(section({ lines: [], percent: null }));

    const region = screen.getByRole('region', { name: 'Fees' });
    await expect.element(region.getByText('No fees')).toBeVisible();
    expect(region.getByRole('heading').element().textContent).toBe('Fees');
  });

  it('shows nothing under the title while the lines load, with the buttons disabled', async () => {
    const screen = await render(section({ lines: undefined, percent: null }));

    const region = screen.getByRole('region', { name: 'Fees' });
    expect(region.getByText('No fees').elements()).toHaveLength(0);
    await expect.element(region.getByRole('button', { name: 'Commission' })).toBeDisabled();
    await expect.element(region.getByRole('button', { name: 'Tax' })).toBeDisabled();
  });

  it('Commission and Tax under the lines ask to add a fee of that kind', async () => {
    const onAdd = vi.fn();
    const screen = await render(section({ onAdd }));

    await screen.getByRole('button', { name: 'Commission', exact: true }).click();
    await screen.getByRole('button', { name: 'Tax', exact: true }).click();

    expect(onAdd.mock.calls).toEqual([['commissions'], ['taxes']]);
  });

  it('every line but a fixed one has a remove button that names it and reports its key', async () => {
    const onRemove = vi.fn();
    const screen = await render(section({ onRemove }));

    expect(
      screen
        .getByRole('button', { name: /^Remove/ })
        .elements()
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Remove Commission 5.00 EUR', 'Remove Tax 1,234.50 USD']);
    await screen.getByRole('button', { name: 'Remove Tax 1,234.50 USD' }).click();

    expect(onRemove).toHaveBeenCalledExactlyOnceWith('tax-4');
  });
});

describe('FeesSection of refunds', () => {
  it('is named by its title with the percent, and without onAdd has no button that adds', async () => {
    const onRemove = vi.fn();
    const refunds: FeeLine[] = [
      { key: '4', date: '2026-01-12', kind: 'Refund', type: null, amount: -50, currency: 'EUR' },
      { key: '5', date: '2026-01-20', kind: 'Refund', type: 'Part', amount: -100, currency: 'EUR' },
    ];
    const screen = await render(<FeesSection title="Refunds" lines={refunds} percent={75} onRemove={onRemove} />);

    const region = screen.getByRole('region', { name: 'Refunds' });
    await expect.element(region.getByRole('heading')).toHaveTextContent('Refunds (75.0%)');
    expect(shown(region.element())).toEqual([
      ['Refund', '2026-01-12', '-50.00 EUR'],
      ['Refund', 'Part', '2026-01-20', '-100.00 EUR'],
    ]);
    expect(region.getByRole('button', { name: 'Commission' }).elements()).toHaveLength(0);
    await region.getByRole('button', { name: 'Remove Refund -100.00 EUR' }).click();
    expect(onRemove).toHaveBeenCalledExactlyOnceWith('5');
  });
});
