import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Toast } from '../../../src/components/base';

describe('Toast', () => {
  it('a toast shows its message and its action, and closes by itself and by its button', async () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const screen = await render(
      <Toast message="Transaction approved" action={{ label: 'Open', onClick: onOpen }} onClose={onClose} />,
    );

    const toast = screen.getByRole('status');
    await expect.element(toast.getByText('Transaction approved')).toBeVisible();
    await toast.getByRole('button', { name: 'Open' }).click();
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();

    await toast.getByRole('button', { name: 'Dismiss notification' }).click();
    expect(onClose).toHaveBeenCalledTimes(2);

    const closed = vi.fn();
    await screen.rerender(<Toast message="Transaction ignored" durationMs={50} onClose={closed} />);
    await expect.poll(() => closed.mock.calls.length).toBe(1);
  });
});
