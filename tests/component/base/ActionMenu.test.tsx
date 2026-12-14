import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { ActionMenu, Button } from '../../../src/components/base';

describe('ActionMenu', () => {
  it('an action menu opens its items and runs the chosen one', async () => {
    const onSelect = vi.fn();
    const screen = await render(
      <ActionMenu
        trigger={<Button variant="secondary">New record</Button>}
        items={[
          { value: 'expenses', label: 'Expense' },
          { value: 'incomes', label: 'Income' },
          { value: 'taxes', label: 'Tax', disabled: true },
        ]}
        onSelect={onSelect}
      />,
    );

    await screen.getByRole('button', { name: 'New record' }).click();
    const menu = page.getByRole('menu');
    await expect.element(menu.getByRole('menuitem', { name: 'Expense' })).toBeVisible();
    await expect.element(menu.getByRole('menuitem', { name: 'Tax' })).toHaveAttribute('aria-disabled', 'true');
    await menu.getByRole('menuitem', { name: 'Income' }).click();

    expect(onSelect).toHaveBeenCalledWith('incomes');
    await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
  });

  it('onOpen is called each time the menu opens, and not when it closes', async () => {
    const onOpen = vi.fn();
    const screen = await render(
      <ActionMenu
        trigger={<Button variant="secondary">New record</Button>}
        items={[{ value: 'expenses', label: 'Expense' }]}
        onSelect={vi.fn()}
        onOpen={onOpen}
      />,
    );
    const button = screen.getByRole('button', { name: 'New record' });
    await expect.element(button).toBeVisible();
    expect(onOpen).not.toHaveBeenCalled();

    await button.click();
    await expect.element(page.getByRole('menu')).toBeVisible();
    expect(onOpen).toHaveBeenCalledTimes(1);

    await userEvent.keyboard('{Escape}');
    await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledTimes(1);

    await button.click();
    await expect.element(page.getByRole('menu')).toBeVisible();
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('items that arrive while the menu is open are added to it', async () => {
    const menu = (labels: string[]) => (
      <ActionMenu
        trigger={<Button variant="secondary">Approve</Button>}
        items={labels.map((label) => ({ value: label, label }))}
        onSelect={vi.fn()}
      />
    );
    const screen = await render(menu(['First']));
    await screen.getByRole('button', { name: 'Approve' }).click();
    await expect.element(page.getByRole('menuitem', { name: 'First' })).toBeVisible();

    await screen.rerender(menu(['First', 'Second']));

    await expect.element(page.getByRole('menuitem', { name: 'Second' })).toBeVisible();
    await expect.element(page.getByRole('menuitem', { name: 'First' })).toBeVisible();
  });

  it('a long list of items scrolls inside the menu, which stays inside the window', async () => {
    const screen = await render(
      <ActionMenu
        trigger={<Button variant="secondary">Approve</Button>}
        items={Array.from({ length: 60 }, (_, n) => ({ value: String(n), label: `Category ${n}` }))}
        onSelect={vi.fn()}
      />,
    );
    await screen.getByRole('button', { name: 'Approve' }).click();
    const menu = page.getByRole('menu');
    await expect.element(menu).toBeVisible();

    const element = menu.element();
    expect(element.scrollHeight).toBeGreaterThan(element.clientHeight);
    expect(getComputedStyle(element).overflowY).toBe('auto');
    const { top, bottom } = element.getBoundingClientRect();
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(window.innerHeight);
  });
});
