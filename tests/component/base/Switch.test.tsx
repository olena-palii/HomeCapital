import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Switch } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

describe('Switch', () => {
  it('renders a 32x18 switch with success-light when checked and border-strong when unchecked, and calls onChange on click', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <div>
        <Switch checked aria-label="On" onChange={onChange} />
        <Switch checked={false} aria-label="Off" onChange={onChange} />
      </div>,
    );
    const on = screen.getByRole('switch', { name: 'On' });
    const off = screen.getByRole('switch', { name: 'Off' });

    await expect.element(on).toHaveAttribute('aria-checked', 'true');
    await expect.element(off).toHaveAttribute('aria-checked', 'false');
    const box = on.element().getBoundingClientRect();
    expect([box.width, box.height]).toEqual([32, 18]);
    expect([getComputedStyle(on.element()).backgroundColor, getComputedStyle(off.element()).backgroundColor]).toEqual([
      'rgb(77, 203, 126)',
      'rgb(209, 213, 219)',
    ]);

    await on.click();
    await off.click();
    expect(onChange.mock.calls).toEqual([[false], [true]]);
  });

  it('clicking the label toggles the switch', async () => {
    const onChange = vi.fn();
    const screen = await render(<Switch checked={false} label="Default currency" onChange={onChange} />);

    await screen.getByText('Default currency').click();

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('a disabled switch does not react to clicks, and still shows its tooltip on hover', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <div className="p-16">
        <Switch
          checked
          disabled
          aria-label="Last default"
          tooltip="At least one default currency is required"
          onChange={onChange}
        />
      </div>,
    );
    const toggle = screen.getByRole('switch', { name: 'Last default' });

    await expect.element(toggle).toBeDisabled();
    await userEvent.hover(toggle.element().parentElement!);
    await expect.element(await shownTooltip(screen)).toHaveTextContent('At least one default currency is required');

    await toggle.click({ force: true });
    expect(onChange).not.toHaveBeenCalled();
  });
});
