import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { ToggleGroup } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

describe('ToggleGroup reasons', () => {
  it('hovering a chosen icon-only button keeps it on: its tooltip is on the content, as on the button it would write data-state', async () => {
    const Icon = () => <svg />;
    const screen = await render(
      <ToggleGroup
        type="single"
        iconOnly
        value="total"
        onChange={() => {}}
        options={[
          { value: 'total', label: 'Total', icon: Icon as never },
          { value: 'regular', label: 'Regular', icon: Icon as never },
        ]}
      />,
    );

    const total = screen.getByRole('radio', { name: 'Total' });
    await total.hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Total');
    await expect.element(total).toHaveAttribute('data-state', 'on');
  });

  it('clicking the chosen button of a single group again keeps it chosen: Radix sends an empty value then', async () => {
    let changes = 0;
    const screen = await render(
      <ToggleGroup
        type="single"
        value="total"
        onChange={() => changes++}
        options={[
          { value: 'total', label: 'Total' },
          { value: 'regular', label: 'Regular' },
        ]}
      />,
    );

    await screen.getByRole('radio', { name: 'Total' }).click();
    expect(changes).toBe(0);
    await expect.element(screen.getByRole('radio', { name: 'Total' })).toBeChecked();
  });
});
