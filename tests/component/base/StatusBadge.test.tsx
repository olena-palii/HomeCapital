import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { RefreshCw } from 'lucide-react';

const lines = ['Some rates are not up to date.', 'Click to open Currencies for details.'];
import { StatusBadge } from '../../../src/components/base';
import type { StatusKind } from '../../../src/components/base';

const kinds: StatusKind[] = ['success', 'warning', 'error', 'neutral'];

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
    await expect.element(screen.getByRole('tooltip')).toBeVisible();
    expect((screen.getByRole('tooltip').element() as HTMLElement).innerText.split('\n')).toEqual(lines);
    await screen.getByText('Synced').hover();
    await new Promise((resolve) => setTimeout(resolve, 500)); // past the tooltip delay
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
      ['rgb(22, 163, 74)', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)', '0px'],
      ['rgb(251, 191, 36)', 'rgb(120, 53, 15)', 'rgb(120, 53, 15)', '0px'],
      ['rgb(220, 38, 38)', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)', '0px'],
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

    expect(colors).toEqual(['rgb(21, 128, 61)', 'rgb(232, 168, 4)', 'rgb(185, 28, 28)', 'rgb(180, 187, 197)']);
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
});
