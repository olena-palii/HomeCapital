import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import { Tooltip } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

async function leaveForGoodAsRadixDecidesOnNextPointerMove(elsewhere: Locator) {
  await elsewhere.hover();
  await elsewhere.hover({ position: { x: 1, y: 1 } });
}

describe('Tooltip', () => {
  it('hovering the element shows the tooltip text, and moving away hides it', async () => {
    const screen = await render(
      <div className="p-16">
        <Tooltip content="Groceries for the whole week">
          <span>Groceries...</span>
        </Tooltip>
        <p>elsewhere</p>
      </div>,
    );

    await screen.getByText('Groceries...').hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Groceries for the whole week');

    await leaveForGoodAsRadixDecidesOnNextPointerMove(screen.getByText('elsewhere'));
    await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument();
  });

  it('focus that Tab moved to the element shows the tooltip; focus given by the app, as a closed dialog does, shows none', async () => {
    const screen = await render(
      <div className="p-16">
        <button type="button">Before</button>
        <Tooltip content="Application settings">
          <button type="button">Settings</button>
        </Tooltip>
      </div>,
    );
    const settings = screen.getByRole('button', { name: 'Settings' }).element() as HTMLElement;

    await userEvent.keyboard('{Escape}');
    settings.focus();
    await new Promise((resolve) => setTimeout(resolve, 500));
    await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument();

    (screen.getByRole('button', { name: 'Before' }).element() as HTMLElement).focus();
    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'Settings' })).toHaveFocus();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Application settings');
  });

  it('is a primary box with on-primary Caption text, Small radius, and a large shadow', async () => {
    const screen = await render(
      <div className="p-16">
        <Tooltip content="Groceries">
          <span>G</span>
        </Tooltip>
      </div>,
    );

    await screen.getByText('G').hover();
    await expect.element(await shownTooltip(screen)).toBeInTheDocument();

    const box = getComputedStyle(document.querySelector('[data-radix-popper-content-wrapper] > *')!);
    expect({
      background: box.backgroundColor,
      color: box.color,
      fontSize: box.fontSize,
      radius: box.borderTopLeftRadius,
      shadow: box.boxShadow !== 'none',
    }).toEqual({
      background: 'rgb(31, 41, 55)',
      color: 'rgb(255, 255, 255)',
      fontSize: '12px',
      radius: '4px',
      shadow: true,
    });
  });

  it('a tooltip near the edge of the window keeps 8px from it', async () => {
    const screen = await render(
      <div className="pt-16">
        <Tooltip content="Weekly groceries at the market and the supermarket">
          <span>W</span>
        </Tooltip>
      </div>,
    );

    await screen.getByText('W').hover();
    await expect.element(await shownTooltip(screen)).toBeInTheDocument();

    const visibleBoxNotRadixHiddenCopyForScreenReaders = document
      .querySelector('[data-radix-popper-content-wrapper]')!
      .getBoundingClientRect();
    expect(visibleBoxNotRadixHiddenCopyForScreenReaders.left).toBeGreaterThanOrEqual(8);
  });
});
