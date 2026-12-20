import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Car, Gift } from 'lucide-react';
import { IconField } from '../../../src/components/base';
import type { IconGroup } from '../../../src/components/base';

const groups: IconGroup[] = ['First', 'Second', 'Third', 'Fourth'].map((group) => ({
  name: group,
  icon: Car,
  choices: Array.from({ length: 40 }, (_, index) => ({
    value: `${group}-${index}`,
    label: `${group} ${index}`,
    icon: Gift,
  })),
}));

describe('IconField reasons', () => {
  it('the chip of the last group stays marked after it scrolls the grid: the last group never reaches the top', async () => {
    const screen = await render(<IconField label="Icon" value="First-0" onChange={vi.fn()} groups={groups} />);
    await screen.getByRole('button', { name: 'Icon' }).click();
    const chips = screen.getByRole('toolbar', { name: 'Icon groups' });

    await chips.getByRole('button', { name: 'Fourth' }).click();
    const grid = screen.getByRole('group', { name: 'Icon' }).element();
    grid.dispatchEvent(new Event('scroll'));

    const fourthTop = screen.getByRole('group', { name: 'Fourth' }).element().getBoundingClientRect().top;
    expect(fourthTop).toBeGreaterThan(grid.getBoundingClientRect().top);
    await expect.element(chips.getByRole('button', { name: 'Fourth' })).toHaveAttribute('aria-current', 'true');
  });
});
