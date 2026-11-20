import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Checkbox, TextInput } from '../../../src/components/base';
import { RecordDialog } from '../../../src/components/data';
import type { FormFields, RecordDialogProps, SaveErrors } from '../../../src/components/data';

type Values = { name: string; note: string; done: boolean };

const fields: FormFields<Values> = [
  { id: 'name', label: 'Name', defaultValue: '', render: (control) => <TextInput label="Name" {...control} /> },
  { id: 'note', label: 'Note', defaultValue: '', render: (control) => <TextInput label="Note" {...control} /> },
  {
    id: 'done',
    label: 'Done',
    defaultValue: false,
    render: ({ value, onChange, disabled }) => (
      <Checkbox label="Done" checked={value} onChange={onChange} disabled={disabled} />
    ),
  },
];

const initial: Values = { name: 'Food', note: 'weekly', done: true };

/** A dialog with these fields; `onSave` and `onClose` are spies unless given. */
function dialog(props: Partial<RecordDialogProps<Values>> = {}) {
  return (
    <RecordDialog<Values>
      title="Edit Record"
      fields={fields}
      initial={initial}
      onSave={vi.fn(() => Promise.resolve(null))}
      onClose={vi.fn()}
      {...props}
    />
  );
}

describe('RecordDialog', () => {
  it('shows the title, the fields in order with their initial values, and Cancel and Save; Cancel only closes', async () => {
    const onSave = vi.fn(() => Promise.resolve(null));
    const onClose = vi.fn();
    const screen = await render(dialog({ onSave, onClose }));

    const box = screen.getByRole('dialog', { name: 'Edit Record' });
    await expect.element(box.getByRole('textbox', { name: 'Name' })).toHaveValue('Food');
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveValue('weekly');
    await expect.element(box.getByRole('checkbox', { name: 'Done' })).toBeChecked();
    const labels = [...box.element().querySelectorAll('label')].map((label) => label.textContent);
    expect(labels).toEqual(['Name', 'Note', 'Done']);
    await box.getByRole('button', { name: 'Cancel' }).click();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Save, or Enter in a single-line field, calls onSave with the changed values', async () => {
    const onSave = vi.fn<RecordDialogProps<Values>['onSave']>(() => Promise.resolve(null));
    const screen = await render(dialog({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Edit Record' });

    await box.getByRole('textbox', { name: 'Name' }).fill('Rent');
    await box.getByRole('checkbox', { name: 'Done' }).click();
    await box.getByRole('button', { name: 'Save' }).click();
    expect(onSave).toHaveBeenLastCalledWith({ name: 'Rent', note: 'weekly', done: false });

    await box.getByRole('textbox', { name: 'Note' }).click();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => onSave.mock.calls.length).toBe(2);
  });

  it('while saving, every field and button is disabled, Save reads "Saving...", and X and Esc do nothing', async () => {
    let finish: (errors: SaveErrors | null) => void = () => {};
    const onSave = vi.fn(() => new Promise<SaveErrors | null>((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    const screen = await render(dialog({ onSave, onClose }));
    const box = screen.getByRole('dialog', { name: 'Edit Record' });

    await box.getByRole('button', { name: 'Save' }).click();

    await expect.element(box.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    await expect.element(box.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await expect.element(box.getByRole('button', { name: 'Close' })).toBeDisabled();
    await expect.element(box.getByRole('textbox', { name: 'Name' })).toBeDisabled();
    await expect.element(box.getByRole('checkbox', { name: 'Done' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    finish({ fields: {}, message: 'Failed' });
    await expect.element(box.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('a field error shows under its field and goes away as soon as that field changes; the values stay', async () => {
    const onSave = vi.fn(() =>
      Promise.resolve({ fields: { name: 'Name is required', note: 'Too long' }, message: null }),
    );
    const screen = await render(dialog({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Edit Record' });

    await box.getByRole('textbox', { name: 'Name' }).fill('');
    await box.getByRole('button', { name: 'Save' }).click();

    await expect.element(box.getByText('Name is required')).toBeVisible();
    await expect.element(box.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription('Name is required');
    await expect.element(box.getByText('Too long')).toBeVisible();
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveValue('weekly');

    await box.getByRole('textbox', { name: 'Name' }).fill('R');
    await expect.element(box.getByText('Name is required')).not.toBeInTheDocument();
    await expect.element(box.getByText('Too long')).toBeVisible();
  });

  it('a message without a field shows in an error message box without a title at the top of the dialog', async () => {
    const onSave = vi.fn(() => Promise.resolve({ fields: {}, message: 'Duplicate entry' }));
    const screen = await render(dialog({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Edit Record' });

    await box.getByRole('button', { name: 'Save' }).click();

    const alert = box.getByRole('alert');
    await expect.element(alert).toHaveTextContent('Duplicate entry');
    const name = box.getByRole('textbox', { name: 'Name' }).element();
    expect(alert.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(name.getBoundingClientRect().top);
  });
});
