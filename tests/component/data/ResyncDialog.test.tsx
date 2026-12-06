import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ResyncDialog } from '../../../src/components/data';

const text = (
  <p>
    All stored prices of <strong>ICOM</strong> will be deleted.
  </p>
);

describe('ResyncDialog', () => {
  it('is a danger alert with a refresh icon, the title, and the text; Cancel closes it without the call', async () => {
    const onResync = vi.fn(() => Promise.resolve(null));
    const onClose = vi.fn();
    const screen = await render(
      <ResyncDialog title="Resync Prices" onResync={onResync} onClose={onClose}>
        {text}
      </ResyncDialog>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Resync Prices' });
    await expect
      .element(dialog.getByText(/All stored prices of/))
      .toHaveTextContent('All stored prices of ICOM will be deleted.');
    const icon = [...dialog.element().querySelectorAll('svg')].find((svg) => !svg.closest('button'))!;
    expect(icon.classList.contains('lucide-refresh-cw')).toBe(true);
    expect(getComputedStyle(icon).color).toBe(tokenColor('danger'));
    expect(getComputedStyle(dialog.getByRole('button', { name: 'Resync' }).element()).backgroundColor).toBe(
      tokenColor('danger'),
    );

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onResync).not.toHaveBeenCalled();
  });

  it('Resync runs the call with the buttons disabled; a refusal is shown in the dialog, which stays open', async () => {
    let finish: (error: string | null) => void = () => {};
    const onResync = vi.fn(() => new Promise<string | null>((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    const screen = await render(
      <ResyncDialog title="Resync Prices" onResync={onResync} onClose={onClose}>
        {text}
      </ResyncDialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Resync Prices' });

    await dialog.getByRole('button', { name: 'Resync' }).click();
    expect(onResync).toHaveBeenCalledTimes(1);
    await expect.element(dialog.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    await expect.element(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await expect.element(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();

    finish('No network connection');
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('No network connection');
    await expect.element(dialog.getByRole('button', { name: 'Resync' })).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
