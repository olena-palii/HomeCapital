import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { SyncBadge } from '../../../src/components/data/SyncBadge';
import type { SyncBadgeState } from '../../../src/components/data/SyncBadge';

/** Background, whether the icon is the Lucide `icon` (an icon has its aliases too), and icon animation of a badge. */
const look = (screen: Awaited<ReturnType<typeof render>>, label: string, icon: string) => {
  const badge = screen.getByText(label).element();
  const svg = badge.querySelector('svg')!;
  return [
    getComputedStyle(badge).backgroundColor,
    svg.classList.contains(`lucide-${icon}`),
    getComputedStyle(svg).animationName,
  ];
};

describe('SyncBadge', () => {
  it('each state shows its color, icon, and text: Checking... turning, Synced rates, Outdated rates, Missing rates', async () => {
    const states: SyncBadgeState[] = ['checking', 'synced', 'outdated', 'missing'];
    const screen = await render(
      <div>
        {states.map((state) => (
          <SyncBadge key={state} state={state} />
        ))}
      </div>,
    );

    expect([
      look(screen, 'Checking...', 'refresh-cw'),
      look(screen, 'Synced rates', 'circle-check-big'),
      look(screen, 'Outdated rates', 'triangle-alert'),
      look(screen, 'Missing rates', 'circle-alert'),
    ]).toEqual([
      ['rgb(209, 213, 219)', true, 'spin'],
      ['rgb(22, 163, 74)', true, 'none'],
      ['rgb(251, 191, 36)', true, 'none'],
      ['rgb(220, 38, 38)', true, 'none'],
    ]);
  });

  it('syncing shows a turning RefreshCw and "Syncing..." in the color of the state', async () => {
    const screen = await render(<SyncBadge state="outdated" syncing />);

    expect(look(screen, 'Syncing...', 'refresh-cw')).toEqual(['rgb(251, 191, 36)', true, 'spin']);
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
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent('All rates are up to date.');
    await screen.getByRole('button', { name: 'Synced rates' }).click();
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole('button').all()).toHaveLength(1);
  });
});
