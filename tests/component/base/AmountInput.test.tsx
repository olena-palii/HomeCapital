import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { AmountInput } from '../../../src/components/base';

/** AmountInput with its own state, reporting every change to `onChange`. */
function Harness({ initial = '', onChange = vi.fn() }: { initial?: string; onChange?: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <AmountInput
      label="Amount"
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
      placeholder="0.00"
    />
  );
}

describe('AmountInput', () => {
  it('typing 12,5 gives 12.5, and letters or a second point change nothing', async () => {
    const onChange = vi.fn();
    const screen = await render(<Harness onChange={onChange} />);
    const field = screen.getByRole('textbox', { name: 'Amount' });

    await userEvent.type(field, '12,5');
    await expect.element(field).toHaveValue('12.5');
    await userEvent.type(field, 'a.€');

    await expect.element(field).toHaveValue('12.5');
    expect(onChange).toHaveBeenLastCalledWith('12.5');
  });

  it('a character typed in the middle is filtered and the caret stays after it', async () => {
    const screen = await render(<Harness initial="1234" />);
    const field = screen.getByRole('textbox', { name: 'Amount' });
    const input = field.element() as HTMLInputElement;

    await field.click();
    input.setSelectionRange(2, 2);
    await userEvent.keyboard(',');
    await expect.element(field).toHaveValue('12.34');
    expect(input.selectionStart).toBe(3);

    await userEvent.keyboard('x');
    await expect.element(field).toHaveValue('12.34');
    expect(input.selectionStart).toBe(3);
    await userEvent.keyboard('5');
    await expect.element(field).toHaveValue('12.534');
  });

  it('the text is in Numeric style', async () => {
    const screen = await render(<Harness initial="1234.50" />);
    const style = getComputedStyle(screen.getByRole('textbox', { name: 'Amount' }).element());

    expect([style.fontFamily.split(',')[0], style.fontVariantNumeric]).toEqual(['"JetBrains Mono"', 'tabular-nums']);
  });
});
