import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { DateField } from '../../../src/components/base';

/** DateField with its own state, reporting every change to `onChange`. */
function Harness({ initial = '', onChange = vi.fn() }: { initial?: string; onChange?: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <DateField
      label="Date"
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
    />
  );
}

/** What the system calendar does when the user picks a date in it, or clears it: '' */
function pick(calendar: HTMLInputElement, date: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(calendar, date);
  calendar.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('DateField', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('typing digits puts the dashes in, other characters are ignored, and the date is in Numeric style', async () => {
    const onChange = vi.fn();
    const screen = await render(<Harness onChange={onChange} />);
    const field = screen.getByRole('textbox', { name: 'Date' });

    await userEvent.type(field, '200012');
    await expect.element(field).toHaveValue('2000-12');
    await userEvent.type(field, '-3x1');

    await expect.element(field).toHaveValue('2000-12-31');
    expect(onChange).toHaveBeenLastCalledWith('2000-12-31');
    expect(getComputedStyle(field.element()).fontFamily.split(',')[0]).toBe('"JetBrains Mono"');
  });

  it('a digit typed in the middle moves the rest along and the caret stays after it', async () => {
    const screen = await render(<Harness initial="2000-1" />);
    const field = screen.getByRole('textbox', { name: 'Date' });
    const input = field.element() as HTMLInputElement;

    await field.click();
    input.setSelectionRange(2, 2);
    await userEvent.keyboard('9');

    await expect.element(field).toHaveValue('2090-01');
    expect(input.selectionStart).toBe(3);
  });

  it('the Choose date button comes after the text in Tab order and names itself in a tooltip', async () => {
    const screen = await render(
      <div className="p-16">
        <Harness initial="2026-11-19" />
      </div>,
    );

    await userEvent.tab();
    await expect.element(screen.getByRole('textbox', { name: 'Date' })).toHaveFocus();
    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'Choose date' })).toHaveFocus();
    await screen.getByRole('button', { name: 'Choose date' }).hover();
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent('Choose date');
  });

  it('clicking Choose date opens the calendar with the date of the field', async () => {
    let shown: string | undefined;
    vi.spyOn(HTMLInputElement.prototype, 'showPicker').mockImplementation(function (this: HTMLInputElement) {
      shown = `${this.type} ${this.value}`;
    });
    const screen = await render(<Harness initial="2026-11-19" />);

    await screen.getByRole('button', { name: 'Choose date' }).click();

    expect(shown).toBe('date 2026-11-19');
  });

  it('a date picked in the calendar reaches onChange as YYYY-MM-DD, and a cleared calendar gives an empty text', async () => {
    const showPicker = vi.spyOn(HTMLInputElement.prototype, 'showPicker').mockImplementation(() => {});
    const onChange = vi.fn();
    const screen = await render(<Harness initial="2026-11-19" onChange={onChange} />);
    await screen.getByRole('button', { name: 'Choose date' }).click();
    const calendar = showPicker.mock.contexts[0] as HTMLInputElement;

    pick(calendar, '2026-12-01');
    await expect.element(screen.getByRole('textbox', { name: 'Date' })).toHaveValue('2026-12-01');
    pick(calendar, '');

    await expect.element(screen.getByRole('textbox', { name: 'Date' })).toHaveValue('');
    expect(onChange.mock.calls).toEqual([['2026-12-01'], ['']]);
  });

  it('is 144px wide even in a wider place, and a disabled field disables its button and is at 50% opacity', async () => {
    const screen = await render(
      <div className="w-96">
        <DateField label="Date" value="2026-11-19" onChange={vi.fn()} disabled />
      </div>,
    );
    const field = screen.getByRole('textbox', { name: 'Date' }).element().parentElement!;

    expect(field.getBoundingClientRect().width).toBe(144);
    await expect.element(screen.getByRole('textbox', { name: 'Date' })).toBeDisabled();
    await expect.element(screen.getByRole('button', { name: 'Choose date' })).toBeDisabled();
    expect(getComputedStyle(field).opacity).toBe('0.5');
  });

  it('an empty date field shows the placeholder YYYY-MM-DD in text-faint', async () => {
    const screen = await render(<Harness />);
    const field = screen.getByRole('textbox', { name: 'Date' });

    await expect.element(field).toHaveAttribute('placeholder', 'YYYY-MM-DD');
    expect(getComputedStyle(field.element(), '::placeholder').color).toBe('rgb(156, 163, 175)');
  });
});
