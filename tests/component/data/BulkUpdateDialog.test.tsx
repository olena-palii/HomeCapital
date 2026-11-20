import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Checkbox, TextInput } from '../../../src/components/base';
import { BulkUpdateDialog } from '../../../src/components/data';
import type { BulkUpdateDialogProps, FormFields, SaveErrors } from '../../../src/components/data';

type Values = { name: string; note: string; done: boolean };

const fields: FormFields<Values> = [
  { id: 'name', label: 'Name', defaultValue: '', render: (control) => <TextInput label="Name" {...control} /> },
  { id: 'note', label: 'Note', defaultValue: 'none', render: (control) => <TextInput label="Note" {...control} /> },
  {
    id: 'done',
    label: 'Done',
    defaultValue: false,
    render: ({ value, onChange, disabled }) => (
      <Checkbox label="Done" checked={value} onChange={onChange} disabled={disabled} />
    ),
  },
];

/** Bulk Update of 3 records over Note and Done; `onSave` and `onClose` are spies unless given. */
function dialog(props: Partial<BulkUpdateDialogProps<Values>> = {}) {
  return (
    <BulkUpdateDialog<Values>
      count={3}
      fields={fields}
      bulk={[{ field: 'note' }, { field: 'done', value: true }]}
      onSave={vi.fn(() => Promise.resolve(null))}
      onClose={vi.fn()}
      {...props}
    />
  );
}

describe('BulkUpdateDialog', () => {
  it('shows the count, the hint, and an unticked checkbox per bulk field; Update is disabled', async () => {
    const screen = await render(dialog());

    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await expect.element(box.getByText('Update 3 selected records')).toBeVisible();
    await expect.element(box.getByText('Select the fields you want to update and provide new values.')).toBeVisible();
    const boxes = box.getByRole('checkbox').elements();
    expect(boxes.map((element) => element.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    await expect.element(box.getByRole('checkbox', { name: 'Note' })).toBeVisible();
    await expect.element(box.getByRole('checkbox', { name: 'Done' })).toBeVisible();
    await expect.element(box.getByRole('checkbox', { name: 'Name' })).not.toBeInTheDocument();
    await expect.element(box.getByRole('button', { name: 'Update' })).toBeDisabled();
  });

  it('ticking a field shows its control at its bulk value or default value; unticking hides it', async () => {
    const screen = await render(dialog());
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Note' }).click();
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveValue('none');
    await expect.element(box.getByRole('button', { name: 'Update' })).toBeEnabled();
    await box.getByRole('checkbox', { name: 'Done' }).click();
    // The value control of Done is the second checkbox named Done, under the one that ticks the field.
    await expect.element(box.getByRole('checkbox', { name: 'Done' }).nth(1)).toBeChecked();

    await box.getByRole('checkbox', { name: 'Note' }).first().click();
    await expect.element(box.getByRole('textbox', { name: 'Note' })).not.toBeInTheDocument();
    await box.getByRole('checkbox', { name: 'Done' }).first().click();
    await expect.element(box.getByRole('button', { name: 'Update' })).toBeDisabled();
  });

  it('Update, or Enter in a single-line field, calls onSave with only the ticked fields and their values', async () => {
    const onSave = vi.fn<BulkUpdateDialogProps<Values>['onSave']>(() => Promise.resolve(null));
    const screen = await render(dialog({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Note' }).click();
    await box.getByRole('textbox', { name: 'Note' }).fill('monthly');
    await box.getByRole('button', { name: 'Update' }).click();
    expect(onSave).toHaveBeenLastCalledWith({ note: 'monthly' });

    await box.getByRole('checkbox', { name: 'Done' }).click();
    await box.getByRole('textbox', { name: 'Note' }).click();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => onSave.mock.lastCall?.[0]).toEqual({ note: 'monthly', done: true });
  });

  it('while saving, Update reads "Saving..." and everything is disabled; errors show as in the Add / Edit dialog', async () => {
    let finish: (errors: SaveErrors | null) => void = () => {};
    const onSave = vi.fn(() => new Promise<SaveErrors | null>((resolve) => (finish = resolve)));
    const screen = await render(dialog({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await box.getByRole('checkbox', { name: 'Note' }).click();

    await box.getByRole('button', { name: 'Update' }).click();
    await expect.element(box.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    await expect.element(box.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await expect.element(box.getByRole('button', { name: 'Close' })).toBeDisabled();
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toBeDisabled();
    await expect.element(box.getByRole('checkbox', { name: 'Done' })).toBeDisabled();

    finish({ fields: { note: 'Note is too long' }, message: 'Could not update' });
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveAccessibleDescription('Note is too long');
    await expect.element(box.getByRole('alert')).toHaveTextContent('Could not update');
    await box.getByRole('textbox', { name: 'Note' }).fill('short');
    await expect.element(box.getByText('Note is too long')).not.toBeInTheDocument();
  });

  it('the control of a ticked field starts under the name of the field, not under its checkbox', async () => {
    const screen = await render(dialog());
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Note' }).click();

    const name = box.getByText('Note', { exact: true }).first().element().getBoundingClientRect();
    const input = box.getByRole('textbox', { name: 'Note' }).element().getBoundingClientRect();
    expect(input.left).toBe(name.left);
  });
});
