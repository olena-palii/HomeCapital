import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ForSection } from '../../../src/components/data';
import type { ForSectionProps } from '../../../src/components/data';

const record = {
  id: 7,
  caption: 'Transfer',
  label: 'Monobank Black -> Wise USD',
  parts: [
    { date: '2026-03-30', amount: 1000, currency: 'EUR' },
    { date: '2026-04-02', amount: 1080, currency: 'USD' },
  ],
};

/** A section with defaults for every prop the test does not set. */
function section(props: Partial<ForSectionProps> = {}) {
  return <ForSection record={record} onLink={vi.fn()} onRemove={vi.fn()} {...props} />;
}

describe('ForSection', () => {
  it('shows the linked record as a card with its table, its name, and its parts, and a button that asks to unlink it', async () => {
    const onRemove = vi.fn();
    const screen = await render(section({ onRemove }));

    const region = screen.getByRole('region', { name: 'For' });
    await expect
      .element(region.getByRole('listitem'))
      .toHaveTextContent('TransferMonobank Black -> Wise USD2026-03-30 · 1,000.00 EUR2026-04-02 · 1,080.00 USD');
    expect(region.getByRole('button', { name: 'Link', exact: true }).elements()).toHaveLength(0);
    await region.getByRole('button', { name: 'Unlink transaction' }).click();

    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('without a record says No linked transaction and has Link, which asks for the chooser', async () => {
    const onLink = vi.fn();
    const screen = await render(section({ record: null, onLink }));

    const region = screen.getByRole('region', { name: 'For' });
    await expect.element(region.getByText('No linked transaction')).toBeVisible();
    expect(region.getByRole('listitem').elements()).toHaveLength(0);
    await region.getByRole('button', { name: 'Link', exact: true }).click();

    expect(onLink).toHaveBeenCalledOnce();
  });
});
