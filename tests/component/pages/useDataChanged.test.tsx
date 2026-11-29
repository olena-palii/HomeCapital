import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { useDataChanged } from '../../../src/pages/shared/useDataChanged';
import { installFakeApi } from '../fake-api';

/** Shows "stale" or "current" as the hook says, with the deps it is given. */
function Harness({ deps }: { deps?: unknown[] }) {
  const { stale, clear } = useDataChanged(deps);
  return (
    <>
      <p>{stale ? 'stale' : 'current'}</p>
      <button type="button" onClick={clear}>
        Clear
      </button>
    </>
  );
}

describe('useDataChanged', () => {
  it('is not stale before any data-changed event', async () => {
    installFakeApi({});
    const screen = await render(<Harness />);

    await expect.element(screen.getByText('current')).toBeVisible();
  });

  it('many data-changed events in a row make it stale', async () => {
    const api = installFakeApi({});
    const screen = await render(<Harness />);

    for (let i = 0; i < 10; i++) api.emitDataChanged();

    await expect.element(screen.getByText('stale')).toBeVisible();
  });

  it('clear() makes it not stale, and a later event makes it stale again', async () => {
    const api = installFakeApi({});
    const screen = await render(<Harness />);
    api.emitDataChanged();
    await expect.element(screen.getByText('stale')).toBeVisible();

    await screen.getByRole('button', { name: 'Clear' }).click();
    await expect.element(screen.getByText('current')).toBeVisible();
    api.emitDataChanged();

    await expect.element(screen.getByText('stale')).toBeVisible();
  });

  it('a change of a value in deps makes it not stale; a render with the same values keeps it stale', async () => {
    const api = installFakeApi({});
    const screen = await render(<Harness deps={[2025, 'EUR']} />);
    api.emitDataChanged();
    await expect.element(screen.getByText('stale')).toBeVisible();

    await screen.rerender(<Harness deps={[2025, 'EUR']} />);
    await expect.element(screen.getByText('stale')).toBeVisible();
    await screen.rerender(<Harness deps={[2025, 'USD']} />);

    await expect.element(screen.getByText('current')).toBeVisible();
  });

  it('unsubscribes from data-changed when the page closes', async () => {
    installFakeApi({});
    const unsubscribe = vi.fn();
    window.api.onDataChanged = vi.fn(() => unsubscribe);
    const screen = await render(<Harness />);
    expect(unsubscribe).not.toHaveBeenCalled();

    await screen.unmount();

    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
