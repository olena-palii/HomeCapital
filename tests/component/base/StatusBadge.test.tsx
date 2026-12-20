import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { RefreshCw } from 'lucide-react';
import { shownTooltip } from '../tooltip';

const lines = ['Some rates are not up to date.', 'Click to open Currencies for details.'];
import { StatusBadge } from '../../../src/components/base';
import type { StatusKind } from '../../../src/components/base';

const kinds: StatusKind[] = ['success', 'warning', 'error', 'neutral'];

const PAST_TOOLTIP_DELAY_MS = 500;

describe('StatusBadge', () => {
  it('with onClick it is a button found by its label, and clicking it calls onClick', async () => {
    const onClick = vi.fn();
    const screen = await render(<StatusBadge kind="success" icon={RefreshCw} label="Synced" onClick={onClick} />);

    await screen.getByRole('button', { name: 'Synced' }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('without onClick it is not a button and shows its label', async () => {
    const screen = await render(<StatusBadge kind="error" icon={RefreshCw} label="Missing rates" />);

    await expect.element(screen.getByText('Missing rates')).toBeVisible();
    await expect.element(screen.getByRole('button')).not.toBeInTheDocument();
  });

  it('hovering it shows each tooltip line on a line of its own; without tooltip no tooltip shows', async () => {
    const screen = await render(
      <div className="flex gap-4 p-16">
        <StatusBadge kind="warning" icon={RefreshCw} label="Outdated" tooltip={lines} />
        <StatusBadge kind="success" icon={RefreshCw} label="Synced" />
      </div>,
    );

    await screen.getByText('Outdated').hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect((screen.getByRole('tooltip').element() as HTMLElement).innerText.split('\n')).toEqual(lines);
    await screen.getByText('Synced').hover();
    await new Promise((resolve) => setTimeout(resolve, PAST_TOOLTIP_DELAY_MS));
    await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument();
  });

  it('each kind has its background, icon, and text colors and no border', async () => {
    const screen = await render(
      <div>
        {kinds.map((kind) => (
          <StatusBadge key={kind} kind={kind} icon={RefreshCw} label={kind} />
        ))}
      </div>,
    );
    const look = (kind: StatusKind) => {
      const badge = screen.getByText(kind).element();
      const style = getComputedStyle(badge);
      return [
        style.backgroundColor,
        getComputedStyle(badge.querySelector('svg')!).color,
        style.color,
        style.borderTopWidth,
      ];
    };

    expect(kinds.map(look)).toEqual([
      [tokenColor('success'), 'rgb(255, 255, 255)', 'rgb(255, 255, 255)', '0px'],
      ['rgb(251, 191, 36)', 'rgb(102, 44, 11)', 'rgb(102, 44, 11)', '0px'],
      [tokenColor('danger'), 'rgb(255, 255, 255)', 'rgb(255, 255, 255)', '0px'],
      ['rgb(209, 213, 219)', 'rgb(55, 65, 81)', 'rgb(55, 65, 81)', '0px'],
    ]);
  });

  it('a clickable badge gets the hover background of its kind', async () => {
    const screen = await render(
      <div>
        {kinds.map((kind) => (
          <StatusBadge key={kind} kind={kind} icon={RefreshCw} label={kind} onClick={vi.fn()} />
        ))}
      </div>,
    );
    const hovered = async (kind: StatusKind) => {
      const badge = screen.getByRole('button', { name: kind });
      await badge.hover();
      return getComputedStyle(badge.element()).backgroundColor;
    };

    const colors: string[] = [];
    for (const kind of kinds) colors.push(await hovered(kind));

    expect(colors).toEqual([
      tokenColor('success-strong'),
      'rgb(229, 163, 0)',
      tokenColor('danger-strong'),
      'rgb(180, 187, 197)',
    ]);
  });

  it('spinning turns the icon; without it the icon stands still', async () => {
    const screen = await render(
      <div>
        <StatusBadge kind="success" icon={RefreshCw} label="Turning" spinning />
        <StatusBadge kind="success" icon={RefreshCw} label="Still" />
      </div>,
    );
    const animation = (label: string) =>
      getComputedStyle(screen.getByText(label).element().querySelector('svg')!).animationName;

    expect(animation('Turning')).toBe('spin');
    expect(animation('Still')).toBe('none');
  });

  it('is 28px high and fully rounded, with a 14px icon, and as wide as its label', async () => {
    const screen = await render(
      <div className="w-96">
        <StatusBadge kind="success" icon={RefreshCw} label="Synced" />
        <StatusBadge kind="error" icon={RefreshCw} label="Missing rates" />
      </div>,
    );
    const short = screen.getByText('Synced').element();
    const long = screen.getByText('Missing rates').element();
    const icon = short.querySelector('svg')!.getBoundingClientRect();

    expect(short.getBoundingClientRect().height).toBe(28);
    expect(parseFloat(getComputedStyle(short).borderTopLeftRadius)).toBeGreaterThanOrEqual(14);
    expect([icon.width, icon.height]).toEqual([14, 14]);
    expect(short.getBoundingClientRect().width).toBeLessThan(long.getBoundingClientRect().width);
    expect(long.getBoundingClientRect().width).toBeLessThan(384);
  });

  it('compact is a 28px circle with only its icon, still named by its label and showing its tooltip', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <div className="p-16">
        <StatusBadge kind="success" icon={RefreshCw} label="Synced rates" tooltip={lines} onClick={onClick} compact />
      </div>,
    );
    const badge = screen.getByRole('button', { name: 'Synced rates' });
    await expect.element(badge).toBeVisible();

    const box = badge.element().getBoundingClientRect();
    expect([box.width, box.height]).toEqual([28, 28]);
    expect(parseFloat(getComputedStyle(badge.element()).borderTopLeftRadius)).toBeGreaterThanOrEqual(14);
    await badge.hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect((screen.getByRole('tooltip').element() as HTMLElement).innerText.split('\n')).toEqual(lines);
    await badge.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('compact without onClick is a 28px circle with role img named by its label and showing its tooltip', async () => {
    const screen = await render(
      <div className="p-16">
        <StatusBadge kind="warning" icon={RefreshCw} label="Outdated rates" tooltip={lines} compact />
      </div>,
    );
    const badge = screen.getByRole('img', { name: 'Outdated rates' });
    await expect.element(badge).toBeVisible();

    const box = badge.element().getBoundingClientRect();
    expect([box.width, box.height]).toEqual([28, 28]);
    expect(badge.element().textContent).toBe('');
    await badge.hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect((screen.getByRole('tooltip').element() as HTMLElement).innerText.split('\n')).toEqual(lines);
  });

  it('dot variant shows a 6px colored dot in a 14px soft halo with its label, or a turning icon while spinning', async () => {
    const screen = await render(
      <div className="flex gap-4 p-16">
        <StatusBadge kind="success" icon={RefreshCw} label="Synced" variant="dot" tooltip={lines} />
        <StatusBadge kind="warning" icon={RefreshCw} label="Outdated" variant="dot" />
        <StatusBadge kind="error" icon={RefreshCw} label="Missing" variant="dot" />
        <StatusBadge kind="neutral" icon={RefreshCw} label="Syncing..." variant="dot" spinning />
      </div>,
    );
    const dotOf = (label: string) => {
      const el = screen.getByText(label).element();
      const halo = el.querySelector(':scope > span')!;
      const dot = halo.querySelector('span')!;
      return [
        getComputedStyle(halo).backgroundColor,
        getComputedStyle(dot).backgroundColor,
        getComputedStyle(el).color,
        halo.getBoundingClientRect().width,
        dot.getBoundingClientRect().width,
      ];
    };

    expect(dotOf('Synced')).toEqual([tokenColor('success-soft'), tokenColor('success'), 'rgb(100, 108, 120)', 14, 6]);
    expect(dotOf('Outdated')).toEqual([tokenColor('warning-soft'), 'rgb(229, 163, 0)', 'rgb(100, 108, 120)', 14, 6]);
    expect(dotOf('Missing')).toEqual([tokenColor('danger-soft'), tokenColor('danger'), 'rgb(100, 108, 120)', 14, 6]);
    const syncing = screen.getByText('Syncing...').element();
    expect(getComputedStyle(syncing.querySelector('svg')!).animationName).toBe('spin');

    await screen.getByText('Synced').hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
  });

  it('soft variant uses a tinted background, 1px border, and darker hover when clickable', async () => {
    const screen = await render(
      <div>
        {kinds.map((kind) => (
          <StatusBadge key={kind} kind={kind} icon={RefreshCw} label={kind} variant="soft" onClick={vi.fn()} />
        ))}
      </div>,
    );
    const look = (kind: StatusKind) => {
      const badge = screen.getByRole('button', { name: kind }).element();
      const style = getComputedStyle(badge);
      return [style.backgroundColor, style.borderTopColor, style.color, style.borderTopWidth];
    };

    expect(kinds.map(look)).toEqual([
      [tokenColor('success-soft'), tokenColor('success-border'), 'rgb(20, 108, 53)', '1px'],
      [tokenColor('warning-soft'), tokenColor('warning-border'), 'rgb(120, 53, 15)', '1px'],
      [tokenColor('danger-soft'), tokenColor('danger-border'), 'rgb(153, 27, 27)', '1px'],
      ['rgb(243, 244, 246)', 'rgb(209, 213, 219)', 'rgb(55, 65, 81)', '1px'],
    ]);

    const hovered: string[] = [];
    for (const kind of kinds) {
      const badge = screen.getByRole('button', { name: kind });
      await badge.hover();
      hovered.push(getComputedStyle(badge.element()).backgroundColor);
    }
    expect(hovered).toEqual([
      tokenColor('success-border'),
      tokenColor('warning-border'),
      tokenColor('danger-border'),
      'rgb(229, 231, 235)',
    ]);
  });

  it('ghost variant is transparent with muted text and a colored icon, fills on hover, and shrinks to 28px when compact', async () => {
    const screen = await render(
      <div className="flex gap-4 p-16">
        <StatusBadge kind="success" icon={RefreshCw} label="Synced rates" variant="ghost" onClick={vi.fn()} />
        <StatusBadge kind="neutral" icon={RefreshCw} label="Checking..." variant="ghost" spinning onClick={vi.fn()} />
        <StatusBadge kind="success" icon={RefreshCw} label="Compact synced" variant="ghost" compact onClick={vi.fn()} />
      </div>,
    );
    const synced = screen.getByRole('button', { name: 'Synced rates' });
    const syncedEl = synced.element();
    expect([
      getComputedStyle(syncedEl).backgroundColor,
      getComputedStyle(syncedEl.querySelector('svg')!).color,
      getComputedStyle(syncedEl).color,
      syncedEl.getBoundingClientRect().height,
    ]).toEqual(['rgba(0, 0, 0, 0)', tokenColor('success'), 'rgb(100, 108, 120)', 28]);

    await synced.hover();
    expect([getComputedStyle(syncedEl).backgroundColor, getComputedStyle(syncedEl).color]).toEqual([
      'rgb(243, 244, 246)',
      'rgb(55, 65, 81)',
    ]);

    const checking = screen.getByRole('button', { name: 'Checking...' }).element();
    expect(getComputedStyle(checking.querySelector('svg')!).animationName).toBe('spin');

    const compact = screen.getByRole('button', { name: 'Compact synced' }).element().getBoundingClientRect();
    expect([compact.width, compact.height]).toEqual([28, 28]);
  });
});
