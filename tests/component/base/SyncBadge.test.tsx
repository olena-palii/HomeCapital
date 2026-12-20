import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { SyncBadge } from '../../../src/components/base/SyncBadge';
import type { SyncBadgeState } from '../../../src/components/base/SyncBadge';
import { shownTooltip } from '../tooltip';

const backgroundIsLucideIconAmongAliasesAndAnimation = (
  screen: Awaited<ReturnType<typeof render>>,
  label: string,
  icon: string,
) => {
  const badge = screen.getByText(label).element();
  const svg = badge.querySelector('svg')!;
  return [
    getComputedStyle(badge).backgroundColor,
    svg.classList.contains(`lucide-${icon}`),
    getComputedStyle(svg).animationName,
  ];
};

describe('SyncBadge', () => {
  it('each state shows its escalating header style: ghost Checking... and Synced rates, soft Outdated rates, solid Missing rates', async () => {
    const states: SyncBadgeState[] = ['checking', 'synced', 'outdated', 'missing'];
    const screen = await render(
      <div>
        {states.map((state) => (
          <SyncBadge key={state} state={state} />
        ))}
      </div>,
    );

    expect([
      backgroundIsLucideIconAmongAliasesAndAnimation(screen, 'Checking...', 'refresh-cw'),
      backgroundIsLucideIconAmongAliasesAndAnimation(screen, 'Synced rates', 'circle-check'),
      backgroundIsLucideIconAmongAliasesAndAnimation(screen, 'Outdated rates', 'triangle-alert'),
      backgroundIsLucideIconAmongAliasesAndAnimation(screen, 'Missing rates', 'circle-alert'),
    ]).toEqual([
      ['rgba(0, 0, 0, 0)', true, 'spin'],
      ['rgba(0, 0, 0, 0)', true, 'none'],
      [tokenColor('warning-soft'), true, 'none'],
      [tokenColor('danger'), true, 'none'],
    ]);

    const synced = screen.getByText('Synced rates').element();
    expect([getComputedStyle(synced.querySelector('svg')!).color, getComputedStyle(synced).color]).toEqual([
      tokenColor('success'),
      'rgb(100, 108, 120)',
    ]);
  });

  it('syncing shows a quiet ghost badge with turning RefreshCw and "Syncing...", whatever the state', async () => {
    const screen = await render(<SyncBadge state="outdated" syncing />);

    expect(backgroundIsLucideIconAmongAliasesAndAnimation(screen, 'Syncing...', 'refresh-cw')).toEqual([
      'rgba(0, 0, 0, 0)',
      true,
      'spin',
    ]);
  });

  it('with tooltip and onClick it is a button with that tooltip; without them it is not a button', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <div className="flex gap-4 p-16">
        <SyncBadge state="synced" tooltip={['All rates are up to date.']} onClick={onClick} />
        <SyncBadge state="missing" />
      </div>,
    );

    await screen.getByRole('button', { name: 'Synced rates' }).hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('All rates are up to date.');
    await screen.getByRole('button', { name: 'Synced rates' }).click();
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole('button').all()).toHaveLength(1);
  });

  it('dot variant shows short 1-word labels (Synced, Outdated, Missing) and turning Syncing...', async () => {
    const screen = await render(
      <div>
        <SyncBadge state="synced" variant="dot" />
        <SyncBadge state="outdated" variant="dot" />
        <SyncBadge state="missing" variant="dot" />
        <SyncBadge state="outdated" syncing variant="dot" />
      </div>,
    );

    for (const label of ['Synced', 'Outdated', 'Missing', 'Syncing...'])
      await expect.element(screen.getByText(label, { exact: true })).toBeVisible();
    expect(getComputedStyle(screen.getByText('Syncing...').element().querySelector('svg')!).animationName).toBe('spin');
  });
});
