import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { useLoadingIndicator } from '../../../src/components/base';

/** Shows "indicator" while the hook says the loading indicator should show. */
function Harness({ loading, showAfter }: { loading: boolean; showAfter?: number }) {
  return <p>{useLoadingIndicator(loading, { showAfter }) ? 'indicator' : 'nothing'}</p>;
}

/** Moves the fake clock on, then waits a real animation frame, so React has rendered what the timers changed. */
async function advance(ms: number) {
  vi.advanceTimersByTime(ms);
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

describe('useLoadingIndicator', () => {
  beforeEach(() => {
    // Only timeouts are fake: React and the animation frame keep the real clock.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is false for the first 300 ms of loading, true after', async () => {
    const screen = await render(<Harness loading />);

    await advance(299);
    expect(screen.container.textContent).toBe('nothing');
    await advance(1);
    expect(screen.container.textContent).toBe('indicator');
  });

  it('once shown it stays at least 400 ms after loading ends, and is never shown for a load under 300 ms', async () => {
    const screen = await render(<Harness loading />);
    await advance(300); // shows, and React renders it at this moment
    await advance(50);
    await screen.rerender(<Harness loading={false} />);

    await advance(349); // 399 ms since it showed
    expect(screen.container.textContent).toBe('indicator');
    await advance(1);
    expect(screen.container.textContent).toBe('nothing');

    await screen.rerender(<Harness loading />);
    await advance(250);
    await screen.rerender(<Harness loading={false} />);
    await advance(500);
    expect(screen.container.textContent).toBe('nothing');
  });

  it('with showAfter 0 it is true in the first render, and stays at least 400 ms after loading ends', async () => {
    const screen = await render(<Harness loading showAfter={0} />);
    expect(screen.container.textContent).toBe('indicator');

    await advance(100);
    await screen.rerender(<Harness loading={false} showAfter={0} />);
    await advance(299); // 399 ms since it showed
    expect(screen.container.textContent).toBe('indicator');
    await advance(1);
    expect(screen.container.textContent).toBe('nothing');
  });
});
