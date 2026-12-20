import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from 'vitest-browser-react';
import { useLoadingIndicator } from '../../../src/components/base';

/** Shows "indicator" while the hook says the loading indicator should show. */
function Harness({ loading, showAfter }: { loading: boolean; showAfter?: number }) {
  return <p>{useLoadingIndicator(loading, { showAfter }) ? 'indicator' : 'nothing'}</p>;
}

type Props = { loading: boolean; showAfter?: number };

/**
 * Renders the harness, and moves the fake clock on. After each move the same props are rendered again, which makes
 * React render what the timers changed and run its effects before the clock moves again: an effect that ran later,
 * as it can on a slow machine, would start its timer late.
 */
async function mount(first: Props) {
  let props = first;
  const screen: RenderResult = await render(<Harness {...props} />);
  const set = (next: Props) => {
    props = next;
    return screen.rerender(<Harness {...props} />);
  };
  const advance = async (ms: number) => {
    vi.advanceTimersByTime(ms);
    await set(props);
  };
  const text = () => screen.container.textContent;
  return { set, advance, text };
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
    const { advance, text } = await mount({ loading: true });

    await advance(299);
    expect(text()).toBe('nothing');
    await advance(1);
    expect(text()).toBe('indicator');
  });

  it('once shown it stays at least 400 ms after loading ends, and is never shown for a load under 300 ms', async () => {
    const { set, advance, text } = await mount({ loading: true });
    await advance(300); // shows, and React renders it at this moment
    await advance(50);
    await set({ loading: false });

    await advance(349); // 399 ms since it showed
    expect(text()).toBe('indicator');
    await advance(1);
    expect(text()).toBe('nothing');

    await set({ loading: true });
    await advance(250);
    await set({ loading: false });
    await advance(500);
    expect(text()).toBe('nothing');
  });

  it('with showAfter 0 it is true in the first render, and stays at least 400 ms after loading ends', async () => {
    const { set, advance, text } = await mount({ loading: true, showAfter: 0 });
    expect(text()).toBe('indicator');

    await advance(100);
    await set({ loading: false, showAfter: 0 });
    await advance(299); // 399 ms since it showed
    expect(text()).toBe('indicator');
    await advance(1);
    expect(text()).toBe('nothing');
  });
});
