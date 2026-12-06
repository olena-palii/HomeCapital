import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { CannotDeleteDialog, ConfirmDeleteDialog } from '../../../src/components/data';

/** The large icon of the alert: whether it has this Lucide class, its color, and the color of its circle. */
const iconLook = (dialog: Element, iconClass: string) => {
  const icon = [...dialog.querySelectorAll('svg')].find((svg) => !svg.closest('button'))!;
  return {
    icon: icon.classList.contains(iconClass),
    color: getComputedStyle(icon).color,
    circle: getComputedStyle(icon.parentElement!).backgroundColor,
  };
};

describe('ConfirmDeleteDialog', () => {
  it('is a danger alert with a trash icon, the question with the count, and Cancel and Delete', async () => {
    const screen = await render(
      <ConfirmDeleteDialog count={3} onDelete={vi.fn(() => Promise.resolve(null))} onClose={vi.fn()} />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect
      .element(dialog.getByText(/Are you sure you want to delete/))
      .toHaveTextContent('Are you sure you want to delete 3 selected records? This action cannot be undone.');
    await expect.element(dialog.getByText('3 selected records')).toBeVisible();
    expect(iconLook(dialog.element(), 'lucide-trash-2')).toEqual({
      icon: true,
      color: tokenColor('danger'),
      circle: tokenColor('danger-soft'),
    });
    await expect.element(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
    const remove = dialog.getByRole('button', { name: 'Delete' });
    expect(getComputedStyle(remove.element()).backgroundColor).toBe(tokenColor('danger'));
  });

  it('shows a note after the question when it has one', async () => {
    const screen = await render(
      <ConfirmDeleteDialog
        count={2}
        note="1 commission charged on them will stay, linked to nothing."
        onDelete={vi.fn(() => Promise.resolve(null))}
        onClose={vi.fn()}
      />,
    );

    await expect
      .element(
        screen
          .getByRole('dialog', { name: 'Confirm Deletion' })
          .getByText('1 commission charged on them will stay, linked to nothing.'),
      )
      .toBeVisible();
  });

  it('for one record named by the row, the question names it', async () => {
    const screen = await render(
      <ConfirmDeleteDialog count={1} name="Food" onDelete={vi.fn(() => Promise.resolve(null))} onClose={vi.fn()} />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect
      .element(dialog.getByText(/Are you sure you want to delete/))
      .toHaveTextContent('Are you sure you want to delete Food? This action cannot be undone.');
    await expect.element(dialog.getByText('Food', { exact: true })).toBeVisible();
  });

  it('Delete calls onDelete; while it runs everything is disabled; an error shows in a message box and it stays open', async () => {
    let finish: (error: string | null) => void = () => {};
    const onDelete = vi.fn(() => new Promise<string | null>((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    const screen = await render(<ConfirmDeleteDialog count={1} onDelete={onDelete} onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: 'Confirm Deletion' });

    await dialog.getByRole('button', { name: 'Delete' }).click();
    expect(onDelete).toHaveBeenCalledTimes(1);
    await expect.element(dialog.getByRole('button', { name: 'Deleting...' })).toBeDisabled();
    await expect.element(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await expect.element(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();

    finish('database is locked');
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('database is locked');
    await expect.element(dialog.getByRole('button', { name: 'Delete' })).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('CannotDeleteDialog', () => {
  it('is a warning alert with the count and every name, each reason as a paragraph, and OK, X, and Esc close it', async () => {
    const onClose = vi.fn();
    const names = Array.from({ length: 30 }, (_, index) => `Category ${index + 1}`);
    const screen = await render(
      <CannotDeleteDialog
        recordName="category"
        names={names}
        reasons={['Categories with related expenses cannot be deleted.\nPlease delete or reassign the expenses first.']}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Cannot Delete' });
    const heading = dialog.getByText('Cannot delete 30 categories:');
    await expect.element(heading).toBeVisible();
    expect(heading.element().parentElement!.textContent).toBe(`Cannot delete 30 categories: ${names.join(', ')}.`);
    const reason = dialog.getByText(/related expenses/).element();
    expect(getComputedStyle(reason).whiteSpace).toBe('pre-line');
    expect(iconLook(dialog.element(), 'lucide-triangle-alert')).toEqual({
      icon: true,
      color: 'rgb(180, 83, 9)',
      circle: tokenColor('warning-soft'),
    });

    await dialog.getByRole('button', { name: 'OK' }).click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
