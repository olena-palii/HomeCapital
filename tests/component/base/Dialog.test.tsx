import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Button, Dialog, DialogBody, DialogFooter, Select } from '../../../src/components/base';

/** A page with a button that opens the dialog; the dialog is rendered only while open. */
function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        Add
      </Button>
      {open && (
        <Dialog title="Add Expense" onClose={() => setOpen(false)}>
          <DialogBody>
            <input aria-label="Description" />
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </>
  );
}

/** Add Expense with a single-line and a multi-line field, Cancel, and Save as the submit button. */
function FormDialog({
  onSave,
  onCancel = vi.fn(),
  saveDisabled = false,
}: {
  onSave: () => void;
  onCancel?: () => void;
  saveDisabled?: boolean;
}) {
  return (
    <Dialog title="Add Expense" onClose={vi.fn()}>
      <DialogBody>
        <input aria-label="Amount" />
        <textarea aria-label="Notes" />
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={onSave} disabled={saveDisabled}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** Add Expense whose only field is the Currency dropdown. */
function CurrencyDialog({ onSave = vi.fn(), onClose = vi.fn() }: { onSave?: () => void; onClose?: () => void }) {
  const [currency, setCurrency] = useState<string>('EUR');
  return (
    <Dialog title="Add Expense" onClose={onClose}>
      <DialogBody>
        <Select
          value={currency}
          onChange={setCurrency}
          options={[
            { value: 'EUR', label: 'EUR' },
            { value: 'UAH', label: 'UAH' },
          ]}
        />
      </DialogBody>
      <DialogFooter>
        <Button variant="primary" type="submit" onClick={onSave}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

describe('Dialog', () => {
  afterEach(async () => {
    await page.viewport(414, 896);
  });

  it('shows its title, its content, and the buttons of its footer', async () => {
    const screen = await render(
      <Dialog title="Edit Expense" onClose={vi.fn()}>
        <DialogBody>
          <p>Groceries</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary">Cancel</Button>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </DialogFooter>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByText('Groceries')).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Save' })).toBeVisible();
  });

  it('clicking X calls onClose', async () => {
    const onClose = vi.fn();
    const screen = await render(
      <Dialog title="Cannot Delete" onClose={onClose}>
        <DialogBody>
          <p>Groceries still has expenses.</p>
        </DialogBody>
      </Dialog>,
    );

    await screen.getByRole('button', { name: 'Close' }).click();

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('pressing Esc calls onClose', async () => {
    const onClose = vi.fn();
    const screen = await render(
      <Dialog title="Cannot Delete" onClose={onClose}>
        <DialogBody>
          <p>Groceries still has expenses.</p>
        </DialogBody>
      </Dialog>,
    );
    await expect.element(screen.getByRole('dialog')).toBeVisible();

    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('clicking the overlay outside the window does not close the dialog and keeps what was typed', async () => {
    const onClose = vi.fn();
    const screen = await render(
      <Dialog title="Add Expense" onClose={onClose}>
        <DialogBody>
          <input aria-label="Description" />
        </DialogBody>
      </Dialog>,
    );
    await screen.getByLabelText('Description').fill('Groceries');

    // The top left corner of the window is covered by the overlay, away from the centered dialog.
    await userEvent.click(document.body, { position: { x: 4, y: 4 } });

    expect(onClose).not.toHaveBeenCalled();
    await expect.element(screen.getByLabelText('Description')).toHaveValue('Groceries');
  });

  it('while busy, X is disabled and Esc does not call onClose', async () => {
    const onClose = vi.fn();
    const screen = await render(
      <Dialog title="Edit Expense" onClose={onClose} busy>
        <DialogBody>
          <p>Saving...</p>
        </DialogBody>
      </Dialog>,
    );

    await expect.element(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');

    expect(onClose).not.toHaveBeenCalled();
  });

  it('on open, the focus is on the first field of the content', async () => {
    const screen = await render(
      <Dialog title="Add Expense" onClose={vi.fn()}>
        <DialogBody>
          <p>Fields marked with * are required.</p>
          <input aria-label="Description" />
          <input aria-label="Amount" />
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </DialogFooter>
      </Dialog>,
    );

    await expect.element(screen.getByLabelText('Description')).toHaveFocus();
  });

  it('a dialog without fields focuses X on open', async () => {
    const screen = await render(
      <Dialog title="Confirm Deletion" onClose={vi.fn()}>
        <DialogBody>
          <p>Are you sure you want to delete 2 selected records?</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary">Cancel</Button>
          <Button variant="danger">Delete</Button>
        </DialogFooter>
      </Dialog>,
    );

    await expect.element(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('Tab after the last button moves the focus back to the first element inside the dialog', async () => {
    const screen = await render(
      <>
        <button>Behind the dialog</button>
        <Dialog title="Add Expense" onClose={vi.fn()}>
          <DialogBody>
            <input aria-label="Description" />
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary">Cancel</Button>
            <Button variant="primary" type="submit">
              Save
            </Button>
          </DialogFooter>
        </Dialog>
      </>,
    );
    await expect.element(screen.getByLabelText('Description')).toHaveFocus();

    await userEvent.tab();
    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
    await userEvent.tab();

    await expect.element(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('after the dialog closes, the focus returns to the button that opened it', async () => {
    const screen = await render(<Page />);

    await screen.getByRole('button', { name: 'Add' }).click();
    await screen.getByRole('button', { name: 'Cancel' }).click();

    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Add' })).toHaveFocus();
  });

  it('Enter in a single-line field clicks the submit button', async () => {
    const onSave = vi.fn();
    const screen = await render(<FormDialog onSave={onSave} />);

    await screen.getByLabelText('Amount').fill('12.50');
    await userEvent.keyboard('{Enter}');

    expect(onSave).toHaveBeenCalledOnce();
    await expect.element(screen.getByLabelText('Amount')).toHaveValue('12.50');
  });

  it('Enter does nothing while the submit button is disabled', async () => {
    const onSave = vi.fn();
    const screen = await render(<FormDialog onSave={onSave} saveDisabled />);

    await screen.getByLabelText('Amount').fill('12.50');
    await userEvent.keyboard('{Enter}');

    expect(onSave).not.toHaveBeenCalled();
  });

  it('Enter on a focused Cancel button presses Cancel, not the submit button', async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const screen = await render(<FormDialog onSave={onSave} onCancel={onCancel} />);
    await expect.element(screen.getByLabelText('Amount')).toHaveFocus();

    await userEvent.tab();
    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Enter in a multi-line field adds a new line and does not click the submit button', async () => {
    const onSave = vi.fn();
    const screen = await render(<FormDialog onSave={onSave} />);

    await screen.getByLabelText('Notes').click();
    await userEvent.keyboard('Weekly{Enter}market');

    await expect.element(screen.getByLabelText('Notes')).toHaveValue('Weekly\nmarket');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Enter on a closed dropdown opens its list and does not click the submit button', async () => {
    const onSave = vi.fn();
    const screen = await render(<CurrencyDialog onSave={onSave} />);
    await expect.element(screen.getByRole('combobox')).toHaveFocus();

    await userEvent.keyboard('{Enter}');

    await expect.element(screen.getByRole('listbox')).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('in a dialog without a submit button, Enter in a single-line field does nothing', async () => {
    const onAdd = vi.fn();
    const onClose = vi.fn();
    const screen = await render(
      <Dialog title="Add to Default Currencies" onClose={onClose}>
        <DialogBody>
          <input aria-label="Code" />
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" onClick={onAdd}>
            Add
          </Button>
        </DialogFooter>
      </Dialog>,
    );

    await screen.getByLabelText('Code').fill('PLN');
    await userEvent.keyboard('{Enter}');

    expect(onAdd).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    await expect.element(screen.getByLabelText('Code')).toHaveValue('PLN');
  });

  it('Esc in an open dropdown closes only the dropdown; a second Esc closes the dialog', async () => {
    const onClose = vi.fn();
    const screen = await render(<CurrencyDialog onClose={onClose} />);
    await screen.getByRole('combobox').click();
    await expect.element(screen.getByRole('listbox')).toBeVisible();

    await userEvent.keyboard('{Escape}');

    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('the dialog is 512px wide and at least 24px from every edge of a small window', async () => {
    const longContent = (
      <Dialog title="Import from CSV" onClose={vi.fn()}>
        <DialogBody>
          {Array.from({ length: 40 }, (_, i) => (
            <p key={i}>Column {i + 1}</p>
          ))}
        </DialogBody>
      </Dialog>
    );

    await page.viewport(1024, 768);
    const wide = await render(longContent);
    expect(wide.getByRole('dialog').element().getBoundingClientRect().width).toBe(512);
    await wide.unmount();

    await page.viewport(400, 300);
    const small = await render(longContent);
    const box = small.getByRole('dialog').element().getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(24);
    expect(box.top).toBeGreaterThanOrEqual(24);
    expect(400 - box.right).toBeGreaterThanOrEqual(24);
    expect(300 - box.bottom).toBeGreaterThanOrEqual(24);
  });

  it('a wide dialog is 640px wide and at least 24px from every edge of a small window', async () => {
    const wideDialog = (
      <Dialog title="Import from CSV" size="wide" onClose={vi.fn()}>
        <DialogBody>
          <p>Columns</p>
        </DialogBody>
      </Dialog>
    );

    await page.viewport(1024, 768);
    const large = await render(wideDialog);
    expect(large.getByRole('dialog').element().getBoundingClientRect().width).toBe(640);
    await large.unmount();

    await page.viewport(400, 300);
    const small = await render(wideDialog);
    const box = small.getByRole('dialog').element().getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(24);
    expect(400 - box.right).toBeGreaterThanOrEqual(24);
  });

  it('long content scrolls while the title and the footer stay visible', async () => {
    await page.viewport(400, 300);
    const screen = await render(
      <Dialog title="Import from CSV" onClose={vi.fn()}>
        <DialogBody>
          {Array.from({ length: 40 }, (_, i) => (
            <p key={i}>Column {i + 1}</p>
          ))}
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" type="submit">
            Next
          </Button>
        </DialogFooter>
      </Dialog>,
    );
    const title = screen.getByRole('heading', { name: 'Import from CSV' });
    const next = screen.getByRole('button', { name: 'Next' });
    await expect.element(title).toBeInViewport();
    await expect.element(next).toBeInViewport();
    await expect.element(screen.getByText('Column 40')).not.toBeInViewport();

    screen.getByText('Column 40').element().scrollIntoView();

    await expect.element(screen.getByText('Column 40')).toBeInViewport();
    await expect.element(title).toBeInViewport();
    await expect.element(next).toBeInViewport();
  });

  it('only the body scrolls: the scrolling area ends above the footer', async () => {
    await page.viewport(400, 300);
    const screen = await render(
      <Dialog title="Import from CSV" onClose={vi.fn()}>
        <DialogBody>
          {Array.from({ length: 40 }, (_, i) => (
            <p key={i}>Column {i + 1}</p>
          ))}
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" type="submit">
            Next
          </Button>
        </DialogFooter>
      </Dialog>,
    );

    // The scroll bar is drawn along the element that scrolls: the nearest one around the content that overflows.
    let scrolling = screen.getByText('Column 1').element().parentElement!;
    while (scrolling.scrollHeight <= scrolling.clientHeight) scrolling = scrolling.parentElement!;
    const next = screen.getByRole('button', { name: 'Next' }).element();

    expect(scrolling.contains(next)).toBe(false);
    expect(next.getBoundingClientRect().top).toBeGreaterThanOrEqual(scrolling.getBoundingClientRect().bottom);
  });
});
