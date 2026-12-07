import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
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
});
