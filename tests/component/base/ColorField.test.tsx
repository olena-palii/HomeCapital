import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ColorField, TextInput } from '../../../src/components/base';

function pickInSystemPicker(swatch: HTMLInputElement, color: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(swatch, color);
  swatch.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('ColorField', () => {
  it('shows the color in a swatch as high as a field, and its hex code in lowercase, Numeric style, text-secondary', async () => {
    const screen = await render(
      <div className="flex items-start gap-4">
        <ColorField label="Color" value="#2563EB" onChange={vi.fn()} />
        <TextInput label="Name" value="" onChange={vi.fn()} />
      </div>,
    );
    const swatch = screen.getByLabelText('Color').element();
    const hex = screen.getByText('#2563eb').element();

    expect(swatch.getBoundingClientRect().height).toBe(
      screen.getByRole('textbox', { name: 'Name' }).element().getBoundingClientRect().height,
    );
    expect((swatch as HTMLInputElement).value).toBe('#2563eb');
    expect([getComputedStyle(hex).fontFamily.split(',')[0], getComputedStyle(hex).color]).toEqual([
      '"JetBrains Mono"',
      'rgb(75, 85, 99)',
    ]);
  });

  it('a color picked in the picker reaches onChange, and a disabled field disables the swatch at 50% opacity', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <div>
        <ColorField label="Color" value="#2563eb" onChange={onChange} />
        <ColorField label="Disabled" value="#2563eb" onChange={vi.fn()} disabled />
      </div>,
    );
    const swatch = screen.getByLabelText('Color').element() as HTMLInputElement;

    pickInSystemPicker(swatch, '#16a34a');

    expect(onChange).toHaveBeenCalledExactlyOnceWith('#16a34a');
    await expect.element(screen.getByLabelText('Disabled')).toBeDisabled();
    expect(getComputedStyle(screen.getByLabelText('Disabled').element()).opacity).toBe('0.5');
  });

  it('with onRandom, a dice button "Random color" stands left of the swatch, as high as it, and calls onRandom', async () => {
    const onRandom = vi.fn();
    const screen = await render(<ColorField label="Color" value="#2563eb" onChange={vi.fn()} onRandom={onRandom} />);
    const dice = screen.getByRole('button', { name: 'Random color' });
    const swatch = screen.getByLabelText('Color').element().getBoundingClientRect();
    const button = dice.element().getBoundingClientRect();

    expect(button.right).toBeLessThanOrEqual(swatch.left);
    expect(button.height).toBe(swatch.height);
    await dice.click();
    expect(onRandom).toHaveBeenCalledTimes(1);
  });

  it('without onRandom there is no dice button, and a disabled field disables it', async () => {
    const screen = await render(
      <div>
        <ColorField label="Color" value="#2563eb" onChange={vi.fn()} />
        <ColorField label="Disabled" value="#2563eb" onChange={vi.fn()} onRandom={vi.fn()} disabled />
      </div>,
    );
    expect(screen.getByRole('button', { name: 'Random color' }).elements()).toHaveLength(1);
    await expect.element(screen.getByRole('button', { name: 'Random color' })).toBeDisabled();
  });
});
