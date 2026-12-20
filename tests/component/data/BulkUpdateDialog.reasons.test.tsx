import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { TextInput } from '../../../src/components/base';
import { BulkUpdateDialog } from '../../../src/components/data';
import type { FormFields } from '../../../src/components/data';

type Values = { note: string };

const fields: FormFields<Values> = [
  { id: 'note', label: 'Note', defaultValue: 'none', render: (control) => <TextInput label="Note" {...control} /> },
];

describe('BulkUpdateDialog reasons', () => {
  it('keeps the value of every field, ticked or not, so unticking and ticking again keeps what was entered', async () => {
    const screen = await render(
      <BulkUpdateDialog<Values>
        count={2}
        fields={fields}
        bulk={[{ field: 'note' }]}
        onSave={vi.fn(() => Promise.resolve(null))}
        onClose={vi.fn()}
      />,
    );
    const box = screen.getByRole('dialog', { name: 'Bulk Update' });
    const tick = box.getByRole('checkbox', { name: 'Update Note' });

    await tick.click();
    await userEvent.fill(box.getByRole('textbox', { name: 'Note' }), 'typed');
    await tick.click();
    await tick.click();

    await expect.element(box.getByRole('textbox', { name: 'Note' })).toHaveValue('typed');
  });
});
