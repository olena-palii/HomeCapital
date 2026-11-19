import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Checkbox } from '../../../src/components/base';

function Harness({ onChange }: { onChange: (checked: boolean) => void }) {
  const [checked, setChecked] = useState(false);
  return (
    <Checkbox
      checked={checked}
      onChange={(c) => {
        setChecked(c);
        onChange(c);
      }}
      label="Mandatory"
    />
  );
}

describe('Checkbox', () => {
  it('clicking a checkbox or its label calls onChange with the new state', async () => {
    const onChange = vi.fn();
    const screen = await render(<Harness onChange={onChange} />);

    await screen.getByRole('checkbox', { name: 'Mandatory' }).click();
    await expect.element(screen.getByRole('checkbox', { name: 'Mandatory' })).toBeChecked();
    await screen.getByText('Mandatory').click();

    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });

  it('the focus outline hugs the 16px square whether the checkbox is empty or checked', async () => {
    const screen = await render(
      <>
        <Checkbox checked={false} onChange={vi.fn()} label="Empty" />
        <Checkbox checked onChange={vi.fn()} label="Checked" />
      </>,
    );

    // The outline is drawn around the checkbox button, so the button must be exactly the square.
    for (const name of ['Empty', 'Checked']) {
      const box = screen.getByRole('checkbox', { name }).element().getBoundingClientRect();
      expect([box.width, box.height]).toEqual([16, 16]);
    }
  });

  it('a checkbox without a label takes its name from aria-label and shows no text', async () => {
    const onChange = vi.fn();
    const screen = await render(<Checkbox checked={false} onChange={onChange} aria-label="Select row" />);

    await screen.getByRole('checkbox', { name: 'Select row' }).click();

    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.container.textContent).toBe('');
  });
});
