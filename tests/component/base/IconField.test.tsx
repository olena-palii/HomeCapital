import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Locator } from 'vitest/browser';
import { Apple, Car, Gift, Pizza, ShoppingBag, ShoppingCart } from 'lucide-react';
import { IconField } from '../../../src/components/base';
import type { IconGroup } from '../../../src/components/base';

const groups: IconGroup[] = [
  {
    name: 'Shopping',
    icon: ShoppingBag,
    choices: [
      { value: 'shopping-cart', label: 'Shopping cart', icon: ShoppingCart, keywords: ['supermarket'] },
      { value: 'gift', label: 'Gift', icon: Gift },
    ],
  },
  {
    name: 'Groceries',
    icon: Apple,
    choices: [
      { value: 'pizza', label: 'Pizza', icon: Pizza },
      { value: 'shopping-cart', label: 'Shopping cart', icon: ShoppingCart, keywords: ['supermarket'] },
    ],
  },
];

const buttonNamesInOrder = (scope: Locator) =>
  scope
    .getByRole('button')
    .elements()
    .map((button) => button.getAttribute('aria-label'));

describe('IconField', () => {
  it('shows the chosen icon on its button, named by its label', async () => {
    const screen = await render(<IconField label="Icon" value="pizza" onChange={vi.fn()} groups={groups} />);
    const button = screen.getByRole('button', { name: 'Icon' });

    await expect.element(button.getByRole('img', { name: 'Pizza' })).toBeInTheDocument();
  });

  it('shows every group under its name, each with its icons in order, the chosen one marked', async () => {
    const screen = await render(<IconField label="Icon" value="pizza" onChange={vi.fn()} groups={groups} />);
    await screen.getByRole('button', { name: 'Icon' }).click();
    const shopping = screen.getByRole('group', { name: 'Shopping' });
    const groceries = screen.getByRole('group', { name: 'Groceries' });

    await expect.element(shopping).toBeVisible();
    expect(buttonNamesInOrder(shopping)).toEqual(['Shopping cart', 'Gift']);
    expect(buttonNamesInOrder(groceries)).toEqual(['Pizza', 'Shopping cart']);
    await expect.element(groceries.getByRole('button', { name: 'Pizza' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(shopping.getByRole('button', { name: 'Gift' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('typing in the search leaves the icons whose label matches, and a message when none does', async () => {
    const screen = await render(<IconField label="Icon" value="pizza" onChange={vi.fn()} groups={groups} />);
    await screen.getByRole('button', { name: 'Icon' }).click();
    const search = screen.getByRole('textbox', { name: 'Search icons...' });

    await search.fill('GIF');
    expect(buttonNamesInOrder(screen.getByRole('group', { name: 'Icon' }))).toEqual(['Gift']);
    await search.fill('spaceship');
    await expect.element(screen.getByText('No icons')).toBeInTheDocument();
    expect(buttonNamesInOrder(screen.getByRole('group', { name: 'Icon' }))).toEqual([]);
  });

  it('picking an icon calls onChange with its value and closes the grid', async () => {
    const onChange = vi.fn();
    const screen = await render(<IconField label="Icon" value="pizza" onChange={onChange} groups={groups} />);
    await screen.getByRole('button', { name: 'Icon' }).click();
    await screen.getByRole('group', { name: 'Shopping' }).getByRole('button', { name: 'Gift' }).click();

    expect(onChange).toHaveBeenCalledExactlyOnceWith('gift');
    await expect.element(screen.getByRole('group', { name: 'Icon' })).not.toBeInTheDocument();
  });

  it('a disabled field does not open', async () => {
    const screen = await render(<IconField label="Icon" value="pizza" onChange={vi.fn()} groups={groups} disabled />);

    await expect.element(screen.getByRole('button', { name: 'Icon' })).toBeDisabled();
  });

  it('a grid taller than the room left scrolls inside a popup that stays in the window', async () => {
    const many: IconGroup[] = [
      {
        name: 'Many',
        icon: Car,
        choices: Array.from({ length: 120 }, (_, index) => ({
          value: `icon-${index}`,
          label: `Icon ${index}`,
          icon: Gift,
        })),
      },
    ];
    const screen = await render(<IconField label="Icon" value="icon-0" onChange={vi.fn()} groups={many} />);
    await screen.getByRole('button', { name: 'Icon' }).click();
    const grid = screen.getByRole('group', { name: 'Icon' }).element();

    await expect.element(screen.getByRole('group', { name: 'Icon' })).toBeVisible();
    expect(grid.closest('[data-radix-popper-content-wrapper]')!.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      window.innerHeight,
    );
    expect(grid.scrollHeight).toBeGreaterThan(grid.clientHeight);
  });

  const fourGroupsOf40ScrollingPastSeveral: IconGroup[] = ['First', 'Second', 'Third', 'Fourth'].map((group) => ({
    name: group,
    icon: Car,
    choices: Array.from({ length: 40 }, (_, index) => ({
      value: `${group}-${index}`,
      label: `${group} ${index}`,
      icon: Gift,
    })),
  }));

  const groupTopBelowVisibleGridTop = (screen: Awaited<ReturnType<typeof render>>, group: string) =>
    screen.getByRole('group', { name: group }).element().getBoundingClientRect().top -
    screen.getByRole('group', { name: 'Icon' }).element().getBoundingClientRect().top;

  it('a chip per group, named by its group, scrolls the grid to its group', async () => {
    const screen = await render(
      <IconField label="Icon" value="First-0" onChange={vi.fn()} groups={fourGroupsOf40ScrollingPastSeveral} />,
    );
    await screen.getByRole('button', { name: 'Icon' }).click();
    const chips = screen.getByRole('toolbar', { name: 'Icon groups' });

    expect(buttonNamesInOrder(chips)).toEqual(['First', 'Second', 'Third', 'Fourth']);
    await chips.getByRole('button', { name: 'Second' }).click();
    await expect.poll(() => Math.round(groupTopBelowVisibleGridTop(screen, 'Second'))).toBe(0);
  });

  it('the chip of the group at the top of the grid is marked, and the mark follows the scroll', async () => {
    const screen = await render(
      <IconField label="Icon" value="First-0" onChange={vi.fn()} groups={fourGroupsOf40ScrollingPastSeveral} />,
    );
    await screen.getByRole('button', { name: 'Icon' }).click();
    const chips = screen.getByRole('toolbar', { name: 'Icon groups' });
    await expect.element(chips.getByRole('button', { name: 'First' })).toHaveAttribute('aria-current', 'true');

    const grid = screen.getByRole('group', { name: 'Icon' }).element();
    grid.scrollTop += groupTopBelowVisibleGridTop(screen, 'Third');
    grid.dispatchEvent(new Event('scroll'));

    await expect.element(chips.getByRole('button', { name: 'Third' })).toHaveAttribute('aria-current', 'true');
    await expect.element(chips.getByRole('button', { name: 'First' })).not.toHaveAttribute('aria-current');
  });

  it('the grid opens scrolled to the chosen icon', async () => {
    const screen = await render(
      <IconField label="Icon" value="Fourth-20" onChange={vi.fn()} groups={fourGroupsOf40ScrollingPastSeveral} />,
    );
    await screen.getByRole('button', { name: 'Icon' }).click();
    const grid = screen.getByRole('group', { name: 'Icon' }).element().getBoundingClientRect();
    const chosen = screen.getByRole('button', { name: 'Fourth 20' });

    await expect.element(chosen).toBeVisible();
    const icon = chosen.element().getBoundingClientRect();
    expect(icon.top).toBeGreaterThanOrEqual(grid.top);
    expect(icon.bottom).toBeLessThanOrEqual(grid.bottom);
  });

  it('the search matches the label, a keyword, or the group name of an icon, ignoring case', async () => {
    const screen = await render(<IconField label="Icon" value="pizza" onChange={vi.fn()} groups={groups} />);
    await screen.getByRole('button', { name: 'Icon' }).click();
    const search = screen.getByRole('textbox', { name: 'Search icons...' });
    const grid = screen.getByRole('group', { name: 'Icon' });

    await search.fill('PIZ');
    expect(buttonNamesInOrder(grid)).toEqual(['Pizza']);
    await search.fill('Supermarket');
    expect(buttonNamesInOrder(grid)).toEqual(['Shopping cart']);
    await search.fill('groceries');
    expect(buttonNamesInOrder(grid)).toEqual(['Pizza', 'Shopping cart']);
  });

  it('search results keep their groups, show an icon once, leave out a group without results, and disable its chip', async () => {
    const screen = await render(<IconField label="Icon" value="pizza" onChange={vi.fn()} groups={groups} />);
    await screen.getByRole('button', { name: 'Icon' }).click();
    await screen.getByRole('textbox', { name: 'Search icons...' }).fill('cart');
    const chips = screen.getByRole('toolbar', { name: 'Icon groups' });

    expect(buttonNamesInOrder(screen.getByRole('group', { name: 'Shopping' }))).toEqual(['Shopping cart']);
    await expect.element(screen.getByRole('group', { name: 'Groceries' })).not.toBeInTheDocument();
    await expect.element(chips.getByRole('button', { name: 'Groceries' })).toBeDisabled();
    await expect.element(chips.getByRole('button', { name: 'Shopping' })).toBeEnabled();
  });
});
