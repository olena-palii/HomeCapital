import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { ToggleButton } from '../../../src/components/base';

describe('ToggleButton', () => {
  it('shows its text and icon and has aria-pressed from pressed', async () => {
    const screen = await render(
      <div>
        <ToggleButton pressed onPressedChange={vi.fn()} icon={<svg data-testid="sample" />}>
          Total
        </ToggleButton>
        <ToggleButton pressed={false} onPressedChange={vi.fn()}>
          Regular
        </ToggleButton>
      </div>,
    );

    const total = screen.getByRole('button', { name: 'Total' });
    await expect.element(total).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByRole('button', { name: 'Regular' })).toHaveAttribute('aria-pressed', 'false');
    expect(total.element().contains(screen.getByTestId('sample').element())).toBe(true);
  });

  it('a click, Space, and Enter call onPressedChange with the opposite of pressed', async () => {
    const onPressedChange = vi.fn();
    const screen = await render(
      <ToggleButton pressed onPressedChange={onPressedChange}>
        Total
      </ToggleButton>,
    );

    await screen.getByRole('button', { name: 'Total' }).click();
    await userEvent.keyboard('{Space}');
    await userEvent.keyboard('{Enter}');

    expect(onPressedChange.mock.calls).toEqual([[false], [false], [false]]);
  });

  it('pressed shows text and the icon as is; not pressed, text-faint and the icon at 35% opacity', async () => {
    const screen = await render(
      <div>
        <ToggleButton pressed onPressedChange={vi.fn()} icon={<svg data-testid="on" />}>
          Total
        </ToggleButton>
        <ToggleButton pressed={false} onPressedChange={vi.fn()} icon={<svg data-testid="off" />}>
          Regular
        </ToggleButton>
        <p>Elsewhere</p>
      </div>,
    );
    // Away from the buttons, whose hover background differs.
    await screen.getByText('Elsewhere').hover();

    const look = (name: string, icon: string) => {
      const button = getComputedStyle(screen.getByRole('button', { name }).element());
      return {
        color: button.color,
        background: button.backgroundColor,
        border: button.borderTopColor,
        iconOpacity: opacityWithin(screen.getByTestId(icon).element()),
      };
    };
    await expect.element(screen.getByRole('button', { name: 'Total' })).toBeVisible();
    expect([look('Total', 'on'), look('Regular', 'off')]).toEqual([
      { color: 'rgb(55, 65, 81)', background: 'rgb(255, 255, 255)', border: 'rgb(209, 213, 219)', iconOpacity: 1 },
      {
        color: 'rgb(136, 144, 156)',
        background: 'rgb(255, 255, 255)',
        border: 'rgb(209, 213, 219)',
        iconOpacity: 0.35,
      },
    ]);
  });
});

/** Opacity the element is drawn with inside its button: its own times that of its ancestors up to the button. */
function opacityWithin(element: Element): number {
  let opacity = 1;
  for (let node: Element | null = element; node && node.tagName !== 'BUTTON'; node = node.parentElement) {
    opacity *= Number(getComputedStyle(node).opacity);
  }
  return Math.round(opacity * 100) / 100;
}
