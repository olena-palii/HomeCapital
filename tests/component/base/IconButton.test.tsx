import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ArrowLeftRight, ChevronRight, Menu } from 'lucide-react';
import { BorderedIconButton, IconButton } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

async function expectTooltipBeforeClickClosesIt(screen: Awaited<ReturnType<typeof render>>, text: string) {
  await expect.element(await shownTooltip(screen)).toHaveTextContent(text);
}

describe('IconButton', () => {
  it('the button is found by its label, and clicking it calls onClick', async () => {
    const onClick = vi.fn();
    const screen = await render(<IconButton icon={Menu} label="Hide menu" onClick={onClick} />);

    await screen.getByRole('button', { name: 'Hide menu' }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('hovering it shows its label in a tooltip', async () => {
    const screen = await render(
      <div className="p-16">
        <IconButton icon={Menu} label="Hide menu" />
      </div>,
    );

    await screen.getByRole('button', { name: 'Hide menu' }).hover();

    await expect.element(await shownTooltip(screen)).toHaveTextContent('Hide menu');
  });

  it('with a shortcut the tooltip shows "Press" and the key in a grey label after the label, and the name stays the label', async () => {
    const screen = await render(
      <div className="p-16">
        <IconButton icon={ChevronRight} label="Next year" shortcut="]" />
      </div>,
    );
    const button = screen.getByRole('button', { name: 'Next year', exact: true });
    await expect.element(button).toHaveAttribute('aria-keyshortcuts', ']');

    await button.hover();

    const tooltip = await shownTooltip(screen);
    expect(tooltip.element().textContent).toBe('Next yearPress ]');
    const key = screen.getByText('Press ]').first();
    await expect.element(key).toBeVisible();
    const tokens = getComputedStyle(document.documentElement);
    const probe = document.createElement('span');
    probe.style.backgroundColor = tokens.getPropertyValue('--color-primary-hover');
    document.body.append(probe);
    expect(getComputedStyle(key.element()).backgroundColor).toBe(getComputedStyle(probe).backgroundColor);
    probe.remove();
  });

  it('it is a 36px square with a 20px icon', async () => {
    const screen = await render(<IconButton icon={Menu} label="Hide menu" />);
    const button = screen.getByRole('button', { name: 'Hide menu' }).element();
    const icon = button.querySelector('svg')!.getBoundingClientRect();

    expect([button.getBoundingClientRect().width, button.getBoundingClientRect().height]).toEqual([36, 36]);
    expect([icon.width, icon.height]).toEqual([20, 20]);
  });
});

describe('BorderedIconButton', () => {
  it('is a 34px border-strong square with a 16px icon, named by its label and showing it in a tooltip, surface-muted on hover', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <div className="p-16">
        <BorderedIconButton icon={ChevronRight} label="Next page" onClick={onClick} />
      </div>,
    );
    const button = screen.getByRole('button', { name: 'Next page' });
    const box = button.element().getBoundingClientRect();
    const icon = button.element().querySelector('svg')!.getBoundingClientRect();

    await button.hover();
    await expectTooltipBeforeClickClosesIt(screen, 'Next page');
    await button.click();

    const style = getComputedStyle(button.element());
    expect([box.width, box.height, icon.width, style.borderTopColor, style.backgroundColor]).toEqual([
      34,
      34,
      16,
      'rgb(209, 213, 219)',
      'rgb(249, 250, 251)',
    ]);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('a disabled one is dimmed and does not react to clicks', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <BorderedIconButton icon={ChevronRight} label="Next page" onClick={onClick} disabled />,
    );
    const button = screen.getByRole('button', { name: 'Next page' });

    await button.click({ force: true });

    expect([getComputedStyle(button.element()).opacity, onClick.mock.calls.length]).toEqual(['0.5', 0]);
  });
});

describe('BorderedIconButton as a toggle', () => {
  it('with pressed it has aria-pressed and is primary with on-primary while pressed, surface with text while not', async () => {
    const screen = await render(
      <div>
        <BorderedIconButton icon={ArrowLeftRight} label="On" pressed />
        <BorderedIconButton icon={ArrowLeftRight} label="Off" pressed={false} />
        <BorderedIconButton icon={ArrowLeftRight} label="Plain" />
        <span className="bg-primary text-on-primary">primary</span>
        <span className="bg-surface text-text">surface</span>
      </div>,
    );
    const look = (element: Element) => {
      const style = getComputedStyle(element);
      return [style.backgroundColor, style.color];
    };

    await expect.element(screen.getByRole('button', { name: 'On' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Plain' }).element().hasAttribute('aria-pressed')).toBe(false);
    expect(look(screen.getByRole('button', { name: 'On' }).element())).toEqual(
      look(screen.getByText('primary').element()),
    );
    expect(look(screen.getByRole('button', { name: 'Off' }).element())).toEqual(
      look(screen.getByText('surface').element()),
    );
  });
});
