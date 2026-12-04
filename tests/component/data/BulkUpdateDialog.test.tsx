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

type Shape = { kind: string; size: string };

/** Size is shown for every kind but `flat`, as a field that depends on another is. */
const shapeFields: FormFields<Shape> = [
  { id: 'kind', label: 'Kind', defaultValue: '', render: (control) => <TextInput label="Kind" {...control} /> },
  {
    id: 'size',
    label: 'Size',
    defaultValue: 'small',
    render: ({ values, ...control }) => values.kind !== 'flat' && <TextInput label="Size" {...control} />,
  },
];

describe('BulkUpdateDialog fields that depend on another', () => {
  const shapes = (props: Partial<BulkUpdateDialogProps<Shape>> = {}) => (
    <BulkUpdateDialog<Shape>
      count={2}
      fields={shapeFields}
      bulk={[{ field: 'kind' }, { field: 'size' }]}
      onSave={vi.fn(() => Promise.resolve(null))}
      onClose={vi.fn()}
      {...props}
    />
  );
  const offered = (box: ReturnType<Awaited<ReturnType<typeof render>>['getByRole']>) =>
    box
      .getByRole('checkbox')
      .elements()
      .map((element) => element.getAttribute('aria-label'));

  it('a field that shows nothing for what the selected records share is not offered', async () => {
    const screen = await render(shapes({ common: { kind: 'flat' } }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await expect.element(box.getByRole('checkbox', { name: 'Update Kind' })).toBeVisible();
    expect(offered(box)).toEqual(['Update Kind']);
  });

  it('a ticked value hides and shows the field that depends on it, an unticked one does not, and a hidden field is not saved', async () => {
    const onSave = vi.fn<(patch: Partial<Shape>) => Promise<SaveErrors | null>>(() =>
      Promise.resolve({ fields: {}, message: 'kept open' }),
    );
    const screen = await render(shapes({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await box.getByRole('checkbox', { name: 'Update Size' }).click();
    await box.getByRole('checkbox', { name: 'Update Kind' }).click();

    await box.getByRole('textbox', { name: 'Kind' }).fill('flat');
    await expect.poll(() => offered(box)).toEqual(['Update Kind']);
    await box.getByRole('button', { name: 'Update' }).click();
    await expect.poll(() => onSave.mock.lastCall?.[0]).toEqual({ kind: 'flat' });

    // Unticked, the entered kind no longer counts: the records keep their own.
    await box.getByRole('checkbox', { name: 'Update Kind' }).click();
    await expect.poll(() => offered(box)).toEqual(['Update Kind', 'Update Size']);
    await expect.element(box.getByRole('textbox', { name: 'Size' })).toHaveValue('small');
  });
});

describe('BulkUpdateDialog', () => {
  it('shows the count, the hint, and an unticked checkbox per bulk field; Update is disabled', async () => {
    const screen = await render(dialog());

    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await expect.element(box.getByText('Update 3 selected records')).toBeVisible();
    await expect.element(box.getByText('Select the fields you want to update and provide new values.')).toBeVisible();
    const boxes = box.getByRole('checkbox').elements();
    expect(boxes.map((element) => element.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    await expect.element(box.getByRole('checkbox', { name: 'Update Note' })).toBeVisible();
    await expect.element(box.getByRole('checkbox', { name: 'Update Done' })).toBeVisible();
    await expect.element(box.getByRole('checkbox', { name: 'Update Name' })).not.toBeInTheDocument();
    await expect.element(box.getByRole('button', { name: 'Update' })).toBeDisabled();
  });

  it('a field starts with the value the selected records share, else with its bulk or default value, and nothing is ticked', async () => {
    const screen = await render(dialog({ common: { note: 'shared' } }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    expect(
      box
        .getByRole('checkbox')
        .elements()
        .map((element) => element.getAttribute('aria-checked')),
    ).toEqual(['false', 'false']);

    await box.getByRole('checkbox', { name: 'Update Note' }).click();
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveValue('shared');
    await box.getByRole('checkbox', { name: 'Update Done' }).click();
    await expect.element(box.getByRole('checkbox', { name: 'Done', exact: true })).toBeChecked();
  });

  it('ticking a field shows its control at its bulk value or default value; unticking hides it', async () => {
    const screen = await render(dialog());
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Update Note' }).click();
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveValue('none');
    await expect.element(box.getByRole('button', { name: 'Update' })).toBeEnabled();
    await box.getByRole('checkbox', { name: 'Update Done' }).click();
    // The value control of Done is named Done; the checkbox that ticks the field is Update Done.
    await expect.element(box.getByRole('checkbox', { name: 'Done' })).toBeChecked();

    await box.getByRole('checkbox', { name: 'Update Note' }).click();
    await expect.element(box.getByRole('textbox', { name: 'Note' })).not.toBeInTheDocument();
    await box.getByRole('checkbox', { name: 'Update Done' }).click();
    await expect.element(box.getByRole('button', { name: 'Update' })).toBeDisabled();
  });

  it('a field checkbox is named "Update {label}", apart from the control under it with the same label', async () => {
    const screen = await render(dialog());
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Update Done', exact: true }).click();

    await expect.element(box.getByRole('checkbox', { name: 'Done', exact: true })).toBeChecked();
    await expect.element(box.getByRole('checkbox', { name: 'Update Done', exact: true })).toBeChecked();
  });

  it('a ticked field control is named by its field label alone, which it does not show again under the checkbox', async () => {
    const screen = await render(dialog());
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Update Note' }).click();

    await expect.element(box.getByRole('textbox', { name: 'Note', exact: true })).toBeVisible();
    const shown = [...box.element().querySelectorAll('label')].filter(
      (label) => label.textContent === 'Note' && label.getBoundingClientRect().width > 1,
    );
    expect(shown).toHaveLength(1);
    expect(shown[0].control).toBe(box.getByRole('checkbox', { name: 'Update Note' }).element());
  });

  it('Update, or Enter in a single-line field, calls onSave with only the ticked fields and their values', async () => {
    const onSave = vi.fn<BulkUpdateDialogProps<Values>['onSave']>(() => Promise.resolve(null));
    const screen = await render(dialog({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Update Note' }).click();
    await box.getByRole('textbox', { name: 'Note' }).fill('monthly');
    await box.getByRole('button', { name: 'Update' }).click();
    expect(onSave).toHaveBeenLastCalledWith({ note: 'monthly' });

    await box.getByRole('checkbox', { name: 'Update Done' }).click();
    await box.getByRole('textbox', { name: 'Note' }).click();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => onSave.mock.lastCall?.[0]).toEqual({ note: 'monthly', done: true });
  });

  it('while saving, Update reads "Saving..." and everything is disabled; errors show as in the Add / Edit dialog', async () => {
    let finish: (errors: SaveErrors | null) => void = () => {};
    const onSave = vi.fn(() => new Promise<SaveErrors | null>((resolve) => (finish = resolve)));
    const screen = await render(dialog({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await box.getByRole('checkbox', { name: 'Update Note' }).click();

    await box.getByRole('button', { name: 'Update' }).click();
    await expect.element(box.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    await expect.element(box.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await expect.element(box.getByRole('button', { name: 'Close' })).toBeDisabled();
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toBeDisabled();
    await expect.element(box.getByRole('checkbox', { name: 'Update Done' })).toBeDisabled();

    finish({ fields: { note: 'Note is too long' }, message: 'Could not update' });
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveAccessibleDescription('Note is too long');
    await expect.element(box.getByRole('alert')).toHaveTextContent('Could not update');
    await box.getByRole('textbox', { name: 'Note' }).fill('short');
    await expect.element(box.getByText('Note is too long')).not.toBeInTheDocument();
  });

  it('an error of a field that is not ticked, or not offered, is in the message box', async () => {
    const onSave = vi.fn(() =>
      Promise.resolve({
        fields: { note: 'Note is too long', done: 'Done follows the note', name: 'Name is taken' },
        message: null,
      }),
    );
    const screen = await render(dialog({ onSave }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await box.getByRole('checkbox', { name: 'Update Note' }).click();

    await box.getByRole('button', { name: 'Update' }).click();

    const alert = box.getByRole('alert');
    // The error of Note is under its field only.
    await expect.element(alert).toHaveTextContent('Done follows the note Name is taken');
    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveAccessibleDescription('Note is too long');
  });

  it('the control of a ticked field starts under the name of the field, not under its checkbox', async () => {
    const screen = await render(dialog());
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Update Note' }).click();

    const name = box.getByText('Note', { exact: true }).first().element().getBoundingClientRect();
    const input = box.getByRole('textbox', { name: 'Note' }).element().getBoundingClientRect();
    expect(input.left).toBe(name.left);
  });
});

describe('BulkUpdateDialog setValues', () => {
  it("setValues of a field changes only that field's value", async () => {
    const linked: FormFields<Values> = [
      fields[0],
      {
        id: 'note',
        label: 'Note',
        defaultValue: 'none',
        render: ({ setValues, ...control }) => (
          <TextInput label="Note" {...control} onChange={(note) => setValues({ note, done: true })} />
        ),
      },
      fields[2],
    ];
    const onSave = vi.fn<BulkUpdateDialogProps<Values>['onSave']>(() => Promise.resolve(null));
    const screen = await render(dialog({ fields: linked, bulk: [{ field: 'note' }, { field: 'done' }], onSave }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await box.getByRole('checkbox', { name: 'Update Note' }).click();
    await box.getByRole('checkbox', { name: 'Update Done' }).click();

    await box.getByRole('textbox', { name: 'Note' }).fill('weekly');

    await expect.element(box.getByRole('checkbox', { name: 'Done' })).not.toBeChecked();
    await box.getByRole('button', { name: 'Update' }).click();
    expect(onSave).toHaveBeenCalledWith({ note: 'weekly', done: false });
  });

  it("a bulk value given as a function of the choices fills the field's input when it is ticked", async () => {
    type Choices = { notes: string[] };
    const screen = await render(
      <BulkUpdateDialog<Values, Choices>
        count={3}
        fields={fields}
        page={{ choices: { notes: ['monthly', 'weekly'] }, scope: undefined }}
        bulk={[{ field: 'note', value: (choices) => choices.notes?.[0] ?? '' }]}
        onSave={vi.fn(() => Promise.resolve(null))}
        onClose={vi.fn()}
      />,
    );
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });

    await box.getByRole('checkbox', { name: 'Update Note' }).click();

    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveValue('monthly');
  });
});

describe('BulkUpdateDialog layout', () => {
  it('ticking a checkbox field and then its value checkbox moves nothing in the dialog', async () => {
    const screen = await render(dialog({ bulk: [{ field: 'note' }, { field: 'done' }] }));
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    await box.getByRole('checkbox', { name: 'Update Done' }).click();
    const value = box.getByRole('checkbox', { name: 'Done' });
    await expect.element(value).toBeVisible();
    // The elements shown before the click; the check mark it adds is new.
    const elements = [box.element(), ...box.element().querySelectorAll('*')];
    /** The place of every element shown before the click. */
    const places = () =>
      elements.map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return [x, y, width, height];
      });
    const before = places();

    await value.click();
    await expect.element(value).toBeChecked();

    expect(places()).toEqual(before);
  });
});
