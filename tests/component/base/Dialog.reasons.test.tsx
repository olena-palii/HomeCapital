import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Button, Checkbox, Dialog, DialogBody, DialogFooter } from '../../../src/components/base';

describe('Dialog reasons', () => {
  it('a checkbox first in the dialog takes the focus, not the hidden input Radix renders for it inside a form', async () => {
    const screen = await render(
      <Dialog title="Add Expense" onClose={vi.fn()}>
        <DialogBody>
          <Checkbox checked={false} onChange={vi.fn()} label="Mandatory" />
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </DialogFooter>
      </Dialog>,
    );

    await expect.element(screen.getByRole('checkbox', { name: 'Mandatory' })).toHaveFocus();
    expect(document.querySelector('form input[aria-hidden="true"]')).not.toBeNull();
  });
});
