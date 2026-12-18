import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { DatabaseZap, TriangleAlert } from 'lucide-react';
import { AlertDialog, Button } from '../../../src/components/base';
import type { AlertDialogProps } from '../../../src/components/base';

/** An alert with a title, a text, and OK; the callbacks are spies unless given. */
function alert(props: Partial<AlertDialogProps> = {}) {
  return (
    <AlertDialog
      tone="warning"
      icon={TriangleAlert}
      title="Cannot Delete"
      actions={<Button variant="primary">OK</Button>}
      onClose={vi.fn()}
      {...props}
    >
      Categories with related expenses cannot be deleted.
    </AlertDialog>
  );
}

/** The circle around the icon of the dialog, the icon (not the one of X), and the title. */
function parts(dialog: Element) {
  const icon = [...dialog.querySelectorAll('svg')].find((svg) => !svg.closest('button'))!;
  return { circle: icon.parentElement!, icon, title: dialog.querySelector('h2')! };
}

describe('AlertDialog', () => {
  it('is named by its title and shows the icon in a circle, the title and the content beside it, and the actions', async () => {
    const screen = await render(alert());

    const dialog = screen.getByRole('dialog', { name: 'Cannot Delete' });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByText('Categories with related expenses cannot be deleted.')).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'OK' })).toBeVisible();
    const { circle, icon, title } = parts(dialog.element());
    expect(icon.classList.contains('lucide-triangle-alert')).toBe(true);
    const box = circle.getBoundingClientRect();
    expect([Math.round(box.width), Math.round(box.height)]).toEqual([40, 40]);
    // Rounded fully: a radius of at least half the size.
    expect(parseFloat(getComputedStyle(circle).borderRadius)).toBeGreaterThanOrEqual(20);
    // The title and the text are on the right of the circle.
    expect(title.getBoundingClientRect().left).toBeGreaterThan(box.right);
  });

  it.each([
    ['warning', tokenColor('warning-soft'), 'rgb(180, 83, 9)'],
    ['danger', tokenColor('danger-soft'), tokenColor('danger')],
    ['success', tokenColor('success-soft'), tokenColor('success')],
    ['neutral', 'rgb(243, 244, 246)', 'rgb(100, 108, 120)'],
  ] as const)(
    'a %s alert has a soft circle and an icon in the color of its tone',
    async (tone, circleColor, iconColor) => {
      const screen = await render(alert({ tone, icon: DatabaseZap, title: 'Could not load the app data' }));
      const dialog = screen.getByRole('dialog', { name: 'Could not load the app data' });
      await expect.element(dialog).toBeVisible();

      const { circle, icon } = parts(dialog.element());
      expect([getComputedStyle(circle).backgroundColor, getComputedStyle(icon).color]).toEqual([
        circleColor,
        iconColor,
      ]);
    },
  );

  it('X and Esc close it; while busy they do nothing', async () => {
    const onClose = vi.fn();
    const screen = await render(alert({ onClose }));
    const dialog = screen.getByRole('dialog', { name: 'Cannot Delete' });

    await dialog.getByRole('button', { name: 'Close' }).click();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);

    await screen.rerender(alert({ onClose, busy: true }));
    await expect.element(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('is 512px wide, or 640px with the size wide, as a dialog is', async () => {
    await page.viewport(1024, 768);
    const standard = await render(alert());
    expect(standard.getByRole('dialog').element().getBoundingClientRect().width).toBe(512);
    await standard.unmount();

    const wide = await render(alert({ size: 'wide' }));

    expect(wide.getByRole('dialog').element().getBoundingClientRect().width).toBe(640);
    await page.viewport(414, 896);
  });
});
