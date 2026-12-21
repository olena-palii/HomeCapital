import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Select, TextArea, TextInput } from '../../../src/components/base';
import type { FieldProps } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

function StatefulTextInput({
  onChange = vi.fn(),
  ...props
}: FieldProps & { onChange?: (value: string) => void; placeholder?: string }) {
  const [value, setValue] = useState('');
  return (
    <TextInput
      {...props}
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
    />
  );
}

const dangerLight = 'rgb(200, 50, 44)';

describe('TextInput', () => {
  it('a secret field hides what is typed and is still found by its label', async () => {
    const onChange = vi.fn();
    const screen = await render(<TextInput label="Token" value="" onChange={onChange} secret />);

    const field = screen.getByLabelText('Token');
    await expect.element(field).toHaveAttribute('type', 'password');
    await field.fill('abc');
    expect(onChange).toHaveBeenCalled();
  });

  it('is found by its label, and typing calls onChange with the text', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulTextInput label="Name" onChange={onChange} />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Food');

    expect(onChange).toHaveBeenLastCalledWith('Food');
    await expect.element(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Food');
  });

  it('a required field shows * after its label', async () => {
    const screen = await render(<StatefulTextInput label="Amount" required />);

    await expect.element(screen.getByText('Amount *')).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Amount *' })).toBeInTheDocument();
  });

  it('clicking the label focuses the field', async () => {
    const screen = await render(<StatefulTextInput label="Name" />);

    await screen.getByText('Name').click();

    await expect.element(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
  });

  it('an error is shown under the field, and the field is invalid, described by it, and danger-light, also on hover', async () => {
    const screen = await render(<StatefulTextInput label="Name" error="This field is required" />);
    const field = screen.getByRole('textbox', { name: 'Name' });

    await expect.element(field).toHaveAttribute('aria-invalid', 'true');
    await expect.element(field).toHaveAccessibleDescription('This field is required');
    await expect.element(screen.getByText('This field is required')).toBeVisible();
    expect(getComputedStyle(field.element()).borderTopColor).toBe(dangerLight);
    await field.hover();
    expect(getComputedStyle(field.element()).borderTopColor).toBe(dangerLight);
  });

  it('without an error the border is border-strong, text-faint on hover, and nothing is shown under the field', async () => {
    const screen = await render(<StatefulTextInput label="Name" />);
    const field = screen.getByRole('textbox', { name: 'Name' });

    await expect.element(field).not.toHaveAttribute('aria-invalid');
    expect(field.element().parentElement!.children).toHaveLength(2);
    expect(getComputedStyle(field.element()).borderTopColor).toBe('rgb(209, 213, 219)');
    await field.hover();
    expect(getComputedStyle(field.element()).borderTopColor).toBe('rgb(136, 144, 156)');
  });

  it('a disabled field cannot be typed into, is at 50% opacity, and does not react to hover', async () => {
    const screen = await render(<StatefulTextInput label="Name" disabled />);
    const field = screen.getByRole('textbox', { name: 'Name' });

    await expect.element(field).toBeDisabled();
    expect(getComputedStyle(field.element()).opacity).toBe('0.5');
    await field.hover({ force: true });
    expect(getComputedStyle(field.element()).borderTopColor).toBe('rgb(209, 213, 219)');
  });

  it('info shows an Info icon after the label whose tooltip is the text, and the text describes the field', async () => {
    const screen = await render(<StatefulTextInput label="Sync Symbol" info="The symbol Yahoo Finance knows." />);

    await expect
      .element(screen.getByRole('textbox', { name: 'Sync Symbol' }))
      .toHaveAccessibleDescription('The symbol Yahoo Finance knows.');
    await screen.getByRole('button', { name: 'About Sync Symbol' }).hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('The symbol Yahoo Finance knows.');
  });

  it('the tooltip of info also shows when its icon gets keyboard focus', async () => {
    const screen = await render(<StatefulTextInput label="Sync Symbol" info="The symbol Yahoo Finance knows." />);

    await userEvent.tab();

    await expect.element(screen.getByRole('button', { name: 'About Sync Symbol' })).toHaveFocus();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('The symbol Yahoo Finance knows.');
  });

  it('a field with info and no visible label shows no icon', async () => {
    const screen = await render(<StatefulTextInput aria-label="Search" info="The symbol Yahoo Finance knows." />);

    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeInTheDocument();
    await expect.element(screen.getByRole('button')).not.toBeInTheDocument();
  });

  it('a field without a label takes its name from aria-label', async () => {
    const screen = await render(<StatefulTextInput aria-label="Search" />);

    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeInTheDocument();
  });

  it('the label is 4px above the field and the error 4px under it, and a labelled field fills its place', async () => {
    const screen = await render(
      <div className="w-96">
        <StatefulTextInput label="Name" error="This field is required" />
      </div>,
    );
    const label = screen.getByText('Name').element();
    const field = screen.getByRole('textbox', { name: 'Name' }).element();
    const error = screen.getByText('This field is required').element();
    const box = (element: Element) => element.getBoundingClientRect();

    expect(box(field).top - box(label).bottom).toBe(4);
    expect(box(error).top - box(field).bottom).toBe(4);
    expect(box(field).width).toBe(384);
    expect([getComputedStyle(label).fontWeight, getComputedStyle(label).color]).toEqual(['500', 'rgb(55, 65, 81)']);
    expect([getComputedStyle(error).fontSize, getComputedStyle(error).color]).toEqual(['12px', dangerLight]);
  });

  it('a single-line field is as high as a dropdown, with a text-faint placeholder in Body style on surface', async () => {
    const screen = await render(
      <div className="flex items-start gap-4">
        <StatefulTextInput aria-label="Name" placeholder="Enter category name" />
        <Select value="EUR" onChange={vi.fn()} options={[{ value: 'EUR', label: 'EUR' }]} />
      </div>,
    );
    const field = screen.getByRole('textbox', { name: 'Name' }).element();
    const style = getComputedStyle(field);

    expect(field.getBoundingClientRect().height).toBe(
      screen.getByRole('combobox').element().getBoundingClientRect().height,
    );
    expect(getComputedStyle(field, '::placeholder').color).toBe('rgb(136, 144, 156)');
    expect([
      style.fontSize,
      style.fontWeight,
      style.backgroundColor,
      style.borderTopLeftRadius,
      style.paddingLeft,
    ]).toEqual(['14px', '400', 'rgb(255, 255, 255)', '6px', '12px']);
    await userEvent.tab();
    expect([getComputedStyle(field).outlineStyle, getComputedStyle(field).outlineColor]).toEqual([
      'solid',
      'rgb(59, 130, 246)',
    ]);
  });
});

describe('TextArea', () => {
  it('is three lines high, cannot be resized, scrolls longer text, and Enter adds a new line', async () => {
    const onChange = vi.fn();
    function Area() {
      const [value, setValue] = useState('');
      return (
        <TextArea
          label="Description"
          value={value}
          onChange={(v) => {
            setValue(v);
            onChange(v);
          }}
        />
      );
    }
    const screen = await render(<Area />);
    const area = screen.getByRole('textbox', { name: 'Description' });
    const style = getComputedStyle(area.element());

    await userEvent.type(area, 'one{Enter}two{Enter}three{Enter}four{Enter}five');

    expect(onChange).toHaveBeenLastCalledWith('one\ntwo\nthree\nfour\nfive');
    const content = area.element().clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    expect(content).toBe(3 * parseFloat(style.lineHeight));
    expect([style.resize, style.overflowY, style.paddingTop]).toEqual(['none', 'auto', '8px']);
    expect(area.element().scrollHeight).toBeGreaterThan(area.element().clientHeight);
  });
});
