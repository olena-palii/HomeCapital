import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from 'vitest-browser-react';
import { useLoadingIndicator } from '../../../src/components/base';

function Harness({ loading, showAfter }: { loading: boolean; showAfter?: number }) {
  return <p>{useLoadingIndicator(loading, { showAfter }) ? 'indicator' : 'nothing'}</p>;
}

type Props = { loading: boolean; showAfter?: number };

const SHOW_AFTER_MS = 300;
const MIN_VISIBLE_MS = 400;
const onlyTimeoutsSoReactAndAnimationFrameKeepRealClock: ('setTimeout' | 'clearTimeout')[] = [
  'setTimeout',
  'clearTimeout',
];

async function mountRerenderingAfterEachClockMoveSoEffectsRunBeforeIt(first: Props) {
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
    vi.useFakeTimers({ toFake: onlyTimeoutsSoReactAndAnimationFrameKeepRealClock });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is false for the first 300 ms of loading, true after', async () => {
    const { advance, text } = await mountRerenderingAfterEachClockMoveSoEffectsRunBeforeIt({ loading: true });

    await advance(299);
    expect(text()).toBe('nothing');
    await advance(1);
    expect(text()).toBe('indicator');
  });

  it('once shown it stays at least 400 ms after loading ends, and is never shown for a load under 300 ms', async () => {
    const { set, advance, text } = await mountRerenderingAfterEachClockMoveSoEffectsRunBeforeIt({ loading: true });
    await advance(SHOW_AFTER_MS);
    await advance(50);
    await set({ loading: false });

    await advance(MIN_VISIBLE_MS - 1 - 50);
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
    const { set, advance, text } = await mountRerenderingAfterEachClockMoveSoEffectsRunBeforeIt({
      loading: true,
      showAfter: 0,
    });
    expect(text()).toBe('indicator');

    await advance(100);
    await set({ loading: false, showAfter: 0 });
    await advance(MIN_VISIBLE_MS - 1 - 100);
    expect(text()).toBe('indicator');
    await advance(1);
    expect(text()).toBe('nothing');
  });
});
