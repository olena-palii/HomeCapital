import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { DateField } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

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
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Choose date');
  });

  it('clicking Choose date opens the calendar on the month of the field, its date selected, weeks from Monday', async () => {
    const screen = await render(<Harness initial="2026-11-19" />);

    await screen.getByRole('button', { name: 'Choose date' }).click();

    const calendar = screen.getByRole('dialog', { name: 'Calendar' });
    await expect.element(calendar.getByText('November 2026')).toBeVisible();
    const day = calendar.getByRole('button', { name: /November 19th, 2026/ });
    await expect.element(day).toBeVisible();
    expect(day.element().closest('[role="gridcell"]')!.getAttribute('aria-selected')).toBe('true');
    // The weekday row is hidden from screen readers, which read the day names of the day buttons.
    const weekdays = [...calendar.getByRole('grid').element().querySelectorAll('th')].map((day) => day.textContent);
    expect(weekdays).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
  });

  it.each(['2026-1', '0026-01-01'])(
    'without a valid date (%s) the calendar opens on the current month',
    async (initial) => {
      const screen = await render(<Harness initial={initial} />);
      const now = new Date();

      await screen.getByRole('button', { name: 'Choose date' }).click();

      const month = now.toLocaleString('en-US', { month: 'long' });
      await expect
        .element(screen.getByRole('dialog', { name: 'Calendar' }).getByText(`${month} ${now.getFullYear()}`))
        .toBeVisible();
    },
  );

  it('a day picked in the calendar, also of another month, reaches onChange as YYYY-MM-DD and closes the calendar', async () => {
    const onChange = vi.fn();
    const screen = await render(<Harness initial="2026-11-19" onChange={onChange} />);
    await screen.getByRole('button', { name: 'Choose date' }).click();
    const calendar = screen.getByRole('dialog', { name: 'Calendar' });

    await calendar.getByRole('button', { name: /next month/i }).click();
    await calendar.getByRole('button', { name: /December 1st, 2026/ }).click();

    await expect.element(screen.getByRole('textbox', { name: 'Date' })).toHaveValue('2026-12-01');
    expect(onChange.mock.calls).toEqual([['2026-12-01']]);
    await expect.element(calendar).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Choose date' })).toHaveFocus();
  });

  it('Esc closes the calendar without a change', async () => {
    const onChange = vi.fn();
    const screen = await render(<Harness initial="2026-11-19" onChange={onChange} />);
    await screen.getByRole('button', { name: 'Choose date' }).click();

    await userEvent.keyboard('{Escape}');

    await expect.element(screen.getByRole('dialog', { name: 'Calendar' })).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('the selected day is primary with white text, and today has a ring', async () => {
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const iso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    const screen = await render(
      <div>
        <Harness initial={iso} />
        <span className="bg-primary text-on-primary">primary</span>
      </div>,
    );
    await screen.getByRole('button', { name: 'Choose date' }).click();
    const day = screen.getByRole('dialog', { name: 'Calendar' }).getByRole('button', { name: /selected/ });
    const sample = getComputedStyle(screen.getByText('primary').element());

    const style = getComputedStyle(day.element());
    expect([style.backgroundColor, style.color]).toEqual([sample.backgroundColor, sample.color]);
    // The ring of today is drawn as a shadow.
    expect(style.boxShadow).not.toBe('none');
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
