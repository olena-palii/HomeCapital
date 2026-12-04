import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { TextButton } from '../../../src/components/base';

describe('TextButton', () => {
  it('is a button in link Label text, link-hover on hover, and calls onClick', async () => {
    const onClick = vi.fn();
    const screen = await render(<TextButton onClick={onClick}>Reset</TextButton>);
    const button = screen.getByRole('button', { name: 'Reset' });
    // The pointer may still be where an earlier test left it, over the new button.
    await button.unhover();
    const style = getComputedStyle(button.element());
    const resting = [style.color, style.fontSize, style.fontWeight, style.textDecorationLine];

    await button.hover();
    const hovered = getComputedStyle(button.element()).color;
    await button.click();

    expect(resting).toEqual(['rgb(53, 104, 212)', '14px', '500', 'none']);
    expect(hovered).toBe('rgb(42, 85, 184)');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('a disabled one is dimmed to 50% and does not call onClick', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <TextButton disabled onClick={onClick}>
        Reset
      </TextButton>,
    );
    const button = screen.getByRole('button', { name: 'Reset' });

    await button.click({ force: true });

    expect(getComputedStyle(button.element()).opacity).toBe('0.5');
    expect(onClick).not.toHaveBeenCalled();
  });
});
