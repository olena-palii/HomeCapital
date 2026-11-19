import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ChevronRight, Menu } from 'lucide-react';
import { BorderedIconButton, IconButton } from '../../../src/components/base';

describe('IconButton', () => {
  it('the button is found by its label, and clicking it calls onClick', async () => {
    const onClick = vi.fn();
    const screen = await render(<IconButton icon={Menu} label="Hide menu" onClick={onClick} />);

    await screen.getByRole('button', { name: 'Hide menu' }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('hovering it shows its label in a tooltip', async () => {
    const screen = await render(
      <div className="p-16">
        <IconButton icon={Menu} label="Hide menu" />
      </div>,
    );

    await screen.getByRole('button', { name: 'Hide menu' }).hover();

    await expect.element(screen.getByRole('tooltip')).toHaveTextContent('Hide menu');
  });

  it('it is a 36px square with a 20px icon', async () => {
    const screen = await render(<IconButton icon={Menu} label="Hide menu" />);
    const button = screen.getByRole('button', { name: 'Hide menu' }).element();
    const icon = button.querySelector('svg')!.getBoundingClientRect();

    expect([button.getBoundingClientRect().width, button.getBoundingClientRect().height]).toEqual([36, 36]);
    expect([icon.width, icon.height]).toEqual([20, 20]);
  });
});

describe('BorderedIconButton', () => {
  it('is a 34px border-strong square with a 16px icon, named by its label and showing it in a tooltip, surface-muted on hover', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <div className="p-16">
        <BorderedIconButton icon={ChevronRight} label="Next page" onClick={onClick} />
      </div>,
    );
    const button = screen.getByRole('button', { name: 'Next page' });
    const box = button.element().getBoundingClientRect();
    const icon = button.element().querySelector('svg')!.getBoundingClientRect();

    await button.hover();
    // A click closes the tooltip, so it is checked before.
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent('Next page');
    await button.click();

    const style = getComputedStyle(button.element());
    expect([box.width, box.height, icon.width, style.borderTopColor, style.backgroundColor]).toEqual([
      34,
      34,
      16,
      'rgb(209, 213, 219)',
      'rgb(249, 250, 251)',
    ]);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('a disabled one is dimmed and does not react to clicks', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <BorderedIconButton icon={ChevronRight} label="Next page" onClick={onClick} disabled />,
    );
    const button = screen.getByRole('button', { name: 'Next page' });

    await button.click({ force: true });

    expect([getComputedStyle(button.element()).opacity, onClick.mock.calls.length]).toEqual(['0.5', 0]);
  });
});
