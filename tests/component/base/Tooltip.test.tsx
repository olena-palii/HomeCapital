import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { Tooltip } from '../../../src/components/base';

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
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent('Groceries for the whole week');

    // Radix decides on the next pointer move whether the pointer left for good; a real mouse sends many moves.
    await screen.getByText('elsewhere').hover();
    await screen.getByText('elsewhere').hover({ position: { x: 1, y: 1 } });
    await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument();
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
    await expect.element(screen.getByRole('tooltip')).toBeInTheDocument();

    // The visible box: Radix also renders the text once more, hidden, for screen readers.
    const box = document.querySelector('[data-radix-popper-content-wrapper]')!.getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(8);
  });
});
